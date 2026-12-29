const tau=Math.PI*2
const {cos,sin,floor}=Math
export const ink={life:'#82ff82',bless:'#ff9ccc',bolt:'#ffe556',fire:'#ff822f',meteor:'#ff6422',rain:'#80deff',upgrade:'#ffdb69',faith:'#edbaff'}
const duration={bolt:1.25,meteor:2.25,life:2,bless:2,rain:3.2,fire:4,upgrade:2,faith:1.4}
const box=(c,x,y,w,h,color)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w*.52,h*.5,0,0,tau);c.fill()
}
export function star(c,x,y,r,color='#fff'){
  light(c,x,y,r*1.5,color,.68)
  box(c,x,y,r*.45,r*.69,color)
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
  c.save()
  c.globalCompositeOperation='screen'
  const grad=c.createLinearGradient(0,y,0,0)
  grad.addColorStop(0,color+'00');grad.addColorStop(1,color+'88')
  c.fillStyle=grad
  for(let i=-4;i<5;i++){
    const v=i*r*.18,dx=-97+v
    c.beginPath();c.moveTo(v,0);c.lineTo(dx,y);c.lineTo(dx+2+r*.31,y);c.lineTo(v+1+r*.29,0);c.fill()
  }
  c.restore()
}
// At portrait distance, leave the face clear. Fine motes stay around the
// outer cone of light and the reflection stays at the character's feet.
function closeLight(c,m,t,scale,trial){
  const color=trial?'#afcbe7':'#ffd98b'
  const fade=(1-m)**.82,px=Math.min(1,1.4/scale)
  c.save()
  c.globalCompositeOperation='screen'
  c.globalAlpha=.53*fade
  const ground=c.createRadialGradient(0,0,0,0,0,31)
  ground.addColorStop(0,color+'a8')
  ground.addColorStop(.6,color+'4c')
  ground.addColorStop(1,color+'00')
  c.save()
  c.scale(1,.4)
  c.fillStyle=ground;c.fillRect(-32,-32,64,64)
  c.restore()
  if(!trial){
    c.save()
    c.transform(1,0,.23,1,0,0)
    const glow=c.createLinearGradient(-25,0,25,0)
    glow.addColorStop(0,'#fff4b600')
    glow.addColorStop(.32,'#ffe8a43a')
    glow.addColorStop(.51,'#ffe8a42c')
    glow.addColorStop(.68,'#ffe8a454')
    glow.addColorStop(1,'#fff4b600')
    c.fillStyle=glow
    c.fillRect(-25,-470,50,470)
    c.restore()
    c.globalAlpha=.4*fade
    ellipse(c,0,0,18+13*m,color,.65*px)
  }
  for(let i=0;i<42;i++){
    const a=i*2.399+t*.46
    const u=(i*.618+m*.84)%1
    const x=cos(a)*(26+6*cos(i*13+u))
    const y=-3-69*(trial?1-u:u)+sin(a)*6
    if(Math.abs(x)<12&&y<-13&&y>-50)continue
    const r=(.64+.36*cos(i*7+t*3))*px
    c.globalAlpha=fade*Math.sin(u*Math.PI)*.94
    light(c,x,y,r*4,color,.72)
    box(c,x,y,r*1.42,r*2.35,i%3?color:'#fff7ed')
  }
  c.restore()
}
function lightning(c,x,y,t){
  c.save();c.translate(x,y)
  const flick=floor(t*14)
  c.beginPath();c.moveTo(0,0)
  for(let i=1;i<73;i++){
    const dx=sin(flick*3+i*27)*10+i*2.8+16*sin(i*.4)
    c.lineTo(dx,-i*16)
    if(i%6===3){
      for(let j=1;j<14;j++)c.lineTo(dx+j*6+cos(i*j)*7,-i*16-j*6+sin(j*i)*6)
      c.moveTo(dx,-i*16)
    }
  }
  c.globalCompositeOperation='lighter'
  c.lineJoin='round'
  for(const [width,color] of [[26,'#4e9aff29'],[12,'#629aff6b'],[5,'#7faaffb3'],[2,'#ffffff']]){
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  c.restore()
}
function embers(c,t,r,impact) {
  c.save()
  for(let i=0;i<32;i++){
    const u=(t*.77+i*.391)%1
    const x=cos(i*1.11)*r*.7+u*u*24,y=sin(i*29)*r*.26-u*105
    const radius=13+u*33
    const g=c.createRadialGradient(x,y,0,x,y,radius)
    g.addColorStop(0,'#29211c');g.addColorStop(1,'#21161200')
    c.globalAlpha=.43*(1-u);c.fillStyle=g;c.fillRect(x-radius,y-radius,radius*2,radius*2)
  }
  c.globalCompositeOperation='lighter'
  for(let i=0;i<100;i++){
    const u=(t*(impact?1.35:1.18)+i*.786)%1
    const a=i*17.31, q=(i*.73)%1
    const x=cos(a)*q*r+(impact?u*cos(a)*63:sin(u*8+i)*5)
    const y=sin(a)*q*r*.51-u*(impact?108:64)
    const size=3+(1-u)*9
    c.globalAlpha=.95*(1-u*u)
    c.save();c.translate(x,y);c.scale(.9,1.8)
    light(c,0,0,size*1.5,'#f95105',.69)
    if(u<.66)light(c,0,0,size*.71,'#ffd125',.68-u*.8)
    c.restore()
    if(i%2===0)box(c,x+sin(i)*12,y-u*42,1,3,'#ffcb54')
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
      c.save();c.scale(1,.63)
      const grad=c.createRadialGradient(0,0,0,0,0,radius)
      grad.addColorStop(0,'#100d08');grad.addColorStop(.67,'#1b0f0aee');grad.addColorStop(1,'#311a0900')
      c.fillStyle=grad;c.fillRect(-radius,-radius,radius*2,radius*2)
      c.restore()
      for(let i=0;i<47;i++){
        const r=radius*(i/52)
        const xx=r*cos(i*45),yy=r*.55*sin(i*45)
        box(c,xx,yy,6+i%12,3+i%10,i%2?'#381a1370':'#20151268')
        if(t<6)box(c,xx,yy,3,1.5,'#ff8831')
      }
      c.restore()
    }
  }
  draw(c,scale,icons,quiet=false){
    for(const f of this.all){
      const {x,y,id,radius:r,t,dur}=f
      // Zooming in or switching to reduced motion should immediately
      // clear any existing village welcome, including a paused frame.
      // At eye level the screen-space weather already supplies rain.
      // World-sized streaks and the impact ring would cover the face.
      if((id==='arrival'||id==='rain')&&(quiet||scale>2.4))continue
      const m=t/dur
      c.save()
      c.translate(x,y)
      c.globalAlpha=Math.min(1,(1-m)*4)
      if(f.text){
        c.translate(0,-m*54)
        c.scale(1/Math.max(.58,Math.min(scale,1)),1/Math.max(.58,Math.min(scale,1)))
        c.font='600 14px "Malgun Gothic", sans-serif';c.textAlign='center';c.lineJoin='round'
        c.strokeStyle='#112033';c.lineWidth=4;c.strokeText(f.text,0,0)
        c.fillStyle=f.color;c.fillText(f.text,0,0)
        if(f.icon>=0&&icons.naturalWidth){
          const w=icons.width/4
          c.drawImage(icons,f.icon%4*w,floor(f.icon/4)*w,w,w,-c.measureText(f.text).width/2-25,-20,22,22)
        }
      }else if(id==='arrival'){
        const fade=sin(m*Math.PI)
        c.globalAlpha=fade*.8
        ellipse(c,0,0,16+15*m,'#ffe2a3',1.1/Math.max(.65,scale))
        for(let i=0;i<9;i++){
          const a=i*2.4+t*.38
          const u=(m*.86+i*.67)%1
          const dx=cos(a)*(19+7*u)
          star(c,dx,sin(a)*8-u*33,1.35*sin(u*Math.PI),'#ffe1a2')
        }
      }else if(id==='home'){
        c.scale(r,r)
        // Let the finished roof stay visible while the last sparks fade.
        light(c,0,-15,54,'#ffba61',.28*(1-m))
        for(let i=0;i<16;i++){
          const u=(m+i*.067)%1
          star(c,Math.sin(i*4.5)*43+u*6,-u*51-3,1.1*Math.sin(u*Math.PI),'#ffdc8e')
        }
      }else if(id==='meteor'){
        if(t<.43){
          const dx=(.43-t)*1130
          c.translate(dx,-dx*1.4)
          for(let i=20;i>=0;i--){
            light(c,i*5,-i*7,26-i*.6,'#ff6820',.48-i*.018)
            light(c,i*5,-i*7,9,'#ffd3a1',.45-i*.019)
          }
          if(icons.naturalWidth)c.drawImage(icons,icons.width/2,icons.width/4,icons.width/4,icons.width/4,-40,-54,120,120)
        }else {
          const a=t-.43
          if(a<.6){
            light(c,0,0,270,'#ffe3a4',1-a)
            ellipse(c,0,0,12+a*320,'#ffe76e',12-19*a)
          }
          embers(c,a,r*.85,true)
        }
      } else if(id==='bolt'){
        // Keep the arc fine in close-up. Sparks follow separate, short
        // ballistic paths instead of growing into discs as we zoom in.
        const detail=Math.min(1,1.7/scale)
        const reach=Math.sqrt(detail)
        if(t<.42){
          c.save()
          c.scale(detail,detail)
          lightning(c,0,0,t)
          c.restore()
          light(c,0,-7,115*reach,'#98bffc',.75-t)
          light(c,0,-4,37*reach,'#f3fbff',1-t)
        }
        c.globalCompositeOperation='lighter'
        c.lineCap='round'
        for(let i=0;i<33;i++){
          const speed=50+42*sin(91*i+1)
          const dx=cos(i*2.4)*(60+28*sin(3*i))
          const age=t-(i%4)*.022
          const life=.27+speed/180
          if(age<0||age>=life)continue
          const tail=Math.max(0,age-.033)
          const yAt=d=>reach*(d*(d*117-speed-30)-7)
          c.globalAlpha=(1-age/life)**1.25
          c.lineWidth=(.72+(i%4)*.34)*detail
          c.strokeStyle=i%3?'#ffd789':'#e8faff'
          c.beginPath()
          c.moveTo(reach*dx*tail,yAt(tail))
          c.lineTo(reach*dx*age,yAt(age))
          c.stroke()
        }
      } else if(id==='fire'){
        light(c,0,0,124,'#f7600e',.46)
        embers(c,t,r*.83,false)
      } else if(id==='rain'){
        for(let i=0;i<85;i++){
          const x=sin(i*138)*r,y=((t*1.5+i*.127)%1)*280-280+cos(i*17)*r*.4
          box(c,x,y,1,16,'#d8f5ff9a')
        }
        if(m<.8)ellipse(c,0,0,r*m,'#bafaffa8',2.2/Math.max(1,scale))
      } else if(id==='trial'||(id==='bless'||id==='life')&&scale>1.9){
        closeLight(c,m,t,scale,id==='trial')
      } else {
        const color=id==='life'?'#ffe5ab':'#ffcf82'
        const size=id==='upgrade'?65:38
        beam(c,-450,size*.68,color)
        light(c,0,-24,size*2,color,.65-m*.4)
        ellipse(c,0,0,size*(1+m),color,1.3)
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
