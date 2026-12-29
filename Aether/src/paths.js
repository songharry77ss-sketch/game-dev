import {activityPoint,homePoint} from './settlement.js'
import {fieldWork,lifeView} from './sim.js'
import {justBuilt} from './minds.js'
import {skirtFire} from './hearth.js'
import {pace,travelStep,motionTime,feet} from './walking.js'

// The waypoints follow the hand-painted roads. Intermediate points also make
// plausible spawning and landing locations for people dropped by the player.
const roads = [
  // Square, village hall, market and well
  [[818,353],[816,375],[771,383],[711,373],[682,398],[629,410],[582,410],[528,387],[479,368],[457,345]],
  [[816,375],[877,386],[927,396],[968,425],[990,450],[959,475],[914,466],[875,436],[821,399],[771,383]],
  [[629,410],[653,443],[704,454],[738,433],[771,383]],
  [[682,398],[738,433],[821,399],[877,386]],
  [[711,373],[750,353],[779,353],[818,353],[867,353],[902,358],[927,396]],
  [[914,466],[863,488],[809,498],[749,476],[704,454],[672,470]],
  [[863,488],[889,520],[843,531],[809,498],[787,529],[749,502],[672,470],[617,451],[582,438],[582,410]],
  [[959,475],[889,520],[887,570],[923,613],[991,644],[1049,657],[1105,655]],
  [[923,613],[972,602],[1039,609],[1091,618]],
  [[927,396],[950,369],[979,364]],
  [[682,398],[656,379],[641,340],[625,309]],
  // South shore and pier
  [[1049,657],[1098,683],[1136,718],[1180,741],[1225,766]],
  [[1105,655],[1168,634],[1232,610],[1278,578],[1303,529],[1280,475],[1295,442],[1304,406],[1279,376],[1258,355]],
  // Bridge parapet
  [[1295,442],[1355,434],[1399,417],[1455,410],[1514,419],[1556,440]],
  // Barn and fenced pasture
  [[457,345],[427,318],[403,271],[384,253],[358,289],[301,312],[269,367],[219,370],[177,394]],
  [[301,312],[322,267],[357,245],[384,253]],
  [[357,245],[289,228],[210,246],[174,277],[135,320],[110,359],[64,385]],
  [[289,228],[218,216],[154,198],[75,188]],
  [[177,394],[217,439],[261,448],[278,497],[326,533],[372,550],[428,571],[494,569],[523,560]],
  [[372,550],[393,531]],
  [[428,571],[406,601],[381,638],[407,689],[465,717],[561,734],[636,719],[687,742],[712,766],[721,805]],
  [[636,719],[641,692]],
]
export const nodes=[]
const links=[], paths=new Map()
let goals={},houses=[],leisure=[],spawnPoints=[],era=5,fireside=[]
const sq=(x,y)=>x*x+y*y
const pick=items=>items[Math.floor(Math.random()*items.length)]
const jitter=()=>Math.random()*16-8
const tasks={
  farmer:['사냥감을 추적하는 중','씨앗을 뿌리는 중','곡식을 수확하는 중','밭을 돌보는 중','밭을 돌보는 중','밀을 거두는 중','밭을 고르는 중','농기계를 살피는 중','작물을 살피는 중','수직 농장을 관리하는 중'],
  woodcutter:['나뭇가지를 모으는 중','통나무를 깎는 중','장작을 패는 중','목재를 다듬는 중','대들보를 다듬는 중','장작을 패는 중','선체를 조립하는 중','목재를 가공하는 중','수목을 조사하는 중','생체 소재를 합성하는 중'],
  scholar:['돌날을 다듬는 중','토기를 빚는 중','청동을 주조하는 중','철을 두드리는 중','주민들과 토론하는 중','문헌을 옮겨 적는 중','자연을 관찰하는 중','기계를 정비하는 중','자료를 분석하는 중','우주를 탐사하는 중']
}
// Install a connected graph for the current settlement. Interior waypoints
// make every long piece of road accessible for work, births and drag/drop.
export function setRoutes(age,scene={}){
  era=age
  nodes.length=links.length=0
  paths.clear()
  for(const road of scene.roads||roads){
    let prev
    for(const [x,y] of road){
      const start=prev
      const count=start?Math.ceil(Math.hypot(x-start.x,y-start.y)/74):1
      for(let j=1;j<=count;j++){
        const u=j===count?x:Math.round(start.x+(x-start.x)*j/count)
        const v=j===count?y:Math.round(start.y+(y-start.y)*j/count)
        let node=nodes.find(n=>n.x===u&&n.y===v)
        if(!node){node={x:u,y:v,adj:[]};nodes.push(node)}
        if(prev&&!prev.adj.includes(node)){
          prev.adj.push(node);node.adj.push(prev);links.push([prev,node])
        }
        prev=node
      }
    }
  }
  const near=([u,v],n)=>nodes.slice().sort((a,b)=>sq(a.x-u,a.y-v)-sq(b.x-u,b.y-v)).slice(0,n)
  const centers=scene.centers||[[620,607],[163,300],[802,260],[1126,484],[1109,305]]
  const home=(i,n=7)=>near(centers[i],n)
  const plaza=near([790,445],18)
  fireside=age<2?near(scene.fire,12):[]
  houses=[...home(0),...home(4),...home(3)]
  const rim=nodes.filter(n=>n.adj.length===1)
  leisure=[...plaza,...rim,...nodes.filter((_,i)=>i%4===1)]
  goals={
    farmer:[...home(1,10),...near([190,435],6),...plaza],
    woodcutter:[...home(0),...rim,...near([1160,607],7)],
    scholar:[...home(3,9),...plaza,...home(2,4)],
    priest:[...home(2),...plaza],
    healer:[...home(4),...plaza,...home(0,3)]
  }
  // Alternate between the settlement center and outskirts to keep the
  // starting group readable in both portrait and landscape views.
  spawnPoints=[]
  const pool=nodes.slice()
  while(pool.length){
    const i=spawnPoints.length
    let best=-1,index=0
    for(let j=0;j<pool.length;j++){
      const p=pool[j],d=sq((p.x-785)*.8,p.y-455)
      const gap=i?Math.min(...spawnPoints.map(n=>sq(n.x-p.x,(n.y-p.y)*1.5))):1
      const score=gap/(1+d/(i%2?190000:4800))
      if(score>best){best=score;index=j}
    }
    spawnPoints.push(...pool.splice(index,1))
  }
}
setRoutes(5)
export function closest(x,y) {
  let best=Infinity, candidate
  for(const [a,b] of links) {
    const dx=b.x-a.x,dy=b.y-a.y
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/sq(dx,dy)))
    const u=a.x+t*dx, v=a.y+t*dy
    const d=sq(u-x,v-y)
    if(d<best){best=d;candidate={x:u,y:v,node:t<.5?a:b,d:Math.sqrt(d)}}
  }
  return candidate
}
// Shortest paths with Euclidean edge weights, cached per destination.
export function nextStop(src,dest){
  if(!paths.has(dest)){
    const dist=new Map([[dest,0]]), next=new Map(), remaining=new Set(nodes)
    while(remaining.size){
      let cur, min=Infinity
      for(const n of remaining){ if(dist.get(n)<min){cur=n;min=dist.get(n)} }
      if(!cur)break
      remaining.delete(cur)
      for(const n of cur.adj){
        const d=min+Math.hypot(cur.x-n.x,cur.y-n.y)
        if(d<(dist.get(n)??Infinity)){dist.set(n,d);next.set(n,cur)}
      }
    }
    paths.set(dest,next)
  }
  return paths.get(dest).get(src)
}
export function newWalker(p,i,point){
  const n=point?closest(point.x,point.y).node:spawnPoints[i%spawnPoints.length]
  return {id:p.id,p,x:point?.x??n.x+jitter(),y:point?.y??n.y+jitter(),node:n,
    to:null,action:'idle',dir:'down',wait:0.4+Math.random()*2.5,frame:Math.random()*6,scared:0}
}
// Keep shoulders separate on busy paths without pushing a walker off its
// route. The temporary offsets are removed before the next navigation step.
export function separate(list,h,dt){
  const gap=h*.74
  for(const a of list){
    a.laneX=a.x;a.laneY=a.y
    a.x+=(a.shiftX||0)*Math.exp(-dt*4)
    a.y+=(a.shiftY||0)*Math.exp(-dt*4)
  }
  for(let i=0;i<list.length;i++){
    const a=list[i]
    for(let j=i+1;j<list.length;j++){
      const b=list[j]
      if(a.p.companionId===b.id||b.p.companionId===a.id||a.p.talkId===b.id||a.pupil===b.id||b.pupil===a.id)continue
      let dx=a.x-b.x,dy=a.y-b.y
      if(Math.abs(dx)>=gap||Math.abs(dy)>=gap)continue
      if(!dx&&!dy)dx=1
      const d=Math.sqrt(dx*dx+dy*dy),push=(gap-d)/d*.46
      if(push<=0)continue
      const stationaryA=a.careSeat?.child||a.action==='tendBaby'||a.action==='hospital'||a.action==='treat'||a.action==='visit'||a.action==='court'||a.action==='talk'
      const stationaryB=b.careSeat?.child||b.action==='tendBaby'||b.action==='hospital'||b.action==='treat'||b.action==='visit'||b.action==='court'||b.action==='talk'
      if(!stationaryA){a.x+=dx*push;a.y+=dy*push}
      if(!stationaryB){b.x-=dx*push;b.y-=dy*push}
    }
  }
  for(const a of list){
    // Sidestep rather than bouncing by half a body width in a single frame.
    const oldX=a.shiftX||0,oldY=a.shiftY||0
    const dx=a.x-a.laneX-oldX,dy=a.y-a.laneY-oldY
    const blend=a.shiftX==null?1:Math.min(1,dt*17/Math.max(.001,Math.hypot(dx,dy*1.33)))
    a.shiftX=oldX+dx*blend;a.shiftY=oldY+dy*blend
    a.x=a.laneX+a.shiftX;a.y=a.laneY+a.shiftY
  }
}
// Families meet at one doorway. Children can also visit the parent they see
// working nearby. At dusk early settlements share their meal by the fire.
function visit(a,t,neighbors){
  const p=a.p,child=p.age<16
  const kin=child?p.parents?.find(id=>neighbors.has(id)):p.partnerId
  const partner=neighbors.get(kin)
  const household=child?(p.parents?.length?Math.min(...p.parents):p.id):Math.min(p.id,kin||p.id)
  const hour=(t+household%7)%120
  if(fireside.length&&hour>71&&hour<92&&a.lastMeal!==Math.floor(t/120)){
    a.lastMeal=Math.floor(t/120)
    return {node:fireside[(household*5+p.id%2)%fireside.length],travel:'모닥불로 향하는 중',stay:'불가에서 식사를 나누는 중',face:[785,452]}
  }
  if(hour>=92&&hour<109){
    const door=houses[(household*7)%houses.length]
    return {node:door,travel:'집으로 돌아가는 중',stay:partner?'가족과 쉬는 중':'집 앞에서 쉬는 중'}
  }
  if(partner&&(child||p.priority==='family')&&Math.random()<(child?.56:.35)){
    return {node:partner.dest||partner.node,travel:'가족을 만나러 가는 중',stay:'가족을 기다리는 중'}
  }
  return null
}
const labels={
  treat:'상처를 살피는 중',
  learn:'곁에서 배우는 중',
  tendBaby:'아이 곁을 지키는 중',
  talk:'이야기를 나누는 중',
  visit:'병상 곁을 지키는 중',
  rest:'집에서 쉬는 중',eat:'식사하는 중',hospital:'입원 치료 중',care:'돌봄을 받는 중',
  sing:'노래하는 중',ritual:'제의를 올리는 중',court:'마음을 나누는 중',
  social:'이웃과 이야기 중',build:'집을 짓는 중',sow:'씨를 뿌리는 중',tend:'작물을 돌보는 중',
  harvest:'수확하는 중',forage:'열매를 따는 중'
}
const walking={
  treat:'병상으로 가는 중',
  learn:'배우러 가는 중',
  talk:'이웃을 만나러 가는 중',
  visit:'가족을 보러 가는 중',
  hospital:'치료소로 가는 중',road:'이웃에게 다가가는 중',rest:'집으로 돌아가는 중',eat:'식사를 하러 가는 중',care:'치료를 받으러 가는 중',
  sing:'노래하러 가는 중',ritual:'제의에 가는 중',court:'만나러 가는 중',
  social:'이웃을 만나러 가는 중',build:'집터로 가는 중',sow:'밭으로 가는 중',
  tend:'밭으로 가는 중',harvest:'밭으로 가는 중',forage:'열매를 찾는 중'
}
const metric=(a,b)=>Math.hypot(a.x-b.x,1.33*(a.y-b.y))
function destination(w,p,scene){
  const goal=p.experience?.plan
  if(goal?.started!=null&&p.activity==='work'){
    if(goal.task==='pray')return activityPoint(w,{...p,activity:'ritual'},scene)
    if(goal.task==='assist'){
      const owner=w.people.find(q=>q.id===goal.target)
      if(owner)return activityPoint(w,{...p,activity:'build',homeId:owner.homeId,id:owner.id%2?2:1},scene)
    }
  }
  if(p.activity==='talk'&&p.talkId){
    // Agree on the same part of the square, without occupying the same
    // patch of earth. Stay out of the actual hearth and the village well.
    const side=p.id===w.talk?.a?-1:1
    const key=Math.floor(p.activityStart/15)%3
    const meeting=w.era===0?[[706,499],[844,514],[707,388]][key]
      :w.era===5?[[750,481],[861,492],[707,457]][key]
      :[[714,478],[863,489],[733,390]][key]
    const {x,y}=w.era===0||w.era===5?{x:meeting[0],y:meeting[1]}:closest(...meeting)
    const spacing=p.age<16?18:22
    return {x:x+side*spacing,y:y+side*2,face:[x-side*spacing,y+17-side*2],action:'talk'}
  }
  if(p.activity==='visit'||p.activity==='treat'){
    const relative=w.people.find(q=>q.id===(p.treatId||p.visitId)&&q.admittedUntil>w.time)
    const bed=relative&&activityPoint(w,relative,scene)
    if(bed&&p.activity==='treat'){
      const h=(w.era<2?55:w.era<=5?50:46)*Math.max(.86,Math.min(1.16,.8+bed.y*.00042))
      const small=relative.age>0&&relative.age<16?(1-(.54+.024*relative.age))*.20:0
      const x=bed.x+h*.47,y=bed.y+h*(.058+small)
      return {x,y,face:[bed.x,y],action:'treat'}
    }
    // Keep the visitor beyond the far side of the bed and face the patient.
    if(bed)return {x:bed.x-24,y:bed.y-12,face:[bed.x-9,bed.y+4],action:'visit'}
  }
  return activityPoint(w,p,scene)
}

