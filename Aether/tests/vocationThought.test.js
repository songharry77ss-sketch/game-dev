import {before,test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,editPerson,getPerson,mindView,orderLife,research} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

// One uninterrupted village, sampled before and after changes of era.
const samples=new Map()
before(()=>{
  const w=createWorld(277)
  for(const time of [2094,3286,5600,8869,15222]){
    advance(w,time-w.time)
    samples.set(time,structuredClone(w))
  }
})
const island=time=>structuredClone(samples.get(time))
const view=(w,id)=>mindView(w,getPerson(w,id))
const restore=w=>unpack(pack(w,defaults)).w

test('Ian remembers the real speaker at the medieval transition but not on every later shift',()=>{
  const w=island(2094)
  assert.equal(w.era,5)
  const ian=view(w,9)
  assert.deepEqual(ian.lines.map(l=>l.id),[2,9,2])
  assert.match(ian.lines[1].text,/제의/)
  assert.match(ian.thought,/소라.*초 하나/)
  assert.match(ian.reason,/소라와 감사/)
  assert.deepEqual(view(restore(w),9),ian)
  assert.equal(view(w,22).goal,'아이 돌보기')
  assert.equal(view(w,1).thought,'아까 나눈 얘기를 잊지 말아야지.')
  assert.equal(w.prayer.personId,23)
  assert.match(view(w,23).thought,/내 기도/)
  advance(w,26)
  assert.match(view(w,9).thought,/저녁 종/)
  assert.deepEqual(view(w,9).lines,ian.lines)
})

test('actual rain changes a working scribe’s concern and later jobs match their own tools',()=>{
  const w=island(2094)
  assert.match(view(w,19).thought,/잉크가 다 마르면/)
  assert.ok(cast(w,'rain',19).ok)
  assert.match(view(w,19).thought,/빗물.*잉크/)
  assert.match(view(island(3286),32).thought,/잎맥/)
  assert.match(view(island(5600),45).thought,/톱니/)
  assert.match(view(island(8869),90).thought,/그래프/)
})

test('Yejun checks on a resting friend, then responds to admission and bereavement',()=>{
  const w=island(8869)
  assert.equal(w.era,8)
  assert.equal(getPerson(w,86).activity,'rest')
  const doctor=view(w,79)
  assert.deepEqual(doctor.lines.map(l=>l.id),[86,79,86])
  assert.match(doctor.thought,/채아.*푹 쉬/)
  assert.match(doctor.reason,/채아에게 잠시 쉬라고/)
  assert.ok(cast(w,'bolt',86).ok)
  assert.equal(getPerson(w,86).activity,'hospital')
  assert.match(view(w,79).thought,/입원/)
  assert.ok(cast(w,'bolt',86).ok)
  assert.equal(view(w,79).goal,'추억 간직하기')
  assert.match(view(w,79).thought,/채아.*그리워/)
})

test('Yesol carries Raon’s actual energy idea into space research without rewriting their words',()=>{
  const w=island(15222)
  assert.deepEqual([w.era,w.seed,w.births,w.deaths],[9,711892799,191,145])
  const saved=structuredClone(w)
  const yesol=view(w,153)
  assert.deepEqual(yesol.lines[1],{id:170,text:'낮에 남는 전기를 저장하면 어때?'})
  assert.match(yesol.thought,/탐사선.*전기/)
  assert.match(yesol.reason,/라온.*저장/)
  const other=view(w,176)
  assert.match(other.lines[1].text,/자동으로 끄면/)
  assert.match(other.thought,/탐사선.*불을 끄면/)
  assert.doesNotMatch(view(w,152).thought,/빈 방/)
  assert.deepEqual(view(restore(w),153),yesol)
  assert.deepEqual(w,saved)
  assert.ok(editPerson(w,170,{name:'새이름'}).ok)
  assert.match(view(w,153).reason,/새이름/)
  assert.deepEqual(view(w,153).lines,yesol.lines)
  assert.ok(cast(w,'bless',153).ok)
  assert.match(view(w,153).thought,/힘이 나/)
  assert.ok(orderLife(w,153,'rest').ok)
  assert.equal(view(w,153).goal,'기운 되찾기')
})

test('exploration follows completed missions and never overrides fatigue or hunger',()=>{
  const w=island(15222)
  assert.equal(view(w,167).goal,'휴식하기')
  assert.equal(view(w,188).goal,'끼니 챙기기')
  assert.equal(w.projects[9],0)
  assert.match(view(w,161).thought,/길잡이/)
  for(const milestone of [/궤도 망원경/,/달 기지/,/화성 온실/,/잠들까/,/새 고향/]){
    assert.ok(research(w,9).ok)
    assert.match(view(w,161).thought,milestone)
  }
})
