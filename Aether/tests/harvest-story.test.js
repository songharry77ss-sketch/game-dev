import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,createWorld,getPerson} from '../src/sim.js'
import {sharedStory,storyPartners} from '../src/bonds.js'
import {defaults,pack,unpack} from '../src/save.js'

const crops=(w,a,b)=>sharedStory(w,a,b).filter(e=>e.kind==='harvest')
const moments=(w,a,b)=>sharedStory(w,a,b).map(e=>[e.at,e.kind])

test('father and son see the same real harvest with no additional persistent event',()=>{
  const w=advance(createWorld(277),352)
  const before=structuredClone(w)
  const rows=[{at:352,kind:'harvest',label:'한 밭의 결실',text:'태오가 심은 곡식을 하람이 거뒀습니다. 식량 +31'}]
  assert.deepEqual(sharedStory(w,17,1),rows)
  assert.deepEqual(sharedStory(w,1,17),rows)
  assert.equal(storyPartners(w,17)[0],1)
  assert.equal(storyPartners(w,1)[0],17)
  assert.deepEqual(w,before)
  const restored=unpack(pack(w,defaults)).w
  assert.deepEqual(restored,w)
  assert.deepEqual(sharedStory(restored,17,1),rows)
  assert.deepEqual(crops(w,17,2),[])
})

test('later crops reorder partners, expire with the village log and keep the order of same-second milestones',()=>{
  const w=advance(createWorld(277),478)
  assert.deepEqual(storyPartners(w,17).slice(0,2),[2,1])
  assert.match(crops(w,17,2)[0].text,/소라가 거뒀습니다\. 식량 \+25$/)
  advance(w,193)
  assert.deepEqual(crops(w,17,1),[])
  assert.ok(storyPartners(w,17).includes(1)) // still his father
  assert.equal(crops(w,17,2).length,1)
  advance(w,130)
  assert.deepEqual(moments(w,17,19),[
    [502,'court'],[516,'love'],[517,'court'],[531,'love'],[531,'marry'],
    [691,'harvest'],[801,'harvest']
  ])
  assert.deepEqual(crops(w,19,17).map(e=>e.text),[
    '태오가 심은 곡식을 은우가 거뒀습니다. 식량 +25',
    '태오가 심은 곡식을 은우가 거뒀습니다. 식량 +30'
  ])
  assert.equal(storyPartners(w,17).filter(id=>id===19).length,1)
})

test('a crop can outlive its sower without moving the farewell or reversing the roles',()=>{
  const w=advance(createWorld(228),961)
  assert.equal(getPerson(w,12).diedAt,862)
  assert.deepEqual(moments(w,12,11).slice(-3),[[733,'harvest'],[862,'death'],[961,'harvest']])
  assert.equal(sharedStory(w,11,12).at(-1).text,'하늘이 심은 곡식을 서진이 거뒀습니다. 식량 +30')
  assert.equal(storyPartners(w,11)[0],12)
  assert.equal(storyPartners(w,12)[0],11)
  w.dead=w.dead.filter(p=>p.id!==12)
  assert.deepEqual(sharedStory(w,11,12),[])
  assert.ok(!storyPartners(w,11).includes(12))
})

test('the recent log alone can connect two people, but old text, solo harvests and incomplete records cannot',()=>{
  const w=advance(createWorld(277),352)
  delete w.bonds
  getPerson(w,17).parents=[]
  const entry=w.logs.find(e=>e.time===352&&e.homeId===1)
  entry.text='옛 기록'
  assert.equal(storyPartners(w,17)[0],1)
  assert.equal(crops(w,1,17).length,1)
  for(const patch of [{sowerId:undefined},{sowerId:1},{sowerId:9999},{personId:17},
    {food:undefined},{food:0},{food:'31'},{time:353},{type:'talk'}]){
    const legacy={...w,logs:[{...entry,...patch}]}
    assert.deepEqual(sharedStory(legacy,1,17),[])
    assert.ok(!storyPartners(legacy,17).includes(1))
  }
})
