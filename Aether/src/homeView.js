import {lifeView} from './sim.js'
import {homePoint,homeImage,fieldPoint} from './settlement.js'
import {portrait} from './portraits.js'
import {esc,svg} from './hud.js'
import {fieldSection,paintField,fieldStage} from './fieldView.js'
import './homeView.css'

const percent=n=>Math.round(Math.max(0,Math.min(1,n))*100)
const buildTime=(w,p)=>Math.max(0,Math.ceil(p.activityUntil-w.time))
const thumb='<canvas class="homeThumb" width="320" height="288" aria-hidden="true"></canvas>'
const workButton=(name,key)=>'<button class="action primary" data-act="'+key+'">'+esc(name)+'</button>'

function paintHouse(el,w,home){
  const canvas=el.querySelector('.homeThumb')
  const image=homeImage(w.era,home,homePoint(w,home.id).i)
  if(canvas.last===image)return
  const c=canvas.getContext('2d')
  c.clearRect(0,0,canvas.width,canvas.height)
  c.drawImage(image,0,0)
  canvas.last=image
}
function household(w,h,from){
  const members=w.people.filter(p=>p.homeId===h.id)
  const leader=members.find(p=>p.id===from)
  const builders=members.filter(p=>p.activity==='build'&&h.level<5)
  const onDuty=builders.filter(p=>!(p.stunnedUntil>w.time)).sort((a,b)=>a.activityUntil-b.activityUntil)
  const builder=onDuty[0]||builders[0]
  const free=p=>p.age>=16&&!p.ordered&&!p.companionId&&!p.talkId&&!p.visitId&&!p.treatId&&
    !(p.admittedUntil>w.time||p.stunnedUntil>w.time)&&!lifeView(w,p).childId
  const candidate=leader&&free(leader)?leader:members.find(free)
  const cost=members.length?lifeView(w,members[0]).buildCost:0
  const built=h.level>=5
  const phase=built?'최고 단계':h.progress>=.98?'마무리':h.level?'증축':'새집'
  const progress=built?'':phase+' '+percent(h.progress)+'%'
  const stage=built?'5단계 · 최고 단계':h.level?h.level+'단계 완공':'집터'
  const actor=builder?builder.name+(onDuty.length>1?' 외 '+(onDuty.length-1)+'명':''):''
  const active=builder?(onDuty.length?actor+' · '+buildTime(w,builder)+'초 남음':actor+' · 회복 중'):''
  return {members,builder,candidate,cost,stage,active,built,progress}
}

// A block can split or merge on a new age. Resolve it from the selected
// household each time so a new neighbour never inherits the active button.
function neighbours(w,h,site){
  if(!site)return ''
  const field=site==='field'&&w.era>0
  const point=field?fieldPoint:homePoint
  const lot=point(w,h.id).i
  const homes=w.homes.filter(b=>point(w,b.id).i===lot)
  if(homes.length<2)return ''
  const title=field?'이 밭을 나눠 쓰는 집':'같은 터의 집'
  const position=homes.indexOf(h)+1
  return '<div class="homeInfo" role="group" aria-label="'+title+'">'+
    '<div>'+title+'　'+position+' / '+homes.length+
      (homes.length>2?'<span class="choiceHint">좌우로 넘겨 보기</span>':'')+'</div><div class="homeChoices">'+homes.map(b=>{
      const state=field?fieldStage(b):b.level?b.level+'단계 완공':'집터'
      return '<button data-act="home:'+b.id+'" aria-pressed="'+(b.id===h.id)+'"><b>'+esc(b.name)+'</b><span>'+state+'</span></button>'
    }).join('')+'</div></div>'
}

function markup(w,h,from,site){
  const {members,candidate,cost,stage,active,built,progress}=household(w,h,from)
  let action=''
  if(members.length&&!built){
    if(active)action=''
    else if(w.wood<cost)action='<small>목재가 '+Math.ceil(cost-w.wood)+' 더 필요해요.</small>'
    else if(candidate){
      const finish=h.progress>=.98
      const name=finish?'마저 짓기':h.level?'증축하기':'집 짓기'
      action=workButton(name+' · '+candidate.name+'에게 부탁','homeBuild:'+candidate.id+':'+h.id+(finish?':'+h.level:''))
    }
    else action='<small>지금은 집을 지을 사람이 없어요.</small>'
  }
  return neighbours(w,h,site)+'<div class="profile homeHead">'+thumb+'<div><b>'+esc(h.name)+'</b><small>'+stage+' · 거주 '+members.length+'명</small></div>'+
    '<button class="action tiny" data-act="locate:'+h.id+'">집터 보기</button></div>'+
    (members.length&&!built?'<div class="homeWork"><div class="lifeRow"><b>'+progress+'</b><small>완공 시 목재 −'+cost+'</small></div>'+
      '<progress max="100" value="'+percent(h.progress)+'" aria-label="건축 진행률"></progress>'+
      (active?'<div class="homeActive">'+esc(active)+'</div>':'')+action+'</div>':'')+
    fieldSection(w,h,from)+
    (members.length?'<h3>함께 사는 사람들</h3>':'<p>새로 이사 올 주민을 기다리고 있습니다.</p>')+
    members.map(p=>{
      const v=lifeView(w,p)
      return '<button class="member" data-act="person:'+p.id+'">'+portrait(p)+'<span><b>'+esc(p.name)+'</b><small>'+p.age+'세 · '+esc(v.label)+'</small></span><em>'+esc(v.moodName)+'</em>'+svg('chev')+'</button>'
    }).join('')
}

