import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Scene,Vector3} from 'three'
import {makeEncounters} from '../src/encounters.js'

// Sample skinned fingertips in the wrist frame so arm motion alone cannot
// pass the test for a relaxed grip.
function freeHand(group){
  const body=group.children.find(m=>m.isSkinnedMesh)
  const wrist=body.skeleton.bones.find(b=>b.position.y===-.256&&b.parent.parent.position.x<0)
  const {position,skinIndex}=body.geometry.attributes
  const digits=wrist.children.filter(b=>b.isBone).sort((a,b)=>a.position.y-b.position.y)
  assert.equal(digits.length,5)
  const tips=new Map(digits.map(b=>[body.skeleton.bones.indexOf(b),-1]))
  for(let i=0;i<position.count;i++){
    const id=skinIndex.getX(i),last=tips.get(id)
    if(last===-1||last!==undefined&&position.getY(i)<position.getY(last))tips.set(id,i)
  }
  const indices=[...tips.values()]
  assert(indices.every(i=>i>=0))
  const transform=new Matrix4()
  return ()=>{
    group.updateMatrixWorld(true)
    transform.copy(wrist.matrixWorld).invert().multiply(body.matrixWorld)
    return indices.map(i=>body.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)).applyMatrix4(transform))
  }
}

test('Relaxed fingers open for the camera and curl again without crossing or snapping',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  people.resetRoutes(true)
  const trio=[0,3,4].map(i=>({sample:freeHand(scene.getObjectByName(people.actors[i].name))}))
  const dt=1/60
  for(let frame=0;frame<=280;frame++){
    if(frame===60)people.greet()
    const t=frame*dt
    people.update(dt,1.9+t,{mode:'walk',x:24.2,z:-76+1.54*t,y:1.43},true)
    for(const hand of trio){
      const now=hand.sample()
      for(let i=0;i<now.length;i++){
        if(hand.last)assert(now[i].distanceTo(hand.last[i])<.006,'abrupt fingertip motion')
        for(let j=0;j<i;j++)assert(now[i].distanceTo(now[j])>.015,'fingertips overlap')
      }
      if(frame===0)hand.rest=now
      if(frame===120)hand.open=now
      if(frame===225){
        // The thumb swings across a different plane from the other fingers.
        for(let i=0;i<4;i++){
          assert(hand.rest[i].z-hand.open[i].z>.016,'hand hangs flat at rest')
          assert(now[i].z-hand.open[i].z>.016,'hand stayed open after the wave')
        }
        assert(hand.open[4].x<hand.rest[4].x-.009,'thumb did not fan outward')
      }
      hand.last=now
    }
  }
})
