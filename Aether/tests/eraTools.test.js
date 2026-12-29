import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

// Inspect the same model-space primitives the game sends to the rasterizer.
// Expose the private pose only in this test, without a browser or bitmap cache.
const hook=registerHooks({load(url,context,next){
  const module=next(url,context)
  if(!url.endsWith('/src/villagers.js'))return module
  return {...module,source:module.source+'\nexport {wardrobe,identity,expressionAt,pose}'}
}})
const {wardrobe,identity,expressionAt,pose}=await import('../src/villagers.js').finally(()=>hook.deregister())
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
function farmer(era,phase,age=32,sex='여'){
  const p=wardrobe(identity({id:1,job:'farmer',sex,age},era))
  p.expression=expressionAt(p,'work',null,phase)
  const palms=[],seeds=[],tubes=[],meshes=[]
  const r={
    detail:true,close:true,begin(){},orientHead(){},frontVisible:()=>false,patch(){},shadow(){},
    mesh(rows){meshes.push(rows)},
    tube(a,b,ra,rb){tubes.push({a,b,ra,rb})},
    oval(center,x,y,z){
      if(x===3.75&&y===2.82)palms.push(center)
      if(x===1.08&&z===1.39)seeds.push(center)
    }
  }
  pose(r,p,'work',phase/(2*Math.PI),0)
  return {tool:p.tool,palms,seeds,tubes,meshes}
}

test('a hunter becomes a sower, drawing seeds from the basket and releasing them at the moving palm',()=>{
  assert.equal(farmer(0,0).tool,'spear')
  const {tool,palms:[left,right]}=farmer(1,0)
  assert.equal(tool,'seed')
  assert(dist(right,[left[0]+12,left[1]+4,left[2]+2])<2)
  for(let i=0;i<10;i++){
    const at=1.36+.069*i
    const {seeds,palms}=farmer(1,at+1e-7)
    assert.equal(seeds.length,i+1)
    assert(dist(seeds[i],palms[1])<.001)
  }
  assert.equal(farmer(1,4).seeds.length,0)
})

test('the standing sickle crosses the stems below the holding hand in both harvesting eras',()=>{
  for(const era of [2,5])for(const age of [26,70]){
    const {tool,palms:[left,right],tubes}=farmer(era,Math.PI,age)
    assert.equal(tool,'sickle')
    const handle=tubes.find(t=>t.ra===1.72&&t.rb===1.53)
    assert(dist(right,handle.a)+dist(right,handle.b)-dist(handle.a,handle.b)<.02)
    const cut=[left[0],left[1]-3,left[2]-10]
    assert(tubes.some(t=>dist(t.b,cut)<1.8))
  }
})

test('a broad hoe reaches the soil without losing either grip as the worker pulls back',()=>{
  for(const era of [3,4,6])for(const [age,sex] of [[24,'남'],[65,'여']]){
    for(let frame=0;frame<22;frame++){
      const {tool,palms,tubes,meshes}=farmer(era,frame*Math.PI/11,age,sex)
      assert.equal(tool,'hoe')
      const {a,b}=tubes.find(t=>t.ra===2.16&&t.rb===1.98)
      assert.equal(palms.length,2)
      for(const hand of palms)assert(Math.abs(dist(a,hand)+dist(hand,b)-dist(a,b))<1e-7)
      const edge=meshes.find(rows=>rows.at(-1)[3]===7.68).at(-1)
      assert(edge[2]>=0)
      if(frame===11)assert(edge[2]<.6)
    }
  }
})
