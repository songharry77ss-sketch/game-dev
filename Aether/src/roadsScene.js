import {Island} from './map.js'
import {createOpening,choosePath,advanceStory,endResult} from './twoRoads.js'
import {scenes,loadPlate} from './epochs.js'
import {setRoutes} from './paths.js'
import {drawBust} from './villagers.js'
import {advance,getPerson,ERAS,mindView} from './sim.js'
import {svg,esc} from './hud.js'
import {mountMirStage} from './mirStage.js'
import {mountIanStage} from './ianStage.js'
import {createIan} from './ianStory.js'
import './roads.css'

const fork='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22V13C12 7 4 10 4 3M1 6l3-4 4 3M12 14C12 7 20 10 20 3m-4 2 4-3 3 4"/></svg>'
const act=(id,name)=>'<button type="button" data-road="'+id+'">'+name+'</button>'
const other=key=>key==='sing'?'watch':'sing'
const routeNames={watch:'지켜본 날',sing:'노래를 청한 날'}
const actions={watch:'조용히 지켜본다',sing:'노래를 부탁한다'}
const text=(el,line)=>{if(el.textContent!==line)el.textContent=line}

// The story has its own canvas and simulation. Only the shared road graph
// needs to be restored on departure. No story state enters the save file.
export function mountRoads(audio,settings,resume){
  const links=document.createElement('div')
  links.className='storyLinks'
  const gate=document.createElement('button')
  gate.dataset.act='tales'
  gate.setAttribute('aria-haspopup','dialog')
  gate.innerHTML=fork+'운명의 갈림길'
  links.append(gate)
  document.querySelector('.watchStory').after(links)
  const shelf=document.createElement('dialog')
  shelf.id='tales'
  shelf.setAttribute('aria-labelledby','talesTitle')
  shelf.innerHTML='<header><h2 id="talesTitle">운명의 갈림길</h2><button type="button" aria-label="마을로">'+svg('close')+'</button></header>'+
    '<p>같은 순간에 다른 선택을 해 보세요.<br>이야기가 끝날 때까지 내 섬은 잠시 멈춥니다.</p><div></div>'
  document.body.append(shelf)
  function chooseTale(){
    if(!shelf.querySelector('canvas')){
      const familiar=createOpening(0)
      for(const [id,cls,title,question,p] of [
        ['ian','ianGate','이안의 기도','아이들에게 우리 몫을 나눠 줄까요?',getPerson(createIan(),9)],
        ['eunwoo','pathGate','은우의 길','첫 수업 중인 아이에게 노래를 청할까요?',getPerson(familiar,19)],
        ['mir','mirGate','미르의 운명','벼락을 맞은 미르 곁에 누가 남을까요?',getPerson(familiar,10)]
      ]){
        const button=document.createElement('button')
        button.className=cls
        button.dataset.tale=id
        button.innerHTML='<canvas width="168" height="168" aria-hidden="true"></canvas><span><b>'+title+'</b>'+question+'</span>'+svg('chev')
        shelf.querySelector('div').append(button)
        drawBust(button.firstElementChild.getContext('2d'),p,0,{time:1.45,expression:id==='mir'?'worried':id==='ian'?'neutral':'happy'})
      }
    }
    shelf.showModal()
  }
  shelf.addEventListener('close',()=>{if(!modal.open){resume();gate.focus({preventScroll:true})}})
  shelf.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if(!button)return
    shelf.close()
    if(button.dataset.tale)open(button.dataset.tale)
  })
  const modal=document.createElement('dialog')
  modal.id='roads'
  modal.setAttribute('aria-labelledby','roadTitle')
  modal.innerHTML='<canvas class="stage" aria-hidden="true"></canvas><div class="wash"></div>'+
    '<header>'+act('leave',svg('back')+' 마을로')+'<div><small>은우의 갈림길</small><h2 id="roadTitle"></h2></div><span class="eraMark"></span></header>'+
    '<div class="roadScene"><div class="roadLine"><canvas width="160" height="160"></canvas>'+
    '<div><small></small><strong aria-live="polite"></strong></div></div>'+
    '<div class="roadContent"></div><div class="roadActions"></div><div class="roadNote"></div></div>'
  document.body.append(modal)
  const find=s=>modal.querySelector(s)
  const content=find('.roadContent'),buttons=find('.roadActions'),note=find('.roadNote')
  const speech=find('.roadLine'),title=find('h2'),flag=find('.eraMark')
  const portrait=find('.roadLine canvas'),canvas=find('canvas.stage')
  let map,w,phase,route,results,lastNow=0,portraitActor=null,paintReady=false,sideStory
  const active=()=>modal.open||shelf.open
  function scene(name,headline,body,choices,hint){
    phase=name
    modal.dataset.scene=name
    text(title,headline)
    content.innerHTML=body
    content.hidden=!body
    speech.hidden=!!body
    buttons.innerHTML=choices
    text(note,hint)
    note.hidden=!hint
    text(flag,ERAS[w.era].name+' · '+getPerson(w,19).age+'세')
    const first=buttons.querySelector('button')
    if(first&&document.activeElement!==modal.querySelector('header button'))first.focus({preventScroll:true})
    paintReady=false
  }
  function shift(dt){
    const before=Math.floor(w.time)
    advanceStory(w,dt)
    if(Math.floor(w.time)!==before)map.sync(w,false)
  }
  function settle(until){
    // Advance the camera subjects on the exact roads they take in live play.
    // Skip rasterization for the hidden approach to the choice.
    while(w.time<until-1e-8){
      const dt=Math.min(.125,until-w.time)
      shift(dt)
      map.movePeople(w,dt,dt)
    }
    map.observe(19,false)
    map.observing.story=true
    map.observing.factor=modal.clientHeight<490?.87:.96
    map.transition=null
    map.t=w.time
    portraitActor=null
  }
  function opening(){
    audio.sing(null)
    route=null
    w=createOpening(0)
    map.center()
    map.people.clear()
    map.era=undefined
    map.sync(w,false)
    settle(4)
    scene('choice','돌을 다듬는 아이','',act('watch',svg('eye')+actions.watch)+act('sing',svg('sing')+actions.sing),
      '이야기를 보는 동안 내 마을은 잠시 멈춥니다.')
  }
  function choose(path){
    if(!choosePath(w,path).ok)return
    route=path
    scene('play',routeNames[path],'',act('skip','결과 보기 '+svg('chev')),'')
  }
  function news(){
    const r=endResult(w)
    audio.sing(null)
    const b=r.song
    // At the end of the song the father has actually heard it and is
    // available to teach. Follow the simulation to their next meeting.
    if(b)settle(20.25)
    const mentor=getPerson(w,getPerson(w,19).lesson?.[0])
    const family=b&&mentor&&b.listenerIds.includes(mentor.id)&&getPerson(w,19).parents.includes(mentor.id)
    const line=b&&family?'노래를 들은 아버지 '+esc(mentor.name)+'의 긴장이 풀렸습니다. 은우는 아버지 곁에서 먹을 것을 찾는 법을 배웁니다.':
      b?'은우와 '+b.listenerNames.filter(n=>n!==r.name).map(esc).join(', ')+'의 마음이 가벼워졌습니다.':
      '나래가 돌의 결을 짚어 주는 동안 은우는 끝까지 자리를 지켰습니다.'
    const heading=b?'한 곡으로 위로받은 '+b.listeners+'명':'나래에게 배운 첫 기술'
    scene('news',routeNames[route],'<h3>'+heading+'</h3><p>'+line+'</p>',
      act('grow','열여섯 살까지 따라가기 '+svg('chev')),'이후의 선택은 은우에게 맡깁니다.')
  }
  function graduate(){
    if(phase!=='news')return
    phase='jump'
    buttons.innerHTML=''
    text(note,'여섯 해가 흐르는 중…')
    // Let the click paint before simulating the remaining years.
    loadPlate(2)
  }
  function finish(){
    shift(363-w.time)
    settle(370)
    const r=results[route]=endResult(w)
    const earlier=results[other(route)]
    const m=r.milestone
    // Graduation can happen while asleep. Let the newly chosen occupation
    // be seen during the first uninterrupted working shift instead.
    for(let i=0;i<20&&getPerson(w,19).activity!=='work';i++)advance(w,1)
    const shiftEnd=Math.min(w.time+11,getPerson(w,19).activityUntil-1)
    while(w.time<shiftEnd-1e-8){
      const dt=Math.min(.25,shiftEnd-w.time)
      advance(w,dt)
      map.sync(w,false)
      map.movePeople(w,dt,dt)
    }
    map.observe(19,false)
    map.observing.story=true
    map.observing.factor=modal.clientHeight<490?.78:.88
    map.t=w.time
    const trail=m?'<p>'+m.age+'살에 '+esc(m.mentor)+'에게 '+esc(m.job)+' 일을 세 번째로 배웠습니다.</p>':''
    const comparison=earlier?'<div class="twoJobs">'+['watch','sing'].map(key=>
      '<div class="'+(key===route?'current':'')+'"><small>'+routeNames[key]+'</small><b>'+esc(results[key].job)+'</b></div>').join('')+'</div>':
      '<h3>은우가 고른 길, '+esc(r.job)+'</h3>'
    const outcome=earlier?'<p>두 마을에서 은우가 처음 일을 배운 사람은 각각 나래와 아버지 가온이었습니다.</p>':
      '<p>'+r.lessons+'번의 배움 중 '+r.studied+'번은 지금의 일과 이어졌습니다.</p>'
    scene('end',earlier?'한 곡이 바꾼 두 미래':routeNames[route],comparison+(earlier?outcome:trail+outcome),
      earlier?act('again','다시 해 보기')+act('leave','마을로 돌아가기'):act('other',actions[other(route)]+' '+svg('chev')),
      earlier?'같은 마을에서 첫 선택만 달리한 두 번의 결과입니다.':'시간을 되돌려 다른 선택을 해 볼까요?')
    audio.play('upgrade')
  }
  function skip(){
    settle(route==='watch'?8:16)
    news()
  }
  function frame(dt,now){
    if(shelf.open)return
    if(sideStory){sideStory.frame(dt);return}
    if(phase==='jump'){finish();dt=0}
    let step=0
    if(phase==='play'){
      const target=route==='watch'?8:16
      step=Math.min(dt,.25,target-w.time)
      shift(step)
      if(w.time>=target)news()
    }else if(phase==='end'&&w.time<399){
      step=Math.min(dt,.25,399-w.time)
      advance(w,step)
      map.sync(w,false)
    }
    const plate=loadPlate(w.era)
    const ready=!!plate.naturalWidth
    if(!ready)return
    const changed=map.w!==canvas.clientWidth||map.h!==canvas.clientHeight
    if(changed)map.resize()
    if(changed||canvas.snapWidth!==canvas.width||canvas.snapHeight!==canvas.height)map.observing.snap=true
    // Paused decisions do not redraw the full island sixty times a second.
    if(!paintReady||changed||step||map.transition||canvas.snapWidth!==canvas.width||canvas.snapHeight!==canvas.height){
      map.paint(w,Math.min(.14,dt),step)
      paintReady=true
      canvas.snapWidth=canvas.width;canvas.snapHeight=canvas.height
    }
    const kid=map.people.get(19)
    if(!kid)return
    if(phase==='play'&&kid.lyric)audio.sing('road/'+kid.p.activityStart,true)
    if(speech.hidden)return
    const teacher=map.people.get(kid.with)
    const current=teacher?.quote?teacher:kid
    if(now-lastNow>95||portraitActor!==current.id){
      drawBust(portrait.getContext('2d'),current.p,w.era,current.face)
      lastNow=now;portraitActor=current.id
    }
    const song=current.lyric
    text(flag,ERAS[w.era].name+' · '+kid.p.age+'세')
    text(find('.roadLine small'),current.p.name+' · '+(song?'노래':current===kid?route==='sing'?'노래하러 가는 길':'아홉 살의 첫 수업':'석기 장인'))
    text(find('.roadLine strong'),current.quote||(song?'♪ '+song:current.action==='walk'?current.activity:mindView(w,current.p).thought))
  }
  function open(story='eunwoo'){
    if(active())return
    if(story==='tales'){chooseTale();return}
    modal.showModal()
    if(!map)map=new Island(canvas,()=>{})
    else map.resize()
    map.reduce=settings().reduce
    modal.dataset.story=story
    text(find('header small'),story==='ian'?'이안의 기도':story==='mir'?'미르의 운명':'은우의 갈림길')
    if(story==='mir'||story==='ian'){
      sideStory=story==='ian'?mountIanStage(modal,map,audio):mountMirStage(modal,map,audio)
      sideStory.frame(0)
      return
    }
    results={}
    opening()
    frame(0,performance.now())
    loadPlate(2)
  }
  function end(){
    if(!active())return
    audio.sing(null)
    const {era}=settings()
    setRoutes(era,scenes[era])
    modal.close()
    map.people.clear()
    map.transition=null
    w=results=null
    sideStory?.close()
    sideStory=null
    canvas.width=canvas.height=1
    resume()
    gate.focus({preventScroll:true})
  }
  modal.addEventListener('cancel',e=>{e.preventDefault();end()})
  modal.addEventListener('click',e=>{
    const command=e.target.closest('[data-mir],[data-ian]')
    if(sideStory&&command){
      sideStory.click(command.dataset.mir||command.dataset.ian)
      return
    }
    const a=e.target.closest('button')?.dataset.road
    if(!a)return
    if(a==='leave'){end();return}
    if(phase==='choice'&&['watch','sing'].includes(a))choose(a)
    else if(phase==='play'&&a==='skip')skip()
    else if(phase==='news'&&a==='grow')graduate()
    else if(phase==='end'&&a==='other'){const next=other(route);opening();choose(next)}
    else if(phase==='end'&&a==='again'){results={};opening()}
  })
  return {active,open,frame}
}
