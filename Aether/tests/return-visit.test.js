import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,createWorld,getPerson,cast,mindView} from '../src/sim.js'
import {keepingPromise} from '../src/minds.js'
import {defaults,pack,unpack} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w

test('A promise between neighbours is remembered and fulfilled only after they arrive',()=>{
  const w=createWorld(277)
  advance(w,17)
  cast(w,'bolt',10)
  advance(w,129)
  const next=reload(w)
  assert.equal(getPerson(next,10).partnerId,13)
  assert.equal(getPerson(next,10).links[0].promise,true)
  assert.match(mindView(next,getPerson(next,10)).memory,/약속/)
  cast(next,'bolt',13)
  advance(next,4)
  const here=reload(next)
  assert.equal(getPerson(here,10).visitId,13)
  assert.ok(keepingPromise(getPerson(here,10)))
  advance(here,2)
  assert.equal(getPerson(here,10).links[0].keptAt,undefined)
  advance(here,1)
  const saved=reload(here)
  assert.equal(getPerson(saved,10).links[0].keptAt,153)
  assert.ok(keepingPromise(getPerson(saved,10)))
  assert.match(getPerson(saved,10).history[0].text,/약속/)
  assert.match(getPerson(saved,13).history[0].text,/약속/)
  advance(saved,42)
  assert.ok(!keepingPromise(getPerson(saved,10)))
  assert.doesNotThrow(()=>reload(saved))
  getPerson(saved,10).links[0].keptAt=saved.time+1
  assert.throws(()=>reload(saved))
})
