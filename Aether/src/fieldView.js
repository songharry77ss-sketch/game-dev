import {lifeView,fieldWork,powerCost,getPerson} from './sim.js'
import {fieldPoint,fieldImage} from './settlement.js'
import {esc,svg} from './hud.js'
import {portrait} from './portraits.js'
import {harvestPair} from './bonds.js'
import './fieldView.css'

const jobs={sow:'씨 뿌리기',tend:'물 주기',harvest:'수확하기'}
const requestLabel=(task,name)=>jobs[task]+' · '+name+'에게 부탁'
const picture='<canvas class="crop" width="200" height="126" aria-hidden="true"></canvas>'
const workFor=h=>h.plot.stage==='ripe'?'harvest':['green','seed'].includes(h.plot.stage)?'tend':'sow'
export function fieldStage(h){
  const task=workFor(h)
  const pct=Math.min(99,Math.floor(h.plot.progress*100))
  return task==='sow'?'빈 밭':task==='harvest'?'수확 가능':(h.plot.stage==='seed'?'새싹':'성장')+' '+pct+'%'
}
export function fieldPlan(w,h,preferred){
  const people=w.people.filter(p=>p.homeId===h.id)
  const task=workFor(h)
  const active=people.find(p=>fieldWork(w,p)===task)
  const other=people.find(p=>fieldWork(w,p)&&p.activity!=='forage')
  const ready=p=>p&&p.age>=16&&!p.ordered&&!p.talkId&&!p.companionId&&!p.treatId&&!p.visitId&&
    !(p.admittedUntil>w.time||p.stunnedUntil>w.time)&&!fieldWork(w,p)&&p.activity!=='build'&&!lifeView(w,p).childId
  const fav=people.find(p=>p.id===preferred)
  const worker=active?null:ready(fav)?fav:people.find(p=>p.job==='farmer'&&ready(p))||people.find(ready)
  const current=active||other
  const rain=Math.max(0,Math.ceil(w.rainUntil-w.time))
  const stage=fieldStage(h)
  const remaining=current&&Math.max(1,Math.ceil(current.activityUntil-w.time))
  const action=worker?'fieldOrder:'+worker.id+':'+h.id+':'+task:''
  const status=current?current.name+' · '+(fieldWork(w,current)==='paused'?'회복 중':(jobs[fieldWork(w,current)]||lifeView(w,current).label)+' '+remaining+'초'):''
  const gain=w.logs.find(l=>l.homeId===h.id&&l.type==='harvest'&&Number.isSafeInteger(l.food))
  return {worker,action,task,stage,rain,status,gain,current}
}

export function fieldSection(w,h,from){
  if(!w.era)return ''
  const {worker,action,task,stage,status,gain,rain}=fieldPlan(w,h,from)
  const last=gain?getPerson(w,gain.personId)?.name:''
  const pair=harvestPair(w,gain)
  const note=task==='sow'&&gain&&!pair?'지난 수확 · '+(last?last+' · ':'')+'식량 +'+gain.food:
    task==='tend'?(rain?'단비로 성장 속도 1.75배':'단비를 내리면 더 빨리 자라요.'):''
  const story=pair?'<button class="harvestPair" data-act="story:'+pair.sower.id+':'+pair.reaper.id+'">'+
    portrait(pair.sower)+portrait(pair.reaper)+'<span><b>'+gain.year+'년 '+esc(gain.season)+' · 식량 +'+gain.food+'</b>'+
    '<small>'+esc(pair.sower.name)+' 파종 → '+esc(pair.reaper.name)+' 수확</small></span>'+svg('chev')+'</button>':''
  return '<section class="fieldWork" aria-label="가족의 밭">'+
    '<button class="plotLink" data-act="plot:'+h.id+'">'+picture+'<span><b>가족의 밭 · '+stage+'</b>'+
      (status?'<small>'+esc(status)+'</small>':'')+(note?'<small>'+esc(note)+'</small>':'')+'</span><em>밭 보기</em>'+svg('chev')+'</button>'+
    (worker?'<button class="action plantOrder" data-act="'+action+'">'+svg('farm')+esc(requestLabel(task,worker.name))+'</button>':'')+
    story+'</section>'
}

export function paintField(el,w,h){
  const canvas=el.querySelector('.crop')
  if(!canvas)return
  const image=fieldImage(h,fieldPoint(w,h.id).i,w.era)
  if(canvas.last===image)return
  const c=canvas.getContext('2d')
  c.clearRect(0,0,canvas.width,canvas.height)
  c.drawImage(image,0,image.height*.132,image.width,image.height*.852,0,0,200,126)
  canvas.last=image
}

export function trackField(el,map,w){
  const view=map.lot,h=w.homes[view.id-1]
  const {worker,action,task,stage,status,gain,rain}=fieldPlan(w,h,view.worker)
  const justPicked=gain&&gain.time>view.since&&gain.time+7>w.time
  if(justPicked&&gain.time!==view.picked){
    view.picked=gain.time
    const pt=fieldPoint(w,h.id)
    if(!map.reduce)map.fx.float(pt.x,pt.y-18,'식량 +'+gain.food,'#ffed9f')
  }
  const key='field/'+h.id
  el.hidden=false
  if(el.dataset.key!==key){
    el.dataset.key=key
    el.innerHTML='<button class="watch fieldWatch" data-act="home:'+h.id+'">'+picture+
      '<span><b></b><small></small><small class="weather"></small></span></button>'+
      '<button class="fieldNext" hidden></button>'+
      '<button data-act="stopWatch" aria-label="밭 표시 닫기">'+svg('close')+'</button>'
  }
  paintField(el,w,h)
  const offer=task==='tend'&&!rain
  const label=justPicked?'수확 · 식량 +'+gain.food:stage
  const pair=justPicked&&harvestPair(w,gain)
  const note=pair?pair.sower.name+' → '+pair.reaper.name:justPicked?(getPerson(w,gain.personId)?.name||'식구')+'의 수확':status||
    (worker?worker.name+' · '+jobs[task]:'일손을 기다리는 중')
  const weather=task==='tend'&&rain?'단비 '+rain+'초 · 성장 ×1.75':''
  const nodes=el.querySelectorAll('.fieldWatch span>*')
  for(const [i,value] of [label,note,weather].entries()){
    if(nodes[i].textContent!==value)nodes[i].textContent=value
  }
  const button=el.querySelector('.fieldNext')
  const cmd=offer?'plotRain:'+h.id:action
  if(button.dataset.act!==cmd){
    // A tap released as the crop ripens cannot buy a different action.
    const next=document.createElement('button')
    next.className='fieldNext'
    next.dataset.act=cmd
    next.hidden=!cmd
    if(offer){
      const price=powerCost(w,'rain')
      next.innerHTML='단비<small>신앙 −'+price+'</small>'
      next.title='45초간 밭 성장 속도 1.75배 · 신앙 −'+price
    }else if(worker){
      next.textContent=jobs[task]
      next.title=requestLabel(task,worker.name)
    }
    button.replaceWith(next)
  }
}
