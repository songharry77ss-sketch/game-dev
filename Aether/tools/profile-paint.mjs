// One passive cold start per viewport. All instrumentation lives in the in-memory
// ES module responses; no Vite cache, build, game files or real saves are used.
// Without flags, refresh the baseline. --candidate compares the alternative
// against that pass. --summary only regenerates prose from existing raw data.
import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url))
const boot=join(root,'studio/boot')
const report=join(boot,'첫화면.md')
const previous=existsSync(report)?readFileSync(report,'utf8').match(/`{3}json\s*([\s\S]*?)\s*`{3}/):null
const history=previous?JSON.parse(previous[1]):null
const baseline=history?.before||history
if(process.argv.includes('--summary')){
  assert.ok(history?.after,'No comparison to summarize')
  writeFileSync(report,describe(history.after,baseline))
  process.exit(0)
}
process.env.TEMP=process.env.TMP=boot
const {chromium}=await import('playwright')
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const base='http://127.0.0.1:5489'
const modules=new Map()
for(const name of readdirSync(join(root,'src'))){
  const source=readFileSync(join(root,'src',name),'utf8').replaceAll('\r\n','\n')
  // CSS imports retain their position in the module graph, like the dev client.
  if(name.endsWith('.css'))modules.set('/src/'+name,'const el=document.createElement("style");el.textContent='+JSON.stringify(source)+';document.head.append(el)')
  if(name.endsWith('.js'))modules.set('/src/'+name,source)
}
function patch(file,insertions){
  const key='/src/'+file+'.js'
  let src=modules.get(key)
  for(const [target,replacement] of insertions){
    assert.equal(src.split(target).length,2,'Check measurement marker in '+file+': '+target)
    src=src.replace(target,()=>replacement)
  }
  const preamble='const __q=globalThis.__paintStudy;\n'
  modules.set(key,src.startsWith(preamble)?src:preamble+src)
}
const mark=(s,id)=>[s,'__q.mark("'+id+'");'+s]
const time=(expr,id)=>[expr,'__q.time("'+id+'",()=>'+expr+')']
const townCall=modules.get('/src/map.js').match(/drawSettlement\(c,this\.t,w,scene,subjects(?:,this\.lot)?\)/)?.[0]
assert.ok(townCall,'Check drawSettlement timing marker in map.js')
patch('main',[
  mark('const initial=load()','main'),
  mark('const audio=createAudio()','loaded'),
  mark('const map=new Island','hud'),
  mark('\nresetView()\n','reset'),
  mark('if(report)show','ready'),
  mark('\nrequestAnimationFrame(loop)\n','run')
])
patch('map',[
  ['  paint(w,dt,simDt){',`  paint(w,dt,simDt){
    __q.begin(this.el)
    try{return this.__original(w,dt,simDt)}finally{__q.end()}
  }
  __original(w,dt,simDt){`],
  time('this.movePeople(w,dt,moveDt)','move'),
  ['if(island.naturalWidth)c.drawImage(plate,0,0,W,H)',
    'if(island.naturalWidth){__q.at();__q.time("plate",()=>c.drawImage(plate,0,0,W,H))}'],
  time('environment(c,this.t,w,scene)','terrain'),
  time(townCall,'town'),
  time('this.roofs?.drawTo(y)','roofs'),
  time('this.roofs?.drawTo(Infinity)','roofs'),
  time('drawTransport(c,this.t,w.era,scene.land,scene.water)','vehicles'),
  time('drawFauna(c,this.t,scene.habitats||(w.era===5?habitats:{}))','animals'),
  time('drawFire(c,time,scene)','fire'),
  time('drawVillager(c,p,x,y,this.personHeight(y),a.frame,action,a.dir,w.era,a.face)','people'),
  time('lighting(c,time,w,scene)','light'),
  time('weather(c,time,w,width,height)','weather')
])
patch('villagers',[
  ['const cache=caches[level]??=makeCache(ctx,level)',
    '__q.count("visible"+level);const cache=caches[level]??=__q.time("rig",()=>makeCache(ctx,level))'],
  ['pose(r,wardrobe(p),action,t,heading*PI/4)',
    '__q.once("pose",()=>pose(r,wardrobe(p),action,t,heading*PI/4))'],
  time('r.finish(surface)','upload')
])
// Retain the former surface generator in this instrumented response only.
// Run the byte comparison after timing ends; no extra readback during paint.
const original=`for(let i=0;i<d.length;i+=4)if(d[i+3]>180){
    const grain=(rnd()+rnd()-1)*26
    d[i]+=grain;d[i+1]+=grain;d[i+2]+=grain
  }`
