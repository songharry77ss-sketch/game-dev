// node tools/night-walk.mjs [--before] [--reverse] [--long]
// node tools/night-walk.mjs --soak [--day] runs 13 laps on the current build.
// --long repeats the route three times in one tab with no browser relaunch.
// Sample the live Chrome frame clock. No screenshots, emulated clock or network.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cpus} from 'node:os'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'

const before=process.argv.includes('--before'),reverse=process.argv.includes('--reverse')
const source=new URL(before?'./checkpoints/20261227-0406/강남 드라이브.html':'../강남 드라이브.html',import.meta.url)
const soak=process.argv.includes('--soak'),day=process.argv.includes('--day')
if((day&&!soak)||(soak&&(before||reverse||process.argv.includes('--long'))))
  throw Error('Use --soak [--day] separately from the short comparisons')
const cases=soak?[day?'day-start':'night-start']:['night-start','day-then-N']
if(reverse)cases.reverse()
const long=soak||process.argv.includes('--long')
const laps=Array.from({length:soak?13:3},(_,n)=>n)
if(long)cases.length=1
const version=before?'before':'current',date=new Date().toISOString()
const dir=new URL(soak?'./street-endurance/':'./night-walk/',import.meta.url)
const series=soak?(day?'day':'night'):(long?'long-':'')+version+(reverse?'-reverse':'')
const out=fileURLToPath(new URL(series+'-'+date.replace(/[:.]/g,'-')+'.json',dir))
const lap=[
  ['walk','down','w',2200],['stop','up','w',3200],
  ['promenade','press','p',8200],['resume','down','w',10200],
  ['stop-again','up','w',11200],['promenade-again','press','p',14000]
]
const route=long?laps.flatMap(i=>lap.map(([label,key,code,t])=>[i+'-'+label,key,code,t+i*14000])):lap
const report={version,date,reverse,viewport:{width:1920,height:1080},quality:'high',warmupMs:3000,route,runs:[]}
const round=n=>Math.round(n*100)/100
// One OS handle for all variants. Exiting, even abnormally, releases it.
async function acquireLock(){
  const lock=createServer(socket=>socket.destroy())
  const address=process.platform==='win32'?{path:'\\\\.\\pipe\\gangnam-city-night-walk'}:
    process.platform==='linux'?{path:'\0gangnam-city-night-walk'}:{host:'127.0.0.1',port:52941}
  await new Promise((resolve,reject)=>{
    lock.once('error',error=>{
      if(['EADDRINUSE','EBUSY'].includes(error.code))reject(new Error('다른 night-walk 측정이 실행 중입니다. 종료된 뒤 다시 실행하세요.'))
      else if(error.code==='EACCES')reject(new Error('night-walk 잠금이 사용 중이거나 접근 권한이 없습니다.',{cause:error}))
      else reject(error)
    })
    lock.listen({...address,exclusive:true},resolve)
  })
  return lock
}
function hostCPU(){
  let total=0,idle=0,cores=0
  for(const {times} of cpus()){
    cores++
    for(const value of Object.values(times))total+=value
    idle+=times.idle
  }
  return {total,idle,cores}
}
const busy=(a,b)=>b.total>a.total?round(100*(1-(b.idle-a.idle)/(b.total-a.total))):null
// Browser-level CPU seconds include Chrome's GPU process CPU work, not GPU
// utilization. Read CDP only outside the timed route to preserve input timing.
async function cpuSnapshot(session){
  const processes=session?await session.send('SystemInfo.getProcessInfo').catch(()=>null):null
  return {host:hostCPU(),time:performance.now(),processes:processes?.processInfo}
}
function cpuSummary(a,b){
  const wallMs=b.time-a.time,cores=a.host.cores,hostBusyPercent=busy(a.host,b.host)
  const summary={wallMs:round(wallMs),logicalCPUs:cores,hostBusyPercent,chromeBusyPercent:null}
  if(!cores||!a.processes||!b.processes||cores!==b.host.cores)return summary
  const old=new Map(a.processes.map(p=>[p.id,p])),byType=new Map()
  let seconds=0,matched=0
  for(const p of b.processes){
    const previous=old.get(p.id)
    if(!previous||previous.type!==p.type)continue
    const delta=p.cpuTime-previous.cpuTime
    if(!Number.isFinite(delta)||delta<0)continue
    matched++
    seconds+=delta
    byType.set(p.type,(byType.get(p.type)||0)+delta)
  }
  if(!matched)return summary
  const percent=s=>round(s*100000/(wallMs*cores))
  // Processes absent at one endpoint cannot be attributed reliably.
  return {...summary,chromeBusyPercent:percent(seconds),matched,
    unmatchedStart:a.processes.length-matched,unmatchedEnd:b.processes.length-matched,
    chromeByTypePercent:Object.fromEntries([...byType].map(([type,s])=>[type,percent(s)]))}
}
function summarize(rows){
  if(!rows.length)return null
  const ms=rows.map(row=>row.dt).sort((a,b)=>a-b)
  const duration=ms.reduce((a,b)=>a+b,0)
  const percentile=p=>round(ms[Math.ceil(p*ms.length)-1])
  return {frames:ms.length,elapsedMs:round(duration),fps:round(ms.length*1000/duration),
    p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:percentile(1),
    over50:ms.filter(t=>t>50).length,over100:ms.filter(t=>t>100).length,over250:ms.filter(t=>t>250).length}
}

