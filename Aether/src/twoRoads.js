import {advance,createWorld,eraJobs,ERAS,getPerson,getStats,lessonView,orderLife,YEAR} from './sim.js'

const pupil=19,decision=4,finish=370
// Keep these short-lived observations off the island itself. A story never
// needs browser storage and cannot change the main world's save or RNG.
const runs=new WeakMap()
const fail=message=>({ok:false,message})
const copy=value=>JSON.parse(JSON.stringify(value))

export function createOpening(at=decision){
  const w=createWorld(277)
  advance(w,Math.max(0,Math.min(decision,Number.isFinite(at)?at:decision)))
  return w
}

export function choosePath(w,path){
  if(path!=='watch'&&path!=='sing')return fail('지켜보거나 노래를 부탁해 주세요.')
  if(runs.has(w))return fail('이미 선택했습니다.')
  const p=getPerson(w,pupil)
  if(w.time!==decision||!p||lessonView(w,p).mentorId!==4)return fail('은우가 나래의 일을 지켜볼 때 선택해 주세요.')
  const result=path==='sing'?orderLife(w,pupil,'sing'):{ok:true,personId:pupil,message:'은우의 배움을 지켜봅니다.'}
  if(result.ok)runs.set(w,{path,opening:copy(w),through:decision,events:[]})
  return result
}

// Observe the same one-second boundaries as the normal simulation. Lessons
// only count when the pupil's counters change. At 16 the sim clears those
// counters, so retain the final distribution immediately before graduation.
function step(w,run){
  const p=getPerson(w,pupil),age=p.age,era=w.era
  const lesson=p.lesson,prior=lesson?p.study?.[lesson[1]]??0:0
  const next=Math.floor(w.time)+1
  const song=p.ordered&&p.activity==='sing'&&p.activityUntil===next
  const before=song?w.faith+getStats(w).faithRate:0
  const audience=song?w.people.filter(q=>q.homeId===p.homeId||q.activity==='social'):[]
  if(age<16&&next>=p.bornAt+16*YEAR)run.finalStudy=lessonView(w,p)
  advance(w,next-w.time)
  run.through=next
  const at=w.time
  if(song){
    const log=w.logs.find(l=>l.time===at&&l.personId===pupil&&l.type==='song')
    if(log)run.events.push({at,age:p.age,kind:'song',label:'노래 한 곡',text:log.text,
      listeners:audience.length,listenerIds:audience.map(q=>q.id),listenerNames:audience.map(q=>q.name),
      faith:Math.round(w.faith-before)})
  }
  if(era!==w.era){
    const name=ERAS[w.era].name
    run.events.push({at,age:p.age,kind:'era',label:name,text:'마을이 '+name+'에 들어섰습니다.'})
  }
  if(lesson&&p.study?.[lesson[1]]===prior+1){
    const [mentorId,index]=lesson,mentor=getPerson(w,mentorId).name
    const {id:jobId,name:job}=eraJobs(w)[index],count=prior+1
    const {lessons,needed}=lessonView(w,p)
    const label=lessons===1?'첫 배움':count===needed?'같은 분야 세 번째 배움':'배움'
    run.events.push({at,age:p.age,kind:'lesson',label,mentorId,mentor,jobId,job,count,lessons,
      text:mentor+'에게 '+job+' 일을 '+(count===1?'처음 배웠습니다.':'배웠습니다. 이 분야에서 '+count+'회째입니다.')})
  }
  if(age<16&&p.age>=16){
    const job=eraJobs(w).find(j=>j.id===p.job).name
    run.events.push({at,age:p.age,kind:'career',label:'첫 진로',job,jobId:p.job,
      text:p.name+'의 첫 직업은 '+job+'입니다.'})
  }
}

// Callers can also use sim.advance directly. In that case reconstruct missing
// observations from the post-choice snapshot, never issuing a second order.
function sync(w,run){
  const through=Math.min(finish,Math.floor(w.time))
  if(through===run.through)return
  const replay=copy(run.opening)
  const trace={through:decision,events:[]}
  while(trace.through<through)step(replay,trace)
  const actual=getPerson(w,pupil),expected=getPerson(replay,pupil)
  if(w.seed===replay.seed&&w.era===replay.era&&JSON.stringify(actual)===JSON.stringify(expected)){
    run.events=trace.events
    run.finalStudy=trace.finalStudy
  }
  run.through=through
}

export function advanceStory(w,seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return w
  const run=runs.get(w)
  const cap=run?finish:decision
  if(w.time>=cap)return w
  const raw=Math.min(cap,w.time+seconds)
  const target=Math.abs(raw-Math.round(raw))<1e-9?Math.round(raw):raw
  if(run){
    sync(w,run)
    while(Math.floor(w.time)<Math.floor(target))step(w,run)
  }
  if(target>w.time)advance(w,target-w.time)
  return w
}

export function endResult(w){
  const p=getPerson(w,pupil),run=runs.get(w)
  if(run)sync(w,run)
  const events=copy(run?.events??[])
  const study=run?.finalStudy??lessonView(w,p)
  const firstLesson=events.find(e=>e.kind==='lesson')??null
  const milestone=events.find(e=>e.kind==='lesson'&&e.count===study.needed&&e.jobId===study.interest)??null
  const song=events.find(e=>e.kind==='song')??null
  const jobId=p.age>=16?p.job:null
  const job=eraJobs(w).find(j=>j.id===jobId)?.name??''
  const summary=job?p.age+'살 '+p.name+'의 첫 직업은 '+job+'입니다.':
    song?.text??firstLesson?.text??study.detail
  return {path:run?.path??null,at:w.time,name:p.name,age:p.age,era:ERAS[w.era].name,eraId:w.era,
    job,jobId,lessons:study.lessons,studied:study.studied,interest:study.interestName,interestId:study.interest,
    mentor:firstLesson?.mentor??study.mentorName,firstLesson,milestone,song,events,summary}
}
