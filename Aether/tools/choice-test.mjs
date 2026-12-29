// Drive the production Island movement, crowd, appointment and event clocks.
// No layout or rendering is required to measure every resident between frames.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createWorld,advance,orderLife,cast,getPerson} from '../src/sim.js'
import {motionTime} from '../src/walking.js'
import {defaults,pack,unpack} from '../src/save.js'
import {registerHooks} from 'node:module'
const hook=registerHooks({load:(url,c,n)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:n(url,c)})
globalThis.Image=class{}
const canvas=new Proxy(function(){},{apply(){return canvas},get(){return canvas}})
globalThis.document={baseURI:"http://localhost/",createElement:()=>canvas}
const {Island}=await import('../src/map.js').finally(()=>hook.deregister())
function island(w){
 const map=Object.assign(Object.create(Island.prototype),{people:new Map(),reduce:true,el:{classList:{remove(){}}}})
 map.sync(w,false)
 map.movePeople(w,0,0)
 return map
}
let rng=514
Math.random=()=>((rng=Math.imul(1664525,rng)+1013904223>>>0)/4294967296)
const path='studio/turns/motives/'
mkdirSync(path,{recursive:true})
const duration=Number(process.argv[2])||240
const hz=Number(process.argv[3])||20
const rates=process.argv[4]?[Number(process.argv[4])]:[1,2,5]
for(const rate of rates){
 let w=createWorld(Number(process.env.ISLAND_SEED)||277),map=island(w)
 const dt=1/hz,step=dt*rate
 const result={rate,hz,frames:0,measurements:0,largestStep:0,maxSpeed:0,failures:[],events:[],pursuits:[],labour:[],talks:[],actions:{},reloads:0,eras:[0]}
 let active,previous
 for(let frame=0;frame<duration/step;frame++){
  const before=w.time
  if(process.argv.includes('--orders')&&frame===20)assert.ok(orderLife(w,5,'build').ok)
  if(process.argv.includes('--orders')&&frame===hz*4)console.log('strike',cast(w,'bolt',1))
  const from=new Map([...map.people].map(([id,a])=>[id,[a.x,a.y,a.action]]))
  advance(w,step,map.people)
  if(Math.floor(w.time)!==Math.floor(before)){
    if(w.era!==map.era)result.eras.push(w.era)
    map.sync(w,false,true)
  }
  const list=map.movePeople(w,dt,step,rate)
  result.frames++
  for(const a of list){
    const old=from.get(a.id)
    if(!old)continue
    const d=Math.hypot(a.x-old[0],(a.y-old[1])*1.33)
    assert.ok(Number.isFinite(d),'invalid '+a.id+' at '+w.time)
    result.measurements++
    result.largestStep=Math.max(result.largestStep,d)
    result.maxSpeed=Math.max(result.maxSpeed,d/motionTime(step,dt))
    if(d>76*motionTime(step,dt)&&result.failures.length<10)result.failures.push([w.time,a.id,d,a.action,old])
    assert.ok(!a.cut&&a.passage==null)
    if(a.action!==old[2])result.actions[a.action]=(result.actions[a.action]||0)+1
  }
  const s=w.road?.active
  if(s?.at!=null){
    if(active?.since!==s.since){
      active={since:s.since,a:s.a,b:s.b,at:s.at,title:s.title,names:[getPerson(w,s.a).name,getPerson(w,s.b).name],topic:s.topic,depth:s.depth,root:s.root,source:s.sourceId,lines:[]}
      result.events.push(active)
      if(process.env.ISLAND_SEED&&process.argv.includes('--replay')&&['argue','reconcile'].includes(s.effect)){
        console.log(s.effect,s.at,getPerson(w,s.a).name,getPerson(w,s.b).name,s.lines)
        writeFileSync(path+s.effect+'.json',pack(w,{...defaults,music:false,sfx:false,offline:false,paused:true}))
      }
    }
    const a=map.people.get(s.a),b=map.people.get(s.b)
    const line=a?.quote||b?.quote
    if(line&&line!==active.lines.at(-1))active.lines.push(line)
    if(s.result)Object.assign(active,{result:s.result,outcome:s.outcome,reply:s.reply,actual:s.lines})
  }
  if(w.talk&&w.time-w.people.find(p=>p.id===w.talk.a).activityStart>=5&&previous!==w.talk){
    previous=w.talk
    result.talks.push([w.time,w.talk.topic])
  }
  if(Math.floor(w.time)!==Math.floor(before)){
    if(process.argv.includes('--stats')&&Math.floor(w.time)%120===0){
      const counts={}
      for(const a of list){
        const k=a.p.activity+(a.action==='walk'?'*':'')
        counts[k]=(counts[k]||0)+1
      }
      console.log(Math.floor(w.time),w.people.length,Math.round(w.food),list.filter(a=>a.p.job==='farmer'&&a.p.activity==='work').length,
        'hunger',list.filter(a=>a.p.hunger>=68).length,'energy',list.filter(a=>a.p.energy<19).length,JSON.stringify(counts))
    }
    for(const p of w.people){
      const g=p.experience?.plan
      if(!g)continue
      if(g.started===Math.floor(w.time))result.pursuits.push({at:w.time,name:p.name,task:g.task,root:g.root})
      if(g.labour===3&&result.labour.at(-1)?.root!==g.root)result.labour.push({at:w.time,name:p.name,task:g.task,root:g.root})
    }
    let restored
    try{restored=unpack(pack(w,defaults)).w}catch(e){console.log('at',w.time,JSON.stringify(w.road));throw e}
    if(Math.floor(w.time)%37===0){
      const next=island(restored)
      for(const a of list){
        const b=next.people.get(a.id)
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.001,'Lost position on reload '+a.id+' t'+w.time+' '+a.action+' -> '+b.action)
      }
      map=next;w=restored
      result.reloads++
    }
  }
 }
 if(process.argv.includes('--stats')){
  const longest=[...map.people.values()].sort((a,b)=>(b.p.walkDelay||0)-(a.p.walkDelay||0)).slice(0,5)
  for(const a of longest)console.log(a.id,a.p.activity,a.p.walkDelay,a.action,a.trip.code,a.trip.index,a.trip.stops.length,Math.round(a.x),Math.round(a.y),Math.round(a.trip.goal.x),Math.round(a.trip.goal.y),a.trip.left.toFixed(4))
 }
 const stats={time:w.time,pop:w.people.length,food:Math.round(w.food),homes:w.homes.reduce((n,h)=>n+h.level,0),
   road:w.road?.serial,conversations:result.talks.length,inspected:result.measurements,maxSpeed:result.maxSpeed.toFixed(2),reloads:result.reloads,eras:result.eras,failed:result.failures.length}
 Object.assign(stats,{chains:result.events.filter(s=>s.depth&&s.result).length,tasks:result.pursuits.length,labour:result.labour.length})
 result.stats=stats
 const kind=process.env.ISLAND_SEED?'island-'+process.env.ISLAND_SEED:process.argv.includes('--stats')?'balance':process.argv.includes('--orders')?'directed':'idle'
 writeFileSync(path+kind+'-'+rate+'.json',JSON.stringify(result,null,2))
 if(process.env.ISLAND_SEED)console.log(kind,rate,result.events.filter(e=>/말다툼|다툼을/.test(e.result)).map(e=>[e.a,e.b,e.title,e.at]))
 else console.log(kind,rate,stats,JSON.stringify(result.events.slice(0,1)),result.failures.slice(0,3))
 assert.deepEqual(result.failures,[])
 if(duration>=120)assert.ok(stats.road>=2)
}
