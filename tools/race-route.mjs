// Default: Node only. --vite, --web <loopback URL> and --offline [file] also
// exercise the game UI in a fresh browser profile. See race-route/README.md.
import assert from 'node:assert/strict'
import {Scene,Texture,TextureLoader} from 'three'
import {makeDrive} from '../src/drive.js'
import {makeTraffic} from '../src/traffic.js'
import {addRoads} from '../src/roads.js'
import {boulevard} from '../src/boulevard.js'
import {course} from '../src/course.js'
import {plan} from './race-route/plan.mjs'
import data from '../public/seoul.json' with {type:'json'}

function clock(seconds){
  const ticks=Math.round(100*seconds)
  return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0')
}

// Collect the same collision shapes as makeWorld, including the median
// barriers. The paint-only canvas and image calls do no rendering or I/O.
function roadSolids(){
  const original=TextureLoader.prototype.load
  const blank=()=>{}
  const gradient=()=>({addColorStop:blank})
  const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
  const canvas=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:image,getImageData:(_x,_y,w,h)=>image(w,h)
  },{get:(object,key)=>object[key]??blank})
  const solids=[],scene=new Scene()
  assert.equal(typeof document,'undefined')
  try{
    TextureLoader.prototype.load=()=>new Texture()
    globalThis.document={createElement:()=>({getContext:()=>canvas})}
    addRoads(scene,data,solids)
    boulevard(scene,solids,{value:0})
  }finally{
    TextureLoader.prototype.load=original
    delete globalThis.document
  }
  assert.ok(solids.some(item=>item.x===0&&item.d>60),'Missing central rail')
  return solids
}

function run(ms,solids){
  const impacts=[],notifications=[],marks=[]
  const {p,setProps,startRace,spawn,move}=makeDrive(data,
    {impact:v=>impacts.push(v)},message=>notifications.push(message))
  setProps(solids)
  const traffic=makeTraffic(new Scene(),data.exits,{value:0})
  const dt=ms*.001
  let sim=1.9,frame=0,time=0
  const position=()=>[p.mode,p.x,p.z,p.speed,p.yaw]
  const start=['car',8.95,47,0,0]
  startRace()
  assert.deepEqual(position(),start)
  for(const [frames,held] of plan(ms)){
    const keys=new Set(held)
    for(let i=0;i<frames;i++){
      sim+=dt
      frame++
      move(dt,keys,0,traffic(dt,sim,p),false)
      if(marks.length===course.length)continue
      time+=dt
      const [x,z,name]=course[marks.length]
      if(p.mode==='car'&&Math.hypot(x-p.x,z-p.z)<=9){
        marks.push({name,frame,time:clock(time),x:+p.x.toFixed(2),z:+p.z.toFixed(2)})
      }
    }
    if(keys.has('Space'))assert.equal(p.speed,0,'Brake did not fully stop the vehicle')
  }
  assert.equal(marks.length,8,'Missed checkpoint '+(marks.length+1)+' at '+JSON.stringify(position()))
  assert.equal(marks.length,course.length)
  assert.deepEqual(impacts,[],'Unexpected impact')
  assert.deepEqual(notifications,[],'Boundary reached')
  spawn()
  assert.equal(p.mode,'walk')
  startRace()
  assert.deepEqual(position(),start)
  const finish=marks.at(-1)
  console.log(ms.toFixed(2)+'ms',marks.length+'/8',finish.time,'frame',finish.frame,'no impacts')
  if(ms===90)console.table(marks)
  return finish.time
}

const [mode,target]=process.argv.slice(2)
assert.ok(!mode||['--vite','--web','--offline'].includes(mode),'See tools/race-route/README.md')
const solids=roadSolids()
console.log('Road props:',solids.length)
const expected=run(90,solids)
if(mode){
  const {checkBrowser}=await import('./race-route/browser.mjs')
  await checkBrowser(mode,target,expected)
}else{
  for(const ms of [80,50,40,1000/60])run(ms,solids)
}
