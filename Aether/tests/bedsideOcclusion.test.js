import test from 'node:test'
import assert from 'node:assert/strict'
import {passingOpacity} from '../src/optics.js'

function scene(size,treating=false){
  const patient={id:10,x:655,y:502,action:'hospital'}
  const visitor={id:13,x:patient.x-24,y:patient.y-12,action:'visit'}
  const healer={id:6,x:patient.x+.47*size,y:patient.y+.058*size,action:'treat'}
  if(treating)patient.bedside=visitor.bedside=healer.bedside={patient,visitor,healer}
  const walker=(x,y,p={})=>({x:patient.x+x*size,y:patient.y+y*size,p,action:'walk'})
  return {patient,visitor,healer,walker}
}

test('the road across the cot stays clear from either seat, with or without the healer',()=>{
  for(const size of [41,55,63])for(const treating of [false,true]){
    const {patient,visitor,healer,walker}=scene(size,treating)
    const views=treating?[[patient,healer],[healer,patient],[visitor,patient]]:
      [[patient,visitor],[visitor,patient]]
    for(const [focus,other] of views){
      for(const [x,y] of [[-.5,.1],[-.2,.68],[0,.47],[.47,.45],[.6,.77]]){
        assert.equal(passingOpacity(walker(x,y),size,focus,other),0)
      }
    }
  }
})

test('walkers fade back in smoothly and remain visible behind or well beyond the bed',()=>{
  const {patient,visitor,walker}=scene(55)
  const alpha=(x,y)=>passingOpacity(walker(x,y),55,patient,visitor)
  assert.equal(alpha(0,-.5),1)
  for(const side of [-1,1]){
    let previous=0
    for(let i=0;i<=40;i++){
      const next=alpha(side*(.6+i*.01),.5)
      assert.ok(next>=previous&&next-previous<.06)
      previous=next
    }
    assert.equal(previous,1)
  }
  assert.equal(alpha(0,1.2),1)
})

test('approaching carers, stationary neighbours and unrelated scenes keep the existing focus falloff',()=>{
  const {patient,visitor,walker}=scene(55)
  const ordinary={...patient,action:'idle'}
  const person=walker(0,.17)
  const old=passingOpacity(person,55,ordinary)
  assert.ok(Math.abs(old-.17)<1e-8)
  for(const p of [{treatId:10},{visitId:10}]){
    assert.equal(passingOpacity({...person,p},55,patient,visitor),old)
  }
  assert.equal(passingOpacity({...person,action:'idle'},55,patient,visitor),old)
  assert.equal(passingOpacity(person,55,patient),old)
  const left={...patient,action:'talk'},right={...visitor,action:'talk'}
  assert.equal(passingOpacity(walker(-.2,-.1),55,left,right),0)
  assert.equal(passingOpacity(walker(1,1),55,left,right),1)
})
