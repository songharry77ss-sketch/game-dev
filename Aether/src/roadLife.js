import {agency,pending,applyAnswer,validInsights} from './agency.js'
import {roadStory} from './roadStories.js'

import {titles,topics,subjects,activePlan,inclination,replyTo,decision,feasible} from './choices.js'
import {consequence,fireside,overhear} from './experience.js'
import {say} from './voices.js'

const cap=n=>Math.max(0,Math.min(100,n))
const participant=(s,p)=>s&&(s.a===p.id||s.b===p.id)
export const occupied=(w,p)=>!!participant(w.road?.active,p)
const free=(w,p)=>p&&p.age>=18&&!p.ordered&&!p.talkId&&!p.companionId&&!p.visitId&&!p.treatId&&
  p.stunnedUntil<=w.time&&p.admittedUntil<=w.time&&(p.activity==='work'||p.activity==='social')
const pair=(row,a,b)=>(row.a===a&&row.b===b)||(row.b===a&&row.a===b)

function invite(w,people,road){
  const candidates=[...people.values()].filter(a=>free(w,a.p)&&!activePlan(a.p)&&!a.careSeat&&!a.pupil&&
    !a.strike&&!a.admiring&&a.p.activityUntil>w.time&&a.p.energy>8&&a.p.hunger<86&&
    w.people.includes(a.p)&&a.x>42&&a.x<1544&&a.y>48&&a.y<940)
  let best=Infinity,pick
  for(let i=0;i<candidates.length;i++)for(let j=0;j<i;j++){
    const a=candidates[i],b=candidates[j]
    const dist=Math.hypot(a.x-b.x,(a.y-b.y)*1.4)
    if(dist>360)continue
    const prev=road.pairs.find(r=>pair(r,a.id,b.id))
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2
    const center=Math.hypot(x-790,y-465)
    if(!road.serial&&w.era===0&&w.time<12&&dist<=165&&Math.hypot(x-784,y-506)<165){
      const score=dist+center*.21-500
      if(score<best){
        pick={a:a.x<=b.x?a.id:b.id,b:a.x<=b.x?b.id:a.id,x,y,since:w.time,at:null}
        best=score
      }
      continue
    }
    const recent=road.pairs.slice(0,2).some(r=>participant(r,a)||participant(r,b))
    for(const [left,right] of [[a,b],[b,a]]){
      const intent=inclination(w,left.p,right.p)
      if(!intent||dist>210&&!intent.thread||prev&&w.time-prev.at<(intent.thread?23:38))continue
      const score=dist*.21+center*.03+(recent&&!intent.thread?23:0)-intent.score*1.25
      if(score>=best)continue
      pick={a:left.id,b:right.id,x,y,since:w.time,at:null,side:left.x<=right.x?-1:1,dynamic:true}
      best=score
    }
  }
  if(pick){
    // The first pair steps to the near edge of the hearth; both seats
    // remain outside its stones even while the camera follows the pair.
    if(!pick.dynamic){
      if(agency(w)){pick.dynamic=true;pick.side=-1}
      pick.x=784
      pick.y=506
    }
    road.active=pick
  }
  else road.next=w.time+2
}

function speak(w,s,a,b,i){
  const p=i%2?b:a,q=i%2?a:b
  const sourceName=s.sourceId?(w.people.find(r=>r.id===s.sourceId)||w.dead.find(r=>r.id===s.sourceId))?.name:''
  s.lines[i]=say(w,p,q,i,{...s,sourceName,recent:[...s.lines.filter(Boolean).reverse(),...w.road.recent||[],...p.experience?.recent||[]]})
}
function start(w,s,a,b){
  const intent=inclination(w,a,b)
  if(!intent)return false
  const {topic,thread}=intent
  Object.assign(s,{at:w.time,id:topic,topic,title:titles[topic],effect:'cheer',lines:['','','',''],
    subject:subjects[w.era]||subjects[0],variation:(Math.imul(a.id,374761393)^Math.imul(b.id,668265263)^w.time)>>>0,
    root:thread?.root??w.time,depth:thread?.depth??0,oldTopic:thread?.topic??null,sourceId:thread?.source??null})
  if(applyAnswer(w,s,a,b,0)){
    s.id=s.topic;s.title=titles[s.topic]
  }else speak(w,s,a,b,0)
  return true
}

