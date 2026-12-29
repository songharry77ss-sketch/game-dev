import './style.css'
import {think,detectBrain,toggleBrain} from './localLife.js'
import './panels.css'
import './valley.css'
import './progress.css'
import {loadPlate} from './epochs.js'
import {research,lifeView,setMood,orderLife} from './sim.js'
import {lotAt,workshop,fieldPoint,homePoint} from './settlement.js'
import {trackHome} from './homeView.js'
import {trackField,fieldPlan} from './fieldView.js'
import {eraScene,eraInviteValid} from './eraScene.js'
import {rainTarget,rainPeer} from './sowingRain.js'
import { portrait,paintPortraits } from './portraits.js'
import {createWorld,advance,cast,setLaw,editPerson,upgrade,POWERS,getPerson,getStats,ERAS,answerPrayer,pendingPrayer} from './sim.js'
import { $,setupHud,renderHud,showTip,toast,tools,svg,esc } from './hud.js'
import { createAudio } from './audio.js'
import { Island,structure } from './map.js'
import { closest } from './paths.js'
import { Panels } from './panels.js'
import {defaults,load,pack,unpack,catchUp,loadLegacy,SAVE_KEY} from './save.js'
import {createSaveSlot} from './saveSlot.js'
import {resumeIsland} from './arrival.js'
import {saveOffline,installGame} from './appMode.js'
import {prayerReply,timberPrayer} from './sim.js'
import './island.css'
import './journal.css'
import { mountWitness, look, direct, narrate } from './witness.js'
import { careView } from './careView.js'
import {showFates,dismissFates,seeingFates} from './fateDialog.js'
import {openLines,readingLines} from './lineReader.js'
import {mountRoads} from './roadsScene.js'
import {selectLead,selectedLead,updateProject} from './discoveries.js'