async function run(name){
  const result={name,errors:[],warnings:[]},night=name==='night-start'
  const fail=message=>{if(!result.errors.includes(message))result.errors.push(message)}
  let browser
  try{
    // A new browser profile for each run keeps saved lighting and caches separate.
    browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
    result.chrome=browser.version()
    const ctx=await browser.newContext({viewport:report.viewport,deviceScaleFactor:1,offline:true,reducedMotion:'reduce'})
    const page=await ctx.newPage()
    page.on('pageerror',err=>fail(err.message))
    page.on('crash',()=>fail('Page crashed'))
    page.on('request',r=>{if(/^https?:/.test(r.url()))fail('External request '+r.url().slice(0,180))})
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID_|GL_OUT_OF_MEMORY|WebGL:.*(?:error|lost|INVALID_)/i.test(m.text()))
        fail(m.text().slice(0,400))
      if(m.type()==='warning'&&result.warnings.length<10)result.warnings.push(m.text().slice(0,240))
    })
    await page.addInitScript(night=>{
      for(const [key,value] of Object.entries({quality:'high',night:+night,mute:1}))
        localStorage.setItem('gangnam:'+key,value)
    },night)
    await page.goto(source.href,{timeout:120000})
    await page.waitForSelector('#loader',{state:'hidden',timeout:120000})
    const settings=()=>page.evaluate(()=>({
      night:document.body.classList.contains('night'),savedNight:localStorage.getItem('gangnam:night'),
      quality:document.querySelector('#quality').value,muted:localStorage.getItem('gangnam:mute')==='1'
    }))
    result.start=await settings()
    if(result.start.night!==night||result.start.savedNight!==String(+night))fail('Wrong initial lighting')
    if(name==='day-then-N')await page.keyboard.press('n')
    await page.waitForTimeout(report.warmupMs)
    result.warmed=await settings()
    if(result.warmed.night===day||result.warmed.savedNight!==String(+!day))fail('Wrong lighting after warmup')
    if(result.warmed.quality!=='high'||!result.warmed.muted)fail('Graphics or audio settings changed')
    const session=await browser.newBrowserCDPSession().catch(()=>null)
    const cpuStart=await cpuSnapshot(session)

    // Label frames at the actual trusted keyboard event, including any stall
    // while the game switches cameras. Keep the full interval series in JSON.
    await page.evaluate(route=>{
      const $=id=>document.getElementById(id)
      const world=$('world'),hud=$('hud'),speed=$('speed')
      const log=window.nightWalk={rows:[],events:[],sizes:[],elapsed:0,hidden:false,lost:false}
      let start,last,phase='ready',size=''
      const input=e=>{
        const next=route[log.events.length]
        if(!next||!e.isTrusted||e.code!=='Key'+next[2].toUpperCase()||e.type!==(next[1]==='up'?'keyup':'keydown'))return
        phase=next[0]
        log.events.push({phase,atMs:performance.now()-start})
      }
      addEventListener('keydown',input,true)
      addEventListener('keyup',input,true)
      world.addEventListener('webglcontextlost',()=>log.lost=true)
      document.addEventListener('visibilitychange',()=>{if(document.hidden)log.hidden=true})
      return new Promise(ready=>{
        function tick(t){
          if(start===undefined){start=t;ready()}
          log.elapsed=t-start
          const current=world.width+'x'+world.height
          if(current!==size){size=current;log.sizes.push({atMs:log.elapsed,size})}
          if(last!==undefined)log.rows.push({atMs:log.elapsed,dt:t-last,phase,
            kmh:Number(speed.textContent),tracking:hud.classList.contains('tracking')})
          last=t
          if(log.elapsed<route.at(-1)[3])requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    },route)
    let lastCPU=hostCPU()
    result.hostBusyPercent={}
    for(const [step,action,key,end] of route){
      await page.keyboard[action](key)
      await page.waitForFunction(end=>window.nightWalk.elapsed>=end,end,{polling:'raf',timeout:45000})
      const next=hostCPU()
      if(next.total>lastCPU.total)result.hostBusyPercent[step]=busy(lastCPU,next)
      lastCPU=next
    }
    result.cpu=cpuSummary(cpuStart,await cpuSnapshot(session))
    const {rows,events,sizes,lost,hidden}=await page.evaluate(()=>window.nightWalk)
    result.summary=summarize(rows)
    if(long)result.laps=laps.map(i=>summarize(rows.filter(r=>r.phase.startsWith(i+'-'))))
    result.renderSizes=sizes
    result.inputs=events
    result.phases={}
    const glError=await page.evaluate(()=>document.getElementById('world').getContext('webgl2')?.getError())
    if(glError!==0)fail('WebGL status '+glError)
    if(lost||hidden)fail('WebGL context lost or tab hidden')
    if(events.length!==route.length)fail('Missing keyboard events')
    if(sizes.some(s=>s.size!=='1920x1080'))fail('Unexpected render resolution')
    for(const [phase,action] of route){
      const part=rows.filter(r=>r.phase===phase)
      const responded=part.some(r=>action==='press'?r.tracking:!r.tracking&&(action==='down'?r.kmh>0:r.kmh===0))
      result.phases[phase]={...summarize(part),responded}
      if(!responded)fail('No gameplay response: '+phase)
    }
    result.longFrames=rows.filter(r=>r.dt>100).map(r=>({phase:r.phase,atMs:round(r.atMs),ms:round(r.dt)}))
    result.intervalsMs=rows.map(r=>round(r.dt))
  }catch(error){fail(error.message.slice(0,600))}
  finally{await browser?.close()}
  return result
}

const lock=await acquireLock()
try{
  report.buildSHA256=createHash('sha256').update(readFileSync(source)).digest('hex')
  mkdirSync(dir,{recursive:true})
  for(const name of cases){
    const result=await run(name)
    report.runs.push(result)
    writeFileSync(out,JSON.stringify(report,null,2))
    console.log(name,result.summary,result.cpu,result.renderSizes,result.errors)
    if(long)console.log(laps.length,'continuous passes',result.laps?.map(l=>[l.fps,l.p95Ms,l.maxMs]))
    if(result.errors.length)process.exitCode=1
  }
  console.log(out)
}finally{lock.close()}
