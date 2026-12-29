import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,editPerson,getPerson,lifeView,orderLife,syncHomeNames} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

const title=(w,id)=>lifeView(w,getPerson(w,id)).home.name
const restore=w=>unpack(pack(w,defaults)).w

test('renaming a resident updates the current house and new construction records only',()=>{
  const w=createWorld(277)
  assert.ok(editPerson(w,10,{name:'별님'}).ok)
  assert.equal(title(w,10),'별님의 집')
  advance(w,34)
  const event=w.logs.find(l=>l.type==='upgrade'&&l.personId===10)
  assert.equal(event.text,'별님 · 별님의 집 1단계 완공 · 목재 −4')
  const memory=getPerson(w,10).history.find(m=>m.text.includes('완공'))
  assert.ok(editPerson(w,10,{name:'솔·빛'}).ok)
  assert.equal(title(w,10),'솔·빛의 집')
  assert.equal(event.text,'별님 · 별님의 집 1단계 완공 · 목재 −4')
  assert.equal(memory.text,'별님의 집 1단계 완공 · 목재 −4')
  assert.deepEqual(restore(w),w)
})

test('marriage leaves uniquely labelled empty sites and keeps the actual order of the spouses',()=>{
  const w=createWorld(277)
  advance(w,36)
  assert.equal(w.homes[4].name,'빈집 #5')
  assert.equal(title(w,9),'별하·이안의 집')
  advance(w,30)
  assert.equal(w.homes[8].name,'빈 집터 #9')
  assert.equal(title(w,10),'단우·미르의 집')
  assert.equal(title(w,13),title(w,10))
  editPerson(w,10,{name:'빛'})
  editPerson(w,13,{name:'별·빛'})
  assert.equal(title(w,10),'별·빛·빛의 집')
  assert.deepEqual(restore(w),w)
  const lot=structuredClone(w.homes[4])
  const arrival=cast(w,'life',null,undefined,{name:'봄이',age:18})
  assert.ok(arrival.ok)
  assert.equal(getPerson(w,arrival.personId).homeId,lot.id)
  assert.deepEqual(w.homes[4],{...lot,name:'봄이의 집'})
})

test('a surviving spouse, then a child, keep the same house until the last resident leaves',()=>{
  const w=createWorld(277)
  const lot=structuredClone(w.homes[0])
  for(const [id,name] of [[1,'소라의 집'],[2,'태오의 집'],[17,'빈집 #1']]){
    for(let hit=0;hit<3&&getPerson(w,id).diedAt==null;hit++)assert.ok(cast(w,'bolt',id).ok)
    assert.equal(getPerson(w,id).diedAt,0)
    assert.deepEqual(w.homes[0],{...lot,name})
    assert.deepEqual(restore(w),w)
  }
  assert.ok(getPerson(w,2).history.some(m=>m.text.includes('배우자 하람')))
})

test('a paused older save repairs stale titles on load without advancing or editing history',()=>{
  const w=createWorld(277)
  advance(w,162)
  assert.equal(getPerson(w,23).bornAt,121)
  assert.equal(getPerson(w,23).name,'다솜')
  const old=structuredClone(w)
  old.homes[4].name='이안의 집'
  old.homes[8].name='단우의 집'
  old.homes[9].name='별하·옛이름의 집'
  old.homes[5].name='옛이름·미르의 집'
  old.homes[0].name='다른집의 집'
  const restored=unpack(pack(old,{...defaults,paused:true}))
  assert.equal(restored.prefs.paused,true)
  assert.deepEqual(restored.w,w)
  syncHomeNames(restored.w)
  assert.deepEqual(restored.w,w)
  assert.deepEqual(restore(restored.w),w)
})

test('frame steps and bulk simulation agree on households and the full state',()=>{
  const live=createWorld(277),bulk=createWorld(277)
  for(let i=0;i<162*60;i++)advance(live,1/60)
  advance(bulk,162)
  assert.deepEqual(live,bulk)
  assert.deepEqual(live.homes.filter(h=>!live.people.some(p=>p.homeId===h.id)).map(h=>h.name),
    ['빈집 #5','빈집 #8','빈 집터 #9','빈집 #12'])
})

test('a fire just before completion freezes the builder through the last stunned second, including across a save',()=>{
  const w=createWorld(277)
  advance(w,33)
  const p=getPerson(w,10)
  const before=lifeView(w,p)
  const lot=structuredClone(before.home)
  assert.equal(before.until,34)
  assert.ok(cast(w,'fire',p.id).ok)
  const completion=world=>world.logs.filter(l=>l.type==='upgrade'&&l.personId===p.id)
  for(const dt of [0,.75,3.25]){
    advance(w,dt)
    const v=lifeView(w,p)
    assert.equal(v.label,'집짓기 잠시 중단')
    assert.equal(v.until,42)
    assert.equal(v.progress,before.progress)
    assert.deepEqual(v.home,lot)
    assert.equal(completion(w).length,0)
  }
  const loaded=restore(w)
  advance(w,4)
  assert.equal(w.time,p.stunnedUntil)
  assert.deepEqual(lifeView(w,p).home,lot)
  assert.equal(completion(w).length,0)
  advance(w,1)
  assert.equal(lifeView(w,p).home.level,1)
  assert.deepEqual(completion(w).map(l=>l.time),[42])
  for(let i=0;i<300;i++)advance(loaded,1/60)
  assert.deepEqual(loaded,w)
})

test('a family member can still build and rain lets the injured builder resume early',()=>{
  const w=createWorld(277)
  for(const id of [1,2])assert.ok(orderLife(w,id,'build').ok)
  assert.ok(cast(w,'fire',1).ok)
  advance(w,3)
  const p=getPerson(w,1)
  assert.ok(Math.abs(w.homes[0].progress-3/17)<1e-8)
  assert.equal(lifeView(w,p).until,25)
  assert.ok(cast(w,'rain',1).ok)
  assert.equal(lifeView(w,p).until,20)
  advance(w,1)
  assert.ok(Math.abs(w.homes[0].progress-5/17)<1e-8)
  assert.equal(p.ordered,true)
})