const key='/src/settlement.js'
const test=process.argv.includes('--candidate')
const legacy=modules.get(key).match(/function surface\(key,seed,paint\)\{[\s\S]+?\n\}/)[0]
  .replace('function surface','function __baseline')
  .replaceAll('cache.','__originalCache.')
if(test){
  assert.ok(Array.isArray(baseline),'Run the baseline first')
  patch('settlement',[
    [original,'grainPixels(d,seed)'],
    ['function surface(key,seed,paint){',`function grainPixels(d,seed){
  for(let i=3;i<d.length;i+=4)if(d[i]>180){
    const a=Math.imul(seed,1664525)+1013904223>>>0
    seed=Math.imul(a,1664525)+1013904223>>>0
    const grain=(a+seed-4294967296)*(26/4294967296)
    d[i-3]+=grain;d[i-2]+=grain;d[i-1]+=grain
  }
}
function surface(key,seed,paint){`]
  ])
}
patch('settlement',[
  ['if(cache.has(key))return cache.get(key)','if(cache.has(key))return cache.get(key);__q.count("tiles");const __seed=seed'],
  ['cache.set(key,el)',test?'cache.set(key,el);__q.keep(key,el,()=>__baseline(key,__seed,paint))':'cache.set(key,el)'],
  time('paint({c,rnd,oval,path,fill,gradient,beam,shadow,rock,stack})','construction'),
  ['const image=c.getImageData(0,0,320,288),d=image.data',
    'const __tex=performance.now();const image=c.getImageData(0,0,320,288),d=image.data;const __read=performance.now()'],
  ['c.putImageData(image,0,0)',`const __grain=performance.now()
  c.putImageData(image,0,0)
  const __write=performance.now()
  __q.add("texture",__write-__tex)
  __q.add("readRGBA",__read-__tex)
  __q.add("grain",__grain-__read)
  __q.add("writeRGBA",__write-__grain)`]
])
if(test)modules.set(key,modules.get(key)+'\nconst __originalCache=new Map();\n'+legacy)
const html=readFileSync(join(root,'index.html'),'utf8')
const media={'webp':'image/webp','png':'image/png','woff2':'font/woff2','mp3':'audio/mpeg','webmanifest':'application/manifest+json'}
const assets=new Map()
for(const name of ['epoch0.webp','relics.webp'])assets.set(name,readFileSync(join(root,'public',name)))
async function serve(route){
  const {origin,pathname}=new URL(route.request().url())
  if(origin!==base)return route.abort()
  const send=(contentType,body)=>route.fulfill({contentType,body})
  if(pathname==='/')return send('text/html; charset=utf-8',html)
  if(modules.has(pathname))return send('text/javascript; charset=utf-8',modules.get(pathname))
  const name=pathname.replace(/^\/(public\/)?/,'')
  const type=media[name.split('.').at(-1)]
  if(!type||!/^[a-z0-9_.-]+$/i.test(name))return route.abort()
  const path=join(root,'public',name)
  if(!existsSync(path))return route.abort()
  return send(type,assets.get(name)||readFileSync(path))
}

