// The two renderer instances visit identical actors, positions and headings.
// Force a complete depth and colour clear for the reference only. Compare
// actual pixels, including old surfaces after the nine-entry cache turns over.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const server=await createServer({server:{host:'127.0.0.1',port:5456,strictPort:true,watch:null,hmr:false},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const page=await browser.newPage()
  await page.route('**/study.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Study</title>'}))
  await page.goto(server.resolvedUrls.local[0]+'study.html')
  const stats=await page.evaluate(async()=>{
    const reference=await import('/src/villagers.js?fullclear')
    const candidate=await import('/src/villagers.js?rowclear')
    const out={samples:0,pixels:0,changed:0,fullBytes:0,rowBytes:0}
    let full=false
    for(const ctor of [Float32Array,Uint32Array]){
      const fill=ctor.prototype.fill
      ctor.prototype.fill=function(v,start,end){
        if(this.length!==824*780||start===undefined)return fill.call(this,v,start,end)
        if(full){
          out.fullBytes+=this.byteLength
          return fill.call(this,v)
        }
        out.rowBytes+=4*Math.max(0,end-start)
        return fill.call(this,v,start,end)
      }
    }
    const canvas=document.createElement('canvas')
    canvas.width=824;canvas.height=780
    const c=canvas.getContext('2d',{willReadFrequently:true})
    const actions=['idle','walk','sow','harvest','tend','bundle','build','sing','hospital','visit','care','ritual','scared','talk','cradle','play','learn','eat','love','work']
    for(let i=0;i<80;i++){
      const act=actions[i%actions.length],time=947+i*.419
      const p={id:i+1,age:act==='cradle'?0:act==='play'?5:act==='learn'?11:act==='harvest'?70:[24,61,42,28][i%4],
        sex:i%3?'여':'남',job:['farmer','woodcutter','scholar','priest','healer'][i%5],activityStart:time-1.47}
      const dir={x:Math.cos(i*2.1),y:Math.sin(i*2.1)}
      const face={speaking:i%3===0,time,expression:'sad'}
      const render=(lib,all)=>{
        full=all
        c.clearRect(0,0,824,780)
        lib.drawVillager(c,p,332,505,433,time,act,dir,Math.floor(i/8),face,true)
        return new Uint32Array(c.getImageData(0,0,824,780).data.buffer)
      }
      const a=render(reference,true),b=render(candidate,false)
      out.samples++;out.pixels+=a.length
      let visible=0
      for(let j=0;j<a.length;j++){
        if(a[j])visible++
        if(a[j]!==b[j]){
          if(!out.changed)out.first={i,act,j}
          out.changed++
        }
      }
      if(visible<100)throw Error('No visible person in '+act)
    }
    return out
  })
  console.log(stats)
  assert.equal(stats.changed,0)
  assert.ok(stats.fullBytes>0&&stats.rowBytes>0&&stats.rowBytes<stats.fullBytes)
}finally{await browser?.close();await server.close()}
