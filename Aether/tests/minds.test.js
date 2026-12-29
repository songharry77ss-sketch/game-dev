import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorld,advance,cast,orderLife,getPerson,lifeView,mindView,getStats,setMood,answerPrayer
} from '../src/sim.js'
import {pack,unpack,defaults} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w
const pair=w=>[getPerson(w,w.talk.a),getPerson(w,w.talk.b)]

test('two neighbors meet, take turns and actually follow up on a building plan',()=>{
  const w=createWorld(277)
  advance(w,3)
  const [a,b]=pair(w)
  assert.equal(w.talk.topic,'home')
  assert.equal(a.talkId,b.id)
  assert.equal(b.talkId,a.id)
  assert.equal(a.activity,'talk')
  assert.equal(a.activityUntil,b.activityUntil)
  assert.equal(lifeView(w,a).place,'plaza')
  assert.equal(a.companionId,null)
  assert.ok(mindView(w,a).approaching)
  assert.deepEqual(mindView(w,a).lines,[])
  const project=lifeView(w,a).home
  const before=project.level
  const checkpoint=reload(w)
  advance(w,5)
  const lines=[]
  for(const speaker of [a,b,a]){
    const untouched=structuredClone(w)
    const talker=mindView(w,speaker), other=mindView(w,speaker===a?b:a)
    assert.equal(talker.partnerId,speaker.talkId)
    assert.ok(talker.speaking&&talker.line.length)
    assert.equal(other.line,'')
    assert.equal(other.speaking,false)
    assert.ok(talker.thought&&talker.goal&&talker.reason)
    assert.notEqual(other.thought,talker.thought)
    lines.push({id:speaker.id,text:talker.line})
    assert.deepEqual(talker.lines,lines)
    assert.deepEqual(other.lines,lines)
    assert.deepEqual(w,untouched)
    assert.deepEqual(reload(w),w)
    advance(w,3)
  }
  advance(checkpoint,14)
  assert.deepEqual(w,checkpoint)
  assert.deepEqual(lines,[
    {id:10,text:'오늘은 어디서 자야 할지 걱정이야.'},
    {id:13,text:'내가 모은 나무 중에 곧은 게 있어.'},
    {id:10,text:'고마워. 그럼 집터부터 다져 볼게.'}
  ])
  assert.equal(w.talk,null)
  assert.equal(a.activity,'build')
  assert.equal(b.activity,'work')
  assert.equal(a.talkId,0)
  const view=mindView(w,a)
  assert.equal(view.partnerId,null)
  assert.deepEqual(view.lines,lines)
  assert.ok(view.memory.includes(b.name))
  assert.ok(view.friends[0].affinity>0)
  assert.equal(view.friends[0].affinity,mindView(w,b).friends[0].affinity)
  assert.ok(w.logs.some(l=>l.type==='talk'&&l.text.includes(a.name)&&l.text.includes(b.name)))
  advance(w,17)
  assert.equal(project.level,before+1)
})

test('an earlier conversation brings a friend to the clinic and leads to a remembered thank-you',()=>{
  const w=createWorld(277)
  advance(w,17)
  const a=getPerson(w,10),b=getPerson(w,13),before=mindView(w,a).affinity
  cast(w,'bolt',a.id)
  advance(w,4)
  assert.equal(b.visitId,a.id)
  assert.equal(lifeView(w,b).label,'친구 병문안 가는 중')
  assert.match(mindView(w,a).reason,/친구/)
  assert.deepEqual(reload(w),w)
  const interrupted=reload(w)
  assert.ok(orderLife(interrupted,b.id,'rest').ok)
  advance(interrupted,5)
  assert.equal(getPerson(interrupted,b.id).visitId,0)
  assert.equal(getPerson(interrupted,a.id).links[0].thanks,undefined)
  advance(w,3)
  assert.equal(lifeView(w,b).label,'친구 병문안 중')
  assert.ok(mindView(w,a).affinity>before)
  assert.equal(mindView(w,b).affinity,mindView(w,a).affinity)
  assert.match(mindView(w,a).memory,/병문안/)
  const saved=reload(w)
  for(let i=0;i<200&&w.talk?.topic!=='thanks';i++)advance(w,1)
  assert.equal(w.talk?.topic,'thanks')
  assert.equal(w.talk.a,a.id)
  assert.equal(w.talk.b,b.id)
  advance(w,11)
  const lines=mindView(w,b).lines
  assert.match(lines[0].text,/입원/)
  assert.deepEqual(reload(w),w)
  advance(w,3)
  assert.deepEqual(mindView(w,a).lines,lines)
  assert.match(mindView(w,b).memory,/병문안/)
  assert.ok(!a.links.some(f=>f.thanks))
  advance(saved,w.time-saved.time)
  assert.deepEqual(saved,w)
})

test('family has priority over friends, and neither visitor can be pulled out of a player order',()=>{
  for(const ordered of [[],[7],[7,12]]){
    const w=createWorld(277)
    advance(w,32)
    const p=getPerson(w,8)
    assert.equal(p.links[0].id,12)
    assert.equal(p.partnerId,7)
    for(const id of ordered)assert.ok(orderLife(w,id,'rest').ok)
    cast(w,'bolt',p.id)
    advance(w,4)
    const expected=ordered.length===0?7:ordered.length===1?12:0
    assert.equal(lifeView(w,p).visitorId,expected)
    for(const id of ordered)assert.equal(getPerson(w,id).activity,'rest')
    assert.equal(w.people.filter(q=>q.visitId===p.id).length,expected?1:0)
    assert.deepEqual(reload(w),w)
  }
})

