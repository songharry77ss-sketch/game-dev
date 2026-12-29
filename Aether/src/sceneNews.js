import {ERAS} from './sim.js'
import {missingTimber} from './minds.js'
import {advisedBuild,wardVisitor} from './bonds.js'

function discharge(w,p,e){
  if(e?.type!=='care'||e.personId!==p.id||typeof e.text!=='string')return
  const health=/에서 퇴원했습니다\. 건강 (100|[1-9]?\d)$/u.exec(e.text)
  if(!health||!p.history?.some(n=>n?.year===e.year&&typeof n.text==='string'&&
    n.text.endsWith(health[0])&&e.text.endsWith(' · '+n.text)))return
  // The care log also records departures and research. Use the paired
  // arrival ledger, bounded by this admission, for the follow button.
  const last=w.logs.find(n=>n?.personId===p.id&&n.time<e.time&&
    (n.type==='bolt'||n.type==='care'&&typeof n.text==='string'&&n.text.includes('에서 퇴원했습니다. 건강 ')))
  const visitor=last?.type==='bolt'&&typeof last.text==='string'&&last.text.endsWith('에 입원했습니다.')&&wardVisitor(w,p.id,last.time,e.time)
  return {kind:'discharge',key:'discharge:'+p.id+':'+e.time,time:e.time,
    ...(visitor?{visitorId:visitor.id}:{}),title:p.name+' 퇴원',
    detail:'건강 '+health[1]+(p.mood==='trauma'?' · 마음은 회복 중':'')}
}

// Only the first few steps outside. A new order, shock, or conversation
// has priority. Reopening the lens reads the same moment from the save.
export function homewardThought(w,p){
  const elapsed=w.time-p.activityStart
  if(!(elapsed>=0&&elapsed<3)||p.activity!=='work'||p.ordered||p.mood!=='trauma'||p.age<6||
    p.stunnedUntil>w.time||p.griefUntil>w.time||p.hunger>=80||p.health<40)return
  const event=w.logs?.find(e=>e?.time===p.activityStart&&e.personId===p.id&&e.type==='care'&&typeof e.text==='string'&&e.text.includes('에서 퇴원했습니다. 건강 '))
  const leave=discharge(w,p,event)
  if(!leave)return
  const visitor=leave.visitorId&&w.people.find(q=>q.id===leave.visitorId)
  return visitor?'아직 떨려. '+visitor.name+' 얼굴 한 번 더 보고 싶다.':'바깥 공기다. 아직 손끝이 떨려.'
}

// The log contains both village facilities and private homes. A facility
// has no builder ID. Read only the fixed numeric suffix of a house entry,
// never a resident's name (which can contain spaces or separators).
function completion(w,viewer,e){
  const mine=e.personId===viewer.id
  if(!mine&&e.personId!==viewer.partnerId)return
  const builder=mine?viewer:w.people.find(p=>p?.id===e.personId)
  if(!builder||builder.bornAt>e.time)return
  const match=/ ([1-5])단계 완공 · 목재 −(4|8|12|16|20)$/u.exec(e.text)
  if(!match)return
  const level=Number(match[1]),wood=Number(match[2])
  if(wood!==4*level)return
  const h=w.homes?.[builder.homeId-1]
  const sameHouse=h&&h.level>=level&&e.text===builder.name+' · '+h.name+match[0]
  if(!mine){
    // A new spouse must not inherit a project finished before they moved in.
    if(!sameHouse||builder.partnerId!==viewer.id||builder.homeId!==viewer.homeId)return
  }else if(!sameHouse){
    // A later move or rename can change today's door sign. The builder's
    // dated memory and the ledger retain the same original wording.
    if(!builder.history?.some(n=>n?.year===e.year&&typeof n.text==='string'&&
      n.text.endsWith('의 집'+match[0])&&e.text.endsWith(' · '+n.text)))return
  }
  // Solo builders also get the bonus. A baby born afterwards did not.
  const family=sameHouse&&w.people.some(p=>p&&p.id!==builder.id&&p.homeId===h.id&&p.bornAt<e.time)
  const adviser=mine&&advisedBuild(w,e)?.adviser
  return {kind:'upgrade',key:'upgrade:'+builder.id+':'+level+':'+e.time,time:e.time,
    ...(adviser&&adviser.diedAt==null?{adviserId:adviser.id}:{}),
    title:'집 '+level+'단계 완공',detail:'목재 −'+wood+(family?' · 가족 행복 최대 +8':' · 행복 최대 +8')}
}

function birth(w,viewer,e){
  if(!viewer.children?.includes(e.personId))return
  const resident=id=>w.people.find(p=>p?.id===id)??w.dead?.find(p=>p?.id===id)
  const baby=resident(e.personId)
  // First birthdays and immigration use the same log type as births.
  if(!baby||baby.bornAt!==e.time||!Array.isArray(baby.parents)||baby.parents.length!==2||!baby.parents.includes(viewer.id))return
  const [a,b]=baby.parents.map(resident)
  if(!a||!b||a===b||!a.name||!b.name||!baby.name||!a.children?.includes(baby.id)||!b.children?.includes(baby.id))return
  return {kind:'birth',key:'birth:'+baby.id,babyId:baby.id,time:e.time,
    title:baby.name+' 탄생',detail:a.name+' · '+b.name}
}

