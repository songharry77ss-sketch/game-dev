// Residents compare what they need against what this particular neighbour
// has done before. Reading a decision never consumes the simulation RNG.
export const subjects=['돌날','씨앗','청동 거울','바퀴','해시계','물레방아','증기 기관','전구','태양 전지','별빛']
export const titles={meal:'오늘 끼니',shelter:'일손 하나',song:'같이 부를 노래',craft:'작은 실험',care:'잠시 내 곁에',ritual:'함께 비는 밤',grudge:'못다 한 말',thanks:'이번엔 내 차례',pass:'이어진 온기'}
export const topics=Object.keys(titles)
export const clamp=(x,min=0,max=100)=>Math.min(max,Math.max(min,x))
export const activePlan=p=>p.experience?.plan
const house=(w,p)=>w.homes[p.homeId-1]
export const canBuild=(w,p)=>{
  const h=house(w,p)
  return h&&h.level<5&&w.wood>=4+4*h.level&&!w.people.some(q=>q.homeId===p.homeId&&q.activity==='build')
}
export const kin=(a,b)=>a.partnerId===b.id||a.parents?.includes(b.id)||b.parents?.includes(a.id)
export function feeling(p,id,time){
  let trust=0
  for(const m of p.experience?.memories||[]){
    if(m.id===id)trust+=m.feeling*2**(-Math.max(0,time-m.at)/220)
  }
  return clamp(trust,-8,8)
}
const link=(p,id)=>p.links?.find(l=>l.id===id)
export function affinity(w,p,q){
  const known=link(p,q.id)
  return feeling(p,q.id,w.time)+(kin(p,q)?1.6:0)+(known?Math.min(2.5,known.affinity/30):0)
}
const giftTask=(p,t)=>t==='meal'&&p.job==='farmer'||t==='shelter'&&p.job==='woodcutter'||t==='craft'&&p.job==='scholar'||t==='care'&&p.job==='healer'||t==='ritual'&&p.job==='priest'
const fondOf=(p,t)=>p.trait==='diligent'&&['shelter','meal'].includes(t)||p.trait==='kind'&&['care','pass','thanks','grudge','song'].includes(t)||p.trait==='brave'&&['craft','shelter'].includes(t)||p.trait==='devout'&&t==='ritual'||p.trait==='curious'&&t==='craft'
const danger=p=>p.energy<20||p.health<42||p.hunger>=80
const missing=(w,p)=>p.griefUntil>w.time||p.mood==='low'
const worn=p=>p.stress>59||p.energy<34||p.health<65
export function inclination(w,p,q){
  const h=house(w,p),care=missing(w,p)||worn(p)
  const trust=affinity(w,p,q)
  const friend=affinity(w,q,p)
  const list=p.experience?.memories||[]
  const recall=list.find(m=>m.id===q.id)
  const last=w.road?.pairs||[]
  const open=p.experience?.thread
  const available=open&&open.after<=w.time&&open.until>w.time&&open.depth<4
  const partner=available&&open.target===q.id
  const family=p.priority==='family'
  const low=w.food<3*w.people.length
  let best=null
  const offer=(topic,value,thread)=>{
    const old=list.find(m=>m.topic===topic)
    const repeated=old&&w.time-old.at<100?20:0
    const recent=last.slice(0,4).findIndex(r=>r.id===topic)
    const score=value+(giftTask(q,topic)?10:0)+(fondOf(q,topic)?6:0)+
      (kin(p,q)&&family?9:0)+trust*2+friend-
      (thread?0:repeated+(recent>=0?26-5*recent:0))
    if(!best||score>best.score)best={topic,score,thread:thread||null}
  }
  if(partner&&open.kind==='promise'){
    if(open.topic!=='shelter'||canBuild(w,p))offer(open.topic,86,open)
  }
  if(partner&&open.kind==='grudge'){
    const softened=w.time-open.at
    if(p.trait==='kind'||p.trait==='devout'||softened>65||kin(p,q))
      offer('grudge',77+Math.min(18,softened/8),open)
  }
  if(partner&&open.kind==='thanks')offer('thanks',72+(worn(q)?16:0),open)
  if(available&&open.kind==='pass'&&!partner&&q.id!==open.source){
    offer('pass',55+(worn(q)||q.hunger>=54?24:0)+(p.trait==='kind'?9:0),open)
  }
  if(!best&&recall?.feeling<0&&w.time-recall.at<48&&!kin(p,q))return null
  if(!best&&trust< -3&&p.trait!=='kind'&&w.time-(recall?.at||0)<110)return null
  // A hungry speaker can change plans, even if they set out to make amends.
  offer('meal',8+Math.max(0,p.hunger-28)*1.29+(low?21:0)+(family?8:0))
  if(canBuild(w,p))offer('shelter',(h.level===0?22:6)+h.progress*15+(p.trait==='diligent'?22:0)+(family?19:0)+(p.children?.length?5:0))
  offer('care',care?51+(missing(w,p)?24:0)+(q.trait==='kind'?9:0):p.stress*.46)
  offer('song',8+(p.trait==='kind'?22:0)+(q.stress>34?19:0)+(p.happiness>78?6:0)+(p.priority==='rest'?16:0))
  offer('craft',7+(p.trait==='curious'?34:0)+(p.trait==='brave'?21:0)+(p.priority==='wisdom'?20:0)+(p.job==='scholar'?10:0))
  if(w.food>=6)offer('ritual',4+(p.trait==='devout'?36:0)+(p.priority==='faith'?25:0)+(p.blessedUntil>w.time?14:0)+(w.faith<50?13:0))
  return best
}

