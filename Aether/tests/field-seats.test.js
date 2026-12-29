import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,fieldWork,getPerson} from '../src/sim.js'
import {activityPoint,fieldPoint} from '../src/settlement.js'
import {newWalker,setRoutes,step} from '../src/paths.js'
import {scenes} from '../src/epochs.js'

const worker=(id,homeId,activity='tend',activityStart=10)=>({id,homeId,activity,activityStart})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

test('seed 277 reapers 1 and 17 keep opposite sides while the second becomes a helper',()=>{
  const w=createWorld(277)
  advance(w,348)
  const a=getPerson(w,1),b=getPerson(w,17),scene=scenes[w.era]
  setRoutes(w.era,scene)
  const walker=newWalker(a,0,{x:370,y:390})
  step(walker,.1,w.time,null,w,scene)
  assert.equal(walker.action,'walk')
  const {x,y,trip}=walker
  advance(w,1)
  assert.deepEqual([fieldWork(w,a),fieldWork(w,b)],['harvest','harvest'])
  const first=activityPoint(w,a),second=activityPoint(w,b)
  assert.deepEqual(first,trip.goal)
  assert.ok(distance(first,second)>=32)
  assert.deepEqual(first.face,second.face)
  // A new participant must not rebuild the first walker's route or snap it.
  step(walker,0,w.time,null,w,scene)
  assert.equal(walker.trip,trip)
  assert.deepEqual([walker.x,walker.y],[x,y])
  advance(w,3)
  assert.equal(fieldWork(w,a),null)
  assert.equal(fieldWork(w,b),'help')
  assert.deepEqual(activityPoint(w,b),second)
})

test('families sharing one physical plot have distinct positions across the ten eras',()=>{
  for(let era=0;era<scenes.length;era++){
    const other=era===8?7:era===9?9:13
    const people=[worker(2,1,'sow'),worker(4,other,'tend'),worker(6,1,'harvest'),worker(8,other,'tend')]
    if(!era)for(const p of people)p.activity='forage'
    const w={era,time:11,people},copy=structuredClone(w)
    const anchor=fieldPoint(w,1)
    assert.deepEqual(fieldPoint(w,other),anchor)
    const points=people.map(p=>activityPoint(w,p))
    assert.deepEqual(w,copy,'rendering must not change the save')
    const reverse=copy.people.reverse().map(p=>activityPoint(copy,p)).reverse()
    assert.deepEqual(points,reverse,'stable ties after loading')
    for(const [i,pt] of points.entries()){
      assert.ok(distance(pt,anchor)<=23)
      assert.equal(pt.face[0],anchor.x)
      for(const prev of points.slice(0,i))assert.ok(distance(pt,prev)>=18)
    }
  }
})

test('new arrivals reuse vacated places without moving the remaining worker',()=>{
  const a=worker(9,1),b=worker(17,1),c=worker(1,7,'work')
  const w={era:8,time:11,people:[c,b,a]}
  const first=activityPoint(w,a),second=activityPoint(w,b)
  assert.notEqual(first.x,second.x)
  a.activity='rest'
  c.activity='tend'
  c.activityStart=++w.time
  assert.deepEqual(activityPoint(w,c),first)
  assert.deepEqual(activityPoint(w,b),second)
  // The two families have separate plots again in the next era.
  w.era=9
  assert.notDeepEqual(activityPoint(w,c).face,activityPoint(w,b).face)
})

test('a paused reaper keeps the same place after the co-worker finishes',()=>{
  const w=createWorld(277)
  advance(w,349)
  const p=getPerson(w,17),before=activityPoint(w,p),start=p.activityStart
  assert.ok(cast(w,'fire',17).ok)
  advance(w,4)
  assert.equal(fieldWork(w,p),'paused')
  assert.equal(fieldWork(w,getPerson(w,1)),null)
  assert.ok(p.activityStart>start)
  assert.deepEqual(activityPoint(w,p),before)
})
