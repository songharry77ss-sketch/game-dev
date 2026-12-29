import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,createWorld,editPerson,getPerson,getStats,mindView,orderLife,upgrade} from '../src/sim.js'
import {parentMoment} from '../src/minds.js'
import {catchUp,defaults,pack,unpack} from '../src/save.js'
import {sceneNews,watchBuild} from '../src/sceneNews.js'

const home=w=>w.homes[getPerson(w,9).homeId-1]
const work=w=>[home(w).level,home(w).progress]

test('the parent reacts to the actual number of missing logs and the roof completed after the birth',()=>{
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  assert.ok(upgrade(w,'clinic').ok)
  advance(w,9)
  const think=state=>mindView(state,getPerson(state,9)).thought
  assert.match(think(w),/나무가 7개/)
  advance(w,3)
  assert.ok(answerPrayer(w,9,'grant').ok)
  assert.ok(orderLife(w,9,'build').ok)
  advance(w,17)
  assert.match(think(w),/^지유야, 이젠 비가/)
  assert.equal(parentMoment(w,getPerson(w,9)).sheltered,true)
  assert.ok(editPerson(w,23,{name:'봄'}).ok)
  const copy=unpack(pack(w,defaults)).w
  assert.match(think(copy),/^봄아, 이젠 비가/)
  const change=structuredClone(copy)
  change.logs=change.logs.filter(e=>e.personId!==9||e.type!=='upgrade')
  assert.doesNotMatch(think(change),/이젠 비가/)
  getPerson(copy,9).hunger=90
  assert.doesNotMatch(think(copy),/이젠 비가/)
  advance(w,6)
  assert.doesNotMatch(think(w),/이젠 비가/)
})
function supplied(grant){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  assert.ok(upgrade(w,'clinic').ok)
  advance(w,9)
  assert.deepEqual(work(w),[1,.99])
  assert.equal(getPerson(w,9).activity,'work')
  advance(w,3)
  assert.deepEqual(w.people.filter(p=>p.homeId===home(w).id).map(p=>p.id),[9,14,23])
  if(grant){
    const {wood,faith}=w
    assert.ok(answerPrayer(w,9,'grant').ok)
    assert.equal(w.wood,wood+55)
    assert.equal(w.faith,faith-10)
  }else{
    advance(w,11)
    assert.ok(w.wood<8)
    assert.equal(orderLife(w,9,'build').ok,false)
    advance(w,1)
  }
  assert.ok(w.wood>=8)
  assert.deepEqual(work(w),[1,.99])
  return w
}

test('late timber alone does not finish the house; Ian resumes after discussing repairs with Narae',t=>{
  t.mock.method(Date,'now',()=>1800000000000)
  for(const grant of [true,false]){
    const w=supplied(grant)
    const saved=unpack(pack(w,defaults))
    assert.deepEqual(saved.w,w)
    catchUp(saved.w,saved.prefs,saved.at-(268-w.time)*1000)
    advance(w,237-w.time)
    assert.deepEqual([w.talk.a,w.talk.b,w.talk.topic],[9,4,'repair'])
    advance(w,14)
    assert.equal(getPerson(w,9).activity,'build')
    assert.equal(getPerson(w,9).ordered,false)
    advance(w,16)
    assert.deepEqual(work(w),[1,.99])
    advance(w,1)
    assert.deepEqual(work(w),[2,0])
    assert.deepEqual(saved.w,w)
  }
})

test('either parent can resume, save mid-shift, and spend exactly eight wood at completion',()=>{
  for(const grant of [true,false])for(const id of [9,14]){
    const w=supplied(grant),wood=w.wood,until=grant?150:162
    assert.ok(orderLife(w,id,'build').ok)
    assert.equal(w.wood,wood)
    assert.equal(getPerson(w,id).activityUntil,until)
    advance(w,8.5)
    const resumed=unpack(pack(w,defaults)).w
    assert.deepEqual(resumed,w)
    advance(resumed,7.5)
    assert.deepEqual(work(resumed),[1,.99])
    const expected=resumed.wood+getStats(resumed).woodRate-8
    advance(resumed,1)
    assert.equal(resumed.wood,expected)
    assert.deepEqual(work(resumed),[2,0])
    assert.deepEqual(resumed,advance(w,8.5))
    for(const viewer of [9,14]){
      const events=sceneNews(resumed,getPerson(resumed,viewer),until-1)
      assert.deepEqual(events.map(e=>e.key),['upgrade:'+id+':2:'+until])
    }
  }
})

