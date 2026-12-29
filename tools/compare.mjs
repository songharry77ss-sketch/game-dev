import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'

const local = name => new URL(name,import.meta.url)
const versions = [['walk1','이전'],['quality','개선']]
const scenes = [['day','낮'],['night','밤'],['portrait','대화'],['sidewalk','거리 산책'],['corner','달리기'],['side','시야'],['shops','상가'],['evening','11번 출구']]
const output = local('../강남 그래픽 비교.html')
function startupComparison(results){
  const control=local('first-walk/control-0651.json')
  const previous=local('checkpoints/20261227-0651/강남 드라이브.html')
  if(!existsSync(control)||!existsSync(previous))return ''
  const base=JSON.parse(readFileSync(control))
  const digest=createHash('sha256').update(readFileSync(previous)).digest('hex')
  const same=r=>r.mode==='offline'&&r.night&&r.quality==='high'&&r.initial.tracking&&
    r.viewport.width===1920&&r.viewport.height===1080&&r.chrome===base.chrome&&
    r.reducedMotion==='no-preference'&&r.errors.length===0&&JSON.stringify(r.plan)===JSON.stringify(base.plan)
  const latest=results.filter(r=>same(r)&&r.buildSHA256!==base.buildSHA256)
  if(digest!==base.buildSHA256||!same(base)||!latest.length)return ''
  function strip(r,name){
    const ticks=r.frames.filter(row=>row[0]==='promenade')
      .map(row=>row[1]+row[3]-r.initial.atMs).filter(ms=>ms>=0&&ms<3500)
    const markers=ticks.map(ms=>'M'+(ms/5).toFixed(2)+' 1v19').join('')
    const label=name+' · 시작까지 '+(r.initial.atMs/1000).toFixed(2)+'초 · '+ticks.length+'회'
    return '<div class="start-run"><b>'+label+'</b>'+
      '<svg aria-hidden="true" viewBox="0 0 700 21" preserveAspectRatio="none"><path stroke="currentColor" stroke-width="1.8" d="'+markers+'"/></svg>'+
      '<div class="scale" aria-hidden="true"><span>0초</span><span>1.75초</span><span>3.5초</span></div>'+
      '<span>첫 W 구간 최장 '+r.phases.approach.maxMs.toFixed(1)+'ms · 첫 C 구간 최장 '+r.phases.front.maxMs.toFixed(1)+'ms</span></div>'
  }
  return '<div id="startup"><b>로딩이 끝난 직후의 3.5초</b>'+
    '<p>야간 · 1920 × 1080 · 높음. 세로선 한 개는 브라우저가 화면 갱신 함수를 한 번 호출한 시점입니다. 빈 구간이 길수록 다음 호출까지 오래 걸렸습니다.</p>'+
    strip(base,'예열 개선 전')+latest.map((r,i)=>strip(r,'현재 실행판'+(latest.length>1?' '+(i+1):''))).join('')+
    '<p>시작 시간은 파일을 열고 로딩 안내가 사라질 때까지입니다. W와 C는 각 조작 구간의 프레임 시각 간격입니다. 녹화 없이 별도로 실행했으며 PC 부하와 캐시에 따라 달라질 수 있습니다.</p></div>'
}
function openingResults(){
  const folder=local('first-walk/')
  if(!existsSync(folder))return ''
  const hash=createHash('sha256').update(readFileSync(local('../강남 드라이브.html'))).digest('hex')
  const results=readdirSync(folder).filter(s=>/^offline-(night|day)-.*\.json$/.test(s))
    .map(s=>JSON.parse(readFileSync(new URL(s,folder))))
    .filter(r=>r.buildSHA256===hash&&r.reducedMotion==='no-preference'&&!r.errors.length&&r.walkWithStory&&r.initial?.tracking)
    .sort((a,b)=>a.date.localeCompare(b.date))
  if(!results.length)return ''
  const show=(n,k=1)=>Number.isFinite(n)?n.toFixed(k):'–'
  const lines=results.map(r=>{
    const delays=['dialogue','invite','front'].map(key=>show(r.inputs.find(e=>e.phase===key)?.domMs)).join(' / ')
    const walk=r.walkWithStory
    return '<li><b>'+(r.night?'밤':'낮')+' · 동행 '+show(walk.fps,2)+' FPS · p95 '+show(walk.p95Ms)+'ms</b>'+
      '<br>동행 중 최장 간격 '+show(walk.maxMs)+'ms'+
      '<br>로딩 안내 종료까지 '+show(r.initial.atMs/1000,2)+'초'+
      '<br>자동 산책 시작 직후 '+r.phases.promenade.frames+'프레임 · 최장 간격 '+show(r.phases.promenade.maxMs)+'ms'+
      '<br>대화 / 동행 / 정면 안내 표시 '+delays+'ms'+
      '<br>걸음을 시작한 뒤 '+show(r.story.afterWMs/1000,2)+'초에 11m 이야기 도착</li>'
  })
  return '<details id="openingWalk"><summary>첫 실행부터 동행까지 '+lines.length+'회</summary>'+startupComparison(results)+
    '<p>매번 새 Chrome에서 자동 산책으로 시작해 W → E → Q → C → W 순으로 조작했습니다. 동행 구간은 마지막 W를 누른 동안입니다. 안내 표시 시간은 키 입력부터 화면 문구가 바뀔 때까지이며 모니터에 그려지는 시간은 포함하지 않습니다.</p><ol>'+lines.join('')+'</ol></details>'
}
function walkingResults(){
  const directory=local('night-walk/')
  if(!existsSync(directory))return ''
  const hash=createHash('sha256').update(readFileSync(local('../강남 드라이브.html'))).digest('hex')
  const samples=readdirSync(directory).filter(s=>/^(long-)?current-.*\.json$/.test(s))
    .map(s=>JSON.parse(readFileSync(new URL(s,directory))))
    .filter(r=>r.buildSHA256===hash&&r.runs.length===(r.route.length>6?1:2)&&r.runs.every(q=>q.summary&&!q.errors.length))
    .sort((a,b)=>a.date.localeCompare(b.date))
  if(!samples.length)return ''
  const runs=samples.flatMap(r=>{
    const start=Date.parse(r.date)
    // A report takes at least its own sampled duration to complete. Note
    // overlaps known from that lower bound even for reports without end times.
    const end=r=>Date.parse(r.date)+r.runs.reduce((sum,x)=>sum+x.summary.elapsedMs,0)
    const overlap=samples.some(other=>other!==r&&start<end(other)&&Date.parse(other.date)<end(r))
    return r.runs.map(run=>({...run,overlap}))
  })
  const cpuLine=cpu=>Number.isFinite(cpu?.hostBusyPercent)&&Number.isFinite(cpu?.chromeBusyPercent)?
    '<br>평균 CPU 사용률 · PC 전체 '+cpu.hostBusyPercent.toFixed(1)+'% · 게임용 Chrome '+cpu.chromeBusyPercent.toFixed(1)+'%':''
  const rows=runs.map(({name,summary:s,overlap,cpu})=>'<li><b>'+Math.round(s.elapsedMs/1000)+'초 · '+(name==='night-start'?'야간 시작':'낮 → 야간')+(overlap?' · 동시 실행':'')+
    '</b> '+s.fps.toFixed(2)+' FPS · p95 '+s.p95Ms.toFixed(1)+'ms<br>최장 '+s.maxMs.toFixed(1)+'ms · 100ms 초과 '+s.over100+'회'+cpuLine(cpu)+'</li>')
  return '<details id="nightWalk"><summary>야간 보행 반복 측정 '+rows.length+'회</summary>'+
    '<p>현재 실행판에서 걷기와 거리 산책을 번갈아 조작했습니다. 기본 코스는 14초이며 42초 측정은 한 탭에서 세 번 연속 진행합니다. 측정 순서대로 표시하며 다른 프로그램의 부하는 통제하지 않았습니다.</p>'+
    (runs.some(r=>r.overlap)?'<p>‘동시 실행’은 이 게임의 두 테스트가 겹친 회차입니다. 컴퓨터의 처리 자원을 함께 사용했습니다.</p>':'')+
    '<ol>'+rows.join('')+'</ol>'+
    (runs.some(r=>cpuLine(r.cpu))?'<p>전체 CPU 사용률에는 게임을 실행한 Chrome도 포함됩니다. Chrome 수치는 측정 전후에 확인된 프로세스의 CPU 시간을 모든 논리 코어 기준으로 환산한 근삿값입니다.</p>':'')+
    '</details>'
}
const film=readFileSync(local('acting/comparison.mp4'))
if(film.toString('ascii',4,8)!=='ftyp')throw Error('움직임 비교용 MP4를 확인하세요.')
const chapters=[[0,'전체'],[36,'만복'],[72,'단비'],[108,'여울'],[144,'대화']]
const jumps=chapters.map(([frame,title])=>'<button data-frame="'+frame+'">'+title+'</button>').join('')
const walk=JSON.parse(readFileSync(local('quality-benchmark.json'),'utf8')).promenade
if(!(walk?.frames>0&&walk.seconds>=6&&walk.fps>0))throw Error('거리 산책 실시간 측정이 필요합니다.')
const metrics = versions.map(([key])=>{
  const report=JSON.parse(readFileSync(local(key+'-benchmark.json'),'utf8'))
  if(report.width!==1920||report.height!==1080||report.preset!=='high'){
    throw Error(key+' 측정 설정을 확인하세요. 1920 × 1080, 높음 기준입니다.')
  }
  return scenes.slice(0,2).map(([scene])=>{
    const {fps,frames,p95Ms}=report[scene]||{}
    if(![fps,frames,p95Ms].every(n=>Number.isFinite(n)&&n>0))throw Error(key+' '+scene+' 측정값이 없습니다.')
    return {fps:fps.toFixed(2),frames,p95:p95Ms.toFixed(2)}
  })
})
const paths={
  motion:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
  play:'<path d="M6 4v16l13-8Z" fill="currentColor"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  shops:'<path d="M4 10v11h16V10M2 10l2-7h16l2 7a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 10Zm7-7-.4 7M15 3l.4 7M9 21v-6h6v6"/>',
  evening:'<rect x="5" y="2" width="14" height="16" rx="4"/><path d="M5 10h14M8 18l-3 4m11-4 3 4M8 14h1m6 0h1M12 3v7"/>',
  corner:'<circle cx="16" cy="4" r="2"/><path d="M5 13l3-4 5-2 3 5h4M13 7l-3 7 5 2-2 6M10 14l-4 5-4-1"/>',
  side:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  sidewalk:'<circle cx="14" cy="4" r="2"/><path d="M7 13l1-4 5-2 2 5 4 1M13 7l-2 8 5 3v4M11 15l-3 5-4 2"/>',
  day:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  night:'<path d="M21 13a9 9 0 1 1-10-10 7.5 7.5 0 0 0 10 10Z"/>',
  portrait:'<path d="M21 11c0 5-4 8-9 8a11 11 0 0 1-4-.7L3 21l1.3-5A7 7 0 0 1 3 11c0-5 4-8 9-8s9 3 9 8Z"/><path d="M8 11h.1m4 0h.1m4 0h.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-4v.2"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  drag:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5"/>',
  half:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 2v20"/>'
}
const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[key]+'</svg>'
const tabs=scenes.map(([id,title],i)=>'<button aria-pressed="'+(i===0)+'">'+icon(id)+title+'</button>').join('')
const panels=scenes.map(([id,title],i)=>{
  const images=versions.map(([version,name])=>{
    const prefix=id==='evening'&&version!=='quality'?'checkpoints/20261227-0717/offline/':
      ['shops','evening'].includes(id)?'urban/'+(version==='quality'?'offline/':'before/'):
      ['corner','side'].includes(id)?'running/'+(version==='quality'?'after/':'before/'):
      version==='quality'&&id==='sidewalk'?'':version+'-'
    const bytes=readFileSync(local(prefix+id+'.jpg'))
    if(bytes[0]!==255||bytes[1]!==216)throw Error(version+'-'+id+' JPEG 파일을 확인하세요.')
    const other=id==='evening'?' data-day="data:image/jpeg;base64,'+readFileSync(local(prefix+'exit.jpg')).toString('base64')+'"':''
    return '<img width="1920" height="1080" draggable="false" alt="'+title+' 장면 '+name+'"'+other+' src="data:image/jpeg;base64,'+bytes.toString('base64')+'">'
  }).join('')
  return '<div class="pair"'+(i?' hidden':'')+'>'+images+'</div>'
}).join('')
const rows=scenes.slice(0,2).map(([,scene],i)=>versions.map(([,label],v)=>{
  const {fps,frames,p95}=metrics[v][i]
  return '<tr><th scope="row">'+scene+' · '+label+'</th><td>'+fps+'</td><td>'+p95+'</td><td>'+frames+'</td></tr>'
}).join('')).join('')