const initial=load()
let {w,prefs}=initial
const report=await resumeIsland(w,prefs,initial.at)
const audio=createAudio()
setupHud()
mountWitness()
const map=new Island($('#world'),mapInput)
const panels=new Panels(map.people)
// Only an explicit replacement can unlock writes after a failed read.
panels.recovery=initial.failed?{raw:initial.raw}:null
const roads=mountRoads(audio,()=>({era:w.era,reduce:prefs.reduce}),()=>{last=performance.now()})
let tool='observe',last=performance.now(),lastPaint=0,hiddenAt=null,lastSaved=Date.now()
let saveWarned=false
const slot=createSaveSlot(initial.raw,saveResult)
let blueprint={}
let preview=null,announcement,riverLook=false
function frameRiver(){
  // The same ford, under the falls, stays in frame through all ten ages.
  // Portrait devices otherwise show only the middle third of the valley.
  map.zoom=Math.max(1,Math.min(map.w/365,map.h/495)/map.base)
  map.x=1376
  map.y=map.w>map.h?387:410
  map.bound()
}
function riverButton(){
  $('.riverLook span').textContent=riverLook?'마을 보기':'강가 보기'
}
window.addEventListener('resize',()=>{if(preview&&riverLook)frameRiver()})
function visit(index){
  panels.close()
  if(!preview){
    persist()
    map.beginPreview();choose('observe')
    riverLook=false
    riverButton()
  }
  $('#toast').hidden=$('#eraArrival').hidden=$('.century').hidden=true
  map.preview=true
  const age=ERAS[index]
  preview={...w,era:index,time:0,rainUntil:0}
  $('#hud').classList.add('visiting')
  $('#period').textContent=String(index+1).padStart(2,'0')+' / 10'
  $('#demoName').textContent=age.name
  $('#demoTech').textContent=age.tech
  map.sync(preview,false)
  if(riverLook)frameRiver()
  loadPlate((index+1)%ERAS.length)
}
function leavePreview(){
  preview=null
  map.preview=false
  $('#hud').classList.remove('visiting')
  map.sync(w,false)
  map.restoreView(map.returnView);map.returnView=null
  render()
}
function eraChanged(){
  map.sync(w,false,true)
  const era=ERAS[w.era]
  if(['civ','eras'].includes(panels.current?.key))panels.close()
  if(!map.cinema&&!map.observing){
    const tracking=map.lot||map.people.has(map.focus)
    const box=$(tracking?'#eraArrival':'.century')
    $('.century').hidden=$('#eraArrival').hidden=true
    if(!tracking){
      map.center()
      box.querySelector('span').textContent=era.perks
      const stop=eraScene(w)
      box.querySelector('button')?.remove()
      if(stop){
        const visit=document.createElement('button')
        visit.dataset.act=stop.act
        visit.textContent=stop.label+' ›'
        box.append(visit)
      }
    }
    box.querySelector('small').textContent=tracking?era.tech:'새 시대의 시작  ·  '+era.tech
    box.querySelector('b').textContent=era.name
    box.hidden=false;clearTimeout(announcement)
    const finish=()=>{
      if(box.contains(document.activeElement)||box.querySelector('button:active'))announcement=setTimeout(finish,500)
      else box.hidden=true
    }
    announcement=setTimeout(finish,tracking?4500:6500)
    $('#toast').hidden=true
  }
  audio.play('upgrade')
  if(!map.lot&&!map.focus&&!map.reduce)map.fx.add('upgrade',794,458)
  persist()
}
function applyPrefs(){
  map.names=prefs.names;map.reduce=prefs.reduce
  audio.setMusic(prefs.music);audio.setSfx(prefs.sfx)
}
function saveResult(result){
  if(result==='conflict'&&!panels.recovery?.conflict){
    panels.recovery={conflict:true}
    if(panels.current?.key==='reset')show('settings',null,true)
    toast('다른 탭에 새 기록이 있습니다. 설정에서 이 섬을 보관하세요.',true)
  }else if(result==='unavailable'&&!saveWarned){
    toast('자동 저장을 사용할 수 없습니다. 설정에서 파일로 저장하세요.',true)
    saveWarned=true
  }else if(result==='saved')saveWarned=false
}
function mayReplace(){
  if(slot.state()==='conflict')saveResult('conflict')
  return !panels.recovery?.conflict
}
function persist(passive=false,closing=false){
  lastSaved=Date.now()
  if(panels.recovery||(passive&&prefs.paused&&!slot.active))return
  slot.write(pack(w,prefs),closing)
}
window.addEventListener('storage',event=>{
  if((event.key===null||event.key===SAVE_KEY)&&slot.state()==='conflict')saveResult('conflict')
})
function show(key,id,keep=false,site){
  showTip(w,null);panels.show(w,prefs,key,id,keep,site)
}
function refresh(){
  if(panels.current)show(panels.current.key,panels.current.id,true)
}
function render(){
  const stats=renderHud(w,prefs)
  const invite=$('.century:not([hidden]) button')
  if(invite&&!eraInviteValid(w,invite.dataset.act))invite.remove()
  panels.sync(w,stats)
  updateTracker()
}
function updateTracker(){
  const tracker=$('#tracker')
  const point=map.lot&&(map.lot.field?fieldPoint:homePoint)(w,map.lot.id)
  tracker.classList.toggle('edgeLot',!!point&&map.w/2+(point.x-map.x)*map.scale<map.w*.4)
  if(map.lot?.field)return trackField(tracker,map,w)
  if(map.lot)return trackHome(tracker,map,w)
  const a=map.people.get(map.focus)
  tracker.hidden=!a||!!map.observing
  if(!a||map.observing)return
  const p=a.p
  const guest=map.people.get(a.partner)?.p
  const visitor=w.people.find(q=>q.activity==='visit'&&q.visitId===p.id)
  const visiting=visitor?(map.people.get(visitor.id)?.action==='visit'?visitor.name+' · 곁을 지키는 중':visitor.name+' · 오는 중'):''
  const v=lifeView(w,p)
  const activity=v.admitted&&a.action==='walk'?a.activity:v.admitted?v.clinic+' · 입원 '+Math.ceil(p.admittedUntil-w.time)+'초 남음':p.stunnedUntil>w.time?'충격에서 회복 중':a.chat>0&&guest?
    (a.withFamily?'가족':'이웃')+' '+guest.name+' 님과 대화 중':careView(w,a,map.people)?.detail||a.activity||'마을을 둘러보는 중'
  const key=[p.id,p.name,p.age,activity,w.era,v.mood,Math.round(p.health),visiting].join(':')
  if(tracker.dataset.key===key)return
  tracker.dataset.key=key
  tracker.innerHTML=`<button class="watch" data-act="watch:${p.id}">${portrait(p,w.era)}<span><b>${esc(p.name)}</b> · ${p.age}세<small class="${v.admitted?'urgent':''}">${esc(activity)}</small><small class="watchMood">${esc(v.moodName)} · 건강 ${Math.round(p.health)}</small></span></button>
    <button class="watchClose" data-act="witness:${p.id}">${svg('eye')}가까이</button>
    <button data-act="stopWatch" aria-label="추적 해제">${svg('close')}</button>`
  if(visiting){
    const line=document.createElement('small')
    line.textContent='병문안 · '+visiting
    tracker.querySelector('.watch span').append(line)
  }
}
window.addEventListener('resize',()=>{if(map.lot)updateTracker()})
function choose(id){
  if(id!=='observe')map.lot=null
  tool=id
  map.active=POWERS.find(p=>p.id===id)||null
  map.el.classList.toggle('placing',!!map.active)
  document.querySelectorAll('.power').forEach(el=>el.setAttribute('aria-pressed',el.dataset.act==='tool:'+id))
  showTip(w,id,false)
}
function resetView(){
  blueprint={}
  $('.century').hidden=$('#eraArrival').hidden=true
  map.people.clear();map.center();map.sync(w,false)
  map.fx.all=[];map.fx.marks=[]
  panels.close();choose('observe');applyPrefs();render()
}
resetView()
if(report)show('offline',report)
if(initial.failed)toast('기존 기록 보호를 위해 자동 저장을 멈췄습니다. 설정에서 복구하세요.',true)
if(!initial.failed&&(initial.raw===null||report))persist()
if(location.hash==='#eunwoo')roads.open()
if(location.hash==='#mir')roads.open('mir')
if(location.hash==='#ian')roads.open('ian')
function outcome(result){
  toast(result.message,!result.ok)
  if(w.era!==map.era)eraChanged()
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
  const source=single?person?.id:id==='rain'&&map.observing?map.focus:null
  const result=cast(w,id,source,targets.map(a=>a.id),blueprint)
  if(!result.ok)return outcome(result)
  if(id==='life'){map.spawn(getPerson(w,result.personId),{x,y});blueprint={}}
  if(id==='bolt'&&person){person.strike=.48;person.scared=6}
  if(id==='meteor'||id==='fire')for(const a of targets)a.scared=7
  if(id==='rain')map.fx.marks=[]
  map.fx.add(id,x,y,spec.radius);audio.play(id)
  map.sync(w)
  if(id==='bolt'&&person&&map.people.has(person.id))map.follow(person.id)
  if(id==='life')map.follow(result.personId)
  if(single||id==='meteor'||id==='life')choose('observe')
  return outcome(result)
}
function mapInput(pt,a,mode,landing){
  if(panels.current||map.cinema||preview)return
  if(map.observing){
    if(a){
      if(map.focus===a.id)show('person',a.id)
      else look(map,w,a.id,false)
    }
    return
  }
  if(mode==='drop'){
    if(!map.people.has(a.id))return
    if(a.p.admittedUntil>w.time){toast('입원 중인 주민은 안정을 취해야 합니다.');return}
    a.shiftX=a.shiftY=0
    a.x=landing.x;a.y=landing.y;a.to=null;a.node=landing.node;a.wait=2;a.scared=2
    a.chat=0;a.action='idle';a.visit=null;a.activity='갑자기 옮겨져 놀란 상태'
    a.p.happiness=Math.max(0,a.p.happiness-4)
    map.fx.float(a.x,a.y-50,'행복 −4','#ffbb9c')
    audio.play('click')
    persist();return
  }
  if(tool!=='observe'){usePower(tool,pt,a);return}
  audio.play('click')
  if(a){show('person',a.id);return}
  const station=workshop(w)
  if(station&&Math.abs(pt.x-station.x)<42&&pt.y>station.y-54&&pt.y<station.y+10){show('eras');return}
  const lot=lotAt(w,pt.x,pt.y,map.start?.viewed)
  if(lot?.home){
    show('home',lot.home.id,false,lot.type)
    return
  }
  const site=structure(pt.x,pt.y,w)
  if(site){
    show('civ')
    const el=$('#u-'+site)
    if(el){el.classList.add('pulse');el.scrollIntoView({block:'nearest'})}
    return
  }
  if(Math.hypot(pt.x-790,pt.y-443)<73){
    show('resources');return
  }
  toast('주민을 눌러 살펴보거나 아래에서 권능을 골라 보세요.')
}
function download(raw=pack(w,prefs),name='에테르-섬-'+getStats(w).year+'년.json'){
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}))
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
}
function cinema(){
  map.lot=null
  map.cinema=!map.cinema
  map.focus=null
  map.tour=map.cinema&&!prefs.reduce
  map.tourStart=map.ambient
  map.hover=null
  choose('observe')
  $('#hud').classList.toggle('cinematic',map.cinema)
  $('#toast').hidden=true
  if(!map.cinema)map.center()
}
function doAction(act){
  if(roads.active()||readingLines())return
  if(['roads','mir','ian','tales'].includes(act)){
    if(!preview&&!map.cinema&&!panels.current&&!seeingFates()){
      audio.unlock()
      roads.open(act==='roads'?'eunwoo':act)
    }
    return
  }
  const [a,key,value,expected]=act.split(':')
  if(!['pause','speed','zoomIn','zoomOut'].includes(a))$('.century').hidden=true
  audio.unlock()
  const deciding=a==='answer'&&panels.current?.key==='timber'&&map.focus===+value
  const watchedPrayer=a==='answer'&&panels.current?.key==='petition'&&map.observing
  const resumeHere=a==='homeBuild'&&expected!==undefined&&map.observing&&panels.current?.key==='home'&&
    +panels.current.id===+value&&panels.current.from
  if(map.observing&&!deciding&&!watchedPrayer&&!resumeHere&&['tool','locate','plot','fieldOrder','homeBuild','doLife','follow','preview','direct','startTour','cinema','center','answer','restart','legacy','build'].includes(a)){
    map.leave();narrate(map,w,performance.now());updateTracker()
  }
  if(!['direct','build'].includes(a))audio.play('click')
  switch(a){
    case 'home':{
      if(panels.current?.key==='home'&&panels.current.site){
        const selected=w.homes[+key-1]
        if(!selected||selected.id===+panels.current.id)return
        if(map.lot?.id===+panels.current.id){
          if(map.lot.field)map.visitField(w,selected)
          else map.visitHome(w,selected)
          updateTracker()
        }
        panels.current.id=+key
        panels.sync(w,getStats(w))
        return
      }
      choose('observe')
      const site=map.lot?.id===+key?(map.lot.field?'field':'home'):undefined
      show('home',+key,false,site)
      if(value&&map.observing&&getPerson(w,+value)?.homeId===+key){
        panels.current.from=+value
        panels.sync(w,getStats(w))
      }
      return
    }
    case 'story':{
      if(+key!==+value&&getPerson(w,+key)&&getPerson(w,+value)){
        $('#toast').hidden=true
        show('story',[+key,+value])
      }
      return
    }
    case 'pair':{
      if(!map.people.has(+key)||!map.people.has(+value)){refresh();return}
      panels.close();choose('observe')
      look(map,w,+key,false)
      map.observing.duo=[+key,+value]
      updateTracker()
      return
    }
    case 'readLines':{
      if(map.observing&&!panels.current&&!seeingFates()&&openLines(map,id=>{
        if(map.people.has(id)){look(map,w,id,false);updateTracker()}
      },()=>{last=performance.now()}))audio.sing(null)
      return
    }
    case 'foresight':{
      if(!map.observing)return
      showFates(w,map.focus)
      audio.sing(null)
      return
    }
    case 'dismissFates':dismissFates();return
    case 'enact':{
      if(!seeingFates()||map.focus!==+value||!['bless','bolt'].includes(key))return
      const target=map.people.get(+value)
      dismissFates()
      if(!target)return
      const duo=map.observing?.duo
      const lines=map.observing?.lines
      map.leave()
      if(usePower(key,target,target)){
        if(map.people.has(target.id)){
          look(map,w,target.id,false)
          if(lines)map.observing.lines=lines
          if(duo)map.observing.duo=duo
        }
        else if(getPerson(w,target.id)?.diedAt!=null){
          $('#toast').hidden=true
          show('person',target.id)
        }
      }
      narrate(map,w,performance.now())
      updateTracker()
      return
    }
    case 'witness':{
      panels.close();choose('observe')
      if(!w.people.length){toast('마을에 주민이 없습니다.');return}
      look(map,w,+key||null,!key)
      updateTracker()
      return
    }
    case 'depart':map.leave();updateTracker();return
    case 'autoview':{
      if(map.observing)look(map,w,map.observing.auto?map.focus:null,!map.observing.auto)
      return
    }
    case 'neighbor':{
      if(!map.observing||!w.people.length)return
      const duo=map.observing.duo
      if(duo&&duo.every(id=>map.people.has(id))){
        look(map,w,duo.find(id=>id!==map.focus),false)
        map.observing.duo=duo
        return
      }
      const i=w.people.findIndex(p=>p.id===map.focus)
      look(map,w,w.people[(i+Number(key)+w.people.length)%w.people.length].id,false)
      return
    }
    case 'mood':{
      const result=setMood(w,+key,value)
      if(!result.ok){toast(result.message,true);return}
      $('#toast').hidden=true
      render();persist()
      return
    }
    case 'doLife':{
      const other=value==='court'&&$('#crush')?Number($('#crush').value):null
      const result=orderLife(w,+key,value,other)
      if(outcome(result)){
        panels.close();choose('observe')
        if(getPerson(w,+key)?.age<3)look(map,w,+key,false)
        else if(value==='farm'&&w.era)map.visitField(w,w.homes[getPerson(w,+key).homeId-1],+key)
        else{map.follow(+key);map.changeZoom(1.16)}
        updateTracker()
        if(prefs.paused)toast(result.message+' · 시간 정지 중',false,true)
      }else refresh()
      return
    }
    case 'sowRain':{
      if(panels.current||seeingFates())return
      const target=rainTarget(w,map,act)
      if(target)usePower('rain',target)
      return
    }
    case 'rainPeer':{
      if(!map.observing||panels.current||seeingFates()||map.focus!==+key)return
      const other=rainPeer(w,map.people.get(+key)?.p)
      if(other&&other.id===+value)look(map,w,other.id,false)
      return
    }
    case 'plotRain':{
      if(!map.lot?.field||map.lot.id!==+key||w.rainUntil>w.time)return
      const h=w.homes[+key-1]
      if(!h||!['green','seed'].includes(h.plot.stage))return
      usePower('rain',fieldPoint(w,h.id))
      return
    }
    case 'plot':case 'fieldOrder':{
      const order=a==='fieldOrder'
      const h=w.homes[+(order?value:key)-1]
      if(!h||!w.era)return
      const worker=order?+key:undefined
      if(order){
        const plan=fieldPlan(w,h,worker)
        if(plan.task!==expected||plan.worker?.id!==worker){
          toast('밭의 상황이 바뀌었습니다.');render();return
        }
        if(!outcome(orderLife(w,worker,'farm')))return
        if(prefs.paused)toast('시간을 재생하면 밭으로 출발합니다.',false,true)
      }
      panels.close();choose('observe')
      map.visitField(w,h,worker)
      updateTracker()
      return
    }
    case 'homeBuild':case 'locate':{
      const home=w.homes[+(a==='homeBuild'?value:key)-1]
      if(!home)return
      if(a==='homeBuild'){
        const p=getPerson(w,+key)
        if(!p||p.homeId!==home.id||p.diedAt!=null||p.ordered||
          w.people.some(q=>q.homeId===home.id&&q.activity==='build')||
          (expected!==undefined&&(home.level!==+expected||home.progress<.98))){
          toast('집을 지을 주민이 바뀌었습니다.');refresh();return
        }
        if(!outcome(orderLife(w,p.id,'build'))){refresh();return}
        if(prefs.paused)toast('시간을 재생하면 집 짓기를 시작합니다.',false,true)
      }
      panels.close();choose('observe')
      if(resumeHere){
        if(map.focus!==+key)look(map,w,+key)
        map.observing.auto=false
        updateTracker()
        return
      }
      map.visitHome(w,home)
      updateTracker()
      return
    }
    case 'lead':{
      const section=$('[data-project="'+key+'"]')
      if(section){selectLead(section,+value);updateProject(w,section)}
      return
    }
    case 'research':{
      const section=$('[data-project="'+key+'"]')
      const choice=selectedLead(section)
      const result=choice?research(w,+key,+choice.uid,choice.token):research(w,+key)
      if(result.ok&&map.era===w.era)audio.play('upgrade')
      const site=workshop(w)
      if(result.ok&&site&&+key===w.era)map.fx.float(site.x,site.y-35,'새 도구','#ffe2a7')
      if(!result.ok&&choice)refresh()
      if(result.ok&&choice){
        const leader=map.people.get(+choice.uid)
        if(leader)map.fx.float(leader.x,leader.y-53,leader.p.name+' · '+result.lead.label,'#ffdc93')
      }
      outcome(result)
      if(result.ok&&result.lead?.treatment){
        const id=result.lead.targetId
        panels.close();choose('observe');look(map,w,id,false);updateTracker()
        toast(result.lead.name+' · '+getPerson(w,id).name+'의 병상으로 가는 중'+(prefs.paused?' · 시간 정지 중':''),false,prefs.paused)
      }
      return
    }
    case 'preview':visit(+key);return
    case 'riverLook':
      if(preview){
        riverLook=!riverLook
        if(riverLook)frameRiver()
        else map.center()
        riverButton()
      }
      return
    case 'nextAge':visit((preview.era+1)%ERAS.length);return
    case 'previousAge':visit((preview.era+ERAS.length-1)%ERAS.length);return
    case 'leavePreview':leavePreview();return
    case 'legacy':{
      const old=loadLegacy()
      if(!old||!confirm('현재 세계를 예전 중세 마을로 바꿀까요? 지금의 세계를 남기려면 먼저 설정에서 파일로 저장하세요. 중세 원본은 그대로 유지됩니다.'))return
      if(!mayReplace())return
      w=old.w;prefs=old.prefs;panels.recovery=null;resetView();toast('중세 마을을 불러왔습니다.');break
    }
    case 'tool':choose(tool===key?'observe':key);return
    case 'close':panels.close();showTip(w,tool,false);return
    case 'design':show('design',blueprint);return
    case 'cinema':cinema();return
    case 'startTour':panels.close();cinema();return
    case 'join':window.open('/join','_blank','noopener');return
    case 'offlineInstall':saveOffline();return
    case 'installGame':installGame();return
    case 'back':panels.back(w,prefs);return
    case 'pause':prefs.paused=!prefs.paused;break
    case 'speed':prefs.speed=+key;prefs.paused=false;break
    case 'center':map.center();return
    case 'zoomIn':map.changeZoom(1.25);return
    case 'zoomOut':
      if(map.observing){map.changeZoom(.8);return}
      if(map.zoom<=1){
        show('overview');map.overview($('#overview'));return
      }
      map.changeZoom(.8);return
    case 'hear':{
      if(panels.current||pendingPrayer(w)?.person.id!==+key)return
      show('petition',+key)
      return
    }
    case 'timber':{
      const p=getPerson(w,+key)
      if(timberPrayer(w,p))show('timber',p.id)
      else if(p)show('person',p.id)
      return
    }
    case 'answer':{
      const result=answerPrayer(w,+value,key)
      if(outcome(result)){
        const a=map.people.get(+value),id=key==='grant'?'bless':'trial'
        panels.close()
        if(a){
          if(prayerReply(w,a.p)){
            choose('observe')
            if(!deciding)look(map,w,a.id,!!watchedPrayer?.auto)
            else map.observing.auto=false
            updateTracker()
          }else if($('.century').hidden)map.go(a.x,a.y-30)
          if(!prefs.reduce)map.fx.add(id,a.x,a.y)
        }
        if(id==='bless')audio.play(id)
      }else refresh()
      return
    }
    case 'law':if(outcome(setLaw(w,key,value)))refresh();return
    case 'build':
      if(outcome(upgrade(w,key))){
        panels.close();audio.play('upgrade');map.build(key)
      }
      return
    case 'residentMind':toggleBrain();refresh();break
    case 'toggle':prefs[key]=!prefs[key];applyPrefs();refresh();break
    case 'members':show('people',key,true);$('.content').scrollTop=0;return
    case 'career':{
      show('person',+key)
      const job=$('[data-edit="job"]')
      if(job){job.focus({preventScroll:true});job.scrollIntoView({block:'center'})}
      return
    }
    case 'watch':case 'person':show('person',+key);return
    case 'family':{
      show('person',+key)
      const heading=$('#familyTitle')
      if(heading){
        heading.tabIndex=-1
        heading.focus({preventScroll:true})
        heading.scrollIntoView({block:'start'})
      }
      return
    }
    case 'follow':panels.close();map.follow(+key);updateTracker();return
    case 'stopWatch':map.focus=null;map.lot=null;updateTracker();return
    case 'direct':{
      const person=map.people.get(+value)
      if(!person){refresh();return}
      if(usePower(key,person,person)){
        panels.close();map.go(person.x,person.y-40)
      }
      return
    }
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('이 환경에서는 전체 화면을 지원하지 않습니다.'));return
    case 'restart':
      if(!mayReplace())return
      w=createWorld();prefs={...defaults,music:prefs.music,sfx:prefs.sfx};panels.recovery=null;resetView();toast('새로운 섬에 첫 주민들이 도착했습니다.');break
    case 'reloadLatest':{
      if(!panels.recovery?.conflict||!confirm('이 탭의 진행을 닫고 다른 탭에서 저장한 최신 섬을 열까요?'))return
      const latest=load()
      if(latest.failed||latest.raw===null){
        toast('최신 기록을 열지 못했습니다. 이 탭의 섬을 먼저 파일로 보관하세요.',true)
        return
      }
      const info=catchUp(latest.w,latest.prefs,latest.at)
      slot.reset(latest.raw)
      panels.recovery=null
      w=latest.w;prefs=latest.prefs;hiddenAt=null;lastSaved=Date.now();last=performance.now()
      resetView()
      if(info)show('offline',info)
      else toast('최신 섬을 열었습니다.')
      return
    }
    case 'rescue':
      if(typeof panels.recovery?.raw==='string')download(panels.recovery.raw,'에테르-섬-복구용-원본.json')
      return
    case 'import':$('#restore').click();return
    case 'export':download();return
    default:
      choose('observe');show(a,key);return
  }
  if(!prefs.paused&&$('#toast[data-until-play]'))$('#toast').hidden=true
  render();persist()
}
// A touch can synthesize mouse events after a pointerup has opened a panel.
// Keep that first tap from also activating the newly revealed control.
let worldTap=false,keyboardNavigation=false
document.addEventListener('pointerdown',e=>{
  keyboardNavigation=false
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
  if(el.id==='chooseStory'&&panels.current?.key==='story'){
    const [primary]=panels.current.id
    if(+el.value!==primary&&getPerson(w,+el.value)){
      show('story',[primary,+el.value],true)
      $('.content').scrollTop=0
      $('#chooseStory')?.focus({preventScroll:true})
    }
    return
  }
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
      if(!mayReplace())return
      if(!confirm(panels.recovery?'읽지 못한 기존 기록을 이 저장 파일로 교체하고 자동 저장을 다시 켤까요?':'현재 세계를 저장 파일의 세계로 바꿀까요?'))return
      if(!mayReplace())return
      w=data.w;prefs=data.prefs;panels.recovery=null;resetView();persist()
      if(!saveWarned)toast('저장한 세계를 불러왔습니다.')
    }catch{toast('올바른 에테르 섬 저장 파일을 골라 주세요.',true)}
    finally{el.value=''}
  }
})
document.addEventListener('keydown',e=>{
  if(e.key==='Tab')keyboardNavigation=true
  if(seeingFates()||readingLines()||roads.active())return
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  if(preview){
    if(e.key==='Escape')leavePreview()
    if(e.key==='ArrowRight')doAction('nextAge')
    if(e.key==='ArrowLeft')doAction('previousAge')
    return
  }
  if(!panels.current&&(e.code==='KeyH'||map.cinema&&e.key==='Escape')){doAction('cinema');return}
  if(map.cinema&&e.code!=='Space')return
  if(!panels.current&&!map.cinema){
    if(e.code==='KeyP'&&(!map.observing||document.querySelector('#witness .watchPrayer[data-act]')?.getClientRects().length)){
      e.preventDefault()
      const prayer=pendingPrayer(w)
      if(prayer)doAction('hear:'+prayer.person.id)
      else toast('지금은 기다리는 기도가 없어요.')
      return
    }
    if(map.observing&&e.code==='KeyR'){
      e.preventDefault();doAction('readLines');return
    }
    if(e.code==='KeyC'||(map.observing&&e.key==='Escape')){
      e.preventDefault();doAction(map.observing?'depart':'witness');return
    }
    if(map.observing&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();doAction(e.key==='ArrowRight'?'neighbor:1':'neighbor:-1');return
    }
  }
  if(e.key==='Escape'){
    e.preventDefault()
    if(panels.current){panels.close();showTip(w,tool,false)}
    else{choose('observe');map.focus=null;map.lot=null}
    return
  }
  if(panels.current){
    if(e.target.matches?.('.homeChoices button')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
      e.preventDefault()
      const group=e.target.parentElement
      const next=e.key==='Home'?group.firstElementChild:e.key==='End'?group.lastElementChild:
        e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling
      if(next){next.focus({preventScroll:true});doAction(next.dataset.act)}
      return
    }
    if(e.key==='Enter'&&e.target.tagName==='INPUT')e.target.blur()
    if(e.key==='Tab'){
      const focus=[...panels.el.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled)')].filter(b=>b.tabIndex>=0&&b.getClientRects().length)
      if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus.at(-1)?.focus()}
      else if(!e.shiftKey&&document.activeElement===focus.at(-1)){e.preventDefault();focus[0]?.focus()}
    }
    return
  }
  if(e.code==='Space'){
    if(keyboardNavigation&&e.target.matches?.('button'))return
    e.preventDefault();doAction('pause')
  }
  if(+e.key>=1&&+e.key<=tools.length)doAction('tool:'+tools[+e.key-1].id)
  if(e.key==='+'||e.key==='=')doAction('zoomIn')
  if(e.key==='-')doAction('zoomOut')
  if(e.key==='0')doAction('center')
  if(e.key==='?')doAction('help')
})
const readingPrayer=()=>panels.current?.key==='timber'||panels.current?.key==='petition'
document.addEventListener('visibilitychange',()=>{
  if(roads.active()){
    hiddenAt=null
    if(document.hidden){audio.sing(null);persist(true,true)}
    last=performance.now()
    return
  }
  if(document.hidden){hiddenAt=Date.now();persist(true,true);return}
  if(hiddenAt){
    if(preview)leavePreview()
    const info=seeingFates()||readingLines()||readingPrayer()?null:catchUp(w,prefs,hiddenAt)
    hiddenAt=null;map.sync(w,false,true)
    if(info){panels.close();show('offline',info)}
    render();persist(true)
  }
  last=performance.now()
})
window.addEventListener('pagehide',()=>{if(!hiddenAt)persist(true,true)})
// A paused landscape is still. Let gestures, zoom, effects, portrait loading
// and camera easing run at normal speed before cutting background redraws.
let awakeUntil=performance.now()+1200
function wake(){awakeUntil=performance.now()+1200}
for(const type of ['pointerdown','pointermove','pointerup','click','wheel','keydown','scroll','resize','visibilitychange']){
  window.addEventListener(type,wake,{passive:true,capture:true})
}
function loop(now){
  requestAnimationFrame(loop)
  if(document.hidden)return
  const idle=prefs.paused&&now>awakeUntil&&!map.tour&&!map.cinema&&!map.held&&!map.transition&&!map.fx.all.length&&!preview&&!roads.active()
  if(now-lastPaint<1000/(idle?6:panels.current?20:60)-.7)return
  lastPaint=now
  const dt=Math.max(0,Math.min((now-last)/1000,8))
  last=now
  if(seeingFates()||readingLines())return
  if(roads.active()){roads.frame(dt,now);return}
  if(preview){
    audio.sing(null)
    map.paint(preview,Math.min(.14,dt),dt)
    return
  }
  // Give the player time to read both outcomes, without changing speed.
  const sec=prefs.paused||readingPrayer()?0:dt*prefs.speed
  const before=Math.floor(w.time),era=w.era,count=w.people.length,prayer=pendingPrayer(w)?.person.id
  if(sec){
    think(w,now)
    advance(w,sec,map.people)
  }
  if(Math.floor(w.time)!==before){
    if(w.era!==era)eraChanged()
    else map.sync(w)
    if(ERAS[era+1]&&getStats(w).progress>.88)loadPlate(era+1)
    const nextPrayer=pendingPrayer(w)?.person.id
    if(count!==w.people.length||prayer!==nextPrayer){
      if(panels.current?.key==='person'&&(getPerson(w,+panels.current.id)?.diedAt!=null||
        (prayer!==nextPrayer&&[prayer,nextPrayer].includes(+panels.current.id)))&&document.activeElement?.tagName!=='INPUT')refresh()
      if(panels.current?.key==='people'&&!$('#search')?.value&&document.activeElement!==$('#search'))refresh()
    }
    render()
  }
  if(Date.now()-lastSaved>=8000)persist(true)
  if(!panels.current)direct(map,w)
  if((!!(map.focus||map.lot)&&!map.observing)===$('#tracker').hidden)updateTracker()
  map.paint(w,Math.min(.14,dt),sec,prefs.speed)
  // Drawing resolves the route, even for a newly issued order on pause.
  // Refresh on departure / arrival instead of waiting for the next game second.
  if(map.lot?.builderId&&map.lot.approaching!==(map.people.get(map.lot.builderId)?.action==='walk'))updateTracker()
  narrate(map,w,now,!panels.current)
  if(panels.current)paintPortraits(panels.el,map,w,now)
  else if(!$('#tracker').hidden)paintPortraits($('#tracker'),map,w,now)
  let singer
  if(sec)for(const a of map.people.values()){
    if(a.action!=='sing'||a.p.activity!=='sing')continue
    const near=Math.abs(a.x-map.x)*map.scale<map.w*.55&&Math.abs(a.y-map.y)*map.scale<map.h*.55
    if(a.p.ordered||map.focus===a.p.id){singer=a.p;break}
    if(!singer&&near)singer=a.p
  }
  audio.sing(singer?singer.id+'/'+singer.activityStart:null,singer?.ordered||singer?.id===map.focus)
}
detectBrain(()=>{if(!panels.recovery)toast('주민들이 직접 생각하고 대화합니다 · 로컬 AI')})
requestAnimationFrame(loop)