export function changeRoads(a){
  // Reconnect to the new roads from the exact spot under the feet.
  a.node=closest(a.x-(a.shiftX||0),a.y-(a.shiftY||0)).node
  a.trip=a.to=a.dest=null
}

// Roads connect the main activity areas. Each lot has a short private path
// from its nearest road, and the last leg ends at the resident's own seat.
function nearbyWork(a,p,origin){
  // Pick a short stretch of road near the current job. Prefer suitable
  // stations, but a gatherer needn't cross the island to start working.
  const places=goals[p.job]||leisure
  const local=places.filter(n=>metric(a,n)<114)
  const options=local.length?local:[origin,...origin.adj]
  const salt=p.id*7+Math.floor(p.activityStart||0)
  return options[salt%options.length]
}

function journey(a,w,scene,code,neighbors){
  const p=a.p
  const seat=code==='tendBaby'?a.careSeat:null
  let target=code==='learn'?{...a.lessonSeat,action:code}:seat?{x:seat.x,y:seat.y,face:[seat.x+18,seat.y+9],action:code}:destination(w,p,scene)
  const resume=a.resumeGoal
  a.resumeGoal=null
  const same=resume?.code===code&&resume.start===p.activityStart
  const encounter=code==='road'?w.road.active:null
  if(encounter){
    const side=(a.id===encounter.a?1:-1)*(encounter.side??-1)
    const {x,y}=encounter
    target={x:x+side*21,y:y+side*3,face:[x-side*21,y+14],action:'talk'}
  }
  const origin=closest(a.x,a.y).node
  const other=neighbors?.get(p.talkId||p.companionId)
  // Agree on the same stretch of road instead of crossing the village
  // twice. The second walker reuses the first one's meeting place.
  if(other&&['court','talk','social'].includes(code)&&target){
    let meet=(same&&resume.meet)||(other.trip?.start===p.activityStart&&other.trip?.code===code&&other.trip.goal.meet)
    if(!meet){
      const mid=closest((a.x+other.x)/2,(a.y+other.y)/2)
      if(!scene?.fire||Math.hypot(mid.x-scene.fire[0],(mid.y-scene.fire[1])*1.6)>105*scene.fire[2])meet={x:mid.x,y:mid.y}
    }
    if(meet){
      const side=a.id<other.id?-1:1,span=code==='talk'?22:14
      target={x:meet.x+span*side,y:meet.y+3*side,action:code,face:[meet.x-span*side,meet.y+12],meet}
    }
  }
  // Carry a portion to a nearby break on long shifts. Close households
  // can still share supper around the hearth or at their own door.
  const packed=code==='eat'&&target&&metric(a,target)>(w.food<3*w.people.length?150:295)
  const nearby=!p.ordered&&(code==='social'&&!other||code==='rest'||packed)
  if(target&&nearby&&(packed||metric(a,target)>180))target=null
  if(same&&(!target&&['work','rest','social'].includes(code)||code==='eat'&&resume.roadside))
    target={x:resume.x,y:resume.y,face:[resume.x,resume.y+17],action:code,roadside:resume.roadside}
  const dest=target?closest(target.x,target.y).node:nearbyWork(a,p,origin)
  const goal=target||{x:dest.x+jitter(),y:dest.y+jitter(),face:[dest.x,dest.y+17],action:code,roadside:code==='rest'||code==='eat'}
  a.node=origin
  a.dest=dest
  a.to=null
  a.chat=0
  const stops=[]
  const continuing=same&&resume.via&&metric(resume,goal)<.01
  if(continuing)stops.push(...resume.via)
  else if(metric(a,goal)>116){
    let node=origin
    if(node!==dest&&metric(a,node)>12)stops.push(node)
    while(node!==dest&&stops.length<nodes.length){
      node=nextStop(node,dest)
      if(!node)break
      stops.push(node)
    }
  }
  stops.push(goal)
  if(!continuing&&era<2&&scene?.fire)skirtFire(a,stops,scene.fire)
  let distance=0
  for(let i=0;i<stops.length;i++)distance+=metric(i?stops[i-1]:a,stops[i])
  const speed=code==='hospital'?pace({...p,age:Math.max(23,p.age)},era,a.y,'rest'):pace(p,era,a.y,code)
  return {stops,speed,goal,encounter:encounter?.since,left:distance,index:0,start:p.activityStart,code,home:p.homeId,companion:p.companionId,talk:p.talkId,ordered:p.ordered,job:p.job}
}
function pursue(a,dt,w,scene,neighbors,clock){
  const p=a.p,active=w.road?.active
  const inScene=(active?.a===a.id||active?.b===a.id)&&!p.ordered&&!p.talkId&&!p.companionId&&p.stunnedUntil<=w.time&&['work','social'].includes(p.activity)
  const code=p.admittedUntil>w.time?'hospital':inScene?'road':a.careSeat?'tendBaby':a.lessonSeat?'learn':p.activity
  if(code!=='tendBaby'||a.caringFor!==a.careSeat.other)a.atCradle=null
  a.caringFor=code==='tendBaby'?a.careSeat.other:null
  let trip=a.trip
  // On the way back to work, stop at the actual beam to look up at
  // the new roof. Never pull someone who has already left back here.
  const since=w.time-p.activityStart
  if(trip?.code==='build'&&code==='work'&&!p.ordered&&!a.pupil&&!(p.stunnedUntil>w.time)&&
    trip.home===p.homeId&&trip.index===trip.stops.length&&trip.start<p.activityStart&&
    since>=0&&since<3&&Math.hypot(a.x-trip.x,a.y-trip.y)<4&&justBuilt(w,p)){
    const door=a.admiring=homePoint(w,p.homeId)
    a.action='idle'
    a.activity='집을 둘러보는 중'
    a.frame+=clock
    a.scared-=dt
    a.dir={x:door.x-a.x,y:door.y-a.y}
    return false
  }
  if(!trip||trip.start!==p.activityStart||trip.code!==code||trip.home!==p.homeId||trip.ordered!==p.ordered||code==='work'&&trip.job!==p.job||
      code==='road'&&trip.encounter!==active.since||
      (code==='tendBaby'&&(trip.goal.x!==a.careSeat.x||trip.goal.y!==a.careSeat.y))||
      (code==='learn'&&(trip.goal.x!==a.lessonSeat.x||trip.goal.y!==a.lessonSeat.y||trip.goal.other!==a.lessonSeat.other))||
      trip.companion!==p.companionId||trip.talk!==p.talkId||Math.hypot(a.x-trip.x,a.y-trip.y)>4){
    trip=a.trip=journey(a,w,scene,code,neighbors)
  }
  // Discharges can free a bed in the first row. Re-index the remaining
  // patients before a new admission can take a bed that is still occupied.
  // A birth or a child coming home from hospital may put a cradle on a beam.
  if(code==='hospital'||code==='visit'||code==='treat'||code==='build'||code==='work'&&p.experience?.plan?.task==='assist'){
    const site=destination(w,p,scene)
    if(site&&(site.x!==trip.goal.x||site.y!==trip.goal.y))trip=a.trip=journey(a,w,scene,code,neighbors)
  }
  const {stops,goal}=trip
  // A fresh village is already waking up. Don't send the whole population
  // off on the same frame. Orders and appointments always take precedence.
  if(p.activityStart===0&&!p.ordered&&!a.pupil&&(code==='work'||code==='social')&&
      w.time<Math.min((p.id*13%19)*.215,(p.activityUntil||0)*.36)){
    a.action='idle'
    a.activity=code==='work'?'일을 준비하는 중':'이웃을 기다리는 중'
    a.frame+=clock
    a.scared-=dt
    trip.x=a.x;trip.y=a.y
    return false
  }
  a.frame+=clock
  a.scared-=dt
  let remaining=travelStep(a,trip,w,dt,clock)
  if(code==='hospital')a.scared=0
  const arrived=trip.index===stops.length
  while(trip.index<stops.length){
    const next=stops[trip.index],d=metric(a,next)
    if(d>1)a.dir={x:(next.x-a.x)/d,y:(next.y-a.y)/d}
    if(d>remaining+1e-7){
      a.x+=(next.x-a.x)*remaining/d;a.y+=(next.y-a.y)*remaining/d
      break
    }
    a.x=next.x;a.y=next.y
    if(next.adj)a.node=next
    remaining=Math.max(0,remaining-d)
    trip.index++
  }
  trip.x=a.x;trip.y=a.y
  if(trip.index<stops.length){
    a.action='walk'
    const going={assist:'이웃의 집터로 가는 중',pray:'제의에 합류하러 가는 중',study:'새 생각을 시험하러 가는 중'}
    a.activity=going[p.experience?.plan?.task]||(goal.roadside?(code==='eat'?'먹을 자리를 찾는 중':'쉴 곳을 찾는 중'):code==='tendBaby'?'아이에게 가는 중':walking[code]||'일터로 가는 중')
    return false
  }
  trip.left=0
  a.node=a.dest
  a.action=goal.action
  if(code==='treat'&&w.time<Math.ceil(p.activityStart+4))a.action='idle'
  if(code==='social'&&p.age<16)a.action='play'
  if(code==='tendBaby')a.atCradle??=w.time
  a.activity=labels[code]||tasks[p.job]?.[era]||(p.job==='priest'?'기도하는 중':'이웃을 돌보는 중')
  if(code==='work'&&p.experience?.plan?.started!=null)a.activity=p.experience.plan.label
  if(code==='road')a.activity=active.at==null?'이웃을 기다리는 중':active.title
  if(goal.roadside)a.activity=code==='eat'?'챙겨 온 음식을 먹는 중':'길가에서 쉬는 중'
  if(fieldWork(w,p)==='help'&&code===p.activity){
    a.activity=lifeView(w,p).label
    a.action=p.activity==='harvest'?'bundle':p.activity==='sow'?'tend':'work'
  }
  if(code==='talk'&&w.time<p.activityStart+5){
    a.action='idle'
    a.activity='이웃을 기다리는 중'
  }
  const dx=goal.face[0]-a.x,dy=goal.face[1]-a.y
  a.dir=Math.abs(dx)+Math.abs(dy)>0?{x:dx,y:dy}:'down'
  return !arrived&&a.action==='work'
}
export function step(a,dt,t=0,neighbors,w,scene,elapsed=dt){
  const x=a.x,y=a.y,clock=motionTime(dt,elapsed)
  const worked=advanceWalker(a,dt,t,neighbors,w,scene,clock)
  feet(a,x,y,era,clock)
  a.seen=true
  return worked
}
function advanceWalker(a,dt,t,neighbors,w,scene,clock){
  a.admiring=null
  if(a.p.stunnedUntil>t&&(a.p.activity==='build'||w&&fieldWork(w,a.p)==='paused')){
    a.action='scared';a.activity=a.p.activity==='build'?'집짓기 잠시 중단':a.p.activity==='forage'?'채집 잠시 중단':'농사 잠시 중단'
    a.frame+=clock
    return false
  }
  if(w?.homes&&a.p.activity)return pursue(a,dt,w,scene,neighbors,clock)
  if(dt<=0)return false
  a.frame+=clock
  a.scared-=dt
  if(a.chat>0){
    a.chat-=dt
    a.action='idle';a.activity='이웃과 대화하는 중'
    if(a.chat<=0)a.activity=a.resume
    return false
  }
  if(!a.to){
    a.wait-=dt
    if(a.wait>0) return false
    const isChild=a.p.age<16
    const job=a.p.job
    const rest=(t+a.id*.36)%60>52
    a.visit=neighbors&&visit(a,t,neighbors)
    const working=!a.visit&&!isChild&&!rest&&Math.random()<.64
    const point=a.visit?a.visit.node:working?pick(goals[job]):rest?houses[(a.id*7)%houses.length]:pick(leisure)
    a.dest=point
    a.working=working
    a.to=nextStop(a.node,a.dest)||pick(a.node.adj)
    a.dx=jitter()*.63;a.dy=jitter()*.55
    a.activity=working?'일터로 가는 중':rest?'집으로 돌아가는 중':isChild?'마을을 뛰노는 중':'마을을 산책하는 중'
    if(a.visit)a.activity=a.visit.travel
  }
  const x=a.to.x+a.dx-a.x, y=a.to.y+a.dy-a.y
  const l=Math.hypot(x,y*1.35)
  // The roads preview has no households. In a live village newborns
  // stay in their cradle and never use the preview's travel routine.
  const speed=a.p.age<1?30:pace(a.p,era,a.y,'walk')
  const dist=clock*speed*(a.scared>0?1.4:1)
  a.action='walk'
  if(l>1)a.dir={x:x/l,y:y/l}
  if(l>dist){a.x+=x*dist/l;a.y+=y*dist/l;return false}
  a.x+=x;a.y+=y
  a.node=a.to;a.to=nextStop(a.node,a.dest)
  if(!a.to) {
    a.wait=3+Math.random()*9
    a.action=a.working?'work':'idle'
    a.activity=a.working?(tasks[a.p.job]?.[era]||(a.p.job==='priest'?'기도하는 중':era<5?'약초를 고르는 중':'이웃을 돌보는 중')):a.p.age<16?'친구를 기다리는 중':'잠시 쉬는 중'
    a.dir=Math.random()<.46?'down':(Math.random()<.5?'left':'right')
    if(a.visit){
      a.activity=a.visit.stay
      a.wait=5+Math.random()*6
      if(a.visit.face)a.dir={x:a.visit.face[0]-a.x,y:a.visit.face[1]-a.y}
    }
    return a.action==='work'
  }
  return false
}

export function socialize(list,dt){
  if(!dt)return
  for(const a of list){
    if(a.trip)continue
    a.cooldown=(a.cooldown||0)-dt
    if(a.cooldown>0||a.scared>0||a.chat>0||a.action==='work')continue
    a.cooldown=1+Math.random()*3
    for(const b of list){
      if(a===b||b.trip||b.scared>0||b.chat>0||b.action==='work'||b.cooldown>3)continue
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)
      if(d<20||d>52)continue
      const family=a.p.partnerId===b.id||a.p.parents?.includes(b.id)||b.p.parents?.includes(a.id)
      if(Math.random()>(family?.98:.2))continue
      a.chat=b.chat=1.9+Math.random()*3.4
      a.cooldown=b.cooldown=21+Math.random()*25
      a.dir={x:dx/d,y:dy/d};b.dir={x:-dx/d,y:-dy/d}
      a.partner=b.id;b.partner=a.id
      a.withFamily=b.withFamily=!!family
      a.resume=a.activity;b.resume=b.activity
      break
    }
  }
}
