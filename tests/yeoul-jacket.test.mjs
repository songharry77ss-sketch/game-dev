import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,Scene,Vector3} from 'three'
import {makeEncounters} from '../src/encounters.js'

test('Yeoul’s sleeve keeps its wash and clears the mic during the entrance and wave',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  const actor=people.actors.find(a=>a.id==='yeoul')
  assert.ok(actor)
  const group=scene.getObjectByName(actor.name)
  const body=group.children.find(mesh=>mesh.isSkinnedMesh)
  const {position,skinIndex,color,fabric}=body.geometry.attributes
  const bones=body.skeleton.bones
  const wrist=bones.find(b=>b.position.y===-.256&&b.parent.parent.position.x>0)
  const [grip]=wrist.children
  const arm=bones.indexOf(wrist.parent.parent),elbow=bones.indexOf(wrist.parent)
  const sleeve=[],dye=[]
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==arm)continue
    sleeve.push(i)
    // Sample the plain lower sleeve, away from the label and cuff. A flat
    // tint multiplied by shadows alone always has a constant red/blue ratio.
    if(fabric.getX(i)===8&&skinIndex.getY(i)===elbow){
      dye.push(color.getX(i)/color.getZ(i))
    }
  }
  assert.ok(dye.length&&dye.every(Number.isFinite))
  dye.sort((a,b)=>a-b)
  assert.ok(dye[Math.floor(.9*dye.length)]-dye[Math.floor(.1*dye.length)]>.025)
  assert.ok(dye[Math.floor(.5*dye.length)]<1,'the navy fabric lost its blue cast')

  // In the moving grip frame the grille is an ellipsoid and the barrel
  // fits inside a 22.7 mm radius cylinder. Check posed vertices in both.
  const toMic=new Matrix4(),point=new Vector3()
  const dt=1/30,player={x:24.14,z:-72.5,y:1.45,mode:'walk'}
  people.resetRoutes(true,3.65)
  let grille=Infinity,barrel=Infinity
  for(let frame=0;frame<255;frame++){
    if(frame===115)people.greet()
    people.update(dt,11.2+frame*dt,player,true)
    player.z+=1.55*dt
    group.updateMatrixWorld(true)
    toMic.copy(grip.matrixWorld).invert().multiply(body.matrixWorld)
    for(const i of sleeve){
      body.applyBoneTransform(i,point.fromBufferAttribute(position,i)).applyMatrix4(toMic)
      const {x,y,z}=point,r2=x*x+z*z
      grille=Math.min(grille,r2+((y-.154)*.75)**2)
      if(y>=-.078&&y<=.117)barrel=Math.min(barrel,r2)
    }
  }
  assert.ok(grille>.0366**2,'grille intersects the sleeve')
  assert.ok(barrel>.0227**2,'mic handle intersects the cuff')
})
