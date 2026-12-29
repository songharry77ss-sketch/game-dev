import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {createWorld,getPerson} from '../src/sim.js'

const style=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {daily}=await import('../src/soul.js').finally(()=>style.deregister())
function scene(){
  const w=createWorld(277)
  w.time=60
  const p=getPerson(w,5)
  const plan={task:'build',target:2,started:null,expires:90,label:'지붕 고치기',reason:'어제 내 지붕을 고쳐 줬으니 오늘은 내가 도울래.'}
  const memories=[
    {id:3,at:51,topic:'food',title:'열매 한 줌',thought:'배고플 때 열매를 나눠 줬어.',feeling:2},
    {id:2,at:40,topic:'help',title:'함께 수리한 지붕',thought:'어제는 내 손이 모자랐지.',feeling:3},
    {id:2,at:15,topic:'rift',title:'다툼',thought:'이렇게 바쁠 때 돌아서다니.',feeling:-2}
  ]
  p.experience={memories,plan}
  const render=()=>daily(w,p).split('id="intentions"')[1].split('<div class="liveMind"')[0]
  return {w,p,plan,memories,render}
}

test('a live encounter shows only words already spoken, then connects an action to its earlier cause',()=>{
  const {w,p,plan,memories,render}=scene()
  w.road={active:{a:p.id,b:2,at:60,lines:['잠깐 볼까?','좋아, 어디서?','바로 여기야.','응, 알겠어.'],title:'돌아온 약속'}}
  assert.match(daily(w,p),/돌아온 약속[\s\S]*잠깐 볼까/)
  assert.doesNotMatch(daily(w,p),/좋아, 어디서/)
  w.time+=3
  assert.match(daily(w,p),/좋아, 어디서/)
  assert.doesNotMatch(daily(w,p),/바로 여기야/)
  w.road.active=null
  Object.assign(memories[1],{root:10,depth:1})
  Object.assign(memories[2],{root:10,depth:0})
  plan.root=10
  assert.match(render(),/함께 수리한 지붕.*이 일의 계기.*다툼/)
})

test('the decision follows the right neighbour, then yields to the latest encounter when it expires',()=>{
  const {w,p,plan,render}=scene()
  const before=structuredClone(p.experience)
  assert.match(render(),/마음먹은 일.*지붕 고치기.*내가 도울래.*person:2.*마음이 풀림.*함께 수리한 지붕/)
  assert.doesNotMatch(render(),/열매 한 줌/)
  assert.deepEqual(p.experience,before)
  plan.started=0
  assert.match(render(),/실행 중/)
  w.time=plan.expires
  assert.doesNotMatch(render(),/실행 중|마음먹은 일|내가 도울래/)
  assert.match(render(),/person:3.*믿음이 생김.*열매 한 줌/)
  const earlier=daily(w,p).split('id="earlierMoments"')[1]
  assert.match(earlier,/마음이 풀림.*함께 수리한 지붕.*서운함.*다툼/)
  assert.doesNotMatch(earlier,/열매 한 줌/)
})
test('personal memories survive a death and lose their link when the resident leaves the archive',()=>{
  const {w,p,render}=scene()
  const q=getPerson(w,2)
  q.diedAt=w.time
  w.dead.push(w.people.splice(w.people.indexOf(q),1)[0])
  p.experience.plan=null
  p.experience.memories.shift()
  assert.match(render(),/person:2.*돌아보기.*고인.*함께 수리한 지붕/)
  w.dead.pop()
  assert.match(render(),/옛 이웃.*함께 수리한 지붕/)
  assert.doesNotMatch(render(),/button|data-act/)
})
test('empty old saves stay quiet and text from the world remains plain text',()=>{
  const {w,p,plan,memories,render}=scene()
  const q=getPerson(w,2)
  q.name='"<name>'
  plan.label='<task>'
  plan.reason='<why>'
  memories[1].title='<title>'
  memories[1].thought='<thought>'
  assert.match(render(),/&lt;task&gt;.*&lt;why&gt;.*&quot;&lt;name&gt;.*&lt;title&gt;.*&lt;thought&gt;/)
  delete p.experience
  assert.match(render(),/^ hidden><\/div>/)
  assert.match(daily(w,p),/id="earlierMoments" hidden><\/div>/)
})

