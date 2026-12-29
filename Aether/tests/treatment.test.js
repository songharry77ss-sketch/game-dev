import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  advance, cast, createWorld, getPerson, lifeView, mindView, orderLife,
  research, researchLeads
} from '../src/sim.js'
import {defaults, pack, unpack} from '../src/save.js'

function admitted(at=36) {
  const w=createWorld(277)
  advance(w,17)
  assert.ok(cast(w,'bolt',10).ok)
  advance(w,at-17)
  return w
}
function assign(w) {
  const lead=researchLeads(w).find(q=>q.id===6)
  assert.ok(lead.treatment)
  assert.equal(lead.targetId,10)
  const result=research(w,0,lead.id,lead.token)
  assert.deepEqual(result.lead,lead)
}
const restore=w=>unpack(pack(w,defaults)).w
const arrivals=w=>w.logs.filter(l=>l.personId===6 && l.type==='care' && l.text.includes('미르'))

test('아린 visits 미르 without replacing 단우, changing discharge or interrupting their story',()=>{
  const w=admitted()
  const healer=getPerson(w,6), patient=getPerson(w,10), visitor=getPerson(w,13)
  const before=patient.health
  assert.deepEqual(restore(w),w)
  assign(w)
  assert.equal(patient.health,before+20)
  assert.equal(patient.admittedUntil,49)
  assert.deepEqual([healer.activity,healer.treatId,healer.activityStart,healer.activityUntil],['treat',10,36,46])
  assert.equal(lifeView(w,healer).place,'clinic')
  assert.ok(mindView(w,healer).thought.includes('미르'))
  assert.equal(lifeView(w,patient).healerId,6)
  assert.equal(lifeView(w,patient).visitorId,13)
  assert.equal(lifeView(w,patient).atBedside,false)
  assert.equal(visitor.visitId,10)
  assert.ok(!researchLeads(w).some(q=>q.id===6||q.targetId===10))
  advance(w,3)
  assert.equal(arrivals(w).length,0)
  const start=patient.happiness
  advance(w,1)
  assert.equal(arrivals(w)[0].time,40)
  assert.equal(lifeView(w,patient).atBedside,true)
  assert.equal(lifeView(w,healer).atBedside,true)
  assert.ok(patient.happiness>=start+6)
  assert.equal(patient.stress,0)
  assert.ok(patient.history[0].text.includes('아린'))
  assert.ok(healer.history[0].text.includes('미르'))
  assert.ok(mindView(w,patient).thought.includes('아린'))
  assert.ok(mindView(w,patient).reason.includes('단우'))
  advance(w,6)
  assert.equal(healer.activity,'work')
  assert.equal(healer.treatId,undefined)
  assert.equal(lifeView(w,patient).healerId,0)
  assert.equal(visitor.visitId,10)
  advance(w,3)
  assert.equal(patient.admittedUntil,0)
  assert.equal(patient.health,100)
  assert.equal(visitor.visitId,0)
  assert.equal(arrivals(w).length,1)
  assert.deepEqual(restore(w),w)
  advance(w,32)
  assert.equal(visitor.partnerId,patient.id)
})

test('a fractional departure survives save and catch-up without replaying the arrival',()=>{
  const w=admitted(36.25)
  assign(w)
  const uninterrupted=structuredClone(w)
  advance(w,4.5)
  assert.equal(lifeView(w,getPerson(w,6)).atBedside,false)
  const travel=restore(w)
  advance(travel,.25)
  assert.equal(arrivals(travel)[0].time,41)
  const bedside=restore(travel)
  advance(bedside,30)
  advance(uninterrupted,34.75)
  assert.deepEqual(bedside,uninterrupted)
  assert.equal(arrivals(bedside).length,1)
})

test('a new order or an injury to the healer prevents unearned bedside memories',()=>{
  for(const interrupt of [w=>orderLife(w,6,'rest'),w=>cast(w,'bolt',6),w=>cast(w,'fire',6)]) {
    const w=admitted()
    assign(w)
    w.faith=1000
    advance(w,2)
    assert.ok(interrupt(w).ok)
    assert.equal(lifeView(w,getPerson(w,10)).healerId,0)
    assert.equal(getPerson(w,13).visitId,10)
    assert.deepEqual(restore(w),w)
    advance(w,10)
    assert.equal(arrivals(w).length,0)
  }
})

test('early discharge, death or a new admission releases the bedside assignment',()=>{
  for(const power of ['bless','meteor','bolt']) {
    const w=admitted()
    assign(w)
    w.faith=1000
    assert.ok(cast(w,power,10).ok)
    if(power==='bless'){
      assert.equal(getPerson(w,6).activityUntil,41)
      assert.equal(getPerson(w,13).activityUntil,41)
      assert.deepEqual(restore(w),w)
      advance(w,5)
    }
    assert.equal(getPerson(w,6).treatId,undefined)
    assert.equal(getPerson(w,13).visitId,0)
    assert.deepEqual(restore(w),w)
  }
})

test('near discharge, the health bonus is still available but a visit cannot be promised',()=>{
  const w=admitted(44)
  getPerson(w,10).health=60
  const early=researchLeads(w).find(q=>q.id===6)
  assert.ok(early.treatment)
  advance(w,1)
  const before=structuredClone(w), late=researchLeads(w).find(q=>q.id===6)
  assert.equal(early.amount,late.amount)
  assert.equal(late.treatment,false)
  assert.equal(research(w,0,6,early.token).ok,false)
  assert.deepEqual(w,before)
  assert.ok(research(w,0,6,late.token).ok)
  assert.equal(getPerson(w,6).treatId,undefined)
  assert.equal(getPerson(w,10).health,getPerson(before,10).health+20)
})

test('invalid treatment targets, duplicates and impossible schedules cannot be imported',()=>{
  const w=admitted()
  assign(w)
  for(const change of [
    (p)=>p.treatId=6, (p)=>p.treatId=2, (p)=>delete p.treatId,
    (p)=>p.ordered=true, (p)=>p.activityUntil++, (p)=>p.activity='work',
    (p,v)=>Object.assign(getPerson(v,12),{activity:p.activity,treatId:10,activityStart:36,activityUntil:46})
  ]) {
    const v=structuredClone(w)
    change(getPerson(v,6),v)
    assert.throws(()=>restore(v))
  }
})
