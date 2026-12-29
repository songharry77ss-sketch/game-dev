import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,cast,createWorld,editPerson,getPerson,mindView,orderLife} from '../src/sim.js'
import {catchUpAsync,defaults,pack,unpack} from '../src/save.js'

// The song helper imports its panel stylesheet. Keep the real encounter logic
// in this headless test and ignore just that non-JavaScript import.
const style=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>style.deregister())
const actor=(w,id)=>({id,p:getPerson(w,id),action:'harvest'})
const show=(w,a)=>perform([a],w,a.p.homeId,a.id)
const restore=w=>unpack(pack(w,defaults)).w

test('the widower remembers his spouse before and during the spoken line, including after offline recovery',async t=>{
  const now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const w=advance(createWorld(228),650),resumed=restore(w)
  advance(w,304)
  const a=actor(w,11)
  show(w,a)
  assert.equal(a.quote,'')
  assert.equal(mindView(w,a.p).thought,'이 밭에 오니 더 그리워.')
  assert.equal(a.face.expression,'sad')
  advance(w,4)
  await catchUpAsync(resumed,defaults,now-308000)
  assert.deepEqual(resumed,w)
  for(const world of [w,resumed,restore(resumed)]){
    const b=actor(world,11)
    show(world,b)
    assert.equal(b.quote,'하늘아, 네가 심은 게 다 익었어.')
    assert.equal(b.face.expression,'sad')
    assert.equal(b.face.speaking,true)
  }
  advance(w,3)
  a.action=a.p.activity
  show(w,a)
  assert.equal(a.quote,'')
  assert.equal(a.face.speaking,false)
})

test('addressing a lost spouse respects Korean endings and does not attach a guessed particle to other names',()=>{
  const initial=advance(createWorld(228),824)
  for(const [name,call] of [['하늘','하늘아,'],['수아','수아야,'],['Luna','Luna,'],['루나✨','루나✨,']]){
    const w=structuredClone(initial)
    assert.ok(editPerson(w,12,{name}).ok)
    advance(w,38)
    if(name==='Luna')assert.equal(mindView(w,getPerson(w,11)).thought,'Luna, 함께 나눈 이야기가 그리워.')
    advance(w,95)
    const a=actor(w,11)
    show(w,a)
    assert.equal(a.quote,call+' 네가 심은 게 다 익었어.')
    assert.equal(a.face.expression,'sad')
  }
})

function family(){
  const w=advance(createWorld(277),201)
  assert.ok(orderLife(w,2,'farm').ok)
  return advance(w,8)
}
test('one paused frame responds immediately to renaming, hospitalization and death',()=>{
  const w=family(),a=actor(w,2)
  show(w,a)
  assert.match(a.quote,/^하람한테/)
  assert.ok(editPerson(w,1,{name:'소율'}).ok)
  show(w,a)
  assert.match(a.quote,/^소율한테/)
  assert.ok(cast(w,'bolt',1).ok)
  show(w,a)
  assert.match(a.quote,/소율한테 밭 걱정/)
  assert.equal(a.face.expression,'worried')
  assert.ok(cast(w,'bolt',1).ok)
  show(w,a)
  assert.equal(a.quote,'소율아, 네가 심은 게 다 익었어.')
  assert.equal(a.face.expression,'sad')
  assert.equal(w.time,209)
  assert.ok(cast(w,'bolt',2).ok)
  a.action=a.p.activity
  show(w,a)
  assert.equal(a.action,'hospital')
  assert.equal(a.quote,'')
  assert.equal(a.face.expression,'hurt')
})

test('a shocked reaper does not keep speaking the previous harvest line',()=>{
  const w=family(),a=actor(w,2)
  show(w,a)
  const first=a.quote
  cast(w,'fire',2)
  show(w,a)
  assert.notEqual(a.quote,first)
  assert.equal(a.quote,mindView(w,a.p).thought)
  assert.equal(a.face.expression,'surprised')
})

test('inheriting a vacant plot does not create a personal loss for a new resident',()=>{
  const w=advance(createWorld(277),141)
  cast(w,'meteor',null,[1,2,17,22])
  cast(w,'bolt',17)
  advance(w,60)
  const {personId}=cast(w,'life',null,undefined,{name:'샛별',age:18})
  const a=actor(w,personId)
  assert.equal(a.p.homeId,1)
  assert.ok(orderLife(w,personId,'farm').ok)
  advance(w,8)
  show(w,a)
  assert.match(mindView(w,a.p).reason,/하람/)
  assert.doesNotMatch(a.quote,/그리워|네가 심은/)
  assert.notEqual(a.face.expression,'sad')
  delete w.homes[0].plot.farmerId
  const old=restore(w),b=actor(old,personId)
  show(old,b)
  assert.doesNotMatch(b.quote,/하람|그리워|네가 심은/)
  assert.doesNotMatch(mindView(old,b.p).reason,/하람/)
})
