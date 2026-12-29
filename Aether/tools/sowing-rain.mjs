import {chromium} from 'playwright'
import {mkdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createWorld,getPerson,advance} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const mode=process.argv[2]||'web',pc=process.argv.includes('pc')
const source=mode==='dev'?'http://127.0.0.1:5478/':mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/'
const dir='studio/turns/shower-'+mode+(pc?'-pc':'')+'/'
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const island=advance(createWorld(277),15222),errors=[]
try{
  const page=await browser.newPage({viewport:pc?{width:1366,height:768}:{width:390,height:844},hasTouch:!pc,isMobile:!pc,acceptDownloads:true,serviceWorkers:'block'})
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
      now+=125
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
  await play(10)
  const dry=await save()
  console.log('Before',await reel.innerText(),await active.innerText())
  await snap('before')
  assert.match(await reel.innerText(),/이제 비가 오면 좋겠어/)
  assert.match(await btn.innerText(),/신앙 −18/)
  for(const [width,height] of (pc?[[1280,720],[1366,768]]:[[320,568],[568,320],[812,375],[375,812],[390,844]])){
    await page.setViewportSize({width,height});await page.waitForTimeout(160);await step(2)
    const check=await btn.evaluate(b=>{
      const r=b.getBoundingClientRect()
      return r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')===b&&
        ![...document.querySelectorAll('#witness button')].some(q=>{
          const s=q.getBoundingClientRect()
          return q!==b&&q.offsetWidth&&s.left<r.right&&s.right>r.left&&s.top<r.bottom&&s.bottom>r.top
        })
    })
    if(!check||width===568)await snap('layout-'+width)
    assert.ok(check,width+' button collision')
  }
  await tap(btn);await step(3)
  await snap('answer')
  const wet=await save()
  console.log('Answer',await reel.innerText(),await active.innerText())
  assert.equal(wet.time,dry.time)
  assert.equal(wet.casts,dry.casts+1)
  assert.equal(wet.faith,dry.faith-18)
  assert.equal(wet.rainUntil,wet.time+45)
  assert.ok(await btn.isHidden())
  assert.match(await active.innerText(),/단비 45초/)
  assert.equal(wet.logs.find(l=>l.type==='rain').personId,160)
  assert.match(await peer.innerText(),/윤호 보기/)
  for(const [width,height] of (pc?[[1280,720],[1366,768]]:[[320,568],[568,320],[812,375],[375,812],[390,844]])){
    await page.setViewportSize({width,height});await page.waitForTimeout(130);await step(2)
    const visible=await peer.evaluate(b=>{
      const r=b.getBoundingClientRect()
      return r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth&&r.left>=0&&
        document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')===b&&
        ![...document.querySelectorAll('#witness button')].some(q=>{
          const s=q.getBoundingClientRect()
          return q!==b&&q.offsetWidth&&s.left<r.right&&s.right>r.left&&s.top<r.bottom&&s.bottom>r.top
        })
    })
    if(!visible||width===320||width===568)await snap('peer-'+width)
    assert.ok(visible,width+' peer button collision')
  }
  assert.match(await reel.innerText(),/고마워/)
  assert.match(getPerson(wet,160).history[0].text,/단비/)
  await nav('readLines')
  await snap('recall')
  for(const [phrase,name] of [['이제 비가','1'],['때맞춰','2']]){
    const row=page.locator('#lines .entry').filter({hasText:phrase}).last()
    await tap(row.locator('[data-reader=card]'))
    const download=page.waitForEvent('download')
    await tap(page.locator('[data-reader=save]'))
    await (await download).saveAs(dir+name+'-가람.png')
    await tap(page.locator('[data-reader=back]'))
  }
  await tap(page.locator('[data-reader=close]'))
  await step(3)
  await tap(peer);await step(4);await snap('other')
  console.log('Other household',await reel.innerText())
  assert.match(await reel.innerText(),/우리 밭에도/)
  assert.match(await peer.innerText(),/가람 보기/)
  await tap(peer);await step(3)
  assert.match(await reel.innerText(),/고마워/)
  assert.deepEqual(await save(),wet)
  assert.ok(await btn.isHidden())
  await page.reload();await ready();await look(160)
  assert.deepEqual(await save(),wet)
  assert.match(await reel.innerText(),/고마워/)
  assert.match(await peer.innerText(),/윤호 보기/)
  await play(24)
  assert.ok(await active.isHidden())
  assert.equal((await save()).casts,wet.casts)
  assert.deepEqual(errors,[])
  console.log('Rain, price, wish, reaction, two prints, another family, reload and end of shift passed')
}finally{await browser.close()}
