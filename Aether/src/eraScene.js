import {eraJobs,fieldWork} from './sim.js'

// A scene change offers a place or a person. Following the link never
// spends faith, assigns a job or interrupts a resident's decision.
const trades=[null,'farmer','woodcutter','farmer','healer','priest','scholar','woodcutter','healer','scholar']
const ready=(w,p)=>p?.age>=16&&p.diedAt==null&&!(p.admittedUntil>w.time||p.stunnedUntil>w.time)

// Keep a featured resident stable while the clock runs. If that person
// stops practising the trade, retire the old invitation without retargeting.
export function eraInviteValid(w,act){
  const [kind,id]=act.split(':')
  if(kind==='plot')return w.era===1&&w.homes[+id-1]?.id===+id&&w.people.some(p=>p.homeId===+id&&ready(w,p))
  const p=w.people.find(a=>a.id===+id)
  return kind==='witness'&&w.era>=2&&ready(w,p)&&p.job===trades[w.era]
}

export function eraScene(w){
  const trade=trades[w.era]
  if(!trade)return
  if(w.era===1){
    const housed=p=>w.homes[p.homeId-1]?.id===p.homeId
    const residents=w.people.filter(p=>ready(w,p)&&housed(p))
    const farmer=residents.find(p=>fieldWork(w,p)==='sow')||
      residents.find(p=>p.job==='farmer'&&!p.ordered&&!p.companionId&&!p.talkId&&!p.visitId&&!p.treatId&&
        (p.activity==='work'||p.activity==='rest'))||residents.find(p=>p.job==='farmer')||residents[0]
    if(farmer)return {act:'plot:'+farmer.homeId,label:'가족의 밭 보기',home:farmer.homeId}
    return
  }
  const workers=w.people.filter(p=>ready(w,p)&&p.job===trade)
  const person=workers.find(p=>p.activity==='work')||workers[0]
  const role=eraJobs(w).find(job=>job.id===trade)
  if(!person||!role)return
  const name=person.name.length<=4?' '+person.name:''
  return {act:'witness:'+person.id,label:role.name+name+' 보기',resident:person.id}
}