function probe(){
  const start={},frames=[],long=[],checks=[]
  let frame,done=0
  if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
    new PerformanceObserver(list=>list.getEntries().forEach(e=>long.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true})
  }
  const now=()=>performance.now()
  globalThis.__paintStudy={
    keep(key,el,regenerate){if(frame&&frames.length===0)checks.push({key,el,regenerate})},
    compare(){
      let pixels=0,mask=0
      const rgba=el=>el.getContext('2d').getImageData(0,0,el.width,el.height).data
      for(const {key,el,regenerate} of checks){
        const prev=regenerate(),a=rgba(prev),b=rgba(el)
        for(let i=0;i<b.length;i++)if(a[i]!==b[i])throw Error('Pixel changed '+key+' at '+i)
        pixels+=b.length/4
        if(el.cover){
          for(let i=0;i<el.cover.length;i++)if(prev.cover[i]!==el.cover[i])throw Error('Hit mask changed '+key)
          mask+=el.cover.length
        }
      }
      return {tiles:checks.length,pixels,mask}
    },
    mark(key){start[key]=now()},
    begin(canvas){frame={start:now(),width:canvas.width,height:canvas.height}},
    at(){frame.background=now()},
    count(key){if(frame)frame[key]=(frame[key]||0)+1},
    add(key,ms){if(frame)frame[key]=(frame[key]||0)+ms},
    time(key,fn){
      const before=now()
      const r=fn()
      this.add(key,now()-before)
      return r
    },
    once(key,fn){
      const before=now()
      fn()
      const d=now()-before
      this.add(key,d);this.count('miss')
      if(frame)frame.cold??=d
    },
    end(){
      frame.end=now()
      frame.ms=frame.end-frame.start
      if(done<13){
        frames.push(frame)
        if(frame.background)done++
      }
      frame=null
    },
    get done(){return done>=13&&performance.getEntriesByType('paint').length>0},
    read(){
      const nav=performance.getEntriesByType('navigation')[0]
      const images=performance.getEntriesByType('resource').filter(e=>/\.webp$/.test(e.name))
      const result={start,dom:nav.domContentLoadedEventEnd,
        fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        images:images.map(e=>[e.name.split('/').at(-1),e.startTime,e.responseEnd]),
        long,frames}
      return JSON.parse(JSON.stringify(result,(_,v)=>typeof v==='number'?+v.toFixed(2):v))
    }
  }
}
const records=[]
for(const mobile of [false,true]){
  // Separate browsers avoid sharing a JIT or HTTP cache across device profiles.
  const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  try{
    const page=await browser.newPage({offline:true,serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,
      viewport:mobile?{width:390,height:844}:{width:1366,height:768},deviceScaleFactor:mobile?2:1})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('requestfailed',r=>errors.push(r.url().slice(-70)))
    await page.route('**/*',serve)
    await page.addInitScript(probe)
    await page.goto(base,{waitUntil:'domcontentloaded'})
    assert.deepEqual(errors,[])
    await page.waitForFunction(()=>globalThis.__paintStudy.done,null,{timeout:10000,polling:80})
    const data=await page.evaluate(()=>globalThis.__paintStudy.read())
    assert.deepEqual(errors,[])
    assert.ok(data.frames.some(f=>f.miss)&&data.fcp)
    if(test){
      data.checked=await page.evaluate(()=>globalThis.__paintStudy.compare())
      assert.equal(data.checked.tiles,data.frames[0].tiles)
    }
    data.device=mobile?'터치':'PC'
    data.version=browser.version()
    records.push(data)
    console.log(data.device,data.start,'FCP',data.fcp,data.long,'first two paints',data.frames.slice(0,2))
  }finally{await browser.close()}
}
const reportText=describe(records,test?baseline:null)
writeFileSync(report,reportText)
console.log(reportText.split('<details>')[0])

