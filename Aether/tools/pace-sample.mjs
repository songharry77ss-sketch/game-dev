// Replay the same first two minutes without rendering or player storage.
import {createWorld,advance} from '../src/sim.js'
import {scenes} from '../src/epochs.js'
import {setRoutes,newWalker,step,separate} from '../src/paths.js'
import {arrangeCare,stayAtHome} from '../src/childhood.js'
import {writeFileSync,mkdirSync} from 'node:fs'
const out='studio/turns/pace/'
mkdirSync(out,{recursive:true})
let seed=514
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const w=createWorld(277),scene=scenes[0],dt=1/30
setRoutes(0,scene)
const people=new Map(w.people.map((p,i)=>[p.id,newWalker(p,i)]))
const per={},speeds=[],early=[],visible=[],lengths=[]
let hurries=0,leaps=0,max=0,shownLeaps=0,cinematic=0
const quantile=(array,q)=>Math.round(array.slice().sort((a,b)=>a-b)[Math.floor(array.length*q)]||0)
for(let k=0;k<3600;k++){
  advance(w,dt)
  if(w.era!==0)break
  for(const p of w.people)if(!people.has(p.id))people.set(p.id,newWalker(p,people.size))
  for(const [id,a] of people)if(!w.people.includes(a.p))people.delete(id)
  arrangeCare(w,people)
  const list=[...people.values()]
  for(const a of list){
    a.last={x:a.x,y:a.y,action:a.action}
    a.x-=a.shiftX||0;a.y-=a.shiftY||0
    const old=a.trip
    if(a.careSeat?.child)stayAtHome(a,w,dt)
    else step(a,dt,w.time,people,w,scene,dt)
    if(old!==a.trip&&a.trip){
      const code=a.trip.code
      const bucket=per[code]??={count:0,dist:[],speed:[],cuts:0,arrived:0}
      bucket.count++
      const tr=a.trip
      let pos=a.last,dist=0
      for(const stop of tr.stops){dist+=Math.hypot(pos.x-stop.x,1.33*(pos.y-stop.y));pos=stop}
      bucket.dist.push(dist)
      bucket.speed.push(tr.speed)
      if(tr.omit>0)bucket.cuts++
      if(old&&old.index===old.stops.length)per[old.code].arrived++
      if(k===0)lengths.push([a.id,code,Math.round(dist),Math.round(tr.speed)])
    }
  }
  separate(list,55*.89,dt)
  for(const a of list){
    const d=Math.hypot(a.x-a.last.x,(a.y-a.last.y)*1.33)
    if(a.action==='walk'&&a.last.action==='walk'){
      const speed=d/dt
      if(d>18)leaps++
      if(a.cut)cinematic++
      if((a.passage??1)>.01){
        visible.push(speed)
        if(d>18)shownLeaps++
      }
      if(speed>65)hurries++
      speeds.push(speed)
      if(w.time<14)early.push(speed)
      max=Math.max(max,speed)
    }
  }
}
const summary={seed:277,seconds:Math.floor(w.time),initial:lengths,first14:[.5,.95,.99].map(q=>quantile(early,q)),walk:[.5,.95,.99].map(q=>quantile(speeds,q)),over65:(hurries/speeds.length*100).toFixed(2)+'%',leaps,shownLeaps,cinematic,visible:[.5,.95,.99].map(q=>quantile(visible,q)),max:Math.round(max),activities:Object.entries(per).map(([name,b])=>[name,b.count,b.arrived,quantile(b.dist,.5),quantile(b.speed,.5),b.cuts])}
console.log(JSON.stringify(summary))
writeFileSync(out+(process.argv[2]||'after')+'.json',JSON.stringify(summary,null,2))
