// Fresh-profile first-paint comparison. All alternative code lives in memory.
// node tools/profile-plate.mjs [rounds] [--ready|--warm] [--verify].
// --verify repeats only controlled visual comparisons. --summary reads data.
import {readFileSync,writeFileSync,readdirSync,existsSync,mkdirSync} from 'node:fs'
import {join,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'studio/boot'),file=name=>join(out,name)
const warm=process.argv.includes('--warm')
const verify=process.argv.includes('--verify')
const detail=warm||process.argv.includes('--ready')
const dataPath=file(warm?'plate-warm.json':detail?'plate-ready.json':'plate-timeline.json'),report=file('첫배경.md')
const mode=warm?['base','warm']:detail?['base','wait']:['base','early','gate']
const labels={base:'기존',early:'조기 요청',gate:'조기 요청과 대기',wait:'완료 전 대기',warm:'가옥 선행'}
const profiles={
  pc:{viewport:{width:1366,height:768},deviceScaleFactor:1},
  touch:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}
}
function writeReport(){
  const read=name=>JSON.parse(readFileSync(file(name),'utf8'))
  const primary=read('plate-timeline.json')
  const extra=existsSync(file('plate-ready.json'))?read('plate-ready.json'):null
  const partial=existsSync(file('plate-warm.json'))?read('plate-warm.json'):null
  writeFileSync(report,summarize(primary,extra,partial))
}
if(process.argv.includes('--summary')){
  writeReport()
  process.exit()
}
const rounds=Number(process.argv.slice(2).find(arg=>/^\d+$/.test(arg))||3)
assert.ok(Number.isInteger(rounds)&&rounds>0&&rounds<=6)
mkdirSync(out,{recursive:true})
process.env.TEMP=process.env.TMP=out
const {createServer}=await import('vite')
const {chromium}=await import('playwright')
const {PNG}=await import('pngjs')
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'

// Pin one revision across variants even if other source files change mid-run.
const snapshot=new Map()
for(const name of readdirSync(join(root,'src')).sort()){
  if(/\.(css|js)$/.test(name))snapshot.set('src/'+name,readFileSync(join(root,'src',name),'utf8').replaceAll('\r\n','\n'))
}
const patch=(name,find,replace)=>{
  const key='src/'+name+'.js'
  const src=snapshot.get(key)
  assert.equal(src.split(find).length,2,'Missing timing marker '+find)
  snapshot.set(key,src.replace(find,()=>replace))
}
patch('main','const initial=load()','__plate.mark("main");const initial=load()')
patch('main','let {w,prefs}=initial',`let {w,prefs}=initial
__plate.mark("state")
if(__plate.early&&initial.raw===null)loadPlate(w.era)`)
patch('main','\nrequestAnimationFrame(loop)\n','\n__plate.mark("loop");requestAnimationFrame(loop)\n')
patch('epochs','image.src=plateUrl(i)','__plate.request(image,i);image.src=plateUrl(i)')
patch('map','  paint(w,dt,simDt){',`  paint(w,dt,simDt){
    __plate.begin()
    try{return this.__paintOriginal(w,dt,simDt)}finally{__plate.end(this,w)}
  }
  __paintOriginal(w,dt,simDt){`)
patch('map','if(island.naturalWidth)c.drawImage(plate,0,0,W,H)',
  `if(__plate.wait&&!island.complete){
      if(__plate.prepare&&!this.preview&&w.homes)this.roofs=drawSettlement(c,this.t,w,scene,[],this.lot)
      c.fillStyle='#0b4561';c.fillRect(0,0,W,H);c.restore();return
    }
    if(island.naturalWidth){__plate.ready();c.drawImage(plate,0,0,W,H)}`)
patch('map',"else{c.fillStyle='#0b4561';c.fillRect(0,0,W,H)}",
  `else{c.fillStyle='#0b4561';c.fillRect(0,0,W,H)
    if(__plate.gate&&!island.complete){c.restore();return}
  }`)
const actor='drawVillager(c,p,x,y,this.personHeight(y),a.frame,action,a.dir,w.era,a.face)'
patch('map',actor,'__plate.actor(()=>'+actor+')')
patch('villagers','    pose(r,wardrobe(p),action,t,heading*PI/4)',
  '    __plate.miss();pose(r,wardrobe(p),action,t,heading*PI/4)')

