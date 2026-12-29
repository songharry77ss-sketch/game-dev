import { esc, svg } from './hud.js'
import { portrait } from './portraits.js'

const labels = {
  mother:'엄마', father:'아빠', parent:'부모', self:'본인', partner:'배우자',
  daughter:'딸', son:'아들', child:'자녀'
}
const pages = new WeakMap()
const size = 4

// Birth records and the founding families use different parent orders.
// A spouse is not necessarily a child's other parent after remarriage.
export function kinPage(w,p,requested=0) {
  const people = new Map(), names = new Set(), repeated = new Set()
  for(const q of [...w.people,...w.dead]){
    people.set(q.id,q)
    if(names.has(q.name))repeated.add(q.name)
    names.add(q.name)
  }
  const relative = (id,kind)=>{
    const q=people.get(id)
    let role=kind
    if(kind==='parent')role=q?.sex==='여'?'mother':q?.sex==='남'?'father':'parent'
    if(kind==='child')role=q?.sex==='여'?'daughter':q?.sex==='남'?'son':'child'
    return {id,person:q,role,duplicate:!!q&&repeated.has(q.name)}
  }
  const ids = list=>[...new Set(list)].filter(id=>id!==p.id&&Number.isSafeInteger(id)&&id>0)
  const parents = ids(p.parents).map(id=>relative(id,'parent'))
  if(parents[1]?.role==='mother'&&parents[0].role!=='mother')parents.reverse()
  // The simulation appends each birth. Keep new babies on the first page.
  const children = ids(p.children).reverse()
  const count=children.length, total=Math.max(1,Math.ceil(count/size))
  const page=Math.max(0,Math.min(requested,total-1))
  return {parents,self:relative(p.id,'self'),partner:p.partnerId?relative(p.partnerId,'partner'):null,
    children:children.slice(page*size,page*size+size).map(id=>relative(id,'child')),count,page,total}
}

function card({id,person:q,role,duplicate},historical=false) {
  const button=q&&role!=='self'
  const tag=button?'button':'div'
  const link=button?' type="button" data-act="person:'+id+'"':''
  const label=historical?'당시 배우자':labels[role]
  const age=q?.diedAt!=null?'사망 · '+q.age+'세':q?q.age+'세':'기록 없음'
  const caption=label+' '+(q?esc(q.name)+' ':'')+(duplicate||!q?'주민 번호 '+id+' · ':'')+age
  const serial=duplicate||!q?'<span class="kinSerial">#'+id+'</span>':''
  return '<'+tag+' class="kinCard" data-kin-role="'+role+'" data-kin-id="'+id+'"'+
    ' data-kin-sex="'+esc(q?.sex)+'"'+(button?' aria-label="'+caption+'"':'')+link+'>'+
    (q?portrait(q):'')+'<span class="kinInfo"><span class="kinRole">'+label+'</span>'+
    '<b>'+esc(q?.name)+serial+'</b><span class="kinAge">'+age+'</span></span>'+
    (button?svg('chev'):'')+'</'+tag+'>'
}

function content(tree,p) {
  const {parents,self,partner,children,count,page,total}=tree
  const branch=(group,kind)=>'<div class="kinGroup '+kind+(group.length===1?' kinSingle':'')+'">'+
    group.map(item=>card(item)).join('')+'</div>'
  const adults=parents.length?branch(parents,'kinParents'):'<div class="kinEmpty">부모 기록 없음</div>'
  const kids=count?'<div class="kinCount">자녀 '+count+'명</div>'+branch(children,'kinChildren'):''
  const pager=total>1?'<div class="kinPager">'+
    '<button type="button" data-kin-page="-1" '+(page===0?'disabled':'')+'>이전</button>'+
    '<span aria-live="polite">'+(page+1)+' / '+total+'</span>'+
    '<button type="button" data-kin-page="1" '+(page===total-1?'disabled':'')+'>다음</button></div>':''
  const empty=p.age<18?'':[partner?'':'배우자 없음',count?'':'자녀 없음'].filter(Boolean).join('　·　')
  return adults+card(self)+kids+pager+
    (partner?'<div class="kinPartner">'+card(partner,p.diedAt!=null)+'</div>':'')+
    (empty?'<div class="kinEmpty">'+empty+'</div>':'')
}

export function familyPanel(p) {
  return '<h3 id="familyTitle">가족</h3><section id="familyTree" aria-labelledby="familyTitle" data-kin-root="'+p.id+'"></section>'
}

// Only replace this section when the visible relatives change. In particular,
// do not lose pending edits, portrait canvases or focus on each simulation tick.
export function syncFamily(root,w,p) {
  if(!root)return
  const tree=kinPage(w,p,pages.get(p))
  const html=content(tree,p)
  if(root.lastKin===html)return
  const focus=root.contains(document.activeElement)?document.activeElement.dataset:null
  root.lastKin=html
  root.innerHTML=html
  if(focus?.kinId)root.querySelector('[data-kin-id="'+focus.kinId+'"]')?.focus({preventScroll:true})
  if(focus?.kinPage){
    const target=root.querySelector('[data-kin-page="'+focus.kinPage+'"]:enabled')??root.querySelector('[data-kin-page]:enabled')
    target?.focus({preventScroll:true})
  }
  root.onclick=e=>{
    const move=e.target.closest('[data-kin-page]')
    if(!move||move.disabled)return
    pages.set(p,tree.page+Number(move.dataset.kinPage))
    syncFamily(root,w,p)
  }
}
