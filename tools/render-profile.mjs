// node tools/render-profile.mjs [--no-mirror] [--no-shadows] [--no-film] [--no-msaa] [--no-gpu] [--no-lod]
// Only the in-memory Vite response is instrumented. CPU timings include driver
// backpressure. Compare whole-frame rates across runs if GPU queries are absent.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const flags=process.argv.slice(2)
for(const f of flags)assert.match(f,/^--no-(mirror|shadows|film|msaa|gpu|lod)$/)
const skip=key=>flags.includes('--no-'+key)
const root=fileURLToPath(new URL('../',import.meta.url)),temp=realpathSync(tmpdir())
const cacheDir=mkdtempSync(join(temp,'gangnam-profile-'))
const output=join(root,'tools','render-profile')
const date=new Date().toISOString(),tag=flags.map(f=>f.slice(2)).join('_')||'baseline'
const file=join(output,tag+'-'+date.replace(/[:.]/g,'-')+'.json')
const report={date,flags,warmupMs:1300,sampleMs:4200,errors:[],scenes:{}}

// Serialized into makeWorld's closure by the dev-only transform below.
function instrument(renderer,scene,camera,night,film,options){
  const info=renderer.info,gl=renderer.getContext()
  info.autoReset=false
  const ext=options.gpu?gl.getExtension('EXT_disjoint_timer_query_webgl2'):null
  const pending=[]
  let batch,row,part,query,started,calls,triangles
  // Query one non-overlapping segment at a time. In particular, suspend
  // the main-pass timer for the nested street reflection and shadow map.
  function mark(next){
    const now=performance.now(),r=info.render
    if(query){
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push({query,part})
      query=null
    }
    if(part){
      part.cpu+=now-started
      part.calls+=r.calls-calls
      part.triangles+=r.triangles-triangles
    }
    part=next
    if(!part)return
    if(ext&&part!==row.prepare){
      part.issued++
      if(pending.length<128){
        query=gl.createQuery()
        if(query)gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
      }
    }
    calls=r.calls;triangles=r.triangles
    started=performance.now()
  }
  function poll(expired=false){
    if(!pending.length)return
    const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT)
    while(pending.length){
      const {query,part}=pending[0]
      if(!disjoint&&!expired){
        if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))break
        part.gpu+=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
        part.read++
      }
      gl.deleteQuery(query)
      pending.shift()
    }
  }
  function nested(name,fn,self,args){
    const saved=part
    mark(row[name])
    try{return fn.apply(self,args)}finally{mark(saved)}
  }
  const render=renderer.render,shadow=renderer.shadowMap,depth=shadow.render
  shadow.render=function(...args){
    if(!row||!this.enabled||!args[0]?.length||(!this.autoUpdate&&!this.needsUpdate))
      return depth.apply(this,args)
    return nested('shadow',depth,this,args)
  }
  const reflect=night.wet.onBeforeRender
  night.wet.onBeforeRender=function(...args){
    return row?nested('mirror',reflect,this,args):reflect.apply(this,args)
  }
  renderer.render=function(...args){
    if(options.noMirror&&args[0]===scene&&args[1]===camera)night.wet.visible=false
    if(!row||part===row.mirror||part===row.shadow)return render.apply(this,args)
    if(args[0]===scene&&args[1]===camera){
      mark(row.main)
      try{return render.apply(this,args)}finally{mark(film?row.film:row.prepare)}
    }
    if(part===row.film&&!args[0]?.isScene)return render.apply(this,args)
    return nested('aux',render,this,args)
  }
  const bucket=()=>({cpu:0,calls:0,triangles:0,gpu:0,issued:0,read:0})
  function draw(original,args){
    if(options.noShadows)shadow.enabled=false
    info.reset()
    if(!batch)return original(...args)
    row={prepare:bucket(),main:bucket(),mirror:bucket(),shadow:bucket(),aux:bucket(),film:bucket()}
    const start=performance.now()
    mark(row.prepare)
    try{return original(...args)}finally{
      mark(null)
      row.draw=performance.now()-start
      row.calls=info.render.calls
      row.triangles=info.render.triangles
      batch.push(row)
      row=null
    }
  }
  window.measurePasses=duration=>new Promise(resolve=>{
    let start,previous,rows=[]
    function tick(t){
      if(start===undefined){start=t;batch=rows}
      else if(rows.length)rows.at(-1).interval=t-previous
      previous=t
      if(rows.length%4===0)poll()
      if(t-start<duration){requestAnimationFrame(tick);return}
      batch=null
      const {width,height}=renderer.domElement
      const mirror=night.wet.visible&&night.wet.getRenderTarget?.()
      const status={width,height,quality:document.getElementById('quality').value,
        mirror:mirror?[mirror.width,mirror.height]:null,shadows:shadow.enabled,
        film:!!film,gpuTimer:!!ext,night:night.enabled(),
        promenade:document.getElementById('hud').classList.contains('tracking')}
      // The game keeps running while the last queries retire. Skip delayed
      // or disjoint measurements instead of blocking on a synchronous read.
      const cutoff=performance.now()+1200
      function drain(){
        poll(performance.now()>cutoff)
        if(pending.length)requestAnimationFrame(drain)
        else resolve({status,rows,glError:gl.getError()})
      }
      drain()
    }
    requestAnimationFrame(tick)
  })
  return draw
}