function unfold(w,s,a,b){
  const age=w.time-s.at
  if(age>=3&&!s.lines[1]){
    s.reply=replyTo(w,a,b,s.topic)
    if(!applyAnswer(w,s,a,b,1))speak(w,s,a,b,1)
    if(s.reply==='snap')s.effect='argue'
  }
  if(age>=6){
    if(!s.lines[2])applyAnswer(w,s,a,b,2)
    const decisionNow=s.outcome||decision(w,a,b,s.topic,s.reply)
    s.outcome=feasible(w,a,b,s.topic,decisionNow)
    s.effect=s.outcome==='clash'?'argue':s.outcome==='peace'?'reconcile':s.outcome==='agree'?
      ({meal:'share',shelter:'help',craft:'wonder'})[s.topic]||'cheer':'cheer'
    if(!s.lines[2])speak(w,s,a,b,2)
    if(age>=9&&!s.lines[3]&&!applyAnswer(w,s,a,b,3))speak(w,s,a,b,3)
  }
}
function finish(w,s,a,b,log,remember){
  const both=fn=>{fn(a);fn(b)}
  let outcome
  if(s.dynamic)outcome=consequence(w,s,a,b)
  else if(s.effect==='share'&&w.food>=1){
    w.food--
    both(p=>{p.hunger=cap(p.hunger-14)})
    outcome='한 끼를 나눴습니다. 식량 −1 · 허기 −14'
  }else if(s.effect==='help'){
    w.wood+=2
    outcome='둘이 나무를 날랐습니다. 목재 +2'
  }else if(s.effect==='wonder'){
    w.knowledge+=2;w.totalKnowledge+=2
    outcome='작은 발견을 마을에 전했습니다. 지식 +2'
  }else if(s.effect==='argue'){
    both(p=>{p.happiness=cap(p.happiness-4);p.stress=cap(p.stress+5)})
    outcome='말다툼 끝에 돌아섰습니다. 행복 −4'
  }else if(s.effect==='reconcile'){
    both(p=>{p.happiness=cap(p.happiness+8);p.stress=cap(p.stress-10)})
    outcome='지난 다툼을 풀었습니다. 행복 +8'
  }else{
    both(p=>{p.happiness=cap(p.happiness+4);p.stress=cap(p.stress-4)})
    outcome='서로를 북돋웠습니다. 행복 +4'
  }
  if(!s.dynamic&&s.id==='ember')fireside(w,a,b,s)
  s.result=outcome
  const text=s.title+' · '+outcome
  remember(w,a,b.name+' 곁에서 겪은 일 · '+text)
  remember(w,b,a.name+' 곁에서 겪은 일 · '+text)
  log(w,'talk',a.name+'·'+b.name+'  '+text,a.id)
  const road=w.road
  road.recent=[...s.lines.slice().reverse(),...road.recent||[]].slice(0,40)
  road.pairs=road.pairs.filter(r=>!pair(r,a.id,b.id))
  road.pairs.unshift({a:a.id,b:b.id,at:w.time,id:s.id,conflict:s.effect==='argue'||s.topic==='grudge'&&s.outcome!=='peace',...(s.dynamic?{root:s.root,depth:s.depth,outcome:s.outcome}:{})})
  road.pairs.length=Math.min(18,road.pairs.length)
  road.serial++
}

