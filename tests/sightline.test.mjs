import {test} from 'node:test'
import assert from 'node:assert/strict'
import {coverage} from '../src/sightline.js'

test('only pedestrians between the follow camera and player can obscure the view',()=>{
  const cam={x:0,y:1.65,z:-3},player={x:0,y:.15,z:0}
  const at=(x,z,y=.15)=>coverage(cam,player,{x,y,z})
  assert.equal(at(0,-1.4),1)
  assert(at(.42,-1.4)>0&&at(.42,-1.4)<1)
  assert.equal(at(.8,-1.4),0)
  assert.equal(at(0,.8),0)
  assert.equal(at(0,-4),0)
  assert.equal(at(0,-2,-3),0)
  assert.equal(coverage(player,player,player),0)
})
