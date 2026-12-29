import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,getPerson,orderLife,mindView} from '../src/sim.js'
import {catchUpAsync,defaults,pack,unpack} from '../src/save.js'

const restore=w=>unpack(pack(w,defaults)).w
const crop=(w,time)=>w.logs.find(e=>e.type==='harvest'&&e.time===time&&e.homeId)
const village=(seed,time)=>advance(createWorld(seed),time)

test('foraging has no planter, and a solo harvest retains its attribution without a duplicate memory',()=>{
  const w=village(277,25)
  const berries=w.logs.find(e=>e.type==='harvest')
  assert.ok(berries)
  assert.ok(!Object.hasOwn(berries,'sowerId'))
  advance(w,221)
  const e=crop(w,246)
  assert.deepEqual([e.homeId,e.sowerId,e.personId,e.food],[1,1,1,31])
  assert.equal(getPerson(w,1).history.filter(m=>m.text.includes('거뒀습니다')).length,1)
  assert.deepEqual(restore(w),w)
})

test('two orders credit the actual sower and reaper without changing the public harvest or its timing',()=>{
  const w=village(277,122)
  assert.ok(orderLife(w,1,'farm').ok)
  advance(w,10)
  assert.equal(w.homes[0].plot.farmerId,1)
  const copy=restore(w)
  advance(copy,60)
  assert.equal(copy.homes[0].plot.stage,'ripe')
  assert.ok(orderLife(copy,2,'farm').ok)
  advance(copy,11)
  const event=crop(copy,203)
  assert.equal(event.text,'소라 · 가족의 밭에서 곡식을 거뒀습니다. 식량 +25')
  assert.deepEqual([event.sowerId,event.personId,event.food],[1,2,25])
  assert.equal(getPerson(copy,2).history[0].text,'하람이 심은 곡식을 거뒀습니다. 식량 +25')
  assert.match(getPerson(copy,1).history[0].text,/소라.*결실/)
  assert.equal(copy.homes[0].plot.farmerId,undefined)
  assert.deepEqual(restore(copy),copy)
})

test('attribution does not change payment, decisions, log wording or the schedule of other events',()=>{
  const known=village(277,351),anonymous=structuredClone(known)
  delete anonymous.homes[0].plot.farmerId
  advance(known,35)
  advance(anonymous,35)
  assert.equal(crop(known,352).sowerId,17)
  assert.equal(crop(anonymous,352).sowerId,undefined)
  delete crop(known,352).sowerId
  assert.deepEqual(known.logs,anonymous.logs)
  for(const key of ['time','nextLifeLog','seed','food','faith','wood','totalKnowledge','era'])
    assert.equal(known[key],anonymous[key])
  for(const w of [known,anonymous]){
    delete getPerson(w,1).history
    delete getPerson(w,17).history
  }
  assert.deepEqual(known,anonymous)
})

test('a child grows up, plants for both parents and then a spouse across a save and offline return',async t=>{
  const now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const live=village(277,344),offline=restore(live)
  for(const [time,who,food,lot] of [[352,1,31,1],[478,2,25,1],[691,19,25,5]]){
    const frames=(time-live.time)*60
    for(let i=0;i<frames;i++)advance(live,1/60)
    const e=crop(live,time)
    assert.deepEqual([e.sowerId,e.personId,e.food,e.homeId],[17,who,food,lot])
    assert.equal(getPerson(live,who).history[0].text,'태오가 심은 곡식을 거뒀습니다. 식량 +'+food)
  }
  await catchUpAsync(offline,defaults,now-347000)
  assert.deepEqual(offline,live)
  assert.deepEqual(restore(offline),live)
  const memories=getPerson(offline,17).history.filter(m=>m.text.includes('씨앗의 결실'))
  assert.deepEqual(memories.map(m=>m.text.slice(0,2)),['은우','소라','하람'])
})

test('moving to another home does not transfer ownership of an existing crop',()=>{
  const w=village(277,1106)
  assert.equal(w.homes[3].plot.farmerId,21)
  assert.equal(getPerson(w,21).homeId,4)
  advance(w,86)
  const e=crop(w,1192)
  assert.equal(getPerson(w,21).homeId,9)
  assert.deepEqual([e.homeId,e.sowerId,e.personId,e.food],[4,21,8,30])
  assert.match(getPerson(w,8).history[0].text,/소담이 심은 곡식/)
  assert.match(getPerson(w,21).history[0].text,/루나.*결실/)
  assert.deepEqual(restore(w),w)
})

test('a surviving spouse remembers a deceased sower while the memorial stays unchanged',()=>{
  const w=village(228,862)
  assert.equal(w.homes[6].plot.farmerId,12)
  const memorial=structuredClone(getPerson(w,12))
  assert.equal(memorial.diedAt,862)
  const next=restore(w)
  advance(next,96)
  assert.equal(mindView(next,getPerson(next,11)).thought,'하늘아, 네가 심은 게 다 익었어.')
  advance(next,3)
  const e=crop(next,961)
  assert.deepEqual([e.homeId,e.sowerId,e.personId,e.food],[7,12,11,30])
  assert.equal(getPerson(next,11).history[0].text,'하늘이 심은 곡식을 거뒀습니다. 식량 +30')
  assert.deepEqual(getPerson(next,12),memorial)
  assert.deepEqual(restore(next),next)
})

test('an absent parent record cannot be replaced by a guessed household member',()=>{
  const w=village(277,141)
  for(let hit=0;hit<2;hit++)assert.ok(cast(w,'bolt',1).ok)
  assert.equal(w.dead[0].id,1)
  w.dead=[] // The bounded archive can forget an ID before an old plot is harvested.
  advance(w,60)
  const next=restore(w)
  assert.ok(getPerson(next,17).parents.includes(1))
  assert.equal(getPerson(next,1),undefined)
  assert.ok(orderLife(next,2,'farm').ok)
  advance(next,11)
  const e=crop(next,212)
  assert.ok(!Object.hasOwn(e,'sowerId'))
  assert.equal(e.food,25)
  assert.equal(getPerson(next,2).history[0].text,'가족의 밭에서 곡식을 거뒀습니다. 식량 +25')
})

test('legacy crops and records may omit IDs, but new attribution must use valid numeric IDs',()=>{
  const w=village(277,351)
  for(const id of [-1,0,1.2,'17',null,w.nextId]){
    const bad=structuredClone(w)
    bad.homes[0].plot.farmerId=id
    assert.throws(()=>restore(bad))
  }
  delete w.homes[0].plot.farmerId
  const legacy=restore(w)
  advance(legacy,1)
  const e=crop(legacy,352)
  assert.ok(!Object.hasOwn(e,'sowerId'))
  assert.deepEqual(restore(legacy),legacy)
  for(const id of [-1,0,1.2,'17',null,legacy.nextId]){
    const bad=structuredClone(legacy)
    crop(bad,352).sowerId=id
    assert.throws(()=>restore(bad))
  }
  legacy.logs.find(l=>l.type!=='harvest').sowerId=1
  assert.throws(()=>restore(legacy))
})