test('private thoughts follow the selected speaker and the first visible turn, even when supplied early or late',()=>{
  const {w,p}=scene()
  const q=getPerson(w,2)
  const s={a:p.id,b:q.id,at:null,title:'먼저 건넨 말',lines:['걱정 마.','정말?','응.','다행이다.']}
  w.road={active:s}
  const a='사실은 무서워.'
  const b='어깨가 떨리는데.'
  s.insights={a,b}
  assert.doesNotMatch(daily(w,p),/사실은 무서워|로컬 AI/)
  s.at=w.time
  assert.match(daily(w,p),/걱정 마\..*속마음.*사실은 무서워\..*로컬 AI/)
  assert.doesNotMatch(daily(w,p),/어깨가 떨리는데|정말\?/)
  assert.doesNotMatch(daily(w,q),/사실은 무서워|어깨가 떨리는데|로컬 AI/)
  w.time+=3
  s.lines[1]=''
  assert.doesNotMatch(daily(w,q),/어깨가 떨리는데|로컬 AI/)
  s.lines[1]='정말?'
  delete s.insights.b
  assert.doesNotMatch(daily(w,q),/로컬 AI/)
  assert.doesNotMatch(daily(w,p),/무슨 얘긴지 조금 더 들어 보자/)
  s.insights.b=b+' <img src=x>'
  assert.match(daily(w,q),/정말\?.*속마음.*어깨가 떨리는데\. &lt;img src=x&gt;.*로컬 AI/)
  assert.doesNotMatch(daily(w,q),/사실은 무서워|<img src=x>/)
  assert.doesNotMatch(daily(w,getPerson(w,3)),/사실은 무서워|어깨가 떨리는데|로컬 AI/)
  w.time+=9
  s.result='둘이 웃었습니다.'
  assert.match(daily(w,p),/방금 나눈 말.*사실은 무서워/)
  w.road.active=null
  assert.doesNotMatch(daily(w,p),/로컬 AI/)
})

test('an independent decision points to the right memory, hides competing wishes and expires without losing them',()=>{
  const {w,p,render}=scene()
  p.experience.plan=null
  p.experience.thread={kind:'thanks',target:3,until:100}
  p.reverie={at:61,until:80,label:'먹을거리 <수확>',task:'farm',thought:'열매를 더 따서 <나눠> 먹자.',target:2}
  assert.match(render(),/다음엔 내가 먼저 도와야지.*person:3/)
  assert.doesNotMatch(daily(w,p),/로컬 AI/)
  w.time=61
  const before=structuredClone(p)
  assert.match(render(),/스스로 택한 일.*먹을거리 &lt;수확&gt;.*열매를 더 따서 &lt;나눠&gt; 먹자\..*로컬 AI.*person:2.*지붕/)
  assert.doesNotMatch(daily(w,p),/<나눠>|<수확>|다음엔 내가 먼저 도와야지|지금의 목표/)
  assert.match(daily(w,p),/최근 기억.*열매 한 줌/)
  assert.deepEqual(p,before)
  p.reverie.target=0
  assert.doesNotMatch(render(),/data-act="person:/)
  w.time=80
  assert.match(render(),/다음엔 내가 먼저 도와야지.*person:3/)
  assert.doesNotMatch(daily(w,p),/로컬 AI|열매를 더 따서/)
})

test('plans, ordinary conversations and encounters take precedence over a separate decision',()=>{
  const {w,p,render}=scene()
  p.reverie={at:55,until:79,label:'쉬기',task:'rest',thought:'잠깐 누워야겠다.',target:0}
  assert.match(render(),/지붕 고치기/)
  assert.doesNotMatch(daily(w,p),/로컬 AI|잠깐 누워야겠다/)
  p.experience.plan=null
  w.road={active:{a:p.id,b:2,at:w.time,title:'새 이야기',lines:['저기 봐.','','',''],insights:{a:'무슨 빛일까?'}}}
  const talk=daily(w,p)
  assert.match(talk,/저기 봐\..*무슨 빛일까\?/)
  assert.doesNotMatch(talk,/잠깐 누워야겠다/)
  assert.equal(talk.match(/로컬 AI/g).length,1)
  w.road.active=null
  p.talkId=2
  p.activityStart=w.time-5
  w.talk={a:p.id,b:2,topic:'meal',era:0,reply:0,telling:0}
  assert.match(daily(w,p),/나누는 이야기.*dialogue/)
  assert.doesNotMatch(daily(w,p),/로컬 AI|잠깐 누워야겠다/)
  p.talkId=null
  w.talk=null
  assert.match(render(),/잠깐 누워야겠다.*로컬 AI/)
})

test('the journal keeps a personal choice without displaying it twice while the choice is current',()=>{
  const {w,p}=scene()
  p.experience.plan=null
  const thought='열매를 하나 더 따서 동생에게 줘야지.'
  p.reverie={at:60,until:72,task:'farm',label:'열매 따기',thought,target:0}
  p.history=[thought,'한 끼','첫눈','작은 집','함께 부른 노래'].map(text=>({year:1,text}))
  const before=structuredClone(p.history)
  const html=daily(w,p)
  assert.equal(html.split(thought).length,2)
  assert.match(html,/최근 기억.*한 끼.*첫눈.*작은 집.*함께 부른 노래/)
  w.time=72
  const past=daily(w,p)
  assert.doesNotMatch(past,/로컬 AI|스스로 택한 일|함께 부른 노래/)
  assert.match(past,/최근 기억.*열매를 하나 더.*한 끼.*첫눈.*작은 집/)
  assert.deepEqual(p.history,before)
})
