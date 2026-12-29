// Reproducible, unretouched photographs of the shipped single-file game.
// Use only the public controls and the rendered WebGL canvas. Run after
// release:web and review the photos in tools/press-preview before copying.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const p=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'no-preference'})
  await p.context().setOffline(true)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,180)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,150))})
  p.setDefaultTimeout(95000)
  await p.addInitScript(()=>{
    localStorage.setItem('gangnam:mute','1')
    localStorage.setItem('gangnam:quality','high')
    let next,clock=1000
    const raf=window.requestAnimationFrame.bind(window)
    // Wait for textures without advancing the simulation clock.
    window.requestAnimationFrame=fn=>{
      if(!window.hold)return raf(()=>{
        if(!window.first){
          window.first=true
          // A key arriving before the very first draw must not pause loading.
          for (const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code:'Escape'}))
        }
        fn(clock)
      })
      next=fn
      return 1
    }
    window.freeze=async()=>{window.hold=true;await new Promise(r=>raf(()=>raf(r)))}
    window.snapshot=([n,rate])=>{
      for(let i=0;i<n;i++)next(clock+=1000/rate)
      const canvas=document.getElementById('world')
      return canvas.toDataURL('image/jpeg',.97).split(',')[1]
    }
  })
  await p.goto(pathToFileURL('강남 드라이브.html').href)
  await p.waitForSelector('#loader',{state:'hidden'})
  assert.equal(await p.isVisible('#screen'),false)
  await p.waitForTimeout(2450)
  await p.evaluate(()=>freeze())
  const out='tools/press-preview'
  mkdirSync(out,{recursive:true})
  const capture=async(name,frames,lens,rate=16)=>{
    assert.equal(await p.textContent('#lenses button[aria-pressed=true]'),lens)
    const data=Buffer.from(await p.evaluate(pair=>snapshot(pair),[frames,rate]),'base64')
    assert(data.length>65000)
    writeFileSync(out+'/'+name+'.jpg',data)
    console.log(name,data.length)
  }
  const tap=key=>p.keyboard.press(key)
  await tap('p')
  if(process.argv.includes('--compare')){
    // reel.mjs starts at -430. Its sidewalk shot is the 107th frame.
    await capture('compare',107,'0전체',24)
  }else{
    await capture('sidewalk',64,'0전체')
    await tap('p')
    await tap('1')
    await capture('flute',27,'1만복')
    await tap('3')
    await capture('danbi',80,'3단비')
    await tap('n')
    await tap('p')
    await capture('after-dark',53,'0전체')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
