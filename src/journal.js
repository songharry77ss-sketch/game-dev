// In-game conversation portraits captured by tools/portraits.mjs --journal.
import manbok from './journal/0.jpg?inline'
import fortune from './journal/1.jpg?inline'
import live from './journal/2.jpg?inline'
import yeoul from './journal/3.jpg?inline'
import danbi from './journal/4.jpg?inline'
import {exposeStrip,printStrip} from './photostrip.js'
import {saveWalkPass} from './walk-pass.js'
export const portraits=[manbok,fortune,live,yeoul,danbi]
const clues=['첫 공연을 준비하는 단소 소리','카드 석 장에 담긴 오늘의 운세','11번 출구 북쪽에서 생방송 중','횡단보도 신호음에서 찾은 박자','강남스퀘어의 보행자 팀 중계']
const $=id=>document.getElementById(id)

export function makeJournal(people,p,navigate,clear){
  const {actors,met}=people
  const rows=actors.map((actor,index)=>{
    const el=document.createElement('button')
    el.innerHTML='<img alt=""><span><strong></strong><small></small><em hidden></em></span><b></b>'
    el.querySelector('img').src=portraits[index]
    el.querySelector('strong').textContent=actor.name
    const detail=el.querySelector('small')
    detail.id='resident-detail-'+index
    el.setAttribute('aria-describedby',detail.id)
    el.onclick=()=>navigate(actor)
    $('residents').append(el)
    $('journalTally').lastElementChild.append(document.createElement('i'))
    return el
  })
  function confirm(show){
    $('resetBook').hidden=!show
    $('saveTools').hidden=show
    if(show)$('keepBook').focus()
  }
  function open(){
    confirm(false)
    const complete=met.size===actors.length
    $('journalTally').firstElementChild.textContent=complete?'다섯 사람을 모두 만났어요':met.size+' / '+actors.length+'명과 대화'
    const bars=$('journalTally').lastElementChild.children
    $('journalIntro').textContent=complete?'다시 만나면 새로운 이야기를 들을 수 있어요.':'찾고 싶은 사람을 고르세요. 화살표를 따라가서 말을 걸어 보세요.'
    $('walkTally').hidden=!met.size
    $('walkTally').firstElementChild.textContent='산책 이야기  '+people.walked+' / '+actors.length
    $('walkTally').querySelector('span').textContent=people.walked===actors.length?'모두와 함께 걸었어요!':'같이 11m 걸으면 이야기가 열려요.'
    $('walkPass').hidden=!people.walked
    rows.forEach((el,i)=>{
      const a=actors[i],line=people.lastLine(a)
      bars[i].classList.toggle('lit',i<met.size)
      el.classList.toggle('visited',met.has(a.name))
      el.querySelector('small').textContent=line?'“'+line+'”':clues[i]
      const text=people.memory(a),extra=el.querySelector('em')
      extra.hidden=!text
      extra.id='walk-story-'+i
      extra.textContent=text?'11 m  ·  '+text:''
      el.setAttribute('aria-describedby','resident-detail-'+i+(text?' '+extra.id:''))
      const distance=Math.round(Math.hypot(p.x-a.x,p.z-a.z))
      el.querySelector('b').textContent=distance+' m ›'
      el.setAttribute('aria-label',a.name+' · '+(line?'대화함':'첫 만남')+' · '+distance+'미터 · 길 찾기')
    })
    $('saveState').textContent=people.saved?'이 브라우저에 자동 저장':'저장소를 사용할 수 없어 이번 플레이에만 기록됩니다.'
    $('clearBook').hidden=!met.size&&people.saved
  }
  $('walkPass').onclick=async()=>{
    const save=$('walkPass')
    if(!people.walked||save.disabled)return
    const entries=actors.map((a,i)=>({portrait:rows[i].querySelector('img'),
      name:a.name,line:people.memory(a),clue:clues[i]}))
    save.disabled=true
    try{
      await saveWalkPass(entries,document.querySelector('#loader .arrival'))
    }catch{
      if(!save.hidden)$('saveState').textContent='수첩 사진 저장에 실패했습니다. 다시 눌러 주세요.'
    }finally{save.disabled=false}
  }
  $('clearBook').onclick=()=>confirm(true)
  $('keepBook').onclick=()=>{confirm(false);$('clearBook').focus()}
  $('confirmClear').onclick=()=>{
    const saved=people.resetProgress()
    clear()
    open()
    $('saveState').textContent=saved?'대화와 산책 기록을 지웠습니다.':'브라우저에 저장된 기록을 지우지 못했습니다.'
    $('close').focus()
  }
  return open
}

