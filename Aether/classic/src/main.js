import './style.css'
import './panels.css'
import {createWorld,advance,cast,setLaw,editPerson,upgrade,POWERS,getPerson,getStats,ERAS,answerPrayer,pendingPrayer} from './sim.js'
import { $,setupHud,renderHud,showTip,toast,tools } from './hud.js'
import { createAudio } from './audio.js'
import { Island,structure } from './map.js'
import { closest } from './paths.js'
import { Panels } from './panels.js'
import {defaults,load,save,pack,unpack,catchUp} from './save.js'

const initial=load()
let {w,prefs}=initial
const report=catchUp(w,prefs,initial.at)
const audio=createAudio()
setupHud()
const map=new Island($('#world'),mapInput)
const panels=new Panels()
let tool='observe',last=performance.now(),lastPaint=0,hiddenAt=null,lastSaved=Date.now()
let saveWarned=false
let blueprint={}
function applyPrefs(){
  map.names=prefs.names;map.reduce=prefs.reduce
  audio.setMusic(prefs.music);audio.setSfx(prefs.sfx)
}
function persist(){
  if(!save(w,prefs)&&!saveWarned){
    toast('자동 저장을 사용할 수 없습니다. 설정에서 파일로 저장하세요.',true)
    saveWarned=true
  }
  lastSaved=Date.now()
}
function show(key,id,keep=false){
  showTip(w,null);panels.show(w,prefs,key,id,keep)
}
function refresh(){
  if(panels.current)show(panels.current.key,panels.current.id,true)
}
function render(){
  const stats=renderHud(w,prefs)
  panels.sync(w,stats)
}
function choose(id){
  tool=id
  map.active=POWERS.find(p=>p.id===id)||null
  map.el.classList.toggle('placing',!!map.active)
  document.querySelectorAll('.power').forEach(el=>el.setAttribute('aria-pressed',el.dataset.act==='tool:'+id))
  showTip(w,id,false)
}
function resetView(){
  blueprint={}
  map.people.clear();map.center();map.sync(w,false)
  map.fx.all=[];map.fx.marks=[]
  panels.close();choose('observe');applyPrefs();render()
}
resetView()
if(report)show('offline',report)
if(initial.failed)toast('기존 저장 기록을 읽지 못했습니다.',true)
if(!initial.failed)persist()
function outcome(result){
  toast(result.message,!result.ok)
  if(result.ok){render();persist()}
  return result.ok
}
function usePower(id,pt,person){
  const spec=POWERS.find(q=>q.id===id)
  const single=id==='bolt'||id==='bless'
  let {x,y}=single&&person?person:pt
  if(id==='life'){
    const landing=closest(x,y)
    x=landing.x;y=landing.y
  }
  const targets=spec.radius?[...map.people.values()].filter(a=>Math.hypot(a.x-x,(a.y-15-y)/.73)<=spec.radius):[]
  const result=cast(w,id,single?person?.id:null,targets.map(a=>a.id),blueprint)
  if(!result.ok)return outcome(result)
  if(id==='life'){map.spawn(getPerson(w,result.personId),{x,y});blueprint={}}
  if(id==='bolt'&&person)person.scared=6
  if(id==='meteor'||id==='fire')for(const a of targets)a.scared=7
  if(id==='rain')map.fx.marks=[]
  map.fx.add(id,x,y,spec.radius);audio.play(id)
  map.sync(w)
  if(id==='life')map.follow(result.personId)
  if(single||id==='meteor'||id==='life')choose('observe')
  return outcome(result)
}
function mapInput(pt,a,mode,landing){
  if(panels.current)return
  if(mode==='drop'){
    if(!map.people.has(a.id))return
    a.shiftX=a.shiftY=0
    a.x=landing.x;a.y=landing.y;a.to=null;a.node=landing.node;a.wait=2;a.scared=2
    a.p.happiness=Math.max(0,a.p.happiness-4)
    map.fx.float(a.x,a.y-50,'행복 −4','#ffbb9c')
    audio.play('click')
    persist();return
  }
  if(tool!=='observe'){usePower(tool,pt,a);return}
  audio.play('click')
  if(a){show('person',a.id);return}
  const site=structure(pt.x,pt.y,w)
  if(site){
    show('civ')
    const el=$('#u-'+site)
    if(el){el.classList.add('pulse');el.scrollIntoView({block:'nearest'})}
    return
  }
  if(Math.hypot(pt.x-790,pt.y-551)<42){
    show('resources');return
  }
  toast('주민을 눌러 살펴보거나 아래에서 권능을 골라 보세요.')
}
function download(){
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([pack(w,prefs)],{type:'application/json'}))
  a.href=url;a.download='에테르-섬-'+getStats(w).year+'년.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
}
function doAction(act){
  const [a,key,value]=act.split(':')
  audio.unlock()
  if(!['direct','build'].includes(a))audio.play('click')
  switch(a){
    case 'tool':choose(tool===key?'observe':key);return
    case 'close':panels.close();showTip(w,tool,false);return
    case 'design':show('design',blueprint);return
    case 'join':window.open('/join','_blank','noopener');return
    case 'back':panels.back(w,prefs);return
    case 'pause':prefs.paused=!prefs.paused;break
    case 'speed':prefs.speed=+key;prefs.paused=false;break
    case 'center':map.center();return
    case 'zoomIn':map.changeZoom(1.25);return
    case 'zoomOut':
      if(map.zoom<=1){
        show('overview');map.overview($('#overview'));return
      }
      map.changeZoom(.8);return
    case 'answer':{
      const result=answerPrayer(w,+value,key)
      if(outcome(result)){
        const a=map.people.get(+value),id=key==='grant'?'bless':'bolt'
        panels.close()
        if(a){map.go(a.x,a.y-30);map.fx.add(id,a.x,a.y)}
        audio.play(id)
      }else refresh()
      return
    }
    case 'law':if(outcome(setLaw(w,key,value)))refresh();return
    case 'build':
      if(outcome(upgrade(w,key))){
        panels.close();audio.play('upgrade');map.build(key)
      }
      return
    case 'toggle':prefs[key]=!prefs[key];applyPrefs();refresh();break
    case 'members':show('people',key,true);$('.content').scrollTop=0;return
    case 'person':show(a,+key);return
    case 'follow':panels.close();map.follow(+key);toast('주민을 따라갑니다. 지도를 누르면 멈춥니다.');return
    case 'direct':{
      const person=map.people.get(+value)
      if(!person){refresh();return}
      if(usePower(key,person,person)){
        panels.close();map.go(person.x,person.y-40)
      }
      return
    }
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('이 환경에서는 전체 화면을 지원하지 않습니다.'));return
    case 'restart':w=createWorld();prefs={...defaults,music:prefs.music,sfx:prefs.sfx};resetView();toast('새로운 섬에 첫 주민들이 도착했습니다.');break
    case 'import':$('#restore').click();return
    case 'export':download();return
    default:
      choose('observe');show(a,key);return
  }
  render();persist()
}
// A touch can synthesize mouse events after a pointerup has opened a panel.
// Keep that first tap from also activating the newly revealed control.
let worldTap=false
document.addEventListener('pointerdown',e=>{
  worldTap=e.target===map.el
  audio.unlock()
},{capture:true})
for(const type of ['mousedown','click'])document.addEventListener(type,e=>{
  if(worldTap&&e.detail>0&&e.target!==map.el){
    e.preventDefault();e.stopImmediatePropagation()
  }
},{capture:true})
document.addEventListener('click',e=>{
  if(e.target===$('#layer')){panels.close();showTip(w,tool,false);return}
  if(e.target.id==='overview'){
    const box=e.target.getBoundingClientRect()
    map.focus=null;map.go((e.clientX-box.x)/box.width*1586,(e.clientY-box.y)/box.height*992)
    panels.close();showTip(w,tool,false);return
  }
  const el=e.target.closest('[data-act]')
  if(el)doAction(el.dataset.act)
})
document.addEventListener('submit',e=>{
  if(e.target.id!=='blueprint')return
  e.preventDefault()
  const options=Object.fromEntries(new FormData(e.target))
  options.name=options.name.trim()
  if(/[<>&"']/u.test(options.name)){toast('특수 기호를 빼고 이름을 입력하세요.',true);return}
  blueprint={...options,age:+options.age}
  panels.close();choose('life')
  toast('새 생명이 태어날 곳을 선택하세요.')
})
document.querySelectorAll('.power').forEach(btn=>{
  btn.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')showTip(w,btn.dataset.act.split(':')[1],true)})
  btn.addEventListener('pointerleave',()=>showTip(w,tool,false))
})
document.addEventListener('input',e=>{
  if(e.target.id!=='search')return
  let matches=0
  document.querySelectorAll('[data-search]').forEach(el=>{
    el.hidden=!el.dataset.search.includes(e.target.value.trim())
    if(!el.hidden)matches++
  })
  $('#empty').hidden=!!matches
})
document.addEventListener('change',async e=>{
  const el=e.target
  const edit=el.dataset.edit
  if(edit&&panels.current?.key==='person'){
    const changes={[edit]:el.value}
    if(edit==='fertile')changes.fertile=el.value==='yes'
    if(edit==='job'&&el.value==='auto'){delete changes.job;changes.auto=true}
    const result=editPerson(w,+panels.current.id,changes)
    if(result.ok){persist();render()}else toast(result.message,true)
    refresh()
  }else if(el.id==='worldName'){
    prefs.name=el.value.trim()||defaults.name;el.value=prefs.name;render();persist()
  }else if(el.id==='restore'&&el.files?.length){
    try{
      const file=el.files[0]
      if(file.size>2500000)throw Error()
      const data=unpack(await file.text())
      if(!confirm('현재 세계를 저장 파일의 세계로 바꿀까요?'))return
      w=data.w;prefs=data.prefs;resetView();persist();toast('저장한 세계를 불러왔습니다.')
    }catch{toast('올바른 에테르 섬 저장 파일을 골라 주세요.',true)}
    el.value=''
  }
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Escape'){
    e.preventDefault()
    if(panels.current){panels.close();showTip(w,tool,false)}
    else{choose('observe');map.focus=null}
    return
  }
  if(panels.current){
    if(e.key==='Enter'&&e.target.tagName==='INPUT')e.target.blur()
    if(e.key==='Tab'){
      const focus=[...panels.el.querySelectorAll('button:not(:disabled),input:not([hidden]),select')].filter(b=>b.getClientRects().length)
      if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus.at(-1)?.focus()}
      else if(!e.shiftKey&&document.activeElement===focus.at(-1)){e.preventDefault();focus[0]?.focus()}
    }
    return
  }
  if(e.code==='Space'){e.preventDefault();doAction('pause')}
  if(+e.key>=1&&+e.key<=tools.length)doAction('tool:'+tools[+e.key-1].id)
  if(e.key==='+'||e.key==='=')doAction('zoomIn')
  if(e.key==='-')doAction('zoomOut')
  if(e.key==='0')doAction('center')
  if(e.key==='?')doAction('help')
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();persist();return}
  if(hiddenAt){
    const info=catchUp(w,prefs,hiddenAt)
    hiddenAt=null;map.sync(w,false)
    if(info){panels.close();show('offline',info)}
    render();persist()
  }
  last=performance.now()
})
window.addEventListener('pagehide',()=>{if(!hiddenAt)persist()})
function loop(now){
  requestAnimationFrame(loop)
  if(document.hidden||now-lastPaint<1000/(panels.current?20:60)-.7)return
  lastPaint=now
  const dt=Math.max(0,Math.min((now-last)/1000,8))
  last=now
  const sec=prefs.paused?0:dt*prefs.speed
  const before=Math.floor(w.time),era=w.era,count=w.people.length,prayer=pendingPrayer(w)?.person.id
  if(sec)advance(w,sec)
  if(Math.floor(w.time)!==before){
    map.sync(w)
    if(w.era!==era){
      toast(ERAS[w.era].name+'에 도달했습니다.')
      audio.play('upgrade');map.fx.add('upgrade',794,458)
      if(panels.current?.key==='civ')refresh()
    }
    const nextPrayer=pendingPrayer(w)?.person.id
    if(count!==w.people.length||prayer!==nextPrayer){
      if(panels.current?.key==='person'&&(getPerson(w,+panels.current.id)?.diedAt!=null||
        (prayer!==nextPrayer&&[prayer,nextPrayer].includes(+panels.current.id)))&&document.activeElement?.tagName!=='INPUT')refresh()
      if(panels.current?.key==='people'&&!$('#search')?.value&&document.activeElement!==$('#search'))refresh()
    }
    render()
  }
  if(Date.now()-lastSaved>=8000)persist()
  map.paint(w,Math.min(.14,dt),sec)
}
requestAnimationFrame(loop)
