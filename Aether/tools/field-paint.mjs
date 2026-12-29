// Measure frame callback work, not physical refresh rate or GPU completion.
// Each view starts at the same saved moment, in an empty storage partition.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {advance,createWorld} from '../src/sim.js'
import {SAVE_KEY,pack,defaults,unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
import {readFileSync} from 'node:fs'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const paced=process.argv.includes('--paced')
const probe=process.argv.includes('--isolate')
const server=probe?await (await import('vite')).createServer({logLevel:'error',server:{host:'127.0.0.1',port:5452,strictPort:true,hmr:false,watch:null}}):null
const base=probe?'http://127.0.0.1:5452/':process.argv.slice(2).find(arg=>arg!=='--paced')||'http://127.0.0.1:5275/'
const world=advance(createWorld(228),951)
const results=[]
try{
  await server?.listen()
  // Remove one visual layer at a time in test responses only. Never persist
  // an instrumented renderer to a release or let it affect capture sessions.
  const cases={all:[],stalks:['this.roofs?.drawFront(this.reduce,y)','this.roofs?.drawFront(this.reduce)'],weather:['lighting(c,time,w,scene)'],
    water:['environment(c,this.t,w,scene)'],farm:['drawSettlement(c,this.t,w,scene,subjects,this.lot)'],
    subject:['drawVillager(c,p,x,y,this.personHeight(y),a.frame,action,a.dir,w.era,a.face,a===portrait||a===partner)'],repeat:[]}
  for(const [width,height,dpr,layer] of probe?Object.keys(cases).map(layer=>[1366,768,1,layer]):[[390,844,2],[1366,768,1]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:dpr===2,isMobile:dpr===2})
    if(probe){
      let src=readFileSync(new URL('../src/map.js',import.meta.url),'utf8')
      for(const call of cases[layer]){
        assert.equal(src.split(call).length,2,call)
        src=src.replace(call,'void 0')
      }
      await page.route('**/src/map.js',r=>r.fulfill({body:src,contentType:'text/javascript; charset=utf-8'}))
    }
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(([key,raw])=>{
      localStorage.setItem(key,raw)
      const callbacks=[],wall=performance.now.bind(performance)
      let now=1000
      performance.now=()=>now
      const request=window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame=f=>callbacks.push(f)
      window.pacedFrames=async n=>{
        const times=[],intervals=[]
        let prev=0
        for(let i=0;i<n;i++){
          await new Promise(resolve=>request(resolve))
          const t=wall()
          if(i)intervals.push(t-prev)
          times.push(window.framesAt(1,1000/60)[0])
          prev=t
        }
        return {times,intervals}
      }
      window.framesAt=(n,ms=125)=>{
        const times=[]
        for(let i=0;i<n;i++){
          now+=ms
          const from=wall()
          callbacks.splice(0).forEach(f=>f(now))
          times.push(wall()-from)
        }
        return times
      }
    },[SAVE_KEY,pack(world,{...defaults,music:false,sfx:false,offline:false,paused:true})])
    await page.goto(base)
    await page.waitForTimeout(650)
    await page.evaluate(()=>window.framesAt(4))
    const click=async id=>{
      const b=page.locator('[data-act="'+id+'"]:visible').last()
      if(dpr===2)await b.tap()
      else await b.click()
      await page.evaluate(()=>window.framesAt(2))
    }
    for(const command of ['people','person:11','follow:11','witness:11','pause'])await click(command)
    await page.evaluate(()=>window.framesAt(46))
    const {times,intervals}=await page.evaluate(paced=>paced?window.pacedFrames(180):{times:window.framesAt(180,1000/60)},paced)
    const text=await page.locator('#witness').innerText()
    assert(text.includes('하늘아, 네가 심은 게 다 익었어.'))
    await page.evaluate(()=>window.framesAt(10))
    await click('pause')
    const {w}=unpack(await readSlot(page))
    const harvest=w.logs.find(l=>l.homeId===7)
    assert.deepEqual([harvest.personId,harvest.sowerId,harvest.food],[11,12,30])
    const sorted=times.slice().sort((a,b)=>a-b)
    const percent=p=>+sorted[Math.ceil(p*sorted.length)-1].toFixed(2)
    const row={width,height,dpr,samples:times.length,medianMs:percent(.5),p95Ms:percent(.95),above33ms:times.filter(t=>t>33.33).length}
    if(probe)Object.assign(row,{layer,totalMs:Math.round(times.reduce((a,b)=>a+b)),stalls:times.map((t,i)=>t>70?i:null).filter(i=>i!==null)})
    if(intervals){
      intervals.sort((a,b)=>a-b)
      row.intervalMedian=+intervals[89].toFixed(2)
      row.intervalP95=+intervals[170].toFixed(2)
    }
    results.push(row)
    console.log(probe?JSON.stringify(row):row)
    assert.deepEqual(errors,[])
    await page.close()
  }
  mkdirSync('studio/turns',{recursive:true})
  writeFileSync('studio/turns/field-paint'+(probe?'-isolated':'')+(paced?'-paced':'')+'.json',JSON.stringify(results,null,2)+'\n')
}finally{await browser.close();await server?.close()}
