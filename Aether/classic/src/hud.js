import { ERAS, POWERS, powerCost, getStats, pendingPrayer } from './sim.js'

export const $=s=>document.querySelector(s)
export const icon=i=>'<i aria-hidden="true" class="icon" style="--x:'+i%4*100/3+'%;--y:'+Math.floor(i/4)*100/3+'%"></i>'
export const art=i=>'<i aria-hidden="true" class="building" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></i>'
export const esc=text=>String(text??'').replace(/[&"'<>]/g,v=>({'&':'&amp;',"'":'&#39;','"':'&quot;','<':'&lt;','>':'&gt;'})[v])
export const digits=n=>Math.floor(n).toLocaleString('en-US')
export const compact=n=>n>=100000000?(n/100000000).toFixed(1)+'억':n>=10000?(n/10000).toFixed(1)+'만':digits(n)
export const gain=n=>(n<0?'−':'+')+Math.abs(n).toFixed(1)
export const resources=[['people',8,'인구'],['food',12,'식량'],['wood',13,'목재'],['knowledge',10,'지식'],['faith',11,'신앙']]
const menu=[['civ',7,'문명'],['people',8,'주민'],['laws',9,'법칙'],['logs',10,'연대기']]
export const tools=[{id:'observe',name:'관찰',desc:'주민을 누르면 삶을 살펴볼 수 있어요. 길게 눌러 다른 곳으로 옮겨 보세요.'},...POWERS]
export const logIcon={life:1,death:9,bless:2,rain:3,bolt:4,fire:5,meteor:6,law:9,upgrade:7,era:10,event:8,prayer:14}
export const signs={
  'plus':'M5 12h14M12 5v14','minus':'M5 12h14',
  'center':'M9 3H4v5m11-5h5v5M4 16v5h5m6 0h5v-5 M10 12h4M12 10v4',
  'close':'M5 5l14 14M19 5L5 19',
  'chev':'M9 5l7 7-7 7','back':'M15 5l-7 7 7 7',
  'help':'M8 8a4 4 0 1 1 6 3.5L12 13v2M12 19v.25',
  'pencil':'M5 15l11-11 4 4L9 19l-5 1z M13 7l4 4',
  'check':'M4 12l5 5 11-11',
  'expand':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
}
export const svg=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+signs[id]+'"/></svg>'
let timer
export function toast(text,warn=false){
  const t=$('#toast');t.textContent=text;t.hidden=false;t.classList.toggle('warn',warn)
  clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,2500)
}
const btn=(id,label,inner,klass='')=>'<button class="'+klass+'" aria-label="'+label+'" title="'+label+'" data-act="'+id+'">'+inner+'</button>'
const frame=body=>'<div class="frame">'+body+'</div>'
export function setupHud(){
  document.documentElement.style.setProperty('--icons',"url('"+'./icons.png'+"')")
  document.documentElement.style.setProperty('--buildings',"url('"+'./buildings.png'+"')")
  $('#hud').innerHTML=`
    <button class="realm frame" data-act="civ" title="문명 현황">
      <span class="badge">${icon(14)}</span>
      <span class="realmText"><b id="islandName"></b><small><em id="era"></em><i></i><span id="year"></span></small></span>
      <span class="tick">${svg('chev')}</span>
    </button>
    <div class="stocks frame">${resources.map(([key,i,name])=>`
      <button data-act="${key==='people'?'people':'resources'}" title="${name}" aria-label="${name}" class="stock ${key}">
      ${icon(i)}<span><strong id="n-${key}"></strong><small id="r-${key}"></small></span></button>`).join('')}</div>
    <div class="clock">
      ${frame(btn('pause','일시 정지','<span id="pause"></span>')+[1,2,5].map(n=>btn('speed:'+n,n+'배속',n+'<small>×</small>','speed')).join(''))}
      ${btn('settings','설정',icon(15),'frame gear')}
    </div>
    <div class="rail">${menu.map(([action,i,name])=>btn(action,name,icon(i)+'<span>'+name+'</span>','frame')).join('')}</div>
    <button class="feed" data-act="logs" aria-label="최근 소식"></button>
    <div class="view">
      ${btn('help','게임 방법',svg('help'),'frame help')}
      ${frame(btn('zoomIn','확대',svg('plus'))+btn('zoomOut','축소',svg('minus'))+btn('center','지도 원위치',svg('center')))}
    </div>
    <div id="status" hidden></div>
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
  $('.rail [data-act="people"]').classList.toggle('hasPrayer',!!pendingPrayer(w))
  set('#islandName',prefs.name);set('#era',ERAS[w.era].name);set('#year',stats.year+'년 '+stats.season)
  for(const [key] of resources){
    const pop=key==='people'
    set('#n-'+key,pop?stats.population:compact(w[key]))
    set('#r-'+key,pop?'정원 '+stats.capacity:gain(stats[key+'Rate'])+'/s')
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
