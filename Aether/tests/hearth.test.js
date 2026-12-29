import {test} from 'node:test'
import assert from 'node:assert/strict'
import {skirtFire} from '../src/hearth.js'
import {workshop,activityPoint} from '../src/settlement.js'
import {createWorld,research,advance} from '../src/sim.js'

test('walking paths skirt the lit stones from all directions',()=>{
  for(let i=0;i<36;i++)for(const size of [1,.88]){
    const angle=Math.PI*i/18
    const point=(r,t)=>({x:40+77*size*r*Math.cos(t),y:50+45*size*r*Math.sin(t)})
    const from=point(2,angle),to=point(3,angle+Math.PI-.19)
    const stops=[Object.freeze(point(.5,angle)),to]
    skirtFire(from,stops,[40,50,size])
    let a=from
    for(const b of stops){
      for(let j=0;j<=15;j++){
        const x=(a.x+(b.x-a.x)*j/15-40)/(77*size)
        const y=(a.y+(b.y-a.y)*j/15-50)/(45*size)
        assert.ok(Math.hypot(x,y)>=1)
      }
      a=b
    }
    assert.equal(a,to)
  }
})
test('a seat in the fire is moved to its outer edge, leaving a clear path alone',()=>{
  const seat={x:0,y:0}
  skirtFire({x:0,y:180},[seat],[0,0,1])
  assert.ok(seat.y>45)
  const clear=[{x:-50,y:80},{x:120,y:65}]
  skirtFire({x:-90,y:80},clear,[0,0,1])
  assert.equal(clear.length,2)
})
test('new research tools persist by project level and direct active craftspeople',()=>{
  const w=createWorld(277)
  assert.equal(workshop(w),null)
  research(w,0,4)
  advance(w,1)
  assert.equal(workshop(w).level,1)
  const artisan=w.people.find(p=>p.job==='scholar'&&p.activity==='work')
  const point=activityPoint(w,artisan,{})
  assert.ok(Math.abs(point.x-workshop(w).x)<=44)
  assert.equal(point.action,'work')
  w.era=1
  assert.equal(workshop(w),null)
})
