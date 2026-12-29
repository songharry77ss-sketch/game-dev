import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {advance,answerPrayer,createWorld,getPerson,mindView,pendingPrayer,upgrade} from '../src/sim.js'
import {missingTimber} from '../src/minds.js'
import {catchUp,defaults,pack,unpack} from '../src/save.js'
import {scenes} from '../src/epochs.js'
import {newWalker,setRoutes,step,changeRoads} from '../src/paths.js'
import {activityPoint} from '../src/settlement.js'

const hook=registerHooks({load(url,ctx,next){
  return url.endsWith('/soul.css')?{format:'module',source:'',shortCircuit:true}:next(url,ctx)
}})
const {perform}=await import('../src/encounters.js').finally(()=>hook.deregister())

const warning='마무리할 나무가 모자라네.'
const ian=w=>getPerson(w,9)
const home=w=>w.homes[ian(w).homeId-1]
function building(){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  advance(w,107)
  assert.equal(w.time,121)
  assert.equal(ian(w).activity,'build')
  assert.equal(ian(w).activityUntil,130)
  assert.equal(home(w).level,1)
  assert.match(upgrade(w,'clinic').message,/약초 움막/)
  assert.ok(w.wood<8)
  return w
}
function reloadPaused(w){
  const data=unpack(pack(w,{...defaults,paused:true,offline:true}))
  assert.equal(data.prefs.paused,true)
  catchUp(data.w,data.prefs,data.at-90000)
  assert.deepEqual(data.w,w)
  return data.w
}
function checkChild(w){
  advance(w,132-w.time)
  const child=getPerson(w,23)
  assert.equal(child.bornAt,132)
  assert.equal(child.name,'지유')
  assert.deepEqual(child.parents,[14,9])
}

test('a late walker gets his first building line on arrival, then the warning overrides it',()=>{
  const w=reloadPaused(building()),p=ian(w)
  setRoutes(w.era,scenes[w.era])
  const {x,y}=activityPoint(w,p)
  const a=newWalker(p,0,{x:x+40,y:y+20})
  let firstLine=0,walking=0
  while(w.time<125){
    const era=w.era
    advance(w,.125)
    if(era!==w.era){
      setRoutes(w.era,scenes[w.era])
      changeRoads(a)
    }
    step(a,.125,w.time,null,w,scenes[w.era])
    perform([a],w,null,p.id)
    if(a.action==='walk'){
      assert.equal(a.quote,'')
      walking++
    }else if(w.time<125){
      assert.equal(a.action,'build')
      assert.equal(a.quote,'기둥이 흔들리면 안 돼.')
      assert.equal(missingTimber(w,p),0)
      firstLine++
    }
  }
  assert.ok(walking>0&&firstLine>0)
  assert.equal(a.quote,warning)
  assert.equal(a.face.speaking,true)
  assert.equal(a.face.expression,'worried')
  assert.equal(missingTimber(w,p),8)
})

test('a restored walker still approaching at the warning tick speaks only on arrival',()=>{
  const w=reloadPaused(advance(building(),3)),p=ian(w),scene=scenes[w.era]
  setRoutes(w.era,scene)
  const {x,y}=activityPoint(w,p)
  const a=newWalker(p,0,{x:x+78,y})
  let walkingShort=false
  while(w.time<129){
    advance(w,.125)
    step(a,.125,w.time,null,w,scene)
    perform([a],w,null,p.id)
    if(w.time<125)continue
    assert.equal(missingTimber(w,p),8)
    if(a.action==='walk'){
      walkingShort=true
      assert.equal(a.quote,'')
      assert.equal(a.face.speaking,false)
    }else{
      assert.equal(a.quote,warning)
      assert.equal(a.face.expression,'worried')
    }
  }
  assert.ok(walkingShort)
  assert.equal(a.action,'build')
})

test('a shortage is announced before the last progress tick and the unfinished house stays at 99%',()=>{
  const w=advance(building(),3),p=ian(w)
  assert.equal(missingTimber(w,p),0)
  const a={id:p.id,p,action:'build'}
  for(let s=125;s<=129;s++){
    advance(w,1)
    assert.equal(w.time,s)
    assert.ok(home(w).progress<.98)
    assert.equal(missingTimber(w,p),8)
    perform([a],w,p.homeId,null)
    assert.equal(a.quote,warning)
    assert.equal(a.face.expression,'worried')
    assert.equal(mindView(w,p).thought,warning)
  }
  advance(w,1)
  perform([a],w,p.homeId,null)
  assert.equal(missingTimber(w,p),0)
  assert.equal(a.quote,'')
  assert.equal(home(w).level,1)
  assert.equal(home(w).progress,.99)
  checkChild(w)
})

test('a second prayer replaces the shortage immediately while paused and the restored build finishes',()=>{
  const w=reloadPaused(advance(building(),5)),p=ian(w),a={id:p.id,p,action:'build'}
  perform([a],w,null,p.id)
  assert.equal(a.quote,warning)
  const prayer=pendingPrayer(w)
  assert.equal(prayer.request.gift,'wood')
  assert.ok(answerPrayer(w,p.id,'grant').ok)
  perform([a],w,null,p.id)
  assert.equal(w.time,126)
  assert.equal(missingTimber(w,p),0)
  assert.equal(a.quote,prayer.request.grant)
  assert.equal(a.face.expression,'happy')
  assert.equal(mindView(w,p).thought,'별하와 저녁을 같이 먹어야지.')
  const saved=reloadPaused(w)
  advance(saved,4)
  assert.equal(home(saved).level,2)
  assert.equal(home(saved).progress,0)
  checkChild(saved)
})

test('the warning reports the full cost and clears for sufficient wood or an interrupted job',()=>{
  const w=advance(building(),4),p=ian(w)
  w.wood=7.99
  assert.equal(missingTimber(w,p),8)
  w.wood=8
  assert.equal(missingTimber(w,p),0)
  w.wood=0
  assert.equal(missingTimber(w,{...p,stunnedUntil:w.time+1}),0)
  assert.equal(missingTimber(w,{...p,activity:'rest'}),0)
  home(w).level=5
  assert.equal(missingTimber(w,p),0)
})