const html=`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>강남 시티 · 그래픽과 인물 움직임 비교</title>
<style>
*{box-sizing:border-box}
[hidden]{display:none!important}
:root{--gold:#ffcf47;--ink:#101217;--edge:clamp(14px,2.25vw,48px);--glass:rgba(13,16,22,.93)}
body{margin:0;background:#0b0d11;color:#f7f8fa;font:500 15px/1.4 "Malgun Gothic","Apple SD Gothic Neo",Arial,sans-serif;word-break:keep-all}
button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 18px;color:inherit;font:inherit;font-weight:700;border:0;background:none;cursor:pointer;border-radius:99px;white-space:nowrap;transition:background .14s,color .14s}
button:hover{background:#ffffff1c}
button[aria-pressed=true]{background:var(--gold);color:#171712}
button:focus-visible,#seek:focus-visible,#stage:focus-visible .knob{outline:3px solid white;outline-offset:3px}
svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
main{position:relative;display:grid;place-items:center;height:100vh;height:100svh;isolation:isolate}
#viewer{display:contents}
#stage{position:relative;width:min(100vw,177.7778vh);width:min(100vw,177.7778svh);aspect-ratio:16/9;--cut:50%;outline:none;cursor:ew-resize;touch-action:none;user-select:none;overflow:hidden;background:#171a20}
img,canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
img+img{clip-path:inset(0 0 0 var(--cut))}
.rail{position:absolute;top:0;bottom:0;left:var(--cut);width:2px;transform:translateX(-50%);background:white;box-shadow:0 0 0 1px #171a2160,0 0 16px #0005;pointer-events:none}
.knob{display:grid;place-items:center;position:absolute;left:clamp(25px,var(--cut),100% - 25px);top:50%;width:44px;height:44px;border-radius:50%;transform:translate(-50%,-50%);background:#fff;color:#18191b;box-shadow:0 2px 14px #0006;transition:background .15s}
.knob svg{width:25px;height:25px;stroke-width:2.25}
#stage:hover .knob,#stage:active .knob{background:var(--gold)}
header,footer{position:absolute;left:0;right:0;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:var(--edge);pointer-events:none;z-index:1}
header{top:0;background:linear-gradient(#05080dd9,transparent);padding-bottom:54px}
footer{bottom:0;background:linear-gradient(transparent,#05080dbf);padding-top:52px}
header>*,footer>*{pointer-events:auto}
h1{margin:0;font:italic 1000 clamp(18px,1.6vw,30px)/1 Arial,sans-serif;letter-spacing:-1px;text-shadow:0 1px 9px #0008}
h1 b{color:var(--gold);font-weight:inherit}
h1 small{display:block;font:700 12px/1.5 "Malgun Gothic",sans-serif;letter-spacing:.14em;margin-top:5px}
.pill,.stat{background:var(--glass);border:1px solid #ffffff30;box-shadow:0 4px 22px #0003}
.pill{display:flex;gap:2px;border-radius:99px;padding:4px;align-items:center}
.choices{display:flex;gap:10px;align-items:center}
#motion{padding:0 14px;min-height:44px;gap:6px;border-color:#ffcf4799;font-size:14px}
#motion[aria-pressed=false]{color:var(--gold)}
#info{justify-self:end;padding:0 16px;font-size:13px;min-height:42px;gap:9px}
#info:hover{background:#292e38}
.stat{justify-self:start;display:flex;align-items:baseline;gap:7px;padding:11px 15px;border-radius:13px;font-weight:700}
.stat:last-child{justify-self:end;color:var(--gold)}
.stat span{align-self:center;font-size:13px;margin-right:5px}
.stat strong{font:700 25px/1 Arial,sans-serif;font-variant-numeric:tabular-nums}
.stat small{font:700 11px/1 Arial,sans-serif}
.stat.plain span{margin:0}
.stat.plain :not(span){display:none}
dialog{width:min(440px,92vw);border:1px solid #3f434b;padding:22px 24px;border-radius:20px;color:#fafbfc;background:#171a21;box-shadow:0 15px 64px #0009}
dialog::backdrop{background:#06090cb8;backdrop-filter:blur(5px)}
dialog h2{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px;font-size:21px}
dialog button{width:40px;padding:0}
#nightWalk{margin-top:14px;border:1px solid #ffffff29;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.55}
#nightWalk summary{cursor:pointer;font-weight:700;color:var(--gold)}
#nightWalk p{margin-top:7px}
#nightWalk ol{padding-left:21px;margin:8px 0 0;font-variant-numeric:tabular-nums}
#nightWalk li{margin-top:6px;color:#d0d7df}
#nightWalk b{color:#fff}
#openingWalk{margin-top:12px;border:1px solid #ffffff29;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.55}
#openingWalk summary{cursor:pointer;font-weight:700;color:var(--gold)}
#openingWalk ol{padding-inline-start:18px;font-variant-numeric:tabular-nums;color:#d0d7df}
#openingWalk b{color:#fff}
#openingWalk li{margin-top:8px}
#startup{margin-top:16px;border-bottom:1px solid #ffffff30;font-variant-numeric:tabular-nums}
#startup p{font-size:13px;line-height:1.7}
#startup .start-run{margin:16px 0;color:#6fdbcf}
#startup .start-run:first-of-type{color:#ffa44b}
#startup .start-run svg{display:block;width:100%;height:24px;background:#050b13;margin-top:7px}
#startup .start-run span{font-size:12px;color:#bfcedc}
#startup .scale{display:flex;justify-content:space-between;margin-bottom:7px}
table{width:100%;border-collapse:collapse;text-align:right;font:600 14px/1.5 Arial,sans-serif;font-variant-numeric:tabular-nums}
th,td{padding:9px 2px;border-bottom:1px solid #ffffff1b}
th:first-child{text-align:left}
thead{font-size:12px;color:#b9c0cf}
tbody tr:nth-child(even) td:first-of-type{color:var(--gold)}
p{color:#c9ced8;margin:15px 0 0;font-size:13px;line-height:1.7}
#transport{grid-column:1/-1;width:min(100%,840px);justify-self:center}
.chapters,.playback{display:flex;align-items:center;gap:12px}
.chapters{justify-content:space-between;padding-bottom:3px}
#motionTitle{font-size:15px;margin:0;white-space:nowrap}
#motionTitle small{color:var(--gold);margin-right:9px;font-size:12px}
#jumps{display:flex;gap:4px}
#jumps button{min-height:36px;color:#ccd2dc;padding:0 14px;font-size:13px}
#jumps [aria-current=true]{color:var(--gold);background:#ffcf4720}
#play{background:var(--gold);color:var(--ink);width:42px;height:42px;flex:none;padding:0}
#play[data-playing=true] svg:first-child,#play[data-playing=false] svg:last-child{display:none}
#seek{width:0;flex:1;margin:0;height:40px;accent-color:var(--gold);cursor:pointer;touch-action:none}
#stamp{font:700 14px/1 Arial,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
#notice{position:absolute;inset:0;margin:0;display:grid;place-items:center;text-align:center;background:#141821;color:white;padding:15px}
.moving footer{row-gap:9px}
/* Reserve space for the timeline so it never covers a face or the player's feet. */
@media(min-aspect-ratio:6/5) and (min-width:791px),(min-aspect-ratio:6/5) and (max-height:529px){
  main.moving{height:100svh;grid-template-rows:auto minmax(0,1fr) auto;gap:10px;padding:12px 0}
  .moving header,.moving footer{position:static;width:100%;padding:0 var(--edge);background:none}
  .moving #viewer{display:grid;place-items:center;width:100%;height:100%;container-type:size}
  .moving #stage{width:min(100vw,calc((100svh - 245px)*16/9));width:min(100cqw,177.77778cqh)}
}
@media(max-aspect-ratio:6/5),(max-width:790px) and (min-height:530px){
  main{height:auto;min-height:100svh;align-content:center;gap:22px;padding:20px 0}
  #stage{width:100%}
  header,footer{position:static;width:100%;padding:0 var(--edge);background:none;grid-template-columns:1fr 1fr;row-gap:22px}
  .choices{grid-area:2/1/3/3;justify-self:center}
  #mode{grid-column:1/-1;justify-self:center;order:1}
  #info{grid-area:1/2}
  .stat{padding:10px 12px;gap:4px}
  .stat strong{font-size:20px}
  button{padding:0 14px;font-size:14px}
  .knob{width:36px;height:36px}
}
@media(max-height:529px) and (min-aspect-ratio:6/5){
  header,footer{padding:10px 14px}
  h1{font-size:16px}h1 small{display:none}
  button,#info{min-height:31px;padding:0 11px;font-size:12px}
  .stat{gap:3px;padding:7px 10px}.stat strong{font-size:17px}
  .pill{padding:3px}
}
@media(max-width:540px) and (max-height:529px) and (min-aspect-ratio:6/5){
  header,footer{padding:7px}
  h1{font-size:10px}
  button,#info{padding:0 7px;font-size:11px}
  button svg,.stat small{display:none}
  .stat{padding:5px;gap:0}.stat strong,.stat span{font-size:11px}
}
@media(max-width:1480px){
  #scenes button{padding:0 11px;font-size:14px}
}
@media(max-width:1310px){
  #scenes button{padding:0 9px;font-size:13px}
  #scenes svg{display:none}
  #scenes{gap:0}
}
@media(max-width:960px){
  #scenes button{padding:0 6px;font-size:12px}
  .choices{gap:6px}
  #motion{padding:0 10px;font-size:13px}
  #info{padding:0 10px}
}
@media(max-width:790px) and (min-height:530px),(max-width:790px) and (max-aspect-ratio:6/5){
  header{grid-template-columns:1fr auto auto;column-gap:7px}
  .choices{display:contents}
  #scenes{grid-area:2/1/3/4;justify-self:center}
  #motion{grid-area:1/2}
  #info{grid-area:1/3}
  main.moving{gap:14px;padding:12px 0}
}
@media(max-width:600px){
  .chapters{flex-direction:column;gap:6px}
  #jumps{justify-content:space-between;gap:0;width:100%}
  #jumps button{padding:0 11px;min-height:40px}
  #stamp{font-size:12px}
  .playback{gap:8px}
}
@media(max-width:480px){
  #scenes{display:grid;grid-template-columns:repeat(4,1fr);width:100%;border-radius:22px}
  #scenes button{padding:0 2px}
  #info span{display:none}
  #info svg{display:block}
}
@media(max-height:529px) and (min-aspect-ratio:6/5){
  main.moving{padding:5px 0;gap:4px}
  .moving header,.moving footer{padding:0 7px}
  .moving footer{row-gap:3px}
  #motion,#info{min-height:35px}
  #transport{display:flex;align-items:center;gap:9px}
  #motionTitle{display:none}
  .chapters{padding:0}
  #jumps button{min-height:34px;font-size:12px;padding:0 8px}
  #play{width:34px;height:34px}
  .playback{flex:1;gap:8px}
  #stamp{font-size:11px}
  #seek{height:34px}
}
@media(max-width:790px) and (max-height:529px) and (min-aspect-ratio:6/5){
  h1{display:none}
  header{grid-template-columns:auto auto;gap:4px;justify-content:center}
  #scenes button{padding:0 4px;font-size:11px}
  #info span,#motion svg{display:none}
  #info svg,#play svg{display:block}
  #motion{padding:0 8px;font-size:12px}
}
@media(max-width:540px) and (max-height:529px) and (min-aspect-ratio:6/5){
  #jumps button{font-size:11px;padding:0 4px}
  #info{padding:0 7px}
  #play{width:30px;height:30px}
}
#exitTime{height:36px;background:#223046;border:1px solid #627285;border-radius:18px;color:#fff;font:700 14px system-ui;padding:0 10px;margin:0 3px;cursor:pointer}
#exitTime:focus-visible{outline:2px solid var(--gold)}
@media(max-width:650px){#exitTime{height:32px;padding:0 5px;font-size:12px}}
@media(max-width:380px){#mode button{padding:0 10px}}
</style>
</head>
<body>
<main>
  <header>
    <h1>GANGNAM <b>CITY</b><small>그래픽 비교</small></h1>
    <div class="choices">
      <div class="pill" id="scenes" role="group" aria-label="장면">${tabs}</div>
      <button class="pill" id="motion" aria-pressed="false" aria-controls="transport" title="인물 움직임 비교 켜기 또는 끄기">${icon('motion')}움직임</button>
    </div>
    <button class="pill" id="info" aria-label="측정 정보" aria-haspopup="dialog">${icon('info')}<span>측정 정보</span></button>
  </header>
  <div id="viewer">
    <div id="stage" role="slider" tabindex="0" aria-label="이전 화면 비율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" title="좌우로 드래그하거나 방향키로 조절하세요">
      ${panels}
      <canvas id="film" width="1280" height="720" hidden></canvas>
      <div class="rail"></div><div class="knob">${icon('drag')}</div>
      <p id="notice" hidden></p>
    </div>
  </div>
  <footer>
    <section id="transport" aria-labelledby="motionTitle" hidden>
      <div class="chapters">
        <h2 id="motionTitle"><small>변경점</small><span>인물의 걸음과 표정</span></h2>
        <div id="jumps" role="group" aria-label="영상 구간 선택">${jumps}</div>
      </div>
      <div class="playback">
        <button id="play" aria-label="재생" data-playing="false">${icon('play')}${icon('pause')}</button>
        <input id="seek" type="range" min="0" max="203" step="1" value="0" aria-label="영상 시간 탐색" title="시간 막대를 움직이거나 방향키로 한 프레임씩 확인하세요">
        <span id="stamp">0.00 / 8.50초</span>
      </div>
    </section>
    <div class="stat"><span>이전</span><strong></strong><small>FPS</small></div>
    <div class="pill" id="mode" role="group" aria-label="보기 방식">
      <button data-at="100">이전만</button><button data-at="50">${icon('half')}비교</button><button data-at="0">개선만</button>
      <select hidden id="exitTime" aria-label="11번 출구 시간대"><option value="night">밤</option><option value="day">낮</option></select>
    </div>
    <div class="stat"><span>개선</span><strong></strong><small>FPS</small></div>
  </footer>
</main>
<dialog aria-labelledby="reportTitle">
  <h2 id="reportTitle">성능 측정 정보<button id="close" aria-label="닫기">${icon('close')}</button></h2>
  <table>
    <thead><tr><th>장면</th><th>평균 FPS</th><th>p95 (ms)</th><th>프레임 수</th></tr></thead>
    <tbody>${rows}<tr><th scope="row">거리 산책 · 개선</th><td>${walk.fps.toFixed(2)}</td><td>${walk.p95Ms.toFixed(2)}</td><td>${walk.frames}</td></tr></tbody>
  </table>
  <p>Chrome 헤드리스 · 1920 × 1080 · 높음<br>예열 후 낮과 밤을 각각 약 6초씩 측정했습니다. 거리 산책은 시작 후 같은 시간이 지난 장면입니다. 이번에는 출발점을 광장 쪽으로 3.65m 옮기고 카메라 각도를 조정해 유리 난간 너머의 차도가 먼저 보입니다. 산책 화면은 1440 × 810 해상도입니다.</p>
  <p>달리기와 시야는 1280 × 800에서 같은 이동 키를 입력한 게임 화면입니다. 달리기는 방향을 틀 때 몸의 회전을, 시야는 카메라와 주인공 사이를 행인이 지나는 순간을 비교합니다.</p>
  <p>상가는 거리 개선 전후의 유리창과 천장 조명을 보여 줍니다. 11번 출구에서는 아래 메뉴에서 낮과 밤을 고를 수 있습니다. 오전 7시 17분에 보관한 버전과 현재 실행판을 각각 산책 4초 지점에서 촬영했습니다. 난간 너머를 지나는 버스와 택시, 만복과 여울의 시선, 마이크를 든 손과 소매, 보도 위 반사를 비교해 보세요. 두 장면 모두 1440 × 810입니다.</p>
  ${openingResults()}
  ${walkingResults()}
  <p>두 버전에서 같은 키를 눌러 촬영했습니다. 처음 6초 동안 세 사람을 따라가며 만복과 여울의 화면에서 Q를 눌렀습니다. 오른쪽에서는 카메라를 보고 손을 흔듭니다. 마지막 2.5초는 여울과의 대화입니다. 왼쪽은 행인이 다가오면 대화 화면이 풀리고 오른쪽은 여울이 말을 마칠 때까지 얼굴을 볼 수 있습니다. 각 화면은 1280 × 720이며 무음 영상의 초당 24프레임은 녹화 기준입니다.</p>
  <p>화면의 경계선을 손가락으로 밀거나 방향키로 움직이세요. 영상 위에서 스페이스 키로 재생을 멈추고, 시간 막대에서 방향키로 한 프레임씩 살필 수 있습니다. 움직임을 다시 누르거나 Esc 키를 누르면 사진으로 돌아갑니다.</p>
  <p>브라우저의 requestAnimationFrame 호출 간격 기준입니다. p95는 측정한 간격의 95%가 이 값 이하라는 뜻입니다. GPU 단독 렌더링 시간과 최대 FPS는 측정하지 않았습니다.</p>
</dialog>
<video id="source" hidden muted playsinline loop preload="none" src="data:video/mp4;base64,${film.toString('base64')}"></video>
<script>
const stats=${JSON.stringify(metrics)}
const all=selector=>Array.from(document.querySelectorAll(selector))
const stage=document.querySelector('#stage'),report=document.querySelector('dialog')
const tabs=all('#scenes button'),modes=all('#mode button')
const motion=document.querySelector('#motion'),controls=document.querySelector('#transport')
const media=document.querySelector('#source'),film=document.querySelector('#film')
const seek=document.querySelector('#seek'),play=document.querySelector('#play')
const stamp=document.querySelector('#stamp'),notice=document.querySelector('#notice'),jumps=all('#jumps button')
const motionDetail=document.querySelector('#motionTitle span')
const details=['보폭과 낙엽의 움직임','인사하는 손과 패딩 소매','손을 내리는 동작과 어깨','눈웃음과 손목의 움직임','대화 중 시점 유지와 입 모양']
const frameRate=24,lastFrame=Number(seek.max),w=film.width,h=film.height
const surface=film.getContext('2d',{alpha:false}),buffer=document.createElement('canvas')
buffer.width=w;buffer.height=2*h
const cache=buffer.getContext('2d',{alpha:false})
let cut=50,photo=3,moving=false,decoded=-1,scheduled=null,pending=null

// Snapshot the stacked source once. A pointer move only changes the crop,
// so both versions always use one decoded frame, even during a seek.
function crop(){
  if(!moving||decoded<0)return
  const x=Math.round(cut*w/100)
  if(x>0)surface.drawImage(buffer,0,0,x,h,0,0,x,h)
  if(x<w)surface.drawImage(buffer,x,h,w-x,h,x,0,w-x,h)
}
function clock(frame){
  const part=jumps.findLast(b=>Number(b.dataset.frame)<=frame)
  const detail=details[jumps.indexOf(part)]
  if(motionDetail.textContent!==detail)motionDetail.textContent=detail
  for(const b of jumps)b.setAttribute('aria-current',b===part)
  const seconds=(frame/frameRate).toFixed(2)
  seek.value=String(frame)
  seek.setAttribute('aria-valuetext',part.textContent+' '+seconds+'초, 총 8.50초')
  stamp.textContent=seconds+' / 8.50초'
}
function draw(time){
  if(!moving||media.seeking||media.readyState<2)return
  const frame=Math.min(lastFrame,Math.max(0,Math.floor(time*frameRate+.0001)))
  cache.drawImage(media,0,0,w,2*h)
  decoded=frame
  film.dataset.frame=String(frame)
  crop()
  clock(frame)
  notice.hidden=true
}
function queue(){
  if(scheduled!==null||!moving||media.paused)return
  if(media.requestVideoFrameCallback){
    scheduled=media.requestVideoFrameCallback((_,info)=>{
      scheduled=null
      draw(info.mediaTime)
      queue()
    })
  }else{
    scheduled=requestAnimationFrame(()=>{
      scheduled=null
      if(Math.floor(media.currentTime*frameRate)!==decoded)draw(media.currentTime)
      queue()
    })
  }
}
function stopDrawing(){
  if(scheduled===null)return
  if(media.cancelVideoFrameCallback)media.cancelVideoFrameCallback(scheduled)
  else cancelAnimationFrame(scheduled)
  scheduled=null
}
function playerState(){
  play.dataset.playing=String(!media.paused)
  play.setAttribute('aria-label',media.paused?'재생':'일시 정지')
  if(media.paused)stopDrawing()
  else queue()
}
function message(text){
  notice.textContent=text
  notice.hidden=!moving
}
function start(){
  media.play().catch(error=>{
    if(!moving||error.name==='AbortError')return
    message(error.name==='NotAllowedError'?'재생 버튼을 눌러 주세요.':'이 브라우저에서 H.264 영상을 재생할 수 없습니다.')
  })
}
function togglePlayback(){
  if(media.paused)start()
  else media.pause()
}
function locate(frame){
  clock(frame)
  if(!media.readyState){pending=frame;return}
  pending=null
  // Aim inside the interval to avoid seeking one frame early on a timebase boundary.
  media.currentTime=(frame+.25)/frameRate
}
media.onloadedmetadata=()=>{if(pending!==null)locate(pending)}
media.onloadeddata=media.onseeked=()=>draw(media.currentTime)
// Some browsers throttle presentation callbacks for a hidden video.
media.ontimeupdate=()=>{
  if(!media.paused&&Math.abs(media.currentTime*frameRate-decoded)>3)draw(media.currentTime)
}
media.onplay=media.onpause=playerState
media.onerror=()=>message('영상을 불러올 수 없습니다. H.264를 지원하는 브라우저에서 열어 주세요.')
play.onclick=togglePlayback
seek.onpointerdown=()=>media.pause()
seek.oninput=()=>{media.pause();locate(Number(seek.value))}
jumps.forEach(b=>b.onclick=()=>locate(Number(b.dataset.frame)))
motion.onclick=e=>{
  select(moving?photo:-1)
  if(moving&&!e.detail)stage.focus({preventScroll:true})
}
function split(n){
  cut=Math.max(0,Math.min(100,n))
  stage.style.setProperty('--cut',cut+'%')
  stage.setAttribute('aria-valuenow',Math.round(cut))
  stage.setAttribute('aria-valuetext','이전 '+Math.round(cut)+'%, 개선 '+(100-Math.round(cut))+'%')
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',i===1?cut>0&&cut<100:cut===Number(b.dataset.at)))
  crop()
}
const exitTime=document.querySelector('#exitTime')
const exits=all('.pair img[data-day]').map(img=>({img,night:img.src,day:img.dataset.day}))
exitTime.onchange=()=>exits.forEach(entry=>{entry.img.src=entry[exitTime.value]})
function select(i){
  moving=i===-1
  exitTime.hidden=i!==tabs.length-1
  document.querySelector('main').classList.toggle('moving',moving)
  motion.setAttribute('aria-pressed',moving)
  controls.hidden=film.hidden=!moving
  notice.hidden=true
  if(moving){
    if(decoded<0)message('인물 움직임을 불러오는 중입니다.')
    else crop()
    start()
  }else{
    photo=i
    media.pause()
    stopDrawing()
  }
  tabs.forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
  all('.pair').forEach((el,k)=>el.hidden=k!==i)
  all('.stat').forEach((el,k)=>{
    el.classList.toggle('plain',moving||i>=2)
    el.querySelector('strong').textContent=stats[k][i]?.fps||''
  })
}
tabs.forEach((b,i)=>b.onclick=()=>select(i))
modes.forEach(b=>b.onclick=()=>split(Number(b.dataset.at)))
function move(event){
  const box=stage.getBoundingClientRect()
  split(100*(event.clientX-box.left)/box.width)
}
stage.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  stage.setPointerCapture(e.pointerId)
  stage.focus({preventScroll:true})
  move(e)
}
stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId))move(e)}
stage.ondblclick=()=>split(50)
stage.onkeydown=e=>{
  const step=e.shiftKey?10:1
  const pos={ArrowLeft:cut-step,ArrowRight:cut+step,ArrowUp:cut+step,ArrowDown:cut-step,Home:0,End:100,Enter:50}
  if(Object.hasOwn(pos,e.key)){e.preventDefault();split(pos[e.key])}
}
document.addEventListener('keydown',e=>{
  if(!moving||report.open||e.defaultPrevented)return
  if(e.key==='Escape'){select(photo);motion.focus({preventScroll:true})}
  if(e.code==='Space'&&(e.target===stage||e.target===seek)){
    e.preventDefault()
    if(!e.repeat)togglePlayback()
  }
})
document.querySelector('#info').onclick=()=>report.showModal()
document.querySelector('#close').onclick=()=>report.close()
report.onclick=e=>{if(e.target===report){
  const b=report.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)report.close()
}}
select(photo);split(50);clock(0)
</script>
</body>
</html>`

writeFileSync(output,html,'utf8')
console.log(fileURLToPath(output))
