import {agency,connect,disconnect,genuineLine,optionsFor} from './agency.js'
import {personalOptions} from './reverie.js'
import {inclination,feeling,subjects} from './choices.js'
import {ERAS,SEASONS,seasonOf,eraJobs} from './sim.js'
const traits={kind:'상냥해서 먼저 손을 내민다',curious:'궁금한 건 직접 시험한다',brave:'겁이 없고 직설적이다',diligent:'말보다 일을 앞세운다',devout:'자주 기도하고 의미를 찾는다'}
const values={family:'가족',village:'마을',faith:'신앙',wisdom:'새 발견',rest:'휴식'}
const situation=(w,p)=>[
  p.hunger>=60?'무척 배고픔':p.hunger>42?'출출함':'배부름',
  p.energy<30?'지침':p.energy<55?'조금 피곤함':'기운이 남음',
  p.griefUntil>w.time?'애도 중':p.health<54?'몸이 아픔':p.stress>=55?'예민함':p.happiness>74?'기분 좋음':'평온함'
].join(', ')
function portrait(w,p){
  if(!p)return null
  const job=eraJobs(w).find(j=>j.id===p.job)?.name||'마을 사람'
  return {name:p.name,profile:p.age+'세 '+job+', '+traits[p.trait]+', 중요하게 여김 '+values[p.priority],condition:situation(w,p)}
}
const resident=(w,id)=>w.people.find(p=>p.id===id)
function describe(w,p,q){
  const find=id=>resident(w,id)?.name||w.dead.find(r=>r.id===id)?.name||'옛 이웃'
  const history=p.experience?.memories||[]
  const earlier=[...history.filter(m=>m.id===q?.id),...history.filter(m=>m.id!==q?.id)]
  const memories=earlier.slice(0,2).map(m=>(m.seen?'옆에서 본 일 '+find(m.seen)+' 그리고 ':'')+find(m.id)+' '+m.title+' '+m.thought+(m.heard?' 그때 들은 말 '+m.heard:''))
  const event=p.history?.find(m=>!m.text.includes('곁에서 겪은 일')&&!m.text.includes('신의 뜻을 따르기'))
  if(event)memories.push(event.text.slice(0,52))
  const relation=q?(p.partnerId===q.id?'배우자':p.parents.includes(q.id)?'부모':p.children.includes(q.id)?'자녀':
    feeling(p,q.id,w.time)<-1?'마음이 상한 이웃':feeling(p,q.id,w.time)>=1?'믿는 이웃':'마을 이웃'):''
  const world=ERAS[w.era].name+' '+SEASONS[seasonOf(w.time)]+(w.rainUntil>w.time?' 비가 내림':'')+
    (w.food<w.people.length*2?' 식량이 부족함':' 먹을 것이 있음')+' '+relation
  return {world,self:portrait(w,p),other:portrait(w,q),memories,avoid:(p.experience?.recent||[]).slice(0,2)}
}
export function conversation(w,s,index){
  const a=resident(w,s.a),b=resident(w,s.b)
  if(!a||!b)return null
  const options=optionsFor(w,a,b,s,index)
  if(!options.length)return null
  const intent=!index?inclination(w,a,b):null
  const source=s.sourceId||intent?.thread?.source
  const topic=s.topic||(options.length===1?options[0]:null)
  const old=s.oldTopic||intent?.thread?.topic
  const helper=source&&(resident(w,source)||w.dead.find(q=>q.id===source))?.name
  const gift=b.hunger>42&&w.food>=1?'먹을 것을 건넨다':'걱정을 들어준다'
  const details={
    pass:(helper||'이웃')+'에게 '+(old==='meal'?'먹을 것을 받았던':'도움을 받았던')+' '+a.name+'이 이번엔 '+b.name+'에게 '+gift,
    thanks:a.name+'이 예전에 도와준 '+b.name+'에게 '+gift,
    craft:'함께 살펴볼 물건은 '+(s.subject||subjects[w.era]),
    meal:a.name+'이 '+b.name+'에게 한 끼를 부탁한다',
    grudge:'둘은 지난번에 다퉜다. 지금도 아직 서먹하다',
    shelter:a.name+'의 집을 짓는다. '+b.name+'에게 부탁할 일은 '+(w.era===0?'움막의 무거운 기둥 한쪽 들어 주기':w.era<6?'지붕 위로 나무 건네기':'새 집의 창틀 붙잡기'),
    care:a.name+'에게 위로가 필요하다',
    song:'둘이 노래를 부른다. '+(seasonOf(w.time)===3?'겨울바람 소리를 가락에 담고 싶다':'발을 구르며 서로 다른 가락을 맞춘다'),
    ritual:'둘이 제물 하나를 바치며 소원을 빈다'
  }
  const detail=details[topic]||(!topic&&options.includes('craft')?'실험을 고르면 '+subjects[w.era]+'을 관찰한다':'')
  const context=describe(w,index%2?b:a,index%2?a:b)
  const myThought=s.insights?.[index%2?'b':'a']
  if(myThought)context.memories.unshift('방금 나 혼자 생각한 것 '+myThought)
  return {mode:'talk',index,...context,options,lines:(s.lines||[]).slice(0,index),story:{topic,detail}}
}
function personal(w,state){
  const candidates=w.people.filter(p=>p.activityUntil-w.time>=6&&w.time-(state.visits.get(p.id)??-120)>=75&&
    ![w.road?.active?.a,w.road?.active?.b].includes(p.id)&&personalOptions(w,p).length>=2)
  if(!candidates.length)return null
  const score=p=>{
    const latest=p.experience?.memories?.[0]
    return (latest?.seen&&w.time-latest.at<22?6:latest?1:0)+Math.min(1,(p.hunger+p.stress)/100)+Math.random()*2
  }
  const p=candidates.map(p=>[p,score(p)]).sort((a,b)=>b[1]-a[1])[0][0]
  const q=[...p.experience?.memories||[],{id:p.partnerId},...p.links||[]]
    .map(m=>resident(w,m.id)).find(q=>q?.age>=18)
  const options=personalOptions(w,p).slice(0,4)
  return {p,q,data:{mode:'solo',...describe(w,p,q),options,lines:[]}}
}

