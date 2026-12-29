import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,answerPrayer,createWorld,getPerson,mindView,orderLife,upgrade} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'
import {scenes} from '../src/epochs.js'
import {newWalker,setRoutes,step} from '../src/paths.js'

// Use the game actors and songs in Node, skipping only the panel stylesheet.
const style=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {expression,perform}=await import('../src/encounters.js').finally(()=>style.deregister())

function island(at,clinic=true){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  if(clinic)assert.ok(upgrade(w,'clinic').ok)
  return advance(w,at-w.time)
}

test('Ian worries on the walk, Narae hears the problem, then the pair settle on a repair',()=>{
  const w=island(223),scene=scenes[w.era]
  setRoutes(w.era,scene)
  const pair=[9,4].map(id=>newWalker(getPerson(w,id),0,{x:684,y:497}))
  const [ian,narae]=pair
  while(w.time<251){
    advance(w,.125)
    for(const a of pair)step(a,.125,w.time,null,w,scene)
    perform(pair,w,null,9)
    if(w.time<237||w.time>=251)continue
    const faces=pair.map(a=>a.face.expression)
    if(w.time<242){
      assert.equal(mindView(w,ian.p).thought,'비가 오면 또 집에 물이 샐 텐데.')
      assert.deepEqual(faces,['worried','neutral'])
      assert.ok(!ian.quote&&!narae.quote)
    }else if(w.time<245){
      assert.equal(ian.quote,'비가 오면 창가에 물이 고여.')
      assert.ok(narae.face.listening)
      assert.deepEqual(faces,['worried','worried'])
    }else if(w.time<248){
      assert.equal(narae.quote,'나무 틈이 벌어졌나 봐. 같이 볼까?')
      assert.ok(ian.face.listening)
      assert.deepEqual(faces,['neutral','neutral'])
    }else{
      assert.equal(ian.quote,'응. 이번에는 단단히 막아야지.')
      assert.ok(narae.face.listening)
      assert.deepEqual(faces,['happy','happy'])
    }
  }
  assert.equal(ian.p.activity,'build')
  assert.equal(ian.quote,'')
  assert.deepEqual(w,island(251))
})

test('the same pair at the same time can instead talk about music, or start singing immediately',()=>{
  const repair=island(243.5),song=island(243.5,false)
  const pair=[9,4].map(id=>({id,x:id,y:0}))
  function show(w){
    for(const a of pair){
      a.p=getPerson(w,a.id)
      a.action=a.p.activity
    }
    perform(pair,w,null,9)
    return pair.map(a=>a.quote)
  }
  assert.deepEqual(show(repair),['비가 오면 창가에 물이 고여.',''])
  assert.deepEqual(show(song),['','어제 들은 노래가 자꾸 맴돌아.'])
  assert.ok(pair.every(a=>a.face.expression!=='worried'))
  show(repair)
  assert.ok(orderLife(repair,9,'sing').ok)
  assert.deepEqual(show(repair),['',''])
  assert.ok(pair[0].lyric)
  assert.equal(pair[0].face.expression,'happy')
  assert.equal(pair[1].face.listening,false)
})

test('reloading during the final turn respects grief, illness and other personal states',()=>{
  const w=unpack(pack(island(248.5),defaults)).w
  const p=getPerson(w,9),line=mindView(w,p).line
  assert.equal(expression(p,w,line),'happy')
  for(const [changes,face] of [
    [{griefUntil:260},'sad'],[{mood:'low'},'sad'],[{health:20},'hurt'],
    [{admittedUntil:260},'tired'],[{energy:14},'tired'],[{stunnedUntil:260},'surprised'],
    [{mood:'anxious'},'worried'],[{happiness:12,stress:50},'angry']
  ])assert.equal(expression({...p,...changes},w,line),face)
})
