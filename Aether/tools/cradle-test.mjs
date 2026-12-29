import {readSlot} from './read-slot.mjs'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import * as simulation from '../src/sim.js'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
const {createWorld,advance,getPerson,lifeView,cast}=simulation
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const source=process.argv[2],baseline=process.argv.includes('baseline')
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5452,watch:null,hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
const out='studio/observe/'
mkdirSync(out,{recursive:true})
const w=createWorld(277)
advance(w,17);cast(w,'bolt',10);advance(w,104)
const id=23
assert.equal(getPerson(w,id).name,'다솜')
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(50000)
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))})
  const frozen=()=>pack(w,{...defaults,music:false,sfx:false,paused:true,offline:false})
  await page.addInitScript(([key,data])=>{
    if(sessionStorage.fixture){localStorage.setItem(key,sessionStorage.fixture);sessionStorage.removeItem('fixture')}
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.001){
      const d=Math.min(.18,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,frozen()])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const store=async()=>unpack(await readSlot(page)).w
  const snap=async name=>{await page.waitForTimeout(300);await page.screenshot({path:out+(baseline?'old-':'')+name+'.png'})}
  const hit=act=>page.evaluate(a=>{
    const el=document.querySelector('[data-act="'+a+'"]')
    if(!el)throw Error('Missing '+a)
    el.click()
  },act)
  const open=async()=>{
    await tick(.3);await hit('people');await hit('person:23');await hit('witness:23');await tick(.4)
    await hit('pause');await tick(3.7);await hit('pause');await tick(.2)
  }
  const line=()=>page.locator('#witness .reel').innerText()
  await page.goto(url,{timeout:75000})
  await open()
  await snap('cradle')
  console.log('Newborn',await line())
  await page.evaluate(()=>document.querySelector('[data-act="daily:23"]').click())
  await tick(.4);await snap('cradle-daily')
  if(!baseline){
    const saved=await store(),kid=getPerson(saved,id)
    assert.equal(kid.age,0)
    assert.equal(lifeView(saved,kid).activity,'cradle')
    assert.ok(await page.locator('[data-act="doLife:23:work"]').isDisabled())
    assert.ok(await page.locator('[data-act="doLife:23:sing"]').isDisabled())
    assert.equal(await page.locator('.orderChoices button:visible').count(),2)
    assert.match(await page.locator('#earlyYears').innerText(),/첫돌/)
    assert.ok(await page.locator('.content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await hit('close')
    await hit('foresight');await hit('enact:bolt:23');await tick(.8)
    const harmed=await store()
    assert.equal(getPerson(harmed,id).activity,'hospital')
    await hit('pause');await tick(7.8);await hit('pause');await tick(.25);await snap('cradle-medical')
    await page.reload({timeout:75000});await tick(.3)
    assert.equal(getPerson(await store(),id).activity,'hospital')
  }
  for(const age of baseline?[1]:[1,3,16]){
    while(getPerson(w,id)?.age<age&&w.time<1400)advance(w,1)
    assert.equal(getPerson(w,id)?.age,age)
    if(age===3)await page.setViewportSize({width:1340,height:820})
    await page.evaluate(v=>sessionStorage.fixture=v,frozen())
    await page.reload({timeout:75000})
    await open();await snap('age-'+age)
    const lived=await store(),kid=getPerson(lived,id)
    assert.equal(kid.age,age)
    console.log(age,kid.age,lifeView(lived,kid).activity,await line())
    if(!baseline&&age===1)assert.equal(lifeView(lived,kid).activity,'toddle')
  }
  assert.deepEqual(errors,[])
  console.log('Growth inspection complete')
}finally{await browser.close();await server?.close()}
