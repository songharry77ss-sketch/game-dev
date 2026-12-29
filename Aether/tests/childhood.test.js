import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorld,advance,cast,editPerson,getPerson,getStats,learning,lessonView,lifeView,
  mindView,nursery,orderLife,YEAR
} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'

const reload=w=>unpack(pack(w,defaults)).w
const pupil=w=>getPerson(w,19)

test('children observe named working mentors without producing work or advancing time in a view',()=>{
  const w=createWorld(277)
  advance(w,1)
  const p=pupil(w),before=structuredClone(w)
  const students=learning(w),carers=new Set(nursery(w).values())
  assert.deepEqual([...students],[[18,6],[19,4]])
  for(const [child,teacher] of students){
    const adult=getPerson(w,teacher)
    assert.equal(adult.activity,'work')
    assert.ok(adult.age>=18&&!carers.has(teacher))
    assert.equal(lifeView(w,getPerson(w,child)).mentorId,teacher)
  }
  const view=lessonView(w,p)
  assert.equal(view.mentorName,'나래')
  assert.equal(view.interest,'scholar')
  assert.equal(view.interestName,'석기 장인')
  assert.equal(view.lessons,0)
  assert.equal(lifeView(w,p).activity,'learn')
  assert.ok(mindView(w,p).reason.includes('나래'))
  assert.equal(orderLife(w,p.id,'work').ok,false)
  assert.deepEqual(before,w)
  for(const child of before.people)delete child.lesson
  assert.deepEqual(getStats(before),getStats(w))
  advance(w,4.5)
  const saved=reload(w)
  assert.ok(lessonView(w,p).sessionProgress>50)
  advance(w,2.5)
  advance(saved,2.5)
  assert.deepEqual(saved,w)
  assert.equal(lessonView(w,p).lessons,1)
  assert.equal(lessonView(w,p).lastMentorId,4)
  assert.ok(p.history.some(h=>h.text.includes('나래')&&h.text.includes('석기 장인')))
})

test('an interrupted lesson gives no credit and never displaces a direct order',()=>{
  for(const mode of ['rest','sing','care','bolt','death','mentor']){
    const w=createWorld(277)
    advance(w,4)
    if(mode==='death'||mode==='bolt')cast(w,mode==='death'?'meteor':'bolt',4)
    else if(mode==='mentor')orderLife(w,4,'rest')
    else assert.ok(orderLife(w,19,mode).ok)
    assert.ok(!learning(w).has(19))
    const saved=reload(w)
    advance(saved,4)
    assert.equal(lessonView(saved,pupil(saved)).lessons,0)
    assert.ok(!pupil(saved).history.some(h=>h.text.includes('배웠습니다')))
  }
})

test('sustained childhood learning informs the first trade but respects a chosen career',()=>{
  const w=createWorld(277)
  advance(w,17)
  cast(w,'bolt',10)
  advance(w,129)
  cast(w,'bolt',13)
  advance(w,7)
  assert.equal(getPerson(w,23).bornAt,121)
  assert.equal(getPerson(w,10).links[0].keptAt,153)
  const p=pupil(w)
  assert.equal(lessonView(w,p).progress,100)
  assert.equal(lessonView(w,p).interest,'scholar')
  const manual=reload(w)
  editPerson(manual,p.id,{job:'woodcutter'})
  const duration=p.bornAt+16*YEAR-w.time
  advance(w,duration)
  advance(manual,duration)
  assert.equal(p.age,16)
  assert.equal(p.baseJob,'scholar')
  assert.ok(p.history.some(h=>h.text.includes('첫 진로')))
  assert.equal(pupil(manual).job,'woodcutter')
  assert.ok(!learning(w).has(p.id))
  assert.deepEqual(reload(w),w)
  advance(w,30)
  assert.equal(p.firstTrade,undefined)
})

test('old saves need no school fields and forged lesson data is rejected',()=>{
  const w=createWorld(277)
  assert.deepEqual(reload(w),w)
  const legacy=structuredClone(w)
  pupil(legacy).auto=false
  delete pupil(legacy).baseJob
  const old=reload(legacy)
  assert.equal(lessonView(old,pupil(old)).interest,pupil(old).job)
  advance(w,1)
  for(const change of [
    p=>p.lesson[0]=p.id,p=>p.lesson[0]=6,p=>p.lesson[1]=52,p=>p.lesson[2]=2,
    p=>p.study=[1,2,3,4,-1,6],p=>p.study=['2',2,3,4,0,6],p=>p.firstTrade=25
  ]){
    const bad=structuredClone(w)
    change(pupil(bad))
    assert.throws(()=>reload(bad))
  }
})
