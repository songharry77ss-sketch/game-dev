import {answerIan,createIan,advanceIan,ianFamily} from './ianStory.js'
import {pendingPrayer,getStats,getPerson,prayerReply,mindView,eraJobs} from './sim.js'
import {careView} from './careView.js'
import {drawBust} from './villagers.js'
import {loadPlate} from './epochs.js'
import {drawIanCard} from './ianCard.js'
import {shareStoryCard} from './mirCard.js'
import {esc,svg} from './hud.js'
import './ian.css'

const button=(key,title,sub='')=>'<button type="button" data-ian="'+key+'">'+title+(sub?'<span>'+sub+'</span>':'')+'</button>'
const next=(key,title)=>button(key,title+svg('chev'))
const paths={grant:'소원 성취',trial:'시련 내리기'}
const set=(el,t)=>{if(el.textContent!==t)el.textContent=t}

// Reconstruct both branches from the very same opening. Actor movement is
// replayed near every cut so a caregiver must actually reach the cradle.
export function mountIanStage(modal,map,audio){
  const q=selector=>modal.querySelector(selector)
  const surface=q('.stage'),title=q('h2'),date=q('.eraMark'),speech=q('.roadLine')
  const body=q('.roadContent'),actions=q('.roadActions'),note=q('.roadNote')
  const result=[],guesses=[]
  let w,route,focus,phase,until=0,painted=false,faceKey='',active=true
  function advance(dt){
    const second=Math.floor(w.time),era=w.era
    advanceIan(w,dt)
    if(Math.floor(w.time)!==second)map.sync(w,false,w.era!==era)
  }
  function seek(t,id){
    if(t-w.time>10)advance(t-w.time-10)
    while(t-w.time>1e-7){
      const d=Math.min(.125,t-w.time)
      advance(d)
      map.movePeople(w,d,d)
    }
    focus=id
    map.observe(focus)
    map.observing.story=true
    map.t=until=w.time
    map.transition=null
    map.fx.all=[]
    painted=false
  }
  function scene(code,caption,html,commands,hint=''){
    phase=code
    modal.dataset.scene='ian-'+code
    set(title,caption)
    const s=getStats(w)
    set(date,s.year+'년 '+s.season)
    body.innerHTML=html
    body.hidden=!html
    speech.hidden=!!html
    actions.hidden=!commands
    actions.innerHTML=commands
    note.hidden=!hint
    note.setAttribute('role','status')
    set(note,hint)
    if(document.activeElement!==q('header button'))actions.querySelector('button')?.focus({preventScroll:true})
    faceKey=''
    painted=false
  }
  function reset(){
    audio.sing(null)
    map.people.clear()
    map.era=undefined
    map.center()
    w=createIan()
    map.sync(w,false)
    seek(14,9)
  }
  function start(){
    reset()
    const prayer=pendingPrayer(w)
    scene('choice','아이들의 저녁',
      '<p class="ianQuestion">“'+esc(prayer.request.question)+'”</p>',
      button('grant','나눠 준다','식량 −35 · 신앙 +10')+button('trial','시련을 내린다','이안의 행복 −35 · 신앙 +35'),
      '이안의 부탁에 답해 보세요. 내 섬은 잠시 멈춥니다.')
  }
  function choose(id){
    if(!answerIan(w,id).ok)return
    route=id
    until=18.9
    const hint=id==='grant'?'이웃들의 행복이 올랐습니다. 신앙 +10':'이안이 일을 멈추고 숨을 고릅니다. 신앙 +35'
    scene('answer',paths[id],'',next('two','이안과 별하 따라가기'),hint)
  }
  function couple(){
    const good=route==='grant'
    seek(good?31:44,9)
    until=good?35.95:49.95
    scene('two',good?'별하와 이안':'제사를 앞둔 두 사람','',next('birth','다음 장면으로'),
      good?'두 사람은 그날, 한집에서 살기로 했습니다.':'별하가 신에게 바칠 제물을 이야기합니다.')
  }
  const birthNote='요람 곁에 올 가족을 떠올려 보세요.'
  function guess(){
    seek(154,23)
    const baby=getPerson(w,23)
    const jobs=eraJobs(w)
    const candidates=[getPerson(w,9),getPerson(w,15)]
    const options=candidates.map(p=>button(p.id===9?'ian':'other','<canvas width="130" height="130" aria-hidden="true"></canvas><b>'+
      esc(p.name)+'</b>',esc(jobs.find(j=>j.id===p.job)?.name||''))).join('')
    scene('guess','아기의 이름은 '+baby.name,'<h3>'+esc(baby.name)+'의 아빠는 누구일까요?</h3>'+
      button('hint','단서 보기'),options,birthNote)
    q('[data-ian=hint]').setAttribute('aria-expanded','false')
    actions.querySelectorAll('canvas').forEach((portrait,i)=>{
      drawBust(portrait.getContext('2d'),candidates[i],w.era,{time:1.45,expression:'neutral'})
    })
  }
  function clue(){
    const father=getPerson(w,23).parents.map(id=>getPerson(w,id)).find(p=>p?.sex==='남')
    const hint=father?.job==='scholar'?'아빠는 흙을 빚어 그릇을 만들어요.':
      father?.job==='priest'?'아빠는 마을 사람들의 기도를 신에게 전해요.':'아빠의 얼굴을 떠올려 보세요.'
    const target=q('[data-ian=hint]')
    const show=target.getAttribute('aria-expanded')!=='true'
    set(note,show?hint:birthNote)
    target.setAttribute('aria-expanded',String(show))
    set(target,show?'단서 접기':'단서 보기')
  }
  function watch(id){
    guesses.push(id)
    seek(156,23)
    until=162
    scene('cradle','요람 앞에서','',next('reveal','가족 기록 보기'),
      '누가 아이 곁으로 오는지 지켜보세요.')
  }
  function reveal(){
    if(w.time<162)seek(162,23)
    const family=ianFamily(w)
    if(!family){
      scene('error','가족을 찾지 못했어요','<p>이야기를 처음부터 다시 시작할 수 있습니다.</p>',button('again','다시 보기'))
      return
    }
    result.push(family)
    const first=result.length===1
    const win=(r,i)=>guesses[i]===(r.father.id===9?'ian':'other')
    const total=result.filter(win).length
    const heading=first?(win(family,0)?'맞혔어요!':'아빠는 '+family.father.name):'두 아이, 두 가족'
    const other=route==='grant'?'trial':'grant'
    const people=[]
    const relative=(p,name,era)=>{
      people.push([p,era])
      return '<span><canvas width="130" height="130" aria-hidden="true"></canvas><b>'+esc(p.name)+'</b><small>'+name+'</small></span>'
    }
    const branches=result.map((r,i)=>'<section data-family="'+r.route+'"><small>'+esc(paths[r.route])+
      (first?'':i?' · 두 번째':' · 첫 선택')+'</small><div>'+relative(r.mother,'엄마',r.era)+relative(r.father,'아빠',r.era)+'</div></section>').join('')
    scene(first?'family':'end',heading,'<div class="ianKin">'+branches+'</div>',
      first?button('reverse','시간을 되돌려 '+(other==='trial'?'시련 내리기':'나눠 주기')+' '+svg('chev')):
        button('again','처음부터')+button('share','카드 저장'),
      first?'같은 기도에 다르게 답하면 지유의 가족도 바뀔까요?':
        '아빠 맞히기 '+total+' / 2　·　같은 기도에 두 번 답해 본 결과예요.')
    body.querySelectorAll('canvas').forEach((canvas,i)=>{
      const [p,era]=people[i]
      drawBust(canvas.getContext('2d'),p,era,{time:1.5,expression:'happy'})
    })
    audio.play('upgrade')
  }
  function speak(){
    const a=map.people.get(focus)
    if(!a||speech.hidden)return
    const b=map.people.get(a.with)
    const actor=phase==='answer'?a:b?.quote?b:a
    const care=careView(w,actor,map.people)
    const message=phase==='answer'?prayerReply(w,actor.p)?.line:
      actor.quote||care?.thought||mindView(w,actor.p).thought
    set(q('.roadLine small'),actor.p.name+' · '+(phase==='answer'?'기도의 응답':actor.quote?'한마디':actor.p.age===0?'요람':'속마음'))
    set(q('.roadLine strong'),message||actor.activity)
    const key=[actor.id,actor.face?.expression,Math.floor(w.time*10)].join('/')
    if(key!==faceKey){
      drawBust(q('.roadLine canvas').getContext('2d'),actor.p,w.era,actor.face)
      faceKey=key
    }
  }
  function frame(dt){
    if(!active||!loadPlate(w.era).naturalWidth)return
    const changed=map.w!==surface.clientWidth||map.h!==surface.clientHeight
    if(changed)map.resize()
    const resized=changed||surface.snapWidth!==surface.width||surface.snapHeight!==surface.height
    const step=Math.max(0,Math.min(.125,dt,until-w.time))
    if(!step&&painted&&!resized)return
    if(step)advance(step)
    if(resized||!painted){
      map.observing.snap=true
      map.observing.factor=map.h<500?.79:map.h<650?.74:.88
    }
    map.paint(w,Math.min(dt,.14),step)
    surface.snapWidth=surface.width;surface.snapHeight=surface.height
    painted=true
    speak()
    if(phase==='cradle'&&w.time>=162)reveal()
  }
  async function click(id){
    if(!active)return
    if(phase==='choice'&&Object.hasOwn(paths,id))choose(id)
    else if(phase==='answer'&&id==='two')couple()
    else if(phase==='two'&&id==='birth')guess()
    else if(phase==='guess'&&id==='hint')clue()
    else if(phase==='guess'&&(id==='ian'||id==='other'))watch(id)
    else if(phase==='cradle'&&id==='reveal')reveal()
    else if(phase==='family'&&id==='reverse'){
      reset()
      choose(route==='grant'?'trial':'grant')
    }else if((phase==='end'||phase==='error')&&id==='again'){
      guesses.length=result.length=0
      start()
    }else if(phase==='end'&&id==='share'){
      const btn=q('[data-ian=share]')
      if(btn.disabled)return
      btn.disabled=true
      try{
        const card=drawIanCard(document.createElement('canvas'),...result)
        const status=await shareStoryCard(card,'에테르 섬 - 이안의 기도.png')
        if(active&&btn.isConnected&&status!=='cancelled')set(note,status==='shared'?'가족 이야기를 공유했습니다.':'두 가족의 이야기를 사진으로 저장했습니다.')
      }catch{
        if(active&&btn.isConnected)set(note,'사진을 저장하지 못했습니다. 다시 시도해 주세요.')
      }finally{btn.disabled=false}
    }
  }
  start()
  return {frame,click,close(){active=false;actions.hidden=false;note.removeAttribute('role')}}
}
