// Run with "node tools/meet-everyone.mjs [fps]". This starts at makeDrive's
// normal on-foot spawn (R), not inside the optional tracking-camera sequence.
// The route is a recording of key holds, with no position writes or resets.
import assert from 'node:assert/strict'
import {Scene,Texture,TextureLoader} from 'three'
import data from '../public/seoul.json' with {type:'json'}
import {makeDrive} from '../src/drive.js'
import {makeEncounters} from '../src/encounters.js'
import {makeTraffic} from '../src/traffic.js'
import {addRoads} from '../src/roads.js'
import {boulevard} from '../src/boulevard.js'

// Use the same obstacle builders as world.js. Only texture painting and file
// loading are stubbed. Remove the canvas stand-in before building the crowd.
function streetFurniture(){
  const scene=new Scene(),solids=[]
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const canvas=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)})
  },{get:(target,prop)=>target[prop]??noop})
  const load=TextureLoader.prototype.load
  assert.equal(typeof document,'undefined','Run this check under Node.')
  try{
    globalThis.document={createElement:()=>({getContext:()=>canvas})}
    TextureLoader.prototype.load=()=>new Texture()
    addRoads(scene,data,solids)
    boulevard(scene,solids,{value:0})
  }finally{
    TextureLoader.prototype.load=load
    delete globalThis.document
  }
  assert.ok(solids.length>0)
  return solids
}

const start=performance.now()
const fps=Number(process.argv[2]??30)
assert.ok(Number.isInteger(fps)&&fps>=12&&fps<=120,'Expected 12–120 frames per second.')
const dt=1/fps,scene=new Scene(),solids=streetFurniture()
const drive=makeDrive(data,{impact(){},door(){}},()=>{})
drive.setProps(solids)
const {p}=drive,view=p.yaw
const records=new Map()
const storage={
  getItem:key=>records.get(key)??null,
  setItem:(key,value)=>records.set(key,String(value)),
  removeItem:key=>records.delete(key)
}
const people=makeEncounters(scene,storage),{actors}=people
const traffic=makeTraffic(scene,data.exits,{value:0})
assert.equal(people.met.size,0)
assert.equal(actors.length,5)
assert.equal(p.mode,'walk')
console.log(`기본 스폰 (${p.x}, ${p.z}) · ${fps} fps · 가로시설 ${solids.length}개`)
console.log('시점 고정 · 방향키와 Shift를 함께 누른 뒤 1초 정지 → E → 1초 정지')

let sim=11.2,frames=0,travel=0,near=null
function hold(directions,seconds){
  const keys=new Set([...directions].map(key=>'Key'+key))
  if(directions)keys.add('ShiftLeft')
  const steps=Math.round(seconds*fps)
  for(let i=0;i<steps;i++){
    const {x,z}=p
    sim+=dt
    frames++
    // Order is significant. The proximity prompt is sampled before physics.
    near=people.update(dt,sim,p)
    const nearby=traffic(dt,sim,p,actors)
    nearby.push(...actors)
    drive.move(dt,keys,view,nearby)
    const step=Math.hypot(p.x-x,p.z-z)
    assert.ok(step<6*dt+.01,`Discontinuous step at frame ${frames}`)
    assert.equal(drive.height(p.x,p.z),.15,'Left the sidewalk')
    assert.equal(drive.building(p.x,p.z,0),false,'Entered a building')
    travel+=step
  }
}

// From the station, go north past the stairs, return along the same
// sidewalk, then head east across the open plaza and around the benches.
const itinerary=[
  ['골목 라이버',['S',7.3]],
  ['단소 연주자 만복',['W',8.4]],
  ['래퍼 여울',['A',3.5]],
  ['캐스터 단비',['WA',4.8],['W',.7]],
  ['오늘의 도사',['WD',1.7]]
]
for(const [index,[name,...steps]] of itinerary.entries()){
  if(index)hold('',1)
  for(const [keys,seconds] of steps)hold(keys,seconds)
  hold('',1)
  const time=(frames/fps).toFixed(2)
  const route=steps.map(([keys,d])=>[...keys].join('+')+' '+d+'초').join(' → ')
  assert.equal(near?.name,name,`${time}s, ${route}, (${p.x.toFixed(2)}, ${p.z.toFixed(2)}): expected ${name}`)
  assert.ok(p.grounded&&p.speed<.25,'Not standing still for the conversation')
  const answer=people.interact(p)
  assert.equal(answer?.name,name)
  assert.ok(answer.text)
  assert.equal(people.lastLine(near),answer.text)
  assert.equal(people.met.size,index+1)
  assert.ok(people.saved)
  console.log(`${time}초 · ${route} · ${name} (${Math.hypot(near.x-p.x,near.z-p.z).toFixed(1)} m) · ${people.met.size}/${actors.length}`)
}
assert.deepEqual(people.met,new Set(actors.map(a=>a.name)))
console.log(`이동 ${travel.toFixed(1)} m · ${frames}프레임 · Node 실행 ${((performance.now()-start)/1000).toFixed(2)}초`)