function init({strategy,manual,detail}){
  const now=performance.now.bind(performance)
  // Match random walkers across samples. Real clocks run for all timed loads.
  let seed=228
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const frameQ=[]
  let t=1000
  if(manual){
    // resumePlan retains fractional seconds even for a newly created world.
    // Freeze wall time as well as animation time for the visual check only.
    Date.now=()=>1780000000000+t
    performance.now=()=>t
    window.requestAnimationFrame=f=>frameQ.push(f)
    window.step=()=>{t+=100;frameQ.splice(0).forEach(f=>f(t))}
  }
  const timeline={},frames=[],long=[]
  let image,frame,state
  const mark=k=>{timeline[k]=now();if(manual&&k==='main')seed=228}
  if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
    new PerformanceObserver(list=>list.getEntries().forEach(e=>long.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true})
  }
  if(!manual)requestAnimationFrame(function tick(){
    if(timeline.complete){mark('next');return}
    requestAnimationFrame(tick)
  })
  window.__plate={
    early:['early','gate'].includes(strategy),gate:strategy==='gate',
    wait:strategy==='wait'||strategy==='warm',prepare:strategy==='warm',mark,timeline,
    request(img,i){
      if(i!==0||image)return
      image=img;mark('requested')
      img.addEventListener('load',()=>mark('loaded'),{once:true})
    },
    begin(){frame={start:now(),actors:0,miss:0,complete:image?.complete,width:image?.naturalWidth}},
    miss(){if(frame)frame.miss++},
    actor(fn){
      const start=now()
      fn()
      frame.actors+=now()-start
    },
    ready(){frame.attempt=now();if(!detail||image.complete)frame.draw=frame.attempt},
    end(map,w){
      frame.end=now()
      frame.duration=frame.end-frame.start
      if(manual||!timeline.complete)frames.push(frame)
      if(frame.draw&&!timeline.complete)mark('complete')
      if(manual)state={time:w.time,era:w.era,clock:map.t,
        people:[...map.people].map(([id,a])=>[id,a.x,a.y,a.action,a.frame])}
      frame=null
    },
    get image(){return image},
    get state(){return state},
    get frames(){return frames},
    get done(){return timeline.next&&performance.getEntriesByName('first-contentful-paint').length},
    read(){
      const plates=performance.getEntriesByType('resource').filter(e=>e.name.endsWith('epoch0.webp'))
      const e=plates[0]
      const fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime
      const result={timeline,frames,long,fcp,plateCount:plates.length,start:e?.startTime,end:e?.responseEnd,bytes:e?.encodedBodySize}
      return JSON.parse(JSON.stringify(result,(_,v)=>typeof v==='number'?+v.toFixed(2):v))
    }
  }
}

