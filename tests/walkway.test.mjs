import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {makeEncounters} from '../src/encounters.js'
import {makeAvatar} from '../src/avatar.js'
import {addLeafLitter} from '../src/walkway.js'

function pavement(){
  const scene=new Scene()
  const step=addLeafLitter(scene)
  const {position,normal}=scene.getObjectByName('Fallen leaves').geometry.attributes
  return {step,scene,position,normal}
}

test('A sweeping toe displaces a leaf, lets it fall and leaves it on the new spot',()=>{
  for(const hz of [16,24,60]){
    const {step,position,normal}=pavement(),dt=1/hz
    const center=new Vector3().fromBufferAttribute(position,0)
    const tip=center.clone(),player=[tip]
    tip.x-=2*dt
    step(dt,player,[])
    tip.x+=4*dt
    step(dt,player,[])
    assert.ok(position.getY(0)>center.y+.01)
    const frozen=position.array.slice()
    step(0,player,[])
    assert.deepEqual(position.array,frozen)
    for(let i=0;i<hz;i++)step(dt,null,[])
    assert.ok(position.getX(0)>center.x+.2)
    assert.ok(Math.abs(position.getY(0)-center.y)<.006)
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
    const settled=position.version
    step(dt,null,[])
    assert.equal(position.version,settled)
  }
})

test('No leaf impulse when jumping over a leaf, teleporting, or returning to visible walking',()=>{
  const {step,position}=pavement(),dt=1/60
  const tip=new Vector3().fromBufferAttribute(position,0),player=[tip]
  const y=tip.y
  tip.y=1
  step(dt,player,[])
  tip.x+=.062
  step(dt,player,[])
  tip.y=y;tip.x-=2
  step(dt,player,[])
  tip.x+=2
  step(dt,player,[])
  step(dt,null,[])
  tip.x-=.062
  step(dt,player,[])
  step(dt,player,[])
  assert.equal(position.version,0)
})

test('Exit 11 performers move leaves using their animated feet',()=>{
  const {step,scene,position}=pavement()
  const cast=makeEncounters(scene)
  cast.resetRoutes(true)
  for(let i=0;i<204;i++){
    cast.update(1/24,i/24,{mode:'walk',x:24,y:.15,z:-76+i*.06},true)
    step(1/24,null,cast.soles)
  }
  assert.ok(position.version>8)
  assert.equal(scene.getObjectsByProperty('name','Fallen leaves').length,1)
})

test('The walking avatar can displace leaves along the real tactile strip',()=>{
  const {step,scene,position}=pavement()
  const player=makeAvatar()
  scene.add(player)
  for(let i=0;i<360;i++){
    player.position.set(24.3,.15,-65-i*2.2/60)
    player.userData.animate(1/60,2.2,true)
    for(const tip of player.userData.soles)assert.ok(Math.abs(tip.z-player.position.z)<1)
    step(1/60,player.userData.soles,[])
  }
  assert.ok(position.version>8)
})
