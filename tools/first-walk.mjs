// node tools/first-walk.mjs [--offline | --dev | --web] [--day] [--manual] [--output file.json]
// Default automatic walk, or reduced motion and the first P with --manual.
// No warm-up, clock overrides or screenshots.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {once} from 'node:events'

const {values:flags}=parseArgs({options:{
  offline:{type:'boolean'},dev:{type:'boolean'},web:{type:'boolean'},
  day:{type:'boolean'},manual:{type:'boolean'},output:{type:'string'},help:{type:'boolean'}
}})
if(flags.help){
  console.log('node tools/first-walk.mjs [--offline | --dev | --web] [--day] [--manual] [--output file.json]')
  process.exit(0)
}
if([flags.offline,flags.dev,flags.web].filter(Boolean).length>1)throw Error('실행 환경은 하나만 지정하세요.')
const root=fileURLToPath(new URL('../',import.meta.url))
const mode=flags.dev?'dev':flags.web?'web':'offline'
const port=flags.dev?5269:3000
const url=mode==='offline'?new URL('../강남 드라이브.html',import.meta.url):new URL('http://127.0.0.1:'+port+'/')
const date=new Date().toISOString(),night=!flags.day
const filename=mode+'-'+(night?'night':'day')+'-'+date.replace(/[:.]/g,'-')+'.json'
const destination=flags.output?resolve(flags.output):join(root,'tools','first-walk',filename)
const output=statSync(destination,{throwIfNoEntry:false})?.isDirectory()||/[\\/]$/.test(flags.output||'')
  ?join(destination,filename):destination
const viewport={width:1920,height:1080}
const friend='래퍼 여울'
// The final number is a minimum real-time hold, in milliseconds. Approach
// and walk also wait for visible game milestones, even on a slow machine.
const plan=[
  ['promenade','press','p',3500],
  ['approach','down','w',0],
  ['settle','up','w',350],
  ['dialogue','press','e',850],
  ['invite','press','q',700],
  ['front','press','c',750],
  ['walk','down','w',9000],
  ['stop','up','w',900]
]
const manual=!!flags.manual
if(!manual)plan.shift()
const report={date,mode,night,viewport,quality:'high',reducedMotion:manual?'reduce':'no-preference',friend,plan,
  timing:'Real Chrome rAF. Input, DOM and callback times use performance.now() since navigation. No display or GPU completion timing.',
  errors:[],warnings:[]}
if(mode==='offline')report.buildSHA256=createHash('sha256').update(readFileSync(url)).digest('hex')
const fail=error=>{
  const message=String(error.message??error).slice(0,600)
  if(!report.errors.includes(message))report.errors.push(message)
}
const round=x=>Math.round(x*100)/100

// Reuse a local server if one is running, otherwise start this checkout
// on loopback and close only the server owned by this measurement.
async function serve(){
  if(mode==='offline')return
  try{
    const response=await fetch(url,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(5000)})
    if(!response.ok)throw Error('HTTP '+response.status+' '+url.href)
    report.server='existing'
    return
  }catch(error){if(error.cause?.code!=='ECONNREFUSED')throw error}
  report.server='temporary'
  if(mode==='dev'){
    const {createServer}=await import('vite')
    const server=await createServer({root,logLevel:'error',server:{
      host:url.hostname,port,strictPort:true,hmr:false,watch:null
    }})
    try{await server.listen()}catch(error){await server.close();throw error}
    return ()=>server.close()
  }
  const {createGameServer}=await import('../server.mjs')
  const server=createGameServer({MULTIPLAYER:'0'})
  server.listen(port,url.hostname)
  await once(server,'listening')
  return ()=>new Promise(resolve=>server.close(resolve))
}

