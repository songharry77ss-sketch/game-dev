import {ERAS} from './sim.js'
import {drawPrintBust} from './villagers.js'

const serif='"Noto Serif KR","AppleMyungjo",Batang,"Malgun Gothic",serif'
const sans='"Apple SD Gothic Neo","Malgun Gothic",sans-serif'
const caption={say:'한마디',mind:'속마음',song:'노래'}
const ink='#193831',rust='#96462d'

// Sky, horizon, successive ridgelines, water and foreground ink.
const colours={
  봄:['#8ebbbb','#ffe2b5','#deac8f','#927f71','#537673','#b3c7ab','#264c45','#e6997c'],
  여름:['#679eac','#f8dea2','#bea987','#79947a','#41746c','#84b6ab','#183f3a','#efbe68'],
  가을:['#c87a57','#f9cf8a','#d58a53','#aa613a','#735444','#d9a569','#353e35','#eea14b'],
  겨울:['#7692ab','#f9dcc4','#c5b4ad','#8092a3','#516d7a','#a6b8bd','#233d48','#e7d9bb']
}

function gradient(c,h,a,b){
  const g=c.createLinearGradient(0,0,0,h)
  g.addColorStop(0,a);g.addColorStop(1,b)
  return g
}

function disc(c,x,y,r,fill){
  c.fillStyle=fill
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
}

function line(c,x,y,u,v,w,colour){
  c.strokeStyle=colour;c.lineWidth=w
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}

function pine(c,x,y,h,fill){
  c.fillStyle=fill
  c.beginPath()
  c.moveTo(x,y-h)
  for(const s of [1,-1]){
    for(let i=1;i<=8;i++){
      const j=(s>0?i:9-i)/8
      const py=y-h*(1-j),inner=x+s*h*j*.076
      if(s<0&&j<1)c.lineTo(inner,py-h*.038)
      c.lineTo(x+s*h*(.021+.17*j),py)
      if(s>0&&j<1)c.lineTo(inner,py-h*.038)
    }
  }
  c.closePath();c.fill()
}

// Distant shorelines and their broken reflections form a continuous print
// behind the live portrait. All variation uses a local, reproducible seed.
function view(c,season,random){
  const [sky,light,far,mid,near,water,dark]=colours[season]
  c.fillStyle=gradient(c,364,sky,light)
  c.fillRect(0,0,972,654)
  disc(c,189,179,83,'#ffefc3')
  for(let i=0;i<35;i++){
    const x=random()*1000,y=random()*236+12,w=random()*130+14
    c.fillStyle=i%3?'#ffefd53d':'#ffefca61'
    c.beginPath();c.ellipse(x,y,w,random()*3+.33,0,0,Math.PI*2);c.fill()
  }
  for(const [x,y,s] of [[706,138,18],[759,109,25],[829,124,14]]){
    c.beginPath()
    c.moveTo(x-s,y-4);c.quadraticCurveTo(x-s*.3,y-4,x,y+s*.34)
    c.quadraticCurveTo(x+s*.32,y-6,x+s,y-9)
    c.strokeStyle=dark;c.lineWidth=3;c.stroke()
  }
  c.fillStyle=gradient(c,641,light,water)
  c.fillRect(0,369,972,285)
  for(const [layer,fill] of [far,mid,near].entries()){
    const h=377+layer*46
    const ridge=x=>h-110-39*Math.sin(x*.012+layer*4)-23*Math.cos(x*.022+layer*3)
      -11*Math.cos(x*.046)-5*Math.cos(x*.13+layer)
    c.fillStyle=fill
    c.beginPath();c.moveTo(-6,h)
    for(let x=-6;x<=978;x+=4)c.lineTo(x,ridge(x)-random()*5)
    c.lineTo(978,h);c.closePath();c.fill()
    if(layer)for(let x=-2;x<980;x+=4){
      pine(c,x,ridge(x)+6,random()*(layer===2?34:13)+7,fill)
    }
    c.fillStyle=fill+'77'
    for(let i=0;i<55;i++)c.fillRect(random()*972,h+random()*20,random()*112,random()*2.5)
  }
  for(let i=0;i<255;i++){
    const y=472+random()*168,x=random()*1020-38
    c.fillStyle=Math.abs(x-170)<70?'#ffefb8c9':i%2?'#ffefb866':near+'57'
    c.fillRect(x,y,9+random()*55,random()*3+.7)
  }
}

function shore(c,season,random){
  const [,,,,near,,dark,leaf]=colours[season]
  for(const side of [1,-1]){
    c.save()
    if(side<0){c.translate(972,0);c.scale(-1,1)}
    for(let x=0;x<156;x+=10){
      const y=458+.48*x
      pine(c,x,y,random()*106+158-x*.92,near)
      pine(c,x,y+8,random()*113+113-x*.72,dark)
    }
    c.fillStyle=dark
    c.beginPath();c.moveTo(0,449)
    c.bezierCurveTo(130,450,175,561,237,595)
    c.bezierCurveTo(286,607,297,665,390,671)
    c.lineTo(0,672);c.closePath();c.fill()
    for(let i=0;i<21;i++){
      const x=(i+random())*12.8,y=501+x*.56,h=random()*79+71
      c.save();c.translate(x,y);c.rotate(random()*.65-.35)
      const fill=i%3?dark:leaf
      const bend=(random()-.5)*.28*h
      c.beginPath();c.moveTo(0,0)
      c.quadraticCurveTo(2,-h/2,bend,-h)
      c.quadraticCurveTo(-2,-h/2,0,0)
      c.fillStyle=fill;c.fill()
      for(let j=0;j<7;j++){
        const sign=j%2?-1:1,t=1-j*.115,dy=-h*t,dx=bend*t*t
        const s=sign*(.14+.033*j)*h
        c.beginPath();c.moveTo(dx,dy)
        c.quadraticCurveTo(dx+s*.71,dy-5,dx+s,dy-.19*h)
        c.quadraticCurveTo(dx+s*.21,dy-.16*h,dx,dy)
        c.fillStyle=fill;c.fill()
      }
      c.restore()
    }
    c.restore()
  }
}

