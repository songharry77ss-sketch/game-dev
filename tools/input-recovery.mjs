// node tools/input-recovery.mjs
// Run against the local Vite source without rebuilding or modifying a release.
// Chromium's headless tabs may stay focused, so dispatch focus changes
// explicitly. Movement is checked through the game's own speed readout.
import assert from 'node:assert/strict'
import {mkdtemp,realpath,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const temp=await realpath(tmpdir())
const cache=await mkdtemp(join(temp,'gangnam-input-'))
let server,browser
try{
  server=await createServer({
    configFile:false,cacheDir:cache,logLevel:'error',
    server:{host:'127.0.0.1',port:5297,watch:null,hmr:false}
  })
  await server.listen()
  browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:90000})
  const context=await browser.newContext({
    viewport:{width:390,height:740},hasTouch:true,reducedMotion:'reduce'
  })
  const page=await context.newPage()
  const touch=await context.newCDPSession(page)
  const failures=[]
  page.setDefaultTimeout(75000)
  page.on('pageerror',error=>failures.push(error.message))
  await page.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','low')
    localStorage.setItem('gangnam:mute','1')
    // Give physics a fixed number of steps independent of GPU speed. The
    // browser continues to schedule input and pointer events normally.
    const raf=window.requestAnimationFrame.bind(window)
    let frame,now=1000
    window.requestAnimationFrame=callback=>{
      if(callback.name!=='frame')return raf(callback)
      if(!frame)return raf(()=>{frame=callback;frame(now)})
      frame=callback
      return 1
    }
    window.stepInputTest=n=>{
      for(let i=0;i<n;i++)frame(now+=80)
      return Number(document.querySelector('#speed').textContent)
    }
    // Simulate a platform omitting the secondary capture-loss notification.
    window.addEventListener('lostpointercapture',e=>{
      if(window.skipCaptureLoss&&e.target.matches?.('[data-key]'))e.stopImmediatePropagation()
    },true)
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#loader',{state:'hidden'})
  const speed=n=>page.evaluate(n=>window.stepInputTest(n),n)
  const key=page.keyboard
  const box=await page.locator('[data-key="KeyW"]').boundingBox()
  assert.ok(box,'Forward touch control is not visible')
  const point={id:1,x:box.x+box.width/2,y:box.y+box.height/2}
  const finger=type=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchStart'?[point]:[]
  })
  const blur=async()=>{
    await page.evaluate(()=>{
      window.dispatchEvent(new Event('blur'))
      window.dispatchEvent(new Event('focus'))
    })
    if(await page.isVisible('#screen'))await key.press('Escape')
  }
  async function check(name,moving,steps=5){
    const km=await speed(steps)
    const ok=Number.isFinite(km)&&(moving?km>0:km===0)
    console.log(ok?'PASS':'FAIL',name,km+' km/h')
    if(!ok)failures.push(name)
  }
  // A second keydown before keyup is a hardware auto-repeat in Playwright.
  for(const transition of ['blur','pause']){
    await key.press('r')
    await key.down('w')
    await check(transition+' initial walk',true)
    if(transition==='blur')await blur()
    else{await key.press('Escape');await key.press('Escape')}
    await check(transition+' clears movement',false)
    await key.down('w')
    await check(transition+' ignores stale repeat',false)
    await key.up('w')
  }
  for(const end of ['touchEnd','touchCancel']){
    await key.press('r')
    await finger('touchStart')
    await check(end+' initial walk',true)
    await page.evaluate(()=>window.skipCaptureLoss=true)
    await finger(end)
    await check(end+' without lostpointercapture',false)
    await page.evaluate(()=>window.skipCaptureLoss=false)
  }
  await key.press('r')
  await finger('touchStart')
  await blur()
  await key.down('w')
  await finger('touchEnd')
  await check('old touch release preserves fresh keyboard press',true)
  await key.up('w')
  await check('last keyboard release stops',false)

  await key.press('r')
  await key.down('w')
  await finger('touchStart')
  await key.up('w')
  await check('keyboard release preserves active touch',true)
  await finger('touchCancel')
  await check('last touch cancellation stops',false)
  assert.deepEqual(failures,[])
}finally{
  await browser?.close()
  await server?.close()
  if(dirname(await realpath(cache))===temp)await rm(cache,{recursive:true,force:true})
}
