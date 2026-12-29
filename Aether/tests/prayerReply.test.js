import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,answerPrayer,cast,createWorld,getPerson,nursery,pendingPrayer,prayerReply,PRAYERS
} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

function opening(at=14){
  const w=createWorld(228)
  advance(w,at)
  assert.equal(pendingPrayer(w).person.id,9)
  return w
}
const restore=w=>unpack(pack(w,defaults)).w

test('each prayer has two distinct short replies drawn from the request actually answered',()=>{
  const lines=new Set()
  for(const [type,request] of PRAYERS.entries())for(const kind of ['grant','trial']){
    const w=opening(14.25),p=getPerson(w,9)
    w.prayer.type=type
    w[request.pay]=request.cost
    assert.ok(answerPrayer(w,p.id,kind).ok)
    const reply=prayerReply(w,p)
    assert.equal(reply.kind,kind)
    assert.equal(reply.title,request.name)
    assert.equal(reply.at,14.25)
    assert.equal(reply.until,20.25)
    assert.ok(reply.line.length>4&&reply.line.length<=22)
    lines.add(reply.line)
    assert.equal(prayerReply(w,getPerson(w,14)),null)
    assert.equal(prayerReply(w,null),null)
    assert.equal(w.prayer,null)
    const reloaded=restore(w)
    assert.deepEqual(prayerReply(reloaded,getPerson(reloaded,9)),reply)
  }
  assert.equal(lines.size,2*PRAYERS.length)
})

test('late answers survive a reload, use simulation time and expire on the fractional boundary',()=>{
  const w=opening(14.25), p=getPerson(w,9)
  assert.ok(answerPrayer(w,p.id,'grant').ok)
  const original=prayerReply(w,p)
  assert.match(original.line,/같이 먹자/)
  const saved=structuredClone(w)
  original.line='edited'
  assert.notEqual(prayerReply(w,p).line,original.line)
  assert.deepEqual(w,saved)
  const loaded=restore(w)
  advance(loaded,5.999)
  assert.ok(prayerReply(loaded,getPerson(loaded,9)))
  advance(loaded,.001)
  assert.equal(loaded.time,20.25)
  assert.equal(prayerReply(loaded,getPerson(loaded,9)),null)
  assert.equal(loaded.prayerResponse,undefined)
  assert.deepEqual(restore(loaded),loaded)
})

test('unanswered, unaffordable, stale and repeated requests cannot create or replace a line',()=>{
  const w=opening(), p=getPerson(w,9)
  w.food=0
  assert.equal(answerPrayer(w,9,'grant').ok,false)
  assert.equal(answerPrayer(w,14,'trial').ok,false)
  assert.equal(prayerReply(w,p),null)
  assert.ok(answerPrayer(w,9,'trial').ok)
  const trial=prayerReply(w,p)
  assert.match(trial.line,/아이들 몫/)
  assert.equal(answerPrayer(w,9,'grant').ok,false)
  assert.deepEqual(prayerReply(w,p),trial)
  const expired=opening()
  advance(expired,100)
  assert.equal(answerPrayer(expired,9,'grant').ok,false)
  assert.equal(prayerReply(expired,getPerson(expired,9)),null)
})

test('admission or death clears speech immediately, and children never inherit it',()=>{
  for(const power of ['bolt','meteor']){
    const w=opening(), p=getPerson(w,9)
    assert.ok(answerPrayer(w,p.id,'grant').ok)
    w.faith=1000
    assert.ok(cast(w,power,p.id).ok)
    assert.equal(prayerReply(w,p),null)
    assert.equal(w.prayerResponse,undefined)
    assert.deepEqual(restore(w),w)
  }
  const w=opening()
  w.prayer.personId=17
  answerPrayer(w,17,'grant')
  assert.equal(prayerReply(w,getPerson(w,17)),null)
  assert.equal(w.prayerResponse,undefined)
})

test('replies reject invalid imported data and never accept text as a saved line',()=>{
  const w=opening()
  answerPrayer(w,9,'grant')
  for(const fields of [{personId:9999},{personId:19},{type:-1},{type:PRAYERS.length},
    {type:'5'},{kind:'__proto__'},{at:15},{at:8},{at:'14'},{line:'<img>'}]){
    const copy=structuredClone(w)
    Object.assign(copy.prayerResponse,fields)
    assert.throws(()=>restore(copy))
  }
  for(const value of [null, [], {},'grant']){
    w.prayerResponse=value
    assert.throws(()=>restore(w))
  }
})

for(const kind of ['grant','trial']){
  test(kind+' produces the same family, conversations, work, RNG and timing as a save predating replies',()=>{
    const w=opening()
    assert.ok(answerPrayer(w,9,kind).ok)
    const before=structuredClone(w)
    delete before.prayerResponse
    const old=restore(before)
    assert.deepEqual(old,before)
    assert.equal(prayerReply(old,getPerson(old,9)),null)
    for(const t of [14.5,17,20,21,36,64,132,162,180]){
      advance(w,t-w.time)
      advance(old,t-old.time)
      const observed=structuredClone(w)
      if(t<20)delete observed.prayerResponse
      assert.deepEqual(observed,old)
      if(t===162)assert.equal(nursery(w).get(23),kind==='grant'?9:16)
    }
    assert.equal(getPerson(w,23).name,'지유')
    assert.deepEqual(getPerson(w,23).parents,kind==='grant'?[14,9]:[16,15])
  })
}
