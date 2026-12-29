// node tools/timber-play.mjs
// Private scripted play of seed 277 from game time zero, with touch or mouse.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'

const release=process.argv.includes('--release')
const desktop=process.argv.includes('--pc')
const baseline=process.argv.includes('--baseline')
const motion=process.argv.includes('--motion')
const url=release||baseline?'http://127.0.0.1:5275/':'http://127.0.0.1:5478/'
const out=fileURLToPath(new URL('../studio/turns/shelter-'+(motion&&release?'swing-release-':motion?'swing-':baseline?'before-':release?'after-':'study-')+(desktop?'pc':'mobile'),import.meta.url))
mkdirSync(out,{recursive:true})
const scratch=mkdtempSync(join(out,'playwright-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=scratch
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  const {chromium}=await import('playwright')
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const page=await browser.newPage({viewport:desktop?{width:1366,height:768}:{width:432,height:768},
    deviceScaleFactor:desktop?1:2.5,isMobile:!desktop,hasTouch:!desktop,serviceWorkers:'block'})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort())
  const first=pack(createWorld(277),{...defaults,paused:true,music:false,sfx:false,offline:false})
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
    for(const key of ['people','person:10','follow:10','witness:10'])await tap(key)
    await tick(.625)
    assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'false')
  }
  const save=async()=>unpack(await readSlot(page))
  const snap=async name=>{
    await page.waitForTimeout(160)
    const buf=await page.screenshot({path:join(out,name+'.png'),scale:'device'})
    assert.deepEqual([buf.readUInt32BE(16),buf.readUInt32BE(20)],desktop?[1366,768]:[1080,1920])
  }
  const caption=async(name,actor,words,emotion)=>{
    const view=page.locator('#witness .speech')
    const [who,feeling,line]=await view.evaluate(el=>['b','i','.words'].map(k=>el.querySelector(k).innerText.trim()))
    console.log(name,who,feeling,line)
    assert.equal(who,actor)
    assert.equal(line,words)
    if(emotion)assert.match(feeling,emotion)
    assert.ok(await view.locator('.words').evaluate(el=>{
      const b=el.getBoundingClientRect()
      return b.left>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1
    }))
    await snap(name)
  }
  const resume=async at=>{
    const before=await save()
    assert.equal(before.w.time,at)
    assert.equal(before.prefs.paused,true)
    await page.reload()
    await ready()
    const after=await save()
    assert.deepEqual(after.w,before.w)
    assert.equal(after.prefs.paused,true)
    console.log('Restored',after.w.time,'s')
    return after.w
  }
  await page.goto(url)
  await ready()
  assert.equal((await save()).w.time,0)
  await follow()
  await tap('pause',0)
  await tick(9.5)
  await caption('01-worry','미르','오늘은 어디서 자야 할지 걱정이야.')
  await tick(3)
  await caption('02-advice','단우','내가 모은 나무 중에 곧은 게 있어.')
  await tick(3)
  await caption('03-thanks','미르','고마워. 그럼 집터부터 다져 볼게.')
  await tick(4)
  await caption('04-walk','미르','단우 덕에 잠자리 걱정은 덜었어.',/속마음/)
  await tap('pause')
  const mid=await resume(19.5)
  const mir=getPerson(mid,10)
  assert.equal(mir.activity,'build')
  assert.equal(mir.links[0].id,13)
  assert.equal(mir.links[0].at,17)
  assert.ok(mir.links[0].kept)
  await follow()
  await tap('pause',0)
  // The high point of the swing is 3 frames after the earliest view.
  await tick(motion?6:6.375)
  if(motion){
    await caption('05-timber','미르','단우 말대로 곧네. 기둥으로 딱 좋아.',/^기쁨$/)
    for(let j=1;j<=5;j++){
      await tick(.125)
      await snap('swing'+j)
    }
    await tick(.125)
  }else{
    await caption('05-timber','미르','단우 말대로 곧네. 기둥으로 딱 좋아.',/^기쁨$/)
    await tick(.375)
  }
  await caption('05-hammer','미르','단우 말대로 곧네. 기둥으로 딱 좋아.',/^기쁨$/)
  await tick(4.75)
  await caption('06-shelter','미르','오늘은 따뜻하게 자겠어.')
  await tap('pause')
  for(const key of ['depart','people','person:10','home:'+mir.homeId,'locate:'+mir.homeId])await tap(key)
  await tick(.75)
  await tap('pause',0)
  await tick(4)
  const tracker=await page.locator('#tracker').innerText()
  console.log('07-complete',tracker.replaceAll('\n',' / '))
  assert.match(tracker,/미르의 집[\s\S]*1단계 완공[\s\S]*행복 \+8/)
  await snap('07-complete')
  await tap('pause')
  const end=await resume(35)
  assert.equal(end.homes[mir.homeId-1].level,1)
  const event=end.logs.find(e=>e.time===34&&e.type==='upgrade'&&e.personId===mir.id)
  assert.match(event.text,/미르의 집 1단계 완공/)
  console.log(event.text)
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  if(dirname(scratch)===out)rmSync(scratch,{recursive:true,force:true,maxRetries:4,retryDelay:200})
}
