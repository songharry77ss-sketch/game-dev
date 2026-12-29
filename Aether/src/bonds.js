// Chronological rows [time, kind, actor, other, optional topic or child].
// These numeric codes are save data. Append new codes rather than reordering.
const kinds=['talk','visit','court','love','marry','thanks','promise','kept','birth','death']
const labels=['이웃의 대화','병문안','만남','마음 나누기','한 가족','고마움','약속','약속을 지킨 날','새 생명','이별']
const topics=['home','repair','meal','forage','sow','crops','harvest','ease','loss','rest','hymn','song','craft']
const subjects=['첫 보금자리','집수리','끼니','열매를 찾을 곳','씨 뿌리기','밭의 물길','수확','속마음','그리운 사람','휴식','제의','함께 부를 노래','새로운 발견']
const limit=320
// Match a completed arrival to this stay. Leaving home, or visiting the
// same patient during an earlier stay, never counts as being at this bed.
export function wardVisitor(w,patientId,start,end){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||!Array.isArray(w.bonds))return
  const arrival=w.bonds.find(row=>row?.[3]===patientId&&kinds[row[1]]==='visit'&&row[0]>start&&row[0]<=end)
  if(arrival&&arrival[2]!==patientId)return w.people.find(p=>p?.id===arrival[2]&&p.diedAt==null&&p.bornAt<=arrival[0])
}
const person=(w,id)=>w.people.find(p=>p.id===id)??w.dead.find(p=>p.id===id)
const particle=(name,pair)=>name+pair[(name.charCodeAt(name.length-1)-0xac00)%28?0:1]
const both=(row,a,b)=>row[2]===a&&row[3]===b||row[2]===b&&row[3]===a

export function recordBond(w,kind,a,b,detail){
  const rows=w.bonds??=[]
  const row=[w.time,kinds.indexOf(kind),a.id,b.id]
  if(kind==='talk')row.push(topics.indexOf(detail))
  if(kind==='birth')row.push(detail)
  rows.push(row)
  if(rows.length>limit)rows.shift()
}

export function validBonds(w){
  if(w.bonds===undefined)return true
  if(!Array.isArray(w.bonds)||w.bonds.length>limit)return false
  const residents=new Map([...w.people,...w.dead].map(p=>[p.id,p]))
  const id=n=>Number.isSafeInteger(n)&&n>0&&n<w.nextId
  let previous=0
  for(const row of w.bonds){
    if(!Array.isArray(row))return false
    const [at,index,a,b,extra]=row
    if(!Number.isFinite(at)||at<previous||at>w.time||!Number.isInteger(index)||!kinds[index]||
      !id(a)||!id(b)||a===b)return false
    const kind=kinds[index],actor=residents.get(a),other=residents.get(b)
    // A very old participant may already have left the ancestry archive.
    if(actor?.diedAt<at||other?.diedAt<at||actor?.bornAt>at||other?.bornAt>at)return false
    if(kind==='death'&&actor&&actor.diedAt!==at)return false
    if(row.length!==(kind==='talk'||kind==='birth'?5:4))return false
    if(kind==='talk'&&(!Number.isInteger(extra)||!subjects[extra]))return false
    if(kind==='birth'){
      if(!id(extra)||extra===a||extra===b)return false
      const child=residents.get(extra)
      if(child&&(child.bornAt!==at||!child.parents.includes(a)||!child.parents.includes(b)))return false
    }
    previous=at
  }
  return true
}

function entry(w,[at,index,actor,other,extra]){
  const kind=kinds[index],a=person(w,actor)?.name??'한 주민',b=person(w,other)?.name??'이웃'
  const who=particle(a,'이가'),to=particle(b,'을를')
  let text
  switch(kind){
    case 'talk': text=subjects[extra]+'에 대해 이야기를 나눴습니다.';break
    case 'visit': text=who+' 입원한 '+b+'의 곁을 지켰습니다.';break
    case 'court': text=who+' '+particle(b,'과와')+' 함께 시간을 보내기로 했습니다.';break
    case 'love': text='두 사람이 서로에게 마음을 전했습니다.';break
    case 'marry': text=at===0?'두 사람이 가족으로 섬에 정착했습니다.':'서로의 마음을 확인하고 한집에서 살기 시작했습니다.';break
    case 'thanks': text=who+' 병문안을 와 준 '+b+'에게 고마움을 전했습니다.';break
    case 'promise': text=a+'  “다음엔 내가 네 곁을 지킬게.”';break
    case 'kept': text=who+' 약속대로 병상에 누운 '+to+' 찾아가 위로했습니다.';break
    case 'birth': text=particle(a,'과와')+' '+b+' 사이에서 '+particle(person(w,extra)?.name??'아이','이가')+' 태어났습니다.';break
    case 'death': text=who+' 세상을 떠나고 '+particle(b,'은는')+' 함께한 시간을 그리워했습니다.';break
  }
  return {at,kind,label:labels[index],text,...(kind==='birth'?{childId:extra}:{})}
}