const port=5489,url='http://127.0.0.1:'+port+'/'
const plate=readFileSync(join(root,'public/epoch0.webp'))
let latency=0
const server=await createServer({
  root,configFile:false,cacheDir:file('plate-cache'),logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]},
  server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null,open:false},
  plugins:[{name:'local-paint-meter',enforce:'pre',configureServer(s){
    s.middlewares.use((request,response,next)=>{
      if(!latency||request.url!=='/epoch0.webp')return next()
      setTimeout(()=>{
        response.writeHead(200,{'Content-Type':'image/webp','Content-Length':plate.length})
        response.end(plate)
      },latency)
    })
  },load(id){
    const name=relative(root,id.split('?')[0]).replaceAll('\\','/')
    return snapshot.get(name)??null
  }}]
})
const data=verify?JSON.parse(readFileSync(dataPath,'utf8')):{rounds,measurements:[],checks:[]}
if(verify){
  data.earlierChecks??=data.checks
  data.checks=[]
}
let browser
try{
  await server.listen()
  // Warm transforms on the dev server, never the profile to be tested.
  for(const file of ['@vite/client',...snapshot.keys()])await server.transformRequest('/'+file)
  browser=await chromium.launch({...(existsSync(chrome)?{executablePath:chrome}:{}),
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
  data.browser=browser.version()
  async function visit(profile,strategy,manual,work){
    const page=await browser.newPage({...profiles[profile],serviceWorkers:'block'})
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push([r.status(),r.url()])})
    page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))errors.push('Non-local URL')})
    await page.addInitScript(init,{strategy,manual,detail})
    try{
      const load=async()=>{
        await page.goto(url,{waitUntil:'domcontentloaded'})
        assert.deepEqual(errors,[])
        await page.waitForFunction(()=>!!window.__plate.timeline.loop,null,{polling:40})
      }
      const r=await work(page,load)
      assert.deepEqual(errors,[])
      return r
    }catch(e){console.error('Profile errors',errors);throw e}
    finally{await page.context().close()}
  }
  for(let round=0;!verify&&round<rounds;round++){
    const order=round%2?['touch','pc']:['pc','touch']
    for(const profile of order){
      for(const lag of (detail?(round%2?[75,0]:[0,75]):[0]))for(let i=0;i<mode.length;i++){
        latency=lag
        const strategy=mode[((profile==='pc'?i:mode.length-1-i)+round+Number(lag>0))%mode.length]
        const r=await visit(profile,strategy,false,async(page,load)=>{
          await load()
          await page.waitForFunction(()=>!!window.__plate.done,null,{polling:55})
          return page.evaluate(()=>window.__plate.read())
        })
        assert.equal(r.plateCount,1)
        assert.ok(r.frames.at(-1).draw)
        if(lag)assert.ok(r.end-r.start>lag-3)
        data.measurements.push({profile,round:round+1,strategy,lag,...r})
        console.log(round+1,profile,strategy,lag,'FCP',r.fcp,'drawn',Math.round(r.timeline.complete),
          'next',Math.round(r.timeline.next),'misses',r.frames.map(f=>f.miss))
      }
    }
  }
  latency=0
  if(!verify)writeFileSync(dataPath,JSON.stringify(data,null,2))
  // A controlled delay makes overlapping startup work unambiguous. These
  // manual frames and all pixel readbacks are separate from timed visits.
  for(const [profile,failed] of [['pc',false],['touch',false],['touch',true]]){
    let reference
    for(const strategy of ['base',mode.at(-1)]){
      const sample=await visit(profile,strategy,true,async(page,load)=>{
        let resume
        const hold=new Promise(resolve=>resume=resolve)
        await page.route('**/epoch0.webp',async route=>{
          await hold
          if(failed)await route.abort('failed')
          else await route.continue()
        })
        await load()
        const waiting=await page.evaluate(()=>{
          window.step();window.step()
          return {frames:__plate.frames,state:__plate.state}
        })
        resume()
        await page.waitForFunction(()=>window.__plate.image?.complete,null,{polling:35})
        return page.evaluate(async({waiting,failed})=>{
          if(!failed)await __plate.image.decode()
          window.step()
          const canvas=document.querySelector('#world')
          return {waiting,frames:__plate.frames,state:__plate.state,png:canvas.toDataURL()}
        },{waiting,failed})
      })
      const bytes=Buffer.from(sample.png.split(',')[1],'base64')
      const png=PNG.sync.read(bytes)
      assert.equal(sample.frames.length,3)
      assert.equal(Boolean(sample.frames[2].draw),!failed)
      assert.ok(sample.frames[2].miss>0)
      if(strategy==='base'){
        reference={sample,png}
        assert.ok(sample.frames[0].miss>0)
        continue
      }
      assert.equal(sample.frames[0].miss+sample.frames[1].miss,0)
      const sameState=JSON.stringify(reference.sample.state)===JSON.stringify(sample.state)
        &&JSON.stringify(reference.sample.waiting.state)===JSON.stringify(sample.waiting.state)
      let changed=0
      for(let i=0;i<png.data.length;i+=4){
        for(let j=0;j<4;j++)if(png.data[i+j]!==reference.png.data[i+j]){changed++;break}
      }
      if(!sameState){
        const old=reference.sample.state.people
        console.log('First differing states',old.find((p,i)=>JSON.stringify(p)!==JSON.stringify(sample.state.people[i])),
          sample.state.people.find((p,i)=>JSON.stringify(p)!==JSON.stringify(old[i])))
      }
      const check={profile,failed,sameState,changed,pixels:png.width*png.height,
        timeBase:reference.sample.state.time,timeGate:sample.state.time,
        base:reference.sample.frames.map(f=>f.miss),gate:sample.frames.map(f=>f.miss)}
      data.checks.push(check)
      if(!failed&&!detail)writeFileSync(file('plate-'+profile+'.png'),bytes)
      console.log('Matched reference',check)
    }
  }
  writeFileSync(dataPath,JSON.stringify(data,null,2))
  writeReport()
}finally{
  if(browser)await browser.close()
  await server.close()
}

