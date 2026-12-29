import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,ShaderLib} from 'three'
import {attachFace} from '../src/faces.js'

function face(id) {
  const head=new Group()
  const update=attachFace(head,id,0xc98d6c)
  return {mesh:head.getObjectByName('facial-surface'),update}
}

test('Both eyelids stay ordered through every blend of a smile, speech and a blink',()=>{
  for(let id=0;id<6;id++){
    const {mesh}=face(id)
    const {attributes,morphAttributes}=mesh.geometry
    const {position,uv}=attributes
    // Each horizontal ring samples a single row of the portrait.
    let stride=1
    while(stride<uv.count&&uv.getY(stride)===uv.getY(0))stride++
    const samples=[0,0]
    for(let i=stride;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i)
      if(position.getZ(i)<60||Math.abs(y-128)>15||Math.abs(Math.abs(x)-34)>18)continue
      // Each relative morph has a weight in [0,1]. Taking every negative
      // difference gives the exact minimum across all weight combinations.
      const gap=a=>a.getY(i)-a.getY(i-stride)
      let minimum=gap(position)
      for(const shape of morphAttributes.position)minimum+=Math.min(0,gap(shape))
      assert.ok(minimum>0,`face ${id}, eyelid vertex ${i} crossed the previous row`)
      samples[Number(x>0)]++
    }
    assert.ok(samples.every(count=>count>30))
  }
})

test('A blink hides the eye reflection and a closing jaw shades the teeth independently',()=>{
  for(let id=0;id<6;id++){
    const {mesh,update}=face(id)
    const shader={...ShaderLib.standard,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    const look=shader.uniforms.glance.value
    let shut=false,reopened=false
    for(let frame=0;frame<360;frame++){
      const blink=update(frame/60)
      assert.ok(look.z>=0&&look.z<=1)
      if(blink>.95){
        assert.equal(look.z,0)
        shut=true
      }else if(shut&&blink<.1){
        assert.equal(look.z,1)
        reopened=true
      }
    }
    assert.ok(shut&&reopened)
    let exposure=0
    for(const open of [0,.06,.18,.32,.52]){
      update(0,1,0,0,0,{open})
      assert.ok(look.w>=exposure&&look.w<=1)
      if(open<.08)assert.equal(look.w,0)
      if(open===.18)assert.ok(look.w>0&&look.w<1)
      exposure=look.w
    }
    assert.equal(exposure,1)
    update(0)
    assert.equal(look.w,0)
  }
})
