import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,createWorld,editPerson,ERAS,getPerson,orderLife,upgrade} from '../src/sim.js'
import {sceneNews,watchBuild} from '../src/sceneNews.js'

function island(at=134,route='grant'){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,route).ok)
  return advance(w,at-14)
}
const watch=(w,id,after=114)=>sceneNews(w,getPerson(w,id),after)

test('both parents see the same three milestones across the new era, without replaying the previous cursor',()=>{
  const w=island(),before=structuredClone(w)
  const events=watch(w,9)
  assert.deepEqual(events.map(({kind,time,title,detail})=>[kind,time,title,detail]),[
    ['era',122,'신석기 시대',ERAS[1].perks],
    ['upgrade',130,'집 2단계 완공','목재 −8 · 가족 행복 최대 +8'],
    ['birth',132,'지유 탄생','별하 · 이안']
  ])
  assert.equal(new Set(events.map(e=>e.key)).size,3)
  assert.deepEqual(watch(w,14),events)
  assert.deepEqual(watch(w,1),events.slice(0,1))
  assert.deepEqual(watch(w,23),[])
  assert.deepEqual(watch(w,9,122),events.slice(1))
  assert.deepEqual(watch(w,9,130.25),events.slice(2))
  assert.deepEqual(watch(w,9,132),[])
  assert.deepEqual(w,before)
  assert.deepEqual(watch(JSON.parse(JSON.stringify(w)),9),events)
})

test('same-second milestones keep original order; duplicate log rows and later birthdays stay silent',()=>{
  const w=island(105)
  assert.ok(orderLife(w,9,'build').ok)
  advance(w,17)
  const once=watch(w,9,121.99)
  assert.deepEqual(once.map(e=>[e.time,e.kind]),[[122,'upgrade'],[122,'era']])
  w.logs.unshift(...structuredClone(w.logs.slice(0,2)))
  assert.deepEqual(watch(w,9,121.99),once)
  advance(w,70)
  assert.ok(w.logs.some(e=>e.time===192&&e.type==='life'&&e.personId===23))
  assert.deepEqual(watch(w,9,191).filter(e=>e.kind==='birth'),[])
})

test('the other choice follows the newborn’s parents and excludes an unrelated family',()=>{
  const w=island(134,'trial')
  assert.deepEqual(watch(w,9).map(e=>e.kind),['era'])
  assert.equal(watch(w,14,125).length,0)
  assert.deepEqual(watch(w,16,125),watch(w,15,125))
  assert.equal(watch(w,16,125)[0].detail,'여울 · 라온')
  assert.ok(editPerson(w,23,{name:'가을'}).ok)
  assert.equal(watch(w,15,125)[0].title,'가을 탄생')
})

test('spending the last timber on a village facility is not a private completion',()=>{
  const w=island(121)
  assert.ok(upgrade(w,'clinic').ok)
  advance(w,13)
  assert.equal(w.homes[9].progress,.99)
  assert.deepEqual(watch(w,9).map(e=>e.kind),['era','birth'])
  assert.deepEqual(watch(w,14),watch(w,9))
})

test('a subsequent marriage or rename does not transfer the builder’s earlier project',()=>{
  const w=advance(createWorld(277),34)
  const original=watch(w,10,33)
  assert.equal(original[0].title,'집 1단계 완공')
  assert.equal(original[0].detail,'목재 −4 · 행복 최대 +8')
  advance(w,116)
  assert.equal(getPerson(w,10).partnerId,13)
  assert.equal(watch(w,13,33).some(e=>e.kind==='upgrade'),false)
  assert.ok(editPerson(w,10,{name:'가 · 나'}).ok)
  assert.deepEqual(watch(w,10,33).filter(e=>e.kind==='upgrade'),original)
})

test('all era announcements come from the technology table, even on a batched frame',()=>{
  const w=island()
  w.era=ERAS.length-1
  w.logs=ERAS.slice(1).map((a,i)=>({time:i+1,type:'era',text:a.name+'에 진입했습니다. '+a.tech})).reverse()
  assert.deepEqual(watch(w,9,0).map(e=>[e.title,e.detail]),ERAS.slice(1).map(a=>[a.name,a.perks]))
})

test('missing, malformed and future rows cannot produce a card or supply display text',()=>{
  const w=island(),p=getPerson(w,9)
  assert.deepEqual(sceneNews(null,p,0),[])
  assert.deepEqual(sceneNews(w,null,0),[])
  assert.deepEqual(sceneNews(w,{id:9999},0),[])
  const real=w.logs.find(e=>e.type==='upgrade'&&e.time===130)
  w.logs=[null,{}, {...real,time:145},{...real,text:real.text.replace('−8','−9')},
    {...real,personId:null},{...real,text:'<img> 2단계 완공 · 목재 −8'},
    {type:'era',time:123,text:'신석기 시대에 진입했습니다. <img>'},
    {type:'life',time:133,personId:23,text:'지유 탄생'}]
  assert.deepEqual(watch(w,9),[])
})

test('a name collision cannot substitute a different housemate or parent',()=>{
  const w=island()
  assert.ok(editPerson(w,13,{name:'이안'}).ok)
  assert.deepEqual(watch(w,13,122),[])
  getPerson(w,14).homeId=1
  assert.deepEqual(watch(w,14,122).map(e=>e.kind),['birth'])
  getPerson(w,23).parents=[14,13]
  assert.deepEqual(watch(w,14,122),[])
})

