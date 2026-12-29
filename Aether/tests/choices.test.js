import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,getPerson,orderLife} from '../src/sim.js'
import {pack,unpack,defaults} from '../src/save.js'
import {inclination,replyTo,decision,feeling,feasible} from '../src/choices.js'
import {consequence,cooperate,completePlan,kindness} from '../src/experience.js'

const reload=w=>unpack(pack(w,defaults)).w
const noop=()=>{}
function pair(){
  const w=createWorld(277)
  w.food=100;w.wood=80
  const a=getPerson(w,1),b=getPerson(w,15),c=getPerson(w,5)
  for(const p of [a,b,c])Object.assign(p,{stress:8,energy:90,hunger:26,health:96,trait:'curious',priority:'wisdom',job:'scholar'})
  w.road={active:null,serial:1,next:1,pairs:[]}
  const map=new Map([a,b].map((p,i)=>[p.id,{id:p.id,p,x:764+i*40,y:506,action:'walk'}]))
  return {w,a,b,c,map}
}
function event(a,b,topic='meal',outcome='agree'){
  return {a:a.id,b:b.id,topic,outcome,root:0,depth:0,title:'나무 그늘에서',subject:'돌날',lines:['안녕','여기야','그래','좋아']}
}
function begin(){
  const {w,map}=pair()
  advance(w,1,map)
  const s=w.road.active
  for(const q of map.values())Object.assign(q,{action:'talk',trip:{encounter:s.since}})
  advance(w,1,map)
  return {w,map,s,a:getPerson(w,s.a),b:getPerson(w,s.b)}
}
test('a personal refusal is remembered for this neighbour, softens with time and changes a later answer',()=>{
  const {w,a,b,c}=pair()
  b.stress=2
  assert.equal(replyTo(w,a,b,'meal'),'yes')
  consequence(w,event(a,b,'meal','clash'),a,b)
  assert.ok(feeling(b,a.id,0)<0)
  assert.equal(feeling(b,c.id,0),0)
  assert.equal(inclination(w,b,a),null)
  assert.notEqual(replyTo(w,a,b,'meal'),'yes')
  assert.equal(replyTo(w,c,b,'meal'),'yes')
  assert.ok(Math.abs(feeling(b,a.id,440)-feeling(b,a.id,0)/4)<1e-6)
  assert.equal(replyTo({...w,time:440},a,b,'meal'),'yes')
})
test('two personalities and two priorities in the same village can choose differently',()=>{
  const {w,a,b}=pair()
  a.trait='devout';a.priority='faith';a.job='priest'
  assert.equal(inclination(w,a,b).topic,'ritual')
  a.trait='curious';a.priority='wisdom'
  assert.equal(inclination(w,a,b).topic,'craft')
  b.energy=17;b.trait='kind'
  assert.equal(replyTo(w,a,b,'care'),'later')
  b.trait='brave'
  assert.equal(replyTo(w,a,b,'care'),'no')
  a.trait='brave'
  assert.equal(decision(w,a,b,'craft','snap'),'clash')
  a.trait='kind'
  assert.equal(decision(w,a,b,'craft','snap'),'compromise')
})
test('the response and decision are made on their own beats, and an order can still cancel the meeting',()=>{
  const {w,map,s,a,b}=begin()
  assert.equal(s.topic,'craft')
  assert.equal(s.lines.filter(Boolean).length,1)
  assert.equal(s.reply,undefined)
  const alternative=reload(w)
  advance(alternative,3)
  assert.equal(alternative.road.active.reply,'yes')
  Object.assign(b,{trait:'brave',stress:94,energy:24,job:'farmer'})
  advance(w,3,map)
  assert.equal(s.reply,'snap')
  assert.equal(s.outcome,undefined)
  a.trait='kind'
  advance(w,3,map)
  assert.equal(s.outcome,'compromise')
  assert.equal(s.lines.filter(Boolean).length,3)
  assert.ok(orderLife(w,b.id,'rest').ok)
  advance(w,1,map)
  assert.equal(w.road.active,null)
  assert.ok(!a.experience&&!b.experience)
})
test('a saved open question replays identically and the work starts only after parting',()=>{
  const {w,map,a,b}=begin()
  advance(w,4,map)
  const v=reload(w)
  for(let i=0;i<8;i++){
    advance(w,1,map)
    advance(v,1)
    assert.deepEqual(w.road.active,v.road.active)
    assert.doesNotThrow(()=>reload(w))
  }
  for(const p of [a,b]){
    assert.equal(p.experience.plan.started,null)
    assert.equal(p.experience.plan.task,'study')
    assert.equal(p.experience.memories.length,1)
  }
  advance(w,3,map)
  assert.equal(a.experience.plan.started,w.time)
  assert.equal(a.activity,'work')
  const past=w.totalKnowledge
  assert.ok(orderLife(w,a.id,'rest').ok)
  assert.equal(a.experience.plan,null)
  completePlan(w,a,noop,noop)
  assert.equal(w.totalKnowledge,past)
  completePlan(w,b,noop,noop)
  completePlan(w,b,noop,noop)
  assert.equal(w.totalKnowledge,past+3)
})
test('help travels to a third person, keeps its origin, debits once, and can end in refusal',()=>{
  const {w,a,b,c}=pair()
  a.trait='kind';a.hunger=72;c.hunger=70
  consequence(w,event(a,b),a,b)
  assert.equal(w.food,99)
  assert.equal(a.hunger,50)
  const v=reload(w)
  v.time=40
  const first=getPerson(v,a.id),third=getPerson(v,c.id)
  const invitation=inclination(v,first,third)
  assert.equal(invitation.topic,'pass')
  assert.equal(invitation.thread.source,b.id)
  assert.notEqual(inclination(v,first,getPerson(v,b.id)).topic,'pass')
  const s={...event(first,third,'pass','refuse'),depth:1}
  consequence(v,s,first,third)
  assert.equal(v.food,99)
  assert.equal(third.hunger,70)
  assert.equal(third.experience.memories[0].root,0)
  assert.equal(third.experience.thread,null)
  assert.equal(first.experience.thread,null)
  assert.equal(feasible({...v,food:.3},first,third,'meal','agree'),'promise')
})
test('a real meal outside a dramatic scene also motivates repayment, a failed meal does not',()=>{
  const {w,a,b}=pair()
  a.links=[{kept:false}]
  kindness(w,a,b,'meal')
  assert.equal(a.experience,undefined)
  a.links[0].kept=true
  kindness(w,a,b,'meal')
  assert.equal(a.experience.thread.kind,'thanks')
  assert.equal(a.experience.thread.target,b.id)
})
test('a helper cannot improve the build until both are actually on site',()=>{
  const {w,a,b,map}=pair()
  consequence(w,event(a,b,'shelter'),a,b)
  a.activity='build';a.activityStart=0;a.activityUntil=17
  b.activity='work';b.activityStart=0;b.experience.plan.started=0
  const left=map.get(a.id),right=map.get(b.id)
  for(const p of [left,right])p.trip={start:0,code:p.p.activity}
  const check=(arrived=true)=>cooperate(w,map,()=>arrived,noop,noop)
  for(let i=0;i<6;i++)check(false)
  left.x=24
  for(let i=0;i<6;i++)check()
  assert.equal(a.activityUntil,17)
  left.x=764
  for(let i=0;i<3;i++)check()
  assert.equal(a.activityUntil,16)
  assert.equal(a.experience.thread.target,b.id)
  assert.equal(a.experience.memories[0].title,'함께 올린 기둥')
})
test('only bounded memories, valid targets, tasks and staged choices can be imported',()=>{
  const {w,map,a}=begin()
  advance(w,12,map)
  const raw=pack(w,defaults)
  for(const mutate of [
    (m)=>m.plan.task='grant',
    (m)=>m.plan.target=a.id,
    (m)=>m.memories[0].feeling=Infinity,
    (m)=>m.memories=Array(9).fill(m.memories[0]),
    (m,v)=>v.road.active.reply='fake',
    (m,v)=>v.road.active.outcome='gift',
    (m,v)=>v.road.recent=Array(41).fill('a'),
    (m,v)=>v.road.active.lines[2]=''
  ]){
    const data=JSON.parse(raw)
    mutate(getPerson(data.w,a.id).experience,data.w)
    assert.throws(()=>unpack(JSON.stringify(data)))
  }
})
