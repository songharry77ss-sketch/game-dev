import {fieldWork,powerCost} from './sim.js'

// The action belongs to a specific shift, including its start time. A held
// pointer must never spend faith on a later sowing or after a camera cut.
export function sowingRain(w,p){
  if(!p||p.activity!=='sow'||p.activityUntil<=w.time||w.rainUntil>w.time||fieldWork(w,p)!=='sow')return
  const price=powerCost(w,'rain')
  return {act:'sowRain:'+p.id+':'+p.activityStart+':'+p.homeId,price,canPay:w.faith>=price}
}
export function rainTarget(w,map,act){
  if(!map.observing||!map.focus)return
  const actor=map.people.get(map.focus)
  const offer=sowingRain(w,actor?.p)
  if(!offer?.canPay||offer.act!==act||!w.people.includes(actor.p))return
  return {x:actor.x,y:actor.y-15}
}

// Only connect two households that were already sowing at the instant
// of this shower. No extra save state or random draw for the invitation.
export function rainPeer(w,p){
  if(!p||p.activity!=='sow'||w.rainUntil<=w.time||fieldWork(w,p)!=='sow')return
  const event=w.logs.find(l=>l.type==='rain')
  if(!event?.personId||p.activityStart>event.time||p.activityUntil<=w.time)return
  // Leave the player as much time as possible to see the other response.
  let pick
  for(const q of w.people){
    if(q.activity!=='sow'||q.homeId===p.homeId||q.activityStart>event.time||
       q.activityUntil<=w.time||p.id!==event.personId&&q.id!==event.personId)continue
    if((!pick||q.activityUntil>pick.activityUntil)&&fieldWork(w,q)==='sow')pick=q
  }
  return pick
}
