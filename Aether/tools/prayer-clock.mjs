// Reproduce the one-second prayer deadline. Exercise real buttons at 5x in a disposable profile.
// --pc for mouse, --portable for local, --baseline for the previous web release.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson,answerPrayer,upgrade,advance} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'

const release=process.argv.includes('--release')
const desktop=process.argv.includes('--pc')
const baseline=process.argv.includes('--baseline')
const local=process.argv.includes('--portable')
const narrow=process.argv.includes('--narrow')
const wide=process.argv.includes('--wide')
const shortage=!process.argv.includes('--normal')
const stop=process.argv.includes('--pause')
const trial=process.argv.includes('--trial')
const dismiss=process.argv.includes('--dismiss')
const rescue=process.argv.includes('--rescue')
const late=process.argv.includes('--late')
const gather=process.argv.includes('--gather')
const idle=process.argv.includes('--idle')
const calm=process.argv.includes('--calm')
const visit=process.argv.includes('--visit')
const auto=process.argv.includes('--auto')
const roll=auto&&process.argv.includes('--roll')
const resume=late||gather
const url=local?new URL('../에테르 섬.html',import.meta.url).href:release||baseline?'http://127.0.0.1:5275/':'http://127.0.0.1:5478/'
const out=fileURLToPath(new URL('../studio/turns/prayer-clock-'+(auto?'auto-':idle?(calm?'quiet-':'idle-'):late?'late-':gather?'gather-':trial?'trial-':stop?'pause-':dismiss?'dismiss-':!shortage?'normal-':rescue?'grant-':'stall-')+((baseline||process.argv.includes('--before'))?'before-':local?'local-':release?'after-':'study-')+(desktop?'pc':narrow?'narrow':wide?'wide':'mobile'),import.meta.url))
mkdirSync(out,{recursive:true})
const scratch=mkdtempSync(join(out,'playwright-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=scratch
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  const {chromium}=await import('playwright')
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const viewport=desktop?{width:1366,height:768}:wide?{width:568,height:320}:narrow?{width:320,height:568}:{width:432,height:768}
  const dpr=desktop||narrow||wide?1:2.5
  const page=await browser.newPage({viewport,deviceScaleFactor:dpr,isMobile:!desktop,hasTouch:!desktop,serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  page.setDefaultNavigationTimeout(60000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
  const w=createWorld(228)
  advance(w,14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,shortage?107:100)
  if(shortage)assert.ok(upgrade(w,'clinic').ok)
  const first=pack(w,{...defaults,reduce:calm,paused:true,music:false,sfx:false,offline:false})
  await page.addInitScript(([key,value])=>{
    // A reload gets the actual game save. Only the first visit seeds the world.
    if(localStorage.getItem(key)===null)localStorage.setItem(key,value)
    const queue=new Map()
    let frame=0,id=0
    performance.now=()=>1000+frame*125
    window.requestAnimationFrame=f=>{queue.set(++id,f);return id}
    window.cancelAnimationFrame=n=>queue.delete(n)
    window.stepClock=frames=>{
      for(let i=0;i<frames;i++){
        frame++
        const pending=[...queue.values()]
        queue.clear()
        for(const callback of pending)callback(performance.now())
      }
    }
  },[SAVE_KEY,first])
  const tick=seconds=>page.evaluate(n=>stepClock(n),seconds*8)
  const tap=async(action,dt=.25)=>{
    const b=page.locator('[data-act="'+action+'"]:visible').last()
    if(desktop)await b.click();else await b.tap()
    if(dt)await tick(dt)
  }
  const ready=async()=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(440)
    await tick(.75)
  }
  const follow=async()=>{
    for(const key of ['people','person:9','follow:9','witness:9'])await tap(key)
    await tick(.625)
    assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'false')
  }
  const save=async()=>unpack(await readSlot(page))
  const snap=async name=>{
    await page.waitForTimeout(160)
    const buf=await page.screenshot({path:join(out,name+'.png'),scale:'device'})
    assert.deepEqual([buf.readUInt32BE(16),buf.readUInt32BE(20)],[viewport.width*dpr,viewport.height*dpr])
  }

  page.on('pageerror',e=>console.error('page error',e.message.slice(0,150)))
  await page.goto(url)
  await ready()
  await follow()
  const news=page.locator('#witness .sceneNews')
  const info=page.locator('#witness .speech')
  const state=async()=>({
    line:(await info.innerText()).replaceAll('\n',' / '),
    milestone:await news.isVisible()?(await news.innerText()).replaceAll('\n',' / '):'-'
  })
  const paused=async()=>{
    await tap('pause')
    const before=await save()
    assert.ok(before.prefs.paused)
    await page.reload()
    await ready()
    const after=await save()
    assert.deepEqual(before.w,after.w)
    assert.equal(after.prefs.paused,true)
    assert.equal(after.prefs.speed,5)
    return after.w
  }
  await tap('speed:5',0)
  if(!shortage)await tick(1.375)
  await tick(1)
  await page.waitForTimeout(360)
  if(shortage){
    console.log('126 s',await state())
    assert.match((await state()).line,/기도 보기/)
    await snap('01-window')
  }
  if(idle){
    // Keep the camera on the resident. No orders, gifts or job switches.
    const before=baseline||process.argv.includes('--before')
    const glare=[]
    let elapsed=126
    for(const [time,name] of [[131,'stalled'],[145.375,'wood'],[241,'friend'],[243.5,'advice'],[246,'advice-end'],[248.5,'answer'],[250.375,'goodbye'],[258.5,'return'],[266.625,'seat'],[268.5,'complete']]){
      const frames=(time-elapsed)*8/5
      assert.ok(Number.isInteger(frames))
      await tick(frames/8)
      elapsed=time
      if(auto&&time===241)await tap('autoview',0)
      if(auto&&time>241)assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'true')
      console.log(time,await state())
      if(!before&&time===241)assert.match((await state()).line,/걱정/)
      if(time>=243.5&&time<=250.5){
        // Inspect the listener's half of the game canvas before HUD shading.
        glare.push(await page.locator('#world').evaluate(canvas=>{
          const w=canvas.width,h=canvas.height
          const zone=canvas.getContext('2d').getImageData(w*.54,h*.24,w*.36,h*.38)
          let count=0,white=0
          for(let i=0;i<zone.data.length;i+=16){
            count++
            if(zone.data[i]>245&&zone.data[i+1]>245&&zone.data[i+2]>230)white++
          }
          return +(white/count).toFixed(4)
        }))
      }
      await snap(name)
    }
    console.log('white fraction in conversation',glare)
    if(!before)assert.ok(Math.max(...glare)<.08)
    if(!auto||!before)assert.match((await state()).milestone,/집 2단계 완공/)
    if(!before){
      assert.match((await state()).line,/나래한테 우리 집/)
      assert.match((await state()).milestone,/나래 보기/)
      if(auto)assert.match((await state()).line,/집을 둘러보는 중/)
      if(roll){
        await tick(.375) // 270.375s
        assert.match((await state()).line,/집을 둘러보는 중/)
        await snap('look-up')
        await tick(.25) // 271.625s
        console.log('back to work',await state())
        assert.doesNotMatch((await state()).line,/집을 둘러보는 중/)
        await tick(3.625) // 289.75s, still <4.5s after the event
        assert.match((await state()).milestone,/나래 보기/)
        await tick(2.625) // 302.875s
        assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'true')
        assert.notEqual(await page.locator('#witness .familyGate').getAttribute('data-act'),'family:9')
        assert.equal((await state()).milestone,'-')
        console.log('automatic cut',await state())
        await snap('next-scene')
        await tap('neighbor:1',0)
      }else{
        await tap('pause')
        await tap('pair:4:9',.75)
        console.log('after parting',await state())
        assert.equal(await page.locator('#witness .familyGate').getAttribute('data-act'),'family:4')
        await snap('helper')
        if(visit){
          await tap('pause',0)
          await tick(.375)
          console.log('at the cradle',await state())
          await snap('homecoming')
          await tick(.875)
          await tap('pause')
          console.log('with baby',await state())
          await snap('hands')
        }
        await tap('story:4:9')
        const link=page.locator('#shared li[data-kind=build]')
        assert.match(await link.innerText(),/이안.*나래.*2단계/)
        await link.scrollIntoViewIfNeeded()
        await snap('shared')
        await page.keyboard.press('Escape')
        await tap('neighbor:1',.625)
        assert.match((await state()).line,/이안.*나래한테/)
        await tap('pause',0)
      }
    }
    const end=await paused()
    assert.equal(end.time,roll?302.875:visit&&!before?274.75:268.5)
    assert.equal(end.homes[9].level,2)
    assert.ok(end.logs.some(e=>e.time===268&&e.personId===9&&e.type==='upgrade'))
    console.log('autonomous repair restored',end.time)
  }else if(resume){
    const before=process.argv.includes('--before')
    if(!before)assert.match((await state()).line,/걱정/)
    await tick(.875)
    assert.match((await state()).milestone,/99%/)
    if(!before)assert.match((await state()).line,/나무가 7개/)
    console.log('Paused job',await state())
    await tick(.625)
    await snap('02-baby')
    if(late){
      await tap('timber:9',.75)
      await snap('03-aid')
      await tap('answer:grant:9',0)
      const reply=await save()
      assert.equal(reply.w.prayerResponse.at,133.5)
      assert.equal(reply.w.homes[9].progress,.99)
      assert.ok(reply.w.wood>=55)
      await tick(.125)
    }else await tick(2.375)
    await tap('pause')
    const prep=await save()
    console.log('timber ready',prep.w.time,prep.w.wood,await state())
    assert.ok(prep.w.wood>=8)
    assert.equal(prep.w.homes[9].progress,.99)
    if(!before){
      assert.doesNotMatch((await state()).milestone,/잠시 멈춤/)
      assert.match((await state()).line,/집 보기/)
    }
    await snap('04-timber')
    if(desktop)await info.click();else await info.tap()
    await tick(.25)
    const build=page.locator('#household [data-act^="homeBuild:"]')
    await snap('05-request')
    console.log('command',await build.getAttribute('data-act'),await build.innerText())
    if(!before)assert.match(await build.innerText(),/이안/)
    if(desktop)await build.click();else await build.tap()
    await tick(.25)
    const request=await save()
    assert.equal(request.w.wood,prep.w.wood)
    const crew=request.w.people.filter(p=>p.homeId===10&&p.activity==='build')
    assert.equal(crew.length,1)
    const builder=crew[0]
    if(!before)assert.equal(builder.id,9)
    const onCamera=await page.locator('#witness').isVisible()
    console.log('on camera',onCamera,'until',builder.activityUntil)
    if(!before)assert.ok(onCamera)
    await tap('pause',0)
    await tick(1.25)
    if(!before)assert.match((await state()).line,/마무리 · 12초 남음/)
    await snap('06-builder')
    console.log('6s later',onCamera?await state():await page.locator('#tracker').innerText())
    await tick(1.75)
    await snap('07-finish')
    console.log('15s later',onCamera?await state():await page.locator('#tracker').innerText())
    await tick(.75)
    await snap('08-home')
    console.log('19s later',onCamera?await state():await page.locator('#tracker').innerText())
    if(!before)assert.match((await state()).milestone,/집 2단계 완공/)
    if(!before&&late)assert.match((await state()).line,/기쁨.*지유야, 이젠 비가/)
    const end=await paused()
    assert.equal(end.homes[9].level,2)
    const entries=end.logs.filter(e=>e.type==='upgrade'&&e.time>=prep.w.time&&e.personId===builder.id)
    assert.equal(entries.length,1)
    assert.match(entries[0].text,/목재 −8/)
    console.log('restored',end.time,entries[0].text)
  }else{
  if(shortage&&(rescue||dismiss||trial)){
    if(stop)await tap('pause')
    if(desktop)await info.click();else await info.tap()
    await tick(.375)
    await snap('02-reading')
    await tick(3)
    // The decision must still concern the same job after reading.
    if(dismiss)await page.keyboard.press('Escape')
    else await tap(trial?'answer:trial:9':'answer:grant:9',0)
    const saved=await save()
    console.log('After decision',saved.w.time,'home',saved.w.homes[9].level,'wood',saved.w.wood,'paused',saved.prefs.paused)
    if(!baseline&&!dismiss){
      assert.equal(saved.w.time,126)
      assert.equal(saved.prefs.paused,stop)
      assert.equal(saved.w.prayerResponse.kind,trial?'trial':'grant')
      assert.equal(saved.w.prayerResponse.at,126)
    }
    if(stop)await tap('pause',0)
  }
  await tick(.375)
  console.log('after',await state())
  await snap('03-after')
  await tick(.5)
  console.log('at project end',await state())
  await tick(.5)
  console.log('when baby arrives',await state())
  await snap('04-birth')
  await tick(.625)
  const together=await state()
  if(!baseline&&narrow&&rescue){
    const box=await news.boundingBox()
    assert.ok(box.y+box.height<=162,'leave space for the parent’s face')
    assert.ok((await news.locator('button').boundingBox()).height>=44)
  }
  console.log('3s after birth',together)
  await snap('05-soon')
  const cradle=process.argv.includes('--cradle')
  if(cradle){
    const baby=news.locator('[data-act="witness:23"]')
    if(desktop)await baby.click({timeout:2500});else await baby.tap({timeout:2500})
  }
  await tick(1.75)
  if(cradle){
    assert.match(await info.innerText(),/지유/)
    await snap('06-cradle')
  }
  console.log('later',await state())
  const end=await paused()
  console.log('reload',end.time,'s, home',end.homes[9].level,end.homes[9].progress)
  if(!baseline){
    assert.equal(end.time,shortage?144.75:144.625)
    assert.equal(end.homes[9].level,!shortage||rescue&&!trial&&!dismiss?2:1)
    assert.ok(getPerson(end,9).children.includes(23))
    assert.match(together.milestone,/지유 탄생/)
  }
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  if(dirname(scratch)===out)rmSync(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:200})
}
