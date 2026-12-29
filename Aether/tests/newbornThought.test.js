import assert from 'node:assert/strict'
import test from 'node:test'
import {createWorld,advance,answerPrayer,upgrade,getPerson,editPerson,mindView} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

function birth({stall=false,rescue=false}={}){
  const w=createWorld(228)
  advance(w,14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  if(stall)assert.ok(upgrade(w,'clinic').ok)
  advance(w,5)
  if(rescue)assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,6)
  return w
}
const thought=w=>mindView(w,getPerson(w,9)).thought
test('a parent recalls finishing the house, even after a reload, but not a stalled job',()=>{
  for(const [mode,built] of [[{},true],[{stall:true},false],[{stall:true,rescue:true},true]]){
    const w=birth(mode)
    const line=built?'지유야, 집을 넓히길 잘했어.':'지유야, 얼른 가서 안아 보고 싶어.'
    const saved=unpack(pack(w,defaults)).w
    assert.equal(thought(saved),line)
    assert.equal(thought(w),line)
    assert.deepEqual(saved,w)
    assert.equal(mindView(w,getPerson(w,14)).thought,'아가야, 편히 쉬렴.')
    advance(w,9)
    assert.notEqual(thought(w),line)
  }
})
test('the working parent remembers the real child name and prioritizes immediate needs',()=>{
  const w=birth()
  assert.ok(editPerson(w,23,{name:'봄'}).ok)
  assert.match(thought(w),/^봄아, /)
  assert.ok(editPerson(w,23,{name:'June'}).ok)
  assert.match(thought(w),/^June, /)
  getPerson(w,9).hunger=90
  assert.doesNotMatch(thought(w),/June/)
})
