import {YEAR, SEASONS} from './sim.js'
import {drawBust} from './villagers.js'

const width=1080, height=1920
const sans='"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif'
const serif='"Noto Serif KR","AppleMyungjo","Batang","Malgun Gothic",serif'
const ink='#293632', gold='#f7d799'
const palette={bless:'#966020',care:'#30665c',bolt:'#645066'}
const valid=t=>Number.isFinite(t)&&t>=0
const date=t=>valid(t)?(Math.floor(t/YEAR)+1)+'년 '+SEASONS[Math.floor(t/(YEAR/4))%4]:''
const dated=(time,line)=>[date(time),line].filter(Boolean).join('  ·  ')

// The three portraits use the same characters and Stone Age wardrobe as
// the scene. No live save or other playthrough is consulted for a postcard.
const mir={id:10,age:22,sex:'여',job:'farmer'}
const arin={id:6,age:37,sex:'여',job:'healer'}
const danwoo={id:13,age:18,sex:'남',job:'woodcutter'}

function birth(r,key,compare){
  const other=key==='bolt'
  const time=other?r.danwooChildAt:r.childAt
  const parent=other?'단우':'미르'
  const partner=other?r.danwooPartnerName:r.partnerName
  const child=other?r.danwooChildName:r.childName
  if(!valid(time)||!child)return ''
  if(compare&&!other&&partner&&valid(r.marryAt)){
    return date(r.marryAt)+' '+partner+'와 결혼  ·  '+date(time)+' '+child+' 탄생'
  }
  const family=partner?parent+'와 '+partner:parent
  return dated(time,family+'의 아이, '+child)
}

function unlocked(key,r){
  if(!r||typeof r!=='object'||(r.route!=null&&r.route!==key))return false
  if(key==='bolt')return valid(r.deathAt)
  if(key==='care')return valid(r.careAt)||valid(r.visitorAt)||valid(r.dischargeAt)
  return valid(r.dischargeAt)
}

function record(key,r,compare){
  const after=birth(r,key,compare)
  if(key==='bolt')return {
    key, people:[mir], mood:'neutral', stamp:dated(r.deathAt,'두 번째 벼락'),
    line:'미르가 세상을 떠났다.', after
  }
  if(key==='care'){
    const helped=valid(r.careAt), visited=valid(r.visitorAt)
    return {key, people:[mir,...(helped?[arin]:[]),...(visited?[danwoo]:[])],
      mood:'neutral',stamp:dated(helped?r.careAt:visited?r.visitorAt:r.dischargeAt,
        helped&&visited?'치료와 병문안':'병상 곁에서'),
      line:helped&&visited?'아린과 단우가 곁을 지켰다.':helped?'아린이 미르를 돌봤다.':
        visited?'단우가 미르를 찾아왔다.':'미르가 병상에서 쉬었다.',
      after:after||(valid(r.dischargeAt)?dated(r.dischargeAt,'미르의 퇴원'):'')}
  }
  return {key,people:[mir],mood:'happy',stamp:dated(r.dischargeAt,'축복'),
    line:'미르가 일찍 퇴원했다.',after}
}

function surface(w,h=w){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  return canvas
}

function label(c,line,x,y,limit,size,color,family=sans,weight=600){
  c.font=weight+' '+size+'px '+family
  const measured=c.measureText(line).width
  if(measured>limit)c.font=weight+' '+Math.floor(size*limit/measured)+'px '+family
  c.fillStyle=color
  c.fillText(line,x,y,limit)
}

function rule(c,x1,x2,y,color){
  c.fillStyle=color
  c.fillRect(x1,y,x2-x1,2)
}

function star(c,x,y,s,color){
  c.beginPath()
  for(let i=0;i<8;i++){
    const t=i*Math.PI/4, r=i%2?s*.3:s
    c.lineTo(x+r*Math.cos(t),y+r*Math.sin(t))
  }
  c.closePath()
  c.fillStyle=color
  c.fill()
}

function face(c,p,x,y,r,mood,color){
  const pic=surface(320)
  const period=3.18+.43*(p.id%5)
  const time=period+1.75-(p.id*.873%period)
  drawBust(pic.getContext('2d'),p,0,{time,expression:mood})
  c.save()
  c.beginPath()
  c.arc(x,y,r,0,2*Math.PI)
  c.strokeStyle='#f5ead0'
  c.lineWidth=14
  c.stroke()
  c.strokeStyle=color
  c.lineWidth=4
  c.stroke()
  c.clip()
  const glow=c.createLinearGradient(0,y-r,0,y+r)
  glow.addColorStop(0,'#e6ce9d')
  glow.addColorStop(1,color)
  c.fillStyle=glow
  c.fillRect(x-r,y-r,2*r,2*r)
  c.drawImage(pic,x-r,y-r*.94,2*r,2*r)
  c.restore()
}

