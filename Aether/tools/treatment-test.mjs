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
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5459,watch:{ignored:["**/studio/**","**/publish**/**"]},hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
const out='studio/observe/'
mkdirSync(out,{recursive:true})
const w=createWorld(277)
advance(w,17);cast(w,'bolt',10);advance(w,19)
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
  await page.goto(url,{timeout:75000})
  const press=async act=>{await page.locator('[data-act="'+act+'"]').first().click();await tick(.25)}
  const play=async dt=>{await hit('pause');await tick(dt);await hit('pause');await tick(.3)}
  const view=async suffix=>{await tick(.3);await snap('healer-'+suffix)}
  const reel=()=>page.locator('#witness .reel').innerText()
  await tick(.6)
  const initial=await store()
  const hurt=getPerson(initial,10)
  console.log('Injured',hurt.name,hurt.health,hurt.admittedUntil,getPerson(initial,13).activity)
  await press('eras');await press('lead:0:6');await view('offer')
  await press('research:0');await view('completed')
  const helped=await store()
  assert.equal(getPerson(helped,10).health,hurt.health+20)
  assert.equal(helped.projects[0],1)
  if(baseline){
    await press('close')
    await hit('people');await hit('person:10');await hit('witness:10')
  }
  await play(4.05);await view('visit')
  console.log('Arrival',await reel())
  if(!baseline){
    assert.match(await reel(),/아린[\s\S]*물도/)
    const bedside=await store()
    assert.equal(getPerson(bedside,6).treatId,10)
    assert.equal(getPerson(bedside,13).visitId,10)
    assert.equal(getPerson(bedside,10).admittedUntil,49)
    await page.reload({timeout:75000});await tick(.5)
    await hit('people');await hit('person:10');await hit('witness:10');await tick(.3)
    assert.match(await reel(),/아린[\s\S]*물도/)
    assert.deepEqual(await store(),bedside)
    await view('resumed')
  }
  await play(2.6);await view('answer')
  console.log('Response',await reel())
  if(!baseline)assert.match(await reel(),/미르[\s\S]*고마워/)
  await page.setViewportSize({width:1390,height:840});await tick(.6)
  await play(1.5);await view('wide')
  console.log('Desktop',await reel())
  if(!baseline){
    assert.match(await reel(),/단우[\s\S]*마음이 놓이네/)
    await play(2.4)
    assert.equal(getPerson(await store(),6).activity,'work')
    assert.equal(getPerson(await store(),10).activity,'hospital')
    await play(3)
    const discharged=await store()
    assert.notEqual(getPerson(discharged,10).activity,'hospital')
    assert.equal(getPerson(discharged,13).visitId||0,0)
    await view('homeward')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
