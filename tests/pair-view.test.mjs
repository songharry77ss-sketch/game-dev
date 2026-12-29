import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Group,Mesh,MeshStandardMaterial} from 'three'
import {makeSightline} from '../src/sightline.js'
import {pairView} from '../src/pair-view.js'

test('The walking pair fits from head to toe on horizontal and vertical screens',()=>{
  const point=new Vector3()
  for(const aspect of [.46,9/16,.75,1,1.19,16/9,21/9]){
    const camera=new PerspectiveCamera(57,aspect,.09,1150)
    const view=pairView(()=>false)
    for(const sign of [1,-1]){
      view.reset()
      for(let i=0;i<90;i++){
        const angle=i*.021
        const p={x:2*Math.cos(angle),y:.15,z:-70-2*Math.sin(angle),yaw:angle,travelYaw:angle,speed:1.55}
        const a={x:p.x+sign*1.12*Math.cos(angle)+.64*Math.sin(angle),
          z:p.z-sign*1.12*Math.sin(angle)+.64*Math.cos(angle)}
        assert.ok(view.place(camera,p,a,1/30))
        camera.updateMatrixWorld()
        for(const body of [p,a])for(const y of [.15,1.995]){
          point.set(body.x,y,body.z).project(camera)
          assert.ok(Math.abs(point.x)<.97&&Math.abs(point.y)<.97&&point.z>0&&point.z<1,
            'Clipped a walker on aspect '+aspect+' at '+point.toArray())
        }
      }
    }
  }
})

test('A front shot avoids walls and holds position for a change of lighting',()=>{
  const camera=new PerspectiveCamera(57,16/9,.09,1150)
  const p={x:0,y:.15,z:0,speed:1.5,yaw:0,travelYaw:0},a={x:1.15,z:.38}
  let wall=-2.85
  const view=pairView((x,y,z)=>z<wall)
  assert.ok(view.place(camera,p,a,.04))
  assert.ok(camera.position.z>wall&&camera.position.z< -2)
  const before=[...camera.position,...camera.quaternion,camera.fov]
  for(let i=0;i<4;i++)view.place(camera,p,a,0)
  assert.deepEqual([...camera.position,...camera.quaternion,camera.fov],before)
  wall=-.51
  assert.equal(view.place(camera,p,a,.04),false)
  wall=-10
  assert.equal(view.place(camera,p,a,.04),false)
  for(let n=0;n<12;n++)view.place(camera,p,a,.04)
  assert.ok(camera.position.z< -2.94)
  const x=camera.position.x
  view.place(camera,p,a,.04,0,.4)
  assert.ok(Math.abs(camera.position.x-x)>1)
  assert.equal(view.place(camera,p,{x:0,z:5.1},.04),false)
})

test('Both faces are protected from pedestrians without fading the companion',()=>{
  const camera={position:{x:0,y:1.62,z:-3.9}},controller=makeSightline(camera)
  function person(x,z){
    const group=new Group(),m=new MeshStandardMaterial()
    group.add(new Mesh(undefined,m))
    group.position.set(x,.15,z)
    controller.add(group)
    const shader={fragmentShader:'#include <clipping_planes_fragment>',uniforms:{}}
    m.onBeforeCompile(shader)
    return shader.uniforms.cover
  }
  const player={x:-.75,y:.15,z:0},friend={x:.75,z:0}
  const a=person(.75,0),b=person(.5,-1.3),c=person(-.5,-1.3),d=person(-1.5,-.57)
  controller.update(player,friend)
  assert.deepEqual([a.value,b.value,c.value,d.value],[0,1,1,0])
  controller.update(player)
  assert.equal(b.value,0)
  controller.update(null)
  assert.equal(c.value,0)
})
