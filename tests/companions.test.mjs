import test from 'node:test'
import assert from 'node:assert/strict'
import {makeCompanions} from '../src/companions.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function walk(stand=()=>true,hz=60){
  const player={mode:'walk',x:0,y:.15,z:0,speed:0,travelYaw:0}
  const actor={x:1.28,z:-1.82,yaw:Math.PI,speed:0}
  const home={...actor}
  const crowd=[actor]
  const party=makeCompanions(crowd,stand)
  const dt=1/hz
  function advance(seconds,dx=0,dz=0,speech=false){
    for(let n=0;n<Math.round(seconds*hz);n++){
      player.x+=dx*dt
      player.z+=dz*dt
      player.speed=Math.hypot(dx,dz)
      if(player.speed)player.travelYaw=Math.atan2(-dx,-dz)
      const previous={...actor}
      party.step(actor,player,dt,speech)
      assert.ok(distance(previous,actor)<.025+2.481*dt)
      assert.ok(stand(actor.x,actor.z))
      assert.ok(Number.isFinite(actor.yaw))
    }
  }
  return {player,actor,home,advance,crowd,party}
}

test('A companion catches up on the same side, stops to talk and walks back to the meeting point',()=>{
  for(const rate of [12,24,60,144]){
    const {actor,home,player,advance,party}=walk(undefined,rate)
    assert.ok(party.start(actor,player))
    advance(5,0,-1.53)
    assert.equal(party.active,actor)
    assert.ok(actor.x>.95&&actor.x<1.27)
    assert.ok(distance(player,actor)<1.7)
    const listener={...actor}
    advance(.8,0,0,true)
    assert.equal(distance(actor,listener),0)
    advance(2)
    assert.ok(actor.speed<.01)
    party.leave()
    assert.equal(party.active,null)
    advance(9)
    assert.equal(distance(home,actor),0)
  }
})

test('A narrow corner forces single file and remains navigable on the way back',()=>{
  const stand=(x,z)=>x>=-.56&&x<=1.95&&z<=1.1&&z>=-9.6&&
    !(z< -3&&z> -7.25&&x>.47)||x>1.6&&x<9.1&&z< -8.1&&z>=-9.6
  const {actor,player,party,advance,home}=walk(stand)
  assert.ok(party.start(actor,player))
  advance(4,0,-1.5)
  assert.ok(actor.z< -4.3&&actor.x<=.47)
  advance(2,0,-1.5)
  advance(5,1.5)
  assert.ok(actor.x>5.9)
  assert.equal(party.active,actor)
  party.leave()
  advance(16)
  assert.equal(distance(actor,home),0)
})

test('A walker can turn around, wait for a companion and rejoin before the return ends',()=>{
  const {actor,player,party,advance,home}=walk()
  party.start(actor,player)
  advance(7,0,-1.5)
  advance(2,0,1.5)
  advance(1)
  assert.equal(party.active,actor)
  assert.ok(distance(player,actor)<1.6)
  party.leave()
  advance(.7)
  assert.ok(party.start(actor,player))
  advance(2,-1.4,0)
  assert.ok(distance(player,actor)<1.8)
  party.leave()
  advance(9)
  assert.equal(distance(home,actor),0)
})

test('Invitation cannot cut through obstacles and departures respect the walking zone',()=>{
  const obstacle=walk((x,z)=>x<.4||x>.7)
  assert.equal(obstacle.party.start(obstacle.actor,obstacle.player),false)
  for(const reason of ['stroll','sprint','car','curb','flight','reset']){
    const {actor,player,advance,party}=walk((x,z)=>z<2)
    party.start(actor,player)
    advance(2,0,-1.45)
    if(reason==='stroll'){
      advance(31,0,-1.5)
      assert.equal(party.active,actor)
      advance(3,0,-1.5)
    }
    if(reason==='sprint')advance(4,0,-5)
    if(reason==='car')player.mode='car'
    if(reason==='flight')player.y=10
    if(reason==='curb'){
      player.z=2.1
      advance(.5)
      assert.equal(party.active,actor)
      advance(.72)
    }
    if(reason==='reset')party.reset()
    advance(.1)
    assert.equal(party.active,null,reason)
  }
})
