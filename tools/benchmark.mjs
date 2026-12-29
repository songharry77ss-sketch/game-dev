// Measures browser presentation intervals, not raw GPU-only render time.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {createServer} from 'vite'
const checkpoint=process.argv.includes('--checkpoint')
const dev=process.argv.includes('--dev')
const before=process.argv.includes('--before'), tag=dev?'dev':checkpoint?'control':before?'prior':'quality'
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5275,hmr:false,watch:null}}):null
await server?.listen()
const source=checkpoint?'tools/checkpoints/20261227-0100/강남 드라이브.html':'강남 드라이브.html'
const fingerprint=()=>dev?null:createHash('sha256').update(readFileSync(source)).digest('hex')
const buildSHA256=fingerprint()
const browser=await chromium.launch({channel:'chrome',headless:true,timeout:120000})
const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
page.setDefaultTimeout(100000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,450)))
page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,800));console.log(errors.at(-1))}})
const snap=name=>page.screenshot({path:'tools/'+tag+'-'+name+'.jpg',quality:97})
try{
 if(!dev)await page.context().setOffline(true)
 await page.addInitScript(()=>{try{localStorage.setItem('gangnam:quality','high');localStorage.setItem('gangnam:night','0');localStorage.setItem('gangnam:mute','1')}catch{}})
 await page.goto(server?.resolvedUrls.local[0]??pathToFileURL(source).href)
 await page.waitForSelector('#loader',{state:'hidden'})
 const stats=await page.evaluate(()=>{
   const el=document.getElementById('world'),gl=el.getContext('webgl2')
   const ext=gl.getExtension('WEBGL_debug_renderer_info')
   return {width:el.width,height:el.height,preset:document.getElementById('quality').value,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL2'}
 })
 console.log(stats)
 const measure=async name=>{
   const report=await page.evaluate(async scene=>{
     const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
     const warm=performance.now()
     for(let i=0;i<72||performance.now()-warm<3200;i++)await frame()
     if(scene==='promenade'){
       // Keep the whole sample inside the 8.5 s active tracking shot.
       for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code:'KeyP',bubbles:true}))
       const entered=await frame()
       while(await frame()-entered<640){}
     }
     const durations=[]
     const start=await frame()
     let last=start
     do{const next=await frame();if(next>last)durations.push(next-last);last=next}while(last-start<6000||durations.length<50)
     const ordered=durations.slice().sort((a,b)=>a-b)
     const round=x=>Math.round(x*100)/100
     return {frames:durations.length,seconds:round((last-start)/1000),fps:round(durations.length*1000/(last-start)),medianMs:round(ordered[Math.floor(ordered.length*.5)]),p95Ms:round(ordered[Math.ceil(ordered.length*.95)-1]),durations:durations.map(round)}
   },name)
   const {durations,...summary}=report
   console.log(name,summary)
   stats[name]=report
   await snap(name)
 }
 await page.keyboard.press('r')
 await page.keyboard.press('h')
 await measure('day')
 await page.keyboard.press('n')
 await measure('night')
 await page.keyboard.press('n')
 await measure('promenade')
 await page.keyboard.press('h')
 await page.keyboard.press('r')
 await page.keyboard.down('w')
 await page.waitForSelector('#talk',{state:'visible'})
 await page.keyboard.up('w')
 await page.keyboard.press('e')
 await page.waitForSelector('#dialogue',{state:'visible'})
 await page.waitForTimeout(950)
 await snap('talk')
 await page.keyboard.press('h')
 await snap('portrait')
 if(errors.length)throw Error(errors[0])
 if(fingerprint()!==buildSHA256)throw Error('Build changed during benchmark')
 writeFileSync('tools/'+tag+'-benchmark.json',JSON.stringify({...stats,buildSHA256},null,2))
 console.log('Done')
}finally{await browser.close();await server?.close()}
