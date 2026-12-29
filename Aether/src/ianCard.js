import {drawBust} from './villagers.js'
import {YEAR, SEASONS, PRAYERS} from './sim.js'

const serif='"Noto Serif KR","AppleMyungjo",Batang,"Malgun Gothic",serif'
const sans='"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif'
const paper='#f6efdf', pine='#183630', ink='#212d27', clay='#973f25'
const choice={grant:'소원 성취',trial:'시련 내리기'}
const request=PRAYERS.find(r=>r.name==='모닥불 곁에서')
const date=t=>Math.floor(t/YEAR)+1+'년 '+SEASONS[Math.floor(t/(YEAR/4))%4]

function text(c,str,x,y,size,width,options={}){
  const {color=ink,face=sans,weight=500,align='center'}=options
  c.fillStyle=color
  c.textAlign=align
  c.font=weight+' '+size+'px '+face
  if('letterSpacing' in c)c.letterSpacing=(-size*.03)+'px'
  const m=c.measureText(str).width
  if(m>width)c.font=weight+' '+Math.floor(size*width/m)+'px '+face
  c.fillText(str,x,y,width)
}

function rect(c,x,y,w,h,color){
  c.fillStyle=color
  c.fillRect(x,y,w,h)
}

// Small repeating flecks give the flat ink a paper texture. Generate them
// before drawing any residents, with no random calls into the simulation.
function texture(c,stamp){
  const tile=stamp.createImageData(157,157)
  const bytes=tile.data
  let seed=17203
  for(let i=0;i<bytes.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    bytes[i]=bytes[i+1]=bytes[i+2]=seed&128?255:0
    bytes[i+3]=seed>>>29
  }
  stamp.putImageData(tile,0,0)
  return c.createPattern(stamp.canvas,'repeat')
}

// A cut-paper sky behind each group. The palette follows the decision,
// independent of which of the two stories the player saw first.
function backdrop(c,grant){
  const [sky,far,near,wood,leaf]=grant
    ?['#edc189','#c88558','#955338','#68392a','#aa6941']
    :['#cad0af','#88a186','#497367','#244f47','#719577']
  rect(c,-236,0,472,405,sky)
  c.fillStyle='#fff3ce'
  c.beginPath()
  c.arc(0,104,64,0,Math.PI*2)
  c.fill()
  c.strokeStyle=far
  c.lineWidth=2
  for(const [x,y,s] of [[-14,65,10],[9,75,15],[26,53,7]]){
    c.beginPath()
    c.moveTo(x-s,y)
    c.quadraticCurveTo(x-3,y+1,x,y+s*.44)
    c.quadraticCurveTo(x+2,y+s*.08,x+s,y-2)
    c.stroke()
  }
  for(const [fill,x,y] of [[far,-14,122],[near,43,170],[wood,12,260]]){
    c.fillStyle=fill
    c.beginPath()
    c.moveTo(-236,404)
    c.lineTo(-236,y-46)
    c.bezierCurveTo(-145,y-118,x-135,y+94,x,y+18)
    c.bezierCurveTo(x+89,y-14,141,y-120,236,y-61)
    c.lineTo(236,404)
    c.fill()
  }
  for(const side of [-1,1]){
    c.save()
    c.scale(side,1)
    c.translate(224,219)
    c.strokeStyle=wood
    c.lineWidth=3
    c.beginPath()
    c.moveTo(0,0)
    c.quadraticCurveTo(-6,-100,-100,-173)
    c.stroke()
    for(let i=0;i<12;i++){
      const t=i/12
      c.save()
      c.translate(-12*t-88*t*t,-200*t+27*t*t)
      c.rotate((i%2?-.65:.62)-t*.74)
      c.fillStyle=i%3?wood:leaf
      c.beginPath()
      c.moveTo(0,0)
      c.quadraticCurveTo(14,-14,0,-40)
      c.quadraticCurveTo(-14,-14,0,0)
      c.fill()
      c.restore()
    }
    c.restore()
  }
}

