import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,cast,advance} from '../src/sim.js'
import {pack,unpack,defaults} from '../src/save.js'

test('An archival portrait remembers the original era after progress and a save reload',()=>{
  const w=createWorld(277)
  cast(w,'bolt',1)
  cast(w,'bolt',1)
  assert.equal(w.dead[0].diedEra,0)
  advance(w,160)
  assert.ok(w.era>0)
  const memorial=unpack(pack(w,defaults)).w.dead.find(p=>p.id===1)
  assert.equal(memorial.diedEra,0)
  // Older saves have no portrait era. Avoid inventing a date for them.
  delete w.dead[0].diedEra
  assert.doesNotThrow(()=>unpack(pack(w,defaults)))
})
test('Reject impossible dates on commemorative portraits',()=>{
  const w=createWorld(277)
  cast(w,'bolt',1)
  cast(w,'bolt',1)
  for(const era of [1,10,-1,0.1,'0',null]){
    w.dead[0].diedEra=era
    assert.throws(()=>unpack(pack(w,defaults)))
  }
  delete w.dead[0].diedEra
  w.people[0].diedEra=0
  assert.throws(()=>unpack(pack(w,defaults)))
})
