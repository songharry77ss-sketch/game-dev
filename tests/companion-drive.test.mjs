import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Texture,TextureLoader} from 'three'
import data from '../public/seoul.json' with {type:'json'}
import {makeDrive} from '../src/drive.js'
import {makeEncounters} from '../src/encounters.js'
import {makeTraffic} from '../src/traffic.js'
import {addRoads} from '../src/roads.js'
import {boulevard} from '../src/boulevard.js'

// Build the same collision shapes as makeWorld. Only the image loading and
// texture painting need stand-ins in Node, not any collision or routing code.
function streetFurniture(){
  const scene=new Scene(),solids=[]
  const blank=()=>{},gradient=()=>({addColorStop:blank})
  const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
  const canvas=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:image,getImageData:(_x,_y,w,h)=>image(w,h)
  },{get:(obj,k)=>obj[k]??blank})
  const load=TextureLoader.prototype.load
  assert.equal(typeof document,'undefined')
  try{
    globalThis.document={createElement:()=>({getContext:()=>canvas})}
    TextureLoader.prototype.load=()=>new Texture()
    addRoads(scene,data,solids)
    boulevard(scene,solids,{value:0})
  }finally{
    TextureLoader.prototype.load=load
    delete globalThis.document
  }
  assert.ok(solids.length)
  return solids
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const props=streetFurniture(),dt=1/30
function game(stepSize=dt){
  const dt=stepSize
  const scene=new Scene(),records=new Map()
  const drive=makeDrive(data,{door(){},impact(){}},()=>{})
  drive.setProps(props)
  const p=drive.p
  const storage={
    getItem:key=>records.get(key)??null,
    setItem:(key,value)=>records.set(key,value),
    removeItem:key=>records.delete(key)
  }
  const people=makeEncounters(scene,storage,undefined,undefined,drive.canStroll)
  const traffic=makeTraffic(scene,data.exits)
  let sim=11.2,near=null,shot=null,view=p.yaw
  function opening(lead){
    drive.spawn()
    drive.syncLanding(24.14,-76.15+lead,0)
    people.resetRoutes(true,lead)
    shot=view=0
  }
  function hold(input,seconds,check){
    const keys=new Set([...input].map(k=>'Key'+k))
    for(let i=0;i<Math.round(seconds/dt);i++){
      sim+=dt
      if(shot!==null)shot+=dt
      // Match main.js: update companion, steer ambient traffic, then move.
      near=people.update(dt,sim,p,shot!==null)
      const nearby=traffic(dt,sim,p,people.actors,shot)
      if(p.mode==='walk')nearby.push(...people.actors)
      drive.move(dt,keys,view,nearby)
      check?.()
    }
    return near
  }
  return {drive,p,people,hold,opening,joinStreet(){shot=null},records,get near(){return near}}
}

test('Sliding around the Gangnam Square planter does not end a walk mid-story',()=>{
  const step=1/24
  const {p,people,hold,drive}=game(step)
  hold('W',75*step)
  hold('',19*step)
  const partner=people.actors[0]
  assert.equal(people.interact(p).name,partner.name)
  hold('',84*step)
  assert.ok(people.invite(partner,p))
  hold('',16*step)
  let brushes=0,stories=0
  hold('W',12,()=>{
    if(!drive.canStroll(p.x,p.z))brushes++
    if(people.shareStory(p,step,true))stories++
    assert.equal(people.companion,partner)
    assert.ok(drive.canStroll(partner.x,partner.z))
    assert.ok(distance(p,partner)<3)
  })
  assert.ok(brushes>=27)
  assert.equal(stories,1)
})

function firstInvitation({p,people,near,records},name){
  assert.equal(near?.name,name)
  assert.equal(people.canInvite(near,p),false)
  assert.equal(people.invite(near,p),false)
  assert.equal(people.companion,null)
  assert.equal(people.met.size,0)
  assert.equal(records.size,0)
  const line=people.interact(p)
  assert.equal(line?.name,name)
  assert.equal(line.index,0)
  assert.ok(people.saved&&records.size===1)
  const original=new Map(records)
  assert.ok(people.canInvite(near,p))
  assert.ok(people.invite(near,p))
  assert.equal(people.companion,near)
  assert.deepEqual(records,original)
  return function unchanged(){
    assert.deepEqual(people.met,new Set([name]))
    assert.equal(people.lastLine(near),line.text)
    assert.deepEqual(records,original)
  }
}

