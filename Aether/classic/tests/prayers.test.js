import test from 'node:test'
import assert from 'node:assert/strict'
import {advance, cast,createWorld,getPerson,pendingPrayer,answerPrayer} from '../src/sim.js'
import {pack,unpack,defaults} from '../src/save.js'
test('The player can design a child, preserve their identity through saving, and assign a future job',()=>{
  const w=createWorld(7)
  const res=cast(w,'life',null,[],{name:'가을별',sex:'여',age:0,job:'scholar',trait:'curious'})
  assert.ok(res.ok)
  const p=getPerson(unpack(pack(w,defaults)).w,res.personId)
  assert.equal(p.age,0);assert.equal(p.name,'가을별');assert.equal(p.sex,'여');assert.equal(p.trait,'curious')
  assert.equal(p.job,'scholar');assert.equal(p.auto,false)
  const faith=w.faith
  assert.equal(cast(w,'life',null,[],{name:'<a>'}).ok,false)
  assert.equal(w.faith,faith)
})
test('A prayer can be granted only once, and the cost only applies on success',()=>{
  const w=createWorld(7)
  advance(w,14)
  const {person}=pendingPrayer(w)
  const old=person.happiness
  w.food=0
  assert.ok(!answerPrayer(w,person.id,'grant').ok)
  assert.equal(old,person.happiness)
  w.food=50
  assert.ok(answerPrayer(w,person.id,'grant').ok)
  assert.equal(w.food,15)
  assert.equal(person.happiness,100)
  assert.ok(!pendingPrayer(w))
  assert.ok(!answerPrayer(w,person.id,'grant').ok)
  assert.equal(w.food,15)
  assert.equal(unpack(pack(w,defaults)).w.answers,1)
})
test('A trial stops work and changes the history of the selected resident',()=>{
  const w=createWorld()
  advance(w,24)
  const {person}=pendingPrayer(w)
  const h=person.happiness
  assert.ok(answerPrayer(w,person.id,'trial').ok)
  assert.equal(person.happiness,h-35)
  assert.equal(person.stunnedUntil,w.time+10)
  assert.match(person.history[0].text,/시련/)
})
