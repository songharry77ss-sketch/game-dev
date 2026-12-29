// The medieval sprites are loaded lazily both on HTTP and in the local file.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {advance,createWorld} from '../src/sim.js'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const w=createWorld(277)
while(w.era<5&&w.time<28800&&w.people.length)advance(w,10)
assert.equal(w.era,5)
assert.equal(w.upgrades.house,0)
try{
  for(const portable of [false,true]){
    const url=portable?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    const errors=[],files=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('response',r=>{if(!r.ok())errors.push(r.status());files.push(r.url().split('/').at(-1).slice(-40))})
    await p.addInitScript(([key,raw])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,raw)
      if(location.protocol==='file:')Object.defineProperty(Uint8Array,'fromBase64',{value:undefined})
      window.housePaints=0
      const draw=CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage=function(pic,...args){
        if(this.canvas.id==='world'&&pic instanceof HTMLImageElement&&pic.naturalWidth===1536&&args[2]===508)window.housePaints++
        return draw.call(this,pic,...args)
      }
    },[SAVE_KEY,pack(w,{...defaults,paused:true,music:false,sfx:false})])
    const tap=id=>p.locator('[data-act="'+id+'"]').first().tap()
    await p.goto(url)
    assert(!files.includes('cottages.webp'))
    await tap('civ')
    const image=p.locator('.upgrade .building').first()
    const size=await image.evaluate(async n=>{
      const i=new Image()
      i.src=getComputedStyle(n).backgroundImage.split('"')[1]
      await i.decode()
      return [i.naturalWidth,i.naturalHeight]
    })
    assert.deepEqual(size,[1536,1024])
    await tap('build:house')
    await p.waitForFunction(()=>window.housePaints>0)
    assert.equal(unpack(await readSlot(p)).w.upgrades.house,1)
    await p.reload()
    await p.waitForFunction(()=>window.housePaints>0)
    assert.equal(unpack(await readSlot(p)).w.upgrades.house,1)
    assert.deepEqual(errors,[])
    console.log(portable?'portable atob fallback':'web','medieval upgrade, landscape and reload OK')
    await p.context().close()
  }
}finally{await browser.close()}
