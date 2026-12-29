import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import data from '../public/seoul.json' with {type:'json'}
import {makeDrive} from '../src/drive.js'
import {makeEncounters} from '../src/encounters.js'
import {makeTraffic} from '../src/traffic.js'
import {attachFace} from '../src/faces.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('Eyelids close on the facial mesh, reopen, and stay above the lower lids',()=>{
  for(let id=0;id<5;id++){
    const parent=new Scene(),update=attachFace(parent,id,0xb37c64)
    const mesh=parent.getObjectByName('facial-surface')
    const pos=mesh.geometry.attributes.position
    const lid=mesh.geometry.morphAttributes.position[3]
    const eye=[]
    let low=1,high=0
    for(let i=0;i<pos.count;i++){
      if(pos.getZ(i)>72&&Math.abs(pos.getY(i)-128)<17){
        if(pos.getX(i)<34&&pos.getX(i+1)>=34)eye.push(i)
      }
    }
    assert.ok(eye.length>7)
    for(let f=0;f<=300;f++){
      update(f/60)
      const w=mesh.morphTargetInfluences[3]
      low=Math.min(low,w)
      high=Math.max(high,w)
      let prev=0
      for(const i of eye){
        const y=pos.getY(i)+w*lid.getY(i)
        assert.ok(y>prev)
        prev=y
      }
    }
    assert.ok(high>.995&&low<.09)
  }
})

test('The Exit 11 trio walks in the live scene, accepts a visitor and rejoins the plaza',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  const {actors,update,resetRoutes,interact}=people
  const drive=makeDrive(data,{impact(){},door(){}},()=>{})
  const crowd=makeTraffic(scene,data.exits)
  const dt=1/60,keys=new Set(['KeyS'])
  const walk=[actors[0],actors[3],actors[4]]
  drive.syncLanding(24.14,-76.15,0)
  resetRoutes(true)
  const start=walk.map(a=>a.z)
  for(let i=0;i<360;i++){
    const t=1.9+dt*i
    update(dt,t,drive.p,true)
    drive.move(dt,keys,0,[...crowd(dt,t,drive.p,actors,dt*i),...actors])
    for(const a of walk){
      assert.ok(drive.p.z>a.z+2.25&&drive.p.z<a.z+6.2)
      assert.ok(!drive.building(a.x,a.z,.36))
      assert.equal(drive.height(a.x,a.z),.15)
      for(const b of walk)if(a!==b)assert.ok(distance(a,b)>1.05)
    }
  }
  walk.forEach((a,i)=>assert.ok(a.z-start[i]>8))
  keys.clear();keys.add('KeyW')
  for(let i=0;i<30;i++){
    update(dt,8+i*dt,drive.p)
    drive.move(dt,keys,0,actors)
  }
  assert.equal(interact(drive.p)?.name,actors[3].name)
  const stopped={x:actors[3].x,z:actors[3].z}
  for(let i=0;i<50;i++)update(dt,9+i*dt,drive.p)
  assert.ok(distance(stopped,actors[3])<.001)
  const away={mode:'walk',x:22,z:-103,y:.15}
  for(let i=0;i<640;i++)update(.05,10+i*.05,away)
  assert.ok(actors[0].z> -59 && actors[3].x>28 && actors[4].x>34)
  resetRoutes()
  assert.deepEqual([actors[0].x,actors[0].z],[23.07,-56])
})

test('The brow and cheek shapes follow walking gestures independently of speech',()=>{
  const scene=new Scene(),p={mode:'walk',x:24,z:-70,y:.15}
  const {actors,resetRoutes,update}=makeEncounters(scene)
  resetRoutes(true)
  const heads=[0,3,4].map(i=>scene.getObjectByName(actors[i].name).getObjectByName('facial-surface'))
  const ranges=heads.map(()=>[[],[]])
  for(let i=0;i<165;i++){
    update(.05,.05*i,p,true)
    heads.forEach((mesh,j)=>{
      const [jaw,smile,brow]=mesh.morphTargetInfluences
      assert.equal(jaw,0)
      ranges[j][0].push(smile)
      ranges[j][1].push(brow)
    })
  }
  for(const samples of ranges.flat())assert.ok(Math.max(...samples)-Math.min(...samples)>.09)
})