function font(c,size,face=serif,weight=700){
  c.font=weight+' '+size+'px '+face
  if('letterSpacing' in c)c.letterSpacing=(-size*.025)+'px'
}

// Balance the lines, preferring spaces after punctuation. Break an
// unspaced word only if it cannot fit by itself. Never cut off a quote.
function lines(c,text,width){
  const fits=s=>c.measureText(s).width<=width
  if(fits(text))return [text]
  const parts=[]
  for(const [chunk,word,space] of text.matchAll(/(\S+)(\s*)/gu)){
    if(fits(word)){parts.push(chunk);continue}
    const chars=typeof Intl.Segmenter==='function'
      ?Array.from(new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(word),p=>p.segment)
      :Array.from(word)
    chars[chars.length-1]+=space
    parts.push(...chars)
  }
  const n=parts.length,best=Array(n+1).fill(Infinity),cut=[]
  best[n]=0
  for(let i=n-1;i>=0;i--){
    let line=''
    for(let j=i;j<n;j++){
      line+=parts[j]
      const gap=1-c.measureText(line.trimEnd()).width/width
      if(gap<0&&j>i)break
      const penalty=/^[.,!?…]/u.test(parts[j+1])?1:/[.,!?…]\s*$/u.test(line)?0:.081
      const cost=best[j+1]+1+gap*gap+penalty
      if(cost<best[i]){best[i]=cost;cut[i]=j+1}
    }
  }
  const result=[]
  for(let i=0;i<n;i=cut[i])result.push(parts.slice(i,cut[i]).join('').trimEnd())
  return result
}

function block(c,str,y,width,height,initial,face,colour){
  let size=initial,rows,step
  do{
    font(c,size,face)
    rows=str.split(/\r?\n/u).flatMap(line=>lines(c,line,width))
    step=size*1.36
    if((rows.length-1)*step+size<=height||size<=12)break
    size-=2
  }while(size>0)
  c.fillStyle=colour
  rows.forEach((row,i)=>c.fillText(row,540,y+step*(i-(rows.length-1)/2),width))
}

function imprint(c,date,era){
  // The island mark and colophon share a baseline.
  disc(c,114,1235,17,rust)
  for(const [x,h] of [[84,32],[99,44],[115,22]])pine(c,x,1251,h,ink)
  line(c,66,1251,140,1251,4,ink)
  line(c,76,1260,123,1260,2,ink)
  font(c,39);c.textAlign='left';c.fillStyle=ink
  c.fillText('에테르 섬',160,1237)
  const start=189+c.measureText('에테르 섬').width
  const label=ERAS[era].name+'  ·  '+date
  font(c,35,sans,500);c.textAlign='right'
  c.fillText(label,1014,1237,610)
  line(c,start,1236,986-Math.min(610,c.measureText(label).width),1236,1.5,'#9e977f')
}

export function drawQuoteCard(canvas,entry){
  const {kind,words,person,face,era,date}=entry
  if(!Object.hasOwn(caption,kind)||!person?.name||!words?.trim()||!ERAS[era])
    throw new Error('자막을 찾을 수 없습니다.')
  canvas.width=1080;canvas.height=1350
  const c=canvas.getContext('2d')
  const temp=canvas.ownerDocument?.createElement('canvas')??new OffscreenCanvas(320,320)
  drawPrintBust(temp,person,era,face)
  const bust=temp.getContext('2d')
  let seed=(person.id*7919+era*31)>>>0
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const season=Object.keys(colours).find(s=>date.endsWith(s))||'여름'
  c.fillStyle='#f7efdc';c.fillRect(0,0,1080,1350)
  c.save()
  c.translate(54,54)
  c.beginPath();c.rect(0,0,972,654);c.clip()
  view(c,season,random)
  c.imageSmoothingQuality='high'
  c.drawImage(temp,133,4,706,706)
  shore(c,season,random)
  c.restore()

  c.textBaseline='middle';c.textAlign='center'
  block(c,person.name+'의 '+caption[kind],800,925,98,43,sans,rust)
  block(c,words.trim(),1009,932,301,84,serif,ink)
  imprint(c,date,era)

  // A fine, deterministic paper grain unifies type and scenery.
  const tile=bust.createImageData(151,151),data=tile.data
  for(let i=0;i<data.length;i+=4){
    data[i]=data[i+1]=data[i+2]=random()<.5?255:0
    data[i+3]=random()*13
  }
  temp.width=temp.height=151
  bust.putImageData(tile,0,0)
  c.fillStyle=c.createPattern(temp,'repeat')
  c.fillRect(0,0,1080,1350)
  return canvas
}
