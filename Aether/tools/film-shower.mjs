import {chromium} from 'playwright'
import {mkdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createWorld,getPerson,advance} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const mode='portable',pc=false
const source=mode==='dev'?'http://127.0.0.1:5478/':mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/'
const dir='studio/turns/rain-film/source/'
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const island=advance(createWorld(277),15222),errors=[]
try{
  const page=await browser.newPage({viewport:pc?{width:1366,height:768}:{width:390,height:844},deviceScaleFactor:2,hasTouch:!pc,isMobile:!pc,acceptDownloads:true,serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  page.setDefaultNavigationTimeout(75000)
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  await page.addInitScript(([key,data])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
    let now=1000,i=0
    const jobs=new Map()
    performance.now=()=>now
    requestAnimationFrame=f=>{jobs.set(++i,f);return i}
    cancelAnimationFrame=n=>jobs.delete(n)
    window.go=k=>{for(let t=0;t<k;t++){
      now+=1000/30
      const batch=Array.from(jobs.values());jobs.clear();batch.forEach(f=>f(now))
    }}
    Object.defineProperty(navigator,'share',{value:undefined})
  },[SAVE_KEY,pack(island,{...defaults,paused:true,offline:false,music:false,sfx:false})])
  const step=c=>page.evaluate(c=>go(c),c)
  const tap=async el=>pc?el.click():el.tap()
  const hit=key=>tap(page.locator('[data-act="'+key+'"]:visible').last())
  const nav=async key=>{await hit(key);await step(2)}
  const look=async id=>{await nav('people');await nav('person:'+id);await nav('witness:'+id)}
  const play=async c=>{await hit('pause');await step(c);await nav('pause')}
  const active=page.locator('#witness .rainWish')
  const btn=active.locator('button').first(),peer=active.locator('.otherPlot')
  const reel=page.locator('#witness .speech')
  const snap=async name=>{await page.waitForTimeout(140);await page.screenshot({path:dir+name+'.png'})}
  const save=async()=>unpack(await readSlot(page)).w
  const ready=async()=>{await page.evaluate(()=>document.fonts.ready.then(()=>null));await page.waitForTimeout(400);await step(4)}
  await page.goto(source);await ready();await look(160)
  await step(24);await page.waitForTimeout(300)
  let n=0
  const take=async (label,check)=>{
    console.log(label,await reel.innerText(),await active.innerText())
    await hit('pause')
    for(let i=0;i<36;i++){
      await step(1)
      await page.screenshot({path:dir+String(n++).padStart(3,'0')+'.jpg',quality:97})
    }
    await nav('pause')
    console.log(n,await reel.innerText(),await active.innerText())
    assert.match(await reel.innerText(),check)
  }
  await take('seed',/비가 오면/)
  const dry=await save()
  await tap(btn);await step(2)
  const wet=await save()
  assert.equal(wet.faith,dry.faith-18)
  assert.equal(wet.casts,dry.casts+1)
  assert.equal(wet.rainUntil,wet.time+45)
  await take('rain',/때맞춰/)
  await tap(peer);await step(10)
  await take('neighbour',/우리 밭에도/)
  const after=await save()
  assert.equal(after.casts,wet.casts)
  await page.reload();await ready()
  assert.deepEqual(await save(),after)
  assert.deepEqual(errors,[])
  console.log('Saved, replayed',n,dry.time,wet.time,after.time)
}finally{await browser.close()}
