import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import data from '../public/seoul.json' with {type:'json'}
import {course,roadPoint} from '../src/course.js'
import {makeDrive} from '../src/drive.js'
import {makeEncounters} from '../src/encounters.js'
import {makeTraffic} from '../src/traffic.js'

function run(){
  const impacts=[]
  const drive=makeDrive(data,{door(){},impact(v){impacts.push(v)}},()=>{})
  function simulate(frames,keys=[],actors=[],view=0,dt=1/60){
    const input=new Set(keys)
    for(let i=0;i<frames;i++)drive.move(dt,input,view,actors,false)
  }
  return {...drive,impacts,simulate,step:(frames,...keys)=>simulate(frames,keys)}
}

test('The relay starts facing north and a regular reset restores the southward view',()=>{
  const {p,step,startRace,startRelay,spawn}=run()
  startRace()
  step(50,'KeyW')
  startRelay()
  assert.deepEqual([p.mode,p.x,p.y,p.z,p.yaw,p.speed],['walk',24.3,.15,-65,0,0])
  step(60,'KeyW','ShiftLeft')
  assert(p.z< -67&&p.z> -68.5)
  assert.equal(p.speed,5.65)
  spawn()
  assert.equal(p.yaw,Math.PI)
})

test('Spawn and reset put a stationary walker on the east sidewalk by their parked car',()=>{
  const {p,step,spawn,startRace}=run()
  function check(){
    assert.equal(p.mode,'walk')
    assert.deepEqual([p.x,p.y,p.z,p.yaw],[24.3,.15,-65,Math.PI])
    assert.deepEqual([p.carX,p.carZ,p.carYaw],[16.6,-62,0])
    assert.ok(p.grounded&&p.speed===0&&p.vy===0)
  }
  check()
  step(40,'KeyW','ShiftLeft')
  step(8,'Space')
  spawn(0)
  check()
  startRace()
  assert.deepEqual([p.mode,p.x,p.y,p.z,p.yaw],['car',8.95,0,47,0])
  step(90,'KeyW')
  spawn()
  step(30)
  check()
})

test('Jump follows gravity, lands on the sidewalk and requires a fresh Space press',()=>{
  const {p,step}=run()
  step(1,'Space')
  const up=p.vy
  assert.ok(!p.grounded&&Math.abs(up-(3.25-9.81/60))<.005)
  step(12,'Space')
  assert.ok(Math.abs(up-p.vy-9.81*.2)<.01)
  step(7,'Space')
  assert.ok(p.y>.65&&p.y<.71)
  step(10,'Space')
  assert.ok(p.vy<0&&!p.grounded)
  step(70,'Space')
  assert.deepEqual([p.grounded,p.y,p.vy],[true,.15,0])
  step(1)
  step(1,'Space')
  assert.ok(!p.grounded&&Math.abs(p.vy-up)<.005)
})

test('Walking accelerates, coasts on release, sprints and steps over a curb',()=>{
  const {p,step}=run()
  step(2,'KeyA')
  assert.ok(p.speed>0&&p.speed<1)
  step(30,'KeyA')
  assert.ok(Math.abs(p.speed-1.55)<.01)
  const x=p.x
  step(1)
  assert.ok(p.x<x&&p.speed>0&&p.speed<1.55)
  step(20)
  assert.ok(p.speed<.001)
  step(120,'KeyA','ShiftLeft')
  assert.ok(p.speed>5&&p.x<17&&p.grounded&&p.y===0)
  step(166,'KeyD','ShiftLeft')
  assert.ok(p.x>19&&p.y===.15&&p.grounded)
})

test('Low stair treads support the feet, a tall slanted wall redirects motion',()=>{
  const {p,step,setProps,spawn}=run()
  setProps([0,1,2].map(i=>({x:24.3,z:-67-i,w:4,d:1,height:(i+1)*.18})))
  step(165,'KeyW')
  assert.ok(Math.abs(p.y-.69)<.001&&p.grounded)
  step(34,'KeyW')
  assert.ok(!p.grounded&&p.vy<0)
  step(30,'KeyW')
  assert.ok(p.grounded&&p.y===.15)
  spawn()
  const yaw=Math.PI/5
  setProps([{x:24.3,z:-67,w:10,d:.12,height:3,yaw}])
  step(200,'KeyW')
  const wallDistance=Math.sin(yaw)*(p.x-24.3)+Math.cos(yaw)*(p.z+67)
  assert.ok(p.x>25.5&&p.z<-67&&wallDistance>.35&&wallDistance<.39)
})

