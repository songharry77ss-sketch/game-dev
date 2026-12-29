import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,createWorld,editPerson,getPerson,mindView,orderLife,research} from '../src/sim.js'
import {sharedStory} from '../src/bonds.js'
import {defaults,pack,unpack} from '../src/save.js'

const restore=w=>unpack(pack(w,defaults)).w
const view=(w,id=1)=>mindView(w,getPerson(w,id))

test('a foraging question leads to the first sowing when farming arrives mid-conversation',()=>{
  for(const seed of [277,228]){
    const w=advance(createWorld(seed),117)
    assert.deepEqual([w.era,w.talk.topic,w.talk.a,w.talk.b],[0,'forage',1,13])
    advance(w,5)
    assert.equal(w.era,1)
    assert.equal(view(w).line,'어제 다녀온 숲엔 빈 가지만 남았어.')
    advance(w,3)
    assert.equal(view(w,13).line,'햇볕 드는 비탈은 어때?')
    advance(w,3)
    const {lines,line}=view(w)
    assert.match(line,/밭에서 길러/)
    assert.equal(view(w).goal,'밭 일구기')
    const saved=restore(w)
    assert.deepEqual(view(saved).lines,lines)
    advance(saved,3)
    advance(w,3)
    assert.deepEqual(saved,w)
    assert.equal(getPerson(w,1).activity,'sow')
    for(const id of [1,13]){
      assert.match(getPerson(w,id).history[0].text,/씨를 뿌리기로/)
      assert.match(view(w,id).memory,/씨를 뿌리기로/)
      assert.deepEqual(view(w,id).lines,lines)
    }
    assert.match(w.logs.find(e=>e.time===131&&e.type==='talk').text,/씨를 뿌리기로/)
    assert.match(sharedStory(w,1,13).at(-1).text,/씨 뿌리기/)
    advance(w,10)
    assert.equal(w.homes[0].plot.farmerId,1)
    assert.deepEqual(view(restore(w)).lines,lines)
  }
})

test('if Sora has already sown the field the same conversation leads to watering instead',()=>{
  const w=advance(createWorld(277),117)
  assert.ok(research(w,0).ok)
  assert.ok(orderLife(w,2,'farm').ok)
  advance(w,14)
  assert.equal(w.homes[0].plot.farmerId,2)
  assert.equal(getPerson(w,1).activity,'tend')
  assert.match(view(w).memory,/싹에 물을/)
  assert.match(view(w,13).memory,/싹에 물을/)
  assert.match(w.logs[0].text,/싹에 물을/)
  assert.match(sharedStory(w,1,13).at(-1).text,/밭의 물길/)
})

test('discovering agriculture during the last sentence preserves the words, not a stale plan',()=>{
  const w=advance(createWorld(277),65)
  assert.ok(editPerson(w,4,{job:'farmer'}).ok)
  advance(w,63.5)
  assert.equal(w.era,0)
  const {lines,line}=view(w)
  assert.equal(line,'따뜻한 쪽이 먼저 익었겠구나.')
  assert.ok(research(w,0).ok)
  assert.equal(w.era,1)
  assert.equal(view(w).line,line)
  const saved=restore(w)
  advance(saved,2.5)
  assert.equal(getPerson(saved,1).activity,'sow')
  assert.deepEqual(view(saved).lines,lines)
  assert.match(view(saved).memory,/씨를 뿌리기로/)
})

test('a gathering trip decided in the Paleolithic stays a gathering memory',()=>{
  const w=advance(createWorld(277),117)
  const {lines,memory}=view(w,12)
  assert.match(memory,/열매를 찾으러 갈 곳/)
  advance(w,24)
  const later=view(restore(w),12)
  assert.deepEqual(later.lines,lines)
  assert.equal(later.memory,memory)
})

test('remembering the new plan leaves the original topic rotation, population and resources intact',()=>{
  const w=advance(createWorld(277),131)
  assert.equal(w.tellings.forage,2)
  assert.equal(getPerson(w,1).links[0].affinity,20)
  advance(w,469)
  assert.deepEqual([w.time,w.seed,w.era,w.births,w.deaths],[600,1138297172,2,12,1])
  assert.deepEqual([w.food,w.wood,w.faith,w.totalKnowledge].map(Math.floor),[1594,180,1757,420])
})

test('Daon keeps the harvest dialogue but records sowing if Narae harvested in the meantime',()=>{
  const w=advance(createWorld(277),3285)
  assert.deepEqual([w.era,w.talk.a,w.talk.b,w.talk.topic],[5,3,37,'harvest'])
  const control=restore(w)
  assert.ok(orderLife(control,4,'rest').ok)
  advance(w,11)
  assert.equal(w.era,6)
  assert.ok(w.logs.some(e=>e.type==='harvest'&&e.time===3296&&e.personId===4&&e.sowerId===3))
  const {lines,line}=view(w,3)
  assert.equal(line,'응. 떨어진 낟알도 챙겨야지.')
  const resumed=advance(restore(w),3)
  advance(w,3)
  assert.deepEqual(w,resumed)
  assert.equal(getPerson(w,3).activity,'sow')
  const row=w.logs.find(e=>e.type==='talk'&&e.time===3299)
  assert.match(row.text,/다시 씨를 뿌리기로/)
  const saved=restore(w)
  for(const id of [3,37]){
    assert.deepEqual(view(saved,id).lines,lines)
    assert.match(view(saved,id).memory,/다시 씨를 뿌리기로/)
    assert.match(getPerson(saved,id).history[0].text,/다시 씨를 뿌리기로/)
  }
  w.logs=w.logs.filter(e=>e!==row)
  assert.doesNotMatch(view(w,3).memory,/바로 거두기로/)
  advance(control,14)
  assert.equal(getPerson(control,3).activity,'harvest')
  assert.deepEqual(getPerson(control,3).links[0],getPerson(saved,3).links[0])
  assert.deepEqual(view(control,3).lines,lines)
  assert.match(view(control,3).memory,/바로 거두기로/)
})