// Keep Korean words together and avoid leaving a short word by itself.
function writeQuote(ctx,quote,width,portrait){
  const size=portrait?35:29,maxWidth=Math.min(825,width-76)
  const font='800 '+size+'px "Noto Sans KR Variable",sans-serif'
  ctx.save()
  ctx.font=font
  ctx.textAlign='left'
  const text='“'+quote.line+'”'
  const words=text.split(' '),n=words.length
  const target=ctx.measureText(text).width
  const ideal=target/Math.ceil(target/maxWidth)
  // Break at a clause when the sentence spans two or three lines.
  const best=Array(n+1)
  best[n]={cost:0,lines:[]}
  for(let i=n-1;i>=0;i--){
    for(let j=i+1;j<=n;j++){
      const line=words.slice(i,j).join(' '),w=ctx.measureText(line).width
      if(w>maxWidth&&j>i+1)break
      const ending=j===n||/[.!?,…]$/.test(line)
      const cost=best[j].cost+.79+(ending?0:.17)+((w-ideal)/maxWidth)**2
      if(!best[i]||cost<best[i].cost)best[i]={cost,lines:[line,...best[j].lines]}
    }
  }
  const lines=best[0].lines
  const step=Math.round(size*1.42)
  const upper=-97-(lines.length-1)*step
  ctx.shadowColor='rgba(2,7,12,.88)'
  ctx.shadowBlur=8
  ctx.fillStyle='#ffcf32'
  ctx.fillRect(0,upper-step-18,4,20)
  ctx.font='700 20px "Noto Sans KR Variable",sans-serif'
  ctx.fillText(quote.who,13,upper-step)
  ctx.fillStyle='#fff'
  ctx.font=font
  lines.forEach((line,i)=>ctx.fillText(line,0,upper+i*step,maxWidth))
  ctx.restore()
}

// Copy in the render callback, before WebGL discards the drawing buffer.
// No extra render targets or pixel reads are needed during normal play.
export function printPostcard(scene,place,dark,score=null,mix=null,quote=null){
  const canvas=$('postcard')
  if(canvas.width!==scene.width)canvas.width=scene.width
  if(canvas.height!==scene.height)canvas.height=scene.height
  const {width:w,height:h}=canvas
  const ctx=canvas.getContext('2d')
  ctx.resetTransform()
  // Canvas text state survives the previous export and every slider movement.
  ctx.textAlign='left'
  ctx.drawImage(scene,0,0)
  const unit=Math.min(w,h)/720, margin=32*unit
  let sky=dark?'밤':'낮'
  if(mix){
    const {other,portion}=mix
    const cut=Math.round(w*portion)
    const left=dark?0:cut,right=dark?cut:w
    if(right>left)ctx.drawImage(other,left,0,right-left,h,left,0,right-left,h)
    sky=cut===0?'밤':cut===w?'낮':'낮과 밤'
    if(cut>0&&cut<w){
      ctx.fillStyle='rgba(254,249,228,.83)'
      ctx.fillRect(cut-unit,0,unit*2,h)
    }
  }
  const depth=(quote?(h>w?454:336):200)*unit
  const fade=ctx.createLinearGradient(0,h-depth,0,h)
  fade.addColorStop(0,'rgba(6,12,22,0)')
  if(quote)fade.addColorStop(.55,'rgba(6,12,22,.65)')
  fade.addColorStop(1,'rgba(6,12,22,.90)')
  ctx.fillStyle=fade
  ctx.fillRect(0,h-depth,w,depth)
  ctx.translate(margin,h-margin)
  ctx.scale(unit,unit)
  if(quote)writeQuote(ctx,quote,w/unit,h>w)
  ctx.font=quote?'italic 800 33px "Barlow Condensed", sans-serif':'italic 800 43px "Barlow Condensed", sans-serif'
  ctx.fillStyle='#fff'
  ctx.fillText('GANGNAM',0,-24)
  ctx.fillStyle='#ffcf32'
  ctx.fillText('CITY',ctx.measureText('GANGNAM').width+8,-24)
  ctx.fillStyle='#fff'
  ctx.font='600 15px "Noto Sans KR Variable",sans-serif'
  ctx.fillText(place+'   /   '+sky,0,0,w/unit-232)
  ctx.textAlign='right'
  if(score){
    ctx.fillStyle='#ffcf32'
    ctx.font='italic 800 53px "Barlow Condensed",sans-serif'
    ctx.fillText(score,w/unit-64,-24)
    ctx.fillStyle='#fff'
  }
  ctx.font='500 12px "Noto Sans KR Variable",sans-serif'
  ctx.fillText('지도 © OpenStreetMap 기여자',w/unit-64,0)
  $('photoInfo').textContent=w+' × '+h+'  ·  JPEG'
}

