// Play a new, private island through the mobile UI. Only the choice has a
// scheduled time. Travel and construction finish when the game says they do.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createWorld,prayerReply} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'

const out=fileURLToPath(new URL('../studio/turns/road/',import.meta.url))
mkdirSync(out,{recursive:true})
process.env.TEMP=process.env.TMP=out
const {chromium}=await import('playwright')
const film=process.argv.includes('--film')
const fps=24
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
let encoder,encoded,count=0
try{
  const page=await browser.newPage({viewport:film?{width:432,height:768}:{width:390,height:844},deviceScaleFactor:film?2.5:1,isMobile:true,hasTouch:true,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(11000)
  await page.addInitScript(([key,seed,fps])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,seed)
    const queue=[]
    let frame=0
    performance.now=()=>1000+frame*1000/fps
    window.requestAnimationFrame=fn=>queue.push(fn)
    window.runFrames=n=>{while(n-->0){frame++;queue.splice(0).forEach(fn=>fn(performance.now()))}}
  },[SAVE_KEY,pack(createWorld(277),{...defaults,music:false,sfx:false,paused:true,speed:1,offline:false}),fps])
  const tick=n=>page.evaluate(n=>window.runFrames(n),n)
  const tap=act=>page.locator('[data-act="'+act+'"]:visible').last().tap()
  const snap=async label=>{
    if(!film)await page.screenshot({path:out+'roof-'+label+'.png'})
  }
  const state=async()=>unpack(await readSlot(page))
  const house=w=>w.homes.find(h=>h.id===3)
  const name=page.locator('#witness .byline b')
  const activity=page.locator('#witness .byline span')
  const tracker=page.locator('#tracker')
  const onSite=async()=>/집을 짓는 중/.test(await activity.innerText())
  const complete=async()=>/1단계 완공/.test(await tracker.innerText())
  const play=async seconds=>{
    const frames=Math.round(seconds*fps)
    if(!film)return tick(frames)
    for(let i=0;i<frames;i++){
      await tick(1)
      const image=await page.screenshot({type:'jpeg',quality:93})
      if(!encoder.stdin.write(image))await once(encoder.stdin,'drain')
      count++
    }
  }
  async function waitFor(check,message){
    for(let i=0;i<8*90;i++){
      if(await check())return
      await play(.125)
    }
    assert.fail(message+' · '+await tracker.textContent()+' · '+await activity.textContent())
  }

  await page.goto(new URL('../에테르 섬.html',import.meta.url).href,{timeout:60000})
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  await tick(12)
  for(const key of ['people','person:5','home:3','homeBuild:5:3']){
    await tap(key)
    await tick(6)
  }
  assert.match(await tracker.innerText(),/가온 · 집터로 오는 중/)
  await snap('order')
  await tap('witness:5')
  await tick(12)
  assert.equal(await name.innerText(),'가온')
  assert.match(await activity.innerText(),/집터로 가는 중/)
  if(film){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
      '-vcodec','mjpeg','-i','pipe:0','-c:v','libx264','-crf','17','-preset','veryfast','-threads','4',
      '-pix_fmt','yuv420p','-movflags','+faststart','-an',out+'첫 지붕과 기도.mp4'],{stdio:['pipe','ignore','inherit']})
    encoded=once(encoder,'close')
  }
  await tap('pause')
  await play(.75)
  await snap('follow')
  await play(13.75)
  const prompt=page.locator('#witness .watchPrayer:visible')
  const hear=await prompt.getAttribute('data-act')
  assert.match(hear,/^hear:\d+$/)
  const id=Number(hear.split(':')[1])
  const who=await prompt.locator('b').innerText()
  await snap('request')
  await tap(hear)
  await play(3.5) // the decision panel freezes the world, not the film
  await snap('choice')
  await tap('answer:grant:'+id)
  const {w:result,prefs}=await state()
  const person=result.people.find(p=>p.id===id)
  const reply=prayerReply(result,person)
  assert.equal(prefs.speed,1)
  assert.equal(who,person.name+'의 기도')
  assert.equal(reply?.kind,'grant')
  assert.ok(Math.abs(reply.at-14.5)<.001)
  assert.equal(house(result).level,0)
  await play(.75)
  assert.equal(await name.innerText(),person.name)
  assert.equal(await page.locator('#witness .words').innerText(),reply.line)
  await snap('reply')
  console.log('Prayer',reply.at,person.name,reply.line)
  await play(1.75)
  await tap('depart')
  await play(.25)

  // The prayer may interrupt either the walk or the builder's first shift.
  // Follow the remaining steps if necessary, then watch the family lot.
  if(await tracker.locator('[data-act="witness:5"]').isVisible()){
    await tap('witness:5')
    await play(.125)
    await waitFor(onSite,'가온이 집터에 도착하지 않았습니다')
    await play(2)
    await snap('build')
    await tap('depart')
    await play(.25)
  }else{
    assert.match(await tracker.innerText(),/가온.*초 남음/)
    await snap('build')
  }
  await waitFor(complete,'집이 완공되지 않았습니다')
  await play(2.5)
  await tap('pause')
  await tick(6)
  const saved=await state()
  assert.ok(saved.prefs.paused)
  assert.equal(house(saved.w).level,1)
  const finish=saved.w.logs.find(e=>e.type==='upgrade'&&e.text.endsWith(house(saved.w).name+' 1단계 완공 · 목재 −4'))
  assert.ok(finish&&finish.time>17,'expected a completed first house after the walk')
  await snap('complete')
  if(film){
    encoder.stdin.end()
    assert.equal((await encoded)[0],0)
    console.log(count,'frames,',count/fps,'seconds')
  }
  await page.reload({timeout:60000})
  await tick(12)
  const resumed=await state()
  assert.ok(resumed.prefs.paused)
  assert.deepEqual(resumed.w,saved.w)
  assert.deepEqual(errors,[])
  console.log('Touch follow, prayer and exact reload passed.',finish.text,'at',finish.time,'saved at',saved.w.time)
}finally{
  if(encoder&&encoder.exitCode===null)encoder.kill()
  await browser.close()
}
