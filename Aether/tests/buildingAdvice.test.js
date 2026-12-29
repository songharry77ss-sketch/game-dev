import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,cast,createWorld,editPerson,getPerson,mindView,orderLife} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'
import {scenes} from '../src/epochs.js'
import {newWalker,setRoutes,step} from '../src/paths.js'
import {activityPoint} from '../src/settlement.js'

// Ignore only the song panel stylesheet when running the real actor in Node.
const hook=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>hook.deregister())
const restore=w=>unpack(pack(w,defaults)).w
const thought=w=>mindView(w,getPerson(w,10)).thought
const show=(w,a={id:10,p:getPerson(w,10),action:'build'})=>{
  perform([a],w,null,a.id)
  return a
}

test('a local approach lets Mir remember Danu and speak at the original building beats',()=>{
  const w=advance(createWorld(277),11),p=getPerson(w,10)
  assert.equal(mindView(w,getPerson(w,13)).line,'내가 모은 나무 중에 곧은 게 있어.')
  advance(w,6)
  assert.equal(w.time,17)
  const scene=scenes[w.era]
  setRoutes(w.era,scene)
  const {x,y}=activityPoint(w,p)
  const a=newWalker(p,0,{x:x+65,y})
  step(a,0,w.time,null,w,scene)
  assert.equal(a.action,'walk')
  assert.equal(thought(w),'단우 덕에 잠자리 걱정은 덜었어.')
  assert.equal(show(w,a).quote,'')
  let spoken=0
  while(w.time<34){
    advance(w,.125)
    step(a,.125,w.time,null,w,scene)
    show(w,a)
    if(w.time<23.5)assert.equal(a.quote,'')
    if(w.time>=23.5&&w.time<27){
      assert.equal(a.action,'build')
      assert.equal(a.quote,'단우 말대로 곧네. 기둥으로 딱 좋아.')
      assert.equal(a.face.expression,'happy')
      assert.equal(a.quote,thought(w))
      spoken++
    }
    if(w.time===30)assert.equal(a.quote,'오늘은 따뜻하게 자겠어.')
  }
  assert.equal(spoken,28)
  assert.equal(a.quote,'')
  assert.deepEqual(w,advance(createWorld(277),34))
})

test('the full walk from the square delays construction and the first spoken advice until arrival',()=>{
  const w=advance(createWorld(277),17),p=getPerson(w,10)
  const scene=scenes[w.era],site=activityPoint(w,p,scene)
  setRoutes(w.era,scene)
  const a=newWalker(p,0,{x:684,y:497}),walkers=new Map([[a.id,a]])
  const house=w.homes[p.homeId-1],before=house.progress,due=p.activityUntil
  let firstLine
  const dt=.125
  while(w.time<due){
    const {x,y}=a
    advance(w,dt,walkers)
    step(a,dt,w.time,walkers,w,scene)
    show(w,a)
    assert.ok(Math.hypot(a.x-x,a.y-y)<=a.trip.speed*dt+1e-7)
    if(a.action==='walk'){
      assert.equal(house.progress,before)
      assert.equal(a.quote,'')
      assert.equal(a.face.speaking,false)
      assert.ok(a.trip.left>0)
    }else if(!firstLine){
      assert.equal(a.action,'build')
      assert.equal(a.trip.left,0)
      assert.deepEqual([a.x,a.y],[site.x,site.y])
      assert.equal(a.quote,'단우 말대로 곧네. 기둥으로 딱 좋아.')
      assert.equal(a.face.speaking,true)
      firstLine=w.time
    }
  }
  assert.ok(firstLine>23.5&&firstLine<due)
  assert.ok(house.progress>before)
  assert.ok(p.walkDelay>0)
  assert.equal(p.activityUntil,due+p.walkDelay)
  // A spontaneous courtship used to interrupt this delayed shift at 37s,
  // leaving the house unfinished despite a full walk and enough timber.
  const extended=p.activityUntil
  assert.ok(extended>37)
  while(w.time<extended){
    assert.equal(p.activity,'build')
    assert.equal(house.level,0)
    advance(w,dt,walkers)
    step(a,dt,w.time,walkers,w,scene)
  }
  assert.equal(house.level,1)
  assert.equal(house.progress,0)
  assert.ok(w.logs.some(e=>e.type==='upgrade'&&e.time===extended&&e.personId===p.id&&e.adviserId===13))
})

test('a restored conversation follows the actual advice rather than a helper’s current name or job',()=>{
  const w=advance(createWorld(228),24)
  assert.ok(editPerson(w,13,{name:'Luna',job:'healer'}).ok)
  const saved=restore(w),a=show(saved)
  assert.equal(a.quote,'Luna 말대로 곧네. 기둥으로 딱 좋아.')
  assert.deepEqual(saved,w)
  assert.ok(cast(saved,'bolt',13).ok)
  show(saved,a)
  assert.equal(a.quote,'Luna… 지금은 좀 괜찮아졌을까?')
  assert.equal(a.face.expression,'worried')
  assert.ok(cast(saved,'bolt',13).ok)
  show(saved,a)
  assert.equal(a.quote,'')
  assert.equal(a.face.expression,'sad')
  assert.match(thought(saved),/Luna.*그리워/)
})

test('the alternate home discussion and a real later leak each recall their own solution',()=>{
  const w=createWorld(277)
  w.tellings={home:1}
  advance(w,24)
  assert.match(mindView(w,getPerson(w,10)).lines[1].text,/기둥을 두 개/)
  assert.equal(show(w).quote,'단우 말대로 기둥을 두 개 더 세우자.')
  const later=advance(createWorld(277),334)
  assert.match(mindView(later,getPerson(later,10)).lines[1].text,/물이 흐른 자국/)
  assert.equal(show(restore(later)).quote,'다온 말대로 물 자국을 따라가 보자.')
})

test('orders, one-sided memories and earlier shifts never create a named building tip',()=>{
  const ordered=advance(createWorld(277),17)
  assert.ok(orderLife(ordered,10,'build').ok)
  advance(ordered,6)
  assert.equal(show(ordered).quote,'가죽을 팽팽하게 당겨야지.')
  for(const change of [
    (a,b)=>b.links=[],
    a=>a.links[0].kept=false,
    a=>a.links[0].asked=false,
    (a,b)=>{a.links[0].at--;b.links[0].at--},
    (a,b)=>{a.links=[];b.links=[]}
  ]){
    const w=advance(createWorld(277),24)
    change(getPerson(w,10),getPerson(w,13))
    assert.equal(thought(restore(w)),'가죽을 팽팽하게 당겨야지.')
  }
})
