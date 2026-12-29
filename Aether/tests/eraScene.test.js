import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,getPerson} from '../src/sim.js'
import {eraInviteValid,eraScene} from '../src/eraScene.js'
import {pack,unpack,defaults} from '../src/save.js'

test('the farming invitation chooses an eligible home and keeps both the save and the roster intact',()=>{
  const w=createWorld(277)
  assert.equal(eraScene(w),undefined)
  advance(w,122)
  const saved=unpack(pack(w,defaults)).w
  assert.deepEqual(eraScene(w),{act:'plot:3',label:'가족의 밭 보기',home:3})
  assert.equal(eraInviteValid(w,'plot:3'),true)
  assert.deepEqual(saved,w)
  w.people=w.people.filter(p=>p.homeId!==3)
  assert.equal(eraInviteValid(w,'plot:3'),false)
  assert.notEqual(eraScene(w).home,3)
  w.people=[]
  assert.equal(eraScene(w),undefined)
})

test('a change of job or an admission retires the invitation to the previous worker',()=>{
  const w=advance(createWorld(277),357)
  const invitation=eraScene(w)
  assert.deepEqual(invitation,{act:'witness:13',label:'벌목꾼 단우 보기',resident:13})
  const p=getPerson(w,13)
  assert.equal(eraInviteValid(w,invitation.act),true)
  p.admittedUntil=360
  assert.equal(eraInviteValid(w,invitation.act),false)
  assert.notEqual(eraScene(w)?.resident,p.id)
  p.admittedUntil=0
  p.job='priest'
  assert.equal(eraInviteValid(w,invitation.act),false)
  assert.equal(eraInviteValid(w,'plot:3'),false)
  assert.notEqual(eraScene(w)?.resident,p.id)
})

test('the future announces the actual resident, and offers no link without a matching worker',()=>{
  const w=advance(createWorld(277),357)
  w.era=9
  w.people=w.people.filter(p=>p.age>=16&&p.job==='scholar')
  assert.match(eraScene(w).label,/우주 연구원/)
  w.people.forEach(p=>p.age=15)
  assert.equal(eraScene(w),undefined)
})
