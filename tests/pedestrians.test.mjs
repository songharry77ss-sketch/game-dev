import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import {makeTraffic} from '../src/traffic.js'
import {makeDrive} from '../src/drive.js'
import data from '../public/seoul.json' with {type:'json'}

const actors = [[23.07,-56],[36,-36],[24.8,-99],[31.5,-60],[37.25,-52.5]]
  .map(([x,z])=>({x,z,radius:.36}))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('Walkers go around a conversation across the plaza route without clipping or stalling',()=>{
  const scene=new Scene(), update=makeTraffic(scene,data.exits)
  const player={mode:'walk',x:28.16,z:-60,speed:0,carX:16.6,carZ:-62}
  const history=new Map()
  let samples=0,standing=0
  for(let i=0;i<900;i++){
    update(.05,1.9+i*.05,player,actors)
    const crowd=scene.children.filter(m=>m.visible&&m.position.y===.15&&distance(m.position,player)<15)
    for(const model of crowd){
      const p=model.position,last=history.get(model)
      if(last?.i===i-1){
        const speed=distance(p,last)/.05
        assert.ok(speed<2.8)
        if(speed<.25)standing++
        samples++
      }
      history.set(model,{x:p.x,z:p.z,i})
      assert.ok(distance(p,player)>.8)
      for(const a of actors)assert.ok(distance(p,a)>.8)
      for(const other of crowd)if(other!==model)assert.ok(distance(p,other.position)>.66)
    }
  }
  assert.ok(samples>3000&&standing<samples*.05)
})

test('The starting sidewalk stays open toward the first speaker and the parked car',()=>{
  const update=makeTraffic(new Scene(),data.exits)
  const drive=makeDrive(data,{impact(){},door(){}},()=>{})
  const {p}=drive
  for(const boarding of [false,true]){
    drive.spawn()
    const keys=new Set(boarding?['KeyW','KeyD']:['KeyW'])
    const view=p.yaw
    for(let i=0;i<240;i++){
      const nearby=update(1/60,1.9+i/60,p,actors)
      drive.move(1/60,keys,view,[...nearby,...actors])
    }
    if(boarding){
      drive.toggle()
      assert.equal(p.mode,'car')
    }else assert.ok(distance(p,actors[0])<3.6)
  }
})
