import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld} from '../src/sim.js'
import {catchUp,catchUpAsync,defaults,pack,unpack} from '../src/save.js'

const now=1800000000000

test('ten minutes of sliced catch-up preserve the exact timeline and report while the clock keeps moving',async t=>{
  let wall=now,tick=0
  t.mock.method(Date,'now',()=>wall)
  // Force several deadlines even on fast machines, independent of CPU load.
  t.mock.method(performance,'now',()=>tick+=3)
  const w=createWorld(277)
  advance(w,17.123456789)
  assert.ok(cast(w,'bolt',10).ok)
  const expected=structuredClone(w)
  const prefs={...defaults,speed:5}
  const at=now-600417
  const report=catchUp(expected,prefs,at)
  const fractions=[],initial=w.time
  const result=catchUpAsync(w,prefs,at,f=>{
    fractions.push(f)
    wall+=1000
    if(f>0&&f<1)assert.ok(w.time>initial&&w.time<expected.time)
  })
  await Promise.resolve()
  assert.deepEqual(fractions,[0])
  assert.equal(w.time,initial)
  assert.deepEqual(await result,report)
  assert.equal(report.duration,'10분')
  assert.deepEqual(w,expected)
  assert.deepEqual(unpack(pack(w,prefs)).w,w)
  assert.ok(fractions.length>2)
  assert.ok(fractions.every((f,i)=>!i||f>fractions[i-1]))
  assert.equal(fractions.at(-1),1)
})

test('short returns, disabled progress and invalid timestamps never show a loading screen',async t=>{
  t.mock.method(Date,'now',()=>now)
  const w=createWorld(228),expected=structuredClone(w)
  for(const [prefs,at] of [
    [{...defaults,paused:true},now-600000],
    [{...defaults,offline:false},now-600000],
    [defaults,NaN],[defaults,-1],[defaults,now+1000],[defaults,now],
    [defaults,now-375],[defaults,now-60000],[defaults,now-299999]
  ]){
    const report=catchUp(expected,prefs,at)
    assert.deepEqual(await catchUpAsync(w,prefs,at,()=>assert.fail('unexpected progress')),report)
    assert.deepEqual(w,expected)
  }
})

test('five minutes is the inclusive threshold and callbacks are optional',async t=>{
  t.mock.method(Date,'now',()=>now)
  const w=createWorld(322),expected=structuredClone(w)
  const at=now-300000
  const progress=[]
  assert.deepEqual(await catchUpAsync(w,defaults,at,f=>progress.push(f)),catchUp(expected,defaults,at))
  assert.equal(progress[0],0)
  assert.equal(progress.at(-1),1)
  assert.deepEqual(await catchUpAsync(w,defaults,at),catchUp(expected,defaults,at))
  assert.deepEqual(w,expected)
})

test('an empty village still reaches the correct fractional endpoint',async t=>{
  t.mock.method(Date,'now',()=>now)
  const w=createWorld(9)
  w.people.length=0
  advance(w,.123)
  const expected=structuredClone(w),at=now-1210555
  assert.deepEqual(await catchUpAsync(w,defaults,at),catchUp(expected,defaults,at))
  assert.deepEqual(w,expected)
})