test('a second request cannot reset the clock or pay for an unintended third level',()=>{
  const w=supplied(true)
  assert.ok(orderLife(w,9,'build').ok)
  advance(w,9)
  const before=structuredClone(w)
  for(const id of [9,14]){
    assert.equal(orderLife(w,id,'build').ok,false)
    assert.deepEqual(w,before)
  }
  advance(w,8)
  assert.deepEqual(work(w),[2,0])
  assert.equal(w.logs.filter(e=>e.type==='upgrade'&&e.time===150&&e.personId===9).length,1)
})

test('a baby cannot resume the build, and another household spends wood on its own home only',()=>{
  const w=supplied(true)
  assert.equal(orderLife(w,23,'build').ok,false)
  assert.ok(orderLife(w,1,'build').ok)
  advance(w,17)
  assert.equal(w.homes[getPerson(w,1).homeId-1].level,3)
  assert.deepEqual(work(w),[1,.99])
  assert.deepEqual(sceneNews(w,getPerson(w,9),133),[])
})

test('two households finishing together cannot spend the same eight wood twice',()=>{
  const w=supplied(false)
  for(const id of [9,13])assert.ok(orderLife(w,id,'build').ok)
  advance(w,16)
  const available=w.wood+getStats(w).woodRate
  assert.ok(available>=8&&available<16)
  const ian=getPerson(w,9)
  assert.equal(watchBuild(w,ian).project,null)
  advance(w,1)
  assert.equal(w.wood,available-8)
  assert.deepEqual(work(w),[1,.99])
  const stall=[{kind:'stall',key:'stall:10:162',time:162,title:'집 짓기 잠시 멈춤',detail:'공정 99% · 목재 6/8'}]
  assert.deepEqual(sceneNews(w,ian,161),stall)
  assert.deepEqual(sceneNews(w,ian,162),[])
  assert.deepEqual(sceneNews(w,getPerson(w,14),161),[])
  assert.equal(sceneNews(w,getPerson(w,13),161)[0].kind,'upgrade')
  const copy=unpack(pack(w,defaults)).w
  assert.ok(editPerson(copy,9,{name:'겨울'}).ok)
  assert.deepEqual(sceneNews(copy,getPerson(copy,9),161),stall)
  const row=w.logs.find(e=>e.time===162&&e.personId===9&&e.type==='event')
  w.logs.unshift({...row})
  assert.deepEqual(sceneNews(w,ian,161),stall)
  w.logs=w.logs.filter(e=>e.personId!==9)
  assert.deepEqual(sceneNews(w,ian,161),[])
})

test('a logged shortage waits for an active housemate and matches the camera key when alone',()=>{
  const start=advance(createWorld(228),14)
  assert.ok(answerPrayer(start,9,'grant').ok)
  advance(start,94)
  assert.ok(orderLife(start,14,'build').ok)
  advance(start,13)
  assert.ok(upgrade(start,'clinic').ok)
  advance(start,3)
  for(const together of [true,false]){
    const w=structuredClone(start),builder=getPerson(w,14)
    if(!together)assert.ok(orderLife(w,9,'rest').ok)
    const {project}=watchBuild(w,builder)
    advance(w,1)
    assert.ok(w.logs.some(e=>e.time===125&&e.personId===14&&e.text.includes('목재가 모자라')))
    const result=watchBuild(w,builder,project)
    const events=sceneNews(w,builder,124)
    if(together){
      assert.equal(result.project.until,130)
      assert.deepEqual(events,[])
    }else{
      assert.equal(result.item.key,'stall:10:125')
      assert.deepEqual(events,[result.item])
      assert.ok(answerPrayer(w,9,'grant').ok)
      assert.deepEqual(sceneNews(w,builder,124),[])
    }
  }
})