function walkAndStop({p,drive,people,hold},seconds){
  const partner=people.companion,from={...partner}
  let last=from
  function check(){
    assert.equal(people.companion,partner)
    assert.ok(drive.canStroll(partner.x,partner.z))
    const gap=distance(p,partner)
    assert.ok(gap>.75&&gap<3.6,'Lost walking position at '+gap+' m')
    assert.ok(distance(last,partner)<3*dt,'Companion jumped between frames')
    last={...partner}
  }
  hold('S',seconds,check)
  assert.ok(distance(partner,from)>5&&partner.speed>1)
  hold('',1.5,check)
  assert.ok(p.speed<.05&&partner.speed<.05&&distance(p,partner)<1.6)
  return from
}

function exitWalk(lead){
  const g=game(),{people,hold}=g
  g.opening(lead)
  const rapper=people.actors.find(a=>a.name==='래퍼 여울')
  assert.ok(Math.abs(rapper.z-g.p.z+3.85)<.1)
  hold('S',1.5)
  people.greet()
  hold('S',.8)
  assert.ok(people.greetingWeight()>.9)
  g.joinStreet()
  hold('W',.8)
  const actor=hold('',.3)
  const unchanged=firstInvitation(g,rapper.name)
  return {g,actor,unchanged}
}

for(const lead of [0,3.65])test('Exit 11 at +'+lead+' m: greet without journal credit, meet the rapper and return to the route',()=>{
  const {g,actor,unchanged}=exitWalk(lead),{people,hold}=g
  // With the shifted opening, leaving here puts a second walker on a
  // recorded waypoint. The return trip must route around him.
  const home=walkAndStop(g,lead?3.55:4)
  unchanged()
  let last={...actor},closest=Infinity
  people.leave()
  assert.equal(people.companion,null)
  hold('',9,()=>{
    assert.ok(distance(last,actor)<3*dt,'Jumped back to the original route')
    closest=Math.min(closest,distance(home,actor))
    last={...actor}
  })
  assert.ok(closest<.15,'Return stalled '+closest.toFixed(2)+' m from the original route')
  assert.ok(actor.z>home.z+1,'Did not resume the southbound walk')
  unchanged()
})

test('A walking partner leaves the next conversation available and can be replaced after goodbye',()=>{
  const {g,actor,unchanged}=exitWalk(3.65),{people,p,hold}=g
  walkAndStop(g,3.55)
  unchanged()
  const visitor=g.near
  assert.equal(visitor?.name,'단소 연주자 만복')
  const line=people.interact(p)
  assert.equal(line?.name,visitor.name)
  assert.equal(hold('',1.5),visitor)
  assert.equal(people.companion,actor)
  people.leave()
  assert.equal(hold('',.1),visitor)
  assert.ok(people.invite(visitor,p))
  hold('S',2)
  assert.equal(people.companion,visitor)
  assert.deepEqual(people.met,new Set([actor.name,visitor.name]))
  assert.equal(people.lastLine(visitor),line.text)
})

test('A companion can rejoin while returning. Boarding ends the walk and resetting the street retains the journal',()=>{
  const g=game(),{drive,p,people,hold}=g
  hold('W',4.2)
  const actor=hold('',.5)
  const unchanged=firstInvitation(g,'단소 연주자 만복')
  const home=walkAndStop(g,5)
  const before=distance(actor,home)
  people.leave()
  assert.equal(people.companion,null)
  assert.equal(hold('',.5),actor)
  assert.ok(distance(actor,home)<before)
  assert.ok(people.invite(actor,p))
  hold('',1)
  hold('WD',3.6)
  hold('',.4)
  assert.ok(drive.canBoard())
  assert.equal(people.companion,actor)
  drive.toggle()
  assert.equal(p.mode,'car')
  assert.equal(hold('',.1),null)
  assert.equal(people.companion,null)
  assert.equal(people.interact(p),null)
  assert.equal(people.invite(actor,p),false)
  drive.toggle()
  hold('',.1)
  assert.equal(p.mode,'walk')
  assert.equal(people.companion,null)
  unchanged()

  people.resetRoutes()
  drive.spawn()
  hold('W',4.2)
  assert.equal(hold('',.5),actor)
  assert.ok(people.invite(actor,p))
  people.resetRoutes(true)
  assert.equal(people.companion,null)
  unchanged()
})

test('Clearing the journal mid-walk ends the invitation and requires a new conversation',()=>{
  const g=game(),{p,people,hold}=g
  hold('W',4.2)
  const actor=hold('',.5)
  firstInvitation(g,'단소 연주자 만복')
  hold('S',1)
  assert.ok(people.resetProgress())
  assert.equal(people.companion,null)
  assert.equal(people.met.size,0)
  assert.equal(g.records.size,0)
  assert.equal(people.lastLine(actor),null)
  assert.equal(people.invite(actor,p),false)
  assert.equal(people.interact(p)?.index,0)
  assert.ok(people.invite(actor,p))
})
