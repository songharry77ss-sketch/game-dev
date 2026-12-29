import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,getPerson,mindView} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w

test('mutual friends remember a death by name, in proportion to their bond',()=>{
  const w=createWorld(277)
  advance(w,17)
  const close=reload(w),oneSided=reload(w)
  getPerson(oneSided,13).links=[]
  for(const id of [10,13])getPerson(close,id).links[0].affinity=91
  for(const island of [w,close,oneSided])cast(island,'meteor',13)
  const survivor=getPerson(w,10),departed=getPerson(w,13)
  assert.deepEqual(departed.friendIds,[10])
  assert.equal(survivor.griefId,13)
  assert.ok(survivor.griefUntil>w.time)
  assert.ok(survivor.griefUntil<getPerson(close,10).griefUntil)
  assert.ok(survivor.happiness>getPerson(close,10).happiness)
  assert.equal(getPerson(oneSided,10).griefUntil,0)
  const mind=mindView(w,survivor)
  assert.ok(mind.thought.includes(departed.name))
  assert.match(mind.reason,/친구/)
  assert.doesNotMatch(mind.reason,/가족/)
  assert.ok(survivor.history.some(h=>h.text.includes('친구 '+departed.name)))
  assert.deepEqual(reload(w),w)
  const bad=structuredClone(w)
  getPerson(bad,13).friendIds=['10']
  assert.throws(()=>reload(bad))
  advance(w,survivor.griefUntil-w.time)
  assert.equal(survivor.griefId,undefined)
})

test('a spouse remains the focus when a friend dies at the same time',()=>{
  for(const order of [[7,12],[12,7]]){
    const w=createWorld(277)
    advance(w,32)
    const p=getPerson(w,8)
    assert.equal(p.partnerId,7)
    assert.equal(p.links[0].id,12)
    for(const id of order)cast(w,'meteor',id)
    assert.equal(p.griefId,7)
    assert.equal(p.griefUntil,w.time+48)
    assert.equal(p.mood,'low')
    assert.ok(mindView(w,p).thought.includes(getPerson(w,7).name))
    assert.match(mindView(w,p).reason,/가족/)
    assert.deepEqual(getPerson(w,12).friendIds,[8])
    assert.deepEqual(reload(w),w)
  }
})
