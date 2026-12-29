import {homePoint} from './settlement.js'
import {nursery,learning} from './sim.js'
import {closest,nextStop,nodes} from './paths.js'
import {scenes} from './epochs.js'
import {skirtFire} from './hearth.js'
import {pace,travelStep} from './walking.js'

// Childcare uses the same assignments as the simulation and never consumes
// its random stream. A home, rather than a road, anchors each young child.
export function arrangeCare(w,people){
  for(const a of people.values()){
    a.careSeat=null
    a.lessonSeat=null
    a.pupil=null
  }
  if(!w?.homes)return
  const roster=nursery(w),places=new Map()
  // Requests change the order in which helpers are assigned, not the
  // layout of the cradles at a shared door.
  for(const [id,helper] of [...roster].sort((a,b)=>b[0]-a[0])){
    const kid=people.get(id)
    if(!kid||kid.p.admittedUntil>w.time)continue
    const address=kid.p.homeId||1
    const house=homePoint(w,address)
    // Several households can share one physical door in a denser era.
    const n=places.get(house.i)??0
    places.set(house.i,n+1)
    const x=house.x+9+(n%2)*44-(n>1?24:0),y=house.y+14+Math.floor(n/2)*31
    const adult=people.get(helper)
    const watched=adult?.action==='tendBaby'&&adult.caringFor===id&&
      Math.hypot(adult.x-x,adult.y-y)<36
    kid.careSeat={x,y,other:adult?.id||0,child:true,watched}
    if(adult)adult.careSeat={x:x-18,y:y-9,other:kid.id,child:false}
  }
  // Walk to the work site rather than chasing the mentor along a road.
  for(const [id,mentorId] of learning(w)){
    const kid=people.get(id),adult=people.get(mentorId)
    if(!kid||!adult||kid.careSeat||adult.careSeat||!adult.trip)continue
    const site=adult.trip.goal
    const side=site.x>1030?-1:site.x<540?1:mentorId%2?1:-1
    kid.lessonSeat={x:site.x+side*37,y:site.y+7,other:mentorId,face:[site.x,site.y+16]}
    adult.pupil=id
  }
}
const exchanges={
  healer:[['여긴 왜 맥이 뛰어요?','네 손목도 짚어 볼래?','어, 나도 똑같이 뛰어요!'],['아픈 사람한테 뭘 먼저 해요?','어디가 아픈지 먼저 들어야지.','그럼 내가 옆에 앉아 줄래요.']],
  scholar:[['그림자가 아까보다 짧아졌어요.','해가 어디에 있나 봐.','아하, 머리 위에 있구나!'],['별도 길을 알려 줘요?','저 별은 늘 같은 쪽에 뜨지.','밤에도 집을 찾을 수 있겠다!']],
  farmer:[['새들은 어떻게 열매를 찾아요?','이 가지 끝을 잘 봐.','아하, 빨갛게 익었네!'],['이 작은 씨앗이 자라요?','내일 다시 와서 보자.','내일은 더 일찍 올래요.']],
  woodcutter:[['이 나무는 몇 살이에요?','잘린 자리에 동그라미가 보이지?','나보다 나이가 많아요!'],['나무마다 냄새가 달라요.','눈 감고도 알아보겠어?','응, 이건 어제 그 나무예요!']],
  priest:[['나도 빌면 들을까요?','어떤 소원을 빌고 싶은데?','우리 식구 다 같이 웃는 거요.'],['왜 눈을 감고 있어요?','가장 보고 싶은 얼굴을 떠올려 봐.','나도 한 번 해 볼래요.']]
}
export function lessonDialogue(w,a,b){
  const kid=a.lessonSeat?a:b,mentor=kid===a?b:a
  if(kid.action!=='learn'||kid.lessonSeat?.other!==mentor.id||mentor.action==='walk')return null
  const start=Math.max(kid.atLesson??w.time,mentor.atLesson??w.time)
  const slot=Math.floor((w.time-start)/1.74)
  if(slot<0||slot>2)return null
  const group=exchanges[mentor.p.job]||exchanges.scholar
  const turn=(kid.id+Math.floor(kid.p.activityStart||0))%2
  const lines=!w.era&&mentor.p.job==='scholar'?
    (turn?['여길 두드리면 돼요?','잘 봐. 돌에도 결이 있어.','아하, 그 줄을 따라갔구나!']:['왜 이 돌만 골라요?','깨진 자리를 봐. 뭐가 보여?','와, 칼날처럼 얇아요!']):
    group[mentor.p.job==='farmer'&&!w.era?0:turn]
  return (a===kid)===(slot!==1)?{line:lines[slot]}:{listen:true}
}
const depth=Math.sin(43*Math.PI/180)
const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/depth)

// The road home is independent of how often a helper changes. Only the
// final few steps are private to the household. Never move a shared node.
function childTrip(a,w,out=false){
  const {x,y}=a.careSeat
  const span=a.p.age===1?9:14
  const goal={x:x+(out?span:0),y},stops=[]
  if(distance(a,goal)>116){
    let node=closest(a.x,a.y).node
    const dest=closest(x,y).node
    if(distance(a,node)>12)stops.push(node)
    while(node!==dest&&stops.length<nodes.length){
      node=nextStop(node,dest)
      if(!node)break
      stops.push(node)
    }
  }else if(out||a.atHome!=null&&a.x>x+span*.8){
    stops.push({x:x+span*.5,y:y+span*.23})
  }
  stops.push(goal)
  if(w.era<2)skirtFire(a,stops,scenes[w.era]?.fire)
  let left=0
  for(let i=0;i<stops.length;i++)left+=distance(i?stops[i-1]:a,stops[i])
  return {code:'nursery',stops,index:0,left,goal,out,era:w.era,doorX:x,doorY:y,x:a.x,y:a.y}
}

