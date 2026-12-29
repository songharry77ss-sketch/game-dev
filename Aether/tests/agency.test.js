import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld,advance,getPerson,orderLife} from '../src/sim.js'
import {connect,disconnect,agency,optionsFor,applyAnswer,validInsights,genuineLine} from '../src/agency.js'
import {overhear} from '../src/experience.js'
import {conversation} from '../src/localLife.js'
import {unpack,pack,defaults} from '../src/save.js'
import {createBridge} from '../tools/island-bridge.mjs'
import {promptFor} from '../tools/island-prompt.mjs'
import {createServer} from 'node:http'
function choose(){
  const w=createWorld(277),map=new Map()
  const mind=connect(w)
  for(const [id,x] of [[1,763],[15,805]])map.set(id,{id,p:getPerson(w,id),x,y:506,action:'walk'})
  advance(w,2,map)
  const s=w.road.active
  const a=getPerson(w,s.a),b=getPerson(w,s.b)
  for(const actor of map.values())Object.assign(actor,{action:'talk',trip:{encounter:s.since}})
  const turn=(i,line,thought,code=optionsFor(w,a,b,s,i)[0])=>{
    const t={index:i,era:w.era,snapshot:s.lines?.slice(0,i).join('|')||'',waited:0,done:!!line,answer:line?{line,thought,code}:null}
    mind.meetings.set(s,t)
    return t
  }
  return {w,mind,s,map,a,b,turn,step:n=>advance(w,n,map)}
}
test('each voice can answer independently, decline and change the next activity, then reload',()=>{
  const {w,mind,s,a,b,turn,step}=choose()
  const code=optionsFor(w,a,b,s,0)[0]
  turn(0,'저쪽 언덕에 가 볼래?','둘이서 잠깐 걷고 싶네.',code)
  step(1)
  assert.equal(s.generated[0],true)
  assert.equal(s.insights.b,undefined)
  turn(1,'다리 아파서 난 못 가.','오늘은 좀 쉬고 싶어.','no')
  step(3)
  assert.equal(s.reply,'no')
  assert.ok(conversation(w,s,2).lines.includes('다리 아파서 난 못 가.'))
  turn(2,'그럼 나 혼자 다녀올게.',null,'refuse')
  step(3)
  turn(3,'응, 조심해서 다녀와.',null,'refuse')
  step(3)
  const save=pack(w,defaults)
  const v=unpack(save).w
  assert.deepEqual(v.road.active.generated,[true,true,true,true])
  assert.equal(v.road.active.insights.b,'오늘은 좀 쉬고 싶어.')
  assert.equal(agency(v),undefined)
  assert.ok(!save.includes('snapshot'))
  step(3)
  assert.equal(s.outcome,'refuse')
  assert.ok(a.experience.memories[0].feeling<0)
  assert.ok(!b.experience.plan)
  assert.ok(mind.meetings.has(s))
})
test('never hold the whole island for a late model, replay a late line or mutate a new save',()=>{
  const {w,s,a,b,turn,step}=choose()
  const pending=turn(0)
  step(4)
  assert.equal(s.at,null)
  assert.equal(w.time,6)
  step(1)
  const fallback=s.lines[0]
  assert.ok(fallback)
  pending.answer={line:'지금은 너무 늦었어.',code:s.topic}
  step(3)
  assert.equal(s.lines[0],fallback)
  assert.ok(s.lines[1])
  disconnect(w)
  assert.equal(applyAnswer(w,s,a,b,0),false)
  assert.equal(agency(w),undefined)
  assert.ok(orderLife(w,a.id,'rest').ok)
  step(1)
  assert.equal(w.road.active,null)
  assert.ok(!a.experience)
})
test('invalid choices, forged lines, future revelations and stale contexts are rejected',()=>{
  const {w,s,a,b,turn,step}=choose()
  turn(0,'내가 다 가질래.','다 내 거야.','createGold')
  step(1)
  assert.equal(s.generated,undefined)
  const r=turn(1,'시간이 없어.','늦었어.','no')
  r.snapshot='wrong'
  step(3)
  assert.equal(s.generated,undefined)
  assert.equal(genuineLine('<img>위험한 문장'),false)
  assert.equal(genuineLine('다시다시다시'),false)
  assert.equal(genuineLine('가'.repeat(50)),false)
  assert.equal(validInsights({...s,insights:{b:'첫마디야.'},generated:[false,false,false,false]}),false)
  assert.ok(!optionsFor(w,a,b,s,1).includes('build'))
})
test('only a nearby witness hears a public exchange, without receiving private thoughts',()=>{
  const {w,map,a,b,s,turn,step}=choose()
  turn(0,'기둥이 너무 무거워.','혼자 못 할까 봐 걱정이야.')
  step(1)
  Object.assign(s,{lines:['기둥이 너무 무거워.','현관 쪽은 내가 맡을게.','같이 하면 되겠다.','조심히 들어 보자.'],outcome:'agree',topic:'shelter'})
  const near=getPerson(w,5),far=getPerson(w,6)
  for(const p of [near,far]){
    p.activity='work';p.ordered=false
    map.set(p.id,{p,x:s.x+(p===near?50:500),y:s.y})
  }
  const keep=()=>{}
  assert.equal(overhear(w,map,s,a,b,keep,keep),near)
  const seen=near.experience.memories[0]
  assert.equal(seen.heard,'조심히 들어 보자.')
  assert.equal(seen.seen,a.id)
  assert.equal(seen.root,s.root)
  assert.equal(far.experience,undefined)
  assert.doesNotMatch(JSON.stringify(near.experience),/걱정이야/)
  assert.equal(overhear(w,map,s,a,b,keep,keep),undefined)
  assert.equal(overhear(w,null,s,a,b,keep,keep),undefined)
})

test('prompt choices stay within simulation actions and have no arbitrary transport',async()=>{
  const {w,s}=choose()
  const d=conversation(w,s,0)
  const question=promptFor(d)
  assert.throws(()=>promptFor({...d,options:['edit'] }))
  assert.ok(!question.request.messages[1].content.includes('undefined'))
  const engine={ready:async()=>{},running:true,busy:0,close(){},generate:async({schema})=>({
    '선택':schema.properties['선택']?.enum[0],'대사':'내가 먼저 갈까?','생각':'길이 어두워지네.'})}
  const bridge=createBridge(engine)
  await bridge.warm()
  const server=createServer(bridge.handle)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const host='http://127.0.0.1:'+server.address().port
  try{
    const headers=(await fetch(host,{method:'HEAD'})).headers
    const token=headers.get('x-island-model')
    assert.ok(token)
    const send=(origin,key)=>fetch(host,{method:'POST',headers:{origin,'Content-Type':'application/json','x-island-model':key},body:JSON.stringify(d)})
    assert.equal((await send('https://example.net',token)).status,403)
    assert.equal((await send(host,'wrong')).status,403)
    const r=await send(host,token)
    assert.equal((await r.json()).line,'내가 먼저 갈까?')
    assert.equal((await send(host,token)).status,429)
  }finally{bridge.close();server.close()}
})