test('returning to a topic rotates complete exchanges without consuming simulation randomness',()=>{
  const w=createWorld(277), seen=new Map()
  for(let i=0;i<450;i++){
    advance(w,1)
    if(!w.talk)continue
    const [a]=pair(w)
    if(a.activityUntil-w.time!==3)continue
    const key=w.talk.topic, lines=mindView(w,a).lines
    const prior=seen.get(key)??[]
    assert.ok(lines.every(({text},i)=>text!==prior.at(-1)?.[i]?.text))
    prior.push(lines)
    seen.set(key,prior)
    assert.deepEqual(mindView(reload(w),a).lines,lines)
  }
  assert.ok([...seen.values()].some(rows=>rows.length>=3))
  const alternate=createWorld(277)
  alternate.tellings={home:2,meal:1,craft:1}
  advance(alternate,w.time)
  assert.equal(alternate.seed,w.seed)
  assert.equal(alternate.totalKnowledge,w.totalKnowledge)
  assert.deepEqual(alternate.people.map(p=>p.activity),w.people.map(p=>p.activity))
  const corrupt=reload(w)
  corrupt.tellings.home=999
  assert.throws(()=>reload(corrupt))
})

test('hunger, stress, energy and food supply change the discussion and its outcome',()=>{
  const meal=createWorld(277)
  getPerson(meal,10).hunger=64
  advance(meal,16)
  const [a,b]=pair(meal)
  assert.equal(meal.talk.topic,'meal')
  const previous=a.hunger, stock=meal.food, rate=getStats(meal).foodRate
  advance(meal,1)
  assert.equal(meal.food,stock+rate-2)
  assert.ok(a.hunger<previous-45)
  assert.ok(mindView(meal,b).memory.includes('나눠 먹'))
  const tired=createWorld(277)
  getPerson(tired,10).energy=26
  getPerson(tired,10).hunger=70
  tired.food=0
  for(const p of tired.people){p.auto=false;p.job=p.baseJob='woodcutter'}
  advance(tired,3)
  assert.equal(tired.talk.topic,'forage')
  advance(tired,14)
  assert.ok(tired.food>=0)
  assert.ok(tired.people.some(p=>p.activity==='forage'))
  const support=createWorld(277)
  setMood(support,10,'anxious')
  assert.match(mindView(support,getPerson(support,10)).thought,/걱정/)
  advance(support,3)
  assert.equal(support.talk.topic,'ease')
  const [asking]=pair(support)
  advance(support,14)
  assert.equal(asking.activity,'care')
  assert.ok(asking.stress<40)
})

test('orders, courtship, family visits, injuries and death immediately release both neighbors',()=>{
  for(const interrupt of ['rest','court','bolt','fire','meteor','trial']){
    const w=createWorld(277)
    advance(w,3)
    const [a,b]=pair(w)
    if(interrupt==='rest'||interrupt==='court'){
      assert.ok(orderLife(w,a.id,interrupt,b.id).ok)
      assert.equal(a.activity,interrupt)
      if(interrupt==='court')assert.equal(b.companionId,a.id)
    }else if(interrupt==='trial'){
      w.prayer={type:0,personId:a.id,due:w.time+10}
      assert.ok(answerPrayer(w,a.id,'trial').ok)
    }else assert.ok(cast(w,interrupt,a.id).ok)
    assert.equal(w.talk,null)
    assert.equal(b.talkId,0)
    assert.ok(!w.people.some(q=>q.activity==='talk'))
    assert.equal(mindView(w,b).friends.length,0)
    assert.deepEqual(reload(w),w)
  }
  const w=createWorld(277)
  for(const p of w.people){
    if([1,3].includes(p.id))p.rounds=1
    else if(p.age>=18)orderLife(w,p.id,'rest')
  }
  cast(w,'bolt',17)
  advance(w,3)
  assert.deepEqual(pair(w).map(p=>p.id).sort(),[1,3])
  advance(w,1)
  assert.equal(w.talk,null)
  assert.equal(getPerson(w,1).visitId,17)
})

test('relationships are remembered, shape future choices and have bounded storage',()=>{
  const w=createWorld(277)
  const topics=new Set()
  let repeatedBond=false
  for(let i=0;i<900;i++){
    advance(w,1)
    if(w.talk){
      topics.add(w.talk.topic)
      if(mindView(w,pair(w)[0]).affinity>0)repeatedBond=true
    }
  }
  assert.ok(topics.size>=8)
  assert.ok(repeatedBond)
  assert.ok(w.people.every(p=>p.links.length<=5))
  assert.ok(w.people.some(p=>p.links.some(f=>f.affinity>=30)))
  assert.deepEqual(reload(w),w)
})

test('old v2 worlds enter conversation normally while malformed meeting references are rejected',()=>{
  const legacy=createWorld(277)
  delete legacy.talk
  for(const p of legacy.people){delete p.talkId;delete p.links}
  const w=reload(legacy)
  advance(w,9.5)
  assert.ok(w.talk)
  assert.ok(mindView(w,pair(w)[0]).speaking)
  for(const edit of [
    x=>x.talk.a=x.talk.b, x=>x.talk.topic='__proto__', x=>x.talk.era=99,
    x=>pair(x)[0].talkId=0, x=>pair(x)[0].ordered=true,
    x=>pair(x)[1].activityUntil++, x=>pair(x)[1].companionId=1,
    x=>x.people[0].activity='talk', x=>x.people[0].links=[{id:1,topic:'meal'}]
  ]){
    const bad=structuredClone(w)
    edit(bad)
    assert.throws(()=>reload(bad))
  }
  const saved=reload(w)
  advance(saved,720)
  for(let i=0;i<1440;i++)advance(w,.5)
  assert.deepEqual(w,saved)
})
