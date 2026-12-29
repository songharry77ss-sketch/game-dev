import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,getPerson,research,researchLeads,orderLife} from '../src/sim.js'
import {sceneNews,homewardThought} from '../src/sceneNews.js'
import {pack,unpack,defaults} from '../src/save.js'

function home(interrupt=false){
  const w=advance(createWorld(277),17)
  assert.ok(cast(w,'bolt',10).ok)
  advance(w,5)
  if(interrupt)assert.ok(orderLife(w,13,'rest').ok)
  advance(w,14)
  assert.ok(research(w,0,6,researchLeads(w).find(t=>t.id===6).token).ok)
  advance(w,12.875)
  assert.equal(sceneNews(w,getPerson(w,10),17).some(e=>e.kind==='discharge'),false)
  assert.equal(homewardThought(w,getPerson(w,10)),undefined)
  return advance(w,.25)
}
const news=w=>sceneNews(w,getPerson(w,10),48)
const thoughts=w=>homewardThought(w,getPerson(w,10))

test('the first steps outside remember the bedside visitor and leave the world intact',()=>{
  const w=home(),snapshot=pack(w,defaults)
  assert.deepEqual(news(w),[{kind:'discharge',key:'discharge:10:49',time:49,visitorId:13,title:'미르 퇴원',detail:'건강 100 · 마음은 회복 중'}])
  assert.equal(sceneNews(w,getPerson(w,13),48).length,0)
  assert.equal(sceneNews(w,getPerson(w,10),49).length,0)
  assert.match(thoughts(w),/단우/)
  assert.deepEqual(JSON.parse(snapshot).w,w)
  const resumed=unpack(snapshot).w
  assert.deepEqual(news(resumed),news(w))
  assert.equal(thoughts(resumed),thoughts(w))
  advance(resumed,2.875)
  assert.equal(thoughts(resumed),undefined)
  const p=getPerson(w,10)
  for(const changed of [{ordered:true},{mood:'steady'},{griefUntil:51},{stunnedUntil:50},{hunger:94},{activity:'sing'}])
    assert.equal(homewardThought(w,{...p,...changed}),undefined)
})

test('a cancelled visit, an earlier stay, and an unavailable friend never get a shortcut',()=>{
  const w=home(true)
  assert.equal(news(w)[0].visitorId,undefined)
  assert.doesNotMatch(thoughts(w),/단우/)
  w.bonds.unshift([9,1,13,10])
  assert.equal(news(w)[0].visitorId,undefined)
  const gone=home()
  gone.people=gone.people.filter(p=>p.id!==13)
  assert.equal(news(gone)[0].visitorId,undefined)
  assert.doesNotMatch(thoughts(gone),/단우/)
})

test('the log and the matching personal memory must agree',()=>{
  const w=home()
  w.logs=w.logs.filter(e=>e.type!=='bolt')
  assert.equal(news(w)[0].visitorId,undefined)
  getPerson(w,10).history.shift()
  assert.deepEqual(news(w),[])
  assert.equal(thoughts(w),undefined)
})
