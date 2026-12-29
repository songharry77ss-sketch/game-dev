import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrangeCare,nurseryDialogue,stayAtHome} from '../src/childhood.js'
import {scenes} from '../src/epochs.js'
import {newWalker,setRoutes} from '../src/paths.js'
import {motionTime,feet,pace} from '../src/walking.js'
import {advance,answerPrayer,createWorld} from '../src/sim.js'

const ground=Math.sin(43*Math.PI/180)
const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/ground)
function setup(age,era=5){
  setRoutes(era,scenes[era])
  const w={era,time:145}
  const kid=newWalker({id:23,age,sex:'남',name:'지유',activity:'rest'},0,{x:1180,y:741})
  kid.careSeat={x:457,y:345,other:0,child:true}
  return {w,kid}
}
function frame(kid,w,dt,motion=dt){
  const before={x:kid.x,y:kid.y}
  w.time+=dt
  stayAtHome(kid,w,dt,motion)
  feet(kid,before.x,before.y,w.era,motion)
  const d=distance(kid,before)
  assert.ok(d<=motion*kid.trip.speed+1e-7||d===0,'travel exceeded the movement budget')
  if(kid.action==='walk'){
    assert.ok(kid.dir.walkCycle>=0&&kid.dir.walkCycle<1)
    assert.ok(kid.dir.walkWeight>=0&&kid.dir.walkWeight<=1)
  }
  return d
}

test('birth is the only initial placement, then a cradle moves continuously after an address change',()=>{
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,118)
  setRoutes(w.era,scenes[w.era])
  const actors=new Map(w.people.map((p,i)=>[p.id,newWalker(p,i)]))
  arrangeCare(w,actors)
  const kid=actors.get(23)
  assert.equal(kid.p.bornAt,w.time)
  stayAtHome(kid,w,0)
  assert.equal(distance(kid,kid.careSeat),0)
  kid.careSeat.x+=44
  assert.equal(frame(kid,w,0),0)
  for(let i=0;i<180;i++){
    frame(kid,w,1/60)
    assert.equal(kid.action,'cradle')
  }
  assert.equal(distance(kid,kid.careSeat),0)
})

for(const age of [0,1,2])test('continuous discharge at age '+age+' under changing speed, pauses and helper changes',()=>{
  const {w,kid}=setup(age)
  kid.action='hospital'
  frame(kid,w,0)
  const road=kid.trip
  assert.ok(road.stops.length>3)
  assert.equal(kid.action,age?'walk':'cradle')
  let count=0
  while(road.left&&count++<6000){
    const rate=count<100?1:count<200?2:5
    const dt=rate/30,clock=motionTime(dt,1/30)
    if(count===80)kid.careSeat.other=9
    const speed=pace(kid.p,w.era,kid.y)
    frame(kid,w,dt,clock)
    assert.equal(kid.trip,road)
    if(count===120){
      const before=[kid.x,kid.y,kid.frame,kid.dir,road.left]
      for(let i=0;i<5;i++)frame(kid,w,0,0)
      assert.deepEqual([kid.x,kid.y,kid.frame,kid.dir,road.left],before)
    }
    if(age&&road.left)assert.equal(road.speed,speed)
    if(!age)assert.equal(kid.action,'cradle')
  }
  assert.equal(distance(kid,kid.careSeat),0)
  assert.ok(count>200&&count<6000)
  const adult={id:9,x:kid.x-18,y:kid.y-9,action:'tendBaby',atCradle:145}
  assert.ok(nurseryDialogue(w,adult,kid)?.line)
})

test('restored coordinates and a later drop survive pause, and a child reaches home before the first words',()=>{
  const {w,kid}=setup(1)
  kid.restored=true
  kid.careSeat.other=9
  const adult={id:9,x:439,y:336,action:'tendBaby',atCradle:w.time}
  frame(kid,w,0)
  assert.equal(kid.x,1180)
  frame(kid,w,.1)
  Object.assign(kid,{x:461,y:345,action:'idle',scared:2})
  frame(kid,w,0)
  assert.equal(kid.x,461)
  assert.equal(nurseryDialogue(w,adult,kid),null)
  for(let i=0;i<32;i++)frame(kid,w,1/30)
  assert.equal(kid.x,457)
  assert.match(nurseryDialogue(w,adult,kid).line,/천천히/)
})

test('first birthday and a new road network do not reset the position',()=>{
  const {w,kid}=setup(0)
  kid.restored=true
  for(let i=0;i<30;i++)frame(kid,w,1/30)
  const before=kid.trip
  kid.p.age=1
  frame(kid,w,1/30)
  assert.equal(kid.action,'walk')
  assert.equal(kid.trip,before)
  w.era=6
  setRoutes(w.era,scenes[w.era])
  kid.careSeat.x=320
  assert.equal(frame(kid,w,0),0)
  assert.notEqual(kid.trip,before)
  assert.ok(frame(kid,w,1/30)>0)
})

test('a toddler turns back for a meal or when the caregiver leaves without snapping to the door',()=>{
  for(const interruption of ['eat','care','alone']){
    const {kid,w}=setup(2)
    Object.assign(kid,{x:457,y:345,seen:true})
    Object.assign(kid.careSeat,{other:9,watched:true})
    for(let i=0;i<150&&kid.x<468;i++)frame(kid,w,1/60)
    assert.ok(kid.x>=468)
    if(interruption==='alone')kid.careSeat.other=0
    else kid.p.activity=interruption
    frame(kid,w,1/60)
    assert.ok(kid.x>467)
    for(let i=0;i<120;i++)frame(kid,w,1/60)
    assert.equal(distance(kid,kid.careSeat),0)
    assert.equal(kid.action,'rest')
  }
})
