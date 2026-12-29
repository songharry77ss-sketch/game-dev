// Test first entry after a long absence in an isolated profile.
// During reconstruction the old snapshot must remain intact, including if
// another tab replaces it before step 100%.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {createWorld,advance} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
const mobile=process.argv.includes('touch')
const out='studio/boot/return-'+(mobile?'touch':'pc')
mkdirSync('studio/boot',{recursive:true})
const w=createWorld(277)
advance(w,17.45)
const source=JSON.parse(pack(w,{...defaults,music:false,sfx:false,name:'해돋이 섬'}))
source.at=Date.now()-9*3600000
const raw=JSON.stringify(source)
const alternate=pack(createWorld(228),{...defaults,name:'다른 섬',paused:true})
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
try{
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile})
  const errors=[]
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,120))})
  const press=id=>{const btn=p.locator('[data-act="'+id+'"]').first();return mobile?btn.tap():btn.click()}
  await p.addInitScript(({key,raw,alternate,conflict,shot})=>{
    if(localStorage.getItem(key))return
    localStorage.setItem(key,raw)
    const tracking=window.arrivalTest={percent:[],frames:0,wrong:false}
    // The actual progress UI can be gone before the first automation task
    // runs. Hold one yield only when collecting a screenshot.
    if(shot&&window.scheduler?.yield){
      const release=scheduler.yield.bind(scheduler)
      scheduler.yield=()=>{
        if(!window.finishShot&&document.querySelector('#arrival progress')?.value>=38){
          return new Promise(resolve=>window.finishShot=resolve)
        }
        return release()
      }
    }
    function check(){
      const bar=document.querySelector('#arrival progress')
      if(bar){
        tracking.width=bar.getBoundingClientRect().width
        tracking.percent.push(bar.value)
        tracking.frames++
        if(!tracking.turned&&localStorage.getItem(key)!==raw)tracking.wrong=true
        if(conflict&&!tracking.turned&&bar.value>12){
          localStorage.setItem(key,alternate)
          tracking.turned=true
        }
      }
      if(!document.querySelector('#dialogTitle'))requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  },{key:SAVE_KEY,raw,alternate,conflict:process.argv.includes('conflict'),shot:process.argv.includes('shot')})
  const start=Date.now()
  await p.goto(url,{waitUntil:'commit'})
  if(process.argv.includes('shot')){
    await p.waitForFunction(()=>window.finishShot!==undefined,null,{timeout:15000})
    await p.screenshot({path:out+'.png'})
    await p.evaluate(()=>window.finishShot())
  }
  await p.waitForSelector('#dialogTitle')
  const time=Date.now()-start
  const tracking=await p.evaluate(()=>window.arrivalTest)
  console.log('Resume ms',time,'progress frames',tracking.frames,'sample',tracking.percent.slice(0,4),tracking.percent.slice(-4))
  assert(!tracking.wrong)
  assert(tracking.frames>=2)
  assert(tracking.width>160)
  assert(tracking.percent.every((n,i,a)=>i===0||n>=a[i-1]))
  assert.equal(await p.locator('#arrival').count(),0)
  assert.match(await p.locator('#dialogTitle').innerText(),/다시 만난 세계/)
  await p.screenshot({path:out+'-report.png'})
  if(process.argv.includes('conflict')){
    assert(await readSlot(p)===alternate)
    await press('close');await press('settings')
    await p.locator('[data-act="reloadLatest"]').waitFor()
    assert(await readSlot(p)===alternate)
    console.log('Concurrent replacement protected')
  }else{
    const completed=unpack(await readSlot(p))
    assert.equal(completed.w.time,w.time+28800)
    assert.equal(completed.w.era,9)
    await press('close');await press('pause')
    const saved=unpack(await readSlot(p))
    assert(saved.prefs.paused)
    await p.reload()
    await p.locator('#era').waitFor()
    const reopened=unpack(await readSlot(p))
    assert.equal(reopened.w.time,saved.w.time)
    assert.equal(reopened.w.people.length,saved.w.people.length)
    assert.equal(reopened.prefs.name,'해돋이 섬')
    assert.equal(await p.locator('#arrival').count(),0)
    console.log('Time cap, future era and paused reload passed',saved.w.time,saved.w.people.length)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
