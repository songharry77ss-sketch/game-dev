import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {strideLength} from '../src/stride.js'

const hook=registerHooks({load(url,context,next){
  const m=next(url,context)
  return url.endsWith('/src/villagers.js')?
    {...m,source:m.source+'\nexport {caches,identity,wardrobe,expressionAt,pose}'}:m
}})
const {drawVillager,caches,identity,wardrobe,expressionAt,pose}=
  await import('../src/villagers.js').finally(()=>hook.deregister())
const person={age:32,sex:'남',job:'farmer',id:9}

test('a measured cycle overrides elapsed time only when walking',()=>{
  let tile
  const ctx={canvas:{width:800,height:800},getTransform:()=>({a:1,d:1,e:0,f:0}),drawImage(){}}
  caches[3]={obtain(key,p,action,t,heading,face,clock){
    tile={key,t,weight:p.walkWeight,clock}
    return {canvas:{}}
  }}
  function sample(action,walkCycle,walkWeight=1,time=1){
    drawVillager(ctx,person,390,510,420,time,action,{x:1,y:0,walkCycle,walkWeight},5,{time},true)
    return tile
  }
  assert.equal(sample('walk',.25).t,.25)
  assert.equal(sample('walk',.25,1,5).t,.25)
  assert.equal(sample('walk',.25,1,5).clock,5)
  assert.deepEqual(sample('walk',0),sample('walk',1))
  assert.notEqual(sample('walk',0).key,sample('walk',0,.5).key)
  assert.deepEqual(sample('walk',NaN),sample('walk',undefined))
  for(const action of ['sing','hospital','idle','scared','work'])
    assert.deepEqual(sample(action,.25,0),sample(action,undefined))
})

test('planted feet stay at the same map position throughout contact',()=>{
  function ankle(actor,t,weight){
    const p=wardrobe(identity(actor,5))
    p.walkWeight=weight
    p.expression=expressionAt(p,'walk',null,t)
    const feet=[]
    pose({begin(){},orientHead(){},frontVisible:()=>false,mesh(){},patch(){},tube(){},oval(){},
      shadow(a,b,x,y){
        if(actor.age>=16?x===6&&y===7:actor.age<3?x===4.26:Math.abs(x/y-1.42/1.32)<1e-6)
          feet.push(a)
      }},p,'walk',t,0)
    assert.equal(feet.length,2)
    return feet[1]
  }
  assert.equal(strideLength({...person,age:0},55),0)
  for(const age of [1,2,3,8,15,16,64])for(const sex of ['남','여']){
    const actor={...person,age,sex}
    const first=age<16?.25:0
    const scale=age>=16&&sex==='여'?.964:1
    const stride=strideLength(actor,55)
    for(const w of [0,.5,1]){
      const start=ankle(actor,first,w)
      for(const t of [.125,.25,.49]){
        const foot=ankle(actor,first+t,w)
        assert(Math.abs(start[2]-foot[2])<1e-6)
        assert(Math.abs((start[1]-foot[1])*55*scale/139-stride*t*w)<1e-6)
      }
    }
    assert.equal(strideLength(actor,110),stride*2)
  }
})