// Another household can use the remaining timber on the very same tick.
// In that case no shortage was visible before this ordered shift ended.
function loggedStall(w,viewer,e){
  if(e.personId!==viewer.id||viewer.activityStart!==e.time)return
  const note='목재가 모자라 집 짓기를 잠시 멈췄습니다.'
  if(e.text!==viewer.name+' · '+note&&!(e.text.endsWith(' · '+note)&&
    viewer.history?.some(n=>n?.year===e.year&&n.text===note)))return
  const h=w.homes?.[viewer.homeId-1]
  if(!h||h.id!==viewer.homeId||h.level>=5||!(h.progress>=.98))return
  const cost=4+4*h.level
  if(!Number.isFinite(w.wood)||w.wood>=cost||
    w.people.some(p=>p?.homeId===h.id&&p.activity==='build'&&p.activityUntil>w.time))return
  return {kind:'stall',key:'stall:'+h.id+':'+e.time,time:e.time,
    title:'집 짓기 잠시 멈춤',detail:'공정 '+Math.round(100*h.progress)+'% · 목재 '+Math.floor(w.wood)+'/'+cost}
}

// Read-only. A caller can move its cursor to w.time after each batch,
// including frames where several simulation seconds elapsed at once.
export function sceneNews(w,person,after=0){
  if(!Number.isFinite(w?.time)||!Array.isArray(w.logs)||!Array.isArray(w.people)||
    !Number.isSafeInteger(person?.id)||typeof after!=='number'||!(after<w.time))return []
  const viewer=w.people.find(p=>p?.id===person.id)
  if(!viewer||viewer.diedAt!=null)return []
  const events=new Map()
  // Reverse newest-first insertion order before the stable chronological sort.
  for(let i=w.logs.length-1;i>=0;i--){
    const e=w.logs[i]
    if(!Number.isFinite(e?.time)||e.time<=after||e.time>w.time||e.time<viewer.bornAt||typeof e.text!=='string')continue
    let item
    if(e.type==='era'&&e.personId==null){
      const age=ERAS.find((a,j)=>j>0&&j<=w.era&&e.text===a.name+'에 진입했습니다. '+a.tech)
      if(age)item={kind:'era',key:'era:'+age.id,time:e.time,title:age.name,detail:age.perks}
    }else if(e.type==='upgrade'&&e.personId!=null)item=completion(w,viewer,e)
    else if(e.type==='life')item=birth(w,viewer,e)
    else if(e.type==='care')item=discharge(w,viewer,e)
    else if(e.type==='event')item=loggedStall(w,viewer,e)
    if(item&&!events.has(item.key))events.set(item.key,item)
  }
  return [...events.values()].sort((a,b)=>a.time-b.time)
}

// A stalled autonomous shift isn't always logged. Remember only a shortage
// the viewer saw, then follow the whole household until its last shift ends.
// This cursor belongs to the camera, never the world or its save.
export function watchBuild(w,person,project=null){
  const clear={project:null,item:null}
  if(!Number.isFinite(w?.time)||!Number.isFinite(w.wood)||!Array.isArray(w.people)||
    !person||(!project&&person.activity!=='build'))return clear
  const viewer=w.people.find(p=>p?.id===person.id)
  const h=w.homes?.[viewer?.homeId-1]
  if(!viewer||viewer.diedAt!=null||!h||h.id!==viewer.homeId||h.level>=5)return clear
  if(project&&(project.viewerId!==viewer.id||project.homeId!==h.id||project.level!==h.level))project=null
  const cost=project?.cost??missingTimber(w,viewer)
  if(!cost||w.wood>=cost)return clear

  // A shock pushes the deadline back one tick at a time. A second builder
  // can also keep going after the resident on camera is back at work.
  const crew=w.people.filter(p=>p?.homeId===h.id&&p.activity==='build'&&p.activityUntil>w.time)
  if(crew.length){
    const until=Math.max(...crew.map(p=>p.activityUntil))
    const last=crew.filter(p=>p.activityUntil===until).map(p=>p.id)
    return {project:{viewerId:viewer.id,homeId:h.id,level:h.level,cost,until,last},item:null}
  }

  // A cancelled shift or admission is not a failed attempt to finish.
  if(!project||w.time<project.until||!(h.progress>=.98))return clear
  const time=project.until
  const ended=w.people.some(p=>p?.homeId===h.id&&project.last.includes(p.id)&&
    p.activityStart===time&&!p.ordered&&p.admittedUntil<=time&&p.stunnedUntil<=time)
  if(!ended)return clear
  return {project:null,item:{kind:'stall',key:'stall:'+h.id+':'+time,time,
    title:'집 짓기 잠시 멈춤',detail:'공정 '+Math.round(100*h.progress)+'% · 목재 '+Math.floor(w.wood)+'/'+cost}}
}
