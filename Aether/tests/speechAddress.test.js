import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,cast,createWorld,editPerson,getPerson,mindView,orderLife} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

const css=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>css.deregister())
const restore=w=>unpack(pack(w,defaults)).w
const view=(w,id)=>mindView(w,getPerson(w,id))
function hear(w,id,...others){
  const actors=[id,...others].map(i=>{
    const p=getPerson(w,i)
    return {id:i,p,x:50,y:50,action:p.activity}
  })
  perform(actors,w,null,id)
  return actors[0]
}

test('the same edited name reads naturally in a report and in a private thought',()=>{
  for(const [name,together] of [['단우','단우와'],['아린','아린과'],['솔'.normalize('NFD'),'솔'.normalize('NFD')+'과'],
    ['Luna','Luna 님과'],['루나✨','루나✨ 님과']]){
    const w=advance(createWorld(277),8)
    assert.ok(editPerson(w,13,{name}).ok)
    assert.equal(view(w,10).reason,together+' 첫 보금자리에 관해 이야기하고 있어요.')
    assert.ok(orderLife(w,10,'court',13).ok)
    const expected=together.endsWith('님과')?name+', 조금만 더 얘기하자.':together+' 더 오래 이야기하고 싶어.'
    assert.equal(view(restore(w),10).thought,expected)
  }
})

test('a builder can invite a renamed partner to dinner without guessing a particle',()=>{
  const w=advance(createWorld(277),42)
  assert.equal(getPerson(w,9).partnerId,14)
  assert.ok(orderLife(w,9,'build').ok)
  advance(w,14)
  assert.equal(hear(w,9).quote,'별하와 저녁을 같이 먹어야지.')
  assert.ok(editPerson(w,14,{name:'Luna'}).ok)
  assert.equal(hear(w,9).quote,'Luna, 오늘 저녁은 같이 먹자.')
})

test('a grown child harvesting a parent’s crop uses their family title and keeps the sower in the record',()=>{
  for(const [seed,time,id,farmer,title] of [[228,731,20,8,'엄마'],[277,1365,28,3,'아빠']]){
    const w=advance(createWorld(seed),time),p=getPerson(w,id)
    assert.equal(w.homes[p.homeId-1].plot.farmerId,farmer)
    assert.ok(p.parents.includes(farmer))
    const before=structuredClone(w)
    assert.equal(hear(w,id).quote,title+'한테 첫 이삭을 보여 드려야지.')
    assert.ok(view(w,id).reason.includes(getPerson(w,farmer).name))
    assert.deepEqual(w,before)
    assert.ok(cast(w,'bolt',farmer).ok)
    assert.equal(hear(restore(w),id).quote,title+'한테 밭은 걱정 마시라고 해야지.')
  }
})

test('a child addresses the visiting parent and an adult child speaks to the injured parent at the bedside',()=>{
  const child=advance(createWorld(277),8)
  assert.ok(cast(child,'bolt',17).ok)
  advance(child,4)
  assert.equal(getPerson(child,1).visitId,17)
  assert.equal(view(child,17).thought,'아빠 얼굴을 얼른 보고 싶어.')
  advance(child,3)
  assert.equal(view(child,17).thought,'아빠 얼굴을 보니 마음이 놓여.')
  for(const [id,spouse,title] of [[1,2,'아빠'],[2,1,'엄마']]){
    const w=advance(createWorld(277),430)
    assert.ok(orderLife(w,spouse,'rest').ok)
    assert.ok(cast(w,'bolt',id).ok)
    advance(w,4)
    assert.equal(getPerson(w,17).visitId,id)
    assert.equal(view(w,17).thought,title+' 얼굴을 직접 봐야 마음이 놓이겠어.')
    assert.equal(hear(w,17,id).quote,'')
    advance(w,3)
    assert.equal(view(w,17).thought,title+' 곁에 조금 더 있어야지.')
    assert.equal(hear(w,17,id).quote,title+', 많이 아프세요?')
    assert.equal(hear(w,id,17).quote,'')
    advance(w,6)
    assert.equal(hear(w,17,id).quote,'제가 여기 있을게요. 편히 쉬세요.')
  }
})

test('family titles follow the speaker even across different homes and do not apply to spouses',()=>{
  const w=advance(createWorld(277),1041)
  assert.notEqual(getPerson(w,20).homeId,getPerson(w,7).homeId)
  assert.equal(view(w,20).thought,'아빠 얼굴을 다시 보니 반갑네.')
  const couple=createWorld(277)
  assert.ok(cast(couple,'bolt',1).ok)
  advance(couple,7)
  assert.equal(getPerson(couple,2).visitId,1)
  assert.equal(view(couple,2).thought,'하람 곁에 조금 더 있어야지.')
  assert.equal(hear(couple,2,1).quote,'왔어. 많이 아파?')
})

test('a grown builder recalls the parent who helped choose timber by title',()=>{
  const w=advance(createWorld(4),1713),builder=getPerson(w,29)
  assert.equal(builder.links[0].id,15)
  assert.ok(builder.parents.includes(15))
  assert.equal(hear(w,29).quote,'아빠 말대로 곧네. 기둥으로 딱 좋아.')
  assert.ok(view(w,29).memory.includes(getPerson(w,15).name))
})
