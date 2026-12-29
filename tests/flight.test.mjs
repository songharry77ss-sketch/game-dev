import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {makeDrive} from '../src/drive.js'
import {makeSkydive} from '../src/skydive.js'
import data from '../public/seoul.json' with {type:'json'}

test('Mapped multipolygon towers have complete outlines, heights and finite points',()=>{
  for(const [name,height] of [['삼성전자 서초사옥',203],['삼성물산 서초사옥',150],['삼성생명 서초타워',136],['교보타워',118]]){
    assert.ok(data.buildings.some(([poly,h,n])=>n===name&&h===height&&poly.length>=6&&poly.every(Number.isFinite)))
  }
})
test('Freefall and early parachute both return to ground contact and working movement',()=>{
  const d=makeDrive(data,{impact(){}},()=>{}),p=d.p
  const jump=makeSkydive(new Scene(),d,new Group(),data)
  for(const early of [true,false]){
    jump.start()
    let opened=0
    for(let frame=0;jump.active&&frame<3300;frame++){
      const keys=new Set([frame%160<80?'KeyD':'KeyA'])
      if(early&&frame===25)keys.add('Space')
      jump.move(1/60,keys,Math.PI)
      if(!opened&&jump.deployed)opened=jump.height
      assert.ok(!d.building(p.x,p.z,.3))
    }
    assert.ok(early?opened>200:opened>75&&opened<80)
    assert.ok(!jump.active&&p.grounded&&p.y===.15&&p.mode==='walk')
    const z=p.z
    for(let i=0;i<30;i++)d.move(1/60,new Set(['KeyW']),Math.PI)
    assert.ok(p.z>z+.4)
  }
})
