import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,cast,createWorld,fieldWork,getPerson,getStats,lifeView,orderLife} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

function island(time){
  const w=createWorld(277)
  advance(w,time)
  return w
}
const work=(w,id)=>fieldWork(w,getPerson(w,id))
const harvests=(w,homeId=1)=>w.logs.filter(e=>e.type==='harvest'&&e.homeId===homeId)
const restore=w=>unpack(pack(w,defaults)).w

test('a field can ripen on its own mid-shift and records the real harvest exactly once',()=>{
  const w=island(194),p=getPerson(w,1)
  assert.equal(work(w,1),'tend')
  advance(w,7)
  assert.equal(w.homes[0].plot.stage,'ripe')
  assert.equal(work(w,1),'help')
  assert.equal(lifeView(w,p).label,'수확 준비 중')
  assert.equal(harvests(w).length,0)
  advance(w,44)
  assert.equal(work(w,1),'harvest')
  const expected=w.food+getStats(w).foodRate
  advance(w,1)
  const [entry]=harvests(w)
  assert.deepEqual([entry.personId,entry.homeId,entry.food,entry.time],[1,1,31,246])
  assert.equal(w.food-expected,entry.food)
  assert.equal(w.homes[0].plot.stage,'fallow')
  assert.deepEqual(restore(w),w)
  for(const patch of [{food:undefined},{homeId:undefined},{food:-1},{food:'31'},
    {homeId:9999},{personId:null},{type:'event'}]){
    const copy=structuredClone(w)
    Object.assign(harvests(copy)[0],patch)
    assert.throws(()=>restore(copy))
  }
  delete entry.homeId
  delete entry.food
  assert.deepEqual(restore(w),w)
})

test('a manual tending order turns into harvest preparation when the grain ripens naturally',()=>{
  const w=island(190),p=getPerson(w,2)
  assert.ok(orderLife(w,2,'farm').ok)
  advance(w,10)
  assert.equal(work(w,2),'tend')
  advance(w,1)
  assert.equal(work(w,2),'help')
  advance(w,1)
  assert.equal(p.history[0].text,'곡식을 거둘 준비를 마쳤습니다.')
  assert.equal(w.homes[0].plot.stage,'ripe')
  assert.equal(harvests(w).length,0)
})

test('overlapping automatic shifts become help after sowing or harvest without a second payout',()=>{
  const w=island(248)
  assert.deepEqual([work(w,11),work(w,12)],['sow','sow'])
  advance(w,8)
  const plot=w.homes[6].plot
  assert.equal(plot.farmerId,12)
  assert.equal(work(w,11),'help')
  assert.equal(lifeView(w,getPerson(w,11)).label,'물 주는 중')
  const progress=plot.progress
  advance(w,3)
  assert.equal(plot.farmerId,12)
  assert.ok(Math.abs(plot.progress-progress-3/54)<1e-9)
  advance(w,90)
  assert.deepEqual([work(w,1),work(w,17)],['harvest','harvest'])
  advance(w,3)
  assert.equal(work(w,17),'help')
  assert.equal(lifeView(w,getPerson(w,17)).label,'수확물 정리 중')
  const replay=restore(w)
  advance(w,8)
  for(let i=0;i<480;i++)advance(replay,1/60)
  assert.deepEqual(replay,w)
  assert.deepEqual(harvests(w).filter(e=>e.time>=349).map(e=>[e.personId,e.food]),[[1,31]])
})

test('duplicate player orders do not reset a shift, interrupt a relative, or block a new task',()=>{
  for(const time of [131,194,245]){
    const w=island(time),before=structuredClone(w)
    for(const id of [1,2])assert.equal(orderLife(w,id,'farm').ok,false)
    assert.deepEqual(w,before)
  }
  const w=island(201)
  assert.equal(work(w,1),'help')
  assert.ok(orderLife(w,1,'farm').ok)
  assert.equal(work(w,1),'harvest')
  const before=structuredClone(w)
  assert.equal(orderLife(w,1,'farm').ok,false)
  assert.deepEqual(w,before)
})

test('stunned residents pause their own gathering, sowing, tending or harvesting clock',()=>{
  for(const [time,task] of [[24,'forage'],[140,'sow'],[194,'tend'],[245,'harvest']]){
    const w=island(time),p=getPerson(w,1)
    assert.equal(work(w,1),task)
    const deadline=p.activityUntil
    assert.ok(cast(w,'fire',1).ok)
    advance(w,1)
    assert.equal(work(w,1),'paused')
    assert.equal(lifeView(w,p).until,deadline+8)
    assert.equal(harvests(w).length,0)
    if(task==='sow')assert.equal(w.homes[0].plot.stage,'fallow')
    if(task==='harvest')assert.equal(w.homes[0].plot.stage,'ripe')
    const resumed=restore(w)
    advance(w,7)
    assert.equal(work(w,1),task==='tend'?'help':task)
    advance(w,1)
    advance(resumed,8)
    assert.deepEqual(resumed,w)
    if(task==='forage')assert.match(p.history[0].text,/식량 \+8/)
    if(task==='sow')assert.equal(w.homes[0].plot.stage,'seed')
    if(task==='tend')assert.equal(w.homes[0].plot.stage,'ripe')
    if(task==='harvest')assert.deepEqual(harvests(w).map(e=>[e.time,e.food]),[[254,31]])
  }
})

test('a healthy relative can take over while the first reaper recovers',()=>{
  const w=island(234)
  cast(w,'fire',1)
  assert.ok(orderLife(w,2,'farm').ok)
  advance(w,11)
  assert.equal(work(w,1),'help')
  advance(w,9)
  assert.deepEqual(harvests(w).map(e=>[e.time,e.personId,e.food]),[[245,2,25]])
  assert.ok(getPerson(w,1).history.some(m=>m.text.includes('소라가 내가 뿌린 씨앗')))
})

test('rain doubles ongoing production, boosts growth for the final wet second and preserves crop rewards',()=>{
  const wet=island(122)
  cast(wet,'rain',1)
  advance(wet,44)
  const plot=wet.homes[0].plot,before=plot.progress
  advance(wet,1)
  const last=plot.progress
  assert.equal(wet.time,wet.rainUntil)
  advance(wet,1)
  assert.ok(Math.abs((last-before)/(plot.progress-last)-1.75)<1e-9)
  const w=island(245)
  const need=w.people.reduce((n,p)=>n+(p.age<16?.065:.115),0)
  const normal=getStats(w).foodRate+need
  cast(w,'rain',null,[])
  assert.ok(Math.abs(getStats(w).foodRate+need-normal*2)<1e-9)
  advance(w,1)
  assert.equal(harvests(w)[0].food,31)
})
