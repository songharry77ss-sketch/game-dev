import test from 'node:test'
import assert from 'node:assert/strict'
import {focusGroup,inFrame} from '../src/optics.js'
import {Effects} from '../src/effects.js'
import {createWorld,advance,orderLife,getPerson,cast} from '../src/sim.js'
import {sowingRain,rainTarget} from '../src/sowingRain.js'

test('only the nearby portrait shot separates performers from moving pedestrians',()=>{
  const a={x:400,y:12},b={x:415,y:9}
  assert.equal(focusGroup(null,b,8),undefined)
  assert.equal(focusGroup(a,b,2.5),undefined)
  assert.deepEqual(focusGroup(a,null,2.51),[a])
  assert.deepEqual(focusGroup(a,b,3),[b,a])
  assert.deepEqual(focusGroup(b,a,3),[b,a])
  assert.deepEqual(focusGroup(a,a,3),[a])
  const visitor={x:410,y:10}
  a.bedside=visitor.bedside=b.bedside={patient:a,visitor,healer:b}
  assert.deepEqual(focusGroup(visitor,a,6),[b,visitor,a])
  delete a.bedside.visitor
  assert.deepEqual(focusGroup(b,a,6),[b,a])
})

test('the close camera keeps a full sprite-and-shadow margin at each edge',()=>{
  const view={x:900,y:700,w:390,h:844}
  for(const scale of [2.51,4.5,7])for(const dx of [-1,1])for(const dy of [-1,1]){
    const edge={x:900+dx*(195/scale+58),y:700+dy*(422/scale+58)}
    assert.ok(inFrame(edge,50,view,scale))
    assert.equal(inFrame({...edge,x:edge.x+dx*12},50,view,scale),false)
    assert.equal(inFrame({...edge,y:edge.y+dy*12},50,view,scale),false)
  }
})

test('close and reduced-motion rain do not draw giant splashes into the lens',()=>{
  const fx=new Effects()
  fx.add('rain',120,120,110)
  fx.draw({},1,null,true)
  fx.draw({},5,null)
  assert.equal(fx.all.length,1)
})

function farmer(){
  const w=advance(createWorld(277),123)
  assert.ok(orderLife(w,5,'farm').ok)
  const p=getPerson(w,5)
  const map={observing:{},focus:5,people:new Map([[5,{p,x:257,y:142}]])}
  return {w,p,map,offer:sowingRain(w,p)}
}
test('a shower costs the listed faith once and follows the sower',()=>{
  const {w,p,map,offer}=farmer()
  assert.deepEqual(rainTarget(w,map,offer.act),{x:257,y:127})
  assert.equal(offer.price,18)
  const start=w.faith
  assert.ok(cast(w,'rain',null,[p.id]).ok)
  assert.equal(w.faith,start-18)
  assert.equal(sowingRain(w,p),undefined)
  assert.equal(rainTarget(w,map,offer.act),undefined)
})

test('a stale tap cannot spend faith on a different person, home or shift',()=>{
  const {w,p,map,offer}=farmer()
  assert.equal(rainTarget(w,{...map,focus:6},offer.act),undefined)
  assert.equal(rainTarget(w,{...map,observing:null},offer.act),undefined)
  for(const act of ['sowRain:6:123:3','sowRain:5:124:3','sowRain:5:123:4'])
    assert.equal(rainTarget(w,map,act),undefined)
  w.faith=17.99
  assert.equal(sowingRain(w,p).canPay,false)
  assert.equal(rainTarget(w,map,offer.act),undefined)
  advance(w,12)
  assert.equal(rainTarget(w,map,offer.act),undefined)
})
