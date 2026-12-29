import {mindView,pendingPrayer,prayerReply,timberPrayer,prayerSummary} from './sim.js'
import {buildingAdviser,missingTimber} from './minds.js'
import {sceneNews,watchBuild,homewardThought} from './sceneNews.js'
import {seenLine,seenNews} from './seenLines.js'
import {drawBust} from './villagers.js'
import {$,svg} from './hud.js'
import {feelings} from './encounters.js'
import {careView,careCaption} from './careView.js'
import {sowingRain,rainPeer} from './sowingRain.js'
import './witness.css'

export function mountWitness(){
  $('#hud').insertAdjacentHTML('beforeend',
    '<button class="watchStory" data-act="witness" title="주민을 가까이 관찰하기 (C)">'+
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5q0-2 2-2h14q2 0 2 2v10q0 2-2 2h-7l-6 4v-4H5q-2 0-2-2ZM7 10h.3m4.5 0h.3m4.5 0h.3"/></svg>'+
    '<span>주민의 하루</span>'+svg('chev')+'</button>'+
    '<section id="witness" hidden aria-label="주민의 하루">'+
    '<nav><button data-act="depart">'+svg('back')+'마을로</button>'+
    '<button data-act="autoview" aria-pressed="false" title="이웃의 대화와 그 뒤에 이어지는 집 짓기를 따라갑니다"><i></i><span>자동 관찰</span></button>'+
    '<button data-act="readLines" aria-haspopup="dialog" aria-keyshortcuts="R" title="지나간 대화와 속마음 다시 읽기 (R)">지난 말</button></nav>'+
    '<div class="sceneActions"><button class="fateGate" data-act="foresight" title="축복과 벼락의 결과를 미리 봅니다"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22v-6C12 9 5 12 5 4m14 0c0 8-7 5-7 12M2 7l3-4 4 3m6 0 4-3 3 4"/></svg>두 갈래 운명</button>'+
    '<button class="storyGate" hidden>두 사람의 이야기'+svg('chev')+'</button>'+
    '<button class="familyGate" hidden>가족'+svg('chev')+'</button></div>'+
    '<div class="lens"><button data-act="zoomIn" aria-label="더 가까이">'+svg('plus')+'</button>'+
    '<button data-act="zoomOut" aria-label="더 멀리">'+svg('minus')+'</button></div>'+
    '<div class="sceneNews" role="status" aria-atomic="true" hidden><b></b><span></span><small hidden></small><button hidden></button></div>'+
    '<button class="watchPrayer" hidden aria-haspopup="dialog" aria-keyshortcuts="P"><b></b><small></small>'+svg('chev')+'</button>'+
    '<div class="reel"><div class="rainWish" hidden><button hidden></button><span hidden role="timer"></span><button class="otherPlot" hidden></button></div>'+
    '<button class="stepLeft" data-act="neighbor:-1" aria-label="이전 주민">'+svg('back')+'</button>'+
    '<div class="captions">'+
    '<button class="speaker" aria-label="왼쪽 주민 살펴보기"><canvas width="188" height="188"></canvas></button>'+
    '<button class="speech" title="주민의 생각과 관계 열기"><span class="byline"><b></b><i></i><span></span></span><span class="words" role="status"></span></button>'+
    '<button class="speaker" aria-label="오른쪽 주민 살펴보기"><canvas width="188" height="188"></canvas></button>'+
    '</div><button class="stepRight" data-act="neighbor:1" aria-label="다음 주민">'+svg('chev')+'</button></div></section>')
}
function showRain(stage,w,a){
  const slot=stage.querySelector('.rainWish')
  const offer=sowingRain(w,a.p)
  const wet=a.p.activity==='sow'&&w.rainUntil>w.time
  if(!wet&&!offer){
    if(!slot.hidden){slot.hidden=true;slot.firstElementChild.removeAttribute('data-act')}
    return
  }
  slot.hidden=false
  const label=slot.children[1],peer=slot.lastElementChild
  const other=wet&&rainPeer(w,a.p)
  if(peer.hidden===!!other)peer.hidden=!other
  if(other){
    const act='rainPeer:'+a.id+':'+other.id
    if(peer.dataset.act!==act){
      peer.dataset.act=act
      peer.title='다른 집에서 씨를 뿌리는 '+other.name+' 보기'
      peer.setAttribute('aria-label',peer.title)
      caption(peer,other.name+' 보기 ›')
    }
  }else if(peer.dataset.act)peer.removeAttribute('data-act')
  label.hidden=!wet
  if(wet){
    slot.firstElementChild.hidden=true
    slot.firstElementChild.removeAttribute('data-act')
    caption(label,'단비 '+Math.ceil(w.rainUntil-w.time)+'초 · 밭 성장 ×1.75')
    return
  }
  if(slot.firstElementChild.dataset.act!==offer.act){
    const btn=document.createElement('button')
    btn.dataset.act=offer.act
    btn.title=a.p.name+' 곁에 단비 내리기 · 신앙 '+offer.price+' 사용 · 45초 동안 밭 성장 ×1.75'
    slot.firstElementChild.replaceWith(btn)
  }
  const btn=slot.firstElementChild
  if(btn.disabled===offer.canPay)btn.disabled=!offer.canPay
  caption(btn,offer.canPay?'단비 내리기 · 신앙 −'+offer.price:'단비 · 신앙 '+Math.floor(w.faith)+' / '+offer.price)
}
// The village feed is hidden in this view. Offer the first unanswered
// prayer without steering the camera away from the person being followed.
function showPrayer(stage,w,busy){
  let button=stage.querySelector('.watchPrayer')
  const prayer=!busy&&!w.answers&&w.prayer&&pendingPrayer(w)
  if(!prayer||!stage.querySelector('.rainWish').hidden){
    if(!button.hidden)button.hidden=true
    return
  }
  const {person,request}=prayer
  if(button.dataset.due!==String(w.prayer.due)||button.dataset.act!=='hear:'+person.id){
    // Never redirect a held tap if a new request replaces an expired one.
    const next=button.cloneNode(true)
    next.dataset.due=w.prayer.due
    next.dataset.act='hear:'+person.id
    next.title=request.question+' (P)'
    caption(next.querySelector('small'),request.name)
    button.replaceWith(next)
    button=next
  }
  caption(button.firstElementChild,person.name+'의 기도')
  if(button.hidden)button.hidden=false
}
function appropriate(map,w){
  const incident=w.road?.active
  if(incident?.at!=null&&map.people.has(incident.a))return incident.a
  const key=w.talk?.a
  if(key&&map.people.has(key))return key
  const a=[...map.people.values()]
  return (a.find(q=>q.quote)||a.find(q=>q.p.activity==='visit')||a.find(q=>q.p.activity==='sing')||
    // Prefer an adult near the middle of the current viewport.
    a.filter(q=>q.p.age>=16).sort((u,v)=>Math.hypot(u.x-map.x,u.y-map.y)-Math.hypot(v.x-map.x,v.y-map.y))[0]||a[0])?.id
}
export function look(map,w,id,auto=false){
  const target=id||appropriate(map,w)
  if(!map.people.has(target))return
  const prev=map.observing
  map.observe(target,auto)
  map.observing.lines=prev?.lines??[]
  if(prev)map.observing.factor=prev.factor
  const a=map.people.get(target)
  map.observing.started=w.time
  map.observing.talk=w.talk?.a===target?a.p.activityStart:-1
  map.observing.last=w.time
  $('#toast').hidden=true
  $('.century').hidden=true
}
export function direct(map,w){
  const scene=map.observing
  if(!scene)return
  if(!map.people.size){map.leave();return}
  const a=map.people.get(map.focus)
  if(!a){look(map,w,null,true);return}
  if(scene.duo&&!scene.duo.every(id=>map.people.has(id)))delete scene.duo
  if(!scene.auto||prayerReply(w,a.p))return
  const t=map.people.get(w.talk?.a)
  const since=w.time-scene.started
  const incident=w.road?.active
  if(incident?.at!=null){
    if(incident.a===a.id||incident.b===a.id)return
    // Follow each encounter through its last reply. Never override a
    // pinned view or take the camera away from a listener mid-sentence.
    if(w.time-incident.at<3&&since>1.1&&a.p.activity!=='talk'&&!a.bedside&&
       !a.quote&&!a.with&&(!scene.feed||scene.feed.el.hidden)){
      look(map,w,incident.a,true)
      return
    }
  }
  // Skip a conversation already past its question. Switching at the
  // last word would show the answer without the neighbour's request.
  const plan=a.p.experience?.plan
  if(plan?.started!=null&&w.time-plan.started<8)return
  const age=t?w.time-t.p.activityStart:0
  // There is often a one-tick gap between conversations. Hold the
  // last frame's subject instead of cutting twice in a second at 5x.
  if(t)scene.quietSince=null
  else scene.quietSince??=w.time
  const cut=t?scene.talk!==t.p.activityStart&&age>=3.9&&age<7&&since>2.5:
    since>=17&&w.time-scene.quietSince>=2&&a.p.activity!=='talk'
  if(!cut)return
  // An observed promise to mend a house is a single scene, including
  // the walk back. A cancelled or interrupted job must release the camera.
  if(scene.talk>=0&&a.p.activityStart>scene.talk&&w.time-a.p.activityStart<24&&
    !(a.p.stunnedUntil>w.time)&&buildingAdviser(w,a.p))return
  // direct() runs before narrate(). Protect a result on the very tick
  // it lands as well as during its real-time reading window at 5x.
  const feed=scene.feed
  if(feed&&((!feed.el.hidden&&feed.current?.kind!=='era')||
     (Math.floor(w.time)>Math.floor(feed.after)&&sceneNews(w,a.p,feed.after).some(e=>e.kind!=='era'))))return
  const q=t?.id||appropriate(map,w)
  if(q&&q!==a.id)look(map,w,q,true)
}

