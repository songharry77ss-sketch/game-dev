// Repeat a real first session with a fresh browser profile per viewport.
// node tools/boot-play.mjs [url|portable] [label] [pc|touch]
import {chromium} from 'playwright'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const source=process.argv[2]||'http://127.0.0.1:5275/'
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source
const label=process.argv[3]||'current'
const out='studio/boot/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
try{
  for(const profile of (process.argv[4]?[process.argv[4]]:['pc','touch'])){
    const mobile=profile==='touch'
    const prefix=out+label+'-'+profile
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1})
    p.setDefaultTimeout(35000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url().split('/').pop().slice(-60))})
    await p.addInitScript(()=>{
      const m=window.bootStats={frames:[],busy:[],events:[],world:0}
      function update(now){if(m.frames.length<1200)m.frames.push(now);requestAnimationFrame(update)}
      requestAnimationFrame(update)
      if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
        new PerformanceObserver(list=>list.getEntries().forEach(e=>m.busy.push([Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true})
      }
      for(const event of ['pointerdown','click'])document.addEventListener(event,e=>m.events.push([event,e.target.closest('[data-act]')?.dataset.act,Math.round(performance.now())]),true)
      // Observe the first actual painted island, not the empty blue placeholder.
      const draw=CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
        const result=draw.call(this,img,...args)
        if(this.canvas.id==='world'&&img instanceof HTMLImageElement&&img.naturalWidth&&args[2]===1586){
          m.world=Math.round(performance.now())
          CanvasRenderingContext2D.prototype.drawImage=draw
        }
        return result
      }
    })
    const btn=id=>p.locator('[data-act="'+id+'"]').first()
    const press=id=>mobile?btn(id).tap():btn(id).click()
    const snap=name=>p.screenshot({path:prefix+'-'+name+'.png'})
    const stats=()=>p.evaluate(()=>{
      const m=window.bootStats
      const nav=performance.getEntriesByType('navigation')[0]
      const files=performance.getEntriesByType('resource').filter(r=>!r.name.startsWith('data:')).map(r=>[r.name.split('/').at(-1).slice(-68),r.encodedBodySize,Math.round(r.startTime),Math.round(r.responseEnd)])
      return {...m,dom:Math.round(nav.domContentLoadedEventEnd),loaded:Math.round(nav.loadEventEnd),paints:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]),bytes:files.reduce((n,r)=>n+r[1],0),files}
    })
    const start=Date.now()
    await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000})
    const dcl=Date.now()-start
    await press('pause')
    const pause=Date.now()-start-dcl
    const slot=async()=>unpack(await readSlot(p))
    const first=await slot()
    assert(first.prefs.paused)
    await p.waitForFunction(()=>window.bootStats.world>0)
    await p.waitForLoadState()
    await p.waitForTimeout(480)
    const initial=await stats()
    if(!label.startsWith('before')){
      assert(!initial.files.some(r=>/cottages\.|hearth\.|valley\./.test(r[0])))
      if(source!=='portable')assert(initial.bytes<5900000,'Unexpectedly large startup transfer')
    }
    console.log(profile,'DOM+pause',dcl,pause,'world',initial.world,'frame',Math.round(initial.frames[0]),'load',initial.loaded,'bytes',initial.bytes,'long tasks',initial.busy.slice(0,6),initial.files.map(r=>r.slice(0,2)))
    await snap('village')
    if(!label.startsWith('before')){
      await p.waitForTimeout(1250)
      const idleFPS=await p.evaluate(async()=>{
        const d=CanvasRenderingContext2D.prototype.drawImage
        let count=0
        CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
          if(this.canvas.id==='world'&&img instanceof HTMLImageElement&&args[2]===1586)count++
          return d.call(this,img,...args)
        }
        const start=performance.now()
        await new Promise(resolve=>setTimeout(resolve,1150))
        CanvasRenderingContext2D.prototype.drawImage=d
        return 1000*count/(performance.now()-start)
      })
      console.log('paused landscape redraws/s',idleFPS.toFixed(2))
      assert(idleFPS>0&&idleFPS<8)
    }
    await press('people')
    await press('person:1')
    await p.locator('#layer [data-act="witness:1"]').click()
    await press('speed:2')
    await p.locator('#witness').waitFor()
    const since=await p.evaluate(()=>performance.now())
    await p.waitForTimeout(1700)
    await snap('look')
    await press('pause')
    const end=await stats()
    const frames=end.frames.filter(t=>t>since)
    const fps=Math.round(1000*(frames.length-1)/(frames.at(-1)-frames[0]))
    const saved=await slot()
    assert(saved.prefs.paused&&saved.w.time>first.w.time)
    console.log('observation frames/s',fps,'world seconds',saved.w.time.toFixed(2))
    writeFileSync(prefix+'.json',JSON.stringify({profile,dcl,pause,initial,end,fps},null,2))
    await p.reload({waitUntil:'domcontentloaded',timeout:60000})
    await btn('pause').waitFor()
    await p.waitForFunction(()=>window.bootStats.world>0)
    const reloaded=await slot()
    assert.equal(reloaded.w.time,saved.w.time)
    assert.equal(reloaded.w.people[0].name,saved.w.people[0].name)
    assert.deepEqual(errors,[])
    await p.context().close()
  }
}finally{await browser.close()}
