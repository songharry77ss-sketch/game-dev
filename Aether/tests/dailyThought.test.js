import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,cast,createWorld,getPerson,lifeView,mindView} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'
import {rainPeer} from '../src/sowingRain.js'

// Exercise the same speech bubbles as the observer without loading panel CSS.
const style=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>style.deregister())
const thought=(w,id)=>mindView(w,getPerson(w,id)).thought
const detail=(w,id)=>lifeView(w,getPerson(w,id)).detail
const restore=w=>unpack(pack(w,defaults)).w
let snapshot
const future=()=>structuredClone(snapshot??=advance(createWorld(277),15222))
function speak(w,id){
  const a={id,p:getPerson(w,id),action:'sow'}
  perform([a],w,a.p.homeId,id)
  return a
}

test('a sudden shower reaches both future fields and the speech bubbles immediately, including on resume',()=>{
  const w=future()
  assert.deepEqual([w.era,w.seed,w.births,w.deaths],[9,711892799,191,145])
  for(const id of [160,193])assert.equal(speak(w,id).quote,'이제 비가 오면 좋겠어.')
  assert.ok(cast(w,'rain',160,[160]).ok)
  const before=structuredClone(w)
  for(const world of [w,restore(w)])for(const id of [160,193]){
    const a=speak(world,id)
    assert.equal(a.quote,id===160?'비다! 때맞춰 내려 줘서 고마워.':'좋아, 우리 밭에도 비가 와!')
    assert.equal(a.face.expression,'happy')
    assert.equal(a.quote,thought(world,id))
  }
  assert.deepEqual(w,before)
})

test('a farmer can look at another household, then return to the first wish',()=>{
  const w=future()
  const asker=getPerson(w,160), neighbour=getPerson(w,193)
  assert.equal(rainPeer(w,asker),undefined)
  assert.ok(cast(w,'rain',160,[160]).ok)
  assert.equal(rainPeer(w,asker),neighbour)
  assert.equal(rainPeer(w,neighbour),asker)
  assert.equal(rainPeer(restore(w),asker)?.id,193)
  neighbour.stunnedUntil=w.time+1
  assert.equal(rainPeer(w,asker)?.id,178)
  advance(w,3)
  assert.equal(rainPeer(w,neighbour),undefined)
  assert.equal(rainPeer(w,asker),undefined)
})

test('Haneul remembers rain that started before sowing, even if it just stopped',()=>{
  const start=advance(createWorld(228),777)
  for(const at of [null,777,800,822]){
    const w=structuredClone(start)
    if(at!==null){
      advance(w,at-w.time)
      assert.ok(cast(w,'rain',12).ok)
    }
    advance(w,822-w.time)
    const a=speak(w,12)
    assert.equal(a.p.name,'하늘')
    if(at===null)assert.equal(a.quote,'이제 비가 오면 좋겠어.')
    else if(at===822)assert.match(a.quote,/고마워/)
    else {
      assert.match(a.quote,/촉촉/)
      assert.match(mindView(w,a.p).reason,at===777?/비가 그친/:/단비에 젖은/)
    }
  }
})

test('a hungry child looks forward to a meal, then returns to learning instead of talking about work',()=>{
  const early=advance(createWorld(277),87)
  assert.equal(getPerson(early,20).activity,'sing')
  assert.equal(thought(early,20),'배고파. 밥은 언제 먹지?')
  const w=future()
  const child=getPerson(w,210)
  assert.deepEqual([child.age,child.activity],[11,'social'])
  assert.equal(thought(w,210),'배에서 자꾸 꼬르륵 소리가 나.')
  assert.equal(thought(w,150),'배가 고파서 일에 집중이 안 돼.')
  advance(w,3)
  assert.equal(child.activity,'eat')
  assert.match(thought(w,210),/밥 먹을 시간/)
  assert.match(detail(w,210),/혼자/)
  advance(w,8)
  assert.equal(mindView(w,child).mentorId,190)
  assert.match(mindView(w,child).reason,/생체 소재공 소라/)
})

test('shared meals require a relative in the same household on the same eating shift',()=>{
  const w=advance(createWorld(277),75)
  const a=getPerson(w,9),b=getPerson(w,14)
  assert.equal(a.partnerId,b.id)
  assert.match(detail(w,9),/가족과 함께/)
  assert.match(detail(w,14),/가족과 함께/)
  const unsure=structuredClone(w)
  getPerson(unsure,14).stunnedUntil=w.time+2
  assert.doesNotMatch(detail(unsure,9),/가족|혼자/)
  const stranger=structuredClone(w)
  for(const id of [9,14])getPerson(stranger,id).partnerId=null
  assert.doesNotMatch(detail(stranger,9),/가족|혼자/)
  const moved=structuredClone(w)
  getPerson(moved,14).homeId=1
  assert.match(detail(moved,9),/혼자/)
  const empty=structuredClone(w)
  empty.food=0
  assert.match(detail(empty,9),/먹을 것이 더 필요/)
  assert.doesNotMatch(thought(empty,9),/배가 좀 차/)
  advance(w,16)
  assert.equal(getPerson(w,21).age,1)
  assert.equal(getPerson(w,21).activity,'eat')
  assert.doesNotMatch(detail(w,20),/가족|혼자/)
  advance(w,232-w.time)
  assert.equal(getPerson(w,6).activity,'eat')
  assert.equal(lifeView(w,getPerson(w,6)).childId,25)
  assert.doesNotMatch(detail(w,5),/가족|혼자/)
})

test('a couple in the future village can actually share a meal while another household eats separately',()=>{
  const w=future()
  const a=getPerson(w,165),b=getPerson(w,166)
  assert.equal(a.partnerId,b.id)
  assert.equal(b.activity,'work')
  assert.match(detail(w,165),/혼자/)
  advance(w,33)
  assert.equal(getPerson(w,179).partnerId,180)
  assert.match(detail(w,179),/가족과 함께/)
  assert.match(detail(w,180),/가족과 함께/)
})