test('Parked car, traffic and pedestrians have solid footprints for the walker',()=>{
  const {p,simulate,toggle,spawn}=run()
  simulate(340,['KeyW'],[],Math.atan2(7.7,-3))
  assert.ok(p.x>17.85&&p.x<18.05)
  toggle()
  assert.equal(p.mode,'car')
  spawn()
  simulate(180,['KeyW'],[{x:24.3,z:-69,radius:.32}])
  assert.ok(p.z>-68.4&&p.z<-68.3)
  spawn()
  simulate(180,['KeyW'],[{x:24.3,z:-69,width:1.8,length:4.8,yaw:0,speed:0}])
  assert.ok(p.z>-66.31&&p.z<-66.2)
})

test('Road collisions absorb momentum and thin barriers stop fast cars at low frame rates',()=>{
  const {p,simulate,impacts,setProps,startRace}=run()
  startRace()
  simulate(180,['KeyW'],[{x:8.95,z:26,width:1.8,length:4.8,yaw:0,speed:0}])
  assert.ok(p.z>30.7&&p.z<31&&Math.abs(p.speed)<.1&&impacts.length>0)
  startRace()
  setProps([{x:8.95,z:-290,w:10,d:.08,height:2}])
  simulate(165,['KeyW'],[],0,1/15)
  assert.ok(p.speed>40)
  simulate(65,['KeyW'],[],0,1/15)
  assert.ok(p.z>-287.7&&p.z<-286&&Math.abs(p.speed)<1)
  assert.ok(impacts.every(v=>v>0&&v<=1))
})

test('All eight Gangnam-daero time trial markers are reachable with live traffic',()=>{
 const {p,move,startRace}=run()
 const traffic=makeTraffic(new Scene(),data.exits,{value:0})
 let sim=1.9
 startRace()
 assert.equal(course.length,8)
 let frames=0,passed=0
 const step=(n,...keys)=>{
   for(let i=0;i<n;i++){
     sim+=1/60
     move(1/60,new Set(keys),0,traffic(1/60,sim,p),false)
   }
   if(passed<course.length&&Math.hypot(p.x-course[passed][0],p.z-course[passed][1])<9)passed++
 }
 const until=(f,...keys)=>{
   while(!f()&&frames<14500){step(1,...keys);frames++}
   assert.ok(f(),'unreachable at '+JSON.stringify(p))
 }
 for(const dir of [1,-1]){
   const target=dir>0?-741:556
   until(()=>(p.z-target)*dir<55,'KeyW')
   until(()=>p.speed<11.8,'Space')
   until(()=>(p.z-target)*dir<0)
   // U-turn from the third lane, with short steering corrections.
   const goal=dir>0?Math.PI:2*Math.PI
   while(p.yaw<goal-.15 && frames++<14500)step(1,...(p.speed<11?['KeyA','KeyW']:['KeyA']))
   const backLane=dir>0?-9:9
   const finish=dir>0?550:35
   until(()=>p.yaw>goal-.19)
   for(let i=0;i<4400;i++){
     const diff=(backLane-p.x)*dir
     const steer=goal-p.yaw+Math.max(-.3,Math.min(.3,diff*.047))-p.steer*.13
     step(1,...(Math.abs(steer)<.008?[]:[steer>0?'KeyA':'KeyD']),...(p.speed<17?['KeyW']:[]))
     if((finish-p.z)*dir<=0)break
     if(dir===-1&&p.z<470&&Math.abs(p.x-9)<3)break
     if(dir===1&&p.z>-642&&Math.abs(p.x+9)<3)break
   }
   assert.ok(Math.abs(p.x-backLane)<4,'turn missed lane '+JSON.stringify(p))
 }
 until(()=>p.z<35,'KeyW')
 assert.ok(Math.abs(p.x-9)<8)
 assert.equal(passed,course.length)
})
test('A pin dropped on a building moves to an accessible roadway',()=>{
 const d=run()
 const dest=roadPoint({x:-40,z:-112},data.roads,d.building)
 assert.ok(dest)
 assert.equal(d.building(dest.x,dest.z,1.1),false)
})
test('Driving, stopping, exiting, walking and reentry',()=>{
 const {p,step,toggle,spawn,startRace}=run()
 startRace()
 step(85,'KeyW')
 assert.ok(p.z<42&&p.speed>7)
 toggle();assert.equal(p.mode,'car')
 step(85,'Space');assert.equal(p.speed,0)
 toggle();assert.equal(p.mode,'walk')
 const {carX,carZ}=p
 step(228,'KeyW')
 assert.ok(p.z<carZ-4.6)
 toggle();assert.equal(p.mode,'walk')
 step(224,'KeyS')
 toggle();assert.equal(p.mode,'car')
 assert.equal(p.x,carX);assert.equal(p.z,carZ)
 spawn();assert.equal(p.z,-65)
})
test('A building and a sidewalk prevent driving through a block',()=>{
 const {p,step,startRace}=run()
 startRace()
 p.z=p.carZ=-115;p.yaw=p.carYaw=-Math.PI/2
 step(140,'KeyW')
 assert.ok(p.x>9&&p.x<18)
 step(65,'KeyS')
 assert.ok(p.x<16)
})

