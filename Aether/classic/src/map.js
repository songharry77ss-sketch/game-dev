import { drawVillager } from './villagers.js'
import { closest, step, newWalker, separate } from './paths.js'
import { Effects, star, light, ink } from './effects.js'
import { pendingPrayer } from './sim.js'

const {min,max,sin,cos,round,hypot,floor}=Math
const clamp=(v,lo,hi)=>max(lo,min(hi,v))
const W=1586,H=992
const chimneys=[[490,202],[437,363],[699,249],[1071,251],[1102,396],[1017,535],[564,505]]
const windows=[[420,453],[510,302],[1045,334],[1015,472],[938,625],[616,596],[866,418],[726,415]]
const sites={house:[1042,741,103],farm:[414,303,114],temple:[687,244,119],library:[863,743,102],clinic:[1126,627,92],fountain:[792,582,91]}
const categories=['house','farm','temple','library','clinic','fountain']
const jobs={farmer:12,woodcutter:13,scholar:10,priest:11,healer:2}
const buildings=[[792,363,146,124,'temple'],[506,279,79,65,'house'],[465,440,80,57,'house'],[592,587,91,63,'house'],[1052,316,76,59,'clinic'],[1081,464,90,58,'library'],[977,607,76,58,'house'],[286,433,99,135,'farm']]
export function structure(x,y,w){
  for(const [key,[u,v,width]] of Object.entries(sites)){
    if(w.upgrades[key] && Math.abs(x-u)<width/2&&y<v&&y>v-width)return key
  }
  return buildings.find(([u,v,a,b])=>Math.abs(x-u)<a&&Math.abs(y-v)<b)?.[4]
}
export const loadSprite = url => {const img=new Image();img.src=url;return img}
const island=loadSprite('./island.png')
const builds=loadSprite('./buildings.png')
const atlas=loadSprite('./icons.png')
const rnd=i=>((sin(i*12.344)*12120.231)%1+1)%1
const isWater=(x,y)=>y>955||x<12||x>1576||y>899&&x<445||x>1310&&y>840||x<171&&y>699||x>851&&y>906
function atmosphere(c,t,w){
  c.save()
  // Glints move with the sea, while the waterfall has a separate faster current.
  for(let i=1;i<580;i++){
    const x=rnd(i)*W,y=rnd(i+2924)*H
    if(!isWater(x,y))continue
    const a=sin(i*526+t*1.8)
    if(a<.05)continue
    c.globalAlpha=a*.83
    if(i%6===0)star(c,x,y,2+floor(a*5))
    else{ c.fillStyle='#e1fff4';c.fillRect(x+sin(t)*4,y,13*a,2) }
  }
  for(let i=0;i<88;i++){
    const p=(i*.528+t*(.58+.37*rnd(i*6)))%1
    c.globalAlpha=.55*sin(p*3.14)
    const x=rnd(i+1)*50
    c.fillStyle=i%2?'#fff':'#aef9ff'
    if(i<62)c.fillRect(1224+x-15*p,68+p*125,2,6+x*.17)
    else c.fillRect(1254+x,746+p*36,2,9)
  }
  for(let i=0;i<40;i++){
    const a=(t*.8+rnd(i))%1
    c.globalAlpha=.68*(1-a);c.fillStyle='#fff'
    c.fillRect(1196+rnd(80+i)*79,210-a*25,4,5)
    c.fillRect(1285+rnd(191+i)*46,542-a*16,4,2)
  }
  for(const [x,y] of chimneys) for(let i=0;i<5;i++){
    const a=(t*.235+x*.519+.2*i)%1,k=5+floor(a*14)
    c.globalAlpha=.53*(1-a);c.fillStyle='#fff9ee'
    const u=round(x-2+a*a*28+sin(a*7+t)*4), v=round(y-7-a*70)
    c.fillRect(u-k/2,v,k,k*.68);c.fillRect(u-k*.25,v-k*.25,k*.58,k*.29)
  }
  c.restore()
  // A mild seasonal tint keeps the text and sprites readable throughout winter.
  const autumn=max(0,cos((w.time/60-.635)*6.283))
  const winter=max(0,cos((w.time/60-.865)*6.283))
  c.fillStyle='rgba(255,146,46,'+(.115*autumn)+')';c.fillRect(0,0,W,H)
  c.fillStyle='rgba(26,45,121,'+(.23*winter)+')';c.fillRect(0,0,W,H)
  if(winter>.04)for(const [x,y] of windows)light(c,x,y,36,'#ff962e',winter*.68)
  for(let i=0;i<4;i++){
    const u=(t*43+i*42)%2250-350
    const x=i%2?u:W-u,y=136+i*85+sin((u+i*35)*.006)*45
    c.fillStyle='#2b3853aa'
    const f=round(sin(t*6+i)*3)
    for(let j=-3;j<4;j++)c.fillRect(x+j*3,y-(j===0?0:3+f*Math.abs(j)*.54),4,3)
  }
}
function weather(c,t,w,width,height){
  c.save()
  if(w.rainUntil>w.time){
    c.fillStyle='rgba(13,42,92,.2)';c.fillRect(0,0,width,height)
    c.strokeStyle='#d0fbff9c';c.lineWidth=1.25;c.beginPath()
    for(let i=0;i<width*.26;i++){
      const x=(rnd(i)*width+t*184)%width,y=(rnd(i+148)*height+t*(405+i%7*38))%height
      c.moveTo(x,y);c.lineTo(x+4,y+13)
    }
    c.stroke()
  }else{
    const snow=w.time%60>45
    for(let i=0;i<width*.035;i++){
      const x=(rnd(i)*width+t*(11+i%13)+sin(t+i*35)*8)%width
      const y=(rnd(i+133)*height+t*(snow?37:16))%height
      c.globalAlpha=.4+.38*sin(t*2+i)
      c.fillStyle=snow?'white':w.time%60>30?'#ffc859':i%2?'#ffaccc':'#fff896'
      c.fillRect(x,y,3+i%3,3)
    }
  }
  c.restore()
}
function bubble(c,x,y,t,heart){
  c.save()
  c.translate(round(x),round(y+sin(t*2+x)*3))
  c.fillStyle='#322336';c.fillRect(-13,-11,26,22);c.fillRect(-16,-8,32,16);c.fillRect(-4,9,8,6);c.fillRect(-3,14,4,3)
  c.fillStyle='#fffae6';c.fillRect(-11,-9,22,18);c.fillRect(-14,-6,28,12);c.fillRect(-2,8,4,4)
  if(heart==='prayer'){
    c.fillStyle='#ffe46d';c.fillRect(-11,-9,22,18);c.fillRect(-14,-6,28,12)
    c.fillStyle='#9c401d';c.fillRect(-2,-7,5,8);c.fillRect(-2,3,5,4)
  }else if(heart){
    c.fillStyle='#e94757'
    ;['0110110','1111111','1111111','0111110','0011100','0001000'].forEach((r,j)=>[...r].forEach((v,i)=>{if(+v)c.fillRect(i*2-7,j*2-6,2,2)}))
    c.fillStyle='#ff9d9b';c.fillRect(-5,-4,3,2)
  }else{
    c.fillStyle='#3a3a51';for(let i=-1;i<=1;i++)c.fillRect(i*6-2,-1,4,4)
  }
  c.restore()
}

