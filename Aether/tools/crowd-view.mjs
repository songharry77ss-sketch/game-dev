import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {createWorld,advance,getPerson,ERAS} from '../src/sim.js'
import {pack,unpack,defaults,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const arg=v=>process.argv.includes(v)
const mode=arg('dev')?'dev':arg('portable')?'portable':'web'
const url=arg('stable')?'http://127.0.0.1:5477/':mode==='dev'?'http://127.0.0.1:5478/':mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/'
const desktop=arg('pc')
const sample=arg('profile'), software=arg('cpu'), paced=arg('paced')
const out='studio/turns/crowd-'+(paced?'paced-':'')+(software?'cpu-':'')+(sample?'sample-':'')+(arg('before')?'before':mode)+(desktop?'-pc':'')+'/'
mkdirSync(out,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const fixture=createWorld(277),report=[],errors=[]
try{
  for(const [era,at,id,span] of [[5,2094,9,4.625],[8,8869,79,4.75],[9,15222,153,15.5]]){
    advance(fixture,at-1-fixture.time)
    const page=await browser.newPage({viewport:desktop?{width:1366,height:768}:{width:375,height:812},
      hasTouch:!desktop,isMobile:!desktop,serviceWorkers:'block'})
    page.on('pageerror',err=>{console.log(err.message);errors.push(err.message)})
    page.setDefaultTimeout(15000)
    page.setDefaultNavigationTimeout(75000)
    if(software)await page.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(key,opt){
        if(key==='2d'&&opt?.alpha===false)opt={...opt,willReadFrequently:true}
        return get.call(this,key,opt)
      }
    })
    await page.addInitScript(([key,data])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,data)
      const clock=performance.now.bind(performance)
      let now=1000,n=0
      const jobs=new Map()
      window.frameCost=[]
      // Permit the compositor to present between samples. The simulation
      // still advances 125 ms per tick, so these costs do not measure FPS.
      const nativeFrame=requestAnimationFrame.bind(window)
      window.present=async count=>{
        for(let i=0;i<count;i++){
          await new Promise(resolve=>nativeFrame(resolve))
          window.tick(1,true)
        }
      }
      performance.now=()=>now
      requestAnimationFrame=f=>{jobs.set(++n,f);return n}
      cancelAnimationFrame=i=>jobs.delete(i)
      window.tick=(count,measure)=>{
        for(let i=0;i<count;i++){
          now+=125
          const batch=[...jobs.values()]
          jobs.clear()
          const start=clock()
          batch.forEach(f=>f(now))
          if(measure)frameCost.push(clock()-start)
        }
      }
    },[SAVE_KEY,pack(fixture,{...defaults,paused:true,offline:false,music:false,sfx:false})])
    const hit=async k=>{
      const b=page.locator('[data-act="'+k+'"]:visible').first()
      if(desktop)await b.click()
      else await b.tap()
    }
    const nav=async k=>{await hit(k);await step(2)}
    const step=(c,measure=false)=>paced&&measure?page.evaluate(c=>present(c),c):page.evaluate(([c,m])=>tick(c,m),[c,measure])
    const snap=async s=>{await page.waitForTimeout(90);await page.screenshot({path:out+era+'-'+s+'.png'})}
    const ready=async()=>{await page.evaluate(()=>document.fonts.ready.then(()=>null));await page.waitForTimeout(450);await step(6)}
    const world=async()=>unpack(await readSlot(page)).w
    const visit=async()=>{await nav('people');await nav('person:'+id);await nav('witness:'+id)}
    await page.goto(url);await ready()
    await hit('pause');await step(10);await nav('pause');await step(6)
    const w=await world()
    assert.equal(w.era,era)
    if(era===9)await visit()
    else await nav('witness:'+id)
    await step(3)
    await snap('start')
    assert.equal(await page.locator('#witness .fateGate').getAttribute('data-target'),String(id))
    let session
    if(sample){
      session=await page.context().newCDPSession(page)
      await session.send('Profiler.enable')
      await session.send('Profiler.setSamplingInterval',{interval:500})
      await session.send('Profiler.start')
    }
    await hit('pause')
    let t=.25
    for(const end of [.625,1.25,2,Math.round(span*.73*8)/8,span]){
      await step(Math.round(8*(end-t)),true)
      t=end
      await snap(Math.round(end*8))
    }
    await hit('pause');await step(2)
    if(sample){
      const {profile}=await session.send('Profiler.stop')
      await session.detach()
      writeFileSync(out+era+'.cpuprofile',JSON.stringify(profile))
      const times=new Map()
      for(const f of profile.nodes){
        const k=(f.callFrame.url.split('/').at(-1).split('?')[0]||'other')+':'+(1+f.callFrame.lineNumber)+' '+f.callFrame.functionName
        times.set(k,(times.get(k)||0)+f.hitCount)
      }
      const top=Array.from(times).sort((a,b)=>b[1]-a[1]).slice(0,12)
      console.log(era,profile.samples.length,top)
    }
    const state=await world()
    const speech=await page.locator('#witness .speech').innerText()
    const values=await page.evaluate(()=>frameCost.sort((a,b)=>a-b))
    assert.ok(values.length>0,'No frame samples. Check for a dev server reload during this run.')
    assert.equal(state.time,at+span)
    assert.equal(getPerson(state,id).activity,'work')
    const result={era:ERAS[era].name,count:state.people.length,name:getPerson(state,id).name,speech:speech.replaceAll('\n',' '),
      frames:values.length,medianMs:+values[Math.floor(values.length*.5)].toFixed(2),p95Ms:+values[Math.floor(values.length*.95)].toFixed(2)}
    console.log(JSON.stringify(result))
    report.push(result)
    await page.reload();await ready()
    assert.deepEqual(await world(),state)
    assert.equal(await page.locator('#era').innerText(),ERAS[era].name)
    await page.close()
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'summary.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