function paint(scene,rows){
  const card=surface(width,height)
  const c=card.getContext('2d')
  if(!c)throw new Error('엽서를 그릴 수 없습니다.')
  const count=rows.length
  const edge=[0,1270,1120,935][count]
  const block=(1760-edge-70)/count
  c.textBaseline='middle'
  c.imageSmoothingQuality='high'
  // Sample the live scene once, synchronously, before opening the share UI.
  // Centre crop the actual frame without stretching the camera's projection.
  const landscape=scene.width>scene.height
  const offset=landscape?220:0
  const scale=Math.max(width/scene.width,(edge+45-offset)/scene.height)
  const w=scene.width*scale, h=scene.height*scale
  c.fillStyle='#152421'
  c.fillRect(0,0,width,height)
  // The story camera leaves space below the newborn for its dialogue.
  // On phones bring the face down below the title before cropping.
  const lift=landscape?0:Math.min(155,Math.max(0,(h-edge-45)*.48))
  c.drawImage(scene,(width-w)/2,(edge+45+offset-h)/2+lift,w,h)
  const shade=c.createLinearGradient(0,0,0,edge+25)
  shade.addColorStop(0,'#0b201efa')
  if(offset)shade.addColorStop(offset/(edge+25),'#10221f')
  shade.addColorStop(242/(edge+25),'#10221fd4')
  shade.addColorStop(420/(edge+25),'#0b1c1806')
  shade.addColorStop(.75,'#08130f00')
  shade.addColorStop(1,'#0b19177a')
  c.fillStyle=shade
  c.fillRect(0,0,width,edge+25)
  c.textAlign='center'
  rule(c,270,414,119,'#f3d79ea6')
  rule(c,666,810,119,'#f3d79ea6')
  star(c,252,120,10,gold)
  star(c,828,120,10,gold)
  label(c,'에테르 섬',540,120,208,43,gold,serif,700)
  c.save()
  c.shadowColor='#041714ba'
  c.shadowBlur=22
  label(c,'미르의 이야기',540,244,910,104,'#fff4d8',serif,700)
  c.restore()

  // A deckled edge separates the illuminated scene from the dated entries.
  c.beginPath()
  for(let x=0;x<=width;x+=6)c.lineTo(x,edge+4*Math.sin(x*.04)+2*Math.cos(x*.79)+6*Math.sin(x*.011))
  c.lineTo(width,height)
  c.lineTo(0,height)
  c.closePath()
  const paper=c.createLinearGradient(0,edge,width,height)
  paper.addColorStop(0,'#ebd9b4')
  paper.addColorStop(.38,'#fff7e3')
  paper.addColorStop(.81,'#f7ecd3')
  paper.addColorStop(1,'#dfc496')
  c.fillStyle=paper
  c.fill()
  const border=c.createLinearGradient(0,0,0,height)
  border.addColorStop(0,'#f2d6a28f')
  border.addColorStop((edge-5)/height,'#f2d6a256')
  border.addColorStop((edge+15)/height,'#8464376e')
  c.strokeStyle=border
  c.lineWidth=2
  c.strokeRect(32,32,width-64,height-64)
  c.textAlign='left'
  rows.forEach(({key,people,mood,line,after,stamp},index)=>{
    const y=edge+48+(index+.5)*block
    const color=palette[key]
    if(index)rule(c,90,990,y-block/2,'#986a383e')
    const radius=count===1?111:86
    const mid=count===1?202:184
    if(people.length===1)face(c,people[0],mid,y,radius,mood,color)
    else{
      face(c,mir,mid,y-radius*.37,radius*.75,mood,color)
      const small=radius*.59
      for(let i=1;i<people.length;i++)face(c,people[i],mid+(i-people.length/2)*small*1.79,
        y+radius*.57,small,'neutral',color)
    }
    const left=count===1?355:330, max=993-left
    const dy=after?0:32
    star(c,left+10,y-65+dy,12,color)
    label(c,stamp,left+37,y-65+dy,max-37,34,color,sans,700)
    label(c,line,left,y+dy,max,index?49:56,ink,serif,700)
    if(after)label(c,after,left,y+65,max,35,'#575445',sans,500)
  })
  rule(c,122,472,1815,'#ab824992')
  rule(c,608,958,1815,'#ab824992')
  for(const i of [-1,0,1])star(c,540+34*i,1816,i?8:19,'#9f783b')
  return card
}

function png(card){
  return new Promise((resolve,reject)=>card.toBlob(blob=>{
    if(blob)resolve(blob)
    else reject(new Error('엽서를 PNG로 저장할 수 없습니다.'))
  },'image/png'))
}

export async function shareMirCard(canvas,results,key){
  const routes=['bless','care','bolt']
  if(!canvas?.width||!canvas.height||!routes.includes(key)||!unlocked(key,results?.[key])){
    throw new Error('엽서에 담을 장면과 결말이 필요합니다.')
  }
  const ordered=[key,...routes.filter(route=>route!==key&&unlocked(route,results[route]))]
  const compare=ordered.includes('bless')&&ordered.includes('care')
  const card=paint(canvas,ordered.map(route=>record(route,results[route],compare)))
  return shareStoryCard(card,'에테르 섬 - 미르의 이야기.png')
}

export async function shareStoryCard(card,filename){
  const blob=await png(card)
  const nav=globalThis.navigator
  if(nav?.share&&nav.canShare&&typeof File==='function'){
    const data={files:[new File([blob],filename,{type:'image/png'})]}
    if(nav.canShare(data)){
      try{
        await nav.share(data)
        return 'shared'
      }catch(error){
        if(error?.name==='AbortError')return 'cancelled'
        throw error
      }
    }
  }
  const link=document.createElement('a')
  const url=URL.createObjectURL(blob)
  try{
    link.download=filename
    link.href=url
    link.hidden=true
    document.body.append(link)
    link.click()
  }finally{
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  return 'downloaded'
}