function group(c,portrait,x,r,flecks){
  const bust=(person,dx,y,size)=>{
    // Pose between blinks without changing the resident or the simulation.
    const period=3.18+.43*(person.id%5)
    const time=person.age===0
      ?(1.955-(person.id*.631%1))%1/.166
      :period+1.65-(person.id*.873%period)
    drawBust(portrait,person,r.era??1,{time,expression:'happy'})
    c.drawImage(portrait.canvas,dx-size/2,y,size,size)
  }
  c.save()
  c.translate(x,259)
  c.beginPath()
  c.moveTo(-226,400)
  c.lineTo(-226,226)
  c.arc(0,226,226,Math.PI,2*Math.PI)
  c.lineTo(226,400)
  c.closePath()
  c.clip()
  backdrop(c,r.route==='grant')
  rect(c,-228,0,456,400,flecks)
  bust(r.mother,-99,103,298)
  bust(r.father,99,99,302)
  bust(r.child,0,245,174)
  c.restore()
}

function details(c,x,r,first){
  const title=(str,y,size,color=ink)=>text(c,str,x,y,size,456,{face:serif,weight:750,color})
  text(c,'엄마 '+r.mother.name+'  ·  아빠 '+r.father.name,x,719,39,458,{weight:650})
  text(c,'요람을 지킨 '+r.caregiver.name,x,772,34,456,{color:'#525b4e'})
  const color=first?clay:pine
  rect(c,x-225,815,450,first?5:1,first?clay:'#999782')
  text(c,first?'나의 첫 선택':'두 번째 선택',x,875,35,445,{color,weight:650})
  title(choice[r.route],950,58,color)
  // Subtracting two fractional stock balances can leave a tiny rounding tail.
  const sign=n=>(n<0?'−':'+')+Math.abs(Math.round(n*100)/100)
  const change=r.route==='grant'?'식량 '+sign(r.foodDelta):'이안의 행복 '+sign(r.happinessDelta)
  text(c,change+'  ·  신앙 '+sign(r.faithDelta),x,1014,36,450,{weight:550})
}

// Called only after both endings. Input is two completed records, never a
// live world or a saved game. The caller controls preview, sharing and export.
export function drawIanCard(canvas,first,second){
  const records=[first,second]
  if(records.some(r=>!r?.child||!r.mother||!r.father||!r.caregiver||
    !Object.hasOwn(choice,r.route))||first.route===second.route){
    throw new Error('두 가족의 이야기를 모두 마쳐야 합니다.')
  }
  canvas.width=1080
  canvas.height=1350
  const c=canvas.getContext('2d')
  const doc=canvas.ownerDocument
  const buffer=doc?doc.createElement('canvas'):new OffscreenCanvas(320,320)
  buffer.width=buffer.height=157
  const portrait=buffer.getContext('2d')
  const flecks=texture(c,portrait)
  buffer.width=buffer.height=320
  c.imageSmoothingQuality='high'
  rect(c,0,0,1080,1071,paper)
  rect(c,0,1071,1080,279,pine)
  rect(c,0,0,1080,1350,flecks)
  text(c,'에테르 섬',74,92,40,218,{face:serif,weight:800,align:'left'})
  rect(c,288,78,580,1,'#838774')
  const shared=first.birthAt===second.birthAt
  text(c,shared?date(first.birthAt):'탄생 기록',1008,92,36,135,{align:'right',weight:650})
  const a=first.child.name,b=second.child.name
  const names=a===b?'두 '+a:a+' · '+b
  text(c,(shared?'같은 날 태어난 ':'두 마을의 ')+names,540,207,88,955,{face:serif,weight:750})
  records.forEach((r,i)=>{
    const x=299+i*482
    group(c,portrait,x,r,flecks)
    details(c,x,r,!i)
  })
  text(c,'이안의 기도',540,1145,43,460,{color:'#f1c685',face:serif,weight:750})
  rect(c,204,1130,166,1,'#a29971')
  rect(c,710,1130,166,1,'#a29971')
  const line=request.question
  const cut=line.indexOf(' ',Math.floor(line.length/2)-1)
  text(c,'“'+line.slice(0,cut),540,1221,45,946,{color:paper,face:serif,weight:600})
  text(c,line.slice(cut+1)+'”',540,1286,45,946,{color:paper,face:serif,weight:600})
  return canvas
}
