import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fieldHand,seedFlight} from '../src/fieldMotion.js'

const {PI,sin,cos,hypot}=Math
const tasks=['sow','tend','harvest','bundle']
const distance=(a,b)=>hypot(...a.map((x,i)=>x-b[i]))
test('each stroke closes at its starting grip and stays clear of the ground',()=>{
  for(const action of tasks)for(const hand of [-1,1]){
    assert(distance(fieldHand(action,hand,0),fieldHand(action,hand,2*PI))<1e-10)
    for(let i=0;i<360;i++){
      const [x,y,z]=fieldHand(action,hand,i*PI/180)
      assert(z>10&&z<65&&y>20&&Math.abs(x)<36)
    }
  }
})
test('at release the palm can reach the flying grain on either adult rig',()=>{
  for(let i=0;i<10;i++){
    const phase=1.63+i*.077,reach=(1-cos(phase))/2
    const palm=fieldHand('sow',1,phase)
    const bend=.22+.32*reach,torso=47+1.12*sin(phase)
    for(const width of [17.4,19.1]){
      const shoulder=[width-.72*cos(phase),torso*sin(bend)-12-1.4*cos(phase),45.7-3*reach+torso*cos(bend)]
      assert(distance(palm,shoulder)<59.8)
    }
    assert.equal(seedFlight(phase-.001,i),null)
    assert.deepEqual(seedFlight(phase,i),palm)
    const mid=seedFlight(phase+.54,i),end=seedFlight(phase+1.07999,i)
    assert(mid[1]>palm[1]&&end[1]>mid[1])
    assert(mid[2]>palm[2]/2&&end[2]<.01&&end[2]>=0)
    assert.equal(seedFlight(phase+1.081,i),null)
  }
})
test('a basket, not the left knee, receives the returning hand',()=>{
  for(let i=0;i<80;i++){
    const left=fieldHand('sow',-1,i*PI/40)
    const base=[left[0]+12,left[1]+4,left[2]-14]
    assert(base[2]>=30&&base[1]-12>16)
  }
  const palm=fieldHand('sow',1,0)
  assert(distance(palm,[-15,31,47])<7)
})
