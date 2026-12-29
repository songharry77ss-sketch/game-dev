import {advance,cast,lifeView,mindView} from './sim.js'

export const horizon=15
// Each future starts at precisely the same instant, including the world's RNG.
// Nothing from either rehearsal is copied into the live island.
export function foretell(source,id,power,portrait){
  if(!['bolt','bless'].includes(power))return null
  const w=typeof structuredClone==='function'?structuredClone(source):JSON.parse(JSON.stringify(source))
  const subject=w.people.find(p=>p.id===id)
  if(!subject)return null
  const before=w.faith
  const result=cast(w,power,id)
  if(!result.ok)return {power,locked:result.message}
  const cost=Math.round(before-w.faith)
  const admitted=subject.admittedUntil>w.time
  const start=w.time
  let visitor=''
  for(let t=0;t<horizon;t++){
    advance(w,1)
    if(!visitor)visitor=w.people.find(p=>p.visitId===id)?.name||''
  }
  const p=w.people.find(q=>q.id===id)
  if(!p)return {power,cost,dead:true,health:0,status:'사망',line:subject.diedAt===start?'벼락이 떨어진 자리에서 숨을 거뒀습니다.':'끝내 다시 일어서지 못했습니다.',person:subject,era:w.era}
  const life=lifeView(w,p),mind=mindView(w,p)
  const link=p.links?.[0]
  const friend=link&&link.at>start?w.people.find(q=>q.id===link.id):null
  const status=life.admitted?'입원 중':admitted?'퇴원':life.label||mind.goal
  const line=visitor?visitor+' 님이 병문안을 왔습니다.':
    friend?friend.name+' 님과 나눈 이야기 · '+mind.topic:
    life.admitted?life.clinic+'에서 치료를 받고 있습니다.':'“'+mind.thought+'”'
  // A builder, bereaved farmer or parent needs the projected world
  // to determine their expression. Keep only the result for the portrait.
  return {power,cost,health:Math.round(p.health),status,line,visitor,person:p,era:w.era,time:w.time,
    ...(portrait&&{expression:portrait(p,w)})}
}
