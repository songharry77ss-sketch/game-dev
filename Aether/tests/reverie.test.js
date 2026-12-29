import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,nursery} from '../src/sim.js'
import {validExperience} from '../src/experience.js'
import {inclination} from '../src/choices.js'
import {personalOptions,launchReverie,validReverie,fulfillReverie} from '../src/reverie.js'

function scene(){
  const w=createWorld(141),[p,q]=w.people,h=w.homes[p.homeId-1]
  Object.assign(p,{health:100,hunger:18,energy:90,stress:8})
  const log=(w,type,text,personId)=>w.logs.unshift({type,text,personId,time:w.time})
  const remember=(w,p,text)=>p.history.unshift({year:1,text})
  const begin=(w,p,activity)=>Object.assign(p,{activity,activityStart:w.time,activityUntil:w.time+12})
  const farmTask=(world,home)=>{
    assert.equal(world,w);assert.equal(home,h)
    return !w.era?'forage':h.plot.stage==='ripe'?'harvest':'sow'
  }
  const decision={task:'farm',thought:'오늘은 식구들이 먹을 열매를 따 와야지.',target:q.id}
  const launch=(patch={})=>launchReverie(w,p,{...decision,...patch},begin,farmTask,log,remember)
  const finish=completed=>fulfillReverie(w,p,log,remember,completed)
  return {w,p,q,h,launch,finish,decision}
}

test('options reflect personality, resources and work already happening in the same home',()=>{
  const {w,p,q,h}=scene()
  p.trait='devout'
  assert.equal(personalOptions(w,p)[0],'ritual')
  p.trait='diligent'
  assert.equal(personalOptions(w,p)[0],'build')
  w.food=5;w.wood=0
  assert.deepEqual(personalOptions(w,p),['farm','sing','rest','care'])
  w.era=1;h.plot.stage='ripe';q.activity='harvest'
  assert.deepEqual(personalOptions(w,p),['sing','rest','care'])
  p.mood='anxious'
  assert.equal(personalOptions(w,p)[0],'care')
  p.mood='steady';p.energy=22
  assert.equal(personalOptions(w,p)[0],'rest')
})

test('a resident cannot abandon another commitment or an urgent personal need',()=>{
  for(const change of [{age:17},{diedAt:0},{ordered:true},{companionId:2},{talkId:2},{visitId:2},
    {hunger:68},{energy:18},{health:46},{lesson:[2,0,0]},{treatId:2},{stunnedUntil:5},{admittedUntil:5},
    {activity:'hospital'},{activity:'sing'},{activity:'eat'},{experience:{plan:{task:'build'}}}]){
    const {w,p,launch}=scene()
    Object.assign(p,change)
    const before=structuredClone(w)
    assert.deepEqual(personalOptions(w,p),[],JSON.stringify(change))
    assert.equal(launch(),false)
    assert.deepEqual(w,before)
  }
  const {w,p}=scene()
  p.activity='social'
  assert.ok(personalOptions(w,p).length>=2)
  w.road={active:{a:2,b:p.id}}
  assert.deepEqual(personalOptions(w,p),[])
  delete w.road
  p.activity='work'
  const child=w.people[16]
  child.lesson=[p.id,0,w.time]
  assert.deepEqual(personalOptions(w,p),[])
  delete child.lesson
  Object.assign(child,{age:0,bornAt:w.time,parents:[p.id]})
  assert.equal(nursery(w).get(child.id),p.id)
  assert.deepEqual(personalOptions(w,p),[])
})

test('late decisions cannot spend missing supplies or act on stale identities and malformed prose',()=>{
  const {w,p,q,launch}=scene()
  assert.ok(personalOptions(w,p).includes('build'))
  w.wood=0;w.food=0
  const before=structuredClone(w)
  for(const patch of [{task:'build'},{task:'ritual'},{task:'work'},{task:'constructor'},{target:p.id},{target:999},
    {thought:'쉬자'},{thought:'쉬'.repeat(41)},{thought:'Go to sleep'},{thought:'<b>노래</b>'},
    {thought:'노래\n부르자'},{thought:null},{target:'2'}])assert.equal(launch(patch),false)
  assert.deepEqual(w,before)
  q.diedAt=0
  assert.equal(launch(),false)
  assert.equal(launch({target:0}),true)
})

