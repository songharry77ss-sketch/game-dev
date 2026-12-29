import {getPerson,researchInfo,researchLeads} from './sim.js'
import {esc,svg} from './hud.js'
import {portrait} from './portraits.js'
import './discoveries.css'

export function lastResearch(w){
  const log=w.logs.find(l=>l.type==='research'&&l.personId)
  const p=log&&getPerson(w,log.personId)
  if(!p)return ''
  return '<button class="lastResearch" data-act="person:'+p.id+'">'+portrait(p)+
    '<span><small>최근 연구 · '+esc(p.name)+'</small>'+esc(log.text)+'</span>'+svg('chev')+'</button>'
}
export function proposals(w,i){
  if(i!==w.era)return ''
  return '<div class="proposals" hidden><div class="leadHead"><strong>누구에게 맡길까요?</strong><small>선택 사항</small></div>'+
    '<div class="leadList" role="group" aria-label="연구를 이끌 주민"></div><p class="leadNote" role="status" hidden></p></div>'
}
export function selectedLead(section){
  return section?.querySelector('.leadList button[aria-pressed="true"]')?.dataset
}
export function selectLead(section,uid){
  const note=section.querySelector('.leadNote')
  let pressed=false
  for(const el of section.querySelectorAll('.leadList button')){
    const active=+el.dataset.uid===uid&&el.getAttribute('aria-pressed')!=='true'
    el.setAttribute('aria-pressed',String(active))
    if(active){
      pressed=true
      note.textContent=el.dataset.detail
    }
  }
  note.hidden=!pressed
  section.querySelector('.studyBuy button').textContent=pressed?'맡기기':'연구하기'
  if(pressed)section.querySelector('.studyBuy').scrollIntoView({block:'nearest'})
}
export function updateProject(w,section){
  const index=+section.dataset.project
  const buy=section.querySelector('.studyBuy button')
  buy.disabled=!researchInfo(w,index).available
  const strip=section.querySelector('.proposals')
  if(!strip)return
  const proposals=researchLeads(w,index)
  const list=strip.querySelector('.leadList')
  const signature=JSON.stringify(proposals.map(p=>[p.token,p.name]))
  if(signature===strip.signature)return
  const chosen=selectedLead(section)
  // Do not let a moving roster turn a deliberate choice into a purchase
  // with a different specialist. Keep a stale proposal until it is cleared.
  if(chosen&&!proposals.some(p=>p.token===chosen.token)){
    const note=strip.querySelector('.leadNote')
    note.hidden=false
    note.textContent='주민의 상황이 달라졌습니다. 담당자를 다시 골라 주세요.'
    section.querySelector('.studyBuy button').textContent='다시 선택'
    strip.signature=null
    return
  }
  strip.signature=signature
  strip.hidden=!proposals.length
  const focus=list.contains(document.activeElement)?document.activeElement.dataset.uid:null
  list.innerHTML=proposals.map(lead=>{
    const p=getPerson(w,lead.id)
    const selected=chosen?.token===lead.token
    return '<button data-act="lead:'+index+':'+p.id+'" data-uid="'+p.id+'" data-token="'+esc(lead.token)+'" data-detail="'+esc(lead.detail)+'" aria-pressed="'+selected+'" title="'+esc(lead.detail)+'">'+
      portrait(p)+'<b>'+esc(p.name)+'</b><small>'+esc(lead.job)+'</small><em>'+esc(lead.label)+'</em></button>'
  }).join('')
  if(focus)list.querySelector('[data-uid="'+focus+'"]')?.focus({preventScroll:true})
}
