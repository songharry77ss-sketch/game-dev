import { getStats, getPerson, getCost, ruleActive, powerCost, LAWS, JOBS, TRAITS, UPGRADES, PRIORITIES, ERAS, CONDITIONS, POWERS } from './sim.js'
import { drawPortrait } from './villagers.js'
import { pendingPrayer } from './sim.js'
import { $,icon,art,svg,esc,digits,gain,logIcon,resources,tools } from './hud.js'

const titles={civ:[7,'문명'],resources:[12,'자원과 생산'],people:[8,'주민'],laws:[9,'세계의 법칙'],person:[8,'한 사람의 삶'],logs:[10,'섬의 연대기'],settings:[15,'설정'],help:[14,'신의 길잡이'],reset:[6,'새로운 세계'],offline:[14,'다시 만난 세계'],eras:[7,'시대의 흐름']}
const find=(list,id)=>list.find(a=>a.id===id)
const options=(list,value)=>list.map(a=>`<option value="${a.id}" ${a.id===value?'selected':''}>${esc(a.name)}</option>`).join('')
const bar=(n,color='gold')=>`<div class="track"><div style="width:${Math.max(0,Math.min(100,n))}%;background:var(--${color})"></div></div>`
const row=(label,value)=>`<div class="row"><span>${label}</span><b>${value}</b></div>`
const action=(a,t,style='')=>`<button class="action ${style}" data-act="${a}">${t}</button>`
const avatar=p=>`<canvas width="84" height="84" data-avatar="${p.id}"></canvas>`
const jobName=p=>p.age<16?'어린이':find(JOBS,p.job).name
const status=(w,p)=>p.diedAt!=null?p.cause:p.stunnedUntil>w.time?'회복 중':p.blessedUntil>w.time?'축복받음':ruleActive(w,p)?'규칙 적용 중':find(TRAITS,p.trait).name
const logEntry=(l,w)=>`<button class="entry" ${getPerson(w,l.personId)?'data-act="person:'+l.personId+'"':'disabled'}>${icon(logIcon[l.type]??9)}<div><small>${l.year}년 ${l.season}</small>${esc(l.text)}</div>${getPerson(w,l.personId)?svg('chev'):''}</button>`