// Installed before the game, in a fresh context. The observer only reads
// DOM state. It never changes the game's animation loop or controller.
function observeWalk({night,friend,plan}){
  if(window!==top)return
  for(const [name,value] of Object.entries({quality:'high',mute:1,night:+night})){
    localStorage.setItem('gangnam:'+name,value)
  }
  const $=id=>document.getElementById(id)
  const log=window.__firstWalk={frames:[],inputs:[],progress:[],sizes:[],errors:[],phase:'loading'}
  let previous,current,screenSize,observer
  const paired=()=>$('together').hasAttribute('data-walking')&&!$('together').hidden
  const tracking=()=>$('hud').classList.contains('tracking')
  const target=()=>!$('talk').hidden&&$('talk').querySelector('strong').textContent===friend
  const dialogue=()=>!$('dialogue').hidden&&$('dialogue').querySelector('b').textContent===friend
  const speed=()=>Number($('speed').textContent)
  const goal=()=>$('walkGoal').textContent
  const snapshot=()=>({
    tracking:tracking(),speedKmh:speed(),talk:$('talk').hidden?null:$('talk').querySelector('strong').textContent,
    invited:paired(),goal:goal(),line:$('dialogue').hidden?null:$('lineCount').textContent,
    speaker:$('dialogue').hidden?null:$('dialogue').querySelector('b').textContent,
    notification:$('notification').textContent
  })
  const responded={
    promenade:()=>tracking()&&!$('joinWalk').hidden,
    approach:()=>!tracking(),
    settle:()=>target()&&speed()===0,
    dialogue:()=>dialogue()&&!paired(),
    invite:()=>paired()&&$('dialogue').hidden&&goal().includes('/11 m'),
    front:()=>paired()&&$('notification').textContent.includes('동행 정면'),
    walk:()=>paired()&&speed()>0,
    stop:()=>paired()&&speed()===0
  }
  function observe(){
    if(!current)return
    const now=performance.now()
    if(current.domMs===undefined&&responded[current.phase]()){
      current.domMs=now-current.atMs
      current.state=snapshot()
    }
    if(current.phase==='approach'&&!log.near&&target()&&!tracking()){
      log.near={atMs:now,afterWMs:now-current.atMs,name:friend}
    }
    if(current.phase==='dialogue'&&dialogue()&&!$('together').hidden&&!paired()){
      current.inviteReadyMs??=now-current.atMs
    }
    if(current.phase==='walk'&&paired()){
      if(log.progress.at(-1)?.goal!==goal())log.progress.push({atMs:now,goal:goal()})
      if(!log.story&&goal()==='산책 완료'&&dialogue()&&$('lineCount').textContent.includes('11 m 산책')){
        log.story={atMs:now,afterWMs:now-current.atMs,line:$('lineCount').textContent,
          name:friend,quote:$('dialogue').querySelector('span').textContent}
        log.phase='story'
      }
    }
  }
  function input(event){
    if(!log.initial||!event.isTrusted||event.repeat||!/^Key[PWEQC]$/.test(event.code))return
    if(event.type==='keyup'&&event.code!=='KeyW')return
    const step=plan[log.inputs.length]
    if(!step||event.code!=='Key'+step[2].toUpperCase()||event.type!==(step[1]==='up'?'keyup':'keydown')){
      log.errors.push('Unexpected input '+event.type+' '+event.code)
      return
    }
    const atMs=performance.now()
    log.phase=step[0]
    current={phase:log.phase,key:event.code,type:event.type,atMs,queueMs:atMs-event.timeStamp}
    log.inputs.push(current)
  }
  addEventListener('keydown',input,true)
  addEventListener('keyup',input,true)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)log.errors.push('Tab hidden')})
  function tick(raf){
    const now=performance.now()
    if(!log.initial&&$('loader')?.hidden){
      const world=$('world')
      log.initial={atMs:now,night:document.body.classList.contains('night'),quality:$('quality').value,
        reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,hidden:document.hidden,...snapshot()}
      log.phase=tracking()?'promenade':'ready'
      previous=undefined
      world.addEventListener('webglcontextlost',()=>log.errors.push('WebGL context lost'))
      observer=new MutationObserver(observe)
      for(const id of ['hud','joinWalk','talk','dialogue','speed','notification','together']){
        observer.observe($(id),{attributes:true,attributeFilter:['hidden','data-walking','class'],
          childList:id!=='hud',subtree:id!=='hud'})
      }
    }
    if(log.initial){
      const world=$('world'),size=world.width+'x'+world.height
      if(size!==screenSize){screenSize=size;log.sizes.push({atMs:now,size})}
    }
    if(current){
      current.nextRafMs??=now-current.atMs
      // The game's draw may follow our callback in the same frame. Keep
      // the next boundary too, so first-use shader stalls stay visible.
      if(current.responseRafMs!==undefined)current.followingRafMs??=now-current.atMs
      else if(current.domMs!==undefined)current.responseRafMs=now-current.atMs
    }
    if(previous!==undefined)log.frames.push({phase:log.phase,raf,dt:raf-previous,lag:now-raf})
    previous=raf
    log.now=now
    if(!log.finished)requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function summarize(rows){
  if(!rows.length)return null
  const metrics=values=>{
    values.sort((a,b)=>a-b)
    const pct=p=>round(values[Math.ceil(values.length*p)-1])
    return {p50Ms:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),maxMs:pct(1)}
  }
  const dt=rows.map(r=>r.dt),elapsed=dt.reduce((a,b)=>a+b,0)
  return {frames:dt.length,elapsedMs:round(elapsed),fps:elapsed?round(1000*dt.length/elapsed):null,
    ...metrics(dt),over50:dt.filter(n=>n>50).length,over100:dt.filter(n=>n>100).length,
    over250:dt.filter(n=>n>250).length,callbackLag:metrics(rows.map(r=>r.lag))}
}

