import {advance, createWorld, getStats, JOBS, TRAITS, PRIORITIES, LAWS, UPGRADES, CONDITIONS, ERAS, SEASONS} from './sim.js'

const KEY='aether.island.v1'
export const defaults={name:'에테르 섬',speed:1,paused:false,music:true,sfx:true,offline:true,names:false,reduce:false}
export function pack(w,prefs){return JSON.stringify({version:1,at:Date.now(),w,prefs})}
export function save(w,prefs) {
  try{localStorage.setItem(KEY,pack(w,prefs));return true}catch{return false}
}
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const number=(n,min=0,max=1e13)=>Number.isFinite(n)&&n>=min&&n<=max
const integer=(n,min,max)=>Number.isSafeInteger(n)&&number(n,min,max)
const list=(v,max)=>Array.isArray(v)&&v.length<=max
const has=(items,id)=>items.some(item=>item.id===id)
const note=l=>record(l)&&integer(l.year,1)&&typeof l.text==='string'&&l.text.length<=512
const causes=['노환','굶주림','과로','벼락','화염','운석']

function validPerson(w,p,dead){
  if(!record(p)||!integer(p.id,1,w.nextId-1))return false
  if(typeof p.name!=='string'||!p.name.trim()||p.name.length>12||!['남','여'].includes(p.sex))return false
  if(!has(JOBS,p.job)||!has(TRAITS,p.trait)||!has(PRIORITIES,p.priority))return false
  // Before personal rules were introduced, job held the base job.
  if(!has(CONDITIONS,p.condition??'none')||!has(JOBS,p.thenJob??'farmer')||!has(JOBS,p.baseJob??p.job))return false
  if(typeof p.auto!=='boolean'||typeof p.fertile!=='boolean')return false
  if(!integer(p.age)||!integer(p.lifespan,1)||!number(p.health,0,100)||!number(p.happiness,0,100))return false
  if(!number(p.bornAt,-1e13,w.time)||!number(p.lastBirth,-1e13,w.time)||!number(p.blessedUntil)||!number(p.stunnedUntil))return false
  if(!list(p.history,16)||!p.history.length||!p.history.every(note))return false
  // Ancestors can have aged out of the archive, but IDs must always be numeric.
  const relative=id=>integer(id,1,w.nextId-1)&&id!==p.id
  if(!list(p.parents,2)||!p.parents.every(relative)||!list(p.children,320)||!p.children.every(relative))return false
  if(p.partnerId!=null&&!relative(p.partnerId))return false
  // The status badge inserts the death cause directly into its HTML.
  return dead?number(p.diedAt,0,w.time)&&causes.includes(p.cause)&&p.health===0:p.diedAt==null
}
function valid(data){
  const w=data?.w
  if(data?.version!==1||!record(w)||!Number.isSafeInteger(data.at)||data.at<0)return false
  if(!integer(w.era,0,ERAS.length-1)||!integer(w.seed,1,0xffffffff)||!integer(w.nextId,1))return false
  if(!['births','deaths','casts'].every(k=>integer(w[k])))return false
  if(!['time','faith','food','wood','knowledge','totalKnowledge','rainUntil','nextBirth','nextEvent'].every(k=>number(w[k])))return false
  if(!record(w.laws)||!record(w.upgrades)||LAWS.some(l=>!has(l.options,w.laws[l.id])))return false
  if(UPGRADES.some(u=>!integer(w.upgrades[u.id],0,u.max)))return false
  if(!list(w.people,100)||!list(w.dead,320)||!list(w.logs,120))return false
  if(!w.people.every(p=>validPerson(w,p,false))||!w.dead.every(p=>validPerson(w,p,true)))return false
  const ids=new Set([...w.people,...w.dead].map(p=>p.id))
  if(ids.size!==w.people.length+w.dead.length)return false
  for(const p of w.people){
    if(p.partnerId!=null&&!w.people.some(q=>q.id===p.partnerId&&q.partnerId===p.id))return false
  }
  return w.logs.every(l=>note(l)&&SEASONS.includes(l.season)&&number(l.time,0,w.time)
    &&typeof l.type==='string'&&/^[a-z][a-z0-9_-]{0,31}$/i.test(l.type)&&!Object.hasOwn(Object.prototype,l.type)
    &&(l.personId==null||integer(l.personId,1,w.nextId-1)))
}
export function unpack(raw){
  const invalid='저장 파일을 확인해 주세요.'
  if(typeof raw!=='string'||raw.length>2500000)throw Error(invalid)
  let data
  try{data=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error(invalid)}
  if(!valid(data))throw Error(invalid)
  const prefs=record(data.prefs)?{...data.prefs}:{}
  for(const key of Object.keys(defaults))if(typeof prefs[key]!==typeof defaults[key])prefs[key]=defaults[key]
  if(![1,2,5].includes(prefs.speed))prefs.speed=1
  prefs.name=prefs.name.trim().slice(0,8)||defaults.name
  return {w:data.w,at:data.at,prefs}
}
export function load(){
  try{
    const raw=localStorage.getItem(KEY)
    if(raw)return unpack(raw)
  }catch{return {w:createWorld(),at:Date.now(),prefs:{...defaults},failed:true}}
  return {w:createWorld(),at:Date.now(),prefs:{...defaults}}
}
export function catchUp(w,prefs,at){
  if(!prefs.offline||prefs.paused||!Number.isFinite(at)||at<0)return
  // Away time always runs at 1x. Retain fractions of seconds across short
  // background/resume cycles, but only show the report after a full minute.
  const sec=Math.min(8*3600,(Date.now()-at)/1000)
  if(sec<=0)return
  const before={...w,pop:w.people.length}
  advance(w,sec)
  if(sec<60)return
  const minutes=Math.floor(sec/60)
  const duration=(minutes>=60?Math.floor(minutes/60)+'시간 ':'')+(minutes%60?minutes%60+'분':'')
  const change=(a,b)=>{
    const diff=Math.floor(b)-Math.floor(a)
    return (diff>=0?'+':'−')+Math.abs(diff).toLocaleString('en-US')
  }
  const stats=[['인구',before.pop+'명 → '+w.people.length+'명'],['출생 / 사망',(w.births-before.births)+'명 / '+(w.deaths-before.deaths)+'명']]
  for(const [k,label] of [['food','식량'],['wood','목재'],['knowledge','지식'],['faith','신앙']])stats.push([label,change(before[k],w[k])])
  stats.push(['현재 시대',ERAS[w.era].name+' · '+getStats(w).year+'년'])
  return {duration:duration.trim(),stats}
}