test('Conversation faces stay lit at the lip seam and their jaws return to rest',()=>{
  const scene=new Scene(), {actors,update,interact}=makeEncounters(scene)
  for(const a of actors){
    const mesh=scene.getObjectByName(a.name).getObjectByName('facial-surface')
    const {normal,uv}=mesh.geometry.attributes
    for(let i=0;i<normal.count;i++){
      const length=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))
      assert.ok(Math.abs(length-1)<.001)
      assert.ok(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1)
    }
    const player={mode:'walk',x:a.x,z:a.z-2,y:.15}
    interact(player)
    let peak=0
    for(let i=0;i<60;i++){
      update(.05,i*.05,player)
      peak=Math.max(peak,mesh.morphTargetInfluences[0])
    }
    assert.ok(peak>.4)
    assert.equal(mesh.morphTargetInfluences[0],0)
  }
})

test('Each plaza walk stays on pavement, clears the other routes and turns gradually',()=>{
  const scene=new Scene(), {actors,update}=makeEncounters(scene)
  const drive=makeDrive(data,{},()=>{})
  const observer={mode:'walk',x:18,z:-73,y:.15}
  const samples=actors.map(()=>[])
  const dt=.05
  // Cover the entire longest circuit, including its closing turn.
  for(let frame=0;frame<2200;frame++){
    const before=actors.map(a=>({x:a.x,z:a.z,yaw:scene.getObjectByName(a.name).rotation.y}))
    update(dt,frame*dt,observer)
    actors.forEach((a,i)=>{
      assert.ok(distance(a,before[i])<=1.45*dt)
      assert.ok(Math.abs(scene.getObjectByName(a.name).rotation.y-before[i].yaw)<=4*dt)
      assert.equal(drive.building(a.x,a.z,.55),false)
      for(const dx of [-a.radius,a.radius])for(const dz of [-a.radius,a.radius]){
        assert.equal(drive.height(a.x+dx,a.z+dz),.15)
        assert.equal(drive.cameraBlocked(a.x+dx,.85,a.z+dz),false)
      }
      if(frame%5===0)samples[i].push({x:a.x,z:a.z})
    })
  }
  samples.forEach((route,i)=>{
    assert.ok(route.some(p=>distance(p,route[0])>(i===0?1:12)))
    // A conversation can pause one walk for any length of time. Compare
    // complete corridors, including points reached at different times.
    for(const other of samples.slice(i+1)){
      for(const p of route)for(const q of other)assert.ok(distance(p,q)>1.1)
    }
  })
})

test('Walking straight for four seconds still reaches the first conversation in a live crowd',()=>{
  const drive=makeDrive(data,{impact(){},door(){}},()=>{})
  const traffic=makeTraffic(new Scene(),data.exits)
  const {actors,update,interact}=makeEncounters(new Scene())
  const keys=new Set(['KeyW']),dt=1/60,view=drive.p.yaw
  assert.deepEqual([actors[0].x,actors[0].z],[23.07,-56])
  for(let i=0;i<240;i++){
    const t=1.9+dt*i
    update(dt,t,drive.p)
    const crowd=traffic(dt,t,drive.p,actors)
    drive.move(dt,keys,view,[...crowd,...actors])
  }
  assert.equal(interact(drive.p)?.name,actors[0].name)
  for(const actor of actors){
    const position={x:actor.x,z:actor.z}
    const player={mode:'walk',x:actor.x+1,z:actor.z,y:.15}
    for(let i=0;i<60;i++)assert.equal(update(dt,6+i*dt,player),actor)
    assert.equal(distance(position,actor),0)
    assert.equal(interact(player)?.name,actor.name)
  }
})
