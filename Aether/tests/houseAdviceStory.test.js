import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,createWorld,editPerson,getPerson,orderLife,upgrade} from '../src/sim.js'
import {sharedStory,storyPartners} from '../src/bonds.js'
import {sceneNews} from '../src/sceneNews.js'
import {defaults,pack,unpack} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w
const builds=(w,a=9,b=4)=>sharedStory(w,a,b).filter(e=>e.kind==='build')
const news=w=>sceneNews(w,getPerson(w,9),267).find(e=>e.kind==='upgrade')
function completion(w){
  const row=w.logs.find(e=>e.type==='upgrade'&&e.personId===9&&e.time===268)
  assert.ok(row)
  assert.match(row.text,/2단계/)
  return row
}

function repair(at=268){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  assert.ok(upgrade(w,'clinic').ok)
  return advance(w,at-w.time)
}

function checkStory(w,builder,adviser){
  const rows=builds(w)
  assert.equal(rows.length,1)
  assert.deepEqual(builds(w,4,9),rows)
  const [{at,label,text}]=rows
  assert.equal(at,268)
  assert.ok(label?.trim())
  for(const word of [builder,adviser,'2단계'])assert.ok(text.includes(word),text)
  assert.equal(news(w)?.adviserId,4)
}

function uncredited(w){
  assert.equal(completion(w).adviserId,undefined)
  assert.equal(news(w).adviserId,undefined)
  assert.deepEqual(builds(w),[])
  assert.deepEqual(builds(w,4,9),[])
}

test('the repaired home credits Narae once on completion, including after a mid-shift reload',()=>{
  const w=repair(267)
  const ask=getPerson(w,9).links[0],reply=getPerson(w,4).links[0]
  assert.deepEqual([ask.id,ask.topic,ask.at,reply.id,reply.topic,reply.at],[4,'repair',251,9,'repair',251])
  assert.deepEqual(builds(w),[])
  const saved=reload(w)
  const bonds=structuredClone(w.bonds)
  advance(w,1)
  advance(saved,1)
  assert.deepEqual(saved,w)
  assert.equal(completion(w).adviserId,4)
  assert.deepEqual(w.bonds,bonds)
  assert.ok(getPerson(w,9).history.every(row=>row.adviserId===undefined))
  const before=structuredClone(w)
  checkStory(w,'이안','나래')
  assert.deepEqual(builds(w,9,14),[])
  assert.deepEqual(sharedStory(w,9,4).map(e=>[e.at,e.kind]),[[251,'talk'],[268,'build']])
  assert.deepEqual(w,before)
  assert.deepEqual(reload(w),w)
})

test('the recent completion uses current names and ranks both residents by completion time',()=>{
  const w=repair()
  assert.ok(editPerson(w,4,{name:'소담'}).ok)
  assert.ok(editPerson(w,9,{name:'찬솔'}).ok)
  const saved=reload(w)
  checkStory(saved,'찬솔','소담')
  assert.equal(storyPartners(saved,9)[0],4)
  assert.equal(storyPartners(saved,4)[0],9)
  // Without the earlier conversation and links, the completion itself
  // still has to rank ahead of the residents' older family milestones.
  saved.bonds=saved.bonds.filter(row=>row[0]!==251)
  getPerson(saved,9).links=[]
  getPerson(saved,4).links=[]
  assert.equal(storyPartners(saved,9)[0],4)
  assert.equal(storyPartners(saved,4)[0],9)
  advance(w,62)
  assert.deepEqual(storyPartners(w,4).slice(0,2),[16,9])
})

test('one-sided, stale and inconsistent advice cannot be credited even when the house is completed',()=>{
  const before=repair(267)
  for(const change of [
    a=>a.links=[],
    (a,b)=>b.links=[],
    a=>a.links[0].asked=false,
    (a,b)=>b.links[0].asked=true,
    a=>a.links[0].kept=false,
    (a,b)=>b.links[0].kept=false,
    (a,b)=>b.links[0].id=10,
    (a,b)=>b.links[0].reply=1,
    (a,b)=>b.links[0].telling=2,
    (a,b)=>b.links[0].topic='home',
    (a,b)=>{a.links[0].topic=b.links[0].topic='meal'},
    (a,b)=>b.links[0].at--,
    (a,b)=>{a.links[0].at--;b.links[0].at--}
  ]){
    const w=structuredClone(before)
    change(getPerson(w,9),getPerson(w,4))
    uncredited(advance(w,1))
  }
})

test('an explicit order on the same second as the advice does not credit the automatic repair',()=>{
  const w=repair(251)
  assert.ok(orderLife(w,9,'rest').ok)
  assert.ok(orderLife(w,9,'build').ok)
  const p=getPerson(w,9)
  assert.equal(p.activityStart,p.links[0].at)
  assert.equal(p.ordered,true)
  uncredited(advance(w,17))
})

test('legacy and expired upgrade logs cannot recreate a building memory from the talk alone',()=>{
  const w=repair(),entry=completion(w),old=structuredClone(w)
  delete completion(old).adviserId
  uncredited(reload(old))
  w.logs=w.logs.filter(e=>e!==entry)
  assert.deepEqual(builds(w),[])
  assert.equal(news(w),undefined)
})

test('a saved adviser must be another valid resident on an upgrade row',()=>{
  const snapshot=repair()
  for(const patch of [{adviserId:9},{adviserId:0},{adviserId:'4'},{adviserId:snapshot.nextId},
    {type:'event',adviserId:4}]){
    const w=structuredClone(snapshot)
    Object.assign(completion(w),patch)
    assert.throws(()=>reload(w),JSON.stringify(patch))
  }
})
