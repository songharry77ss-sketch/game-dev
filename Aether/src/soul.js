import { getPerson, lifeView, lessonView, mindView, MOODS, LIFE_ORDERS, courtOptions, YEAR, eraJobs, yearOf, seasonOf, SEASONS } from './sim.js'
import { $, svg, esc } from './hud.js'
import { portrait } from './portraits.js'
import './soul.css'

export const verses=[
  ['불씨야, 아침까지 남아라','돌 틈에 햇살이 내려온다','들길에서 너를 기다리마','두 손에 불씨를 담아'],
  ['강 너머에 비가 오네','흙 속에서 눈을 뜨는 씨앗','이삭마다 네 이름을 부른다','우리 집 굴뚝에 달이 뜨네'],
  ['천 개의 창에 뜨는 별','강물 따라 불빛도 흐르네','길을 잃어도 집이 보여','이 밤이 지나면 다시 만나']
]
export function verse(w,p){
  const group=verses[w.era===0?0:w.era>=7?2:1]
  return group[(Math.floor(Math.max(0,w.time-(p.activityStart??0))/3)+p.id)%group.length]
}
const pct=n=>Math.max(0,Math.min(100,Math.round(n||0)))
const names={rest:'쉬기',care:'돌봄 받기',court:'마음 전하기',build:'집 짓기',farm:'농사짓기',sing:'노래하기',ritual:'제사 지내기',work:'일하러 가기'}
const button=(act,txt,cls='')=>'<button class="action '+cls+'" data-act="'+act+'">'+txt+'</button>'
const val=(name,text)=>'<div class="lifeRow"><small>'+name+'</small><b>'+text+'</b></div>'
function encounter(w,p){
  const s=w.road?.active
  return s?.at!=null&&s.at<=w.time&&(s.a===p.id||s.b===p.id)?s:null
}
function privateThought(s,p,upto){
  const first=s.a===p.id?0:1
  const text=s.insights?.[first?'b':'a']
  // An answer may be ready before its speaker has taken a turn.
  if(first>=upto||!s.lines[first]?.trim()||typeof text!=='string')return ''
  return text.trim()
}
const authored=text=>esc(text)+' <small class="thoughtSource">로컬 AI</small>'
function readHeart(w,p,v){
  const s=encounter(w,p)
  if(s){
    if(s.result)return p.experience?.memories?.[0]?.at===s.at+12?p.experience.memories[0].thought:s.result
    const i=Math.min(3,Math.floor((w.time-s.at)/3))
    const speaker=i%2?s.b:s.a
    if(s.lines[i]&&speaker===p.id)return '“'+s.lines[i]+'”'
    if(s.lines[i]&&privateThought(s,p,i+1))return (getPerson(w,speaker)?.name||'이웃')+' “'+s.lines[i]+'”'
    if(s.reply==='snap')return '이야기를 꺼낼 때가 아니었나?'
    if(s.topic==='pass'||s.topic==='thanks')return '그때 일을 아직도 기억하네.'
    return '무슨 얘긴지 조금 더 들어 보자.'
  }
  if(v.treatId||v.healerId)return mindView(w,p).thought
  if(p.age<3||v.childId||v.mentorId||(p.age<16&&p.activity!=='sing'))return mindView(w,p).thought
  if(p.activity==='talk'){
    const m=mindView(w,p)
    if(m.speaking)return '“'+m.line+'”'
    if(!m.approaching)return m.thought
  }
  if(v.admitted){
    const kin=w.people.find(q=>q.activity==='visit'&&q.visitId===p.id)
    return kin?'혼자가 아니라 다행이야. 조금만 더 같이 있자.':'몸이 말을 듣지 않아. 옆에 있어 줄래?'
  }
  if(p.activity==='visit')return '안심해. 오늘은 내가 곁에 있을게.'
  if(p.griefUntil>w.time)return mindView(w,p).thought
  if(p.activity==='sing')return '♪ '+verse(w,p)
  if(p.activity==='ritual')return '올해도 우리 식구가 무사하기를.'
  if(p.experience?.plan?.task==='farm'&&v.hunger>72)return '나도 배가 고프네. 좀 더 넉넉히 구해 가야지.'
  if(v.hunger>78)return '먹을 게 조금이라도 남았을까?'
  if(v.energy<18)return '오늘은 일찍 자고 싶어.'
  if(v.mood==='trauma')return '깜짝 놀랄 때면 그날이 떠올라.'
  if(v.mood==='sleepless')return '또 밤을 꼬박 새웠어.'
  if(v.mood==='low')return '좋아하던 일도 요즘은 힘이 들어.'
  if(v.mood==='anxious')return '걱정이 꼬리에 꼬리를 무네.'
  if(p.activity==='court')return '내 마음이 전해질까?'
  if(['build','sow','tend','harvest','forage'].includes(p.activity))return mindView(w,p).thought
  if(p.activity==='care')return '누군가 곁에 있으니 마음이 놓여.'
  if(p.age<16)return '친구들이랑 강가까지 달리고 싶어.'
  if(p.blessedUntil>w.time)return '온몸에서 따뜻한 기운이 느껴져.'
  if(p.children?.length)return '돌아갈 땐 아이들 줄 것도 챙겨야지.'
  return mindView(w,p).thought
}
function living(w,p,care,decisionThought){
  const v=lifeView(w,p)
  const heart=care?.thought||readHeart(w,p,v)
  return `<div class="moodNow ${v.admitted?'injured':''}">
    <div><b>${esc(care&&!care.arrived?(p.id===care.childId?'기다리는 중':'아이에게 가는 중'):v.label)}</b><em>${esc(v.moodName)}${v.mood==='steady'||v.admitted?'':' · 회복 '+v.recovery+'%'}${v.admitted?' · '+Math.ceil(p.admittedUntil-w.time)+'초':''}</em></div>
    ${heart===decisionThought?'':'<p>'+esc(heart)+'</p>'}
    <div class="soulMeters">${[['기력',v.energy,'#96d4b4'],['허기',v.hunger,'#f3c778'],['스트레스',v.stress,'#eb9986']].map(([label,n,color])=>`<span>${label} <b>${pct(n)}</b><i><u style="background:${color};width:${pct(n)}%"></u></i></span>`).join('')}</div>
    </div>`
}
export function summary(w,p,care){
  return `<div id="soulNow">${living(w,p,care)}</div><div class="actions dailyLinks">
    ${button('daily:'+p.id,'일상과 마음 '+svg('chev'),'primary')}
    ${button('home:'+p.homeId,'우리 집 '+svg('chev'))}
  </div>${button('witness:'+p.id,svg('eye')+' 가까이 보기','closeAction')}`
}
function bond(w,p,v){
  const mate=getPerson(w,p.partnerId||p.crushId)
  if(!mate||mate.diedAt!=null)return ''
  return val(p.partnerId?'배우자':'마음이 가는 사람',esc(mate.name)+' · 친밀도 '+pct(v.affinity))
}
function story(w,p,care,decisionThought){
  const v=lifeView(w,p)
  const s=encounter(w,p)
  const skip=p.activity==='talk'||p.age<3||v.childId||v.mentorId||s&&!s.result||decisionThought&&decisionThought===v.detail
  const note=skip?'':'<p class="actionNote">'+esc(v.detail||v.label)+'</p>'
  return living(w,p,care,decisionThought)+note+bond(w,p,v)
}
function insight(w,p,care,hasDecision){
  const m=mindView(w,p)
  const name=id=>esc(getPerson(w,id)?.name||'이웃')
  const lost=p.griefId&&p.griefUntil>w.time&&getPerson(w,p.griefId)
  const remembered=lost&&lost.diedAt!=null?
    '<button class="personLink" data-act="person:'+lost.id+'">'+name(lost.id)+'의 삶 돌아보기 '+svg('chev')+'</button>':''
  const s=encounter(w,p)
  if(s){
    const upto=Math.min(4,Math.floor((w.time-s.at)/3)+1)
    const spoken=s.lines.slice(0,upto)
    const thought=privateThought(s,p,upto)
    const words=spoken.map((text,i)=>{
      if(!text)return ''
      const id=i%2?s.b:s.a
      return '<li class="'+(id===p.id?'mine':'')+'"><strong>'+name(id)+'</strong><span>'+esc(text)+'</span></li>'
    }).join('')
    return '<div class="plan"><b>'+(s.result?'방금 나눈 말':'나누는 이야기')+'</b><span>'+esc(s.title)+'</span></div><ol class="dialogue">'+words+'</ol>'+
      (thought?'<p class="unspoken"><b>속마음</b> '+authored(thought)+'</p>':'')
  }
  const turns=m.lines.map(l=>'<li class="'+(l.id===p.id?'mine':'')+'"><strong>'+name(l.id)+'</strong><span>'+esc(l.text)+'</span></li>').join('')
  const ties=m.friends.filter(f=>getPerson(w,f.id)?.diedAt==null&&getPerson(w,f.id)).map(f=>
    '<button class="personLink" data-act="person:'+f.id+'">'+name(f.id)+' · 친밀도 '+Math.round(f.affinity)+'</button>').join('')
  if(hasDecision&&!turns&&!ties&&!remembered&&!m.memory)return ''
  return (hasDecision?'':'<div class="plan"><b>지금의 목표</b><span>'+esc(m.goal)+'</span></div>'+
    '<small>'+esc(care?.detail||m.reason)+'</small>')+
    (turns?'<div class="plan"><b>'+(m.partnerId?'나누는 이야기':'지난 대화')+'</b><span>'+esc(m.topic)+'</span></div><ol class="dialogue">'+turns+'</ol>':'')+
    (m.memory?'<small>'+esc(m.memory)+'</small>':'')+remembered+(ties?'<div>'+ties+'</div>':'')
}
// A memory describes how the speaker felt then, not a mutual friendship
// score. Only earlier experiences with that same neighbour give it context.
function impression(m,before){
  if(m.feeling>0)return before?.feeling<0?'마음이 풀림':before?.feeling>0?'믿음이 깊어짐':'믿음이 생김'
  if(m.feeling<0)return before?.feeling>0?'믿음이 흔들림':before?.feeling<0?'더 멀어짐':'서운함'
  return ''
}
function recollection(w,memories,m,id){
  const q=Number.isSafeInteger(id)&&getPerson(w,id)
  if(!q&&!m)return ''
  const prior=m&&memories.slice(memories.indexOf(m)+1).find(old=>old.id===id)
  const feeling=m&&impression(m,prior)
  const name=q?esc(q.name):'옛 이웃'
  const tag=q?'button':'div'
  const link=q?' type="button" data-act="person:'+q.id+'" title="'+name+(q.diedAt==null?' 살펴보기':'의 삶 돌아보기')+'"':''
  const when=m?yearOf(m.at)+'년 '+SEASONS[seasonOf(m.at)]:''
  return '<'+tag+' class="recollection"'+link+'>'+
    (q?portrait(q):'')+'<span class="sharedMoment"><span><b>'+name+'</b>'+
    (q?.diedAt!=null?'<small>고인</small>':'')+(m?'<small>'+when+'</small>':'')+
    (feeling?'<em class="'+(m.feeling>0?'closer':'apart')+'">'+feeling+'</em>':'')+
    '</span>'+(m?'<span><span class="eventTitle">'+esc(m.title)+'</span> '+esc(m.thought)+'</span>':'')+
    (m?.heard?'<span class="echoLine">“'+esc(m.heard)+'”</span>':'')+
    '</span>'+(q?svg('chev'):'')+'</'+tag+'>'
}
function ownDecision(w,p){
  const r=p.reverie
  if(!r||!(r.at<=w.time&&w.time<r.until)||typeof r.thought!=='string'||!r.thought.trim())return null
  if(encounter(w,p)||p.talkId||p.ordered||p.stunnedUntil>w.time||p.admittedUntil>w.time)return null
  return r
}
function intentions(w,p){
  const memories=p.experience?.memories??[]
  const plan=p.experience?.plan?.expires>w.time?p.experience.plan:null
  const choice=plan?null:ownDecision(w,p)
  const thread=p.experience?.thread
  const open=!plan&&!choice&&thread?.until>w.time&&(thread.kind==='pass'||w.people.some(q=>q.id===thread.target))
  const target=plan?.target??choice?.target??(open?thread.target:memories[0]?.id)
  const root=plan?plan.root:open?thread.root:null
  const cause=memories.find(m=>m.id===target&&m.root===root)||memories.find(m=>m.id===target)
  const decision=plan||choice
  const heading=choice?'스스로 택한 일':plan?.started==null?'마음먹은 일':'실행 중'
  const next=decision?'<div class="decision"><b>'+heading+'</b><strong>'+esc(decision.label)+'</strong></div>'+
    '<p>'+(choice?authored(choice.thought):esc(plan.reason))+'</p>':''
  const earlier=cause?.depth>0&&memories.find(m=>m.root===cause.root&&m.depth<cause.depth)
  const wish=open?({thanks:'다음엔 내가 먼저 도와야지.',pass:'받은 도움을 다른 사람한테도 나눠 주자.',grudge:'그날 일이 아직 마음에 걸려.',promise:'나중에 다시 만나서 얘기해 봐야지.'})[thread.kind]:''
  const echo=earlier?'<small class="cause">이 일의 계기</small>'+recollection(w,memories,earlier,earlier.id):''
  const now=next+(wish?'<p>'+wish+'</p>':'')+recollection(w,memories,cause,target)+echo
  const past=memories.filter(m=>m!==cause&&m!==earlier).slice(0,3).map(m=>recollection(w,memories,m,m.id)).join('')
  return {now,past,hasDecision:!!choice||plan?.started!=null,decisionThought:choice?.thought}
}
function syncIntentions(el,html){
  if(!el||el.rendered===html)return
  const focused=el.contains(document.activeElement)&&document.activeElement.dataset.act
  el.hidden=!html
  el.innerHTML=html
  el.rendered=html
  if(focused)Array.from(el.querySelectorAll('button')).find(btn=>btn.dataset.act===focused)?.focus({preventScroll:true})
}
function recentHistory(p,decisionThought){
  // A new decision goes into the journal immediately. Only omit that
  // occurrence while it is already featured above the older memories.
  const recent=p.history.slice(0,decisionThought?5:4)
  if(decisionThought){
    const index=recent.findIndex(h=>h.text===decisionThought)
    if(index!==-1)recent.splice(index,1)
  }
  return recent.slice(0,4).map(h=>'<div class="note"><small>'+h.year+'년</small>'+esc(h.text)+'</div>').join('')
}
function apprenticeship(w,p){
  if(p.age<3||p.age>=16)return ''
  const skill=lessonView(w,p)
  const job=eraJobs(w).find(q=>q.id===p.baseJob)
  const field=skill.interestName||'찾아보는 중'
  const when=skill.studied>=skill.needed?'첫 직업 후보':skill.studied+' / '+skill.needed+'번'
  const who=skill.mentorId?null:getPerson(w,skill.lastMentorId)
  const link=skill.mentorId?button('witness:'+p.id,esc(skill.mentorName)+'에게 배우는 모습 '+svg('chev'),'tiny'):
    who?button('person:'+who.id,'마지막으로 가르쳐 준 '+esc(who.name)+' '+svg('chev'),'tiny'):''
  const choice=!p.auto&&job?'열여섯 살이 되면 정해 둔 직업을 따릅니다.':p.priority!=='village'?'열여섯 살이 되면 삶의 우선순위를 먼저 따릅니다.':skill.studied>=skill.needed?
    '열여섯 살이 되면 가장 많이 배운 일을 먼저 선택할 수 있어요.':'같은 일을 세 번 배우면 열여섯 살에 첫 직업으로 삼을 수 있어요.'
  return val('관심 있는 일',esc(field)+' · '+when)+
    '<div class="marks" aria-hidden="true">'+Array.from({length:skill.needed},(_,i)=>'<i class="'+(i<skill.studied?'done':'')+'"></i>').join('')+'</div>'+
    '<small>'+choice+'</small><div>'+link+button('career:'+p.id,!p.auto&&job?'정해 둔 직업 · '+esc(job.name):'진로 정해 주기 '+svg('chev'),'tiny')+'</div>'
}
export function daily(w,p,care){
  if(!p||p.diedAt!=null)return '<p>이 주민은 섬을 떠났습니다.</p>'
  const v=lifeView(w,p)
  const isAdult=p.age>=18
  const list=isAdult?courtOptions(w,p):[]
  const {now,past,hasDecision,decisionThought}=intentions(w,p)
  const choices=LIFE_ORDERS.map(a=>{
    const id=a.id
    const title=id==='farm'&&w.era===0?'채집하기':names[id]||a.name
    const disabled=(id==='court'&&!list.length)||(p.age<16&&['build','work','farm'].includes(id))
    return `<button class="action" data-order="${id}" data-act="doLife:${p.id}:${id}" title="${esc(a.desc)}" ${disabled?'disabled':''}>${svg(id==='farm'&&!w.era?'forage':id)}<span>${title}</span></button>`
  }).join('')
  return `<div class="profile intimate">${portrait(p,w.era)}<div><b>${esc(p.name)}</b><small>${p.age}세 · ${esc(v.home?.name||'야영지')}</small></div>${button('follow:'+p.id,svg('center')+' 추적','tiny')}</div>
    <div id="soulDetails">${story(w,p,care,decisionThought)}</div>
    ${button('witness:'+p.id,svg('eye')+' 가까이 보기','closeAction')}
    <div id="joinStory"></div>
    <div id="intentions"${now?'':' hidden'}>${now}</div>
    <div class="liveMind" id="motive">${insight(w,p,care,hasDecision)}</div>
    <div id="apprentice" hidden></div>
    <h3 id="routineTitle">하루에 개입하기</h3>
    <div id="earlyYears" hidden></div>
    <div class="orderChoices">${choices}</div>
    <div id="pairChoice"></div>
    <p id="orderHelp">한 가지 행동을 고르면 그 주민을 따라갑니다. 행동이 끝나면 스스로 다음 일을 선택합니다.</p>
    <h3>마음의 상태</h3>
    <div class="moodChoices">${MOODS.map(m=>`<button class="action" aria-pressed="${m.id===v.mood}" data-mood="${m.id}" data-act="mood:${p.id}:${m.id}">${esc(m.name)}</button>`).join('')}</div>
    <p id="mindDetail"></p><small>게임 속 감정과 증상을 단순화한 설정입니다. 실제 의학적 진단과는 다릅니다.</small>
    <h3>최근 기억</h3><div id="earlierMoments"${past?'':' hidden'}>${past}</div><div id="memories">${recentHistory(p,decisionThought)}</div>`
}
export function syncLife(w,p,care){
  if(!p||p.diedAt!=null)return
  if($('#soulNow')){
    $('#soulNow').innerHTML=living(w,p,care)
    const homeButton=$('.dailyLinks [data-act^="home:"]')
    if(homeButton)homeButton.dataset.act='home:'+p.homeId
  }
  if(!$('#soulDetails'))return
  const v=lifeView(w,p)
  const ageLine=p.age+'세 · '+(v.home?.name||'야영지')
  const basic=$('.profile.intimate small')
  if(basic.textContent!==ageLine)basic.textContent=ageLine
  const training=$('#apprentice'),note=apprenticeship(w,p)
  training.hidden=!note
  if(training.cached!==note){training.innerHTML=note;training.cached=note}
  const little=p.age<3,early=$('#earlyYears')
  $('#routineTitle').textContent=little?'아이 돌보기':'하루에 개입하기'
  $('#orderHelp').hidden=little
  early.hidden=!little
  if(little){
    const remaining=Math.max(1,Math.ceil(p.bornAt+(p.age+1)*YEAR-w.time))
    const milestone=['첫돌','두 돌','세 살 · 노래 배우기'][p.age]
    const guardian=v.carerId&&getPerson(w,v.carerId)
    const date=val(milestone+'까지','1배속 기준 '+remaining+'초')
    const help=guardian?button('witness:'+guardian.id,esc(guardian.name)+' · 돌보는 사람 보기 '+svg('chev'),'tiny'):''
    const html=date+help
    if(early.cached!==html){early.innerHTML=html;early.cached=html}
  }
  $('.orderChoices').classList.toggle('young',little)
  $('.orderChoices').classList.toggle('school',p.age>=3&&p.age<16)
  const {now,past,hasDecision,decisionThought}=intentions(w,p)
  $('#soulDetails').innerHTML=story(w,p,care,decisionThought)
  syncIntentions($('#intentions'),now)
  syncIntentions($('#earlierMoments'),past)
  const motive=$('#motive'),html=insight(w,p,care,hasDecision)
  if(motive&&motive.html!==html){motive.innerHTML=html;motive.html=html}
  const current=$('#crush')?.value
  const list=courtOptions(w,p),picker=$('#pairChoice')
  const key=JSON.stringify([p.age>=18,...list.map(q=>[q.id,q.name,q.age])])
  if(picker.dataset.pairs!==key&&(!$('#crush')||document.activeElement!==$('#crush'))){
    picker.dataset.pairs=key
    const target=Number(current)||p.partnerId||p.crushId
    picker.innerHTML=list.length?`<label class="row"><span>마음을 전할 사람</span><select id="crush">${list.map(q=>'<option value="'+q.id+'" '+(q.id===target?'selected':'')+'>'+esc(q.name)+' · '+q.age+'세</option>').join('')}</select></label>`:p.age>=18?'<p>지금 마음을 전할 수 있는 상대가 없습니다.</p>':''
  }
  for(const m of document.querySelectorAll('[data-mood]'))m.setAttribute('aria-pressed',m.dataset.mood===v.mood)
  $('#mindDetail').textContent=MOODS.find(m=>m.id===v.mood)?.desc||''
  for(const o of document.querySelectorAll('[data-order]')){
    const order=o.dataset.order
    o.hidden=p.age<16&&!['care','rest'].includes(order)&&(little||order!=='sing')
    if(order==='care'||order==='rest')o.querySelector('span').textContent=little?
      (order==='rest'?'낮잠 재우기':v.admitted?'회복 돕기':'돌봄 부탁하기'):names[order]
    const building=order==='build'&&(p.activity==='build'||v.home?.level>=5||
      v.home?.progress>=.98&&w.people.some(q=>q.homeId===p.homeId&&q.activity==='build'))
    o.disabled=building||(v.admitted&&order!=='care')||(order==='court'&&!$('#crush'))||(p.age<16&&['work','farm','build','ritual'].includes(order))||(p.age<3&&order==='sing')
    o.classList.toggle('activeOrder',order===v.activity||(order==='farm'&&['harvest','tend','forage','sow'].includes(v.activity)))
  }
  $('#memories').innerHTML=recentHistory(p,decisionThought)
}
