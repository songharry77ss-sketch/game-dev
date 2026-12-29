import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import {makeTraffic,signalPhase} from '../src/traffic.js'

test('Buses and taxis pass together on the road beside Exit 11 during the opening walk',()=>{
  const scene=new Scene(),traffic=makeTraffic(scene)
  const player={mode:'walk',x:24.14,z:-76.15,speed:1.55,carX:16.6,carZ:-62}
  const vehicles=(t,shot=t)=>{
    traffic(1/24,11.2+t,player,[],shot)
    return scene.children.filter(m=>m.visible&&m.position.y===0).map(m=>({
      x:m.position.x,z:m.position.z,paint:m.children[0].material.userData.paintColor.getHex()
    }))
  }
  const early=vehicles(.75)
  assert.ok(early.some(c=>c.x===-1.95&&c.z> -102&&c.z< -94&&c.paint===0x2264cb))
  assert.ok(early.some(c=>c.x===5.45&&c.z> -93&&c.z< -86&&c.paint===0xff8722))
  const later=vehicles(3.4)
  assert.ok(later.some(c=>c.x===1.95&&c.z> -90&&c.z< -80&&c.paint===0x2b9d4b))
  assert.ok(later.some(c=>c.x>12&&c.z> -85&&c.z< -76&&c.paint===0xff8722))
  // Replaying the camera sequence must not rewind the vehicles.
  assert.deepEqual(vehicles(3.4,0),later)
})

// Sample the live collision footprints from the divider, within 24 m of
// all six occupied lanes. No parked vehicle diverts curb traffic here.
function observe(z){
  const update=makeTraffic(new Scene())
  const viewer={mode:'car',x:0,z,carX:0,carZ:z,speed:0}
  return t=>update(.1,t,viewer)
}

test('Late arrivals break up the long empty periods at the station over three cycles',()=>{
  const observeAt=observe(-85)
  let empty=0,longest=0
  for(let i=0;i<56*30;i++){
    const cars=observeAt(i/10)
    if(cars.some(c=>c.z>=-95&&c.z<=-75))empty=0
    else longest=Math.max(longest,++empty)
  }
  assert.ok(longest<=80,'No vehicles for '+longest/10+' seconds')
})

test('Southbound queues keep their bumper gaps and cross the stop line on green',()=>{
  const observeAt=observe(-44)
  const lastCrossing=new Map()
  let crossings=0,clearance=Infinity
  for(let i=0;i<56*20;i++){
    const t=i/10,cars=observeAt(t).filter(c=>c.x<0)
    for(const car of cars){
      assert.ok([-1.95,-5.45,-15.95].includes(car.x),'Player lane occupied')
      const nose=car.z+car.length/2
      if(nose>=-29&&nose< -27.5){
        assert.equal(signalPhase(t).ns,'green')
        assert.ok(car.speed>0)
        // A vehicle starting from rest can occupy this band for several ticks.
        if(t-(lastCrossing.get(car.x)??-Infinity)>1)crossings++
        lastCrossing.set(car.x,t)
      }
      for(const lead of cars)if(lead!==car&&lead.x===car.x&&lead.z>=car.z){
        clearance=Math.min(clearance,lead.z-lead.length/2-nose)
      }
    }
  }
  assert.equal(crossings,2*(2+5+6))
  assert.ok(clearance>=2.75&&Number.isFinite(clearance))
})
