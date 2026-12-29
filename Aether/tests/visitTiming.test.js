import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,cast,createWorld,getPerson,lifeView,mindView,orderLife} from '../src/sim.js'
import {sharedStory} from '../src/bonds.js'
import {pack,unpack,defaults} from '../src/save.js'

const css=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>css.deregister())
const restore=w=>unpack(pack(w,defaults)).w
function world(at){
  const w=advance(createWorld(277),17)
  assert.ok(cast(w,'bolt',10).ok)
  return advance(w,at-17)
}
function voices(w,patient=10,visitor=13){
  const pair=[patient,visitor].map(id=>{
    const p=getPerson(w,id)
    return {id,p,x:50,y:50,action:p.activity}
  })
  perform(pair,w,null,patient)
  return pair.map(a=>a.quote)
}
const visits=w=>sharedStory(w,10,13).filter(e=>e.kind==='visit').map(e=>e.at)

test('departure does not imply bedside contact, even when restored a fraction before arrival',()=>{
  const w=restore(world(23.875)),mir=getPerson(w,10),danu=getPerson(w,13)
  assert.equal(mindView(w,mir).thought,'단우 얼굴을 얼른 보고 싶어.')
  assert.match(mindView(w,mir).reason,/친구가 병문안을 오고/)
  assert.match(mindView(w,danu).reason,/병문안을 가고/)
  assert.match(lifeView(w,mir).detail,/단우가 병문안을 오고/)
  assert.match(lifeView(w,danu).detail,/미르에게 병문안을 갑니다/)
  assert.match(mir.history[0].text,/길을 나섰/)
  assert.deepEqual(visits(w),[])
  assert.deepEqual(voices(w),['',''])
  advance(w,.125)
  assert.equal(mindView(w,mir).thought,'단우 얼굴을 보니 마음이 놓여.')
  assert.equal(mindView(w,danu).thought,'미르 곁을 조금 더 지켜야지.')
  assert.match(lifeView(w,mir).detail,/단우가 병문안을 왔습니다/)
  assert.match(lifeView(w,danu).detail,/미르의 곁을 지키며/)
  assert.match(mir.history[0].text,/손을 잡아/)
  assert.deepEqual(visits(w),[24])
  assert.deepEqual(voices(w),['','왔어. 많이 아파?'])
  assert.deepEqual(w,world(24))
})

test('turning back before arrival leaves only the departure in memory and never earns thanks',()=>{
  const w=world(22),mir=getPerson(w,10)
  assert.ok(orderLife(w,13,'rest').ok)
  advance(w,8)
  assert.equal(lifeView(w,mir).visitorId,0)
  assert.doesNotMatch(lifeView(w,mir).detail,/단우/)
  assert.doesNotMatch(mindView(w,mir).thought,/단우/)
  assert.equal(mir.links.find(f=>f.id===13).thanks,undefined)
  assert.deepEqual(visits(w),[])
  const memory=mir.history.filter(h=>h.text.includes('병문안'))
  assert.equal(memory.length,1)
  assert.match(memory[0].text,/길을 나섰/)
  assert.match(w.logs.find(e=>e.time===21&&e.personId===10).text,/병문안을 갑니다/)
  assert.deepEqual(restore(w),w)
})

test('a three-second reply survives healing past 55 health and a mid-sentence reload',()=>{
  const w=world(27),patient=getPerson(w,10)
  assert.ok(patient.health<55)
  while(w.time<30){
    assert.deepEqual(voices(w),['잠깐만 옆에 있어 줄래?',''])
    if(w.time===29){
      assert.ok(patient.health>=55)
      assert.deepEqual(voices(restore(w)),voices(w))
    }
    advance(w,.125)
  }
  assert.deepEqual(voices(w),['','천천히 쉬어. 기다릴게.'])
  advance(w,3)
  assert.deepEqual(voices(w),['우리 같이 돌아가자.',''])
})

test('family visits retain the newborn and promised return exchanges',()=>{
  for(const [at,id,lines] of [
    [121,23,[['','괜찮아, 여기 있어.'],['',''],['','조금만 더 자고 일어나자.'],['','']]],
    [146,13,[['','이번엔 내가 왔어.'],['그때 한 말, 기억하고 있었어?',''],
      ['','네가 내 손을 잡아 줬잖아.'],['그럼 오늘은 내 손 좀 잡아 줘.','']]]
  ]){
    const w=world(at)
    assert.ok(cast(w,'bolt',id).ok)
    advance(w,4)
    const mir=getPerson(w,10)
    assert.equal(mir.visitId,id)
    assert.equal(lifeView(w,mir).label,'가족 병문안 가는 중')
    assert.deepEqual(voices(w,id,10),['',''])
    for(const expected of lines){
      advance(w,3)
      assert.equal(lifeView(w,mir).label,'가족 병문안 중')
      assert.deepEqual(voices(restore(w),id,10),expected)
    }
  }
})