function caption(el,str){
  if(el.textContent!==str)el.textContent=str
}
// Show births immediately, even when a job and a birth occur during
// one 5x frame. Keep a second line for the just-completed job. Reading
// time only runs when the world does, so a paused decision hides nothing.
function milestones(stage,scene,w,person,now,visible){
  let feed=scene.feed
  if(!feed){
    const el=stage.querySelector('.sceneNews')
    el.hidden=true
    feed=scene.feed={el,after:scene.started??w.time,last:now,clock:0,shown:-Infinity}
  }
  const elapsed=Math.max(0,Math.min(250,now-feed.last))
  feed.last=now
  // A rescue can arrive while the world is paused. Keep the birth link
  // visible, but retire the earlier shortage as soon as it is resolved.
  if(feed.current?.kind==='stall'||feed.previous?.kind==='stall'){
    const h=w.homes[person.homeId-1]
    if(!h||h.progress<.98||w.wood>=4+4*h.level||w.people.some(q=>q.homeId===h.id&&q.activity==='build')){
      if(feed.current?.kind==='stall'){
        feed.el.hidden=true
        feed.current=null
      }
      feed.el.children[2].hidden=true
      feed.previous=null
    }
  }
  if(w.time<=feed.after)return
  feed.clock+=elapsed
  const tick=Math.floor(w.time)>Math.floor(feed.after)
  const events=tick?sceneNews(w,person,feed.after):[]
  if(tick){
    const next=watchBuild(w,person,feed.project)
    feed.project=next.project
    if(next.item&&!events.some(item=>item.key===next.item.key))events.push(next.item)
    if(events.length>1)events.sort((a,b)=>a.time-b.time||Number(a.kind==='birth')-Number(b.kind==='birth'))
  }
  feed.after=w.time
  const {el,clock}=feed
  for(const item of events){
    if(visible)seenNews(scene,w,item)
    const recent=clock-feed.shown<1900?feed.current:null
    el.dataset.kind=item.kind
    el.hidden=false
    caption(el.firstElementChild,item.title)
    caption(el.children[1],item.detail)
    const previous=el.children[2]
    previous.hidden=!recent
    if(recent)caption(previous,recent.title+' · '+(recent.kind==='stall'?recent.detail.split(' · ')[0]:recent.detail))
    // A new node cancels a tap that began on the last event. Never
    // redirect a held finger from the house to the baby or vice versa.
    const see=document.createElement('button')
    const id=item.adviserId||item.visitorId
    const neighbor=id&&w.people.find(q=>q.id===id)
    see.hidden=item.kind!=='birth'&&!neighbor
    if(neighbor){
      see.dataset.act='pair:'+neighbor.id+':'+person.id
      see.textContent=(neighbor.name.length>3?'이웃':neighbor.name)+' 보기 ›'
      see.title=(item.visitorId?'병문안 온 ':'조언을 건넨 ')+neighbor.name+'에게 이동 · 화살표로 '+person.name+'에게 돌아오기'
      see.setAttribute('aria-label',see.title)
    }else if(!see.hidden){
      see.dataset.act='witness:'+item.babyId
      see.textContent='요람 보기 ›'
      see.setAttribute('aria-label',item.title+' · 요람 보기')
    }
    el.lastElementChild.replaceWith(see)
    feed.shown=clock
    feed.previous=recent
    feed.current=item
  }
  const linkId=feed.current?.adviserId||feed.current?.visitorId
  if(linkId&&!feed.el.lastElementChild.hidden&&
    !w.people.some(q=>q.id===linkId))feed.el.lastElementChild.hidden=true
  if(!el.hidden&&clock-feed.shown>=4500&&!el.contains(document.activeElement))el.hidden=true
}
function faceSlot(el,a,active,w,now){
  if(!a){if(!el.hidden)el.hidden=true;return}
  el.hidden=false
  const tag='daily:'+a.id
  if(el.dataset.act!==tag){
    el.dataset.act=tag
    el.title=a.p.name+'의 일상과 마음'
    el.setAttribute('aria-label',el.title)
  }
  el.classList.toggle('on',active)
  const canvas=el.firstElementChild
  const frame=a.id+'/'+w.era+'/'+Math.floor(w.time*12)+'/'+a.face?.expression+'/'+a.face?.speaking
  if(canvas.lastPose!==frame&&(now-canvas.lastDraw>64||canvas.actor!==a.id)){
    drawBust(canvas.getContext('2d'),a.p,w.era,a.face)
    canvas.lastPose=frame;canvas.lastDraw=now;canvas.actor=a.id
  }
}
export function narrate(map,w,now,visible=true){
  const v=map.observing,stage=$('#witness'),hud=$('#hud')
  const a=v&&map.people.get(map.focus)
  if(!!a===stage.hidden){
    stage.hidden=!a
    hud.classList.toggle('watching',!!a)
    if(!a)delete stage.dataset.caption
  }
  const shortcut=$('.watchStory')
  if(!a){
    shortcut.hidden=!!(map.active||map.focus||!map.people.size)
    const incident=w.road?.active
    const live=incident?.at!=null
    const ready=live||w.talk&&w.time>=map.people.get(w.talk.a)?.p.activityStart+5
    shortcut.classList.toggle('ready',!!ready)
    const title=live?incident.title:''
    // The neighboring storybook has a fixed position even on narrow screens.
    caption(shortcut.querySelector('span'),live?(title.length<=6?title:'사건 보기'):ready?'대화 보기':'주민의 하루')
    const hint=live?title+' · 두 사람 따라가기 (C)':'주민을 가까이 관찰하기 (C)'
    if(shortcut.title!==hint)shortcut.title=hint
    return
  }
  milestones(stage,v,w,a.p,now,visible)
  showRain(stage,w,a)
  const speaking=a.bedside?.speaker
  const neighbor=speaking&&speaking!==a?speaking:map.people.get(a.with)
  const pair=neighbor&&Math.hypot(neighbor.x-a.x,neighbor.y-a.y)<70&&
    (a.action==='tendBaby'||neighbor.action==='tendBaby'||neighbor.action!=='walk'&&a.action!=='walk')
  const b=pair?neighbor:null
  const paired=v.duo?.find(id=>id!==a.id)
  const buddy=map.people.get(paired)??b
  const story=stage.querySelector('.storyGate'),gate=stage.querySelector('.fateGate')
  const family=stage.querySelector('.familyGate')
  const hasFamily=!!(a.p.partnerId||a.p.parents?.length||a.p.children?.length)
  if(family.hidden===hasFamily)family.hidden=!hasFamily
  if(hasFamily&&family.dataset.act!=='family:'+a.id){
    family.dataset.act='family:'+a.id
    family.setAttribute('aria-label',a.p.name+'의 가족 살펴보기')
  }
  if(gate.dataset.target!==String(a.id)){
    gate.dataset.target=String(a.id)
    gate.title=a.p.name+'에게 축복과 벼락을 내릴 경우를 미리 봅니다.'
    gate.setAttribute('aria-label',a.p.name+'의 두 갈래 운명')
  }
  const storyId=buddy?'story:'+a.id+':'+buddy.id:''
  if(story.dataset.act!==storyId){
    story.hidden=!buddy
    story.dataset.act=storyId
    if(buddy)story.title=a.p.name+' · '+buddy.p.name
  }
  const speaker=a.reply?a:b?.quote?b:a
  const left=b&&b.x<a.x?b:a,right=left===a?b:a
  const outcome=speaker.road?.result
  const live=!!speaker.quote||!!speaker.lyric||!!outcome
  const care=careView(w,speaker,map.people)
  const prayer=timberPrayer(w,speaker.p)
  const cost=prayer?.cost||missingTimber(w,speaker.p)
  const timber=!!prayer
  const home=w.homes[speaker.p.homeId-1]
  const finish=home&&home.progress>=.98&&home.level<5&&w.wood>=4+4*home.level&&
    !w.people.some(q=>q.homeId===home.id&&q.activity==='build')
  showPrayer(stage,w,v.story||paired||timber||finish||speaker.reply||!v.feed.el.hidden)
  const key=[visible,map.focus,speaker.id,speaker.p.name,Math.floor(w.time),a.activity,speaker.p.activity==='sow'&&w.rainUntil,speaker.face?.expression,b?.id,v.auto,paired,speaker.quote,speaker.lyric,care?.detail,care?.thought,speaker.reply?.kind,cost,cost&&Math.floor(w.wood),timber,finish].join('|')
  if(key!==stage.dataset.caption){
    stage.dataset.caption=key
    const mind=mindView(w,speaker.p)
    const info=stage.querySelector('.speech')
    const detail=speaker.road?.title|| (speaker.lyric?'노래':speaker.quote?speaker.bedside?'병상 돌봄':speaker.careSeat?'아이 돌보기':speaker.lessonSeat||speaker.pupil?'함께 배우는 중':a.p.activity==='talk'?mind.topic:a.p.activity==='court'?'마음을 나누는 중':'병문안':a.activity||mind.goal)
    info.dataset.act=finish?'home:'+home.id+':'+speaker.id:(timber?'timber:':'daily:')+speaker.id
    info.title=finish?'집 짓기를 다시 부탁하기 위해 우리 집 열기':timber?'나무를 부탁한 주민의 기도 보기':'주민의 생각과 관계 열기'
    stage.querySelector('[data-act=autoview]').setAttribute('aria-pressed',String(v.auto))
    caption(stage.querySelector('[data-act=autoview] span'),paired?'두 사람만':'자동 관찰')
    for(const [i,btn] of stage.querySelectorAll('.stepLeft,.stepRight').entries()){
      const hint=paired&&buddy?buddy.p.name+'에게 시점 이동':i?'다음 주민':'이전 주민'
      btn.setAttribute('aria-label',hint)
      btn.title=hint
    }
    caption(info.querySelector('b'),speaker.p.name)
    caption(info.querySelector('i'),(live||speaker.p.age===0?'':'속마음 · ')+(feelings[speaker.face?.expression]||'차분함'))
    const working=['build','sow','tend','harvest'].includes(speaker.p.activity)
    const lumber=(timber?'목재 ':'완공 목재 ')+Math.floor(w.wood)+'/'+cost+(timber?' · 기도 보기 ›':'')
    const ending=home?.progress>=.98&&speaker.p.activity==='build'&&speaker.p.ordered&&!(speaker.p.stunnedUntil>w.time)
    const remaining=ending?'마무리 · '+Math.ceil(speaker.p.activityUntil-w.time)+'초 남음':''
    const plan=speaker.p.experience?.plan
    const intent=plan?.started!=null&&(w.time-plan.started<8||speaker.action==='walk')?plan:null
    const label=care?careCaption(care,speaker.p):cost?lumber:remaining||(working||intent?speaker.activity:detail)
    const receipt=speaker.reply&&prayerSummary(w.prayerResponse.type,speaker.reply.kind)
    const restart=finish&&((receipt?.startsWith('목재 +')?receipt.split(' · ')[0]:'목재 확보')+' · 집 보기 ›')
    caption(info.querySelector('.byline span'),restart||receipt||label)
    const day=speaker.p.reverie
    const personal=day&&day.until>w.time&&(speaker.action==='walk'||w.time-day.at<9)?day.thought:''
    const inside=speaker.road?.insights?.[speaker.id===speaker.road.a?'a':'b']
    const words=speaker.quote||outcome||(speaker.lyric?'♪ '+speaker.lyric:inside||care?.thought||intent?.reason||personal||homewardThought(w,speaker.p)||mind.thought)
    caption(info.querySelector('.words'),words)
    if(visible&&!outcome)seenLine(v,w,speaker,speaker.quote?'say':speaker.lyric?'song':'mind',words)
    stage.classList.toggle('talking',live)
  }
  const slots=stage.querySelectorAll('.speaker')
  faceSlot(slots[0],left,left===speaker,w,now)
  faceSlot(slots[1],right,right===speaker,w,now)
}
