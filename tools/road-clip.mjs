// Record the offline time attack with the same frame clock as reel.mjs.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='tools/.trailer'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',timeout:120000})
let encoder
try{
  const page=await browser.newPage({viewport:{width:1440,height:810}})
  page.setDefaultTimeout(120000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.context().setOffline(true)
  await page.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    const raf=requestAnimationFrame.bind(window)
    let step,time=0,paused=false
    window.requestAnimationFrame=fn=>{
      if(!paused)return raf(t=>{time=t;fn(t)})
      step=fn
      return 1
    }
    window.begin=async()=>{paused=true;await new Promise(r=>raf(()=>raf(r)))}
    window.tick=n=>{
      const send=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{bubbles:true,code}))
      if(n===0)send('KeyW',true)
      if(n===114){for(let i=0;i<2;i++){send('KeyC',true);send('KeyC',false)}}
      step(time+=1000/24)
      return {kmh:Number(document.querySelector('#speed').textContent),image:document.querySelector('#world').toDataURL('image/jpeg',.966).split(',')[1]}
    }
  })
  await page.goto(pathToFileURL('강남 드라이브.html').href)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1600)
  await page.keyboard.press('t')
  await page.click('#startRace')
  await page.waitForTimeout(950)
  await page.evaluate(()=>begin())
  encoder=spawn('ffmpeg',['-y','-loglevel','error','-threads','2','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','-','-an','-threads','2','-vcodec','libx264','-pix_fmt','yuv420p','-crf','14','-preset','veryfast',dir+'/time-attack.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
  const ended=once(encoder,'exit')
  const speeds=[]
  for(let i=0;i<192;i++){
    const {kmh,image}=await page.evaluate(n=>tick(n),i)
    const bytes=Buffer.from(image,'base64')
    speeds.push(kmh)
    if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain')
    if([0,72,126,183].includes(i)){
      writeFileSync(dir+'/chase-'+i+'.jpg',bytes)
      console.log(i,kmh)
    }
  }
  encoder.stdin.end()
  assert.equal((await ended)[0],0)
  assert.ok(Math.max(...speeds)>50)
  assert.deepEqual(errors,[])
  writeFileSync(dir+'/speeds.json',JSON.stringify(speeds))
  console.log('Time attack recorded, peak',Math.max(...speeds),'km/h')
}finally{encoder?.stdin.end();await browser.close()}