function shortage(secondBuilder=false){
  const w=island(115)
  if(secondBuilder)assert.ok(orderLife(w,14,'build').ok)
  advance(w,6)
  assert.ok(upgrade(w,'clinic').ok)
  return w
}
const clear={project:null,item:null}

test('a watched shortage reports one actual deadline, even across a slow frame at 5×',()=>{
  const w=shortage(),p=getPerson(w,9)
  advance(w,3.75)
  assert.deepEqual(watchBuild(w,p),clear)
  advance(w,.25)
  const before=structuredClone(w)
  const {project}=watchBuild(w,p)
  assert.equal(project.until,130)
  assert.deepEqual(w,before)
  Object.freeze(project)
  assert.deepEqual(watchBuild(w,null,project),clear)
  assert.deepEqual(watchBuild(w,getPerson(w,14),project),clear)
  advance(w,5.5)
  const result=watchBuild(w,p,project)
  assert.deepEqual(result,{project:null,item:{kind:'stall',key:'stall:10:130',time:130,
    title:'집 짓기 잠시 멈춤',detail:'공정 99% · 목재 1/8'}})
  assert.deepEqual(watchBuild(w,p,result.project),clear)
  assert.deepEqual(watchBuild(w,p),clear)
})

test('Ian goes back to work but the last builder can still finish on the very tick of the birth',()=>{
  for(const help of [true,false]){
    const w=shortage(true),p=getPerson(w,9)
    advance(w,4)
    const seen=watchBuild(w,p)
    advance(w,5)
    assert.equal(p.activity,'work')
    const later=watchBuild(w,p,seen.project)
    assert.equal(later.item,null)
    assert.equal(later.project.until,132)
    advance(w,1)
    if(help){
      assert.ok(answerPrayer(w,9,'grant').ok)
      assert.deepEqual(watchBuild(w,p,later.project),clear)
    }
    advance(w,1)
    const result=watchBuild(w,p,later.project)
    assert.equal(result.project,null)
    assert.deepEqual(watch(w,9,131).map(e=>e.kind),help?['upgrade','birth']:['birth'])
    if(help)assert.equal(result.item,null)
    else{
      assert.equal(result.item.time,132)
      assert.equal(result.item.detail,'공정 99% · 목재 2/8')
    }
  }
})

test('the last production tick can save a 99% home without a prayer or a duplicate completion',()=>{
  const w=island(121),p=getPerson(w,9)
  assert.ok(orderLife(w,14,'build').ok)
  assert.ok(upgrade(w,'clinic').ok)
  for(const id of [7,12])assert.ok(editPerson(w,id,{job:'woodcutter'}).ok)
  advance(w,4)
  assert.ok(w.homes[9].progress>=.98)
  const {project}=watchBuild(w,p)
  assert.ok(project)
  advance(w,4)
  assert.ok(w.wood>7&&w.wood<8)
  advance(w,1)
  assert.equal(w.homes[9].level,2)
  assert.ok(w.wood>0&&w.wood<1)
  assert.deepEqual(watchBuild(w,p,project),clear)
  assert.deepEqual(watch(w,9,129).map(e=>e.kind),['upgrade'])
})

test('an answered prayer supplies timber immediately but cannot retroactively complete a shift',()=>{
  for(const offset of [.999,1]){
    const w=shortage(),p=getPerson(w,9)
    advance(w,8)
    const {project}=watchBuild(w,p)
    advance(w,offset)
    assert.ok(answerPrayer(w,9,'grant').ok)
    assert.deepEqual(watchBuild(w,p,project),clear)
    advance(w,1-offset)
    assert.equal(w.time,130)
    assert.equal(w.homes[9].level,offset<1?2:1)
    assert.deepEqual(watch(w,9,129).map(e=>e.kind),offset<1?['upgrade']:[])
  }
})

test('a shortage matters only once the actual progress threshold is reached',()=>{
  const snapshot=advance(shortage(),8)
  for(const [initial,wood,level,detail] of [
    [.929,7.99,1,null], // The last tick adds .05. Rounding .979 to 98% would be premature.
    [.93,7.99,1,'공정 98% · 목재 7/8'],
    [.93,8,2,null]
  ]){
    const w=structuredClone(snapshot),p=getPerson(w,9)
    w.homes[9].progress=initial
    w.wood=wood
    const {project}=watchBuild(w,p)
    advance(w,1)
    assert.equal(w.homes[9].level,level)
    assert.equal(watchBuild(w,p,project).item?.detail??null,detail)
  }
})

test('a trial shifts the deadline, while a cancelled shift is never a timber stall',()=>{
  const w=shortage(),p=getPerson(w,9)
  advance(w,4)
  const {project}=watchBuild(w,p)
  assert.ok(answerPrayer(w,9,'trial').ok)
  advance(w,5)
  assert.deepEqual(watchBuild(w,p),clear)
  const paused=watchBuild(w,p,project)
  assert.equal(paused.item,null)
  assert.ok(paused.project.until>130)
  advance(w,9)
  const resumed=watchBuild(w,p,paused.project)
  assert.equal(resumed.project.until,140)
  advance(w,1)
  assert.equal(watchBuild(w,p,resumed.project).item.time,140)

  const other=shortage(true),ian=getPerson(other,9)
  advance(other,4)
  const both=watchBuild(other,ian)
  advance(other,6)
  assert.ok(orderLife(other,14,'rest').ok)
  assert.deepEqual(watchBuild(other,ian,both.project),clear)
  advance(other,1)
  assert.deepEqual(watchBuild(other,ian,both.project),clear)
})
