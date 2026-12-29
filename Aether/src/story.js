import {getPerson,YEAR,SEASONS} from './sim.js'
import {sharedStory,storyPartners} from './bonds.js'
import {esc,svg} from './hud.js'
import {portrait} from './portraits.js'
import './story.css'

function role(p,q){
  if(p.partnerId===q.id||q.partnerId===p.id)return '부부'
  if(p.parents.includes(q.id)||p.children.includes(q.id))return '가족'
  if(p.parents.some(id=>q.parents.includes(id)))return '가족'
  if(p.crushId===q.id||q.crushId===p.id)return '호감'
  if(p.links?.some(f=>f.id===q.id)&&q.links?.some(f=>f.id===p.id))return '친구'
  return '이웃'
}
function together(p,q){
  if(p.visitId===q.id||q.visitId===p.id)return '병문안 중'
  if(p.talkId===q.id)return '대화 중'
  if(p.companionId===q.id)return '두 사람이 함께 있는 중'
  return ''
}
const label=(p,q)=>role(p,q)+(together(p,q)?' · '+together(p,q):'')
export function storyAction(w,p){
  const ids=storyPartners(w,p.id)
  const id=ids.find(i=>getPerson(w,i))
  if(!id)return ''
  const q=getPerson(w,id)
  const text=esc(p.name)+' · '+esc(q.name)
  return '<button class="storyAction" data-act="story:'+p.id+':'+q.id+'"><span>'+text+'</span><b>두 사람의 이야기 '+svg('chev')+'</b></button>'
}
export function refreshStoryAction(w,p){
  const wrap=document.querySelector('#joinStory')
  if(!wrap)return
  const html=storyAction(w,p)
  if(html!==wrap.cached){wrap.innerHTML=html;wrap.cached=html}
}
function face(q){
  const meta=q.diedAt!=null?'향년 '+q.age+'세':q.age+'세'
  return '<button class="subject" data-act="person:'+q.id+'">'+portrait(q)+'<strong>'+esc(q.name)+'</strong><small>'+meta+'</small></button>'
}
function events(w,p,q){
  const rows=sharedStory(w,p.id,q.id)
  if(!rows.length)return '<p>두 사람이 함께 보낸 일은 앞으로 이곳에 기록됩니다.</p>'
  // A promise kept is also a bedside visit, a wedding is also a declaration.
  // Describe the more specific outcome once when both happen on the same tick.
  const consumed={visit:'kept',love:'marry'}
  const visible=rows.filter(({at,kind},i)=>!consumed[kind]||rows[i+1]?.at!==at||rows[i+1]?.kind!==consumed[kind])
  return '<ol class="milestones">'+visible.reverse().map(({at,kind,label,text,childId})=>{
    const when=(Math.floor(at/YEAR)+1)+'년 '+SEASONS[Math.floor(at/(YEAR/4))%4]
    const child=childId&&p.id!==childId&&q.id!==childId&&getPerson(w,childId)
    const go=child?'<button class="nextGeneration" data-act="person:'+childId+'">'+esc(child.name)+'의 삶 보기 '+svg('chev')+'</button>':''
    return '<li data-kind="'+kind+'"><div><b>'+esc(label)+'</b><small>'+when+'</small></div><p>'+esc(text)+'</p>'+go+'</li>'
  }).join('')+'</ol>'
}
export function storyContent(w,ids){
  const [a,b]=ids,p=getPerson(w,a),q=getPerson(w,b)
  if(!p||!q)return '<p>두 사람의 기록이 남아 있지 않습니다.</p>'
  const dead=p.diedAt!=null||q.diedAt!=null
  const living=p.diedAt==null?p:q.diedAt==null?q:null
  const follow=!dead?
    '<button class="action primary pairStart" data-act="pair:'+a+':'+b+'">'+svg('eye')+' 두 사람 따라가기</button>':
    living?'<button class="action primary pairStart" data-act="witness:'+living.id+'">'+esc(living.name)+' 곁으로</button>':''
  const others=[...new Set([b,...storyPartners(w,a)])].map(id=>getPerson(w,id)).filter(i=>i&&i.id!==a)
  const switcher=others.length<2?'':'<label class="chooseStory"><span>다른 인연</span><select aria-label="함께 볼 주민" id="chooseStory">'+
    others.map(o=>'<option value="'+o.id+'" '+(o.id===b?'selected':'')+'>'+esc(o.name)+' · '+role(p,o)+(o.diedAt!=null?' †':'')+'</option>').join('')+'</select></label>'
  return '<div class="pairHeads">'+face(p)+'<div class="related">'+label(p,q)+'</div>'+face(q)+'</div>'+
    follow+switcher+'<div id="memorialEvents">'+events(w,p,q)+'</div>'
}
export function syncStory(w,ids){
  const root=document.getElementById('shared')
  if(!root)return
  const p=getPerson(w,ids[0]),q=getPerson(w,ids[1])
  if(!p||!q){root.textContent='두 사람의 기록이 남아 있지 않습니다.';return}
  const key=[p.age,q.age,p.diedAt,q.diedAt,label(p,q),storyPartners(w,p.id).slice().sort((a,b)=>a-b).join('/')].join('|')
  const prev=root.stamp
  root.stamp=key
  if(prev===undefined)return
  if(key!==prev&&document.activeElement?.id!=='chooseStory'){
    root.innerHTML=storyContent(w,ids)
    root.last=null
    return
  }
  if(key!==prev)root.stamp=prev
  const el=root.querySelector('#memorialEvents')
  if(!el)return
  const next=events(w,p,q)
  if(next!==root.last){root.last=next;el.innerHTML=next}
}
