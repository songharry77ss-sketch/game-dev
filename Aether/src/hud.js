import { ERAS, POWERS, powerCost, getStats, pendingPrayer, researchInfo } from './sim.js'

export const $=s=>document.querySelector(s)
export const icon=i=>'<i aria-hidden="true" class="icon" style="--x:'+i%4*100/3+'%;--y:'+Math.floor(i/4)*100/3+'%"></i>'
export function art(i){
  const vars=document.documentElement.style
  if(!vars.getPropertyValue('--buildings'))vars.setProperty('--buildings',"url('"+new URL('./cottages.webp',document.baseURI).href+"')")
  return '<i aria-hidden="true" class="building" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></i>'
}
export const esc=text=>String(text??'').replace(/[&"'<>]/g,v=>({'&':'&amp;',"'":'&#39;','"':'&quot;','<':'&lt;','>':'&gt;'})[v])
export const digits=n=>Math.floor(n).toLocaleString('en-US')
export const compact=n=>n>=100000000?(n/100000000).toFixed(1)+'억':n>=10000?(n/10000).toFixed(1)+'만':digits(n)
export const gain=n=>(n<0?'−':'+')+Math.abs(n).toFixed(1)
export const resources=[['people',8,'인구'],['food',12,'식량'],['wood',13,'목재'],['knowledge',10,'지식'],['faith',11,'신앙']]
const menu=[['civ',7,'문명'],['people',8,'주민'],['laws',9,'법칙'],['logs',10,'연대기']]
export const tools=[{id:'observe',name:'관찰',desc:'주민을 누르면 삶을 살펴볼 수 있어요. 길게 눌러 다른 곳으로 옮겨 보세요.'},...POWERS]
export const logIcon={life:1,death:9,bless:2,rain:3,bolt:4,fire:5,meteor:6,law:9,upgrade:7,era:10,event:8,prayer:14,research:10}
Object.assign(logIcon,{love:8,court:8,care:2,mood:3,song:10,sing:10,ritual:14,harvest:12,home:7,hospital:2})
export const signs={
  rest:'M19 14A8 8 0 0 1 10 4a8.6 8.6 0 1 0 9 10ZM17 3v6m-3-3h6',
  care:'M9 10V4h6v6M6 7h12M2 13h4l3 2h6q2 0 1 2H9M16 17l4-4q2-2 2 1l-6 6H8l-6-3',
  court:'M12 21l-8-8Q-1 7 5 4q4-2 7 3 3-5 7-3 6 3 1 9Z',
  build:'M2 12l10-9 10 9M5 11v10h5v-6h4v6h5V11M17 7V4h2v5',
  farm:'M12 22V8M12 13Q4 13 4 6q8 0 8 7ZM12 18q8 0 8-7-8 0-8 7ZM12 8q-5-3 0-7 5 4 0 7Z',
  forage:'M5 5q7-1 7 6Q6 12 5 5ZM12 10q0-8 9-8-1 8-9 8ZM11 14a3 3 0 1 0 0 .1M19 14a3 3 0 1 0 0 .1M15 19a3 3 0 1 0 0 .1',
  sing:'M9 17V6l11-3v12M9 10l11-3M9 17a3.5 2.8 0 1 1-7 .8 3.5 2.8 0 0 1 7-.8ZM20 15a3.5 2.8 0 1 1-7 .6 3.5 2.8 0 0 1 7-.6Z',
  ritual:'M2 12h20q-2 6-10 6T2 12M12 18v3m-5 0h10M8 9q-2-2 0-5M13 9q2-2 0-4t0-4M17 9q-1-1 0-3',
  work:'M3 21 17 5l2 2L6 22ZM6 4q10-4 16 9l-5-4-5-4Z',
  // Engraved silhouettes for the permanent tools. Keep the painted art
  // for the seven powers the player casts into the world.
  'civ':'M2 20h20M4 20V9l5 2V8l3-5 3 5v3l5-2v11M10 20v-5a2 2 0 0 1 4 0v5M6.5 14v1M17.5 14v1',
  'people':'M15 7a3.5 3.5 0 1 0-7 0 3.5 3.5 0 0 0 7 0ZM4 21v-2a7.5 6 0 0 1 15 0v2M17.5 4Q22 9 17 11M20 13q3 2 2 6',
  'laws':'M5 21h14M12 21V3M3 7l18-2M5.5 7 2 15h7L5.5 7M18.5 6 15 14h7l-3.5-8M2 15q3.5 5 7 0M15 14q3.5 5 7 0',
  'logs':'M12 6Q8 3 2 4v15q5-1 10 2 5-3 10-2V4q-6-1-10 2V21M5 8l4 1M5 12l4 1M15 9l4-1',
  'settings':'M3 7h11m5 0h2M3 17h3m5 0h10M19 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0M11 17a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0',
  'island':'M2 18l6-10 3 5 4-7 7 12-6-2-4 2-5-2-5 2ZM7 21h10M4 5h3m-1.5-1.5v3M14 4a3 3 0 0 0-6 0',
  'plus':'M5 12h14M12 5v14','minus':'M5 12h14',
  'center':'M9 3H4v5m11-5h5v5M4 16v5h5m6 0h5v-5 M10 12h4M12 10v4',
  'close':'M5 5l14 14M19 5L5 19',
  'chev':'M9 5l7 7-7 7','back':'M15 5l-7 7 7 7',
  'help':'M8 8a4 4 0 1 1 6 3.5L12 13v2M12 19v.25',
  'pencil':'M5 15l11-11 4 4L9 19l-5 1z M13 7l4 4',
  'check':'M4 12l5 5 11-11',
  'expand':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
  'eye':'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
}
export const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+signs[id]+'"/></svg>'
let timer
export function toast(text,warn=false,untilPlay=false){
  const t=$('#toast');t.textContent=text;t.hidden=false;t.classList.toggle('warn',warn)
  t.toggleAttribute('data-until-play',untilPlay)
  clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,2500)
}
const btn=(id,label,inner,klass='')=>'<button class="'+klass+'" aria-label="'+label+'" title="'+label+'" data-act="'+id+'">'+inner+'</button>'
const frame=body=>'<div class="frame">'+body+'</div>'
export function setupHud(){
  document.documentElement.style.setProperty('--icons',"url('"+new URL('./relics.webp',document.baseURI).href+"')")
  $('#hud').innerHTML=`
    <button class="realm frame" data-act="civ" title="문명 현황">
      <span class="badge">${svg('island')}</span>
      <span class="realmText"><b id="era"></b><small><em id="islandName"></em><i></i><span id="year"></span></small></span>
      <span class="tick">${svg('chev')}</span>
    </button>
    <div class="stocks frame">${resources.map(([key,i,name])=>`
      <button data-act="${key==='people'?'people':'resources'}" title="${name}" aria-label="${name}" class="stock ${key}">
      ${icon(i)}<span><label>${name}</label><strong id="n-${key}"></strong><small id="r-${key}"></small></span></button>`).join('')}</div>
    <button id="evolution" class="frame" data-act="eras" title="시대와 연구">
      <span class="milestone"><b id="goal"></b><strong id="percent"></strong></span>
      <span class="advance"><i></i></span>
      <span class="studyHint">${icon(10)}<span id="project"></span>${svg('chev')}</span>
      <span id="eraArrival" hidden role="status"><b></b><small></small></span>
    </button>
    <div class="century" hidden role="status"><small></small><b></b><span></span></div>
    <div class="eraPreview">
      <span class="demoTag">시대 미리보기</span>
      <button class="riverLook" data-act="riverLook">${svg('eye')}<span>강가 보기</span></button>
      <button class="frame leavePreview" data-act="leavePreview">${svg('close')} 내 세계로</button>
      <div class="previewBar frame">
        ${btn('previousAge','이전 시대',svg('back'))}
        <div role="status" aria-atomic="true"><small id="period"></small><strong id="demoName"></strong><span id="demoTech"></span></div>
        ${btn('nextAge','다음 시대',svg('chev'))}
      </div>
    </div>
    <div class="clock">
      ${frame(btn('pause','일시 정지','<span id="pause"></span>')+[1,2,5].map(n=>btn('speed:'+n,n+'배속',n+'<small>×</small>','speed')).join(''))}
      ${btn('settings','설정',svg('settings'),'frame gear')}
    </div>
    <div class="rail">${menu.map(([action,i,name])=>btn(action,name,svg(action)+'<span>'+name+'</span>','frame')).join('')}</div>
    <button class="feed" data-act="logs" aria-label="최근 소식"></button>
    <button class="feed prayerCall" hidden aria-haspopup="dialog" aria-keyshortcuts="P"><b></b><em></em>${svg('chev')}</button>
    <div class="view">
      ${btn('cinema','감상 모드 (H)',svg('eye'),'frame cinemaBtn')}
      ${btn('help','게임 방법',svg('help'),'frame help')}
      ${frame(btn('zoomIn','확대',svg('plus'))+btn('zoomOut','축소',svg('minus'))+btn('center','지도 원위치',svg('center')))}
    </div>
    ${btn('cinema','감상 종료',svg('close')+'감상 종료','exitTour')}
    <div id="status" hidden></div>
    <div id="tracker" class="frame" hidden></div>
    <div class="dock frame">${tools.map(({id,name},i)=>`
      <button data-act="tool:${id}" class="power" aria-label="${name}" aria-pressed="${!i}">
        <kbd>${i+1}</kbd>${icon(i)}<span>${i===1?'창조':name}</span>
      </button>`).join('')}
    </div>
    <div id="tip" class="frame" hidden></div>`
}
export function showTip(w,id,hover){
  const el=$('#tip')
  if(!id||!hover&&id==='observe'){el.hidden=true;return}
  const p=tools.find(p=>p.id===id)
  const cost=powerCost(w,id)
  const targeting=id==='life'?'위치 선택':p.radius?'지도에서 위치를 선택하세요':'주민 한 명을 선택하세요'
  el.classList.toggle('placing',!hover)
  el.innerHTML=`<div><b>${p.name}</b>${id==='observe'?'':'<span class="cost">'+icon(11)+cost+'</span>'}
    ${hover?'':'<span>'+targeting+'</span>'+(id==='life'?btn('design','탄생 설정','탄생 설정','designBtn'):'')+btn('tool:observe','취소',svg('close'))}</div>
    ${hover?'<p>'+p.desc+'</p>':''}`
  el.hidden=false
}
const set=(selector,txt)=>{
  const el=$(selector)
  if(el&&el.textContent!==String(txt))el.textContent=txt
}
let lastLog=null
export function renderHud(w,prefs){
  const stats=getStats(w)
  const next=ERAS[w.era+1],project=researchInfo(w)
  const progress=next?stats.progress:project.level/project.max
  set('#goal',next?'다음 · '+next.name:'우주 탐사')
  set('#percent',next?Math.floor(progress*100)+'%':project.level+' / '+project.max)
  $('#evolution .advance i').style.width=(progress*100)+'%'
  set('#project',project.complete?'시대와 연구':project.name+(project.available&&project.name.length<6?' 연구하기':' 연구'))
  $('#evolution').classList.toggle('ready',project.available)
  $('#evolution').title=next?'누적 지식 '+digits(w.totalKnowledge)+' / '+digits(next.threshold)+' · 시대와 연구':'시대와 연구'
  const prayer=pendingPrayer(w)
  const residents=$('.rail [data-act="people"]')
  residents.classList.toggle('hasPrayer',!!prayer)
  residents.setAttribute('aria-label',prayer?'주민 · '+prayer.person.name+'의 기도 있음':'주민')
  const invite=$('.prayerCall')
  // Borrow the news slot for the opening of a prayer. Keep the full
  // chronicle and roster available. Never time out a focused control.
  const offer=prayer&&(w.prayer.due-w.time>80||document.activeElement===invite)
  invite.hidden=!offer
  $('.feed[data-act="logs"]').hidden=!!offer
  if(offer){
    invite.dataset.act='hear:'+prayer.person.id
    set('.prayerCall b',prayer.person.name+'의 기도')
    set('.prayerCall em',prayer.request.name)
    invite.title=prayer.request.question+' (P)'
  }
  set('#islandName',prefs.name);set('#era',ERAS[w.era].name);set('#year',stats.year+'년 '+stats.season)
  for(const [key,,label] of resources){
    const pop=key==='people'
    set('#n-'+key,pop?stats.population:compact(w[key]))
    set('#r-'+key,pop?'정원 '+stats.capacity:gain(stats[key+'Rate'])+'/s')
    $('.stock.'+key).setAttribute('aria-label',label+' '+(pop?stats.population+'명, 정원 '+stats.capacity+'명':digits(w[key])+', 초당 '+gain(stats[key+'Rate'])))
    $('#r-'+key).classList.toggle('minus',stats[key+'Rate']<0)
  }
  const pause=$('#pause')
  pause.classList.toggle('stop',prefs.paused)
  pause.parentNode.title=prefs.paused?'시간 재개':'일시 정지'
  pause.parentNode.setAttribute('aria-label',pause.parentNode.title)
  document.querySelectorAll('.speed').forEach(b=>b.setAttribute('aria-pressed',!prefs.paused&&b.dataset.act==='speed:'+prefs.speed))
  const st=$('#status')
  const notices=[prefs.paused?'시간 정지':null,w.rainUntil>w.time?'단비  '+Math.ceil(w.rainUntil-w.time)+'초':null,
    !w.people.length?'창조로 새 생명을 불러오세요':w.food<10&&stats.foodRate<0?'식량 부족':null].filter(Boolean)
  set('#status',notices.join('   ·   '));st.hidden=!notices.length
  if(w.logs[0]!==lastLog){
    lastLog=w.logs[0]
    $('.feed').innerHTML=w.logs.slice(0,3).reverse().map(l=>'<span>'+icon(logIcon[l.type]??10)+'<span>'+esc(l.text)+'</span></span>').join('')
  }
  return stats
}
