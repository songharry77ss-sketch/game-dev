import {advance,answerPrayer,createWorld,nursery,pendingPrayer,prayerReply} from './sim.js'

const decision=14, ending=162
// Only worlds opened by this story can be advanced here. Neither the replay
// nor the record of the choice needs a field in a player's save.
const choices=new WeakMap()

export function createIan(){
  const w=createWorld(228)
  choices.set(w,null)
  return w
}

export function advanceIan(w,seconds){
  if(!choices.has(w)||!Number.isFinite(seconds)||seconds<=0)return w
  const limit=choices.get(w)?ending:decision
  if(w.time<limit)advance(w,Math.min(seconds,limit-w.time))
  return w
}

export function answerIan(w,route){
  if(choices.get(w)!==null||w.time!==decision||!['grant','trial'].includes(route))return {ok:false}
  const person=pendingPrayer(w)?.person
  if(person?.name!=='이안')return {ok:false}
  const {food,faith}=w,{happiness}=person
  const result=answerPrayer(w,person.id,route)
  if(result.ok){
    choices.set(w,{
      route,reply:prayerReply(w,person)?.line??'',
      foodDelta:w.food-food,faithDelta:w.faith-faith,happinessDelta:person.happiness-happiness
    })
  }
  return result
}

export function ianFamily(w){
  const choice=choices.get(w)
  if(!choice||w.time!==ending)return null
  const child=w.people.find(p=>p.name==='지유'&&p.bornAt>decision)
  if(!child)return null
  const parents=w.people.filter(p=>child.parents.includes(p.id))
  const mother=parents.find(p=>p.sex==='여'),father=parents.find(p=>p.sex==='남')
  const carerId=nursery(w).get(child.id)
  const caregiver=w.people.find(p=>p.id===carerId)
  if(!mother||!father||!caregiver)return null
  return {...choice,era:w.era,child,mother,father,caregiver,birthAt:child.bornAt}
}
