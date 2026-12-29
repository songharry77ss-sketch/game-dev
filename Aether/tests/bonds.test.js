import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,getPerson,orderLife} from '../src/sim.js'
import {sharedStory,storyPartners} from '../src/bonds.js'
import {pack,unpack,defaults} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w
const moments=(w,a=10,b=13)=>sharedStory(w,a,b).map(r=>[r.at,r.kind])

test('the two neighbors’ story records real visits, mutual commitments, a child and a farewell',()=>{
  const w=createWorld(277)
  advance(w,17)
  cast(w,'bolt',10)
  advance(w,6)
  assert.deepEqual(moments(w),[[17,'talk']])
  advance(w,123)
  const copy=reload(w)
  for(const world of [w,copy]){
    cast(world,'bolt',13)
    advance(world,7)
  }
  assert.deepEqual(copy,w)
  assert.deepEqual(moments(w),[
    [17,'talk'],[24,'visit'],[52,'court'],[66,'love'],[67,'court'],
    [81,'love'],[81,'marry'],[121,'birth'],[146,'thanks'],[146,'promise'],
    [153,'visit'],[153,'kept']
  ])
  const child=getPerson(w,10).children[0]
  assert.deepEqual(moments(w,13,child),[[121,'birth']])
  assert.deepEqual(storyPartners(w,10),[13,child])
  const story=sharedStory(w,10,13)
  assert.ok(story.every(r=>r.label&&r.text))
  assert.deepEqual(story,sharedStory(w,13,10))
  assert.ok(story[7].text.includes(getPerson(w,child).name))
  assert.ok(story.at(-1).text.includes(getPerson(w,10).name))
  cast(w,'meteor',13)
  assert.deepEqual(moments(reload(w)).at(-1),[153,'death'])
  assert.deepEqual(moments(w,child,13).at(-1),[153,'death'])
  assert.ok(storyPartners(w,13).includes(10))
})

test('interrupted courtship, talk and a trip to the clinic do not create false milestones',()=>{
  const w=createWorld(277)
  advance(w,4)
  assert.ok(orderLife(w,9,'court',10).ok)
  cast(w,'bolt',9)
  assert.deepEqual(moments(w,9,10),[[4,'court']])
  assert.deepEqual(moments(w),[])
  cast(w,'bolt',1)
  advance(w,4)
  assert.equal(getPerson(w,2).visitId,1)
  assert.ok(orderLife(w,2,'rest').ok)
  advance(w,4)
  assert.deepEqual(moments(w,1,2),[[0,'marry']])
})

test('older saves expose current relationships without invented dates or parsed biographies',()=>{
  const original=createWorld(277)
  advance(original,4)
  delete original.bonds
  const w=reload(original),before=structuredClone(w)
  assert.ok(storyPartners(w,1).includes(2))
  assert.equal(storyPartners(w,10)[0],13)
  assert.deepEqual(moments(w,1,2),[])
  assert.deepEqual(storyPartners(w,-1),[])
  assert.deepEqual(w,before)
  advance(w,13)
  assert.deepEqual(moments(w),[[17,'talk']])
  assert.deepEqual(reload(w),w)
})

test('invalid, future, out of order and oversized bond records are rejected',()=>{
  const w=createWorld(277)
  advance(w,17)
  for(const rows of [
    'bad',[[0,99,1,2]],[[0,1,1,1]],[[0,1,1,2,'extra']],[[0,1,1,'2']],
    [[18,1,1,2]],[[8,1,1,2],[3,1,1,2]],[[2,0,1,2,999]],[[4,8,1,2,4]],
    [[0,9,1,2]],Array(321).fill([0,1,1,2])
  ])assert.throws(()=>reload({...w,bonds:rows}))
})
