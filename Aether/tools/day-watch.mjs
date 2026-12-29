// One uninterrupted visit to a new settlement. Follow the camera rather
// than the speaking portrait; a change of speaker is not a cut.
import {chromium} from 'playwright'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'
const arg=k=>process.argv.includes('--'+k)
const desktop=arg('pc'),local=arg('portable')
const speed=arg('normal')?1:5
const source=local?new URL('../에테르 섬.html',import.meta.url).href:arg('dev')?'http://127.0.0.1:5478/':'http://127.0.0.1:5275/'
const target=fileURLToPath(new URL('../studio/turns/day-watch-'+(arg('before')?'before':'after')+'-'+(desktop?'pc':'mobile')+'-'+speed+'/',import.meta.url))
mkdirSync(target,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
try{
  const page=await browser.newPage({viewport:desktop?{width:1366,height:768}:{width:390,height:844},hasTouch:!desktop,isMobile:!desktop,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(source)?r.continue():r.abort())
  await page.addInitScript(()=>{
    let time=1000,id=0
    const jobs=new Map(),shots=[]
    window.shots=shots
    performance.now=()=>time
    requestAnimationFrame=f=>{jobs.set(++id,f);return id}
    cancelAnimationFrame=i=>jobs.delete(i)
    window.advanceFrames=n=>{
      for(let i=0;i<n;i++){
        time+=125
        const work=[...jobs.values()]
        jobs.clear()
        for(const f of work)f(time)
        const stage=document.querySelector('#witness')
        if(!stage||stage.hidden)continue
        const person=stage.querySelector('.fateGate').dataset.target
        const speaker=stage.querySelector('.byline b').textContent
        const line=speaker+' · '+stage.querySelector('.words').textContent
        const info=stage.querySelector('.sceneNews')
        const prev=shots.at(-1)
        if(!prev||prev.person!==person)shots.push({person,at:time,shown:0,lines:[],events:[]})
        const now=shots.at(-1)
        now.shown+=125
        if(now.lines.at(-1)!==line)now.lines.push(line)
        if(!info.hidden&&now.events.at(-1)!==info.firstElementChild.textContent)now.events.push(info.firstElementChild.textContent)
      }
    }
  })
  const step=n=>page.evaluate(n=>window.advanceFrames(n),n)
  const press=async key=>{
    const el=page.locator('[data-act="'+key+'"]:visible').last()
    if(desktop)await el.click()
    else await el.tap()
  }
  const ready=async()=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(450)
  }
  await page.goto(source,{timeout:65000})
  await ready()
  await step(67)
  await press('witness')
  await step(2)
  assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'true')
  if(speed!==1)await press('speed:'+speed)
  for(let i=0;i<(speed===5?16:22);i++){
    await step(20)
    await page.waitForTimeout(20)
  }
  await press('pause')
  await step(2)
  const shots=await page.evaluate(()=>window.shots)
  const save=async()=>unpack(await readSlot(page))
  const before=await save()
  assert.equal(before.prefs.paused,true)
  assert.equal(before.prefs.speed,speed)
  assert.ok(shots.length>=2)
  const middle=shots.slice(1,-1)
  const short=middle.filter(s=>s.shown<1250)
  const stats={world:before.w.time,speed,cuts:shots.length-1,under1250ms:short.length,
    shortest:middle.length?Math.min(...middle.map(s=>s.shown)):null,shots}
  writeFileSync(target+'visit.json',JSON.stringify(stats,null,2)+'\n')
  console.log(stats.world+'s',stats.cuts+' cuts, '+short.length+' under 1.25s')
  for(const s of shots)console.log(s.shown+'ms',s.person,s.lines[0],s.lines.length,s.events.join(','))
  await page.reload()
  await ready()
  await step(6)
  const after=await save()
  assert.equal(after.prefs.paused,true)
  assert.deepEqual(after.w,before.w)
  assert.deepEqual(errors,[])
  console.log('Pause + reload passed')
  if(arg('stable'))assert.equal(short.length,0)
}finally{await browser.close()}
