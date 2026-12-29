// Compare cropped drawing against full rendering at the same camera and time.
// Only temporary browser canvases and a Vite server are used.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const server=await createServer({server:{host:'127.0.0.1',port:5454,strictPort:true,watch:null,hmr:false},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const page=await browser.newPage()
  await page.route('**/study.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Study</title>'}))
  await page.goto(server.resolvedUrls.local[0]+'study.html')
  const stats=await page.evaluate(async()=>{
    const {scenes}=await import('/src/epochs.js')
    const {environment,drawFire,lighting}=await import('/src/nature.js')
    const canvas=document.createElement('canvas')
    canvas.width=320;canvas.height=196
    const c=canvas.getContext('2d',{willReadFrequently:true})
    let calls=0
    for(const method of ['stroke','drawImage']){
      const real=c[method].bind(c)
      c[method]=(...args)=>{calls++;real(...args)}
    }
    const out={cases:0,pixels:0,changed:0,full:0,clipped:0,field:null}
    const all=()=>true
    for(let era=0;era<10;era++){
      const scene=scenes[era]
      const [fx,fy]=scene.fire||[804,444]
      const [vx,vy]=scene.falls||[1441,215]
      const tests=[[793,496,.202],[145,316,6.5],[vx,vy-42,1.6],[vx-118,vy+60,3.4],
        [1404,609,3.11],[627,971,4.3],[fx,fy-44,1.7],[fx-115,fy-170,3.8],
        [fx+90,fy+41,4],[420,329,2.8],[1386,258,4.2],[1112,236,3.7]]
      for(const [i,[x,y,z]] of tests.entries())for(const time of [92.72,41.35]){
        const w={era,time,rainUntil:i%2?120:0}
        const t=49.743*era+time
        const paint=visible=>{
          calls=0
          c.setTransform(1,0,0,1,0,0)
          c.fillStyle='#795741';c.fillRect(0,0,320,196)
          c.setTransform(z,0,0,z,160.36-x*z,98.71-y*z)
          environment(c,t,w,scene,visible)
          drawFire(c,t,scene,visible)
          lighting(c,t,w,scene,visible)
          return new Uint32Array(c.getImageData(0,0,320,196).data.buffer)
        }
        const a=paint(all),before=calls,b=paint(undefined)
        out.cases++;out.pixels+=a.length;out.full+=before;out.clipped+=calls
        if(era===3&&i===1&&time>90)out.field={before,after:calls}
        for(let j=0;j<a.length;j++)if(a[j]!==b[j]){
          if(!out.changed)out.first={era,x,y,z,time,pixel:j}
          out.changed++
        }
      }
    }
    return out
  })
  console.log(stats)
  assert.equal(stats.changed,0)
  assert.equal(stats.cases,240)
  assert.ok(stats.field.after<stats.field.before/5)
}finally{await browser?.close();await server.close()}
