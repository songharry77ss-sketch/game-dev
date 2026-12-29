import test from 'node:test'
import assert from 'node:assert/strict'
import {makeDrive} from '../src/drive.js'
import {plaza,plazaPoint,furniture,planterOffset,seatOffset,seatLength,seatZ} from '../src/plaza-layout.js'
import data from '../public/seoul.json' with {type:'json'}

for(const side of [-1,1]){
  test('A player cannot walk into the '+(side<0?'west':'east')+' bench at Gangnam Square',()=>{
    const drive=makeDrive(data,{impact(){}},()=>{})
    drive.setProps(furniture)
    const yaw=plaza.yaw+Math.PI,keys=new Set(['KeyW'])
    const x=side*(planterOffset-seatOffset)
    const start=plazaPoint(x,-5.4),edge=plazaPoint(x,seatZ-seatLength*.5)
    assert.ok(drive.canStroll(start.x,start.z))
    assert.ok(!drive.canStroll(edge.x,edge.z))
    assert.ok(drive.cameraBlocked(edge.x,.53,edge.z))
    assert.ok(!drive.cameraBlocked(edge.x,1.35,edge.z))
    drive.syncLanding(start.x,start.z,yaw)
    for(let i=0;i<75;i++){
      drive.move(1/30,keys,yaw,[])
      assert.ok(Math.hypot(drive.p.x-edge.x,drive.p.z-edge.z)>.29)
    }
    assert.ok(Math.hypot(drive.p.x-edge.x,drive.p.z-edge.z)<.35)
  })
}
