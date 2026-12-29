import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

// Exercise the live pose and record its geometry before projection.
const hook=registerHooks({load(url,context,next){
  const m=next(url,context)
  return url.endsWith('/src/villagers.js')?
    {...m,source:m.source+'\nexport {wardrobe,identity,expressionAt,pose}'}:m
}})
const {wardrobe,identity,expressionAt,pose,drawVillager}=await import('../src/villagers.js').finally(()=>hook.deregister())
const {sin,cos,hypot,PI}=Math
const dist=(a,b)=>hypot(...a.slice(0,3).map((v,i)=>v-b[i]))
function model(era,job,t,age=30,sex='여',action='work'){
  const p=wardrobe(identity({id:9,job,age,sex},era))
  p.expression=expressionAt(p,action,null,t)
  const spheres=[],palms=[],lines=[],joints=[]
  let lens,head
  const r={
    detail:true,close:true,begin(){},patch(){},frontVisible:()=>false,
    orientHead(o,turn,tilt){if(o)head={o,turn,tilt}},
    mesh(rows,col,axis){
      if(rows.at(-2)?.[3]===6.67)lens={eye:rows[0],front:rows.at(-1),axis}
    },
    tube(a,b,ra,rb,col){lines.push({a,b,col})},
    shadow(a,b,ra,rb){if(ra===7&&rb===6)joints.push([a,b])},
    oval(q,x,y,z,col){
      if(x===3.75&&y===2.82)palms.push(q)
      spheres.push({q,x,y,z,col})
    }
  }
  pose(r,p,action,t,0)
  return {p,head,lens,spheres,palms,lines,joints}
}

test('the observing eye, both grips and the barrel move together as the telescope rises',()=>{
  for(const [age,sex] of [[26,'남'],[68,'여']]){
    let previous
    for(let i=0;i<=42;i++){
      const {p,head,lens,palms,joints}=model(9,'scholar',i/42,age,sex)
      assert.equal(p.head,'headset')
      assert.ok(lens)
      const {eye,front,axis}=lens
      assert(Math.abs(dist(eye,front)-29.3)<1e-6)
      assert(.682*hypot(front[0],front[1])+.732*front[2]+6.9<162)
      if(i===0)assert(dist(eye,head.o)>30)
      if(i>=16&&i<=26){
        const {turn,tilt}=head
        assert(tilt<-.3)
        assert(dist(axis,[sin(turn)*cos(tilt),cos(turn)*cos(tilt),-sin(tilt)])<1e-6)
        assert(Math.abs(dist(eye,head.o)-hypot(13.4,3.58,1))<1e-6)
      }
      assert.equal(palms.length,2)
      palms.forEach((p,k)=>{
        const target=eye.slice(0,3).map((x,j)=>x+axis[j]*(k===0?18:8.62))
        assert(dist(p,target)>5&&dist(p,target)<7)
        const [arm,elbow]=joints.at(k-2)
        assert(dist(arm,p)<59.8)
        if(previous)assert(dist(previous.at(k-2)[1],elbow)<11)
      })
      previous=joints
    }
  }
})

test('the clinician holds the monitor, taps its control and lifts the finger again',()=>{
  const taps=[]
  for(let i=0;i<22;i++){
    const {p,spheres,palms,lines}=model(8,'healer',i/22)
    assert.equal(p.head,'short')
    const button=spheres.find(o=>o.x===1.82&&o.z===.61)
    assert(button)
    const tip=Math.min(...spheres.filter(o=>o.x===.83&&o.col===p.skin).map(o=>dist(o.q,button.q)))
    if(tip<=1.44)taps.push(i)
    assert.equal(palms.length,2)
    assert(dist(button.q,palms[0])<24&&dist(button.q,palms[1])<10)
    assert.equal(lines.filter(q=>q.col===0x73ffc1||q.col===0x389c8a).length,11)
  }
  assert.deepEqual(taps,[11,12])
})

test('the new instruments stay out of clinical treatment, walks and other jobs',()=>{
  for(const [era,job,action] of [[8,'healer','treat'],[8,'healer','walk'],[8,'scholar','work'],
    [9,'healer','work'],[9,'scholar','walk'],[9,'scholar','talk']]){
    const {lens,spheres}=model(era,job,.5,36,'남',action)
    assert(!lens)
    assert(!spheres.some(o=>o.x===1.82&&o.z===.61))
  }
})

test('a cancelled visit lowers the arm even when the raised pose is cached',t=>{
  const native=globalThis.ImageData
  if(!native){
    globalThis.ImageData=class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}}
    t.after(()=>{delete globalThis.ImageData})
  }
  const doc={createElement:()=>({getContext(){
    return {canvas:this,putImageData:im=>{this.pixels=Buffer.from(im.data)}}
  }})}
  let output
  const ctx={canvas:{ownerDocument:doc,width:300,height:300},getTransform:()=>({a:1,d:1,e:0,f:0}),
    drawImage:tile=>{output=tile.pixels}}
  function render(visited,hasVisitor){
    const p={id:10,age:29,sex:'여',visited,activityStart:0}
    drawVillager(ctx,p,150,150,133,20,'hospital','right',0,{time:20,hasVisitor})
    return output
  }
  const resting=render(false,false),raised=render(true,true)
  assert(!resting.equals(raised))
  assert(render(true,false).equals(resting))
  assert(render(true,undefined).equals(raised))
})