// The first line only starts once both walkers are physically present.
// An interrupted encounter has no rewards. Four lines and a short result
// remain visible long enough for the camera to catch up.
export function roadside(w,people,log,remember){
  if(!people&&!w.road?.active)return
  const road=w.road??={serial:0,next:2,pairs:[],active:null}
  const s=road.active
  if(!s){
    if(people&&w.time>=road.next)invite(w,people,road)
    return
  }
  const a=w.people.find(p=>p.id===s.a),b=w.people.find(p=>p.id===s.b)
  const end=delay=>{road.active=null;road.next=w.time+delay}
  if(!free(w,a)||!free(w,b))return end(2)
  const ready=id=>{
    const q=people?.get(id)
    return q?.trip?.encounter===s.since&&q.action==='talk'&&!q.pivot&&Math.hypot(q.x-s.x,q.y-s.y)<35
  }
  if(s.at==null){
    if(!people||w.time-s.since>24)return end(1)
    if(!ready(a.id)||!ready(b.id))return
    if(s.dynamic){
      if(pending(w,s,0))return
      if(!start(w,s,a,b))return end(2)
    }else Object.assign(s,roadStory(w,a,b,0,null),{at:w.time})
  }else if(people&&(!ready(a.id)||!ready(b.id))){
    // A reload or era change can require a short approach to a new seat.
    if(w.time-s.at<16&&w.time-s.since<50){s.at++;return}
    return end(2)
  }
  if(s.dynamic&&!s.result){
    // Hold the current beat briefly, without blocking the rest of the island.
    const next=s.lines.findIndex(line=>!line)
    if(people&&next>0&&w.time===s.at+3*next&&pending(w,s,next)){s.at++;return}
    unfold(w,s,a,b)
  }
  if(!s.result&&w.time>=s.at+12){
    finish(w,s,a,b,log,remember)
    const mind=agency(w)
    if(mind&&overhear(w,people,s,a,b,remember,log))mind.next=Math.min(mind.next,w.time)
  }
  if(w.time>=s.at+15)end(4+(road.serial%3))
}

export function roadsideLine(w,a,other){
  const s=w.road?.active
  if(!s||s.at==null||!other||a.action!=='talk'||other.action!=='talk'||!pair(s,a.id,other.id))return
  const beat=Math.floor((w.time-s.at)/3)
  if(beat<0||beat>=4)return
  return a.id===(beat%2?s.b:s.a)?{line:s.lines[beat]}:{listen:true}
}

// These fields are optional in older saves. Never load arbitrary objects
// as actor IDs, positions, dialogue lists or economic effects.
export function validRoad(w){
  const road=w.road
  if(road===undefined)return true
  const int=n=>Number.isSafeInteger(n)&&n>=0
  const person=id=>int(id)&&id>0&&id<w.nextId
  const text=x=>typeof x==='string'&&x.length<=80
  const duo=s=>s&&person(s.a)&&person(s.b)&&s.a!==s.b
  if(!road||!int(road.next)||!int(road.serial)||!Array.isArray(road.pairs)||road.pairs.length>18||
    !road.pairs.every(r=>duo(r)&&int(r.at)&&r.at<=w.time&&text(r.id)&&typeof r.conflict==='boolean'))return false
  if(road.recent!==undefined&&(!Array.isArray(road.recent)||road.recent.length>40||!road.recent.every(text)))return false
  const s=road.active
  if(s===null)return true
  if(!duo(s)||!Number.isFinite(s.x)||!Number.isFinite(s.y)||s.x<42||s.x>1544||s.y<48||s.y>940||
    !int(s.since)||s.since>w.time)return false
  if(!validInsights(s))return false
  if(s.dynamic!==undefined&&(s.dynamic!==true||![-1,1].includes(s.side)))return false
  if(s.at===null)return !s.lines&&!s.result&&!s.reply&&!s.outcome&&s.depth===undefined
  if(s.dynamic){
    const age=w.time-s.at
    if(!topics.includes(s.topic)||s.id!==s.topic||!text(s.subject)||!int(s.variation)||!int(s.root)||s.root>s.at||
      !int(s.depth)||s.depth>3||s.oldTopic!==null&&!topics.includes(s.oldTopic)||s.sourceId!==null&&!person(s.sourceId)||
      (age>=3?!['yes','no','snap','later'].includes(s.reply):s.reply!==undefined)||
      (age>=6?!['agree','promise','refuse','clash','peace','compromise'].includes(s.outcome):s.outcome!==undefined)||
      !Array.isArray(s.lines)||s.lines.some((line,i)=>!!line!==(age>=i*3))||!!s.result!==(age>=12))return false
  }
  return int(s.at)&&s.at>=s.since&&s.at<=w.time&&text(s.id)&&text(s.title)&&
    Array.isArray(s.lines)&&s.lines.length===4&&s.lines.every(text)&&
    ['share','cheer','help','wonder','argue','reconcile'].includes(s.effect)&&
    (s.result===undefined||text(s.result))
}