function copyView(scene){
  const canvas=document.createElement('canvas')
  canvas.width=scene.width;canvas.height=scene.height
  canvas.getContext('2d').drawImage(scene,0,0)
  return canvas
}

// Copy the original framebuffer at shutter time. Render the other lighting
// only on request, then composite from two static canvases as the user drags.
export function photoEditor(){
  const mix=$('photoMix'),control=$('splitAmount'),strip=$('lightSplit'),quote=$('quote')
  const cuts=$('fourCuts')
  let photo=null
  function close(){
    if(photo){
      for(const img of [photo.source,photo.other,photo.sheet,photo.reverse])if(img)img.width=1
    }
    photo=null
    cuts.hidden=true
    cuts.setAttribute('aria-pressed','false')
    $('postcard').setAttribute('aria-label','현재 플레이 장면을 담은 여행 사진')
    strip.hidden=mix.hidden=quote.hidden=true
    quote.setAttribute('aria-pressed','false')
    mix.setAttribute('aria-pressed','false')
  }
  function open(scene,label,dark,render,dialogue=null,session=null){
    close()
    photo={source:copyView(scene),label,dark,render,scene,dialogue,session}
    cuts.hidden=!session
    quote.hidden=!dialogue
    quote.setAttribute('aria-pressed',String(!!dialogue))
    control.value=50
    mix.hidden=false
    paint()
  }
  function paint(){
    if(!photo)return
    const {source,label,dark,other}=photo
    const portion=Number(control.value)/100
    control.setAttribute('aria-valuetext','낮 '+control.value+'%, 밤 '+(100-Number(control.value))+'%')
    if(photo.four){
      printStrip($('postcard'),photo.sheet,dark,photo.session.waving,strip.hidden?null:photo.reverse,portion)
      $('photoInfo').textContent='1080 × 1920  ·  JPEG'
      return
    }
    const caption=quote.getAttribute('aria-pressed')==='true'?photo.dialogue:null
    printPostcard(source,label,dark,null,strip.hidden?null:{other,portion},caption)
  }
  quote.onclick=()=>{
    if(!photo?.dialogue)return
    quote.setAttribute('aria-pressed',String(quote.getAttribute('aria-pressed')!=='true'))
    paint()
  }
  // Request each image only once. In particular, dragging the time-of-day
  // control should never draw the 3D scene again.
  function prepare(four,both){
    if(four){
      photo.sheet??=exposeStrip(photo.session,photo.dark)
      if(both)photo.reverse??=exposeStrip(photo.session,!photo.dark)
      return true
    }
    if(!both)return true
    if(!photo.other){
      const {scene,source,render}=photo
      if(scene.width!==source.width||scene.height!==source.height){
        $('photoInfo').textContent='화면 크기가 달라졌습니다. 다시 촬영해 주세요.'
        return false
      }
      photo.other=render(()=>copyView(scene))
    }
    return true
  }
  function switchFormat(four,both){
    if(!photo||four&&!photo.session)return
    try{
      if(!prepare(four,both)){
        if(four||!photo.four)return
        both=false
      }
    }catch{
      $('photoInfo').textContent='새 구성을 불러오지 못했습니다. 현재 사진은 저장할 수 있어요.'
      return
    }
    photo.four=four
    cuts.setAttribute('aria-pressed',String(four))
    $('postcard').setAttribute('aria-label',four?'강남역에서 함께 찍은 한 장과 인물별 세 장을 담은 사진':'현재 플레이 장면을 담은 여행 사진')
    strip.hidden=!both
    mix.setAttribute('aria-pressed',String(both))
    paint()
  }
  cuts.onclick=()=>switchFormat(!photo?.four,!strip.hidden)
  mix.onclick=()=>switchFormat(!!photo?.four,strip.hidden)
  control.oninput=paint
  return {open,close}
}

export function savePostcard(){
  const prefix=$('fourCuts').getAttribute('aria-pressed')==='true'?'Gangnam-City-Four-':'Gangnam-City-'
  $('postcard').toBlob(blob=>{
    if(!blob){$('photoInfo').textContent='저장하지 못했습니다. 다시 촬영해 주세요.';return}
    const url=URL.createObjectURL(blob)
    const link=document.createElement('a')
    link.download=prefix+Date.now()+'.jpg'
    link.href=url
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  },'image/jpeg',.947)
}