// Keep a held touch or keyboard focus on the same action while time passes.
// A worker can leave the family. Never silently retarget that button.
function patch(root,html){
  if(root.lastMarkup===html)return
  const tmp=document.createElement('template')
  tmp.innerHTML=html
  function sync(parent,source){
    let i=0
    for(const next of [...source.childNodes]){
      const old=parent.childNodes[i++]
      if(!old){parent.append(next);continue}
      if(old.nodeName!==next.nodeName||old.dataset?.act!==next.dataset?.act){
        old.replaceWith(next)
      }else if(old.nodeType===Node.TEXT_NODE){
        if(old.data!==next.data)old.data=next.data
      }else if(!old.isEqualNode(next)){
        for(const attr of [...old.attributes])if(!next.hasAttribute(attr.name))old.removeAttribute(attr.name)
        for(const attr of next.attributes)if(old.getAttribute(attr.name)!==attr.value)old.setAttribute(attr.name,attr.value)
        sync(old,next)
      }
    }
    while(parent.childNodes.length>i)parent.lastChild.remove()
  }
  sync(root,tmp.content)
  root.lastMarkup=html
}
export function syncHousehold(w,id,from,site){
  const el=document.getElementById('household')
  const h=w.homes[id-1]
  if(!h){el.textContent='빈 집터입니다.';return}
  patch(el,markup(w,h,from,site))
  const choices=el.querySelector('.homeChoices')
  if(choices&&(choices.family!==id||choices.era!==w.era)){
    const chosen=choices.querySelector('[aria-pressed=true]')
    const x=chosen.offsetLeft
    if(x<choices.scrollLeft||x+chosen.offsetWidth>choices.scrollLeft+choices.clientWidth)
      choices.scrollLeft=x-(choices.clientWidth-chosen.offsetWidth)/2
    choices.family=id;choices.era=w.era
  }
  paintHouse(el,w,h)
  paintField(el,w,h)
}

export function trackHome(tracker,map,w){
  const view=map.lot,h=w.homes[view.id-1]
  const {stage,active,progress,builder}=household(w,h)
  if(h.level>view.level){
    const pt=homePoint(w,h.id)
    if(!map.reduce)map.fx.add('home',pt.x,pt.y,pt.s)
    view.completed=w.time+6
  }
  view.level=h.level
  const complete=view.completed>w.time
  // The shift deadline says when construction ends, not when the worker arrives.
  const walking=!complete&&builder&&!(builder.stunnedUntil>w.time)&&map.people.get(builder.id)?.action==='walk'
  view.builderId=builder?.id
  view.approaching=!!builder&&map.people.get(builder.id)?.action==='walk'
  const detail=complete?h.level+'단계 완공':walking?builder.name+' · 집터로 오는 중':active||stage
  const note=complete?'가족의 행복 +8 (최대 100)':progress
  const key='lot/'+view.id
  tracker.hidden=false
  if(tracker.dataset.key!==key){
    tracker.dataset.key=key
    tracker.innerHTML='<button class="watch lotWatch" data-act="home:'+view.id+'">'+thumb+
      '<span><b></b><small></small><small class="watchMood"></small></span></button>'+
      '<button data-act="stopWatch" aria-label="집터 표시 닫기">'+svg('close')+'</button>'
  }
  paintHouse(tracker,w,h)
  const follow=tracker.querySelector('.followBuilder')
  const action=walking?'witness:'+builder.id:undefined
  if(follow?.dataset.act!==action){
    // Replace the target rather than retargeting a touch already in progress.
    if(walking){
      const next=document.createElement('button')
      next.className='followBuilder'
      next.dataset.act=action
      next.innerHTML=svg('eye')+'따라가기'
      tracker.lastElementChild.before(next)
    }
    follow?.remove()
  }
  const fields=tracker.querySelectorAll('.lotWatch span>*')
  for(const [i,value] of [h.name,detail,note].entries())if(fields[i].textContent!==value)fields[i].textContent=value
}
