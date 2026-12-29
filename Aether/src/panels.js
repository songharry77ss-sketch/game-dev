import './agesPanel.css'
import './kin.css'
import { familyPanel, syncFamily } from './kin.js'
import {proposals,updateProject,lastResearch} from './discoveries.js'
import {eraScene,eraInviteValid} from './eraScene.js'
import { summary, daily, syncLife } from './soul.js'
import { syncHousehold } from './homeView.js'
import { careView } from './careView.js'
import { lifeView, timberPrayer } from './sim.js'
import { getStats, getPerson, getCost, ruleActive, powerCost, pendingPrayer, eraJobs, eraUpgrades, researchInfo, LAWS, TRAITS, PRIORITIES, ERAS, CONDITIONS, POWERS } from './sim.js'
import { portrait } from './portraits.js'
import { harvestPair } from './bonds.js'
import {storyContent,syncStory,refreshStoryAction} from './story.js'
import { plateUrl } from './epochs.js'
import { loadLegacy } from './save.js'
import {appMode} from './appMode.js'
import { $,icon,art,svg,esc,digits,gain,logIcon,resources } from './hud.js'

const titles={civ:[7,'문명'],resources:[12,'자원과 생산'],people:[8,'주민'],laws:[9,'세계의 법칙'],person:[8,'한 사람의 삶'],logs:[10,'섬의 연대기'],settings:[15,'설정'],help:[14,'신의 길잡이'],reset:[6,'새로운 세계'],offline:[14,'다시 만난 세계'],eras:[7,'시대와 연구']}
const find=(list,id)=>list.find(a=>a.id===id)
const options=(list,value)=>list.map(a=>`<option value="${a.id}" ${a.id===value?'selected':''}>${esc(a.name)}</option>`).join('')
const bar=(n,color='gold')=>`<div class="track"><div style="width:${Math.max(0,Math.min(100,n))}%;background:var(--${color})"></div></div>`
const row=(label,value)=>`<div class="row"><span>${label}</span><b>${value}</b></div>`
const action=(a,t,style='')=>`<button class="action ${style}" data-act="${a}">${t}</button>`
const jobName=(w,p)=>p.age<16?'어린이':find(eraJobs(p.diedAt!=null&&p.diedEra!=null?{era:p.diedEra}:w),p.job).name
const status=(w,p)=>p.diedAt!=null?p.cause:p.admittedUntil>w.time?'입원 중':p.stunnedUntil>w.time?'회복 중':p.blessedUntil>w.time?'축복받음':ruleActive(w,p)?'규칙 적용 중':p.mood!=='steady'?lifeView(w,p).moodName:find(TRAITS,p.trait).name
function logEntry(l,w){
  const pair=harvestPair(w,l)
  const go=pair?'story:'+pair.sower.id+':'+pair.reaper.id:getPerson(w,l.personId)?'person:'+l.personId:''
  const who=pair?' · '+esc(pair.sower.name)+' → '+esc(pair.reaper.name):''
  return `<button class="entry" ${go?'data-act="'+go+'"':'disabled'}>${icon(logIcon[l.type]??9)}<div><small>${l.year}년 ${esc(l.season)}${who}</small>${esc(l.text)}</div>${go?svg('chev'):''}</button>`
}