// Actions chosen by the listener, then the speaker, on different ticks.
// Conditions can change between a request, a reply and a commitment.
export function replyTo(w,a,b,t){
  const trust=affinity(w,b,a)
  const strain=b.stress*.37+Math.max(0,54-b.energy)*.73+Math.max(0,b.hunger-52)*.58+Math.max(0,70-b.health)*.55
  const cares=b.trait==='kind'&&['meal','care','grudge','pass'].includes(t)
  const generous=t==='thanks'||t==='pass'
  const score=18+trust*6+(fondOf(b,t)?15:0)+(giftTask(b,t)?12:0)+(cares?12:0)+
    (b.trait==='kind'?10:0)+(b.trait==='diligent'&&t==='shelter'?12:0)+
    (b.trait==='brave'&&t==='grudge'?-14:0)+(generous?14:0)+
    (b.priority==='family'&&!kin(a,b)&&!generous?-14:0)+(danger(a)?11:0)-strain
  if(t==='shelter'&&!canBuild(w,a)||t==='ritual'&&w.food<6)return 'later'
  if(t==='meal'&&w.food<1)return b.trait==='brave'?'no':'later'
  // Conflicting needs matter even in a prosperous village. A famished
  // worker has a smaller margin for a stranger's request than a friend's.
  const cornered=b.hunger>=60||b.energy<32||w.food<w.people.length*1.5&&b.priority==='family'
  const expensive=t==='ritual'||t==='shelter'||t==='song'||t==='craft'
  if(cornered&&trust<1.5&&(expensive||t==='meal'&&b.hunger>=59)&&
    (b.trait==='brave'||b.trait==='diligent'||b.priority==='family')&&!fondOf(b,t))return 'snap'
  if((b.stress>=71||trust< -2.5)&&b.trait!=='kind'&&score<5)return 'snap'
  if(danger(b)&&!generous)return cares||trust>1?'later':'no'
  if(score>=12||t==='grudge'&&score>=6)return 'yes'
  if(score>=0||trust>1.5||b.trait==='devout')return 'later'
  return 'no'
}

export function decision(w,a,b,topic,reply){
  const trust=affinity(w,a,b)
  const forgiving=a.trait==='kind'||a.trait==='devout'||trust>=2.5
  const angry=a.stress>58||a.trait==='brave'||trust< -1||a.hunger>=58||a.energy<33||fondOf(a,topic)&&trust<1
  if(reply==='yes'){
    if(topic==='grudge')return 'peace'
    if((worn(b)&&a.trait==='kind'||danger(a)||danger(b))&&!['meal','pass','thanks','care'].includes(topic))return 'compromise'
    return 'agree'
  }
  if(reply==='snap')return !forgiving&&angry?'clash':worn(b)?'compromise':'refuse'
  if(reply==='later')return a.trait==='diligent'||forgiving||trust>0?'promise':worn(a)?'compromise':'refuse'
  if(!forgiving&&angry&&(a.stress>37||a.hunger>66&&b.hunger>52))return 'clash'
  return forgiving&&worn(b)?'compromise':'refuse'
}
export function feasible(w,a,b,topic,outcome){
  if(outcome!=='agree')return outcome
  if(topic==='ritual'&&w.food<6||topic==='meal'&&w.food<1||topic==='shelter'&&!canBuild(w,a))return 'promise'
  if((a.health<33||b.health<33)&&!['pass','thanks','meal','care'].includes(topic))return 'compromise'
  return outcome
}
