import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,cast,createWorld,getPerson,lifeView,pendingPrayer,prayerReply,research} from '../src/sim.js'
import {sharedStory} from '../src/bonds.js'
import {defaults,pack,unpack} from '../src/save.js'

const restore=w=>unpack(pack(w,defaults)).w
const arrivals=w=>w.logs.filter(e=>e.type==='care'&&e.personId===6&&e.text.includes('미르')).map(e=>e.time)
const visits=w=>sharedStory(w,10,13).filter(e=>e.kind==='visit').map(e=>e.at)
function admitted(seed){
  const w=advance(createWorld(seed),17)
  assert.ok(cast(w,'bolt',10).ok)
  return w
}
function treatment(){
  const w=advance(admitted(9),19)
  assert.equal(pendingPrayer(w).person.id,6)
  assert.ok(research(w,0,6).lead.treatment)
  assert.equal(getPerson(w,6).treatId,10)
  assert.equal(getPerson(w,13).visitId,10)
  return w
}

test('a trial for Arin during treatment can be saved immediately or during recovery',()=>{
  for(const at of [36,39.875,40,45.5]){
    const w=advance(treatment(),at-36)
    const p=getPerson(w,6),patient=getPerson(w,10)
    const {health}=patient,{faith}=w
    assert.ok(answerPrayer(w,6,'trial').ok)
    assert.equal(w.faith,faith+35)
    assert.equal(patient.health,health)
    assert.equal(patient.admittedUntil,49)
    assert.equal(lifeView(w,patient).healerId,0)
    assert.equal(lifeView(w,patient).visitorId,13)
    assert.equal(p.treatId,undefined)
    assert.equal(p.activity,'rest')
    assert.equal(p.stunnedUntil,at+10)
    assert.equal(prayerReply(w,p).kind,'trial')
    const resumed=restore(w)
    assert.deepEqual(resumed,w)
    advance(w,60-at)
    for(const t of [at+1,at+6,60]){
      advance(resumed,t-resumed.time)
      assert.deepEqual(restore(resumed),resumed)
    }
    assert.deepEqual(resumed,w)
    assert.deepEqual(arrivals(w),at<40?[]:[40])
    assert.deepEqual(visits(w),[24])
    assert.equal(patient.admittedUntil,0)
    assert.equal(getPerson(w,13).visitId,0)
  }
})

test('granting the same prayer leaves both bedside schedules intact',()=>{
  const w=treatment()
  assert.ok(answerPrayer(w,6,'grant').ok)
  const resumed=advance(restore(w),4)
  const v=lifeView(resumed,getPerson(resumed,10))
  assert.deepEqual([v.healerId,v.atBedside,v.visitorId],[6,true,13])
  assert.deepEqual(arrivals(resumed),[40])
  advance(resumed,9)
  assert.equal(getPerson(resumed,10).admittedUntil,0)
  assert.deepEqual(restore(resumed),resumed)
})

test('a trial interrupts Danu’s visit without inventing or erasing a prior meeting',()=>{
  for(const at of [21,23.875,24]){
    const w=advance(admitted(29),at-17)
    assert.equal(pendingPrayer(w).person.id,13)
    assert.equal(getPerson(w,13).visitId,10)
    assert.ok(answerPrayer(w,13,'trial').ok)
    const resumed=restore(w)
    const patient=getPerson(resumed,10)
    assert.equal(getPerson(resumed,13).activity,'rest')
    assert.equal(lifeView(resumed,patient).visitorId,0)
    advance(resumed,35-at)
    assert.deepEqual(visits(resumed),at<24?[]:[24])
    assert.equal(!!patient.links.find(f=>f.id===13).thanks,at>=24)
    assert.equal(patient.admittedUntil,49)
    assert.deepEqual(restore(resumed),resumed)
  }
})