let ticket='',activeWorld,checked=false,probing=false,again=0,cooldown=0,enabled=true,booted=false,readyNotice
let controller
const usable=()=>typeof location!=='undefined'&&location.protocol==='http:'&&Number(location.port)>=5275&&Number(location.port)<=5295&&
  /^(127\.0\.0\.1|localhost|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname)
export function localMode(){
  return !usable()||!booted?'':!enabled?'off':ticket?'on':'starting'
}
export function toggleBrain(){
  enabled=!enabled
  if(!enabled){controller?.abort();if(activeWorld)disconnect(activeWorld)}
  try{sessionStorage.setItem('aether.localBrain',enabled?'on':'off')}catch{}
}
export function detectBrain(notice){
  if(!usable())return
  readyNotice=notice
  try{enabled=sessionStorage.getItem('aether.localBrain')!=='off'}catch{}
  probe()
}
async function probe(){
  if(probing||!usable())return
  probing=true
  try{
    const r=await fetch('/',{method:'HEAD',headers:{'X-Island-Check':'1'},cache:'no-store',signal:AbortSignal.timeout(4000)})
    const token=r.headers.get('X-Island-Model')
    checked=true
    if(!token){ticket='';booted=false;return}
    booted=true
    if(token!=='starting'){
      ticket=token
      if(enabled)readyNotice?.()
    }
  }catch{checked=false}
  finally{again=performance.now()+3500;probing=false}
}
async function request(data){
  const token=ticket
  const session=controller=new AbortController()
  const timer=setTimeout(()=>session.abort(),17000)
  try{
    const response=await fetch('/_island/think',{method:'POST',headers:{'Content-Type':'application/json','X-Island-Model':token},
      signal:session.signal,body:JSON.stringify(data),cache:'no-store'})
    if(response.status===403){ticket='';checked=false;return}
    if(!response.ok)return
    const result=await response.json()
    if(data.options.includes(result.code))return result
  }catch{}
  finally{clearTimeout(timer);if(controller===session)controller=null}
}

// The renderer dispatches requests. Only a later simulation tick may commit
// one. A response for a different save, actor, phase or interrupted plan dies
// with its WeakMap entry; no browser promise is part of the save.
export function think(w,now){
  if(!enabled||!readyNotice)return
  if(activeWorld!==w){
    if(activeWorld)disconnect(activeWorld)
    controller?.abort();activeWorld=w
  }
  if(!ticket){
    if(agency(w))disconnect(w)
    if((!checked||booted)&&now>=again)void probe()
    return
  }
  const state=agency(w)||connect(w)
  if(now<cooldown||controller)return
  const s=w.road?.active
  const index=s?.dynamic&&!s.result?s.lines?s.lines.findIndex(v=>!v):0:-1
  if(index>=0){
    if(state.meetings.get(s)?.index===index)return
    const data=conversation(w,s,index)
    if(!data)return
    const turn={index,era:w.era,snapshot:data.lines.join('|'),waited:0}
    state.meetings.set(s,turn)
    cooldown=now+580
    request(data).then(answer=>{
      turn.done=true
      if(agency(w)===state&&w.road?.active===s&&state.meetings.get(s)===turn)turn.answer=answer
    })
    return
  }
  if(!state.solo&&w.time>=state.next&&w.time>=6){
    state.next=Math.floor(w.time)+5
    const next=personal(w,state)
    if(!next)return
    const {p,q,data}=next
    const turn=state.solo={actor:p,id:p.id,at:w.time,era:w.era,start:p.activityStart}
    state.next=Math.floor(w.time)+13
    cooldown=now+580
    request(data).then(answer=>{
      turn.done=true
      if(answer&&genuineLine(answer.thought,40)&&agency(w)===state&&turn===state.solo){
        turn.answer={task:answer.code,thought:answer.thought,target:answer.neighbor&&q?q.id:0}
      }
    })
  }
}
