import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../public/seoul.json' with {type:'json'}
import {makeDrive} from '../src/drive.js'
import {furniture} from '../src/plaza-layout.js'
import {plazaRoute} from '../src/plaza-route.js'

// Use the playable map and the shared flower bed and bench bounds. The
// remaining nearby props are specified here without creating a WebGL scene.
function square(){
  const drive=makeDrive(data,{impact(){}},()=>{})
  const props=[...furniture,{x:35.6,z:-56.6,w:5.66,d:.35,yaw:-2.26}]
  const rail=[[18.5,-51.14],[19.96,-46.69],[25.17,-38.65],[30.5,-32.8],[36.6,-27.32]]
  for(let i=1;i<rail.length;i++){
    const [a,b]=rail[i-1],[x,z]=rail[i]
    props.push({x:(a+x)/2,z:(b+z)/2,w:Math.hypot(x-a,z-b),d:.065,yaw:Math.atan2(b-z,x-a)})
  }
  for(const [x,z] of [[42,-55],[49,-42],[58,-37]]){
    props.push({x,z,w:.24,d:.24})
    for(const side of [-1,1])props.push({x,z:z+1.27*side,w:3.3,d:.61})
  }
  drive.setProps(props)
  return drive
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const patrol=[[36,-36],[32.6,-37.7],[30.1,-37.8],[29.35,-36.1],[31.8,-33.55],
  [36.6,-30.55],[42,-28.7],[49,-27.7],[55.8,-28.3],[59,-29.87],[59.35,-31.6],
  [56.8,-32.55],[51.1,-32.72],[45.65,-32.2],[40.85,-33]].map(([x,z])=>({x,z}))

test('All fortune teller patrol stops have clear legs from Exit 11 and the square',()=>{
  const {p,canStroll}=square()
  const opening=plazaRoute(p,patrol[0],canStroll)
  assert.equal(opening.length,1)
  assert.ok(opening[0].x<23&&opening[0].z>-48)
  assert.deepEqual(plazaRoute(opening[0],patrol[0],canStroll),[])
  const starts=[p,{x:24.14,z:-72.5},{x:23.4,z:-86.5},{x:29,z:-50},
    {x:40,z:-43},{x:39,z:-37.5},{x:46.4,z:-42.33}]
  for(const player of starts){
    for(const target of patrol){
      let probes=0
      const via=plazaRoute(player,target,(...args)=>{probes++;return canStroll(...args)})
      assert.ok(probes<=1202)
      let from=player
      for(const to of [...via,target]){
        assert.ok(distance(from,to)>.01)
        const n=Math.ceil(distance(from,to)/.04)
        for(let i=1;i<=n;i++){
          const x=from.x+(to.x-from.x)*i/n,z=from.z+(to.z-from.z)*i/n
          assert.ok(canStroll(x,z),`Blocked near ${x}, ${z}`)
        }
        from=to
      }
    }
  }
})

test('An open line, an unreachable target or a different district requires no waypoint',()=>{
  const p={x:24.3,z:-65},target=patrol[0]
  assert.deepEqual(plazaRoute(p,target,()=>true),[])
  assert.deepEqual(plazaRoute(p,target,(_,z)=>Math.abs(z+42)>.5),[])
  assert.deepEqual(plazaRoute(p,{x:-115,z:-10},assert.fail),[])
  assert.deepEqual(plazaRoute({x:24,z:-302},target,assert.fail),[])
})

test('Running with the eight keyboard directions reaches a moving speaker without a manual turn',()=>{
  const {p,move,canStroll}=square(),dt=1/15,view=p.yaw
  const keys=['W','WD','D','SD','S','SA','A','WA'].map(chars=>
    new Set(['ShiftLeft',...[...chars].map(c=>'Key'+c)]))
  let aim,held,previous,changes=0
  for(let frame=0;frame<150;frame++){
    const t=frame*dt
    // Approximate the first, westbound leg at the speaker's normal pace.
    const target={x:36-1.05*Math.min(6,t),z:-36-1.7*Math.min(1,t/3.6)}
    if(distance(p,target)<3.5){
      assert.ok(changes<=2)
      assert.deepEqual(plazaRoute(p,target,canStroll),[])
      return
    }
    if(frame%3===0){
      const [gate]=plazaRoute(p,target,canStroll)
      if(previous!==gate?.x)changes++
      previous=gate?.x
      aim=gate??target
    }
    if(frame%8===0){
      const angle=Math.atan2(aim.x-p.x,p.z-aim.z)+view
      held=keys[(Math.round(angle*4/Math.PI)+8)%8]
    }
    move(dt,held,view)
    assert.ok(canStroll(p.x,p.z,true))
  }
  assert.fail('Did not reach the speaker in ten seconds')
})