test('foraging makes a real shift, a saveable intention, then a later invitation without extra rewards',()=>{
  const {w,p,q,launch,finish,decision}=scene()
  const before=structuredClone(q),food=w.food
  assert.equal(launch(),true)
  assert.equal(p.activity,'forage')
  assert.equal(p.history[0].text,decision.thought)
  assert.ok(w.logs[0].text.includes(decision.thought))
  assert.deepEqual(p.reverie,{...decision,label:'열매 따기',at:0,until:12})
  assert.ok(validReverie(w,JSON.parse(JSON.stringify(p))))
  assert.equal(launch(),false)
  w.time+=5;p.activityUntil+=5;p.reverie.until+=5
  assert.equal(finish(),false)
  assert.ok(validReverie(w,p))
  w.time=p.activityUntil
  assert.equal(finish(),true)
  assert.equal(p.reverie,undefined)
  assert.ok(validExperience(w,p))
  assert.equal(p.experience.thread.topic,'meal')
  assert.equal(p.experience.thread.target,q.id)
  assert.deepEqual(q,before)
  assert.equal(w.food,food)
  assert.equal(finish(),false)
  w.time=p.experience.thread.after
  assert.equal(inclination(w,p,q).thread,p.experience.thread)
})

test('unsuccessful work, an interruption, a lost neighbour or an existing promise cannot generate a new promise',()=>{
  for(const task of ['build','ritual','farm','rest','care','sing']){
    const {w,p,launch,finish}=scene()
    assert.equal(launch({task}),true)
    w.time=p.activityUntil
    assert.equal(finish(false),false)
    assert.equal(p.reverie,undefined)
    assert.equal(p.experience,undefined)
  }
  for(const why of ['order','death','another','busy']){
    const {w,p,q,launch,finish}=scene()
    launch({task:'sing'})
    if(why==='order')p.ordered=true
    if(why==='death')w.people.splice(1,1)
    if(why==='another')p.activity='rest'
    if(why==='busy')p.experience={thread:{kind:'grudge',until:99}}
    const before=structuredClone(p.experience)
    w.time=p.activityUntil
    assert.equal(finish(true),false)
    assert.equal(p.reverie,undefined)
    assert.deepEqual(p.experience,before)
    assert.equal(q.experience,undefined)
  }
})

test('successful work can lead to an invitation, sowing alone does not promise a meal',()=>{
  for(const [task,topic] of [['build','song'],['sing','song'],['ritual','ritual'],['farm','meal'],['farm',null]]){
    const {w,p,h,launch,finish}=scene()
    w.era=1;h.plot.stage=topic?'ripe':'fallow'
    assert.equal(launch({task}),true)
    w.time=p.activityUntil
    assert.equal(finish(true),!!topic)
    assert.equal(p.experience?.thread.topic??null,topic)
    assert.ok(validExperience(w,p))
  }
})

test('save validation accepts old worlds but rejects forged actions, dates, labels, targets and text',()=>{
  const {w,p,launch}=scene()
  assert.ok(validReverie(w,p))
  launch()
  for(const patch of [{task:'sing'},{at:-1},{at:1},{until:11},{label:'기부'},{thought:'<script>안녕</script>'},
    {target:p.id},{target:w.nextId},{target:-1},{target:1.5},{extra:true}]){
    assert.equal(validReverie(w,{...p,reverie:{...p.reverie,...patch}}),false,JSON.stringify(patch))
  }
  assert.equal(validReverie(w,{...p,reverie:null}),false)
  assert.equal(validReverie(w,{...p,activity:'sing'}),false)
  assert.equal(validReverie(w,{...p,ordered:true}),false)
})
