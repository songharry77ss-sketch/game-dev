// Watch Ian carry one job across the agricultural transition, then meet his child.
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
const shortage=process.argv.includes('--shortage')
const rescue=process.argv.includes('--rescue')
const url=local?new URL('../에테르 섬.html',import.meta.url).href:release||baseline?'http://127.0.0.1:5275/':'http://127.0.0.1:5478/'
const out=fileURLToPath(new URL('../studio/turns/threshold-'+(shortage?rescue?'rescue-':'stall-':'')+(baseline?'before-':local?'local-':release?'after-':'study-')+(desktop?'pc':narrow?'narrow':wide?'wide':'mobile'),import.meta.url))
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
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
  const w=createWorld(228)
  advance(w,14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,shortage?107:100)
  if(shortage)assert.ok(upgrade(w,'clinic').ok)
  const first=pack(w,{...defaults,paused:true,music:false,sfx:false,offline:false})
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
  const moment=async name=>{
    const text=await page.locator('#witness .speech').innerText()
    console.log(name,text.replaceAll('\n',' / '))
    assert.match(text,/이안/)
    const news=page.locator('#witness .sceneNews')
    if(!baseline&&['02-reeds','04-house','05-birth'].includes(name)){
      const [type,match]=name==='02-reeds'?['era',/신석기 시대[\s\S]*식량 생산 25%/]:
        name==='04-house'?['upgrade',/집 2단계 완공[\s\S]*목재 −8[\s\S]*행복 최대 \+8/]:['birth',/지유 탄생[\s\S]*별하 · 이안/]
      assert.equal(await news.getAttribute('data-kind'),type)
      assert.match(await news.innerText(),match)
      assert.ok(await news.evaluate(el=>{
        const r=el.getBoundingClientRect()
        const gates=el.parentElement.querySelector('.sceneActions').getBoundingClientRect()
        const words=el.parentElement.querySelector('.reel').getBoundingClientRect()
        return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=gates.bottom-1&&r.bottom<words.top
      }),'Notice collides with controls')
      console.log('milestone',type)
    }
    await snap(name)
  }
  const check=async at=>{
    await tap('pause')
    const before=await save()
    assert.equal(before.w.time,at)
    assert.ok(before.prefs.paused)
    await page.reload()
    await ready()
    const after=await save()
    assert.deepEqual(before.w,after.w)
    console.log('restored',after.w.time,'s',after.w.era)
    return after.w
  }
  await page.goto(url)
  await ready()
  assert.equal((await save()).w.time,shortage?121:114)
  if(shortage){
    await follow()
    await tap('pause',0)
    await tick(5)
    await tap('pause')
    await tick(.75)
    const text=await page.locator('#witness .speech').innerText()
    console.log('Shortage',text.replaceAll('\n',' / '))
    assert.match(text,/목재 [0-7]\/8 · 기도 보기/)
    assert.match(text,/걱정/)
    assert.match(text,/마무리할 나무가 모자라네/)
    await snap('01-wood')
    if(rescue){
      const shortcut=page.locator('#witness .speech[data-act="timber:9"]')
      if(desktop)await shortcut.click();else await shortcut.tap()
      await tick(.25)
      await snap('02-prayer')
      await tap('answer:grant:9')
      if(!await page.locator('#witness').isVisible())await follow()
      await tick(.5)
      assert.doesNotMatch(await page.locator('#witness .speech').innerText(),/완공 목재/)
      await snap('03-grant')
    }
    await tap('pause',0)
    await tick(4.375)
    await snap('04-result')
    const banner=await page.locator('#witness .sceneNews').innerText()
    assert.equal(banner.includes('2단계 완공'),rescue)
    if(!rescue)assert.match(banner,/집 짓기 잠시 멈춤[\s\S]*99%/)
    await tick(2.5)
    const finalLine=await page.locator('#witness .speech').innerText()
    console.log('Result',finalLine.replaceAll('\n',' / '))
    assert.match(finalLine,rescue?/지유야, 집을 넓히길 잘했어/:/지유야, 얼른 가서 안아 보고 싶어/)
    await snap('05-birth')
    const result=await check(132.875)
    assert.equal(result.homes[9].level,rescue?2:1)
    if(!rescue)assert.ok(result.homes[9].progress>=.98)
    assert.equal(getPerson(result,23).name,'지유')
    assert.deepEqual(errors,[])
  }else{
  await follow()
  await tap('pause',0)
  await tick(6.75)
  await moment('01-hides')
  await tick(1.375)
  await page.waitForTimeout(360)
  await tick(1.375)
  await moment('02-reeds')
  console.log('Age visible:',(await page.locator('#hud').innerText()).includes('신석기'))
  await tick(3)
  await moment('03-evening')
  await tick(3.75)
  await moment('04-house')
  await tick(2)
  await moment('05-birth')
  const end=await check(132.25)
  assert.equal(end.era,1)
  assert.equal(getPerson(end,9).activity,'work')
  assert.equal(end.homes[9].level,2)
  assert.equal(end.logs.find(l=>l.type==='era').time,122)
  assert.equal(end.logs.find(l=>l.type==='upgrade'&&l.personId===9).time,130)
  assert.equal(getPerson(end,23).name,'지유')
  assert.ok(getPerson(end,9).children.includes(23))
  await follow()
  await tap('family:9')
  const family=await page.locator('#layer').innerText()
  assert.match(family,/별하/)
  assert.match(family,/지유/)
  await snap('06-family')
  assert.deepEqual(errors,[])
  console.log('Ian, Byeolha, Jiyu family and Neolithic home OK')
  }
}finally{
  await browser?.close()
  if(dirname(scratch)===out)rmSync(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:200})
}
