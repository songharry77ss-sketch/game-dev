import {test} from 'node:test'
import assert from 'node:assert/strict'
import {advance,createWorld,getPerson,orderLife} from '../src/sim.js'
import {defaults,pack,unpack} from '../src/save.js'
import {lotAt,fieldPoint,activityPoint} from '../src/settlement.js'
import {stripX,stripAt} from '../src/fieldArt.js'

test('a shared bed stays aligned after a reload and in either order of work',()=>{
  const base=advance(createWorld(228),1950)
  for(const order of [[29,5],[5,29]]){
    const w=structuredClone(base)
    const pt=fieldPoint(w,15)
    assert.deepEqual(pt,fieldPoint(w,3))
    for(const id of order){
      assert(orderLife(w,id,'farm').ok)
      const at=activityPoint(w,getPerson(w,id))
      assert.equal(Math.sign(at.x-pt.x),id===29?-1:1)
    }
    advance(w,5)
    const copy=unpack(pack(w,defaults)).w
    for(const id of order){
      const before=activityPoint(w,getPerson(w,id)),after=activityPoint(copy,getPerson(copy,id))
      assert.deepEqual(before,after)
      assert.equal(after.action,id===29?'tend':'sow')
      const u=stripX((after.x-pt.x)/pt.s,(after.y-pt.y)/pt.s)
      assert.equal(stripAt(u,2),id===29?0:1)
    }
    advance(copy,7)
    assert.equal(copy.homes[2].plot.stage,'seed')
    assert.equal(copy.homes[2].plot.farmerId,5)
    assert.equal(copy.homes[14].plot.stage,'ripe')
    assert.equal(copy.homes[14].plot.farmerId,29)
  }
})

test('inverse bed projection covers all household strips, sloping edges and the centre seam',()=>{
  for(let count=2;count<=12;count++)for(let j=0;j<count;j++){
    for(const v of [-14,-3,0,8,14]){
      const x=-26+(j+.5)*52/count
      assert.equal(stripAt(stripX(x+.37*v,v+.13*x),count),j)
    }
  }
  const w=advance(createWorld(228),1950),pt=fieldPoint(w,15)
  const left=w.homes[14],right=w.homes[2]
  const hit=(u,v,id)=>lotAt(w,pt.x+(u+.37*v)*pt.s,pt.y+(v+.13*u)*pt.s,
    [{i:pt.i,field:true,id,beds:[left,right]}])?.home?.id
  for(const v of [-10,0,10]){
    assert.equal(hit(-11,v,3),15)
    assert.equal(hit(11,v,15),3)
    assert.equal(hit(.5,v,15),15)
    assert.equal(hit(-.5,v,3),3)
  }
})
