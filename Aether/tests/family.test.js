import test from 'node:test'
import assert from 'node:assert/strict'
import { scenes } from '../src/epochs.js'
import { setRoutes, step, newWalker } from '../src/paths.js'

const family=()=>{
  const group=new Map()
  for(const data of [
    {id:1,age:33,partnerId:2,job:'scholar'},
    {id:2,age:32,partnerId:1,job:'healer'},
    {id:3,age:9,parents:[1,2],job:'farmer'}
  ]){
    const a=newWalker(data,data.id)
    a.wait=0
    group.set(data.id,a)
  }
  return group
}
test('At dusk both generations share a meal by the early settlement fire',()=>{
  for(const era of [0,1]){
    setRoutes(era,scenes[era])
    const kin=family()
    for(const a of kin.values()){
      step(a,.1,77,kin)
      assert.equal(a.activity,'모닥불로 향하는 중')
      for(let i=0;i<650&&a.to;i++)step(a,.1,77,kin)
      assert.equal(a.activity,'불가에서 식사를 나누는 중')
      assert.equal(a.node,a.dest)
      assert.equal(a.action,'idle')
    }
  }
})
test('A child and both parents return to the same doorstep after dusk in all ages',()=>{
  for(const [age,s] of scenes.entries()){
    setRoutes(age,s)
    const kin=family()
    for(const a of kin.values()){
      step(a,.1,98,kin)
      assert.equal(a.activity,'집으로 돌아가는 중')
      assert.equal(a.dest,kin.get(1).dest)
    }
  }
})
