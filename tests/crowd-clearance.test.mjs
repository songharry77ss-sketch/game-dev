import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import data from '../public/seoul.json' with {type:'json'}
import {makeDrive} from '../src/drive.js'
import {makeEncounters} from '../src/encounters.js'
import {makeTraffic} from '../src/traffic.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const dt=1/30

function street(){
  const scene=new Scene(),crowd=[]
  const drive=makeDrive(data,{impact(){},door(){}},()=>{}),{p}=drive
  const people=makeEncounters(scene,null,undefined,undefined,drive.canStroll)
  const traffic=makeTraffic(scene,data.exits,undefined,model=>crowd.push(model))
  let sim=11.2,shot,near
  function start(){
    drive.spawn()
    drive.syncLanding(24.14,-76.15+3.65,0)
    people.resetRoutes(true,3.65)
    shot=0
  }
  function hold(key,seconds,inspect){
    const keys=new Set(key?['Key'+key]:[])
    for(let i=0;i<Math.round(seconds/dt);i++){
      sim+=dt
      if(shot!==null)shot+=dt
      near=people.update(dt,sim,p,shot!==null)
      const nearby=traffic(dt,sim,p,people.actors,shot)
      nearby.push(...people.actors)
      drive.move(dt,keys,0,nearby)
      inspect()
    }
  }
  function join(){
    shot=null
  }
  function invite(){
    assert.equal(people.interact(p)?.name,'래퍼 여울')
    assert.ok(people.invite(near,p))
  }
  return {crowd,p,people,start,hold,join,invite}
}

// Inspect scene model positions, including walkers outside the
// short-range physics query. A pooled model must stay visible while nearby.
function observe({crowd,p,people}){
  const last=new Map()
  let frame=0,samples=0,fastest=0,pair=Infinity,player=Infinity,actor=Infinity
  function inspect(){
    frame++
    const local=[]
    for(const m of crowd){
      const v=m.position,prev=last.get(m)
      if(prev?.frame===frame-1&&distance(p,prev)<19){
        assert.ok(m.visible,'A nearby walker disappeared')
        fastest=Math.max(fastest,distance(v,prev)/dt)
      }
      if(!m.visible||distance(v,p)>20)continue
      samples++
      last.set(m,{frame,x:v.x,z:v.z})
      player=Math.min(player,distance(p,v))
      for(const a of people.actors)actor=Math.min(actor,distance(a,v))
      for(const u of local)pair=Math.min(pair,distance(u,v))
      if(v.x>18&&v.z<-81&&v.z>-92)assert.ok(v.x>=22.29,'Inside the stair rail')
      local.push(v)
    }
  }
  function check(){
    assert.ok(samples>frame*4,'Missing station foot traffic')
    assert.ok(fastest<2.8,'Walker jumped at '+fastest+' m/s')
    assert.ok(pair>.68,'Two walkers squeezed to '+pair+' m')
    assert.ok(player>.8,'Walker clipped the player at '+player+' m')
    assert.ok(actor>.8,'Walker clipped an actor at '+actor+' m')
  }
  return {inspect,check}
}

test('A moving observer with no heading still gets a visible and collidable crowd',()=>{
  const crowd=[]
  const traffic=makeTraffic(new Scene(),data.exits,undefined,m=>crowd.push(m))
  const p={x:24.14,z:-72.5,mode:'walk',speed:1.55,carX:16.6,carZ:-62}
  const nearby=traffic(dt,11.2,p)
  assert.ok(nearby.some(a=>a.radius>0))
  for(const m of crowd)assert.ok(Number.isFinite(distance(p,m.position)))
})

test('Replaying the full Exit 11 shot preserves the same crowd paths as street time advances',()=>{
  const g=street()
  function replay(){
    g.start()
    const {inspect,check}=observe(g),snapshots=[]
    for(const duration of [1,2,2,3.5]){
      g.hold('S',duration,inspect)
      snapshots.push(g.crowd.filter(m=>m.visible&&distance(m.position,g.p)<19)
        .map(({position:{x,z}})=>[x.toFixed(4),z.toFixed(4)]).sort())
    }
    check()
    return snapshots
  }
  const first=replay()
  assert.deepEqual(replay(),first)
})

// Come out of the tracking shot, approach the rapper and head north with
// her. The side steps test both sides of the bottleneck at the glass stair.
for(const [key,seconds,route] of [['',0,'centre'],['A',1,'rail'],['D',1.5,'shops']]){
  test('Walking with a companion through Exit 11 keeps the crowd separated near the '+route,()=>{
    const g=street(),{inspect,check}=observe(g)
    g.start()
    g.hold('S',1.5,inspect)
    g.people.greet()
    g.hold('S',.8,inspect)
    g.join()
    g.hold('W',.8,inspect)
    g.hold('',.3,inspect)
    g.invite()
    g.hold(key,seconds,inspect)
    g.hold('W',key?16:19,inspect)
    g.hold('',3,inspect)
    assert.ok(g.p.z<-92,'Could not get past the station')
    assert.equal(g.people.companion?.name,'래퍼 여울')
    check()
  })
}
