import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson,pendingPrayer,advance} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
const baseline=process.argv.includes('baseline')
const out='studio/observe/'+(baseline?'before-':'')+'prayer-'
mkdirSync('studio/observe',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true})
  page.setDefaultTimeout(25000)
  const failures=[]
  page.on('pageerror',e=>{failures.push(e.message);console.log(e.message.slice(0,90))})
  await page.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    if(sessionStorage.reset){localStorage.setItem(key,sessionStorage.reset);sessionStorage.removeItem('reset')}
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.00001){
      const d=Math.min(.125,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,pack(createWorld(228),{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const click=id=>page.locator('[data-act="'+id+'"]').first().click()
  const snap=async name=>{await page.waitForTimeout(180);await tick(.075);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const text=()=>page.locator('#witness').innerText()
  await page.goto(url,{timeout:60000})
  await page.waitForTimeout(310);await tick(.5)
  const nav=await page.evaluate(()=>({entry:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,files:performance.getEntriesByType('resource').map(r=>[r.name.split('/').at(-1),r.encodedBodySize])}))
  console.log('Initial load (ms)',Math.round(nav.entry),'files',nav.files.length,'bytes',nav.files.reduce((n,[,b])=>n+b,0))
  await click('speed:5');await tick(2.8);await click('pause')
  let w=await state()
  const requester=pendingPrayer(w)
  console.log('First prayer',w.time,requester?.person.name,requester?.request.name)
  assert.equal(requester?.person.id,9)
  await snap('village')
  await click('people');await page.locator('.member').first().click()
  await snap('request')
  await click('answer:grant:9');await tick(.3);await snap('reply')
  w=await state()
  console.log('After grant',w.answers,Math.floor(w.food),getPerson(w,9).happiness,'Witness visible',await page.locator('#witness').isVisible())
  assert.equal(w.answers,1)
  assert.equal(getPerson(w,9).happiness,100)
  if(!baseline){
    assert.match(await text(),/얘들아, 불가로 와/)
    assert.match(await text(),/소원 성취/)
    await page.reload({timeout:60000});await tick(.25)
    assert.deepEqual((await state()).prayerResponse,w.prayerResponse)
    await click('people');await click('person:9');await click('witness:9');await tick(.45)
    assert.match(await text(),/얘들아, 불가로 와/)
    await click('speed:1');await tick(6.5);await click('pause');await tick(.1)
    assert.doesNotMatch(await text(),/얘들아, 불가로 와/)
    await click('depart');await tick(.1)
    await page.setViewportSize({width:390,height:844})
    await page.waitForTimeout(170)
    const reset=async()=>{
      const other=createWorld(228);advance(other,14)
      await page.evaluate(data=>sessionStorage.reset=data,pack(other,{...defaults,music:false,sfx:false,paused:true,offline:false}))
      await page.reload({timeout:60000});await tick(.3)
      await click('people');await click('person:9')
    }
    for(const key of ['trial','grant']){
      await reset()
      await click('answer:'+key+':9')
      await tick(.6)
      await snap(key+'-phone')
      assert.match(await text(),key==='grant'?/얘들아, 불가로 와/:/아이들 몫은 남기고 싶었는데/)
      const replied=await state()
      assert.equal(replied.prayerResponse.kind,key)
      assert.equal(replied.time,14)
      await click('speed:5')
      await tick(29.6)
      await click('pause')
      await tick(1.4)
      await snap(key+'-family')
      const future=await state()
      const baby=getPerson(future,23)
      console.log('At',future.time,key,baby.name,'parents',baby.parents.map(k=>getPerson(future,k).name))
      assert.equal(baby.name,'지유')
      assert.equal(baby.parents.includes(9),key==='grant')
      assert.equal(future.answers,1)
      await click('depart');await tick(.3)
    }
    assert.deepEqual(failures,[])
    console.log('Prayer replies, expiry, reload, both mobile family outcomes OK')
  }
}finally{await browser.close()}