export class Island {
  constructor(canvas,callback){
    this.el=canvas;this.c=canvas.getContext('2d',{alpha:false})
    this.callback=callback
    this.t=0;this.ambient=0;this.people=new Map();this.fx=new Effects()
    this.x=793;this.y=480;this.zoom=1;this.targetZoom=1
    this.pointers=new Map();this.active=null;this.focus=null;this.hover=null
    this.resize();this.controls()
    window.addEventListener('resize',()=>this.resize())
  }
  resize(){
    const w=this.w=this.el.clientWidth,h=this.h=this.el.clientHeight
    this.dpr=min(window.devicePixelRatio||1,2,Math.sqrt(4100000/(w*h)))
    this.el.width=round(w*this.dpr);this.el.height=round(h*this.dpr)
    this.base=max(w/W,h/H)
    if(w/h<.65)this.base=max(h/H,w/580)
    this.minZoom=1
    this.bound()
  }
  get scale(){return this.base*this.zoom}
  overview(canvas){
    const c=canvas.getContext('2d')
    c.scale(.5,.5)
    if(island.naturalWidth)c.drawImage(island,0,0,W,H)
    for(const a of this.people.values()){
      c.fillStyle='#142035';c.fillRect(a.x-11,a.y-11,22,22)
      c.fillStyle='#fff4b9';c.fillRect(a.x-7,a.y-7,14,14)
    }
    const width=this.w/this.scale,height=this.h/this.scale
    c.lineWidth=9;c.strokeStyle='#fff991'
    c.strokeRect(this.x-width/2+5,this.y-height/2+5,width-10,height-10)
  }
  bound(){
    const rx=this.w/(2*this.scale),ry=this.h/(2*this.scale)
    this.x=clamp(this.x,rx,W-rx);this.y=clamp(this.y,ry,H-ry)
  }
  center(){this.focus=null;this.zoom=1;this.x=793;this.y=480;this.bound()}
  go(x,y){this.zoom=max(this.zoom,1.46);this.x=x;this.y=y;this.bound()}
  follow(id){
    this.focus=id
    const a=this.people.get(id)
    if(a)this.go(a.x,a.y-35)
  }
  point(x,y){return {x:this.x+(x-this.w/2)/this.scale,y:this.y+(y-this.h/2)/this.scale}}
  changeZoom(f,x=this.w/2,y=this.h/2){
    const a=this.point(x,y)
    this.zoom=clamp(this.zoom*f,this.minZoom,3.45)
    const b=this.point(x,y)
    this.x+=a.x-b.x;this.y+=a.y-b.y
    this.bound()
  }
  get spriteH(){return max(39,26/this.scale)}
  nearby(p,range=0){
    let id=null,best=range||max(22/this.scale,22)
    for(const a of this.people.values()){
      if(!this.active&&a.id===this.praying&&hypot(a.x-p.x,a.y-this.spriteH-17-p.y)<max(22/this.scale,20))return a
      const d=hypot(a.x-p.x,a.y-this.spriteH*.45-p.y)
      if(d<best){best=d;id=a.id}
    }
    return this.people.get(id)
  }
  controls(){
    const el=this.el,pts=this.pointers
    const pinch=()=>{const [a,b]=Array.from(pts.values());return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:hypot(a.x-b.x,a.y-b.y)}}
    el.addEventListener('contextmenu',e=>e.preventDefault())
    el.addEventListener('wheel',e=>{
      e.preventDefault();this.focus=null
      this.changeZoom(Math.exp(-clamp(e.deltaY,-100,100)*.0023),e.clientX,e.clientY)
    },{passive:false})
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0)return
      this.focus=null;el.setPointerCapture(e.pointerId)
      const x=e.clientX,y=e.clientY
      this.hover=this.point(x,y)
      pts.set(e.pointerId,{x,y})
      this.tapped=pts.size===1
      this.start={x,y}
      if(pts.size===1&&!this.active){
        const a=this.nearby(this.point(x,y))
        if(a)this.timer=setTimeout(()=>{
          if(this.tapped){this.held=a;this.tapped=false;el.classList.add('holding');navigator.vibrate?.(14)}
        },330)
      }else{this.cancelHold()}
    })
    el.addEventListener('pointermove',e=>{
      let x=e.clientX,y=e.clientY
      if(e.pointerType==='mouse'||pts.has(e.pointerId))this.hover=this.point(x,y)
      if(!pts.has(e.pointerId)){
        el.classList.toggle('hot',!!this.nearby(this.point(x,y)))
        return
      }
      const old=pts.get(e.pointerId)
      if(pts.size===2){
        const a=pinch();pts.set(e.pointerId,{x,y});const b=pinch()
        if(a.d&&b.d)this.changeZoom(b.d/a.d,a.x,a.y)
        this.x-=(b.x-a.x)/this.scale;this.y-=(b.y-a.y)/this.scale
      }else{
        if(hypot(x-this.start.x,y-this.start.y)>6){this.tapped=false;clearTimeout(this.timer)}
        if(!this.tapped&&!this.held){this.x-=(x-old.x)/this.scale;this.y-=(y-old.y)/this.scale}
        pts.set(e.pointerId,{x,y})
      }
      this.bound()
    })
    el.addEventListener('pointerup',e=>{
      if(!pts.has(e.pointerId))return
      pts.delete(e.pointerId)
      const p=this.point(e.clientX,e.clientY)
      if(this.held){
        const n=closest(p.x,p.y)
        this.callback(p,this.held,'drop',n)
      }else if(this.tapped&&pts.size===0)this.callback(p,this.nearby(p))
      this.cancelHold();this.tapped=false
      if(e.pointerType!=='mouse')this.hover=null
    })
    el.addEventListener('pointercancel',e=>{this.cancelHold();pts.delete(e.pointerId);this.tapped=false})
    el.addEventListener('pointerleave',()=>{if(!pts.size)this.hover=null})
  }
  cancelHold(){
    clearTimeout(this.timer);this.held=null;this.el.classList.remove('holding')
  }
  spawn(p,point){
    const a=newWalker(p,this.people.size,point)
    this.people.set(p.id,a)
    return a
  }
  build(id){
    const [x,y]=sites[id]
    this.fx.add('upgrade',x,y-20)
    this.go(x,y-44)
  }
  sync(w,announce=true){
    const ids=new Set(w.people.map(p=>p.id))
    for(const [id,a] of this.people){
      if(!ids.has(id)){
        if(announce)this.fx.float(a.x,a.y-44,a.p.name+' †','#fff0eb')
        this.people.delete(id)
      }
    }
    for(const p of w.people){
      if(this.people.has(p.id))continue
      const parent=this.people.get(p.parents?.[0])
      const a=this.spawn(p,parent)
      if(announce)this.fx.add('life',a.x,a.y)
    }
  }
  paint(w,dt,simDt){
    const {c,w:width,h:height,scale:s,fx}=this
    const moveDt=min(.14,simDt)
    this.t+=moveDt
    this.ambient+=dt
    fx.step(dt)
    const list=[...this.people.values()]
    for(const a of list){
      a.x-=a.shiftX||0;a.y-=a.shiftY||0
      if(this.held===a)continue
      if(step(a,moveDt)&&Math.random()<.42&&w.people.length<55)fx.float(a.x,a.y-this.spriteH-5,'+1','#fff8ca',jobs[a.p.job])
    }
    separate(list,this.spriteH,moveDt)
    if(this.focus){
      const a=this.people.get(this.focus)
      if(a){
        this.x=a.x;this.y=a.y-36;this.bound()
      }else this.focus=null
    }
    c.setTransform(this.dpr,0,0,this.dpr,0,0)
    const shake=this.reduce?0:fx.shake()
    c.save()
    c.translate(width/2-this.x*s+shake*sin(this.ambient*97),height/2-this.y*s+shake*cos(this.ambient*153))
    c.scale(s,s)
    c.imageSmoothingEnabled=s<1.18
    if(island.naturalWidth)c.drawImage(island,0,0,W,H)
    else{c.fillStyle='#0b4561';c.fillRect(0,0,W,H)}
    atmosphere(c,this.t,w)
    if(builds.naturalWidth) for(const [i,id] of categories.entries()){
      if(id==='fountain'?w.era<2:!w.upgrades[id])continue
      const [x,y,size]=sites[id]
      const dim=size+min(4,(w.upgrades[id]||1)-1)*4
      c.drawImage(builds,i%3*512,floor(i/3)*512,512,512,x-dim/2,y-dim*.89,dim,dim)
    }
    fx.ground(c)
    this.praying=pendingPrayer(w)?.person.id
    const target=this.hover?this.nearby(this.hover):null
    list.sort((a,b)=>a.y-b.y)
    const h=this.spriteH
    const time=this.t
    const bubs=[]
    for(const a of list){
      if(this.held===a)continue
      const {x,y,p}=a
      const blessed=p.blessedUntil>w.time
      if(blessed){
        light(c,x,y-h*.7,h,'#ffb344',.39)
        star(c,x+sin(time*3)*21,y-h-6+cos(time*3)*5,5,'#fff997')
      }
      const marked=this.focus===a.id||a===target
      if(marked){
        c.lineWidth=2.5/s;c.strokeStyle='#fff594';c.beginPath();c.ellipse(x,y,22,9,0,0,6.29);c.stroke()
      }
      drawVillager(c,p,x,y,h,a.frame,(a.scared>0||p.stunnedUntil>w.time)?'scared':a.action,a.dir)
      if(marked||this.names)bubs.push([a,true])
      else if(a.id===this.praying)bubs.push([a,'prayer'])
      else if(!blessed&&list.length<=65&&((a.id+floor(time/7)*3)%15===3||a.id%25===13)&&time%7<5.75)bubs.push([a,false])
    }
    for(const [a,label] of bubs){
      if(label==='prayer'){bubble(c,a.x,a.y-h-17,time,'prayer');continue}
      if(!label){bubble(c,a.x,a.y-h-17,time,a.id%2===1);continue}
      c.save();c.translate(a.x,a.y-h-5);c.scale(1/s,1/s)
      c.textAlign='center';c.lineJoin='round';c.font='bold 14px Gal, sans-serif'
      const name=a.p.name+(a.id===this.praying?' !':'')
      c.lineWidth=4;c.strokeStyle='#122337';c.strokeText(name,0,0);c.fillStyle='#fffbdc';c.fillText(name,0,0);c.restore()
    }
    if(this.held&&this.hover){
      const n=closest(this.hover.x,this.hover.y)
      c.fillStyle='#ffe58ebf';c.beginPath();c.ellipse(n.x,n.y,23,10,0,0,6.29);c.fill()
      drawVillager(c,this.held.p,this.hover.x,this.hover.y+h,h*1.22,this.ambient,'scared','down')
    }
    if(this.active&&this.hover){
      const {x,y}=this.hover
      const r=this.active.radius||28
      c.beginPath();c.ellipse(x,y,r,r*.73,0,0,6.29)
      const color=ink[this.active.id]
      c.fillStyle=color+'32';c.fill()
      c.strokeStyle=color;c.lineWidth=2.4/s;c.setLineDash([8,5]);c.stroke();c.setLineDash([])
    }
    fx.draw(c,s,atlas)
    c.restore()
    if(!this.reduce)weather(c,time,w,width,height)
  }
}
