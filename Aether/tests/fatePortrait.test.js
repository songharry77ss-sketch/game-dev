import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,answerPrayer,cast,createWorld,getPerson,mindView,orderLife,upgrade} from '../src/sim.js'
import {foretell,horizon} from '../src/fate.js'
import {harvestRemembrance,missingTimber,parentMoment} from '../src/minds.js'

// Import the portrait code used by the game. Only the song panel CSS is skipped.
const style=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {expression}=await import('../src/encounters.js').finally(()=>style.deregister())

function preview(source,id,power,portrait=expression){
  const before=structuredClone(source)
  const story=foretell(source,id,power,portrait)
  assert.deepEqual(source,before)
  assert.notEqual(story.person,getPerson(source,id))
  // Play the choice separately to verify the portrait against the real outcome.
  const future=structuredClone(source)
  assert.ok(cast(future,power,id).ok)
  advance(future,horizon)
  const p=getPerson(future,id)
  assert.equal(story.time,future.time)
  assert.deepEqual(story.person,p)
  assert.equal(story.expression,expression(p,future))
  return {story,future,p}
}

function village(at){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  return advance(w,at-14)
}

test('a timber shortage in the projected household takes priority over a blessing',()=>{
  const w=village(121)
  assert.ok(orderLife(w,14,'build').ok)
  assert.ok(upgrade(w,'clinic').ok)
  assert.equal(missingTimber(w,getPerson(w,14)),0)
  const {story,future,p}=preview(w,14,'bless')
  assert.equal(missingTimber(future,p),8)
  assert.equal(story.expression,'worried')
  assert.equal(story.line,'“마무리할 나무가 모자라네.”')
  assert.equal(expression(p,w),'happy')
})

test('the forecast sees the newborn and the roof at the moment Ian becomes a father',()=>{
  const w=village(117)
  assert.equal(getPerson(w,23),undefined)
  // A blessing can produce the same smile on its own. Check that the
  // portrait actually receives the new family, not just the child's ID.
  const {story}=preview(w,9,'bless',(p,projected)=>{
    assert.equal(parentMoment(projected,p).baby.name,'지유')
    assert.equal(projected.homes[p.homeId-1].level,2)
    assert.equal(getPerson(w,23),undefined)
    return expression(p,projected)
  })
  assert.equal(story.time,132)
  assert.equal(story.expression,'happy')
  assert.equal(story.line,'“지유야, 집을 넓히길 잘했어.”')
  assert.equal(getPerson(w,23),undefined)
})

test('an admitted resident looks hurt and remains shaken after an early discharge',()=>{
  const w=advance(createWorld(277),17.375)
  const untouched=structuredClone(w)
  const storm=preview(w,10,'bolt').story
  assert.equal(storm.status,'입원 중')
  assert.equal(storm.expression,'hurt')
  assert.equal(storm.visitor,'단우')
  preview(w,10,'bless')
  assert.deepEqual(w,untouched)
  assert.ok(cast(w,'bolt',10).ok)
  const recovery=preview(w,10,'bless').story
  assert.equal(recovery.status,'퇴원')
  assert.equal(recovery.health,100)
  assert.equal(recovery.expression,'worried')
  assert.equal(getPerson(w,10).activity,'hospital')
})

test('unaffordable powers and a fatal second strike never request a living portrait',()=>{
  const w=advance(createWorld(277),17.375)
  assert.ok(cast(w,'bolt',10).ok)
  const before=structuredClone(w)
  const unexpected=()=>assert.fail('no portrait callback expected')
  const fatal=foretell(w,10,'bolt',unexpected)
  assert.equal(fatal.dead,true)
  assert.equal(fatal.health,0)
  assert.equal(fatal.expression,undefined)
  assert.deepEqual(w,before)
  w.faith=9
  const poor=structuredClone(w)
  for(const power of ['bless','bolt']){
    const locked=foretell(w,10,power,unexpected)
    assert.match(locked.locked,/신앙이 부족/)
    assert.equal(locked.expression,undefined)
  }
  assert.deepEqual(w,poor)
})

test('a widower remembers who sowed the field even after the grief timer expires',()=>{
  const w=advance(createWorld(228),943)
  const {story,future,p}=preview(w,11,'bless')
  assert.equal(p.activity,'harvest')
  assert.ok(p.griefUntil<future.time)
  assert.equal(harvestRemembrance(future,p).lost.name,'하늘')
  assert.equal(mindView(future,p).thought,'하늘아, 네가 심은 게 다 익었어.')
  assert.equal(story.expression,'sad')
})