export function stayAtHome(a,w,dt,motion=dt){
  const seat=a.careSeat,p=a.p,baby=p.age===0
  const clock=dt>0?Math.max(0,motion):0
  // A freshly created actor's spawn node is a placeholder. A restored
  // location, a drop, or a hospital bed is a real starting point.
  const newborn=baby&&w.time-p.bornAt<1
  if(!a.seen&&!a.restored&&!a.trip&&!(a.scared>0)&&a.action==='idle'&&
      (newborn||a.node&&dt===0&&p.bornAt!=null)){
    a.x=seat.x;a.y=seat.y
  }
  a.seen=true
  a.to=null;a.chat=0;a.scared=0
  a.frame+=clock
  const practice=!baby&&seat.other&&seat.watched!==false&&!p.ordered&&
    p.activity!=='eat'&&p.activity!=='care'&&!(p.stunnedUntil>w.time)
  let trip=a.trip
  if(trip?.code!=='nursery'||trip.era!==w.era||trip.doorX!==seat.x||trip.doorY!==seat.y||
      distance(a,trip)>.001){
    a.atHome=null
    trip=a.trip=childTrip(a,w)
  }else if(trip.out&&!practice){
    trip=a.trip=childTrip(a,w)
  }else if(!trip.left&&practice&&clock>0){
    trip.wait-=clock
    if(trip.wait<=0)trip=a.trip=childTrip(a,w,!trip.out)
  }
  if(trip.left>0){
    // A swaddled infant stays in the cradle pose during transport. Keep
    // the carrier's velocity separate since feet() resets resting actors.
    if(baby){
      trip.speed??=pace({id:p.id,age:30},w.era,a.y,'rest')
      a.velocity=trip.carrySpeed||0
    }else if(clock>0||trip.speed==null)trip.speed=pace(p,w.era,a.y)
    let remaining=clock>0?travelStep(a,trip,w,dt,clock):0
    if(baby)trip.carrySpeed=a.velocity
    while(trip.index<trip.stops.length){
      const next=trip.stops[trip.index],d=distance(a,next)
      if(d>0&&!baby)a.dir={x:(next.x-a.x)/d,y:(next.y-a.y)/d}
      if(d>remaining+1e-7){
        a.x+=(next.x-a.x)*remaining/d
        a.y+=(next.y-a.y)*remaining/d
        break
      }
      a.x=next.x;a.y=next.y
      if(next.adj)a.node=next
      remaining=Math.max(0,remaining-d)
      trip.index++
    }
    trip.x=a.x;trip.y=a.y
    if(trip.index===trip.stops.length)trip.left=0
  }
  if(trip.left>0){
    if(baby)a.dir='down'
    a.action=baby?'cradle':'walk'
    a.activity=a.atHome==null?'집으로 돌아가는 중':'집 앞에서 걸음마 중'
    return
  }
  a.atHome??=w.time
  trip.wait??=trip.out?.89:1.24
  a.dir=baby?'down':seat.other?{x:-1,y:.37}:'down'
  a.action=baby?'cradle':practice?'idle':'rest'
  a.activity=baby?'요람에서 쉬는 중':practice?'집 앞에서 노는 중':'집에서 쉬는 중'
}
// Only a caregiver already at the cradle can be heard. Use a vocative
// ending for Korean names, otherwise leave the original name intact.
function callName(name){
  const last=name.charCodeAt(name.length-1)-44032
  return name+(last>=0&&last<11172?(last%28?'아':'야'):'')
}
export function nurseryDialogue(w,a,b){
  const young=a.careSeat?.child?a:b,older=a===young?b:a
  if(!young?.careSeat?.child||older?.action!=='tendBaby'||young.careSeat.other!==older.id)return null
  const age=young.p.age,name=callName(young.p.name)
  if(young.trip?.code==='nursery'&&young.atHome==null||
      Math.hypot(older.x-young.x,older.y-young.y)>36)return null
  const elapsed=w.time-Math.max(older.atCradle??w.time,young.atHome??0)
  if(elapsed<0)return null
  const slot=Math.floor(elapsed/2.45)
  if(slot>=4)return null
  if(young.p.activity==='eat'||young.p.activity==='care'){
    const line=young.p.activity==='eat'?'한 입씩 천천히 먹자.':'토닥토닥, 이젠 괜찮아.'
    return a===older&&slot===0?{line}:{listen:true}
  }
  let label
  if(!age){
    label=[name+', 여기 있어.',null,'손이 이렇게 작구나.',null][slot]
    if(a===older&&label)return {line:label}
    return {listen:true}
  }
  const line=[name+', 천천히 와도 돼.',age===1?'응!':'나 혼자 할래.','그래, 넘어지면 잡아 줄게.',age===1?'또!':'한 번 더!'][slot]
  return (a===older)===(slot%2===0)?{line}:{listen:true}
}
