import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

// Sample the actual pose in memory. Project the planted feet back into
// world coordinates so a rotation around the waist can't mask foot sliding.
const hook=registerHooks({load(url,context,next){
  const m=next(url,context)
  return url.endsWith('/src/villagers.js')?
    {...m,source:m.source+'\nexport {identity,wardrobe,expressionAt,pose}'}:m
}})
const {identity,wardrobe,expressionAt,pose}=await import('../src/villagers.js').finally(()=>hook.deregister())
const {cos,sin,hypot,PI,abs}=Math
const distance=(a,b)=>hypot(...a.slice(0,3).map((x,i)=>x-b[i]))
function sample(era,t,{id=9,angle=PI,action='work',detail=true,face={},lookUp=0}={}){
  const actor={id,job:era===5?'priest':'scholar',age:id===9?36:69,sex:id===9?'남':'여'}
  const p=wardrobe(identity(actor,era))
  p.expression=expressionAt(p,action,face,t)
  p.lookUp=lookUp
  const feet=[],palms=[],fingers=[]
  let body,head,lens
  const world=([x,y,z])=>[cos(body)*x+sin(body)*y,cos(body)*y-sin(body)*x,z]
  pose({
    close:detail,detail,begin(value){body=value},frontVisible:()=>false,patch(){},tube(){},
    orientHead(o,turn,tilt){if(o)head={o,turn,tilt}},
    shadow(a,b,ra,rb){if(ra===6&&rb===7)feet.push([world(a),world(b)])},
    mesh(rows,col,axis){if(rows.at(-2)?.[3]===6.67)lens={eye:rows[0],axis}},
    oval(q,x,y,z){
      if(x===3.75&&y===2.82||x===2.42&&z===4.62)palms.push(q)
      if(x===.83*.93)fingers.push(q)
    }
  },p,action,t,angle)
  return {body,head,feet,palms,fingers,lens}
}

test('a rear-facing worker takes two short steps, looks to the side and returns to the original stance',()=>{
  for(const era of [5,9])for(const id of [8,9]){
    const n=era===5?48:42
    let previous,visible=0
    const lifted=[false,false]
    for(let i=0;i<=n;i++){
      const {body,head,feet}=sample(era,i/n,{id})
      const gaze=body+head.turn
      assert(abs(head.turn)<1.08)
      assert(cos(gaze)<.86)
      if(cos(gaze)>.25)visible++
      assert.equal(feet.length,2)
      assert.equal(Math.min(...feet.map(([a])=>a[2])),7)
      assert(distance(feet[0][0],feet[1][0])>19)
      if(previous){
        assert(abs(gaze-previous.gaze)<.4)
        feet.forEach(([ankle,toe],k)=>{
          const [start,end]=previous.feet[k]
          if(ankle[2]>11)lifted[k]=true
          if(start[2]===7&&ankle[2]===7){
            assert(distance(start,ankle)<1e-6)
            assert(distance(end,toe)<1e-6)
          }
        })
      }
      previous={feet,gaze}
    }
    assert(lifted.every(Boolean))
    assert(visible>=n*.27&&visible<n*.5)
    assert.equal(sample(era,era===5?0:.5,{id}).body,PI)
  }
})

test('palms and fingertips meet when the hooded priest raises or lowers the hands',()=>{
  for(const t of [0,.16,.28,.39,.5,.74,.89]){
    const {palms,fingers}=sample(5,t)
    assert.equal(palms.length,2)
    assert.equal(fingers.length,8)
    assert(abs(distance(...palms)-4.46)<1e-6)
    for(let i=0;i<4;i++)assert(distance(fingers[i],fingers[i+4])<1.54)
  }
})

test('the observing eye aligns when raised, while both hands stay on the scope throughout a turn',()=>{
  for(let i=0;i<=42;i++){
    const {lens,head,palms}=sample(9,i/42)
    const {axis,eye}=lens
    assert.equal(palms.length,2)
    palms.forEach((grip,j)=>{
      const at=eye.slice(0,3).map((v,k)=>v+axis[k]*(j?8.62:18))
      assert(distance(at,grip)>5&&distance(at,grip)<7)
    })
    if(i>=14&&i<=28){
      const {o,turn,tilt}=head
      assert(distance(axis,[sin(turn)*cos(tilt),cos(turn)*cos(tilt),-sin(tilt)])<1e-6)
      assert(abs(distance(o,eye)-hypot(13.4,3.58,1))<1e-6)
    }
  }
})

test('a walk, conversation, lesson, prayer reply or distant figure keeps its original bearing',()=>{
  const cases=[{action:'walk'},{action:'talk'},{face:{speaking:true}},{face:{listening:true}},
    {face:{lesson:'mentor',listening:true}},{lookUp:.8},{detail:false}]
  for(const era of [5,9]){
    const t=era===5?.5:0
    for(const args of cases)assert.equal(sample(era,t,args).body,PI)
    assert.equal(sample(era,t,{angle:PI/4}).body,PI/4)
  }
})
