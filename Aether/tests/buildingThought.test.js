import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,editPerson,getPerson,mindView,orderLife} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'
import {step} from '../src/paths.js'

test('a builder looks for a sunny spot for their actual child, even after a saved name change',()=>{
  const w=createWorld(277)
  assert(orderLife(w,5,'build').ok)
  const p=getPerson(w,5)
  advance(w,6)
  assert.match(mindView(w,p).thought,/가죽/)
  advance(w,7)
  assert.equal(mindView(w,p).thought,'은우 자리는 햇볕 드는 쪽으로.')
  assert(editPerson(w,19,{name:'솔'}).ok)
  const loaded=unpack(pack(w,defaults)).w
  const parent=getPerson(loaded,5)
  assert.equal(mindView(loaded,parent).thought,'솔 자리는 햇볕 드는 쪽으로.')
  getPerson(loaded,19).homeId=1
  assert.equal(mindView(loaded,parent).thought,'아린과 저녁을 같이 먹어야지.')
})
test('a shocked builder stops walking and using the hammer before thinking about the roof',()=>{
  const w=createWorld(277)
  advance(w,33)
  const p=getPerson(w,10)
  assert(cast(w,'fire',10).ok)
  const actor={p,action:'build',frame:0,x:24,y:68}
  step(actor,.2,w.time,null,w)
  assert.equal(actor.action,'scared')
  assert.equal(actor.x,24)
  assert.equal(actor.y,68)
  assert.match(mindView(w,p).thought,/쉬자/)
})
