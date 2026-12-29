// Observe cold-start tasks in an isolated Vite page. This is a diagnostic
// build, not the source of the published FPS figures.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const before=process.argv.includes('--before'),day=process.argv.includes('--day')
const reference='tools/checkpoints/20261227-0651/'
const id=process.argv.find(s=>s.startsWith('--label='))?.slice(8)??(before?'before':'after')
mkdirSync('tools/boot',{recursive:true})
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',watch:null,hmr:false,port:5261,strictPort:true},
  plugins:[{name:'cold-start-timings',enforce:'pre',transformIndexHtml:{order:'pre',handler(html){
    return before?readFileSync(reference+'index.html','utf8'):html
  }},transform(src,path){
    const name=path.match(/\/src\/([\w-]+\.(?:js|css))$/)?.[1]
    if(!name||path.includes('node_modules'))return
    if(before&&existsSync(reference+'src/'+name))src=readFileSync(reference+'src/'+name,'utf8')
    const stamp=tag=>'window.__logBoot("'+tag+'");'
    if(name==='main.js')src=src
      .replace('async function launch(){','async function launch(){'+stamp('parse'))
      .replace('const audio=new Sound()',stamp('map')+'const audio=new Sound()')
      .replace('const game=makeWorld',stamp('world')+'const game=makeWorld')
      .replace('const people=game.',stamp('created')+'const people=game.')
      .replace("if(!$('loader').hidden)$('loader').hidden=true","if(!$('loader').hidden){$('loader').hidden=true}")
      .replace("$('loader').hidden=true",stamp('loader hidden')+"$('loader').hidden=true")
    if(name==='world.js'){
      for(const [tag,needle] of [['context','const renderer=new T.WebGLRenderer'],['roads','const solids=[]'],
        ['encounters','const encounters=makeEncounters'],['buildings','addBuildings(scene,data,dark)'],
        ['actors','const signals=addSignals'],['renderer','const restoreDistrict=districtVisibility'],
        ['hdr ready','tex.mapping=T.EquirectangularReflectionMapping'],['reflect','const before=[car.visible'],
        ['precompile','try{shaders=renderer.compileAsync'],['compiled','await progress()'],
        ['capture','try{cube.update'],['environment','scene.environment=rt.texture']]){
        src=src.replace(needle,stamp(tag)+needle)
      }
      src=src.replace('function present(){','function present(){window.__showBoot(renderer,scene,portrait,"start");')
        .replace('else renderer.render(scene,camera)','else renderer.render(scene,camera);window.__showBoot(renderer,scene,portrait,"finish");')
    }
    return src
  }}]})
await server.listen()
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'no-preference'})
  page.setDefaultTimeout(80000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,140))})
  await page.addInitScript(day=>{
    localStorage.setItem('gangnam:mute','1')
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:night',day?'0':'1')
    const time=()=>performance.now(),r=n=>Math.round(n*10)/10
    let n=0,at=0,previous=0,programs=0,programDiff=0
    const log=window.__rows=[],stats={}
    const statsAtMark=()=>{
      const sample=Object.entries(stats).map(([k,a])=>[k,a[0],r(a[1]),r(a[2])]).filter(a=>a[2]>=3)
      for(const name in stats)delete stats[name]
      return sample
    }
    const mark=window.__logBoot=(tag,more={})=>log.push({at:r(time()),tag,programs,n,...more,stats:statsAtMark()})
    for(const name of ['createProgram','getProgramParameter','getUniformLocation','compileShader','linkProgram',
      'getShaderInfoLog','getProgramInfoLog','texImage2D','texSubImage2D','texStorage2D','bufferData','drawElements',
      'drawElementsInstanced','drawArrays','getParameter','getActiveUniform','useProgram','uniformMatrix4fv','generateMipmap']){
      const proto=WebGL2RenderingContext.prototype,raw=proto[name]
      proto[name]=function(...args){
        const t=time(),value=raw.apply(this,args),dt=time()-t
        const a=stats[name]??=[0,0,0]
        a[0]++;a[1]+=dt;a[2]=Math.max(a[2],dt)
        if(name==='createProgram')programs++
        return value
      }
    }
    window.__showBoot=(renderer,scene,portrait,part)=>{
      const now=time()
      if(part==='start'){
        at=now
        if(n<6||now-previous>90)mark('begin',{gap:r(now-previous),environment:!!scene.environment,
          background:!!scene.background.isTexture})
      }else{
        if(n<6||now-at>50||programs!==programDiff)mark('done',{ms:r(now-at),portrait,count:renderer.info.programs.length})
        n++;previous=now;programDiff=programs
      }
    }
    document.addEventListener('keydown',e=>mark(e.code),true)
    new PerformanceObserver(list=>{
      for(const e of list.getEntries())if(e.duration>90)log.push({at:r(e.startTime),tag:'task',ms:r(e.duration)})
    }).observe({type:'longtask',buffered:true})
  },day)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(3600)
  await page.keyboard.down('w')
  await page.waitForFunction(()=>!document.getElementById('talk').hidden,null,{timeout:6000}).catch(()=>{})
  await page.keyboard.up('w')
  await page.waitForTimeout(300)
  await page.keyboard.press('e')
  await page.waitForTimeout(750)
  await page.keyboard.press('q')
  await page.waitForTimeout(750)
  await page.keyboard.press('c')
  await page.waitForTimeout(1250)
  const rows=await page.evaluate(()=>__rows)
  writeFileSync('tools/boot/'+id+'.json',JSON.stringify(rows,null,2))
  for(const x of rows)if(x.tag!=='task'&&!(x.tag==='begin'&&x.gap<90))
    console.log(x.at,x.tag,x.n,x.programs,x.ms??x.gap??'',x.environment??'',x.stats?.filter(a=>a[2]>20).map(a=>a[0]+':'+a[2]).join(' '))
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
