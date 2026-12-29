import {occupied} from './roadLife.js'

export const arrived=(a,code)=>!!a&&a.trip?.code===code&&a.trip.left===0&&!a.pivot
const durationTasks=new Set(['build','forage','sow','tend','harvest','care','eat','rest','ritual','sing'])
const gap=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.y-b.y):Infinity

// Keep shared appointments on one clock. Moving its start and end together
// preserves conversation beats and the treatment and discharge invariants.
function postpone(p,a){
  if(a?.trip?.start===p.activityStart)a.trip.start++
  p.activityStart++
}
export function appointments(w,walkers,cancel){
  if(!walkers){
    // During offline catch-up, an already started conversation still
    // occupies both speakers. Their old work must not expire mid-reply.
    if(w.road?.active)for(const p of w.people)if(occupied(w,p))p.activityUntil++
    return
  }
  const byId=id=>walkers.get(id)
  for(const p of w.people){
    const a=byId(p.id)
    if(p.activity==='hospital'&&!arrived(a,'hospital')){
      p.activityUntil++
      p.admittedUntil=p.activityUntil
      p.stunnedUntil=Math.max(p.stunnedUntil,p.admittedUntil)
      for(const q of w.people){
        if(q.visitId===p.id)q.activityUntil=p.admittedUntil
        if(q.treatId===p.id)q.activityUntil=Math.min(Math.ceil(q.activityStart+10),p.admittedUntil)
      }
    }
  }
  for(const p of w.people){
    const a=byId(p.id)
    const code=p.activity
    if(occupied(w,p)&&(code==='work'||code==='social')){
      p.activityUntil++
      continue
    }
    if(p.lesson){
      const mentor=byId(p.lesson[0])
      if(!arrived(a,'learn')||!arrived(mentor,'work')||gap(a,mentor)>64){
        p.lesson[2]++
        p.activityUntil++
      }
    }
    if(code==='talk'||code==='court'){
      const otherId=p.talkId||p.companionId
      const b=byId(otherId),q=b?.p
      if(!q||p.id>=q.id||q.activity!==code)continue
      if(w.time-p.activityStart<(code==='court'&&p.ordered?3:5))continue
      if(!arrived(a,code)||!arrived(b,code)||gap(a,b)>65){
        postpone(p,a);postpone(q,b)
        p.activityUntil++;q.activityUntil++
      }
    }else if(code==='treat'||code==='visit'){
      const treating=code==='treat'
      const bed=byId(p.treatId||p.visitId)
      if(!bed||bed.p.activity!=='hospital')continue
      const at=Math.ceil(p.activityStart+(treating?4:3))
      if(w.time!==at||arrived(a,code)&&arrived(bed,'hospital')&&gap(a,bed)<55)continue
      if(treating&&bed.p.admittedUntil<=at+1){
        cancel(w,p,'work')
        continue
      }
      postpone(p,a)
      if(treating)p.activityUntil=Math.min(Math.ceil(p.activityStart+10),bed.p.admittedUntil)
    }
  }
}

// A trip is not part of the task's labour budget. Keep the original
// start stamp for remembered promises (e.g. building on a friend's advice).
export function travelling(w,p,walkers){
  if(!walkers||p.age<3||!durationTasks.has(p.activity)&&!(p.activity==='work'&&p.experience?.plan?.started!=null))return false
  const actor=walkers.get(p.id)
  if(!actor||actor.careSeat)return false
  return !arrived(actor,p.activity)||actor.trip.start!==p.activityStart
}
export function proximity(walkers,a,b){
  return walkers?Math.min(1000,gap(walkers.get(a.id),walkers.get(b.id))):0
}
