// Run the same night view ABBA before and after the local light cutoff.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='tools/lamp-test'
mkdirSync(out,{recursive:true})
const dev=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5215,watch:null,hmr:false},
  plugins:[{name:'night-perf',transform(src,path){
    if(path.endsWith('/src/world.js'))return "import {limitLocalLights} from '../tools/lamp-test/local-lights.js'\n"+
      src.replace('export function makeWorld(canvas,data,drive){',
        '$&\n  if (location.search.includes("optimized")) limitLocalLights()')
  }}]})
await dev.listen()
const browser=await chromium.launch({channel:'chrome',timeout:110000})
try{
  const results=[]
  for(const variant of ['stock','optimized','optimized','stock']){
    const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,200))})
    p.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text().slice(0,460))}})
    await p.addInitScript(()=>{
      for(const [k,v] of Object.entries({quality:'high',night:1,mute:1}))localStorage.setItem('gangnam:'+k,String(v))
      window.tick=requestAnimationFrame.bind(window)
      window.requestAnimationFrame=cb=>tick(()=>cb(1000))
    })
    await p.goto(dev.resolvedUrls.local[0]+'?'+variant)
    await p.waitForSelector('#loader',{state:'hidden',timeout:70000})
    await p.keyboard.press('h')
    const stats=await p.evaluate(async()=>{
      const frame=()=>new Promise(r=>tick(r))
      const warm=await frame()
      do{await frame()}while(performance.now()-warm<4200)
      const start=await frame(),d=[]
      let t=start
      do{
        const now=await frame()
        if(now>t)d.push(now-t)
        t=now
      }while(t-start<4500)
      d.sort((a,b)=>a-b)
      const gl=document.querySelector('#world').getContext('webgl2')
      if(gl.drawingBufferWidth!==1920)throw Error('Unexpected viewport')
      return {fps:+(d.length*1000/(t-start)).toFixed(2),frames:d.length,
        p95:+d[Math.ceil(.95*d.length)-1].toFixed(2)}
    })
    assert.deepEqual(errors,[])
    const row={variant,...stats}
    console.log(row)
    results.push(row)
    await p.screenshot({path:out+'/'+variant+results.length+'.png'})
    writeFileSync(out+'/timings.json',JSON.stringify(results,null,2))
    await p.close()
  }
}finally{await browser.close();await dev.close()}