function summarize(data,extra,partial){
  const profileName=p=>p==='pc'?'PC':'터치'
  const row=(...items)=>'| '+items.join(' | ')+' |'
  const median=(samples,fn)=>{
    const xs=samples.map(fn).sort((a,b)=>a-b)
    return ((xs[Math.floor(xs.length/2)]+xs[Math.floor((xs.length-1)/2)])/2).toFixed(1)
  }
  function readings(dataset,profile,strategy,lag=0){
    const samples=dataset.measurements.filter(r=>r.profile===profile&&r.strategy===strategy&&(r.lag||0)===lag)
    const med=fn=>median(samples,fn)
    return {samples,
      start:med(r=>r.start-r.timeline.main),
      end:med(r=>r.end-r.timeline.main),
      pre:med(r=>r.frames.slice(0,-1).reduce((s,v)=>s+v.miss,0)),
      people:med(r=>r.frames.reduce((s,f)=>s+f.actors,0)),
      full:med(r=>r.timeline.complete-r.timeline.main),
      next:med(r=>r.timeline.next-r.timeline.main),
      fcp:med(r=>r.fcp-r.timeline.main),
      nav:med(r=>r.fcp)
    }
  }
  const lines=[]
  for(const profile of ['pc','touch'])for(const strategy of ['base','early','gate']){
    const stats=readings(data,profile,strategy)
    lines.push(row(profileName(profile),labels[strategy],stats.start,stats.end,stats.full,stats.nav))
  }
  const tests=[[extra,'wait'],[partial,'warm']].filter(([d])=>d)
  const attempts=tests.flatMap(([d])=>d.measurements.filter(r=>r.strategy==='base'))
  const incomplete=attempts.filter(r=>r.frames.some(f=>f.attempt&&!f.complete))
  const compare=[]
  let regressions=0
  for(const [batch,strategy] of tests){
    for(const profile of ['pc','touch'])for(const lag of [0,75]){
      const a=readings(batch,profile,'base',lag),b=readings(batch,profile,strategy,lag)
      const change=key=>a[key]+' → '+b[key]
      if(+b.full>+a.full)regressions++
      compare.push(row(labels[strategy],profileName(profile),lag,change('pre'),change('people'),
        change('full'),change('next'),change('fcp')))
    }
  }
  const checks=[[data,'gate'],...tests].flatMap(([d,id])=>d.checks.map(c=>({...c,id})))
  const allSame=checks.every(c=>c.sameState&&c.changed===0)
  const oldDiff=tests.flatMap(([d])=>(d.earlierChecks||[]).filter(c=>c.changed))
  const mixed=regressions>0
  const explanation=tests.map(([batch,variant])=>{
    const shift=lag=>Number(readings(batch,'touch',variant,lag).full)-Number(readings(batch,'touch','base',lag).full)
    const describe=lag=>Math.abs(shift(lag)).toFixed(1)+'ms '+(shift(lag)>0?'늦어졌다':shift(lag)<0?'빨라졌다':'차이였다')
    return '터치에서 ‘'+labels[variant]+'’ 방식으로 첫 지도를 그린 시점은 추가 지연 없이 '+describe(0)+'. 75ms 지연을 주면 '+describe(75)+'.'
  }).join('\n\n')
  return `# 배경을 기다리면 마을이 더 빨리 나타날까?

${mixed?'**기존 그리기 순서를 유지한다.** 대기 중에 주민 포즈를 만드는 일은 줄일 수 있었다. 하지만 '+compare.length+'가지 비교 중 '+regressions+'가지에서 배경이 갖춰진 첫 지도를 그리는 시간이 길어졌다.':'메인 모듈이 시작된 뒤 첫 지도가 그려질 때까지의 시간을 비교했다.'}

${explanation}

PC 1366×768은 기기 픽셀 비율 1, 터치 390×844는 2로 설정했다. Chromium ${data.browser}에서 새 브라우저 컨텍스트를 매번 만들고, 조건마다 ${data.rounds}회씩 교대로 측정한 중앙값을 썼다. 시간 단위는 밀리초다. 포즈 생성 수는 그림 캐시에 없는 주민 동작을 새로 계산한 횟수다.

## 배경 요청 시점을 앞당긴 경우

새 마을일 때만 저장 데이터 확인 직후에 해당 시대의 배경을 요청했다. 세 번째 조건은 요청도 앞당기고 이미지 폭이 아직 0일 때 단색 바탕만 그렸다. 요청과 응답은 메인 모듈 진입 기준이며, 첫 콘텐츠 표시(FCP)는 탐색 시작 기준이다.

| 화면 | 방식 | 요청 시작 | 응답 종료 | 배경 그리기 첫 시도 종료 | 탐색부터 FCP |
|---|---|---:|---:|---:|---:|
${lines.join('\n')}

첫 시도는 이미지의 가로 크기가 확인된 뒤 지도 그리기를 마친 시점이다. 후속 시험에서 기존 방식 ${attempts.length}회 중 ${incomplete.length}회는 가로 크기가 이미 양수여도 이미지가 로드 중이었다. 아래에서는 완료 조건을 더 엄격하게 잡았다.

## 배경 완료 전 그리기를 줄인 경우

요청 시점은 기존과 같게 유지했다. 주민의 이동과 시뮬레이션은 계속 갱신했다. **완료 전 대기**는 이미지 수신 전 단색 바탕만 그렸고, **가옥 선행**은 그동안 현재 화면의 집과 밭도 캐시에 준비했다. 이미지가 실패하면 두 방식 모두 기존 대체 화면을 그렸다.

같은 묶음에서 잰 **기존 → 후보** 순서다. 추가 지연 75는 해당 배경 파일 한 장만 로컬 서버가 75ms 기다렸다가 보낸 조건이다. 누적 주민 시간은 배경이 준비된 첫 프레임까지의 합계다. 지도 종료, 다음 프레임 호출, FCP는 모두 메인 모듈 진입 기준이다.

| 방식 | 화면 | 추가 지연 | 배경 전 포즈 수 | 누적 주민 시간 | 지도 종료 | 다음 프레임 | FCP |
|---|---|---:|---:|---:|---:|---:|---:|
${compare.join('\n')}

이미지 수신이 완료되고 가로 크기가 양수인 첫 지도 그리기 함수의 반환 시점을 쟀다. 다음 프레임 호출도 모니터 표시 완료를 보장하지 않는다. FCP에는 조작 화면만 먼저 나온 경우도 포함된다. 배경이 느릴 때는 FCP가 당겨져도 완성된 마을은 늦게 나타날 수 있다.

## 같은 시각의 지도를 대조한 결과

모든 시간 계측과 별개로 배경을 두 프레임 동안 보류했다. 0.1초 간격으로 세 번 갱신하고 마지막에 지도 픽셀, 게임 시각, 시대, 주민 좌표와 행동 및 동작 진행도를 대조했다. ${allSame?'완성 지도와 배경 실패 시 대체 화면이 모두 일치했다.':'일부 조건에서 차이가 있었다.'} 기다리는 동안 보이던 미완성 그림은 후보에서 의도적으로 생략했다.

| 방식 | 화면 | 배경 | 주민 상태 일치 | 다른 픽셀 / 전체 | 기존 포즈 수 | 후보 포즈 수 |
|---|---|---|---|---:|---:|---:|
${checks.map(c=>row(labels[c.id],profileName(c.profile),c.failed?'실패':'지연',c.sameState?'예':'아니요',
    c.changed+' / '+c.pixels,c.base.join(' → '),c.gate.join(' → '))).join('\n')}

${oldDiff.length?'초기 대조에서 애니메이션 시간만 고정했을 때는 터치 조건 '+oldDiff.length+'건에서 좌표와 픽셀이 달랐다. 저장 복귀 계산에도 쓰이는 시스템 시각까지 고정한 뒤 두 후속 시험의 대조를 다시 했다. 초기 차이도 원자료의 earlierChecks에 남겼다.':''}

[PC 지도](plate-pc.png) · [터치 지도](plate-touch.png) · [요청 시점](plate-timeline.json) · [완료 전 대기](plate-ready.json) · [가옥 선행](plate-warm.json)

## 재현 방법과 한계

[측정 도구](../../tools/profile-plate.mjs)는 실험마다 시작 시점의 소스 모듈을 메모리에 읽고 127.0.0.1의 별도 Vite 서버에서 응답을 바꾼다. 모듈 변환을 미리 완료하고 기존 게임 저장과 외부 서비스는 사용하지 않는다. 매번 같은 난수열로 시작하되 시간 측정 때는 브라우저 시계를 그대로 둔다. 실험 사이 개발 중인 다른 모듈이 바뀔 수 있으므로 같은 묶음 안에서만 후보와 기존 코드를 비교한다. 조건별 표본이 적으며 다른 프로그램의 부하와 브라우저가 쓰는 시스템 캐시를 완전히 분리하지 못했다. 실제 휴대전화나 배포판 수치로 해석할 수 없다.

\`\`\`sh
node tools/profile-plate.mjs 3
node tools/profile-plate.mjs --ready 3
node tools/profile-plate.mjs --warm 3
\`\`\`

\`--verify\`를 덧붙이면 시간 자료를 유지하고 지도와 주민만 대조한다. \`--summary\`는 기존 자료로 이 문서만 다시 쓴다.
`
}
