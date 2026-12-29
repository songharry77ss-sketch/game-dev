import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {districtVisibility} from '../src/visibility.js'

test('Street batches preserve reflected objects, off-screen casters and all six probe views',()=>{
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(24,1.5,.09,1150)
  camera.position.y=3
  camera.rotation.x=-.21
  const sun=new T.DirectionalLight()
  sun.position.set(100,30,61)
  sun.target.position.set(100,0,60)
  const wet={position:{y:.15},visible:true}
  const renderer={shadowMap:{enabled:true}}
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),256)
  const locations=[[0,0,-85],[100,0,60],[400,0,44],[0,11,-34]]
  for(let i=0;i<mesh.count;i++){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(...locations[i%4]))
    mesh.setColorAt(i,new T.Color(i,0,0))
  }
  mesh.castShadow=true
  scene.add(sun,sun.target,mesh)
  const restore=districtVisibility(scene,camera,sun,wet)
  const draw=()=>{
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    scene.onBeforeRender(renderer,scene,camera)
    for(let i=0;i<mesh.count;i++){
      const original=mesh.instanceColor.getX(i)
      assert.deepEqual(Array.from(mesh.instanceMatrix.array.slice(16*i+12,16*i+15)),locations[original%4])
    }
  }
  draw()
  assert.equal(mesh.count,192)
  const version=mesh.instanceMatrix.version
  draw()
  assert.equal(mesh.instanceMatrix.version,version)
  mesh.onBeforeShadow()
  assert.equal(mesh.count,64)
  for(let i=0;i<mesh.count;i++)assert.equal(mesh.instanceColor.getX(i)%4,1)
  mesh.onAfterShadow()
  assert.equal(mesh.count,192)
  wet.visible=false
  draw()
  assert.equal(mesh.count,128)
  renderer.shadowMap.enabled=false
  draw()
  assert.equal(mesh.count,64)
  assert.equal(mesh.castShadow,false)
  restore()
  mesh.onBeforeShadow()
  assert.equal(mesh.count,256)
  mesh.onAfterShadow()
  for(let i=0;i<mesh.count;i++)assert.equal(mesh.instanceColor.getX(i),i)
  draw()
  assert.equal(mesh.count,64)
  renderer.shadowMap.enabled=true
  sun.position.set(400,30,45)
  sun.target.position.set(400,0,44)
  draw()
  mesh.onBeforeShadow()
  assert.equal(mesh.count,64)
  for(let i=0;i<mesh.count;i++)assert.equal(mesh.instanceColor.getX(i)%4,2)
  mesh.onAfterShadow()
})
