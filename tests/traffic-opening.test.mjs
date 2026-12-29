import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera, Scene} from 'three'
import {makeTraffic, signalPhase} from '../src/traffic.js'

const player={mode:'walk',x:24.14,z:-66.56,speed:1.55,carX:16.6,carZ:-62}

test('Moving bus and taxi share the clear left edge on both approaches to Exit 11',()=>{
  const scene=new Scene(),traffic=makeTraffic(scene)
  // Sample the 16:9 tracking camera at the first pair and at the later
  // P replay after the plaza route in tools/urban-study.mjs.
  const views=[
    {start:11.2,shot:3.8,bus:0x2b9d4b,x:25.792,z:-66.564,pan:.345,fov:30.56},
    {start:11.2+1/60+110/16,shot:4,bus:0x2264cb,x:25.726,z:-66.254,pan:.329,fov:30.81}
  ]
  for(const {start,shot,bus,x,z,pan,fov} of views){
    const camera=new PerspectiveCamera(fov,16/9,.1,500)
    camera.position.set(x,1.5,z)
    camera.rotation.set(-.106,pan,0,'YXZ')
    camera.updateMatrixWorld(true)
    traffic(1/60,start+shot,player,[],shot)
    const pair=scene.children.filter(m=>{
      if(!m.visible||m.position.y!==0||m.position.x<=0||m.position.z>=z)return false
      const center=m.position.clone().setY(1.3).project(camera)
      return center.x>=-1&&center.x<-.71&&Math.abs(center.y)<1&&center.z<1
    })
    const painted=color=>pair.find(m=>m.children[0].material.userData.paintColor.getHex()===color)
    const coach=painted(bus),taxi=painted(0xff8722)
    assert.ok(coach&&coach.position.x===1.95,'Missing bus at '+(start+shot))
    assert.ok(taxi&&taxi.position.x>12,'Missing curb taxi at '+(start+shot))
    const busZ=coach.position.z,cabZ=taxi.position.z
    // Returning control to the walker keeps both vehicles in motion.
    traffic(1/30,start+shot+1/30,player)
    assert.ok(busZ-coach.position.z>.36&&busZ-coach.position.z<.40)
    assert.ok(Math.abs(cabZ-taxi.position.z-.4)<1e-6)
  }
})

test('All ten northbound vehicles clear the first stop line on green without overlap',()=>{
  const traffic=makeTraffic(new Scene())
  const observer={...player,x:8,z:30}
  const crossings=new Map()
  for(let frame=0;frame<=26*20;frame++){
    const t=frame/20
    const cars=traffic(.05,t,observer).filter(c=>c.width&&c.yaw===0)
    for(const car of cars){
      const nose=car.z-car.length/2
      if(nose<=29&&nose>28.3){
        assert.equal(signalPhase(t).ns,'green')
        const times=crossings.get(car.x)??[]
        if(t-(times.at(-1)??-Infinity)>1)times.push(t)
        crossings.set(car.x,times)
      }
      for(const lead of cars)if(lead!==car&&lead.x===car.x&&lead.z<=car.z){
        assert.ok(nose-lead.z-lead.length/2>=2.75,'Unsafe headway at '+t)
      }
    }
  }
  assert.deepEqual([1.95,5.45,15.95].map(x=>crossings.get(x)?.length),[2,4,4])
})
