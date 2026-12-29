const tau=Math.PI*2
const {cos,sin,floor}=Math
export const ink={life:'#82ff82',bless:'#ff9ccc',bolt:'#ffe556',fire:'#ff822f',meteor:'#ff6422',rain:'#80deff',upgrade:'#ffdb69',faith:'#edbaff'}
const duration={bolt:1.25,meteor:2.25,life:2,bless:2,rain:3.2,fire:4,upgrade:2,faith:1.4}
const box=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),w,h)}
export function star(c,x,y,r,color='#fff'){
  box(c,x-r,y-1,r*2,2,color)
  box(c,x-1,y-r,2,r*2,color)
  box(c,x-2,y-2,4,4,color)
}
export function light(c,x,y,r,color,strength=.7) {
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,color);grad.addColorStop(1,color+'00')
  c.save()
  c.globalCompositeOperation='lighter'
  c.globalAlpha*=strength;c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);c.restore()
}
function ellipse(c,x,y,r,color,width){
  c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.ellipse(x,y,r,r*.52,0,0,tau);c.stroke()
}
function beam(c,y,r,color){
  const grad=c.createLinearGradient(0,y,0,0)
  grad.addColorStop(0,color+'00');grad.addColorStop(1,color+'b0')
  c.fillStyle=grad;c.fillRect(-r,y,2*r,-y)
}
function lightning(c,x,y,t,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale)
  const flick=floor(t*12)
  c.beginPath();c.moveTo(0,0)
  for(let i=1;i<32;i++){
    const dx=sin(flick*3+i*27)*18+i*3
    c.lineTo(dx,-i*32)
    if(i%4===3){c.lineTo(dx+13,-i*32+12);c.lineTo(dx+30,-i*32-26);c.lineTo(dx,-i*32)}
  }
  for(const [width,color] of [[18,'#fc9e3150'],[10,'#ffbd17'],[5,'#fffde2']]){
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  c.restore()
}
function embers(c,t,r,impact) {
  c.save()
  for(let i=0;i<70;i++){
    const u=(t*(impact?1.25:.92)+i*.786)%1
    const a=i*17.31, q=(i*.73)%1
    const x=cos(a)*q*r+(impact?u*cos(a)*70:sin(u*8+i)*4)
    const y=sin(a)*q*r*.48-u*(impact?115:75)
    const s=2+floor((1-u)*13),color=u>.78?'#4c3534':u>.5?'#db3c17':u>.23?'#ff912d':'#ffeb63'
    c.globalAlpha=(1-u*.85)*.93
    box(c,x-s/2,y-s,s,s*1.4,color)
    if(u<.55)box(c,x-s/4,y-s*.7,s/2,s*.9,'#fff475')
  }
  c.restore()
}
export class Effects {
  all=[]
  marks=[]
  add(id,x,y,radius=0){
    this.all.push({id,x,y,radius,t:0,dur:duration[id]??1.7})
    if(id==='meteor'||id==='fire'){
      this.marks.push({id,x,y,radius,t:0})
      if(this.marks.length>12)this.marks.shift()
    }
  }
  float(x,y,text,color='#fff0a8',icon=-1) {
    if(this.all.length<28)this.all.push({x,y,text,color,icon,t:0,dur:1.7})
  }
  step(dt){
    for(const f of this.all)f.t+=dt
    for(const f of this.marks)f.t+=dt
    this.all=this.all.filter(f=>f.t<f.dur)
    this.marks=this.marks.filter(f=>f.t<24)
  }
  shake(){
    let s=0
    for(const f of this.all){
      if(f.id==='bolt'&&f.t<.28)s=4
      if(f.id==='meteor'&&f.t>.42&&f.t<.87)s=16*(.87-f.t)
    }
    return s
  }
  ground(c){
    for(const {t,x,y,radius,id} of this.marks){
      if(id==='meteor'&&t<.42)continue
      c.save();c.translate(x,y)
      c.globalAlpha=Math.min(.62,(24-t)/14)
      for(let i=0;i<47;i++){
        const r=radius*(i/52)
        const xx=r*cos(i*45),yy=r*.55*sin(i*45)
        box(c,xx-10,yy-8,19+i%12,12+i%10,i%2?'#461e16':'#2d2021')
        if(t<6)box(c,xx,yy,8,3,'#ffa331')
      }
      c.restore()
    }
  }
  draw(c,scale,icons){
    for(const f of this.all){
      const {x,y,id,radius:r,t,dur}=f
      const m=t/dur
      c.save()
      c.translate(x,y)
      c.globalAlpha=Math.min(1,(1-m)*4)
      if(f.text){
        c.translate(0,-m*54)
        c.scale(1/Math.max(.58,Math.min(scale,1)),1/Math.max(.58,Math.min(scale,1)))
        c.font='bold 16px Gal, sans-serif';c.textAlign='center';c.lineJoin='round'
        c.strokeStyle='#112033';c.lineWidth=4;c.strokeText(f.text,0,0)
        c.fillStyle=f.color;c.fillText(f.text,0,0)
        if(f.icon>=0&&icons.naturalWidth){
          const w=icons.width/4
          c.drawImage(icons,f.icon%4*w,floor(f.icon/4)*w,w,w,-c.measureText(f.text).width/2-25,-20,22,22)
        }
      }else if(id==='meteor'){
        if(t<.43){
          const dx=(.43-t)*1130
          c.translate(dx,-dx*1.4)
          for(let i=15;i>=0;i--){
            light(c,i*8,-i*12,40-i,'#ff751e')
            box(c,i*10-16,-i*15,28-i,24-i,'#ffb622')
          }
          c.drawImage(icons,icons.width/2,icons.width/4,icons.width/4,icons.width/4,-40,-54,120,120)
        }else {
          const a=t-.43
          if(a<.6){
            light(c,0,0,270,'#ffe3a4',1-a)
            ellipse(c,0,0,12+a*320,'#ffe76e',12-19*a)
          }
          embers(c,a,r*.85,true)
        }
      } else if(id==='bolt'){
        if(t<.42){
          lightning(c,0,0,t)
          light(c,0,0,146,'#fff4a1',.9-t)
        }
        for(let i=0;i<25;i++)box(c,cos(i*7)*t*78,sin(i*5)*t*60-t*(1-t)*120,4,6,'#fff697')
      } else if(id==='fire'){
        light(c,0,0,124,'#f7600e',.46)
        embers(c,t,r*.83,false)
      } else if(id==='rain'){
        for(let i=0;i<85;i++){
          const x=sin(i*138)*r,y=((t*1.5+i*.127)%1)*280-280+cos(i*17)*r*.4
          box(c,x,y,2,16,'#b8f5ff')
        }
        if(m<.8)ellipse(c,0,0,r*m,'#bafaff',3)
      } else {
        const color=ink[id]||ink.life
        const size=id==='upgrade'?65:38
        beam(c,-450,size*.68,color)
        light(c,0,-24,size*2,color,.65-m*.4)
        ellipse(c,0,0,size*(1+m),color,3)
        ellipse(c,0,0,size*(1+m)-5,'#fffecc',1)
        for(let i=0;i<28;i++){
          const tt=(i*.769+m*1.5)%1
          star(c,cos(i*27+t*2)*size,-tt*120+sin(i*27+t*2)*18,2+floor(5*sin(tt*3)),i%2?color:'#fff7cb')
        }
      }
      c.restore()
    }
  }
}
