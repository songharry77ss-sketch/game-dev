import {activePlan,canBuild} from './choices.js'
import {occupied} from './roadLife.js'
import {nursery} from './sim.js'

const labels={
  forage:'열매 따기',sow:'씨 뿌리기',tend:'작물 돌보기',harvest:'곡식 거두기',
  build:'집 짓기',sing:'노래 부르기',rest:'집에서 쉬기',ritual:'제의 올리기',care:'돌봄 받기'
}
const farm=['forage','sow','tend','harvest']
const matches=(task,action)=>typeof task==='string'&&Object.hasOwn(labels,action)&&
  (farm.includes(action)?task==='farm':task===action)
const other=(w,p,id)=>Number.isSafeInteger(id)&&id>0&&id!==p.id&&w.people.find(q=>q.id===id&&q.diedAt==null&&q.health>0)
const intention=t=>typeof t==='string'&&t===t.trim()&&t.length>=3&&t.length<=40&&
  /[가-힣]/.test(t)&&/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 .,!?…“”‘’"'·~()-]+$/.test(t)

// The model may return many ticks after an invitation. Re-read social
// commitments, nursery seats and supplies before changing any schedule.
export function personalOptions(w,p){
  if(!p||!w.people.includes(p)||p.diedAt!=null||p.age<18||p.health<47||p.energy<19||p.hunger>=68||
    !['work','social'].includes(p.activity)||p.activityUntil<=w.time||p.ordered||p.reverie||
    p.stunnedUntil>w.time||p.admittedUntil>w.time||occupied(w,p)||activePlan(p)||
    p.lesson||p.visitId||p.companionId||p.treatId||p.talkId||w.talk?.a===p.id||w.talk?.b===p.id||
    w.people.some(q=>q.lesson?.[0]===p.id||q.treatId===p.id)||[...nursery(w).values()].includes(p.id))return []
  const h=w.homes[p.homeId-1]
  if(!h?.plot)return []
  const low=w.food<2*w.people.length
  const stressed=p.stress>=48||p.mood!=='steady'||p.griefUntil>w.time
  const scores={
    sing:18+(p.trait==='kind'?22:0)+(p.trait==='curious'?10:0),
    rest:10+(p.energy<40?55:0)+(stressed?18:0)+(p.priority==='rest'?20:0),
    care:4+(p.health<68?60:0)+(stressed?38:0)
  }
  // A family shares one plot. Foragers can search independently before
  // farming exists. Later, reserve only the operation currently required.
  const field=({wild:'sow',fallow:'sow',seed:'tend',green:'tend',ripe:'harvest'})[h.plot.stage]
  if(!w.era||field&&!w.people.some(q=>q.homeId===p.homeId&&q.activity===field)){
    scores.farm=20+(low?72:0)+(p.job==='farmer'?15:0)+(p.priority==='family'?15:0)+
      (field==='harvest'?25:0)+(p.trait==='brave'?10:0)
  }
  if(canBuild(w,p))scores.build=12+(p.trait==='diligent'?28:0)+(p.job==='woodcutter'?16:0)+
    (h.level===0?15:0)+Math.round(h.progress*14)
  if(w.food>=6)scores.ritual=6+(p.trait==='devout'?45:0)+(p.job==='priest'?14:0)+
    (p.priority==='faith'?18:0)-(low?40:0)
  return Object.keys(scores).sort((a,b)=>scores[b]-scores[a])
}

export function launchReverie(w,p,decision,begin,farmTask,log,remember){
  if(!decision||!personalOptions(w,p).includes(decision.task))return false
  const {task,thought,target}=decision
  if(!intention(thought)||target!==0&&!other(w,p,target))return false
  const action=task==='farm'?farmTask(w,w.homes[p.homeId-1]):task
  if(!matches(task,action))return false
  begin(w,p,action)
  const label=labels[action]
  p.reverie={at:w.time,until:p.activityUntil,task,label,thought,target}
  remember(w,p,thought)
  log(w,'event',p.name+' · '+label+' “'+thought+'”',p.id)
  return true
}

// A neighbour can die on the walk. Their ID remains a valid part of the
// original thought, but a follow-up can be addressed only to the living.
function validRecord(w,p,r){
  return !!r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===6&&
    p.diedAt==null&&p.age>=18&&!p.ordered&&matches(r.task,p.activity)&&labels[p.activity]===r.label&&
    Number.isFinite(r.at)&&r.at>=0&&r.at<=w.time&&r.at===p.activityStart&&
    Number.isSafeInteger(r.until)&&r.until>r.at&&r.until===p.activityUntil&&intention(r.thought)&&
    Number.isSafeInteger(r.target)&&r.target>=0&&r.target!==p.id&&r.target<w.nextId
}
export function validReverie(w,p){
  const r=p.reverie
  return r===undefined||validRecord(w,p,r)&&r.until>w.time
}

// The normal activity handler owns all rewards. A completed action can
// motivate a later invitation, never consent or a reward for the neighbour.
const invitations={
  forage:['meal','찾아낸 열매를 같이 먹자고 해야지.'],
  harvest:['meal','이번에 거둔 곡식으로 한 끼 나누고 싶어.'],
  build:['song','집을 다 지었으니 함께 노래하고 싶어.'],
  sing:['song','다음엔 둘이서 화음을 맞춰 봐야지.'],
  ritual:['ritual','다음엔 함께 소원을 빌자고 해야지.']
}
export function fulfillReverie(w,p,log,remember,completed){
  const r=p.reverie
  if(!r||w.time<r.until)return false
  delete p.reverie
  if(!validRecord(w,p,r)||p.stunnedUntil>w.time||p.admittedUntil>w.time||w.time!==r.until)return false
  const action=p.activity
  // A fallback prayer consumes no offering and a blocked build can end
  // without a new level. Only trust an explicit outcome for these cases.
  const ok=completed??(action==='sing'||action==='forage'||action==='rest'||action==='care'||
    w.logs.some(row=>row.time===w.time&&row.personId===p.id&&
      (action==='build'&&row.type==='upgrade'||action==='harvest'&&row.type==='harvest')))
  if(!ok||!invitations[action]||p.experience?.thread?.until>w.time)return false
  const q=other(w,p,r.target)
  if(!q||q.age<18)return false
  const [topic,thought]=invitations[action]
  const mind=p.experience??={memories:[],plan:null,thread:null,recent:[]}
  const seen=mind.memories.find(m=>m.id===q.id&&m.seen&&m.at<=r.at&&r.at-m.at<=24&&m.depth<3)
  mind.thread={kind:'promise',target:q.id,source:q.id,topic,root:seen?.root??Math.floor(r.at),depth:seen?seen.depth+1:1,
    at:w.time,after:w.time+22,until:w.time+300}
  const note=q.name+'에게 · '+thought
  remember(w,p,note)
  log(w,'talk',p.name+' → '+note,p.id)
  return true
}
