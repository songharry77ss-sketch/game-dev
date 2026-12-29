import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,cast} from '../src/sim.js'
import {foretell,horizon} from '../src/fate.js'

test('Same instant, two futures. Preview changes neither the island nor the next random choice.',()=>{
  const w=createWorld(277)
  advance(w,17.375)
  const before=JSON.stringify(w)
  const gift=foretell(w,10,'bless'),storm=foretell(w,10,'bolt')
  assert.equal(gift.cost,10)
  assert.equal(storm.cost,12)
  assert.equal(gift.health,100)
  assert.ok(storm.health<gift.health)
  assert.equal(storm.visitor,w.people.find(p=>p.id===13).name)
  assert.equal(JSON.stringify(w),before)
  assert.deepEqual(foretell(w,10,'bolt'),storm)
  cast(w,'bolt',10)
  advance(w,horizon)
  assert.deepEqual(w.people.find(p=>p.id===10),storm.person)
})
test('Mir’s portrait can inspect the projected building site without touching the real one',()=>{
  const w=advance(createWorld(),11.375)
  const before=structuredClone(w)
  const preview=foretell(w,10,'bless',(p,future)=>{
    assert.equal(p.activity,'build')
    assert.equal(future.time,w.time+horizon)
    assert.notEqual(future.homes,w.homes)
    assert.ok(future.homes[p.homeId-1].progress>0)
    return 'happy'
  })
  assert.equal(preview.expression,'happy')
  assert.deepEqual(w,before)
})
test('Foresight discloses fatal damage and checks faith',()=>{
  const w=createWorld(277)
  w.people[0].health=1
  const id=w.people[0].id
  assert.equal(foretell(w,id,'bolt').dead,true)
  assert.equal(w.dead.length,0)
  w.faith=9
  assert.ok(foretell(w,id,'bless').locked)
  assert.equal(foretell(w,id,'meteor'),null)
  assert.equal(foretell(w,-1,'bless'),null)
})
