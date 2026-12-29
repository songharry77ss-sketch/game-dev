import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance} from '../src/sim.js'
import {seenLine,seenNews} from '../src/seenLines.js'

function start(){
  const w=advance(createWorld(),8)
  const p=w.people.find(p=>p.id===w.talk.a)
  const a={p,face:{expression:'worried',speaking:true,listening:false,time:8}}
  const b={p:w.people.find(p=>p.id===w.talk.b),face:{expression:'neutral',speaking:false,listening:true,time:8}}
  return {w,a,b,scene:{}}
}

test('The reader keeps only the caption shown and its appearance at the time',()=>{
  const {scene,w,a}=start()
  const old=structuredClone(w)
  const words='오늘은 어디서 자야 할지 걱정이야.'
  seenLine(scene,w,a,'say',words)
  assert.deepEqual(w,old)
  a.p.name='새 이름'
  a.p.age++
  a.face.expression='happy'
  const [entry]=scene.lines
  assert.equal(entry.words,words)
  assert.equal(entry.person.name,'미르')
  assert.notEqual(entry.person.age,a.p.age)
  assert.equal(entry.face.expression,'worried')
  assert.equal(entry.date,'1년 봄')
  assert.equal(entry.era,0)
  assert.ok(!('history' in entry.person))
  assert.ok(!('links' in entry.person))
  assert.deepEqual(Object.keys(entry.person).sort(),['activity','age','id','job','name','sex'])
})

test('Refreshes, pauses and news leave a continuing line alone; another speaker or a changed meaning is new',()=>{
  const {scene,w,a,b}=start()
  const refresh=()=>seenLine(scene,w,a,'say','잠깐.')
  const bulletin={key:'upgrade:10:1:34',title:'집 1단계 완공',detail:'목재 −4',adviserId:13}
  refresh()
  seenNews(scene,w,bulletin)
  seenNews(scene,w,bulletin)
  for(let n=0;n<50;n++){advance(w,.125);refresh()}
  assert.deepEqual(scene.lines.map(e=>e.kind),['say','news'])
  assert.equal(scene.lines.at(-1).words,bulletin.detail)
  seenLine(scene,w,b,'say','잠깐.')
  seenLine(scene,w,b,'mind','잠깐.')
  seenLine(scene,w,b,'song','♪ 잠깐.')
  seenLine(scene,w,b,'say','')
  assert.deepEqual(scene.lines.map(e=>e.kind),['say','news','say','mind','song'])
})

test('The same visit can cross cameras and ages, keeping only the most recent 64 items',()=>{
  const {scene,w,a,b}=start()
  for(let n=0;n<72;n++){
    w.time=n
    seenLine(scene,w,n%2?a:b,'mind','기억 '+n)
  }
  const next={lines:scene.lines}
  w.era=1
  seenLine(next,w,a,'mind','기억 71')
  assert.equal(next.lines.length,64)
  assert.equal(next.lines[0].words,'기억 9')
  assert.equal(next.lines.at(-2).era,0)
  assert.equal(next.lines.at(-1).era,1)
  assert.equal(next.lines.at(-1).date,'2년 봄')
  const fresh={}
  seenLine(fresh,w,a,'mind','기억 71')
  assert.equal(fresh.lines.length,1)
})
