// Sample the actual in-game camera, advancing one display frame at a time.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync } from 'node:fs'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const page=await browser.newPage({viewport:{width:1280,height:720}})
mkdirSync('preview',{recursive:true})
const fps=24, duration=14
await page.addInitScript(()=>{
  let callbacks=[],stamp
  window.requestAnimationFrame=fn=>callbacks.push(fn)
  window.moveFrame=dt=>{
    stamp=(stamp??performance.now())+dt
    const now=callbacks;callbacks=[]
    for(const f of now)f(stamp)
  }
})
await page.goto(new URL('../에테르 섬.html',import.meta.url).href)
await page.waitForTimeout(380)
await page.evaluate(()=>window.moveFrame(40))
await page.keyboard.press('h')
const film=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','-','-ss','1.7','-i','public/ambience.mp3','-t',String(duration),'-af','volume=0.5,afade=t=in:d=0.5,afade=t=out:st=13:d=1','-c:v','libx264','-threads','3','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','preview/valley.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
const completed=once(film,'exit')
try{
  for(let i=0;i<fps*duration;i++){
    const frame=await page.evaluate(dt=>{
      window.moveFrame(dt)
      return document.querySelector('#world').toDataURL('image/jpeg',.94).split(',')[1]
    },1000/fps)
    if(!film.stdin.write(Buffer.from(frame,'base64')))await once(film.stdin,'drain')
  }
}finally{film.stdin.end();await browser.close()}
console.log('Preview',await completed)
