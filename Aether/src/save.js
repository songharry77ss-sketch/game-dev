import { validMinds, isCloseFamily, areFriends } from './minds.js'
import { validBonds } from './bonds.js'
import {validReverie} from './reverie.js'
import {validExperience} from './experience.js'
import {validRoad} from './roadLife.js'
import {footprints,readFootprints} from './footprints.js'
import {advance, createWorld, getStats, projectLimit, prepareLife, syncHomeNames, prayerReply, prayerSummary, LIFE_ACTIVITIES, TREAT_WALK, TREAT_DURATION, REST_DURATION, MOODS, JOBS, TRAITS, PRIORITIES, LAWS, UPGRADES, CONDITIONS, ERAS, SEASONS} from './sim.js'

export const SAVE_KEY='aether.island.v2'
const LEGACY_KEY='aether.island.v1'
export const defaults={name:'에테르 섬',speed:1,paused:false,music:true,sfx:true,offline:true,names:false,reduce:false}
export function pack(w,prefs){return JSON.stringify({version:2,at:Date.now(),w,prefs,positions:footprints(w)})}
export function save(w,prefs) {
  try{localStorage.setItem(SAVE_KEY,pack(w,prefs));return true}catch{return false}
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
  if(!validExperience(w,p)||!validReverie(w,p))return false
  if(p.walkDelay!==undefined&&!integer(p.walkDelay,0,Math.floor(w.time)))return false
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
  if(p.treatId!==undefined&&(dead||p.activity!=='treat'||!relative(p.treatId)))return false
  if(p.study!==undefined&&(dead||p.age<3||p.age>=16||!list(p.study,JOBS.length+1)||
    p.study.length!==JOBS.length+1||!p.study.slice(0,-1).every(n=>integer(n,0,1000))||!relative(p.study[JOBS.length])))return false
  if(p.lesson!==undefined&&(dead||p.age<3||p.age>=16||!list(p.lesson,3)||p.lesson.length!==3||
    !relative(p.lesson[0])||!integer(p.lesson[1],0,JOBS.length-1)||!integer(p.lesson[2],Math.max(0,w.time-8),w.time)))return false
  if(p.firstTrade!==undefined&&(dead||p.age!==16||!integer(p.firstTrade,w.time,w.time+30)))return false
  if(!list(p.parents,2)||!p.parents.every(relative)||!list(p.children,320)||!p.children.every(relative))return false
  if(p.partnerId!=null&&!relative(p.partnerId))return false
  if(p.griefId!==undefined&&(dead||!relative(p.griefId)))return false
  if(p.missingFriend!==undefined&&(p.missingFriend!==true||!p.griefId))return false
  if(p.friendIds!==undefined&&(!dead||!list(p.friendIds,5)||new Set(p.friendIds).size!==p.friendIds.length||
    !p.friendIds.every(id=>relative(id)&&id!==p.partnerId&&!p.parents.includes(id)&&!p.children.includes(id))))return false
  // The status badge inserts the death cause directly into its HTML.
  if(p.diedEra!==undefined&&(!dead||!integer(p.diedEra,0,w.era)))return false
  return dead?number(p.diedAt,0,w.time)&&causes.includes(p.cause)&&p.health===0:p.diedAt==null
}
function valid(data){
  const w=data?.w
  if(data?.version!==2||!record(w)||!Number.isSafeInteger(data.at)||data.at<0)return false
  if(!Array.isArray(w.projects)||w.projects.length!==ERAS.length||!w.projects.every((n,i)=>integer(n,0,projectLimit(i))))return false
  if(!integer(w.era,0,ERAS.length-1)||!integer(w.seed,1,0xffffffff)||!integer(w.nextId,1))return false
  if(!['births','deaths','casts'].every(k=>integer(w[k])))return false
  if(!['time','faith','food','wood','knowledge','totalKnowledge','rainUntil','nextBirth','nextEvent'].every(k=>number(w[k])))return false
  if(!record(w.laws)||!record(w.upgrades)||LAWS.some(l=>!has(l.options,w.laws[l.id])))return false
  if(UPGRADES.some(u=>!integer(w.upgrades[u.id],0,u.max)))return false
  if(!list(w.people,100)||!list(w.dead,320)||!list(w.logs,120))return false
  if(!w.people.every(p=>validPerson(w,p,false))||!w.dead.every(p=>validPerson(w,p,true)))return false
  if(w.prayerResponse!==undefined){
    const r=w.prayerResponse
    if(!record(r)||Object.keys(r).length!==4||!integer(w.answers,1)||
      !prayerReply(w,w.people.find(p=>p.id===r.personId)))return false
  }
  const ids=new Set([...w.people,...w.dead].map(p=>p.id))
  if(ids.size!==w.people.length+w.dead.length)return false
  if(!validBonds(w)||!validRoad(w))return false
  for(const p of w.people){
    if(p.partnerId!=null&&!w.people.some(q=>q.id===p.partnerId&&q.partnerId===p.id))return false
  }
  return w.logs.every(l=>note(l)&&SEASONS.includes(l.season)&&number(l.time,0,w.time)
    &&(l.sowerId===undefined||(l.type==='harvest'&&integer(l.personId,1,w.nextId-1)&&integer(l.sowerId,1,w.nextId-1)))
    &&(l.adviserId===undefined||(l.type==='upgrade'&&l.adviserId!==l.personId&&
      integer(l.personId,1,w.nextId-1)&&integer(l.adviserId,1,w.nextId-1)))
    &&((!Object.hasOwn(l,'homeId')&&!Object.hasOwn(l,'food'))||
      (l.type==='harvest'&&integer(l.homeId,1,w.homes?.length??0)&&integer(l.food,1,100000)&&integer(l.personId,1,w.nextId-1)))
    &&typeof l.type==='string'&&/^[a-z][a-z0-9_-]{0,31}$/i.test(l.type)&&!Object.hasOwn(Object.prototype,l.type)
    &&(l.personId==null||integer(l.personId,1,w.nextId-1)))
}
function validLife(w,interruptions){
  if(!list(w.homes,100))return false
  if(!w.homes.every((h,i)=>record(h)&&h.id===i+1&&typeof h.name==='string'&&h.name.length<=40&&
    integer(h.level,0,5)&&number(h.progress,0,1)&&record(h.plot)&&number(h.plot.progress,0,1)&&
    ['wild','fallow','seed','green','ripe'].includes(h.plot.stage)&&
    (h.plot.farmerId===undefined||integer(h.plot.farmerId,1,w.nextId-1))))return false
  const patients=new Set(),mentors=new Set(),treated=new Set()
  for(const p of w.people){
    if(p.lesson){
      const id=p.lesson[0]
      if(p.activity!=='social'||p.ordered||mentors.has(id)||!w.people.some(q=>q.id===id&&q.age>=18))return false
      mentors.add(id)
    }
    if(p.visited!==undefined&&(p.visited!==true||p.activity!=='hospital'))return false
    if(p.activity==='treat'){
      const patient=w.people.find(q=>q.id===p.treatId)
      if(!patient||patient.activity!=='hospital'||treated.has(patient.id)||p.age<18||
        p.ordered||p.companionId||p.admittedUntil>w.time||
        p.activityStart>w.time||p.activityUntil<=w.time||patient.activityStart>p.activityStart||
        patient.activityUntil!==patient.admittedUntil||p.activityUntil<=Math.ceil(p.activityStart+TREAT_WALK)||
        p.activityUntil!==Math.min(Math.ceil(p.activityStart+TREAT_DURATION),patient.admittedUntil))return false
      if(p.stunnedUntil>w.time){
        // Older builds could keep a healer on duty after a trial. Their
        // response expires four seconds before the stun. Only repair the
        // exact logged trial, after checking the entire treatment schedule.
        const trial=w.logs.find(e=>e.type==='prayer'&&e.personId===p.id&&
          e.time>=p.activityStart&&e.time+10===p.stunnedUntil&&
          e.text.endsWith(' · '+prayerSummary(null,'trial')))
        if(!trial||p.talkId||p.lesson||!integer(w.answers,1)||
          !p.history.some(h=>h.year===trial.year&&h.text==='기도에 응한 신이 시련을 내렸습니다.'))return false
        interruptions.push([p,trial.time])
      }
      treated.add(patient.id)
    }
    if(p.activity!=='visit'){
      if(p.visitId!==0)return false
      continue
    }
    const patient=w.people.find(q=>q.id===p.visitId)
    if(!patient?.visited||patient.admittedUntil<=w.time||p.activityUntil!==patient.admittedUntil||
      patients.has(p.visitId)||p.age<18||p.ordered||p.companionId||p.admittedUntil>w.time||
      !(isCloseFamily(patient,p)||areFriends(patient,p)))return false
    patients.add(p.visitId)
  }
  return w.people.every(p=>integer(p.homeId,1,w.homes.length)&&has(MOODS,p.mood)&&
    LIFE_ACTIVITIES.includes(p.activity)&&typeof p.ordered==='boolean'&&integer(p.rounds)&&
    ['hunger','energy','stress','affinity','recovery'].every(k=>number(p[k],0,100))&&
    ['activityUntil','activityStart','admittedUntil','griefUntil','careUntil'].every(k=>number(p[k]))&&
    ['companionId','crushId'].every(k=>p[k]==null||integer(p[k],1,w.nextId-1)))
}
export function unpack(raw,expectedVersion){
  const invalid='저장 파일을 확인해 주세요.'
  if(typeof raw!=='string'||raw.length>2500000)throw Error(invalid)
  let data
  try{data=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error(invalid)}
  if(expectedVersion!==undefined&&data?.version!==expectedVersion)throw Error(invalid)
  if(data?.version===1) {
    // The original village used a medieval landscape. Credit the earlier
    // ages only once, keeping the player's spendable knowledge untouched.
    const w=data.w
    if(!record(w)||!integer(w.era,0,4)||!number(w.totalKnowledge))throw Error(invalid)
    w.totalKnowledge+=ERAS[5].threshold
    w.era=5
    while(ERAS[w.era+1]?.threshold<=w.totalKnowledge)w.era++
    w.projects=ERAS.map(()=>0)
    data.version=2
  }
  if(!valid(data))throw Error(invalid)
  if(data.w.homes===undefined)prepareLife(data.w)
  data.w.talk??=null
  for(const p of data.w.people){
    p.visitId??=0
    p.talkId??=0
    p.links??=[]
  }
  const interruptions=[]
  if(!validMinds(data.w)||!validLife(data.w,interruptions))throw Error(invalid)
  for(const [p,at] of interruptions){
    delete p.treatId
    p.activity='rest'
    p.activityStart=at
    p.activityUntil=Math.ceil(at+REST_DURATION)
  }
  syncHomeNames(data.w)
  const prefs=record(data.prefs)?{...data.prefs}:{}
  for(const key of Object.keys(defaults))if(typeof prefs[key]!==typeof defaults[key])prefs[key]=defaults[key]
  if(![1,2,5].includes(prefs.speed))prefs.speed=1
  prefs.name=prefs.name.trim().slice(0,8)||defaults.name
  readFootprints(data.w,data.positions)
  return {w:data.w,at:data.at,prefs}
}
export function load(){
  let raw
  try{
    raw=localStorage.getItem(SAVE_KEY)
    if(raw!=null)return {...unpack(raw,2),raw}
  }catch{return {w:createWorld(),at:Date.now(),prefs:{...defaults},failed:true,raw}}
  return {w:createWorld(),at:Date.now(),prefs:{...defaults},raw:null}
}
// Old medieval islands are restored only through an explicit player choice.
export function loadLegacy(){
  try{
    const raw=localStorage.getItem(LEGACY_KEY)
    return raw?unpack(raw,1):null
  }catch{return null}
}
function resumePlan(w,prefs,at){
  if(!prefs.offline||prefs.paused||!Number.isFinite(at)||at<0)return
  // Away time always runs at 1x. Retain fractions of seconds across short
  // background/resume cycles, but only show the report after a full minute.
  const sec=Math.min(8*3600,(Date.now()-at)/1000)
  if(sec<=0)return
  return {sec,before:sec>=60?{...w,pop:w.people.length}:null}
}
function resumeReport(w,{sec,before}){
  if(!before)return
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

export function catchUp(w,prefs,at){
  const plan=resumePlan(w,prefs,at)
  if(!plan)return
  advance(w,plan.sec)
  return resumeReport(w,plan)
}

function yieldTask(){
  if(globalThis.scheduler?.yield)return globalThis.scheduler.yield()
  return new Promise(resolve=>{
    if(typeof MessageChannel==='undefined'){setTimeout(resolve,0);return}
    const {port1,port2}=new MessageChannel()
    port1.onmessage=()=>{port1.close();port2.close();resolve()}
    port2.postMessage(0)
  })
}

// The caller owns the world until completion. Use whole simulation ticks
// between yields and preserve the original fractional destination exactly.
export async function catchUpAsync(w,prefs,at,onProgress){
  const plan=resumePlan(w,prefs,at)
  if(!plan)return
  const {sec}=plan
  if(sec<300){
    advance(w,sec)
    return resumeReport(w,plan)
  }
  const start=w.time,end=start+sec
  onProgress?.(0)
  await yieldTask()
  let deadline=performance.now()+10
  while(w.people.length&&end-w.time>10){
    advance(w,Math.floor(w.time)+10-w.time)
    if(performance.now()>=deadline){
      onProgress?.((w.time-start)/sec)
      await yieldTask()
      deadline=performance.now()+10
    }
  }
  advance(w,end-w.time)
  const report=resumeReport(w,plan)
  onProgress?.(1)
  return report
}