function patch(code,from,to){
  if(!code.includes(from))throw Error('Profiler insertion point missing: '+from)
  return code.replace(from,()=>to)
}
const plugin={name:'gangnam-render-profile',enforce:'pre',transform(code,id){
  const path=id.split('?')[0].replaceAll('\\','/')
  if(path.endsWith('/src/auxiliary-detail.js')&&skip('lod'))
    return patch(code,'  mesh.onBeforeShadow=reduced','  return')
  if(path.endsWith('/src/film.js')&&skip('msaa'))
    return patch(code,"hdr.samples=quality==='high'?2:0",'hdr.samples=0')
  if(!path.endsWith('/src/world.js'))return
  if(skip('film'))code=patch(code,'const composite=filmPipeline(renderer,camera,sun,dark)','const composite=null')
  const settings=JSON.stringify({gpu:!skip('gpu'),noShadows:skip('shadows'),noMirror:skip('mirror')})
  return patch(code,'function draw(dt,time,dest,speaker,',[
    'const measureDraw=('+instrument.toString()+')(renderer,scene,camera,night,composite,'+settings+')',
    'function draw(...args){return measureDraw(originalDraw,args)}',
    'function originalDraw(dt,time,dest,speaker,'
  ].join('\n'))
}}
const round=n=>Math.round(n*100)/100
const mean=values=>values.length?round(values.reduce((a,b)=>a+b,0)/values.length):null
const p95=values=>round([...values].sort((a,b)=>a-b)[Math.ceil(.95*values.length)-1])
function summarize({rows,status,glError}){
  const intervals=rows.map(r=>r.interval).filter(Number.isFinite)
  assert.ok(intervals.length,'No instrumented frames')
  const passes={}
  for(const name of ['prepare','main','shadow','mirror','aux','film']){
    const parts=rows.map(r=>r[name])
    const gpu=parts.filter(p=>p.issued&&p.read===p.issued).map(p=>p.gpu)
    passes[name]={cpuMs:mean(parts.map(p=>p.cpu)),gpuMs:mean(gpu),gpuFrames:gpu.length,
      calls:mean(parts.map(p=>p.calls)),triangles:mean(parts.map(p=>p.triangles))}
  }
  return {...status,glError,frames:intervals.length,fps:round(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)),
    p95Ms:p95(intervals),drawCpuMs:mean(rows.map(r=>r.draw)),drawCpuP95Ms:p95(rows.map(r=>r.draw)),
    calls:mean(rows.map(r=>r.calls)),triangles:mean(rows.map(r=>r.triangles)),passes}
}

let server,browser
try{
  mkdirSync(output,{recursive:true})
  server=await createServer({root,configFile:false,cacheDir,logLevel:'error',plugins:[plugin],optimizeDeps:{entries:['index.html']},
    server:{host:'127.0.0.1',port:5293,watch:null,hmr:false}})
  await server.listen()
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
  report.chrome=browser.version()
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,reducedMotion:'reduce'})
  page.on('pageerror',err=>report.errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,300))})
  await page.route(/^https?:/,route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort())
  await page.addInitScript(()=>{
    for(const [k,v] of Object.entries({quality:'high',mute:1,night:0}))localStorage.setItem('gangnam:'+k,v)
  })
  await page.goto(url,{timeout:120000})
  await page.waitForSelector('#loader',{state:'hidden',timeout:120000})
  await page.waitForTimeout(1500)
  for(const [name,keys] of [['day','r'],['walk','p'],['nightWalk','np']]){
    for(const key of keys)await page.keyboard.press(key)
    await page.waitForTimeout(report.warmupMs)
    const result=summarize(await page.evaluate(ms=>window.measurePasses(ms),report.sampleMs))
    report.scenes[name]=result
    if(result.width!==1920||result.height!==1080||result.quality!=='high'||result.glError||
      result.night!==(name==='nightWalk')||result.promenade!==(name!=='day'))
      report.errors.push('Unexpected render state: '+name)
    console.log(name,result.fps+' FPS',result.p95Ms+' ms p95')
    console.table(result.passes)
    writeFileSync(file,JSON.stringify(report,null,2))
  }
  console.log(file)
  assert.deepEqual(report.errors,[])
}finally{
  await browser?.close()
  await server?.close()
  if(dirname(realpathSync(cacheDir))===temp)rmSync(cacheDir,{recursive:true,force:true})
}
