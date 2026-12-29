import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,cast,createWorld,getPerson,orderLife,upgrade} from '../src/sim.js'
import {newWalker,setRoutes,step} from '../src/paths.js'
import {activityPoint,homePoint} from '../src/settlement.js'
import {scenes} from '../src/epochs.js'

const dt=.125
const label='집을 둘러보는 중'
function start(at){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  assert.ok(upgrade(w,'clinic').ok)
  advance(w,at-w.time)
  const p=getPerson(w,9),scene=scenes[w.era]
  setRoutes(w.era,scene)
  // Preserve the historical completion tick while exercising the approach
  // on foot. A walker starting in the square would now arrive much later.
  const {x,y}=activityPoint(w,p,scene)
  return {w,p,scene,a:newWalker(p,0,{x:x+46,y:y+12})}
}
const draw=({w,a,scene},elapsed=dt)=>step(a,elapsed,w.time,null,w,scene)
function until(run,end){
  while(run.w.time<end){
    advance(run.w,dt)
    draw(run)
  }
}
// Stop between the simulation tick and the actor's first frame after construction.
function finish(at=268){
  const run=start(at===268?251:123)
  until(run,at-dt)
  const {a,w,p}=run
  assert.equal(a.action,'build')
  assert.equal(a.trip.index,a.trip.stops.length)
  advance(w,dt)
  assert.equal(p.activity,'work')
  assert.equal(p.ordered,false)
  return run
}
function noLook(a){
  assert.ok(!a.admiring)
  assert.notEqual(a.activity,label)
}

test('Ian looks over the home he finished at 268, then leaves for work at 271',()=>{
  const run=finish(),{w,p,a}=run
  assert.ok(w.logs.some(e=>e.type==='upgrade'&&e.personId===p.id&&e.time===w.time))
  const point=homePoint(w,p.homeId),before=structuredClone(w)
  draw(run)
  draw(run,0)
  assert.deepEqual(w,before)
  while(w.time<271){
    assert.equal(a.action,'idle')
    assert.equal(a.activity,label)
    assert.ok(a.admiring)
    for(const key of ['x','y','s'])assert.equal(a.admiring[key],point[key])
    assert.ok((point.x-a.x)*a.dir.x+(point.y-a.y)*a.dir.y>0)
    assert.equal(p.activity,'work')
    until(run,w.time+dt)
  }
  noLook(a)
  assert.equal(a.action,'walk')
  assert.equal(a.trip.code,'work')
  assert.deepEqual(w,advance(before,3))
})

test('an order interrupts the look immediately even when the camera clock is paused',()=>{
  const run=finish(),{w,p,a}=run
  draw(run)
  until(run,269)
  assert.ok(a.admiring)
  assert.ok(orderLife(w,p.id,'work').ok)
  draw(run,0)
  noLook(a)
  until(run,270)
  noLook(a)
})

test('neither the earlier 99% stall nor a missing or unrelated completion earns a pause',()=>{
  const failed=finish(130)
  assert.equal(failed.w.homes[failed.p.homeId-1].progress,.99)
  draw(failed)
  noLook(failed.a)
  for(const change of [
    ({w})=>w.logs=w.logs.filter(e=>e.type!=='upgrade'),
    ({w})=>w.logs.find(e=>e.type==='upgrade'&&e.time===268).personId=14,
    ({p})=>p.homeId=1
  ]){
    const run=finish()
    change(run)
    draw(run)
    noLook(run.a)
  }
})

test('standing at the site without a building trip, still travelling or leaving the site is not enough',()=>{
  const fresh=start(267.875)
  fresh.a=newWalker(fresh.p,0,activityPoint(fresh.w,fresh.p))
  until(fresh,268)
  noLook(fresh.a)
  const late=start(267.75)
  until(late,267.875)
  assert.equal(late.a.action,'walk')
  until(late,268)
  noLook(late.a)
  const moved=finish()
  moved.a.x+=120
  draw(moved)
  noLook(moved.a)
})

test('a direct work order, shock or hospital admission takes priority over the house',()=>{
  for(const act of ['work','fire','bolt']){
    const run=finish(),{w,p,a}=run
    const result=act==='work'?orderLife(w,p.id,act):cast(w,act,p.id,[p.id])
    assert.ok(result.ok)
    if(act==='work')assert.ok(p.ordered)
    if(act==='fire')assert.ok(p.stunnedUntil>w.time)
    if(act==='bolt')assert.ok(p.admittedUntil>w.time)
    draw(run)
    noLook(a)
  }
})
