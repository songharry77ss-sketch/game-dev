// Start the local preview and run node tools/touch-orbit.mjs [local URL].
// Real Chrome multi-touch input, no recording or changes to game files.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const url=new URL(process.argv[2]||'http://127.0.0.1:3000/')
assert.ok(url.protocol==='file:'||['127.0.0.1','localhost'].includes(url.hostname))
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
  const context=await browser.newContext({
    viewport:{width:390,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'
  })
  const page=await context.newPage()
  const cdp=await context.newCDPSession(page)
  const failures=[]
  page.on('pageerror',err=>failures.push(err.message))
  await page.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','low')
    localStorage.setItem('gangnam:mute','1')
    // Freeze after initial loading. Keep the same simulation time under GPU load.
    const raf=requestAnimationFrame.bind(window)
    window.flushInput=()=>new Promise(done=>raf(()=>raf(()=>done())))
    let pending=[],now=1000
    window.requestAnimationFrame=fn=>{
      if(!document.querySelector('#loader')?.hidden)return raf(()=>fn(now))
      return pending.push(fn)
    }
    // Observe actual rendered direction, independently of button or pointer events.
    const gl=WebGL2RenderingContext.prototype
    const get=gl.getUniformLocation,send=gl.uniformMatrix4fv,views=new WeakSet()
    let yaw
    gl.getUniformLocation=function(program,name){
      const location=get.call(this,program,name)
      if(location&&name==='viewMatrix')views.add(location)
      return location
    }
    gl.uniformMatrix4fv=function(location,transpose,matrix){
      if(views.has(location))yaw=Math.atan2(matrix[2],matrix[10])
      return send.apply(this,arguments)
    }
    window.inputStep=count=>{
      while(count--){
        const callbacks=pending
        pending=[]
        now+=80
        for(const fn of callbacks)fn(now)
      }
      return {yaw,km:Number(document.querySelector('#speed').textContent)}
    }
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>document.querySelector('#loader')?.hidden,null,{polling:100,timeout:90000})
  const step=(n=1)=>page.evaluate(n=>window.inputStep(n),n)
  const control=async(selector,id)=>page.evaluate(({selector,id})=>{
    const el=document.querySelector(selector)
    const {left,top,width,height}=el.getBoundingClientRect()
    const x=Math.round(left+width/2),y=Math.round(top+height/2)
    if(!el.contains(document.elementFromPoint(x,y)))throw Error('Touch control blocked: '+selector)
    return {id,x,y}
  },{selector,id})
  const forward=await control('[data-key="KeyW"]',1)
  const run=await control('#run',2)
  console.log('Button centres',forward,run)
  const drag=x=>({id:3,x,y:324})
  const touch=async(type,...touchPoints)=>{
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    // CDP can acknowledge a move before Chrome dispatches its pointermove.
    await page.evaluate(()=>window.flushInput())
  }
  const tap=async selector=>{
    await touch('touchStart',await control(selector,4))
    await touch('touchEnd')
  }
  const panelVisible=()=>page.locator('#screen').isVisible()
  const delta=(a,b)=>Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))
  function check(label,ok,state){
    console.log(ok?'PASS':'FAIL',label,state.km+' km/h',Math.round(state.yaw*180/Math.PI)+'°')
    if(!ok)failures.push(label)
  }
  const initial=await step(2)
  assert.ok(Number.isFinite(initial.yaw),'Camera view matrix was not observed')
  await touch('touchStart',forward,run,drag(120))
  await touch('touchMove',forward,run,drag(180))
  await touch('touchMove',forward,run,drag(246))
  const sprint=await step(7)
  check('forward + run + right drag',sprint.km>=10&&delta(initial,sprint)<-.2,sprint)
  await touch('touchEnd')
  const stopped=await step(8)
  check('release all',stopped.km===0&&Math.abs(delta(sprint,stopped))<.01,stopped)

  const slide=dy=>({...forward,y:forward.y-dy})
  await touch('touchStart',forward)
  await touch('touchMove',slide(25))
  const walking=await step(5)
  check('forward + 25px stays walking',walking.km===6,walking)
  await touch('touchMove',slide(35))
  await touch('touchStart',slide(35),drag(202))
  await touch('touchMove',slide(35),drag(112))
  const running=await step(5)
  check('forward + 35px and left drag',running.km>=10&&delta(walking,running)>.15,running)
  await touch('touchMove',slide(24),drag(112))
  const between=await step()
  check('24px keeps running',between.km>=10,between)
  await touch('touchMove',slide(15),drag(112))
  const slowed=await step(7)
  check('15px returns to walking',slowed.km===6,slowed)
  await touch('touchEnd')
  const released=await step(4)
  check('two thumbs released',released.km===0,released)

  // On Chrome a second finger can be excluded from tap-to-click synthesis.
  for(const selector of ['#pause','#openMap']){
    await touch('touchStart',drag(184))
    await touch('touchStart',drag(184),await control(selector,4))
    await touch('touchEnd')
    const opened=await panelVisible()
    check(selector+' with a second finger',opened,await step())
    if(opened)await tap('#close')
    const before=await step()
    await tap(selector)
    assert.equal(await panelVisible(),true,selector+' did not open')
    await tap('#close')
    assert.equal(await panelVisible(),false,selector+' did not close')
    await touch('touchStart',drag(96))
    await touch('touchMove',drag(180))
    await touch('touchEnd')
    const after=await step()
    check(selector+' tap, close and drag',delta(before,after)<-.12,after)
  }

  // A thumb on the forward button must not suppress the other hand's
  // shutter. A single release of both fingers should take exactly one shot.
  await touch('touchStart',forward)
  await step(4)
  await touch('touchStart',forward,await control('#snap',4))
  await touch('touchEnd')
  const exposed=await step(2)
  check('walking plus shutter',await page.locator('#photoPage').isVisible(),exposed)
  if(await panelVisible())await page.keyboard.press('Escape')
  await step(4)
  await touch('touchStart',drag(240))
  await touch('touchMove',drag(155))
  await touch('touchEnd')
  const beforeNight=await page.evaluate(()=>document.body.classList.contains('night'))
  await tap('#time')
  const afterNight=await page.evaluate(()=>document.body.classList.contains('night'))
  check('night toggled exactly once after a swipe',beforeNight!==afterNight,await step())
  await tap('#time')
  check('day restored',beforeNight===await page.evaluate(()=>document.body.classList.contains('night')),await step())

  // Keep a finger on the canvas while another tab takes focus or a shortcut
  // opens a panel. The old gesture must not affect the camera on return.
  for(const transition of ['tab switch','Escape','m']){
    await touch('touchStart',drag(246))
    await touch('touchMove',drag(207))
    const held=await step()
    if(transition==='tab switch'){
      await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false})
      const other=await context.newPage()
      await other.bringToFront()
      const emulated=await page.evaluate(()=>document.hasFocus())
      if(emulated){
        console.log('Chrome retained focus in the background, simulating blur/focus')
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
      }
      await page.bringToFront()
      await other.close()
      if(emulated)await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
    }else{
      await page.keyboard.press(transition)
      assert.equal(await panelVisible(),true)
      await touch('touchMove',drag(145))
      await page.keyboard.press('Escape')
    }
    await touch('touchMove',drag(94))
    const stale=await step()
    check(transition+' ignores interrupted drag',Math.abs(delta(held,stale))<.01,stale)
    await touch('touchCancel')
    await touch('touchStart',drag(94))
    await touch('touchMove',drag(172))
    const fresh=await step()
    check(transition+' accepts fresh drag',delta(stale,fresh)<-.12,fresh)
    await touch('touchEnd')
  }
  assert.deepEqual(failures,[])
}finally{
  await browser.close()
}
