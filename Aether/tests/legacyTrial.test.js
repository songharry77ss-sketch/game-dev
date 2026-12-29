import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,cast,getPerson,research,answerPrayer} from '../src/sim.js'
import {pack,unpack,defaults} from '../src/save.js'

function formerSave(at,delay){
  const w=advance(createWorld(9),17)
  assert.ok(cast(w,'bolt',10).ok)
  advance(w,19)
  assert.ok(research(w,0,6).ok)
  advance(w,at-w.time)
  const p=getPerson(w,6)
  const old={activity:p.activity,activityStart:p.activityStart,activityUntil:p.activityUntil,treatId:p.treatId}
  assert.equal(old.treatId,10)
  assert.ok(answerPrayer(w,6,'trial').ok)
  // Only the old healer shift differs. No other edits to the save data.
  Object.assign(p,old)
  advance(w,delay)
  return w
}
test('recover a logged trial during treatment, including after the reply expires',()=>{
  for(const [at,delay] of [[36,0],[36,7],[36.875,7],[40.125,1],[45.75,.125]]){
    const w=formerSave(at,delay)
    const data=pack(w,{...defaults,paused:true,name:'아린의 섬'})
    const {w:result,prefs}=unpack(data)
    const p=getPerson(result,6)
    assert.equal(prefs.name,'아린의 섬')
    assert.equal(prefs.paused,true)
    assert.deepEqual([p.activity,p.activityStart,p.activityUntil,p.stunnedUntil,p.treatId],['rest',at,Math.ceil(at+15),at+10,undefined])
    assert.deepEqual(getPerson(result,10),getPerson(w,10))
    assert.deepEqual(result.logs,w.logs)
    assert.equal(result.faith,w.faith)
    assert.equal(result.answers,1)
    assert.deepEqual(unpack(pack(result,prefs)).w,result)
    advance(result,20)
    assert.deepEqual(unpack(pack(result,prefs)).w,result)
  }
})
test('do not excuse a broken treatment schedule, patient or mismatched log',()=>{
  for(const edit of [
    (w,p)=>p.activityUntil--,(w,p)=>p.treatId=11,(w,p)=>p.stunnedUntil+=.25,
    w=>w.logs=w.logs.filter(e=>e.type!=='prayer'),(w,p)=>p.history.shift(),
    w=>w.logs.find(e=>e.type==='prayer').personId=10,
    w=>w.logs.find(e=>e.type==='prayer').text='기도 성취'
  ]){
    const w=formerSave(36,0)
    edit(w,getPerson(w,6))
    assert.throws(()=>unpack(pack(w,defaults)),/저장 파일/)
  }
})
