import {esc,svg} from './hud.js'
import {drawQuoteCard} from './quoteCard.js'
import {shareStoryCard} from './mirCard.js'
import './lineReader.css'

const gate=document.createElement('dialog')
gate.id='lines'
gate.setAttribute('aria-labelledby','linesTitle')
gate.setAttribute('aria-describedby','linesNote')
gate.innerHTML='<header><div><h2 id="linesTitle">지난 말</h2><p id="linesNote"></p></div>'+
  '<button data-reader="close" aria-label="관찰 화면으로 돌아가기" autofocus>'+svg('close')+'</button></header>'+
  '<ol tabindex="0" aria-label="관찰 중 지나간 대화와 소식"></ol>'+
  '<section hidden><canvas width="1" height="1" role="img"></canvas>'+
  '<div><button data-reader="save">공유 또는 저장</button><p role="status"></p>'+
  '<button data-reader="back">'+svg('back')+' 목록으로</button></div></section>'
document.body.append(gate)
const pick=q=>gate.querySelector(q)
const heading=pick('h2'),note=pick('#linesNote'),list=pick('ol'),preview=pick('section')
const canvas=pick('canvas'),save=pick('[data-reader="save"]'),status=pick('[role="status"]')
const types={say:'대화',song:'노래',mind:'속마음'}
let visit=null,selected=null,sharing=false
export function readingLines(){return gate.open}

function row(item,i,people,when){
  let markup=when?'<li class="stamp">'+esc(item.date)+'</li>':''
  const line=esc(item.words)
  if(item.kind==='news')return markup+'<li class="news"><b>'+esc(item.title)+'</b><span>'+line+'</span></li>'
  const id=item.person.id
  const name=esc(item.person.name)
  const active=people.get(id)
  const target=active?'<button data-reader="follow" data-id="'+id+'" aria-label="'+esc(active.p.name)+' 따라가기">'+name+svg('chev')+'</button>':'<b>'+name+'</b>'
  return markup+'<li class="entry '+item.kind+'"><div>'+target+'<small>'+types[item.kind]+'</small></div>'+
    '<p>'+line+'</p><button data-reader="card" data-n="'+i+'" aria-label="'+name+'의 '+types[item.kind]+' 엽서 미리 보기">엽서</button></li>'
}

function showList(){
  heading.textContent='지난 말'
  note.textContent='관찰을 마치면 사라져요. 이름을 누르면 따라갑니다.'
  preview.hidden=true
  list.hidden=false
  if(selected){
    list.scrollTop=selected.scroll
    selected.button.focus({preventScroll:true})
    selected=null
  }
  canvas.width=canvas.height=1
  canvas.removeAttribute('aria-label')
  status.textContent=''
}

export function openLines(map,follow,resume){
  const entries=map.observing?.lines
  if(!entries?.length||gate.open)return false
  visit={entries,follow}
  showList()
  list.innerHTML=entries.map((entry,i)=>row(entry,i,map.people,entry.date!==entries[i-1]?.date)).join('')
  gate.showModal()
  list.scrollTop=list.scrollHeight
  gate.onclose=()=>{
    if(gate.open)return
    resume()
    visit=selected=null
    showList()
    list.replaceChildren()
  }
  return true
}

function showCard(button){
  const entry=visit.entries[+button.dataset.n]
  if(!entry?.person)return
  drawQuoteCard(canvas,entry)
  selected={button,scroll:list.scrollTop}
  canvas.setAttribute('aria-label',entry.date+' · '+entry.person.name+' · '+entry.words)
  heading.textContent='한마디 엽서'
  note.textContent='사진에 담긴 이름과 문장을 확인하세요.'
  list.hidden=true
  preview.hidden=false
  status.textContent='1080 × 1350 PNG'
  save.focus({preventScroll:true})
}

async function share(){
  if(!selected||sharing)return
  const request=selected
  sharing=true
  save.disabled=true
  status.textContent='엽서를 준비하고 있어요.'
  try{
    const result=await shareStoryCard(canvas,'에테르 섬 - 한마디 엽서.png')
    if(request===selected)status.textContent=result==='downloaded'?'PNG 다운로드를 요청했어요.':result==='cancelled'?'공유를 취소했어요.':'엽서를 공유했어요.'
  }catch{
    if(request===selected)status.textContent='사진을 내보내지 못했어요. 다시 시도해 주세요.'
  }finally{
    sharing=false
    save.disabled=false
    if(request===selected&&gate.open)save.focus({preventScroll:true})
  }
}
gate.addEventListener('click',event=>{
  const btn=event.target.closest('[data-reader]')
  if(!btn||!visit||!gate.open)return
  switch(btn.dataset.reader){
    case 'close':gate.close();return
    case 'follow':{
      const follow=visit.follow
      gate.close()
      follow(+btn.dataset.id)
      return
    }
    case 'card':showCard(btn);return
    case 'save':share();return
    case 'back':showList();return
  }
})
gate.addEventListener('cancel',event=>{
  if(selected){
    event.preventDefault()
    showList()
  }
})
