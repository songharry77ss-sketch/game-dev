// Film the in-game era preview at a deterministic 24 fps. Nothing is recorded
// from the desktop. Only the game canvas and its two localized titles appear.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const width = 1600, height = 1000, fps = 24
const shots = [3, 2, 2, 2, 2, 2, 2, 2, 3.5, 3.5]
const duration = shots.reduce((a,b) => a+b, 0)
const shell = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const vite = await createServer({
  root, configFile:false, logLevel:'error',
  server:{ host:'127.0.0.1', port:5341, hmr:false, watch:null },
  optimizeDeps:{ noDiscovery:true, include:[] },
})
let browser, encoder, finished
try {
  await vite.listen()
  browser = await chromium.launch(existsSync(shell) ? { executablePath:shell } : {})
  const page = await browser.newPage({ viewport:{ width, height } })
  const errors = []
  page.on('pageerror', error => errors.push(error))
  await page.addInitScript(() => {
    let pending = [], stamp, seed = 120376
    Math.random = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
    window.requestAnimationFrame = cb => pending.push(cb)
    window.advanceFilm = ms => {
      stamp = (stamp ?? performance.now()) + ms
      const queue = pending
      pending = []
      for (const callback of queue) callback(stamp)
    }
  })
  await page.goto(vite.resolvedUrls.local[0])
  await page.waitForSelector('[data-act=eras]', {state:'attached', timeout:8000})
  await page.evaluate(async ({width,height,fps,duration}) => {
    const { loadPlate } = await import('/src/epochs.js')
    await loadPlate(0).decode()
    window.advanceFilm(40)
    document.querySelector('[data-act=eras]').click()
    document.querySelector('[data-act="preview:0"]').click()
    await document.fonts.ready
    // Pre-roll the clock so the passenger jet crosses during the modern scene.
    for(let i=0;i<64;i++) window.advanceFilm(125)
    const scene = document.querySelector('#world')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c = canvas.getContext('2d', {alpha:false})
    c.imageSmoothingQuality = 'high'
    const shade = c.createLinearGradient(0,0,0,height)
    shade.addColorStop(0,'#090f181f')
    shade.addColorStop(.14,'#090e1800')
    shade.addColorStop(.68,'#080b1100')
    shade.addColorStop(.79,'#080b113d')
    shade.addColorStop(.89,'#070912a9')
    shade.addColorStop(1,'#070911db')
    const ease = x => { x=Math.min(1,Math.max(0,x));return x*x*(3-2*x) }
    let age, title, technology
    window.beginShot = async i => {
      await loadPlate(i).decode()
      const index = parseInt(document.querySelector('#period').textContent,10)-1
      if(index!==i) throw Error('Era preview does not match requested shot ' + i)
      age = i
      title = document.querySelector('#demoName').textContent
      technology = document.querySelector('#demoTech').textContent
      if(!title || !technology) throw Error('Missing era captions')
      return [title,technology]
    }
    window.picture = ([frame,local,length]) => {
      window.advanceFilm(1000/fps)
      const time=frame/fps, elapsed=local/fps, left=(length-local)/fps
      const push=Math.sin(Math.PI*time/duration)**2
      const zoom=1+push*.052
      const x=(width-width*zoom)*.52, y=(height-height*zoom)*.43
      c.drawImage(scene,x,y,width*zoom,height*zoom)
      c.fillStyle=shade
      c.fillRect(0,0,width,height)
      c.save()
      c.textAlign='center'
      c.shadowColor='#08080acf';c.shadowBlur=8;c.shadowOffsetY=2
      const enter=ease((elapsed-.05)/.34)
      c.globalAlpha=enter*ease(left/.15)
      c.fillStyle='#fffaeb'
      c.font='bold 52px "Batang","Malgun Gothic",serif'
      c.letterSpacing='2px'
      c.fillText(title,width/2,861+6*(1-enter))
      c.font='600 26px "Malgun Gothic",sans-serif'
      c.letterSpacing='1px'
      c.fillStyle='#ffdda2'
      c.fillText(technology,width/2,907+4*(1-enter))
      c.restore()
      // One notch per age, including the present age in bright gold.
      c.save();c.translate(width/2,949)
      c.fillStyle='#e4d6ae61';c.fillRect(-171,-.5,342,1)
      for(let i=0;i<10;i++){
        const current=i===age
        c.save();c.translate(38*(i-4.5),0);c.rotate(Math.PI*.25)
        const half=current?5:2.8
        c.fillStyle=current?'#fff0b8':i<age?'#d1ae71':'#88867d'
        if(current){c.shadowColor='#ffbf51';c.shadowBlur=10}
        c.fillRect(-half,-half,half*2,half*2)
        c.restore()
      }
      c.restore()
      const fade = 1 - ease((time+.18)/.44)*ease((duration-time)/.65)
      if(fade>0){
        c.fillStyle='rgba(6,9,14,'+fade+')'
        c.fillRect(0,0,width,height)
      }
      return canvas.toDataURL('image/jpeg',.956).split(',')[1]
    }
  }, {width,height,fps,duration})
  mkdirSync(root+'preview',{recursive:true})
  encoder = spawn('ffmpeg', [
    '-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','-','-i','public/music.mp3','-ss','1','-i','public/ambience.mp3',
    '-filter_complex','[1:a]volume=0.88[score];[2:a]volume=0.17[air];[score][air]amix=inputs=2:normalize=0,afade=t=in:d=0.4,afade=t=out:st=22.6:d=1.4[mix]',
    '-map','0:v','-map','[mix]','-t',String(duration),'-c:v','libx264','-threads','4',
    '-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k',
    '-movflags','+faststart','preview/ages.mp4',
  ], {cwd:root,windowsHide:true,stdio:['pipe','ignore','inherit']})
  finished = once(encoder,'exit')
  encoder.stdin.on('error',e=>errors.push(e))
  let frame=0
  for(const [i,seconds] of shots.entries()){
    if(i)await page.keyboard.press('ArrowRight')
    console.log(i, ...(await page.evaluate(i=>window.beginShot(i),i)))
    for(let j=0;j<seconds*fps;j++){
      if(errors.length)throw errors[0]
      const data=await page.evaluate(args=>window.picture(args),[frame++,j,seconds*fps])
      if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain')
    }
  }
  encoder.stdin.end()
  const [status]=await finished
  if(status!==0)throw Error('Video encoding failed: '+status)
  console.log('preview/ages.mp4',frame,'frames')
}finally{
  if(encoder && !encoder.stdin.writableEnded)encoder.stdin.end()
  await browser?.close()
  await vite.close()
}