titles.design=[1,'탄생 설정']
titles.petition=[14,'기도에 답하기']
titles.daily=[14,'일상과 마음']
titles.story=[8,'두 사람의 이야기']
titles.home=[7,'우리 집']
titles.timber=[14,'나무를 심는 날']
titles.overview=[14,'섬 전체 보기']
function design(w,optionsForBirth={}){
  const d=optionsForBirth
  const pick=(name,label,list,first)=>`<label class="row"><span>${label}</span><select name="${name}">${options(first?[{id:'',name:first},...list]:list,String(d[name]??''))}</select></label>`
  return `<p>다음에 창조할 한 사람의 운명을 정하세요. 비워 둔 항목은 섬의 법칙에 맡깁니다.</p>
    <form id="blueprint">
    <label class="row"><span>이름</span><input name="name" type="text" maxlength="12" placeholder="자동으로 짓기" value="${esc(d.name)}"></label>
    ${pick('age','탄생 나이',[{id:'18',name:'성인 · 18세'},{id:'0',name:'아이 · 0세'}])}
    ${pick('sex','성별',[{id:'여',name:'여'},{id:'남',name:'남'}],'자동 선택')}
    ${pick('trait','성격',TRAITS,'자동 선택')}
    ${pick('job','직업',eraJobs(w),'스스로 선택')}
    <p>아이는 16세부터 일합니다. 행동 규칙과 자녀 갖기는 탄생 후에 바꿀 수 있습니다.</p>
    <button class="action primary wide" type="submit">설정하고 태어날 곳 고르기</button>
    </form>`
}
function petition(w,p){
  const prayer=pendingPrayer(w)
  if(!p||prayer?.person!==p)return '<p>이 기도는 끝났습니다.</p>'
  const r=prayer.request
  const have=Math.floor(w[r.pay]),short=have<r.cost
  const resource=resources.find(([id])=>id===r.pay)[2]
  const faith=r.pay==='faith'?'신앙 '+(r.cost>10?'−':'+')+digits(Math.abs(10-r.cost)):'신앙 +10'
  return `<div class="profile">${portrait(p,w.era)}
    <div><b>${esc(p.name)}</b><small>${p.age}세 · ${jobName(w,p)}</small></div></div>
    <div class="request"><b>${r.name}</b><p>“${r.question}”</p>
      <small>${resource} ${digits(have)} 보유 · ${short?digits(r.cost-have)+' 부족':digits(r.cost)+' 필요'}</small></div>
    <div class="answers">
      <button class="action primary wide" data-act="answer:grant:${p.id}" ${short?'disabled':''}>
        <b>소원 성취 · ${faith}</b><small>${r.yes}${r.pay==='faith'?' 신앙 10을 돌려받아요.':''}</small></button>
      <button class="action wide" data-act="answer:trial:${p.id}">
        <b>시련 내리기 · 신앙 +35</b><small>${esc(p.name)}의 행복이 35 떨어지고 10초간 일을 쉽니다.</small></button>
      ${action('close','지금은 지켜보기','wide')}
    </div><p class="explain">읽는 동안 섬의 시간이 멈춰요. 답을 미루면 주민 목록에서 이 기도를 다시 볼 수 있어요.</p>`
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
function woodChoice(w,p,prefs){
  const need=timberPrayer(w,p)
  if(!need)return '<p>이미 끝난 기도입니다.</p>'+action('close','돌아가기','wide')
  const {r,h,cost,active}=need
  const wood=Math.floor(w.wood),faith=Math.floor(w.faith)
  const affordable=w.faith>=r.cost
  const time=active?Math.ceil(p.activityUntil-w.time):0
  const context=active?'작업 종료까지 '+time+'초':'마무리할 목재가 필요해요'
  const resume=prefs.paused?'시간 정지 중':'선택하거나 닫으면 '+prefs.speed+'배속으로 이어집니다.'
  return `<div class="treeDecision">
    <div class="plea">${portrait(p)}<div><b>${esc(p.name)}</b><p>“${esc(r.question)}”</p></div></div>
    <div class="worksite"><small>${esc(h.name)} · ${context}</small>
      <strong>목재 ${wood} / ${cost} <em>${cost-wood}개 부족</em></strong>
      ${active?'':'<p>목재를 얻은 뒤에도 공사가 멈춰 있다면 우리 집에서 다시 부탁하세요.</p>'}
    </div>
    <p class="balance">신앙 ${faith} · ${affordable?'응답에 '+r.cost+' 사용 후 10을 돌려받아요.':r.cost+'이 필요해요.'}</p>
    <button class="action primary" data-act="answer:grant:${p.id}" ${affordable?'':'disabled'}><b>햇살을 내린다</b><span>목재 +${r.value} · 신앙 −${r.cost-10}</span></button>
    <button class="action" data-act="answer:trial:${p.id}"><b>시련을 내린다</b><span>행복 −35 · 신앙 +35</span></button>
    <p>시련을 받으면 10초 동안 일을 쉬어요.</p>
    <button class="postpone" data-act="close">지금은 지켜본다</button>
    <small role="status">${prefs.paused?resume:'시간 정지 중 · '+resume}</small>
  </div>`
}
function buildRow(w,u,i) {
  const {wood,knowledge}=getCost(w,u.id)
  const done=w.upgrades[u.id]>=u.max
  return `<div class="upgrade" id="u-${u.id}">
    ${w.era===5?art(i):icon([8,12,11,10,2][i])}
    <div><b>${u.name} <small>${w.upgrades[u.id]} / ${u.max}</small></b><p>${u.desc}</p>
    ${done?'':`<div class="price">${price('wood',wood)}${knowledge?price('knowledge',knowledge):''}</div>`}</div>
    ${done?'<em>완공</em>':action('build:'+u.id,w.upgrades[u.id]?'확장':'건설')}
    </div>`
}
function price(key,cost,spelled=false){
  const [,id,name]=resources.find(([k])=>k===key)
  return `<span data-needed="${key}" data-cost="${cost}" aria-label="${name} ${cost}">${icon(id)} ${spelled?name+' ':''}${digits(cost)}</span>`
}
function landscape(i){
  return `<img src="${esc(plateUrl(i))}" alt="" loading="lazy" decoding="async">`
}
function eraHeading(w,buttonLabel,act){
  const age=ERAS[w.era]
  return `<button class="ageHero" data-act="${act}">
    ${landscape(w.era)}
    <span class="ageHeroMain"><small>현재 · ${age.tech}</small><b>${age.name}</b></span>
    <span class="ageLink">${buttonLabel}</span>
  </button>`
}
function progress(w,s){
  const next=ERAS[w.era+1]
  return `<div class="ageProgress">
    <div><b>${next?'다음 · '+next.name:'미래 시대 도달'}</b>
      <small>누적 지식 <span id="exp">${digits(w.totalKnowledge)}</span>${next?' / '+digits(next.threshold):''}</small></div>
    ${bar(s.progress*100)}
  </div>`
}
function civ(w,s){
  return `<div class="eraBox">
      ${eraHeading(w,'시대와 연구 '+svg('chev'),'eras')}
      ${progress(w,s)}
    </div>
    <div class="metrics">
    ${[['인구',s.population+' / '+s.capacity],['건강',s.health+'%'],['행복',s.happiness+'%']].map(([a,b],i)=>`<div>${a}<b id="m${i}">${b}</b></div>`).join('')}
    </div>
    <div class="actions">${action('resources','자원과 생산')}${action('laws','세계의 법칙')}</div>
    <h3>생활 시설</h3>
    <div class="upgrades">${eraUpgrades(w).map((u,i)=>buildRow(w,u,i)).join('')}</div>`
}
function study(w,i) {
  const r=researchInfo(w,i)
  if(r.complete)return `<div class="studyDone">${svg('check')} ${i===9?'우주 탐사 5개 완료 · 모든 자원 생산 +50%':'연구 3개 완료 · 지식 생산 +12%'}</div>`
  return `<section class="study" data-project="${i}">
    <div class="studyName"><strong>${r.name}</strong><small>${i===9?'탐사':'연구'} ${r.level+1} / ${r.max}</small>
      <em>${icon(10)} 지식 +${digits(r.gain)}</em></div>
    <p>${r.desc}</p>
    ${proposals(w,i)}
    <div class="studyBuy"><div class="price">${Object.entries(r.cost).map(([k,n])=>price(k,n,true)).join('')}</div>
      <button class="action primary" data-act="research:${i}" aria-label="${r.name} 연구하기" ${r.available?'':'disabled'}>연구하기</button></div>
  </section>`
}
function ageEntry(w,age,i){
  const current=i===w.era, past=i<w.era
  const scene=current&&eraScene(w)
  const image=current ? eraHeading(w,svg('eye')+' 둘러보기','preview:'+i)
    : `<button class="ageView" data-act="preview:${i}" aria-label="${age.name} ${past?'둘러보기':'미리보기'}">
        <span class="ageThumb">${landscape(i)}<span>${svg('eye')} ${past?'둘러보기':'미리보기'}</span></span>
        <span class="ageCopy"><b>${age.name}</b><span>${age.tech}</span>
          <small>${past?svg('check')+' 도달':'누적 지식 '+digits(age.threshold)}</small></span>
      </button>`
  return `<li class="ageNode ${current?'current':past?'passed':'upcoming'}" ${current?'aria-current="step"':''}>
    <div class="ageChapter">${image}
      ${current?`<p class="ageStory">${age.desc}</p>`:''}
      <p class="agePerk"><span>${i>w.era?'도달 효과':'적용 중'}</span>${age.perks}</p>
        ${scene?'<button class="eraVisit" data-act="'+scene.act+'">'+svg('eye')+esc(scene.label)+svg('chev')+'</button>':''}
      ${i<=w.era?study(w,i):''}
      ${current?lastResearch(w):''}
    </div>
  </li>`
}
function ages(w,s){
  const stocks=resources.filter(([k])=>['faith','wood','food'].includes(k))
  return `<div class="agesHead">
    ${progress(w,s)}
    <div class="studyStock">${stocks.map(([k,n,name])=>`<span title="${name}">${icon(n)}<span data-balance="${k}">${digits(w[k])}</span></span>`).join('')}</div>
  </div>
  <ol class="ageLine" aria-label="문명의 발전">${ERAS.map((age,i)=>ageEntry(w,age,i)).join('')}</ol>
  <p class="ageFoot">지난 시대의 연구도 이어갈 수 있습니다. 연구로 늘어난 지식 생산량은 다음 시대로 이어집니다.</p>`
}
function economy(w,s){
  const jobs=eraJobs(w)
  const desc=['',jobs[0].name+'의 생산량에서 주민들이 먹는 양을 뺍니다. '+(w.era<9?'겨울에는 수확량이 줄어듭니다.':'자동 농장은 겨울에도 쉬지 않습니다.'),jobs[1].name+'의 일터에서 나옵니다. 시설을 짓거나 기술을 연구할 때 씁니다.',jobs[3].name+'의 탐구로 쌓입니다. 이미 쓴 지식도 시대 발전에 반영됩니다. 연구로 얻은 생산 보너스는 '+s.researchBonus+'%입니다.',jobs[2].name+'의 의식과 주민들의 기도에서 나옵니다. 권능을 쓰거나 기술을 연구할 때 씁니다.']
  return resources.slice(1).map(([key,i,name],j)=>`<div class="entry">${icon(i)}<div><b>${name}　<span id="economy${key}">${digits(w[key])} (${gain(s[key+'Rate'])}/초)</span></b><p>${desc[j+1]}</p></div></div>`).join('')+
    '<p>기본 속도에서 1초 동안 얻는 양입니다.</p><h3>직업 분포</h3>'+jobs.map(j=>row(j.name,`<span data-census="${j.id}"></span>`)).join('')+row('어린이','<span data-census="child"></span>')+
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
  <div id="members">${list.map(p=>`<button class="member" data-act="person:${p.id}" data-search="${esc(p.name+jobName(w,p))}">
  ${portrait(p,w.era)}<span><b>${esc(p.name)}</b><small>${p.age}세 · ${jobName(w,p)}</small>${dead?'':'<small class="personNow" data-now="'+p.id+'">'+esc(lifeView(w,p).label)+'</small>'}</span>
  <em>${p===chosen?'기도 중 !':status(w,p)}</em>${svg('chev')}</button>`).join('')}</div>
  <p id="empty" ${list.length?'hidden':''}>해당하는 주민이 없습니다.</p>`
}
function survivors(w,p){
  const known=new Map()
  const include=(id,role)=>{
    if(id&&!known.has(id)&&w.people.some(q=>q.id===id))known.set(id,role)
  }
  include(p.partnerId,'배우자')
  for(const id of p.children)include(id,'자녀')
  for(const id of p.parents)include(id,'부모')
  for(const id of p.friendIds??[])include(id,'친구')
  if(!known.size)return ''
  const cards=[...known].map(([id,role])=>{
    const q=getPerson(w,id)
    return '<button class="member survivor" data-act="witness:'+id+'">'+portrait(q)+
      '<span><b>'+esc(q.name)+'</b><small>'+role+(q.griefUntil>w.time?' · 애도 중':'')+'</small></span>'+
      '<em>곁으로</em>'+svg('chev')+'</button>'
  }).join('')
  return '<h3>남겨진 사람들</h3>'+cards
}
function person(w,p,care){
  const dead=p.diedAt!=null
  const jobs=eraJobs(w)
  const condition=p.condition??'none'
  const field=(id,label,list,value)=>`<label class="row"><span>${label}</span><select data-edit="${id}">${options(list,value)}</select></label>`
  return `<div class="profile">
    ${portrait(p,w.era)}
    <div><b>${esc(p.name)}</b> <em id="pStatus">${status(w,p)}</em>
      <small id="basic">${p.age}세 · ${p.sex} · ${jobName(w,p)}${dead&&p.diedEra!=null?' · '+ERAS[p.diedEra].name:''}</small></div>
    ${dead?'':action('follow:'+p.id,svg('center')+'추적','tiny')}</div>
    ${dead?'<p class="explain">'+esc(p.history[0].text)+'</p><div id="joinStory"></div><div id="survivors">'+survivors(w,p)+'</div>':`
    ${prayerBox(w,p)}
    <div class="wellbeing">${[['건강',p.health,'mint'],['행복',p.happiness,'rose']].map(([label,n,c],i)=>`<div>${label}<b id="vital${i}">${Math.round(n)}</b>${bar(n,c)}</div>`).join('')}</div>
    ${summary(w,p,care)}
    <div id="joinStory"></div>
    <div class="actions">${['bless','bolt'].map((id,i)=>action('direct:'+id+':'+p.id,icon(i?4:2)+(i?'벼락':'축복')+'　'+icon(11)+powerCost(w,id))).join('')}</div>
    <h3>운명 바꾸기</h3>
    <label class="row"><span>이름</span><input type="text" data-edit="name" maxlength="12" value="${esc(p.name)}"></label>
    ${field('trait','성격',TRAITS,p.trait)}<p>${find(TRAITS,p.trait).desc}</p>
    ${field('priority','삶의 우선순위',PRIORITIES,p.priority)}<p>${find(PRIORITIES,p.priority).desc}</p>
    ${field('job',p.age<16?'미래 직업':'기본 직업',[{id:'auto',name:'스스로 선택'},...jobs],p.auto?'auto':p.baseJob??p.job)}
    <div id="parentChoice" ${p.age<18?'hidden':''}>${field('fertile','자녀 갖기',[{id:'yes',name:'허용'},{id:'no',name:'금지'}],p.fertile?'yes':'no')}</div>
    <h3>행동 규칙</h3>
    ${field('condition','조건',CONDITIONS,condition)}
    ${condition==='none'?'<p>조건에 따라 일시적으로 직업을 바꿀 수 있습니다.</p>':`
      ${field('thenJob','바꿀 직업',jobs,p.thenJob??'farmer')}
      <p>${find(CONDITIONS,condition).desc} 조건이 풀리면 기본 직업으로 돌아갑니다.</p>`}
    <p id="careerStart" ${p.age<16?'':'hidden'}>직업과 행동 규칙은 16세부터 적용됩니다.</p>`}
    ${familyPanel(p)}
    <h3>삶의 기록</h3>
      ${p.history.slice(dead?1:0).map(l=>`<div class="note"><small>${l.year}년</small>${esc(l.text)}</div>`).join('')}`
}
function recordControls(recovery){
  if(recovery?.conflict)return `<p role="alert"><strong>다른 탭에서 기록이 바뀌었습니다.</strong> 이 탭의 자동 저장을 멈췄습니다. 진행한 내용을 남기려면 먼저 파일로 보관하세요.</p>
    ${action('export','이 탭의 섬을 파일로 저장','wide')}
    ${action('reloadLatest','최신 섬 불러오기','wide primary')}`
  return `${recovery?`<p role="alert"><strong>자동 저장 중지</strong> · 이전 기록을 읽지 못해 임시 섬을 열었습니다. 지금 섬은 파일로 저장하세요. 저장 파일을 불러오거나 새 세계를 만들면 이전 기록이 교체됩니다.</p>
    ${typeof recovery.raw==='string'?action('rescue','읽지 못한 원본 보관','wide'):'<p>브라우저의 저장 공간을 확인한 뒤 다시 열어 보세요.</p>'}`:
    '<p>현재 브라우저에 자동으로 저장됩니다. 다른 기기에서 이어 하려면 저장 파일을 옮겨 불러오세요.</p>'}
    <div class="actions">${action('export','파일로 저장')}${action('import','불러오기')}</div>
    <input type="file" id="restore" accept=".json,application/json" hidden>
    ${loadLegacy()?action('legacy','이전 버전의 마을 불러오기','wide'):''}
    ${action('reset','새 세계 만들기','danger wide')}`
}
import {localMode} from './localLife.js'
function settings(prefs,recovery){
  const mode=localMode()
  const brain=mode?row('주민의 생각과 대화',`<button data-act="residentMind" class="switch" role="switch" aria-label="주민의 생각과 대화" aria-checked="${mode!=='off'}"></button>`)+
    '<p>'+(mode==='on'?'이 섬을 실행한 PC에서 주민이 직접 말을 만들고 할 일을 고릅니다.':mode==='starting'?'PC에서 로컬 AI를 준비하고 있습니다.':'기본 대화로 진행합니다.')+'</p>':''
  return `<label class="row"><span>세계 이름</span><input type="text" id="worldName" maxlength="8" value="${esc(prefs.name)}"></label>
    ${[['music','배경음악'],['sfx','효과음'],['names','주민 이름 표시'],['reduce','화면 흔들림 줄이기'],['offline','방치 진행']].map(([key,name])=>row(name,`<button class="switch" role="switch" aria-label="${name}" aria-checked="${prefs[key]}" data-act="toggle:${key}"></button>`)).join('')}
    ${brain}
    <p>떠난 동안 최대 8시간이 기본 속도로 흐릅니다. 일시 정지 상태에서는 시간이 흐르지 않습니다.</p>
    <div class="actions">${action('help','게임 방법')}${document.fullscreenEnabled?action('full','전체 화면'):''}</div>
    ${action('startTour',svg('eye')+' 세계 감상하기','wide')}
    ${location.protocol.startsWith('http')&&+location.port>=5275&&+location.port<=5295?action('join','휴대폰으로 접속하기','wide'):''}
    <h3>이 세계의 기록</h3>
    <div id="recordControls">${recordControls(recovery)}</div>
    <div id="appMode">${appMode()}</div>`
}
function guide(){
  return `<div class="explain">구석기 시대의 작은 무리가 모닥불을 피웠습니다. 주민 한 사람의 운명을 바꾸고, 열 개의 시대를 거쳐 별 너머에 두 번째 고향을 세워 보세요.</div>
    <h3>시대와 연구</h3>
    <p>주민이 쌓은 누적 지식이 목표에 닿으면 다음 시대가 열립니다. 신앙과 자원을 들여 기술을 연구하면 지식을 곧바로 얻고 생산량도 늘어납니다.</p>
    <p>지난 시대의 연구도 나중에 마칠 수 있습니다. 시대별 그림을 누르면 아직 도달하지 않은 곳도 미리 둘러볼 수 있어요.</p>
    ${action('eras','시대와 연구 보기 '+svg('chev'),'wide')}
    <h3>신의 손길</h3>
    <p><b>주민의 하루</b>를 누르거나 C 키로 사람들 곁에 가 보세요. 자동 관찰에서는 대화하는 이웃을 찾아갑니다. 화살표로 한 명을 고르면 그 사람을 계속 지켜봅니다. 얼굴을 누르면 대화와 다음 행동의 이유를 볼 수 있습니다.</p>
    <p><b>지난 말</b> 또는 R 키로 대화와 속마음을 다시 읽을 수 있어요. 읽는 동안 섬의 시간은 멈춥니다. 이름을 눌러 그 사람을 따라가거나 마음에 드는 한마디를 엽서로 남겨 보세요. 최근 64개 기록은 마을로 돌아갈 때 사라져요.</p>
    <p>아래에서 권능을 고르고 주민이나 땅을 누르세요. 다시 관찰하려면 돋보기 모양의 <b>관찰</b>을 누르세요. 주민을 길게 누르면 집어 옮길 수 있습니다.</p>
    <p>주민을 누르고 <b>일상과 마음</b>을 여세요. 집 짓기, 채집이나 농사, 노래와 제사를 고를 수 있습니다. 주민의 마음을 바꾸거나 이웃의 돌봄을 받게 할 수도 있습니다. 마음을 전할 때는 두 사람의 의사가 모두 중요합니다.</p>
    <p>벼락을 맞고 살아남은 주민은 치료가 끝날 때까지 입원합니다. 축복으로 회복을 도울 수 있습니다. 사망한 주민의 마지막 기억은 주민 목록의 떠난 이들에서 확인하세요.</p>
    <p>누군가 기도하면 <b>주민</b>에 금색 느낌표가 떠요. 기도하는 사람의 이름을 누르거나 마을에서 P 키를 누르면 소원을 볼 수 있어요. 답을 정하기 전에 두 선택이 그 사람에게 어떤 영향을 줄지 살펴보세요.</p>
    <p>지도를 끌어 이동하고 두 손가락이나 휠로 확대하세요. 숫자 1~7로 권능을 고르고 스페이스 바로 시간을 멈출 수 있어요. Tab으로 고른 버튼은 스페이스 바나 Enter로 누릅니다.</p>
    <p>눈 모양 버튼이나 H 키를 누르면 마을을 천천히 둘러봅니다. 지도를 움직이면 카메라가 멈춥니다. 설정에서도 감상 모드를 켤 수 있습니다.</p>
    ${POWERS.map((p,i)=>`<div class="entry">${icon(i+1)}<div><b>${p.name}　${icon(11)} ${p.cost}</b><p>${p.desc}</p></div></div>`).join('')}
    <h3>시간과 문명</h3>
    <p>기본 속도에서 1분은 1년입니다. 계절마다 식량 생산량과 주민의 직업이 달라집니다. 식량이 모자라면 건강과 행복이 떨어집니다.</p>
    <p>주민을 선택해 삶의 우선순위나 조건에 맞춰 일할 직업을 정하세요. 법칙 메뉴에서 마을의 출산과 노동을 조절할 수 있습니다.</p>
    <p>첫 주거 시설에는 목재 45개만 듭니다. 이후에는 지식도 필요합니다. 건설에 쓴 지식도 시대 발전에 반영됩니다.</p>
    <p>게임을 닫아도 기본 속도로 최대 8시간 동안 문명이 자랍니다. 일시 정지 상태에서는 시간도 멈춥니다.</p>
    ${action('close','세계로 돌아가기','wide primary')}`
}
export class Panels {
  set recovery(status){
    this.saveIssue=status
    const gear=$('.gear')
    gear.classList.toggle('saveWarning',!!status)
    gear.title=status?'설정 · 자동 저장 중지':'설정'
    gear.setAttribute('aria-label',gear.title)
    const controls=$('#recordControls')
    if(controls)controls.innerHTML=recordControls(status)
  }
  get recovery(){return this.saveIssue}
  constructor(actors){
    this.actors=actors
    this.el=$('.panel');this.layer=$('#layer');this.stack=[]
  }
  close(){
    this.layer.hidden=true;this.current=null;this.stack=[];this.el.innerHTML=''
    $('#hud').inert=false;this.opener?.focus?.({preventScroll:true});this.opener=null
  }
  show(w,prefs,key,id,keep=false,site){
    if(!this.current){this.opener=document.activeElement;$('#hud').inert=true}
    const scroll=this.el.querySelector('.content')?.scrollTop??0
    if(this.current&&!keep)this.stack.push({...this.current,scroll})
    if(this.stack.length>30)this.stack.shift()
    const ageChanged=this.era!==w.era
    if(keep&&key==='home'&&this.current?.key===key&&+this.current.id===+id)site??=this.current.site
    const from=keep&&key==='home'&&this.current?.id===id?this.current.from:null
    this.current={key,id,site,from}
    this.era=w.era;this.projects=w.projects.join();this.prefs=prefs
    this.el.classList.toggle('historyPanel',key==='eras')
    this.el.classList.toggle('timberPanel',key==='timber')
    this.el.classList.toggle('lifePanel',key==='daily'||key==='person'||key==='story')
    const s=getStats(w),p=getPerson(w,+id)
    const [i,title]=titles[key]
    let html=''
    switch(key){
      case 'design':html=design(w,id);break
      case 'overview':html='<p>보고 싶은 곳을 누르면 그 위치로 이동합니다.</p><canvas id="overview" width="793" height="496"></canvas>';break
      case 'civ':html=civ(w,s);break
      case 'resources':html=economy(w,s);break
      case 'timber':html=woodChoice(w,p,prefs);break
      case 'petition':html=petition(w,p);break
      case 'laws':html=laws(w);break
      case 'people':html=members(w,s,id==='dead');break
      case 'person':html=p?person(w,p,careView(w,this.actors?.get(p.id),this.actors)):'기록을 찾을 수 없습니다.';break
      case 'daily':html=daily(w,p,careView(w,this.actors?.get(p?.id),this.actors));break
      case 'story':html='<div id="shared">'+storyContent(w,id)+'</div>';break
      case 'home':html='<div id="household"></div>';break
      case 'settings':html=settings(prefs,this.recovery);break
      case 'logs':
        html=`<div class="metrics"><div>출생<b>${w.births}</b></div><div>사망<b>${w.deaths}</b></div><div>권능 사용<b>${w.casts}</b></div></div>`+w.logs.map(l=>logEntry(l,w)).join('');break
      case 'eras':html=ages(w,s);break
      case 'reset':
        html='<p>구석기 시대부터 새로 시작하면 지금 세계와 주민 기록이 사라집니다. 기존 기록은 먼저 파일로 보관할 수 있습니다.</p>'+action('export','저장 파일 받기','wide')+'<div class="actions">'+action('back','취소')+action('restart','새로 시작','danger')+'</div>';break
      case 'offline':
        html='<div class="explain">자리를 비운 '+id.duration+' 동안 섬에 생긴 변화입니다.</div>'+id.stats.map(([label,value])=>row(label,value)).join('')+'<div class="actions">'+action('logs','연대기 보기')+action('close','계속하기','primary')+'</div>';break
      case 'help':html=guide()
    }
    this.el.innerHTML=`<header>${this.stack.length?'<button aria-label="뒤로" data-act="back">'+svg('back')+'</button>':''}${icon(i)}<h2 id="dialogTitle">${title}</h2><button aria-label="닫기" data-act="close">${svg('close')}</button></header>
      <div class="content">${html}</div>`
    this.layer.hidden=false
    if(!keep)this.el.querySelector('header button:last-child').focus({preventScroll:true})
    if(key==='eras'&&(!keep||ageChanged)){
      const current=this.el.querySelector('.ageNode.current')
      const head=this.el.querySelector('.agesHead')
      const top=getComputedStyle(head).position==='sticky' ? head.getBoundingClientRect().bottom : head.getBoundingClientRect().top
      this.el.querySelector('.content').scrollTop=Math.max(0,current.getBoundingClientRect().top-top-10)
    }else if(keep)this.el.querySelector('.content').scrollTop=scroll
    this.sync(w,s)
  }
  back(w,prefs){
    const prev=this.stack.pop()
    if(!prev)return this.close()
    this.show(w,prefs,prev.key,prev.id,true,prev.site)
    this.el.querySelector('.content').scrollTop=prev.scroll
  }
  sync(w,s){
    if(!this.current)return
    const {key,id}=this.current
    if(this.era!==w.era){
      if(['eras','civ','resources'].includes(key))return this.show(w,this.prefs,key,id,true)
      if(key==='people'&&!$('#search')?.value)return this.show(w,this.prefs,key,id,true)
      if(key==='person'||key==='design'){
        // Keep unsaved names and birth choices while the simulation advances.
        for(const option of this.el.querySelectorAll('select[name="job"] option,[data-edit="job"] option,[data-edit="thenJob"] option')){
          const role=find(eraJobs(w),option.value)
          if(role)option.textContent=role.name
        }
        const p=getPerson(w,+id)
        if(key==='person'&&p&&$('.profile .portrait'))$('.profile .portrait').outerHTML=portrait(p,w.era)
      }
      this.era=w.era
    }
    if(key==='eras'&&this.projects!==w.projects.join())return this.show(w,this.prefs,key,id,true)
    if(key==='civ'||key==='eras'){
      $('#exp').textContent=digits(w.totalKnowledge)
      $('.ageProgress .track div').style.width=s.progress*100+'%'
      for(const el of this.el.querySelectorAll('[data-needed]'))el.classList.toggle('low',w[el.dataset.needed]<+el.dataset.cost)
    }
    if(key==='eras'){
      for(const el of this.el.querySelectorAll('[data-balance]'))el.textContent=digits(w[el.dataset.balance])
      const visit=this.el.querySelector('.eraVisit')
      if(visit&&!eraInviteValid(w,visit.dataset.act))visit.remove()
      for(const el of this.el.querySelectorAll('[data-project]'))updateProject(w,el)
    }
    if(key==='civ'){
      $('#m0').textContent=s.population+' / '+s.capacity
      $('#m1').textContent=s.health+'%';$('#m2').textContent=s.happiness+'%'
    }
    if(key==='resources'){
      for(const [k] of resources.slice(1))$('#economy'+k).textContent=digits(w[k])+' ('+gain(s[k+'Rate'])+'/초)'
      for(const el of this.el.querySelectorAll('[data-census]'))el.textContent=w.people.filter(p=>(p.age<16?'child':p.job)===el.dataset.census).length+'명'
    }
    if(key==='people'){
      for(const node of this.el.querySelectorAll('[data-now]')){
        const q=getPerson(w,+node.dataset.now)
        if(!q||q.diedAt!=null)continue
        node.textContent=lifeView(w,q).label
        node.previousElementSibling.textContent=q.age+'세 · '+jobName(w,q)
        node.parentNode.nextElementSibling.textContent=pendingPrayer(w)?.person===q?'기도 중 !':status(w,q)
      }
    }
    if(key==='home'){
      const last=this.stack.at(-1)
      syncHousehold(w,id,this.current.from??(last?.key==='person'?+last.id:null),this.current.site)
    }
    if(key==='daily'||key==='person'){
      const q=getPerson(w,+id)
      if(key==='daily'&&(!q||q.diedAt!=null))return this.show(w,this.prefs,'person',id,true)
      syncLife(w,q,careView(w,this.actors?.get(q?.id),this.actors))
      if(q)refreshStoryAction(w,q)
    }
    if(key==='story')syncStory(w,id)
    if(key==='person'){
      const p=getPerson(w,+id)
      if(p)syncFamily(this.el.querySelector('#familyTree'),w,p)
      const section=$('#survivors')
      if(section&&p?.diedAt!=null){
        const content=survivors(w,p)
        if(section.last!==content){section.last=content;section.innerHTML=content}
      }
      if(!p||!$('#vital0'))return
      $('#basic').textContent=p.age+'세 · '+p.sex+' · '+jobName(w,p)
      const start=$('#careerStart')
      const parentChoice=$('#parentChoice')
      if(parentChoice&&parentChoice.hidden!==(p.age<18))parentChoice.hidden=p.age<18
      if(start&&start.hidden!==(p.age>=16)){
        start.hidden=p.age>=16
        $('[data-edit="job"]').previousElementSibling.textContent=p.age<16?'미래 직업':'기본 직업'
      }
      $('#pStatus').textContent=status(w,p)
      ;[p.health,p.happiness].forEach((v,i)=>{
        const el=$('#vital'+i);el.textContent=Math.round(v);el.nextSibling.children[0].style.width=v+'%'
      })
    }
  }
}
