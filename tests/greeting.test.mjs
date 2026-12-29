import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene,Quaternion,Vector3} from 'three'
import {makeEncounters} from '../src/encounters.js'

test('Three successive calls keep the palms forward and wrists continuous, with no journal credit',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  const player={mode:'walk',x:25.6,z:-75,y:1.4}
  people.resetRoutes(true)
  const trio=[0,3,4].map(i=>{
    const group=scene.getObjectByName(people.actors[i].name)
    const skinned=group.children.find(obj=>obj.isSkinnedMesh)
    const wrist=skinned.skeleton.bones.find(b=>b.position.y===-.256&&b.parent.parent.position.x<0)
    return {wrist,face:group.getObjectByName('facial-surface'),last:new Vector3(),previous:new Quaternion()}
  })
  const q=new Quaternion(),pt=new Vector3()
  for(let n=0;n<690;n++){
    if(n===30||n===235||n===437)people.greet()
    people.update(1/80,11.2+n/80,player,true)
    player.z+=1.5/80
    for(const {wrist,face,last,previous} of trio){
      wrist.getWorldQuaternion(q)
      wrist.getWorldPosition(pt)
      if(n){
        assert.ok(previous.angleTo(q)<.20,'sudden wrist flip')
        assert.ok(last.distanceTo(pt)*80<6.7,'wrist position jumped')
      }
      previous.copy(q)
      last.copy(pt)
      if(n===115||n===320||n===522){
        assert.equal(people.greetingWeight(),1)
        assert.ok(pt.y>1.4)
        assert.ok(new Vector3(0,0,1).applyQuaternion(q).z>.85)
        const [jaw,smile,,blink]=face.morphTargetInfluences
        assert.ok(jaw>.1&&smile>.8&&blink<.4)
      }else if(n===225||n===430||n===676){
        assert.equal(people.greetingWeight(),0)
        assert.equal(face.morphTargetInfluences[0],0)
        assert.ok(pt.y<1.27)
      }
    }
  }
  assert.equal(people.met.size,0)
  people.greet()
  people.resetRoutes(true)
  assert.equal(people.greetingWeight(),0)
})

test('All five actors retain full detail after reflection and shadow passes',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  for(const person of people.actors){
    const group=scene.getObjectByName(person.name)
    for(const mesh of [group.getObjectByName('facial-surface'),group.children.find(x=>x.isSkinnedMesh)]){
      const {index,attributes,drawRange}=mesh.geometry
      const original={...drawRange},reduced={start:original.count,count:index.count-original.count}
      assert.ok(reduced.count>0&&reduced.count<original.count)
      assert.equal(reduced.count%3,0)
      for(const i of index.array)assert.ok(i<attributes.position.count)
      mesh.onBeforeShadow()
      assert.deepEqual(drawRange,reduced)
      mesh.onAfterShadow()
      assert.deepEqual(drawRange,original)
      mesh.onBeforeRender(null,scene,{userData:{roadReflection:true}})
      assert.deepEqual(drawRange,reduced)
      mesh.onAfterRender()
      assert.deepEqual(drawRange,original)
      mesh.onBeforeRender(null,scene,{userData:{}})
      assert.deepEqual(drawRange,original)
    }
  }
})