test('Pressing jump between render frames still launches once; camera clears low obstacles',()=>{
  const {p,jump,simulate,cameraBlocked,setProps}=run()
  setProps([{x:19.08,z:-54,w:1.05,d:1.05,height:10},{x:25,z:-64,w:.5,d:1,height:.53}])
  assert.ok(cameraBlocked(19.08,1.6,-54))
  assert.ok(cameraBlocked(25,.41,-64))
  assert.ok(!cameraBlocked(25,1.5,-64))
  assert.ok(cameraBlocked(33.15,1.8,-43.05))
  assert.ok(!cameraBlocked(33.15,3.1,-43.05))
  jump()
  simulate(1,[],[],0,1/24)
  assert.ok(!p.grounded&&p.vy>2.8)
  simulate(17,[],[],0,1/24)
  assert.ok(p.grounded&&p.y===.15)
})

test('From the initial camera, walking forward reaches the first conversation; each actor responds on foot',()=>{
  const {p,simulate}=run()
  const people=makeEncounters(new Scene())
  assert.equal(people.interact(p),null)
  const view=p.yaw
  for(let i=0;i<256;i++){
    people.update(1/60,i/60,p)
    simulate(1,['KeyW'],people.actors,view)
  }
  assert.equal(people.interact(p)?.name,'단소 연주자 만복')
  for(const a of people.actors){
    const player={mode:'walk',x:a.x+1,z:a.z}
    assert.equal(people.update(1/60,9,player),a)
    const lines=new Set()
    for(let i=0;i<4;i++){
      const {name,text}=people.interact(player)
      assert.equal(name,a.name)
      lines.add(text)
    }
    assert.equal(lines.size,4)
    player.mode='car'
    assert.equal(people.interact(player),null)
  }
})

test('Boarding leaves the curb lane occupied, and exiting prefers the open sidewalk during a full signal cycle',()=>{
  const {p,simulate,toggle}=run()
  simulate(340,['KeyW'],[],Math.atan2(7.7,-3))
  toggle()
  assert.equal(p.mode,'car')
  const update=makeTraffic(new Scene(),data.exits,{value:0})
  let passing=0
  for(let i=0;i<56*20;i++){
    const cars=update(.05,i*.05,p)
    for(const a of cars){
      if(a.width&&Math.abs(a.z-p.z)<4.8&&Math.abs(a.x-p.x)<5){
        passing++
        assert.ok(Math.abs(a.x-p.x)>2)
      }
    }
    simulate(1,[],cars,0,.05)
  }
  assert.ok(passing>0)
  assert.equal(p.speed,0)
  assert.equal(p.z,-62)
  toggle()
  assert.equal(p.mode,'walk')
  assert.ok(p.x>18&&p.y===.15)
})