function collect(log){
  const {frames,errors,...details}=log
  Object.assign(report,details)
  errors.forEach(fail)
  const route=frames.filter(r=>r.phase!=='loading'&&r.phase!=='ready')
  report.summary=summarize(route)
  report.walkWithStory=summarize(route.filter(r=>r.phase==='walk'||r.phase==='story'))
  report.phases={}
  for(const phase of new Set(frames.map(r=>r.phase))){
    report.phases[phase]=summarize(frames.filter(r=>r.phase===phase))
  }
  report.longFrames=route.filter(r=>r.dt>100).map(r=>({phase:r.phase,atMs:r.raf,ms:r.dt}))
  report.columns=['phase','rafTimestampMs','intervalMs','callbackLagMs']
  report.frames=frames.map(r=>[r.phase,r.raf,r.dt,r.lag])
  if(log.inputs.length!==plan.length)fail('Incomplete keyboard sequence')
  for(const [phase] of plan){
    const event=log.inputs.find(row=>row.phase===phase)
    if(event?.responseRafMs===undefined||!report.phases[phase])fail('Missing response for '+phase)
  }
  if(!log.story?.quote||!report.phases.story)fail('11 m story not observed')
  if(!log.final?.paired||log.final.goal!=='산책 완료')fail('Walk did not end with the companion')
  if(!log.sizes.length||log.sizes.some(s=>s.size!=='1920x1080'))fail('Unexpected render resolution')
}

let browser,page,closeServer,stage='startup'
const commands=[]
try{
  closeServer=await serve()
  browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
  report.chrome=browser.version()
  page=await browser.newPage({viewport,deviceScaleFactor:1,offline:mode==='offline',reducedMotion:report.reducedMotion})
  page.on('pageerror',fail)
  page.on('crash',()=>fail('Page crashed'))
  page.on('request',request=>{
    const href=request.url()
    if(/^https?:/.test(href)&&new URL(href).origin!==url.origin)fail('External request '+href.slice(0,180))
  })
  page.on('console',msg=>{
    if(msg.type()==='error'||/GL_INVALID_|GL_OUT_OF_MEMORY|WebGL:.*(?:error|lost|INVALID_)/i.test(msg.text()))fail(msg.text())
    if(msg.type()==='warning'&&report.warnings.length<10)report.warnings.push(msg.text().slice(0,240))
  })
  await page.addInitScript(observeWalk,{night,friend,plan})
  const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
  if(response&&!response.ok())throw Error('HTTP '+response.status())
  await page.waitForFunction(()=>!!window.__firstWalk?.initial,null,{timeout:120000})
  const state=await page.evaluate(()=>window.__firstWalk.initial)
  if(state.night!==night||state.reduced!==manual||state.hidden||state.tracking===manual||state.quality!=='high'){
    throw Error('Wrong initial state '+JSON.stringify(state))
  }
  if(!manual)await page.waitForFunction(()=>window.__firstWalk.now-window.__firstWalk.initial.atMs>=3500)
  for(const [phase,action,key,hold] of plan){
    stage=phase
    const start=performance.now()
    await page.keyboard[action](key)
    commands.push({phase,playwrightMs:performance.now()-start})
    await page.waitForFunction(({phase,hold})=>{
      const log=window.__firstWalk,input=log.inputs.at(-1)
      if(input?.phase!==phase||input.responseRafMs===undefined||log.now-input.atMs<hold)return false
      if(phase==='approach')return !!log.near
      if(phase==='dialogue')return input.inviteReadyMs!==undefined
      if(phase==='walk')return log.story&&log.now-log.story.atMs>=550
      return true
    },{phase,hold},{polling:'raf',timeout:phase==='walk'?30000:15000})
  }
}catch(error){fail(stage+' '+error.message)}
finally{
  report.commands=commands
  if(page&&!page.isClosed()){
    try{
      const log=await page.evaluate(()=>{
        const log=window.__firstWalk
        if(!log)return null
        log.finished=true
        if(log.initial)log.final={goal:document.getElementById('walkGoal').textContent,
          paired:document.getElementById('together').hasAttribute('data-walking')}
        return log
      })
      if(log)collect(log)
      else fail('No first-walk samples')
    }catch(error){fail(error)}
  }
  await browser?.close().catch(fail)
  if(closeServer)try{await closeServer()}catch(error){fail(error)}
  mkdirSync(dirname(output),{recursive:true})
  writeFileSync(output,JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v,2)+'\n')
  if(report.phases)console.table(Object.entries(report.phases).map(([phase,s])=>({
    phase,frames:s.frames,fps:s.fps,p95Ms:s.p95Ms,maxMs:s.maxMs,
    domMs:report.inputs.find(e=>e.phase===phase)?.domMs?.toFixed(1)
  })))
  console.log(output)
  if(report.errors.length){console.error(report.errors);process.exitCode=1}
}
