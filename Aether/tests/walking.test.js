import test from 'node:test'
import assert from 'node:assert/strict'
import {newWalker,setRoutes,step,separate} from '../src/paths.js'
import {scenes} from '../src/epochs.js'
import {createWorld,advance,orderLife,getPerson} from '../src/sim.js'
import {pace,motionTime,feet} from '../src/walking.js'

test('high simulation speeds keep leg movement readable',()=>{
  assert.equal(motionTime(0,1),0)
  assert.equal(motionTime(.1,0),0)
  assert.equal(motionTime(.1,.1),.1)
  assert.equal(motionTime(2,1),1.28)
  assert.ok(motionTime(5,1)>1.6&&motionTime(5,1)<1.66)
  const person={id:1,age:35,energy:85,sex:'남'}
  const ordinary=pace(person,0,480,'work')
  assert.ok(ordinary>25&&ordinary<42)
  assert.ok(ordinary>pace({...person,age:70},0,480,'work'))
  assert.ok(ordinary>pace({...person,energy:12},0,480,'work'))
  assert.ok(ordinary<pace(person,0,480,'treat'))
})

for(const rate of [1,2,5])test('builder slows down, pauses and reaches the beam at '+rate+'x',()=>{
  const w=createWorld(277)
  setRoutes(0,scenes[0])
  const a=newWalker(getPerson(w,5),0,{x:1250,y:455})
  assert.ok(orderLife(w,5,'build').ok)
  const group=new Map([[a.id,a]])
  let steps=0,distance=0
  const h=w.homes[a.p.homeId-1],initial=h.progress
  for(let i=0;i<60*60;i++){
    const {x,y}=a
    advance(w,rate/60,group)
    step(a,rate/60,w.time,group,w,scenes[0],1/60)
    assert.ok(!a.cut&&a.passage===undefined)
    const moved=Math.hypot(a.x-x,a.y-y)
    distance+=moved
    assert.ok(moved<1.6,'sudden visible displacement')
    assert.equal(h.progress,initial)
    if(a.action==='build')break
    assert.equal(a.action,'walk')
    assert.ok(a.dir.walkCycle>=0&&a.dir.walkCycle<1)
    steps++
    if(steps===4){
      const snapshot=()=>[a.x,a.y,a.frame,a.dir.walkCycle,a.dir.walkWeight,a.trip.left]
      const before=snapshot(),sim=structuredClone(w)
      for(let j=0;j<20;j++)step(a,0,w.time,null,w,scenes[0],1/60)
      assert.deepEqual(snapshot(),before)
      assert.deepEqual(w,sim)
    }
  }
  assert.ok(steps>500)
  assert.ok(distance>650)
  assert.ok(w.time>17)
  assert.ok(a.p.walkDelay>=17)
  assert.equal(a.action,'build')
  assert.equal(a.trip.left,0)
})

test('a worker turns through short steps at both ends, with no turn while paused',()=>{
  const a={id:3,p:{id:3,age:29},x:10,y:4,action:'idle',dir:'down'}
  feet(a,10,4,0,1/60)
  a.action='walk'
  for(let i=0;i<32;i++){
    a.dir={x:0,y:-1}
    const last=a.heading
    feet(a,10,4.32,0,1/60)
    assert.ok(Math.abs(a.heading-last)<.15)
  }
  assert.ok(Math.abs(Math.abs(a.heading)-Math.PI)<.01)
  a.action='work'
  a.dir={x:0,y:1}
  feet(a,10,4,0,1/60)
  assert.ok(a.pivot?.walkWeight>0)
  const still={...a.pivot}
  feet(a,10,4,0,0)
  assert.deepEqual(a.pivot,still)
  for(let i=0;i<32;i++)feet(a,10,4,0,1/60)
  assert.equal(a.heading,0)
  assert.equal(a.pivot,null)
  assert.deepEqual(a.dir,{x:0,y:1})
})

test('residents sharing a path sidestep progressively and stand still at pause',()=>{
  setRoutes(0,scenes[0])
  const crowd=[1,2].map(id=>newWalker({id},id,{x:680,y:490}))
  for(const a of crowd)a.shiftX=a.shiftY=0
  for(const dt of [1/60,1/30,0,1/30]){
    const old=crowd.map(a=>[a.x,a.y])
    for(const a of crowd){a.x-=a.shiftX;a.y-=a.shiftY}
    separate(crowd,49,dt)
    crowd.forEach((a,i)=>assert.ok(Math.hypot(a.x-old[i][0],a.y-old[i][1])<=17*dt+1e-8))
  }
  assert.ok(crowd[0].x>crowd[1].x)
})
