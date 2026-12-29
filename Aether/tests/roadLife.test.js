import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,orderLife,getPerson} from '../src/sim.js'
import {pack,defaults,unpack} from '../src/save.js'
import {registerWalkers,lastPosition} from '../src/footprints.js'
import {roadsideLine} from '../src/roadLife.js'
import {setRoutes,step,newWalker} from '../src/paths.js'
import {scenes} from '../src/epochs.js'

function opening(serial=0){
  const w=createWorld(277),map=new Map()
  w.road={next:2,serial,pairs:[],active:null}
  for(const [id,x] of [[1,759],[15,809]])map.set(id,{id,p:getPerson(w,id),x,y:506,action:'walk'})
  advance(w,2,map)
  const s=w.road.active
  assert.ok(s)
  const arrive=a=>{a.trip={code:'road',encounter:s.since};a.action='talk'}
  return {w,map,s,a:map.get(s.a),b:map.get(s.b),arrive}
}

test('both neighbours arrive before the first line, replies alternate and the result is credited once',()=>{
  const {w,map,s,a,b,arrive}=opening()
  arrive(a)
  advance(w,3,map)
  assert.equal(s.at,null)
  assert.equal(roadsideLine(w,a,b),undefined)
  arrive(b)
  advance(w,1,map)
  assert.equal(s.at,w.time)
  for(let i=0;i<4;i++){
    assert.deepEqual(roadsideLine(w,i%2?b:a,i%2?a:b),{line:s.lines[i]})
    assert.ok(roadsideLine(w,i%2?a:b,i%2?b:a).listen)
    advance(w,3,map)
  }
  assert.equal(w.road.serial,1)
  assert.ok(s.result)
  const saved=unpack(pack(w,defaults)).w
  advance(saved,6)
  assert.equal(saved.road.serial,1)
  assert.equal(saved.road.active,null)
  assert.equal(saved.logs.filter(l=>l.text.includes(s.title)).length,1)
  for(const id of [a.id,b.id])assert.ok(getPerson(saved,id).history.some(h=>h.text.includes(s.title)))
})

test('a new order interrupts a chance meeting without an unearned reward',()=>{
  const {w,map,a,b,arrive}=opening()
  arrive(a);arrive(b)
  advance(w,4,map)
  assert.ok(orderLife(w,a.id,'rest').ok)
  advance(w,1,map)
  assert.equal(w.road.active,null)
  assert.equal(w.road.serial,0)
  assert.equal(w.road.pairs.length,0)
})

test('a quarrel and later reconciliation are remembered across a reload',()=>{
  const {w,map,a,b,arrive}=opening(1)
  // This pair has no predetermined falling out. Both are at breaking point.
  for(const q of [a,b])Object.assign(q.p,{trait:'brave',stress:99,energy:27,hunger:64})
  arrive(a);arrive(b)
  advance(w,13,map)
  assert.equal(w.road.active.effect,'argue')
  const restored=unpack(pack(w,defaults)).w
  advance(restored,41)
  for(const q of [a,b]){
    q.p=getPerson(restored,q.id)
    assert.ok(orderLife(restored,q.id,'work').ok)
    q.p.ordered=false
    Object.assign(q.p,{trait:'kind',stress:2,energy:95,health:96,hunger:22})
    q.action='work'
  }
  advance(restored,1,map)
  const next=restored.road.active
  for(const q of [a,b]){q.action='talk';q.trip={code:'road',encounter:next.since}}
  advance(restored,13,map)
  assert.equal(next.effect,'reconcile')
  assert.match(next.result,/행복 \+8/)
  assert.equal(restored.road.pairs[0].conflict,false)
})

test('save resumes from the current feet and keeps unwalked waypoints even with fractional offline time',()=>{
  let w=createWorld(277)
  setRoutes(0,scenes[0])
  const p=getPerson(w,5),a=newWalker(p,0,{x:1250,y:455})
  const map=new Map([[5,a]])
  registerWalkers(w,map)
  orderLife(w,5,'build')
  for(let i=0;i<80;i++){advance(w,.05,map);step(a,.05,w.time,map,w,scenes[0])}
  const remaining=a.trip.stops.slice(a.trip.index).map(t=>[t.x,t.y])
  assert.ok(remaining.length>2)
  w=advance(unpack(pack(w,defaults)).w,.05)
  const pos=lastPosition(w,5)
  const b=Object.assign(newWalker(getPerson(w,5),0,pos),pos)
  step(b,0,w.time,null,w,scenes[0])
  assert.deepEqual([b.x,b.y],[a.x,a.y])
  assert.deepEqual(b.trip.stops.map(t=>[t.x,t.y]),remaining)
  assert.equal(b.action,'walk')
})

test('an invalid event cannot execute a forged outcome, damaged coordinates cannot move a resident',()=>{
  const {w,map,a,b,arrive}=opening()
  arrive(a);arrive(b);advance(w,2,map)
  const invalid=JSON.parse(pack(w,defaults))
  invalid.w.road.active.effect='other'
  assert.throws(()=>unpack(JSON.stringify(invalid)))
  const raw=JSON.parse(pack(w,defaults))
  raw.positions=[w.era,w.time,[[1,12,-20000,0,0,0,0]]]
  assert.equal(lastPosition(unpack(JSON.stringify(raw)).w,1),undefined)
})
