import {advance,cast,createWorld,getPerson,lifeView,mindView,research} from './sim.js'
import {sharedStory} from './bonds.js'

const mir=10, danwoo=13, arin=6
const strike=17, decision=18, project=36, finish=299
// Only the branch's world runs the simulation. Observations belong to the
// temporary scene, never to the save file or to a world opened by the player.
const runs=new WeakMap()
const family=()=>({courtAt:null,marryAt:null,partnerId:null,partnerName:null,
  childAt:null,childId:null,childName:null})

export function createMir(){
  const w=createWorld(277)
  runs.set(w,{mir:family(),danwoo:family(),story:{
    route:null,hitAt:null,talkAt:null,admittedAt:null,deathAt:null,dischargeAt:null,
    visitorStartAt:null,visitorAt:null,visitorId:null,visitorName:null,
    researchAt:null,researchGain:null,healerId:null,healerName:null,careAt:null,
    thanksAt:null,promiseAt:null,griefAt:null,griefUntil:null,griefThought:null,
    griefMemory:null,griefReason:null,afterGriefThought:null
  }})
  return w
}

function observeFamily(w,p,f){
  if(p.activity==='court'&&p.companionId)f.courtAt??=w.time
  if(p.partnerId&&!f.partnerId){
    const partner=getPerson(w,p.partnerId)
    if(partner?.partnerId===p.id){
      f.marryAt=w.time
      f.partnerId=partner.id
      f.partnerName=partner.name
    }
  }
  if(p.children.length&&!f.childId){
    const child=getPerson(w,p.children[0])
    if(child?.parents.includes(p.id)){
      f.childAt=child.bornAt
      f.childId=child.id
      f.childName=child.name
    }
  }
}

// A trip to the clinic and a visit that actually reached the patient are
// distinct. Use the recorded bond for the friend and the live bedside flag
// for the healer. A shortened hospital stay must not create either memory.
function observe(w,run){
  const s=run.story, p=getPerson(w,mir), friend=getPerson(w,danwoo)
  observeFamily(w,p,run.mir)
  observeFamily(w,friend,run.danwoo)
  if(p.diedAt!=null)s.deathAt=p.diedAt
  else if(p.activity==='hospital')s.admittedAt??=p.activityStart
  else if(s.admittedAt!=null)s.dischargeAt??=w.time
  if(friend.visitId===mir && s.visitorStartAt==null){
    s.visitorStartAt=friend.activityStart
    s.visitorId=friend.id
    s.visitorName=friend.name
  }
  if(s.healerId && s.careAt==null){
    const healer=getPerson(w,s.healerId)
    if(healer.treatId===mir&&lifeView(w,healer).atBedside)s.careAt=w.time
  }
  for(const event of sharedStory(w,mir,danwoo)){
    if(event.at!==w.time)continue
    if(event.kind==='talk')s.talkAt??=event.at
    if(event.kind==='visit')s.visitorAt??=event.at
    if(event.kind==='thanks')s.thanksAt??=event.at
    if(event.kind==='promise')s.promiseAt??=event.at
  }
  if(friend.griefId===mir&&friend.missingFriend){
    if(s.griefAt==null){
      const view=mindView(w,friend)
      s.griefAt=w.time
      s.griefThought=view.thought
      s.griefMemory=view.memory
      s.griefReason=view.reason
    }
  }else if(s.griefAt!=null&&s.griefUntil==null){
    s.griefUntil=w.time
    s.afterGriefThought=mindView(w,friend).thought
  }
}

export function chooseMir(w,key){
  const run=runs.get(w)
  if(!run||w.time!==decision||run.story.route)return {ok:false,message:'선택할 수 있는 순간이 아닙니다.'}
  if(!['bless','care','bolt'].includes(key))return {ok:false,message:'미르의 운명을 선택해 주세요.'}
  const result=key==='care'?{ok:true,message:'미르를 이웃에게 맡깁니다.'}:cast(w,key,mir)
  if(result.ok){
    run.story.route=key
    observe(w,run)
  }
  return result
}

function step(w,run){
  advance(w,Math.floor(w.time)+1-w.time)
  const s=run.story
  if(w.time===strike&&cast(w,'bolt',mir).ok)s.hitAt=w.time
  if(w.time===project&&s.route==='care'){
    const before=getPerson(w,mir).health
    const result=research(w,0,arin)
    if(result.ok&&result.lead.targetId===mir){
      s.researchAt=w.time
      s.researchGain=getPerson(w,mir).health-before
      s.healerId=result.lead.id
      s.healerName=result.lead.name
    }
  }
  observe(w,run)
}

export function advanceMir(w,dt){
  const run=runs.get(w)
  if(!run||!Number.isFinite(dt)||dt<=0)return w
  const raw=Math.min(run.story.route?finish:decision,w.time+dt)
  const target=Math.abs(raw-Math.round(raw))<1e-9?Math.round(raw):raw
  while(Math.floor(w.time)<Math.floor(target))step(w,run)
  if(target>w.time)advance(w,target-w.time)
  return w
}

export function mirResult(w){
  const run=runs.get(w)
  if(!run)return null
  const d=run.danwoo
  return {...run.story,...run.mir,at:w.time,health:getPerson(w,mir).health,
    births:w.births,deaths:w.deaths,population:w.people.length,
    danwooCourtAt:d.courtAt,danwooMarryAt:d.marryAt,danwooPartnerId:d.partnerId,
    danwooPartnerName:d.partnerName,danwooChildAt:d.childAt,danwooChildId:d.childId,danwooChildName:d.childName}
}
