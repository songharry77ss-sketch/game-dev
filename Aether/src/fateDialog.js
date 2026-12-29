import {foretell,horizon} from './fate.js'
import {drawBust} from './villagers.js'
import {expression} from './encounters.js'
import {esc} from './hud.js'
import './fate.css'

const dialog=document.createElement('dialog')
const emblem=power=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+
  (power==='bolt'?'M14 2 4 14h7l-1 8L20 9h-8Z':
  'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2')+'"/></svg>'
dialog.id='fates'
dialog.setAttribute('aria-labelledby','fateName')
document.body.append(dialog)
export function seeingFates(){return dialog.open}

export function showFates(w,id){
  const p=w.people.find(p=>p.id===id)
  if(!p||dialog.open)return
  const stories=['bless','bolt'].map(k=>foretell(w,id,k,expression))
  const eye=story=>{
    const {power,status,health,cost,line,locked,dead}=story
    const name=power==='bolt'?'벼락':'축복'
    const action=power==='bolt'?'벼락 내리기':'축복하기'
    return '<article class="'+power+'"><h3>'+emblem(power)+name+'</h3>'+
      '<canvas width="250" height="250" aria-hidden="true"></canvas>'+
      (locked?'<p>'+esc(locked)+'</p>':'<b>'+esc(status)+'</b><small>건강 '+health+'</small><p>'+esc(line)+'</p>')+
      '<button '+(locked?'disabled':'data-act="enact:'+power+':'+id+'"')+'>'+action+
      (locked?'':'<small>신앙 −'+cost+(dead?' · 사망':'')+'</small>')+'</button></article>'
  }
  dialog.innerHTML='<h2 id="fateName">'+esc(p.name)+'의 두 운명</h2><p>지금 개입하면 '+horizon+'초 뒤에 무슨 일이 생길까?</p>'+
    '<section>'+stories.map(eye).join('')+'</section>'+
    '<footer>미리 보는 동안 섬의 시간은 멈춥니다. <br>선택한 권능만 지금 사용합니다.</footer>'+
    '<button data-act="dismissFates" autofocus>개입하지 않고 지켜보기</button>'
  dialog.showModal()
  stories.forEach((s,i)=>{
    const person=s.person||p, canvas=dialog.querySelectorAll('canvas')[i]
    const face={time:s.time??w.time,expression:s.dead?'sad':s.expression??expression(person,w)}
    if(s.dead||s.locked)canvas.className='dim'
    drawBust(canvas.getContext('2d'),person,s.era??w.era,face)
  })
}
export function dismissFates(){dialog.close()}
