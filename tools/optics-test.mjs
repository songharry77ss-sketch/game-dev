// Compare both film pipelines on the exact same scene, camera and animation
// frame. The extra renderer and the timing hooks stay in this local build.
import {build,preview} from 'vite'
import {chromium} from 'playwright'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='tools/optics'
const check='tools/checkpoints/20261227-0232'
mkdirSync(out,{recursive:true})
const config={
  logLevel:'error',build:{outDir:'tools/.optics',minify:false,reportCompressedSize:false},
  preview:{host:'127.0.0.1',port:5293},
  plugins:[{name:'compare-film',transform(src,path){
    if(path.endsWith('/src/models.js')&&process.argv.includes('--base'))return readFileSync(check+'/models.js','utf8')
    if(!path.endsWith('/src/world.js'))return
    const before="import {filmPipeline as beforePipe} from '../"+check+"/film.js'\n"
    const original='if(composite&&quality!==\'low\')composite(scene,quality,portrait,focusDepth)'
    assert(src.includes(original))
    return before+src.replace('const composite=filmPipeline','const oldFilm=beforePipe(renderer,camera,sun,dark);const composite=filmPipeline')
      .replace(original,`if(composite&&quality!=='low'){
        if(window.pair){
          oldFilm(scene,quality,portrait,focusDepth)
          window.previous=canvas.toDataURL('image/jpeg',.978).split(',')[1]
        }
        const act=window.historical?oldFilm:composite
        act(scene,quality,portrait,focusDepth)
        window.aperture=portrait
      }`)
  }}]
}
await build(config)
const engine=await preview(config)
const b=await chromium.launch({channel:'chrome',timeout:110000})
try{
  const w=await b.newPage({viewport:{width:1440,height:810}})
  const errors=[]
  w.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,300))})
  w.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text().slice(0,650))}})
  await w.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    let clock=1000,render,frozen=false
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{
      if(!frozen)return raf(()=>fn(clock))
      render=fn
      return 1
    }
    window.freeze=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.capture=n=>{
      for(let i=0;i<n-1;i++)render(clock+=62.5)
      window.pair=true
      render(clock+=62.5)
      window.pair=false
      const next=document.querySelector('#world').toDataURL('image/jpeg',.978).split(',')[1]
      return [window.aperture,window.previous,next]
    }
    window.measure=async()=>{
      const batch=async(old)=>{
        window.historical=old
        const tick=()=>new Promise(r=>raf(r))
        const start=await tick(),times=[]
        let t=start
        do{
          render(clock)
          const now=await tick()
          if(now>t)times.push(now-t)
          t=now
        }while(t-start<2600)
        if(window.aperture<.92)throw Error('Lost close camera')
        return {old,frames:times.length,fps:Math.round(100000*times.length/(t-start))/100,p95:times.sort((a,b)=>a-b)[Math.ceil(.95*times.length)-1]}
      }
      const runs=[]
      for(const old of [true,false,false,true])runs.push(await batch(old))
      return runs
    }
  })
  await w.goto(engine.resolvedUrls.local[0])
  await w.waitForFunction(()=>document.getElementById('loader').hidden||document.getElementById('progress').textContent.includes('그래픽 가속'),null,{timeout:80000})
  assert.deepEqual(errors,[])
  await w.waitForTimeout(1200)
  await w.evaluate(()=>freeze())
  const shot=async(name,frames)=>{
    const [f,left,right]=await w.evaluate(n=>capture(n),frames)
    for(const [key,bytes] of [['before',left],['after',right]]){
      assert(bytes?.length>50000)
      writeFileSync(out+'/'+name+'-'+key+'.jpg',Buffer.from(bytes,'base64'))
    }
    console.log(name,f)
  }
  const key=k=>w.keyboard.press(k)
  await key('p')
  await shot('street',64)
  await key('2')
  await shot('singer',18)
  await key('3')
  await shot('caster',23)
  await w.keyboard.down('w')
  await w.evaluate(()=>capture(8))
  await w.keyboard.up('w')
  await key('e')
  await shot('face',12)
  assert.equal(await w.isVisible('#dialogue'),true)
  if(process.argv.includes('--benchmark')){
    const stats=await w.evaluate(()=>measure())
    console.log(stats)
    writeFileSync(out+'/timings.json',JSON.stringify(stats,null,2))
    await w.evaluate(()=>window.historical=false)
  }
  await key('r')
  await shot('free',8)
  await key('n')
  await key('p')
  await shot('night',56)
  assert.deepEqual(errors,[])
}finally{await b.close();await engine.close()}
