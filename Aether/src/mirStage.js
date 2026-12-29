import {createMir,advanceMir,chooseMir,mirResult} from './mirStory.js'
import {shareMirCard} from './mirCard.js'
import {getStats,mindView} from './sim.js'
import {drawBust} from './villagers.js'
import {loadPlate} from './epochs.js'
import {esc,svg} from './hud.js'
import './mir.css'

const routes=['bless','care','bolt']
const labels={bless:'축복',care:'돌봄',bolt:'벼락'}
const btn=(id,label)=>'<button type="button" data-mir="'+id+'">'+label+'</button>'
const next=label=>btn('next',label+' '+svg('chev'))
const write=(el,t)=>{if(el.textContent!==t)el.textContent=t}
const heart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20 4 12C-2 5 7 0 12 6 17 0 26 5 20 12Z"/></svg>'
export const flash='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2 5 13h6l-1 9 9-12h-6Z"/></svg>'

// Run in the same observation theatre as Eunwoo. The map, generated
// actors and outcome journal are all separate from the player's island.
export function mountMirStage(modal,map,audio){
  const q=s=>modal.querySelector(s)
  const canvas=q('.stage'),content=q('.roadContent'),line=q('.roadLine')
  const title=q('h2'),flag=q('.eraMark'),actions=q('.roadActions'),note=q('.roadNote')
  const face=line.querySelector('canvas')
  let w,phase,route,until,hold=0,focus,painted=false,head='',active=true
  let flashTime=0
  const results={}
  function frameText(id,headline,body,commands,tip=''){
    phase=id
    modal.dataset.scene='mir-'+id
    write(title,headline)
    content.innerHTML=body
    content.hidden=!body
    line.hidden=!!body
    actions.innerHTML=commands
    actions.hidden=!commands
    write(note,tip);note.hidden=!tip
    const s=getStats(w)
    write(flag,s.year+'년 '+s.season)
    const first=actions.querySelector('button')
    if(first&&document.activeElement!==q('header button'))first.focus({preventScroll:true})
    painted=false;head=''
  }
  function track(id){
    focus=id
    map.observe(id,false)
    map.observing.story=true
    map.observing.factor=modal.clientHeight<490?.8:.94
    map.transition=null
    map.t=w.time
    painted=false
  }
  function advance(dt){
    const old=Math.floor(w.time)
    advanceMir(w,dt)
    if(Math.floor(w.time)!==old)map.sync(w,false)
  }
  function seek(t,id){
    // Simulate skipped days without drawing hundreds of intermediate frames.
    // Walk the last few seconds so the actors arrive in their actual seats.
    if(w.time<t-9)advance(t-9-w.time)
    while(t-w.time>1e-7){
      const step=Math.min(t-w.time,.125)
      advance(step)
      map.movePeople(w,step,step)
    }
    track(id)
  }
  function effect(power){
    const patient=map.people.get(10)
    if(!map.reduce)map.fx.add(power,patient.x,patient.y)
    audio.play(power)
    painted=false
  }
  function start(rewind=false){
    w=createMir()
    route=null;hold=0;head='';flashTime=0
    map.center();map.people.clear();map.era=undefined;map.sync(w,false)
    audio.sing(null)
    if(rewind){
      seek(18,10)
      choice()
    }else{
      seek(10.65,10)
      frameText('intro','함께 지을 집','',btn('skip','선택으로 '+svg('chev')))
    }
  }
  function choice(){
    const options=routes.map(k=>{
      const name=k==='bless'?'축복한다':k==='care'?'아린에게 맡긴다':'또 벼락을 친다'
      const icon=k==='bless'?heart:k==='care'?svg('people'):flash
      return btn(k,icon+'<span>'+name+'</span>'+(results[k]?'<i aria-label="본 결말">✓</i>':''))
    }).join('')
    const health=Math.round(mirResult(w).health)
    frameText('choice','미르가 쓰러진 날','<h3>미르의 운명을 고르세요</h3><p>벼락을 맞은 미르가 실려 왔습니다. 체력 '+health+'/100</p>',
      options,Object.keys(results).length?'같은 순간으로 돌아왔습니다. 다른 선택을 해 보세요.':'내 섬의 시간은 잠시 멈춥니다.')
  }
  function decide(key){
    route=key
    audio.unlock()
    if(key==='bolt'){
      // Leave the patient visible until the flash has reached the bed.
      hold=.68
      frameText('play','두 번째 벼락','<h3>미르</h3>','')
      effect('bolt')
      return
    }
    if(!chooseMir(w,key).ok)return
    map.sync(w,false)
    if(key==='care'){
      seek(38.7,10)
      until=46
      frameText('play','단우가 지키던 병상','',btn('skip','장면 넘기기 '+svg('chev')))
    }else{
      effect('bless')
      until=24
      frameText('play','다시 일어설 힘','',btn('skip','장면 넘기기 '+svg('chev')))
    }
  }
  function loss(){
    hold=0
    chooseMir(w,'bolt')
    map.sync(w,false)
    track(13)
    until=25
    frameText('play','미르를 잃은 단우','',btn('skip','장면 넘기기 '+svg('chev')))
  }
  function after(){
    if(route==='care')seek(49,10)
    const r=mirResult(w)
    const heading=r.deathAt?'미르가 세상을 떠났습니다.':r.careAt?'두 사람이 곁을 지켰습니다.':'미르가 일찍 퇴원했습니다.'
    const detail=r.deathAt?'미르와 대화를 나눴던 단우는 그날을 기억합니다.':
      r.careAt?esc(r.healerName)+'이 상처를 돌봤고 '+esc(r.visitorName)+'는 병상 곁에 남았습니다.':
      '단우가 병문안을 오기 전에 미르가 먼저 일어났습니다.'
    frameText('after',r.deathAt?'남겨진 사람':'병상을 떠난 날','<h3>'+heading+'</h3><p>'+detail+'</p>',next('단우를 따라간다'))
  }
  function pair(){
    // Find the first courtship, without dictating its partner or dialogue.
    while(!mirResult(w).danwooCourtAt&&w.time<110)advance(1)
    const r=mirResult(w)
    if(!r.danwooCourtAt){ending();return}
    seek(r.danwooCourtAt+4.6,13)
    until=r.danwooCourtAt+10.6
    const other=map.people.get(map.people.get(13).p.companionId)
    frameText('pair','단우와 '+(other?.p.name||'이웃'),'',
      next('두 사람의 미래'))
  }
  function ending(){
    while(!mirResult(w).danwooChildAt&&w.time<269)advance(1)
    const r=mirResult(w)
    const child=r.danwooChildId
    if(child)seek(r.danwooChildAt+3.7,child)
    else track(13)
    until=w.time+(route==='care'?.25:5.2)
    results[route]=r
    const all=Object.keys(results).length===3
    const names='단우와 '+esc(r.danwooPartnerName||'이웃')
    const born=child?'아기 '+esc(r.danwooChildName)+'의 첫날':names+'의 집'
    const comparison=Object.keys(results).length>1?
      '<div class="mirLedger">'+routes.map(k=>{
        const rec=results[k]
        return '<span'+(k===route?' class="current"':'')+'>'+labels[k]+'<b>'+esc(rec?.danwooChildName||'미지의 삶')+'</b></span>'
      }).join('')+'</div>':''
    const endingLine=all?'세 번의 선택이 단우의 가족을 바꿨습니다.':names+' 사이에서 새 생명이 태어났습니다.'
    frameText('end',names,'<h3>'+born+'</h3><p>'+endingLine+'</p>'+comparison,
      btn('later',route==='care'?'미르의 약속':'두 살까지')+btn('again',all?'다시 선택':'다른 선택')+btn('share','카드 저장'),
      '선택한 결말 '+Object.keys(results).length+' / 3')
    audio.play('upgrade')
  }
  function later(){
    if(route==='care'&&phase==='end'&&w.talk?.topic==='thanks'&&w.time<125){
      seek(125.2,10)
      until=133.95
      frameText('promise','병문안을 기억한 미르','',next('다솜이 두 살이 되면'))
      return
    }
    const child=results[route].danwooChildId
    if(!child)return
    // His own childcare shift starts at a different time in each family.
    seek(route==='bolt'?282.5:293.5,child)
    until=route==='bolt'?290.9:298.92
    const r=results[route]=mirResult(w)
    const name=map.people.get(child).p.name
    const healer=map.people.get(10)?.p.job==='healer'
    const tip=r.promiseAt?'“다음엔 내가 네 곁을 지킬게.” 약속을 한 미르는 약초꾼이 됐습니다.':
      healer?'한때 병상에 누워 있던 미르는 이제 약초꾼입니다.':
      '단우와 '+r.danwooPartnerName+'의 아이가 두 살이 됐습니다.'
    frameText('later','두 살이 된 '+name,'',btn('again','다른 선택 보기')+btn('share','카드 저장'),tip)
  }
  function speak(){
    const a=map.people.get(focus)
    if(!a||line.hidden)return
    const b=map.people.get(a.with)
    const actor=a.bedside?.speaker||((b?.quote&&b.with===a.id)?b:a)
    const grief=phase==='play'&&route==='bolt'
    const thought=grief?mirResult(w).griefThought:actor.quote||
      (phase==='play'&&route==='care'?'약초를 챙긴 아린이 오고 있다.':mindView(w,actor.p).thought)
    const mode=grief?'그리움':actor.bedside?'병상 돌봄':actor.careSeat?'걸음마':actor.quote?'대화':actor.p.activity==='hospital'?'회복 중':'속마음'
    write(q('.roadLine small'),actor.p.name+' · '+mode)
    write(q('.roadLine strong'),thought)
    const key=[actor.id,actor.face?.expression,Math.floor(w.time*10)].join(':')
    if(head!==key){drawBust(face.getContext('2d'),actor.p,w.era,actor.face);head=key}
  }
  function frame(dt){
    if(!active||!loadPlate(w.era).naturalWidth)return
    let step=0
    const elapsed=Math.min(Math.max(dt,0),.24)
    if(phase==='intro'){
      // Keep the camera on the two friends through the impact. The next
      // simulation step sends the patient to a different part of the map.
      if(w.time<17){
        if(flashTime){
          flashTime-=elapsed
          if(flashTime<=0){
            flashTime=0;map.fx.all=[]
            seek(17.025,10)
            write(title,'미르가 쓰러진 날')
            line.hidden=false
          }
        }else{
          step=Math.min(elapsed,16.99-w.time)
          advance(step)
          if(w.time>=16.98999){
            flashTime=.59
            line.hidden=true
            effect('bolt')
          }
        }
      }else{
        step=Math.min(elapsed,18-w.time)
        advance(step)
      }
      if(w.time>=18)choice()
    }else if(hold>0){
      hold-=elapsed
      if(hold<=0)loss()
    }else if(['play','pair','end','promise','later'].includes(phase)&&until>w.time){
      step=Math.min(elapsed,until-w.time)
      advance(step)
      if(phase==='play'&&w.time>=until){after();step=0}
    }
    const changed=map.w!==canvas.clientWidth||map.h!==canvas.clientHeight
    if(changed)map.resize()
    if(changed||canvas.snapWidth!==canvas.width||canvas.snapHeight!==canvas.height){
      map.observing.snap=true;painted=false
    }
    if(!painted||step||hold||flashTime||map.fx.all.length||map.transition){
      map.paint(w,Math.min(.14,elapsed),step)
      painted=true;canvas.snapWidth=canvas.width;canvas.snapHeight=canvas.height
      speak()
    }
  }
  async function click(id){
    if(!active||!id)return
    if(phase==='intro'&&id==='skip'){
      flashTime=0;seek(18,10);map.fx.all=[];choice()
    }else if(phase==='choice'&&routes.includes(id))decide(id)
    else if(phase==='play'&&id==='skip'&&!hold){
      seek(until,focus);map.fx.all=[];after()
    }else if(phase==='after'&&id==='next')pair()
    else if(phase==='pair'&&id==='next')ending()
    else if((phase==='end'&&id==='later')||(phase==='promise'&&id==='next'))later()
    else if((phase==='end'||phase==='later')&&id==='again')start(true)
    else if((phase==='end'||phase==='later')&&id==='share'){
      const button=actions.querySelector('[data-mir=share]')
      button.disabled=true
      try{
        const result=await shareMirCard(canvas,results,route)
        if(active&&button.isConnected&&result!=='cancelled')write(note,result==='shared'?'카드를 공유했습니다.':'이야기 카드 한 장을 저장했습니다.')
      }catch{
        if(active&&button.isConnected)write(note,'카드를 저장하지 못했습니다. 다시 시도해 주세요.')
      }finally{button.disabled=false}
    }
  }
  start()
  return {frame,click,close(){active=false;actions.hidden=false}}
}
