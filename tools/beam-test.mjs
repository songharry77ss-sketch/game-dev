// Rehearse a walk, a camera call and a travel photo using player controls.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const flag=name=>process.argv.includes('--'+name)
const phone=flag('phone'),dev=flag('dev'),web=flag('web')
const out='tools/lighting/'+(dev?'dev':web?'web':'offline')+(phone?'-phone':'')
mkdirSync(out,{recursive:true})
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5264,hmr:false,watch:null}}):null
await server?.listen()
const url=server?.resolvedUrls.local[0]??(web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href)
const b=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:810},
    isMobile:phone,hasTouch:phone,offline:!dev&&!web,deviceScaleFactor:phone?2:1})
  page.setDefaultTimeout(85000)
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push('external request')})
  page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,440))})
  await page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype,bind=gl.useProgram,locate=gl.getUniformLocation
    const spots=new WeakMap()
    let observed
    gl.getUniformLocation=function(program,name){
      const location=locate.apply(this,arguments)
      if(location&&name==='spotLights[0].color')spots.set(program,location)
      return location
    }
    gl.useProgram=function(program){
      if(spots.has(program)){
        observed=()=>Array.from(this.getUniform(program,spots.get(program)))
        window.projectors++
      }
      return bind.apply(this,arguments)
    }
    window.output=()=>window.projectors?observed():[0,0,0]
    for(const [k,v] of Object.entries({mute:1,quality:'high',night:0}))localStorage.setItem('gangnam:'+k,v)
    let step,frozen=false,time=1000
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(frozen){step=fn;return 1}return raf(()=>fn(time))}
    window.freeze=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.advance=([frames,save])=>{
      for(let i=0;i<frames;i++)step(time+=1000/24)
      if(save)return document.querySelector('#world').toDataURL('image/jpeg',.976).split(',')[1]
    }
  })
  await page.goto(url)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1630)
  await page.evaluate(()=>freeze())
  const step=async(n,shot)=>{
    const raw=await page.evaluate(args=>advance(args),[n,!!shot])
    if(shot)writeFileSync(out+'/'+shot+'.jpg',Buffer.from(raw,'base64'))
  }
  const key=k=>page.keyboard.press(k)
  const check=async(n,name,on)=>{
    await page.evaluate(()=>{window.projectors=0})
    const started=performance.now()
    await step(n,name)
    const [count,rgb,night]=await page.evaluate(()=>[projectors,output(),document.body.classList.contains('night')])
    console.log(name,Math.round(performance.now()-started),'ms',count,'spotlight RGB',rgb.map(Math.round))
    assert.equal(rgb.some(v=>v>0),on,name+' unexpected spotlight power')
    return night
  }
  await key('r');await key('p')
  await check(96,'exit',false)
  for(let i=0;i<5;i++){
    const start=performance.now()
    await key('n')
    assert.equal(await check(1,'station'+i,false),i%2===0)
    console.log('lighting toggle',i,Math.round(performance.now()-start),'ms')
  }
  await key('r')
  await page.keyboard.down('w');await page.keyboard.down('d')
  let ready=false
  for(let i=0;i<42&&!ready;i++){
    await step(4)
    ready=await page.locator('#ride.ready').count()>0
  }
  assert.ok(ready)
  await page.keyboard.up('w');await page.keyboard.up('d')
  await check(4,'parked',false)
  await key('f')
  await check(8,'lights',true)
  await key('n')
  await check(3,'day-in-car',false)
  await key('n')
  await check(3,'night-in-car',true)
  await key('f')
  await check(4,'off',false)
  await key('t')
  await page.locator('#startRace').click()
  await page.keyboard.down('w')
  await check(42,'race',true)
  await page.keyboard.up('w')
  await key('r')
  await check(4,'after',false)
  assert.deepEqual(errors,[])
  console.log('PASS night lighting, boarding, getting out, race and reset')
}finally{await b.close();await server?.close()}