titles.design=[1,'탄생 설정']
titles.overview=[14,'섬 전체 보기']
function design(optionsForBirth={}){
  const d=optionsForBirth
  const pick=(name,label,list,first)=>`<label class="row"><span>${label}</span><select name="${name}">${options(first?[{id:'',name:first},...list]:list,String(d[name]??''))}</select></label>`
  return `<p>다음에 창조할 한 사람의 운명을 정하세요. 비워 둔 항목은 섬의 법칙에 맡깁니다.</p>
    <form id="blueprint">
    <label class="row"><span>이름</span><input name="name" type="text" maxlength="12" placeholder="자동으로 짓기" value="${esc(d.name)}"></label>
    ${pick('age','탄생 나이',[{id:'18',name:'성인 · 18세'},{id:'0',name:'아이 · 0세'}])}
    ${pick('sex','성별',[{id:'여',name:'여'},{id:'남',name:'남'}],'자동 선택')}
    ${pick('trait','성격',TRAITS,'자동 선택')}
    ${pick('job','직업',JOBS,'스스로 선택')}
    <p>아이는 16세부터 일합니다. 행동 규칙과 자녀 갖기는 탄생 후에 바꿀 수 있습니다.</p>
    <button class="action primary wide" type="submit">설정하고 태어날 곳 고르기</button>
    </form>`
}
function prayerBox(w,p){
  const prayer=pendingPrayer(w)
  if(prayer?.person.id!==p.id)return ''
  const r=prayer.request
  return `<div class="request"><b>${icon(14)} ${r.name}</b><p>“${r.question}”</p>
    <small>${r.yes} 신앙 +10</small>
    <small>시련을 내리면 행복이 35 떨어지고 10초간 일을 쉽니다. 신앙 +35</small>
    <div class="actions">${action('answer:grant:'+p.id,'소원 성취','primary')}${action('answer:trial:'+p.id,'시련 내리기','danger')}</div></div>`
}
function buildRow(w,u,i) {
  const {wood,knowledge}=getCost(w,u.id)
  const done=w.upgrades[u.id]>=u.max
  return `<div class="upgrade" id="u-${u.id}">
    ${art(i)}
    <div><b>${u.name} <small>${w.upgrades[u.id]} / ${u.max}</small></b><p>${u.desc}</p>
    ${done?'':`<div class="price"><span data-needed="wood" data-cost="${wood}">${icon(13)} ${wood}</span><span data-needed="knowledge" data-cost="${knowledge}">${icon(10)} ${knowledge}</span></div>`}</div>
    ${done?'<em>완공</em>':action('build:'+u.id,w.upgrades[u.id]?'확장':'건설')}
    </div>`
}
function civ(w,s){
  const next=ERAS[w.era+1]
  return `<button class="eraBox" data-act="eras">
    <div>${icon(7)}<b>${ERAS[w.era].name}</b>${svg('chev')}<span>${s.nextEra||'최고 시대'}</span></div>
    ${bar(s.progress*100)}<small>누적 지식　<span id="exp">${digits(w.totalKnowledge)}</span>${next?' / '+digits(next.threshold):''}</small>
    </button>
    <div class="metrics">
    ${[['인구',s.population+' / '+s.capacity],['건강',s.health+'%'],['행복',s.happiness+'%']].map(([a,b],i)=>`<div>${a}<b id="m${i}">${b}</b></div>`).join('')}
    </div>
    <div class="actions">${action('resources','자원과 생산')}${action('laws','세계의 법칙')}</div>
    <h3>마을 시설</h3>
    <div class="upgrades">${UPGRADES.map((u,i)=>buildRow(w,u,i)).join('')}</div>`
}
function economy(w,s){
  const desc=['','주민들이 매일 먹는 양을 뺀 수치입니다. 농부가 수확하고 겨울에는 수확량이 줄어요.','나무꾼이 모읍니다. 지식과 함께 시설을 짓는 데 사용해요.','학자가 연구합니다. 이미 쓴 지식도 시대 발전에 반영됩니다.','주민들의 기도에서 태어납니다. 사제가 더 많이 모으며 권능을 쓸 때 소모해요.']
  return resources.slice(1).map(([key,i,name],j)=>`<div class="entry">${icon(i)}<div><b>${name}　<span id="economy${key}">${digits(w[key])} (${gain(s[key+'Rate'])}/초)</span></b><p>${desc[j+1]}</p></div></div>`).join('')+
    '<p>기본 속도에서 1초 동안 얻는 양입니다.</p><h3>직업 분포</h3>'+JOBS.map(j=>row(j.name,w.people.filter(p=>p.job===j.id&&p.age>=16).length+'명')).join('')+row('어린이',w.people.filter(p=>p.age<16).length+'명')+
    '<div class="actions">'+action('civ','시설 건설','primary')+action('people','주민 보기')+'</div>'
}
function laws(w){
  return LAWS.map(l=>`<section class="rule"><h3>${l.name}</h3><p>${l.desc}</p><div class="segments">${l.options.map(o=>`<button aria-pressed="${w.laws[l.id]===o.id}" data-act="law:${l.id}:${o.id}">${o.name}</button>`).join('')}</div>
    <div class="explain">${find(l.options,w.laws[l.id]).desc}</div></section>`).join('')+
    action('people','개인의 행동 규칙 바꾸기','wide')
}
function members(w,s,dead){
  const chosen=pendingPrayer(w)?.person
  const list=dead?w.dead:chosen?[chosen,...w.people.filter(p=>p!==chosen)]:w.people
  return `<div class="segments"><button aria-pressed="${!dead}" data-act="members:living">주민 ${w.people.length} / ${s.capacity}</button><button aria-pressed="${dead}" data-act="members:dead">떠난 이들 ${w.dead.length}</button></div>
  <input id="search" type="search" aria-label="주민 찾기" placeholder="이름이나 직업으로 찾기" maxlength="24" autocomplete="off">
  <div id="members">${list.map(p=>`<button class="member" data-act="person:${p.id}" data-search="${esc(p.name+jobName(p))}">
  ${avatar(p)}<span><b>${esc(p.name)}</b><small>${p.age}세 · ${jobName(p)}</small></span>
  <em>${p===chosen?'기도 중 !':status(w,p)}</em>${svg('chev')}</button>`).join('')}</div>
  <p id="empty" ${list.length?'hidden':''}>해당하는 주민이 없습니다.</p>`
}
function person(w,p){
  const dead=p.diedAt!=null
  const relative=id=>{
    const q=getPerson(w,id)
    return q?action('person:'+id,esc(q.name)+(q.diedAt!=null?' †':''),'tiny'):'기록 없음'
  }
  const condition=p.condition??'none'
  const field=(id,label,list,value)=>`<label class="row"><span>${label}</span><select data-edit="${id}">${options(list,value)}</select></label>`
  return `<div class="profile">
    ${avatar(p)}
    <div><b>${esc(p.name)}</b> <em id="pStatus">${status(w,p)}</em>
      <small id="basic">${p.age}세 · ${p.sex} · ${jobName(p)}</small></div>
    ${dead?'':action('follow:'+p.id,svg('center')+'추적','tiny')}</div>
    ${dead?'<p class="explain">'+esc(p.history[0].text)+'</p>':`
    ${prayerBox(w,p)}
    <div class="wellbeing">${[['건강',p.health,'mint'],['행복',p.happiness,'rose']].map(([label,n,c],i)=>`<div>${label}<b id="vital${i}">${Math.round(n)}</b>${bar(n,c)}</div>`).join('')}</div>
    <div class="actions">${['bless','bolt'].map((id,i)=>action('direct:'+id+':'+p.id,icon(i?4:2)+(i?'벼락':'축복')+'　'+icon(11)+powerCost(w,id))).join('')}</div>
    <h3>운명 바꾸기</h3>
    <label class="row"><span>이름</span><input type="text" data-edit="name" maxlength="12" value="${esc(p.name)}"></label>
    ${field('trait','성격',TRAITS,p.trait)}<p>${find(TRAITS,p.trait).desc}</p>
    ${field('priority','삶의 우선순위',PRIORITIES,p.priority)}<p>${find(PRIORITIES,p.priority).desc}</p>
    ${field('job',p.age<16?'미래 직업':'기본 직업',[{id:'auto',name:'스스로 선택'},...JOBS],p.auto?'auto':p.baseJob??p.job)}
    ${field('fertile','자녀 갖기',[{id:'yes',name:'허용'},{id:'no',name:'금지'}],p.fertile?'yes':'no')}
    <h3>행동 규칙</h3>
    ${field('condition','조건',CONDITIONS,condition)}
    ${condition==='none'?'<p>조건에 따라 일시적으로 직업을 바꿀 수 있습니다.</p>':`
      ${field('thenJob','바꿀 직업',JOBS,p.thenJob??'farmer')}
      <p>${find(CONDITIONS,condition).desc} 조건이 풀리면 기본 직업으로 돌아갑니다.</p>`}
    ${p.age<16?'<p>직업과 행동 규칙은 16세부터 적용됩니다.</p>':''}`}
    <h3>가족</h3>
    ${row('부모',p.parents.map(relative).join(' ')||'기록 없음')}
    ${row('배우자',p.partnerId?relative(p.partnerId):'없음')}
    ${row('자녀',p.children.map(relative).join(' ')||'없음')}
    <h3>삶의 기록</h3>
    ${p.history.map(l=>`<div class="note"><small>${l.year}년</small>${esc(l.text)}</div>`).join('')}`
}
function settings(prefs){
  return `<label class="row"><span>세계 이름</span><input type="text" id="worldName" maxlength="8" value="${esc(prefs.name)}"></label>
    ${[['music','배경음악'],['sfx','효과음'],['names','주민 이름 표시'],['reduce','화면 흔들림 줄이기'],['offline','방치 진행']].map(([key,name])=>row(name,`<button class="switch" role="switch" aria-label="${name}" aria-checked="${prefs[key]}" data-act="toggle:${key}"></button>`)).join('')}
    <p>떠난 동안 최대 8시간이 기본 속도로 흐릅니다. 일시 정지 상태에서는 시간이 흐르지 않습니다.</p>
    <div class="actions">${action('help','게임 방법')}${document.fullscreenEnabled?action('full','전체 화면'):''}</div>
    ${location.protocol.startsWith('http')&&+location.port>=5275&&+location.port<=5295?action('join','휴대폰으로 접속하기','wide'):''}
    <h3>이 세계의 기록</h3>
    <p>현재 브라우저에 자동으로 저장됩니다. 다른 기기에서 이어 하려면 저장 파일을 옮겨 불러오세요.</p>
    <div class="actions">${action('export','파일로 저장')}${action('import','불러오기')}</div>
    <input type="file" id="restore" accept=".json,application/json" hidden>
    ${action('reset','새 세계 만들기','danger wide')}`
}
function guide(){
  return `<div class="explain">섬의 신이 되어 주민을 돌보거나 시련을 내려 보세요. 주민은 스스로 일하고 가정을 꾸립니다. 학자들이 모은 지식으로 황금 시대에 도달해 보세요.</div>
    <h3>신의 손길</h3>
    <p>아래에서 권능을 고르고 주민이나 땅을 누르세요. 관찰로 돌아가려면 손 모양을 누르세요. 주민을 길게 누르면 집어 옮길 수 있습니다.</p>
    <p>금색 느낌표를 누르면 주민의 기도를 들을 수 있습니다. 소원을 이루어 주거나 시련을 내려 신앙을 얻으세요.</p>
    <p>지도를 끌어 이동하고 두 손가락이나 휠로 확대하세요. 숫자 1~7로 권능을 고르고 스페이스 바로 시간을 멈출 수 있습니다.</p>
    ${POWERS.map((p,i)=>`<div class="entry">${icon(i+1)}<div><b>${p.name}　${icon(11)} ${p.cost}</b><p>${p.desc}</p></div></div>`).join('')}
    <h3>시간과 문명</h3>
    <p>기본 속도에서 1분은 1년입니다. 계절마다 농사의 수확량과 주민의 직업이 달라집니다. 식량이 모자라면 주민의 건강과 행복이 떨어집니다.</p>
    <p>주민을 선택해 삶의 우선순위나 조건에 맞춰 일할 직업을 정하세요. 법칙 메뉴에서 마을의 출산과 노동을 조절할 수 있습니다.</p>
    <p>시설은 목재와 지식으로 지을 수 있어요. 쓴 지식도 시대 발전에 반영됩니다. 게임을 닫아도 최대 8시간 동안 문명이 자랍니다.</p>
    ${action('close','세계로 돌아가기','wide primary')}`
}
export class Panels {
  constructor(){
    this.el=$('.panel');this.layer=$('#layer');this.stack=[]
  }
  close(){
    this.layer.hidden=true;this.current=null;this.stack=[];this.el.innerHTML=''
    $('#hud').inert=false;this.opener?.focus?.({preventScroll:true});this.opener=null
  }
  show(w,prefs,key,id,keep=false){
    if(!this.current){this.opener=document.activeElement;$('#hud').inert=true}
    const scroll=this.el.querySelector('.content')?.scrollTop??0
    if(this.current&&!keep)this.stack.push({...this.current,scroll})
    if(this.stack.length>30)this.stack.shift()
    this.current={key,id}
    const s=getStats(w),p=getPerson(w,+id)
    const [i,title]=titles[key]
    let html=''
    switch(key){
      case 'design':html=design(id);break
      case 'overview':html='<p>보고 싶은 곳을 누르면 그 위치로 이동합니다.</p><canvas id="overview" width="793" height="496"></canvas>';break
      case 'civ':html=civ(w,s);break
      case 'resources':html=economy(w,s);break
      case 'laws':html=laws(w);break
      case 'people':html=members(w,s,id==='dead');break
      case 'person':html=p?person(w,p):'기록을 찾을 수 없습니다.';break
      case 'settings':html=settings(prefs);break
      case 'logs':
        html=`<div class="metrics"><div>출생<b>${w.births}</b></div><div>사망<b>${w.deaths}</b></div><div>권능 사용<b>${w.casts}</b></div></div>`+w.logs.map(l=>logEntry(l,w)).join('');break
      case 'eras':
        html=ERAS.map((a,j)=>`<div class="entry ${j>w.era?'future':''}">${art(j)}<div><b>${a.name}　${j===w.era?'현재':j<w.era?'도달':'지식 '+digits(a.threshold)}</b><p>${a.desc}</p></div></div>`).join('');break
      case 'reset':
        html='<p>지금 세계와 모든 주민의 기록이 사라집니다. 계속하려면 먼저 기록을 파일로 남길 수 있습니다.</p>'+action('export','저장 파일 받기','wide')+'<div class="actions">'+action('back','취소')+action('restart','새로 시작','danger')+'</div>';break
      case 'offline':
        html='<div class="explain">자리를 비운 '+id.duration+' 동안 섬에 생긴 변화입니다.</div>'+id.stats.map(([label,value])=>row(label,value)).join('')+'<div class="actions">'+action('logs','연대기 보기')+action('close','계속하기','primary')+'</div>';break
      case 'help':html=guide()
    }
    this.el.innerHTML=`<header>${this.stack.length?'<button aria-label="뒤로" data-act="back">'+svg('back')+'</button>':''}${icon(i)}<h2 id="dialogTitle">${title}</h2><button aria-label="닫기" data-act="close">${svg('close')}</button></header>
      <div class="content">${html}</div>`
    this.layer.hidden=false
    this.el.querySelectorAll('[data-avatar]').forEach(c=>{
      const p=getPerson(w,+c.dataset.avatar);if(p)drawPortrait(c.getContext('2d'),p,0,0,84)
    })
    if(!keep)this.el.querySelector('header button:last-child').focus({preventScroll:true})
    if(keep)this.el.querySelector('.content').scrollTop=scroll
    this.sync(w,s)
  }
  back(w,prefs){
    const prev=this.stack.pop()
    if(!prev)return this.close()
    this.show(w,prefs,prev.key,prev.id,true)
    this.el.querySelector('.content').scrollTop=prev.scroll
  }
  sync(w,s){
    if(!this.current)return
    const {key,id}=this.current
    if(key==='civ'){
      $('#exp').textContent=digits(w.totalKnowledge)
      $('#m0').textContent=s.population+' / '+s.capacity
      $('#m1').textContent=s.health+'%';$('#m2').textContent=s.happiness+'%'
      $('.eraBox .track div').style.width=s.progress*100+'%'
      for(const el of document.querySelectorAll('[data-needed]'))el.classList.toggle('low',w[el.dataset.needed]<+el.dataset.cost)
    }
    if(key==='resources')for(const [k] of resources.slice(1))$('#economy'+k).textContent=digits(w[k])+' ('+gain(s[k+'Rate'])+'/초)'
    if(key==='person'){
      const p=getPerson(w,+id)
      if(!p||!$('#vital0'))return
      $('#basic').textContent=p.age+'세 · '+p.sex+' · '+jobName(p)
      $('#pStatus').textContent=status(w,p)
      ;[p.health,p.happiness].forEach((v,i)=>{
        const el=$('#vital'+i);el.textContent=Math.round(v);el.nextSibling.children[0].style.width=v+'%'
      })
    }
  }
}