// Recent harvests already carry the two IDs and the actual payout. Project
// them into the timeline without adding a second, permanent record to bonds.
export function harvestPair(w,e){
  if(e?.type!=='harvest'||!e.sowerId||e.sowerId===e.personId||
    !Number.isSafeInteger(e.food)||e.food<=0||!Number.isFinite(e.time)||e.time<0||e.time>w.time)return
  const sower=person(w,e.sowerId),reaper=person(w,e.personId)
  // Crops may outlive the sower, but the reaper must be alive on that day.
  if(!sower||!reaper||sower.bornAt>e.time||reaper.bornAt>e.time||
    (reaper.diedAt!=null&&reaper.diedAt<e.time))return
  return {sower,reaper}
}
function* sharedHarvests(w,id){
  for(let i=(w.logs?.length??0)-1;i>=0;i--){
    const e=w.logs[i]
    if(id!==e.sowerId&&id!==e.personId)continue
    const pair=harvestPair(w,e)
    if(!pair)continue
    const {sower,reaper}=pair
    yield {at:e.time,other:id===sower.id?reaper.id:sower.id,sower,reaper,food:e.food}
  }
}

// Attribute an actual completion, never an intention, a late conversation
// or a matching name. Old saves need no backfill.
export function advisedBuild(w,e){
  if(e?.type!=='upgrade'||!Number.isSafeInteger(e.adviserId)||e.adviserId===e.personId||
    !Number.isFinite(e.time)||e.time<0||e.time>w.time||typeof e.text!=='string')return
  const match=/ ([1-5])단계 완공 · 목재 −(4|8|12|16|20)$/u.exec(e.text)
  if(!match||+match[1]*4!==+match[2])return
  const builder=person(w,e.personId),adviser=person(w,e.adviserId)
  if(!builder||!adviser||builder.bornAt>e.time||adviser.bornAt>e.time||
    builder.diedAt!=null&&builder.diedAt<e.time||adviser.diedAt!=null&&adviser.diedAt<e.time)return
  return {builder,adviser,level:+match[1]}
}
function* sharedBuilds(w,id){
  for(let i=(w.logs?.length??0)-1;i>=0;i--){
    const e=w.logs[i]
    if(!e.adviserId||id!==e.adviserId&&id!==e.personId)continue
    const pair=advisedBuild(w,e)
    if(pair)yield {...pair,at:e.time,other:id===e.adviserId?e.personId:e.adviserId}
  }
}

// Retain same-second events in the order they happened. A child's arrival is
// shared by the two parents and also belongs to each parent/child timeline.
export function sharedStory(w,aId,bId){
  if(aId===bId||!person(w,aId)||!person(w,bId))return []
  const story=[]
  for(const row of w.bonds??[]){
    const child=kinds[row[1]]==='birth'&&(
      row[4]===aId&&(row[2]===bId||row[3]===bId)||
      row[4]===bId&&(row[2]===aId||row[3]===aId))
    if(child||both(row,aId,bId))story.push(entry(w,row))
  }
  for(const {at,other,sower,reaper,food} of sharedHarvests(w,aId)){
    if(other!==bId)continue
    const text=particle(sower.name,'이가')+' 심은 곡식을 '+particle(reaper.name,'이가')+' 거뒀습니다. 식량 +'+food
    story.push({at,kind:'harvest',label:'한 밭의 결실',text})
  }
  for(const {at,other,builder,adviser,level} of sharedBuilds(w,aId)){
    if(other!==bId)continue
    const text=particle(builder.name,'이가')+' '+adviser.name+'의 조언을 떠올리며 집을 '+level+'단계까지 지었습니다.'
    story.push({at,kind:'build',label:'집을 마친 날',text})
  }
  return story.sort((a,b)=>a.at-b.at)
}

export function storyPartners(w,aId){
  const p=person(w,aId)
  if(!p)return []
  const known=new Set([...w.people,...w.dead].map(q=>q.id))
  const recent=new Map()
  function add(id,at=-1){
    if(id!==aId&&known.has(id)&&(!recent.has(id)||at>recent.get(id)))recent.set(id,at)
  }
  for(const id of [p.talkId,p.companionId,p.visitId,w.people.find(q=>q.visitId===aId)?.id])add(id,w.time)
  for(let i=(w.bonds?.length??0)-1;i>=0;i--){
    const [at,index,a,b,child]=w.bonds[i]
    if(a===aId||b===aId)add(a===aId?b:a,at)
    if(kinds[index]==='birth'){
      if(child===aId){add(a,at);add(b,at)}
      else if(a===aId||b===aId)add(child,at)
    }
  }
  for(const {at,other} of sharedHarvests(w,aId))add(other,at)
  for(const {at,other} of sharedBuilds(w,aId))add(other,at)
  // Older saves have relationship IDs but no event log. Do not invent dates.
  add(p.partnerId)
  add(p.crushId)
  for(const f of p.links??[])add(f.id,f.keptAt??f.at)
  for(const id of [...(p.friendIds??[]),...p.parents,...p.children])add(id)
  for(const q of w.dead)if(q.partnerId===aId||q.friendIds?.includes(aId))add(q.id,q.diedAt)
  return [...recent.keys()].sort((a,b)=>recent.get(b)-recent.get(a))
}
