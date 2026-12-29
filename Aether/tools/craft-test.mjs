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
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5458,watch:{ignored:["**/studio/**","**/publish**/**"]},hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
const out='studio/observe/'
mkdirSync(out,{recursive:true})
const w=createWorld(277)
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
  const press=async act=>{await page.locator('[data-act="'+act+'"]').first().click();await tick(.33)}
  const view=async name=>{await page.waitForTimeout(390);await tick(.21);await snap('craft-'+name)}
  await tick(.56);await view('start')
  await press('eras');await view('study')
  if(baseline){
    await press('research:0');await view('after')
    await press('close')
    await page.setViewportSize({width:1400,height:860});await tick(.35);await view('land')
    await press('speed:5');await tick(4.7);await press('pause');await view('land-work')
    console.log('t=',(await store()).time)
  }
  if(!baseline){
    const lead=page.locator('.leadList button')
    assert.equal(await lead.count(),3)
    await press('lead:0:4')
    await view('guide')
    assert.match(await page.locator('.leadNote').innerText(),/이웃|지식|연구/)
    await press('lead:0:1')
    assert.equal(await page.locator('.leadList [aria-pressed=true]').count(),1)
    await press('lead:0:4')
    await press('research:0');await view('after')
    const after=await store()
    assert.equal(after.projects[0],1)
    assert.equal(after.totalKnowledge,30)
    assert.match(getPerson(after,4).history[0].text,/돌날/)
    assert.equal(after.wood,60)
    assert.equal(await page.locator('.leadList [aria-pressed=true]').count(),0)
    await press('close');await view('flint')
    await page.reload({timeout:75000});await tick(.4)
    assert.deepEqual(await store(),after)
    await page.setViewportSize({width:1400,height:860});await tick(.33)
    await view('land')
    await press('eras')
    await press(await lead.nth(1).getAttribute('data-act'));await press('research:0');await tick(.3)
    const second=await store()
    console.log('Research 2',second.projects[0],second.totalKnowledge,second.food)
    assert.equal(second.projects[0],2)
    await press('close');await view('leather')
    await press('speed:5');await tick(9.1);await press('pause')
    const evolved=await store()
    assert.equal(evolved.era,1)
    await view('neolithic')
    await press('eras');await view('new-study')
    await press('research:1')
    assert.equal((await store()).projects[1],1)
    await press('close');await view('hoe')
    await page.reload({timeout:75000});await tick(.4)
    assert.equal((await store()).projects[1],1)
    console.log('Research, optional leader, reward, growth, storage OK')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