function describe(rows,before){
  const n=x=>(x||0).toFixed(1)
  const first=r=>r.frames[0]
  const village=r=>r.frames.find(f=>f.background)
  const sum=(f,keys)=>keys.reduce((acc,key)=>acc+(f[key]||0),0)
  const town=f=>sum(f,['town','roofs'])
  const natural=f=>sum(f,['plate','terrain','animals','vehicles','fire','light','weather'])
  const count=f=>sum(f,['visible0','visible1','visible2','visible3'])
  const median=(r,key)=>{
    const list=r.frames.filter(f=>f.background).slice(1).map(f=>f[key]||0).sort((a,b)=>a-b)
    return (list[5]+list[6])/2
  }
  const table=[],current=before||rows
  function line(name,fn){table.push('| '+[name,...current.map(fn)].join(' | ')+' |')}
  line('첫 화면 지표',r=>r.device)
  table.push('|---|---:|---:|')
  line('메인 모듈 진입',r=>n(r.start.main))
  line('게임 초기화부터 프레임 예약까지',r=>n(r.start.run-r.start.main))
  line('구석기 배경 요청 시작',r=>n(r.images.find(i=>i[0]==='epoch0.webp')?.[1]))
  line('구석기 배경 응답 종료',r=>n(r.images.find(i=>i[0]==='epoch0.webp')?.[2]))
  line('첫 paint 시작 / 종료',r=>n(first(r).start)+' / '+n(first(r).end))
  line('배경이 준비된 프레임 번호',r=>r.frames.indexOf(village(r))+1)
  line('첫 실제 배경 그리기 호출',r=>n(village(r).background))
  line('배경 준비 후 첫 paint 소요',r=>n(village(r).ms))
  line('해당 프레임 주민 / 새 포즈 수',r=>count(village(r))+' / '+village(r).miss)
  line('첫 콘텐츠 표시 FCP',r=>n(r.fcp))
  line('첫 paint 총 소요',r=>n(first(r).ms))
  line('이동·상태 갱신',r=>n(first(r).move))
  line('주민 그리기 전체',r=>n(first(r).people))
  line('화면 내 주민 / 새 포즈 수',r=>count(first(r))+' / '+first(r).miss)
  line('포즈 계산 및 래스터화 합계',r=>n(first(r).pose))
  line('첫 한 명의 포즈',r=>n(first(r).cold))
  line('주민 픽셀 버퍼 반영',r=>n(first(r).upload))
  line('집과 밭 전체',r=>n(town(first(r))))
  line('새 가옥·농지 등 그림 수',r=>first(r).tiles||0)
  line('구조물 스케치 / 픽셀 질감',r=>n(first(r).construction)+' / '+n(first(r).texture))
  const split=current.every(r=>'readRGBA' in first(r))
  if(split)line('질감 읽기 / 계산 / 쓰기',r=>[first(r).readRGBA,first(r).grain,first(r).writeRGBA].map(n).join(' / '))
  line('배경·환경·동물·불·빛',r=>n(natural(first(r))))
  line('그 밖의 paint 비용',r=>n(first(r).ms-first(r).move-first(r).people-town(first(r))-natural(first(r))))
  line('배경 표시 다음 12회 paint 중앙값',r=>n(median(r,'ms')))
  line('같은 12회 집과 밭 준비 중앙값',r=>n(median(r,'town')))
  line('같은 12회 주민 그리기 중앙값',r=>n(median(r,'people')))
  line('같은 12회 새 포즈 수 중앙값',r=>n(median(r,'miss')))
  const both=(r,i,fn)=>n(fn(first(before[i])))+' → '+n(fn(first(r)))
  const fromEach=fn=>current.map(fn).join(' / ')
  const shares=fromEach(r=>Math.round(100*town(first(r))/first(r).ms)+'%')
  const mixed=before&&rows.some((r,i)=>first(r).texture>=first(before[i]).texture)
  const comparison=before?`## 질감 연산을 바꿔 본 결과

기존에는 픽셀마다 난수를 두 번 뽑아 각각 2의 32제곱으로 나눴다. 비교용 함수는 같은 순서로 두 정수를 뽑아 합한 뒤 한 번에 환산한다. 같은 화면 조건에서 각 방식으로 새 프로필을 한 번씩 열었다. 아래 값은 기존 → 후보 순서다.

| 기기 | 첫 paint | 집과 밭 | 픽셀 질감 | 원본과 일치한 픽셀 | 가림 판정 일치 항목 |
|---|---:|---:|---:|---:|---:|
${rows.map((r,i)=>'| '+[r.device,both(r,i,f=>f.ms),both(r,i,town),both(r,i,f=>f.texture),r.checked.pixels.toLocaleString('en-US'),r.checked.mask.toLocaleString('en-US')].join(' | ')+' |').join('\n')}

시간 계측이 끝난 뒤 같은 집과 밭을 기존 코드로 별도 캐시에 다시 그렸다. 각 후보 그림의 RGBA 네 채널과 지붕 가림 판정용 배열을 대조했다. 표에 집계한 초기 구조물에는 달라진 값이 하나도 없었다. 다른 시대의 집이나 화면 전체를 비교한 결과로 확대할 수는 없다.

${mixed?'두 프로필에서 일관된 시간 단축을 확인하지 못해 게임에는 기존 연산을 유지했다.':'기기별 표본이 하나여서 후보의 효과를 일반화하기는 이르다.'} 질감 처리와 무관한 주민 그리기도 PC ${both(rows[0],0,f=>f.people)}ms, 터치 ${both(rows[1],1,f=>f.people)}ms로 달라졌다. 호스트 부하와 새 마을의 차이를 배제할 수 없다. 터치 첫 화면에 보인 주민은 ${count(first(before[1]))}명에서 ${count(first(rows[1]))}명으로 바뀌었다.

`:''
  return `# 섬에 처음 들어올 때 오래 걸린 작업

첫 프레임에서 집과 밭을 준비하고 그리는 데 전체 시간의 **${shares}**가 들었다. 수치는 PC와 터치 순서다. 가장 비싼 구간은 새 구조물 그림을 캔버스에서 읽고, 질감을 더하고, 다시 쓰는 과정이었다. 그 다음에는 이미 만든 그림을 캐시에서 가져온다.

## 기존 코드의 첫 화면

PC 1366×768, 기기 픽셀 비율 1과 터치 390×844, 기기 픽셀 비율 2를 각각 독립된 Chromium ${current[0].version}에서 한 번씩 실행했다. 새 마을을 조작 없이 관찰했다. 단위는 프레임 번호와 개수를 제외하고 밀리초다. 시각은 브라우저 탐색 시작 기준이다.

${table.join('\n')}

주민의 포즈와 버퍼는 주민 전체에, 구조물의 스케치와 질감은 집과 밭 전체에 포함된다. 그리기 호출은 자바스크립트 실행 및 동기 대기 시간만 잰다. GPU 합성 완료를 뜻하지 않는다. FCP에는 조작 화면도 포함된다. 프레임 번호는 실제로 \`Island.paint\`가 불린 순서다.

${comparison}## 다음에 검증할 개선점

1. [구조물 생성](../../src/settlement.js)에 쓰인 320×288 픽셀 그림을 각각 ${fromEach(r=>first(r).tiles)}장 읽었다. RGBA 기준 한 방향에만 ${fromEach(r=>(first(r).tiles*320*288*4/1048576).toFixed(2))} MiB다. ${split?'읽기·계산·쓰기를 구분해 가장 큰 항목부터 줄인다.':'이번 표본에서 질감은 읽기·계산·쓰기의 합이다. 다음 측정에서는 세 구간을 구분하도록 도구를 보완했다.'} 캔버스에서 픽셀을 읽을 때는 앞서 요청한 그림을 완성하는 시간도 포함될 수 있다.
2. [초기화](../../src/main.js)에서 저장한 시대를 확인한 직후 해당 [배경 한 장](../../src/epochs.js)을 요청하는 실험이 유효하다. 이번에는 두 프로필 모두 배경 응답 전에 첫 프레임을 그렸다. [지도](../../src/map.js)가 단색 바탕 위에 주민을 그린 뒤 실제 배경을 처음 넣은 프레임에서도 주민 포즈를 ${fromEach(r=>village(r).miss)}개 새로 만들었다. 배경 대기 중 첫 포즈 준비를 늦추는 방법은 첫 완성 화면이 더 늦어지지 않는지도 함께 본다.
3. 구조물 비용이 계속 크면 화면 안에 있는 초기 집과 밭부터 캐시를 나눠 준비한다. 적용 전에는 창 위치, 지붕 가림 판정, 터치로 주민을 고르는 위치와 확대 시 픽셀이 같은지 확인한다. 첫 입력까지 걸린 시간도 따로 비교한다.

## 재현 범위

게임 폴더에서 \`node tools/profile-paint.mjs\`로 기존 방식 표를 새로 쓰고 \`node tools/profile-paint.mjs --candidate\`로 메모리에서만 후보를 적용해 같은 파일에 두 표본을 기록한다. \`--summary\`는 모은 자료만 다시 정리한다.

이 도구는 소스와 자산을 메모리에 읽어 Playwright로 로컬 요청에만 응답한다. 스타일은 모듈 순서대로 삽입한다. 배포 번들의 속도와 직접 비교할 수 없으며 모듈 전달 방식, 계측 비용, 가상 단말, 호스트 부하의 영향이 있다. 실제 이용자의 저장 데이터는 사용하지 않았다.

<details><summary>두 프로필의 원시 계측값</summary>

\`\`\`json
${JSON.stringify(before?{before,after:rows}:rows,null,2)}
\`\`\`

</details>
`
}
