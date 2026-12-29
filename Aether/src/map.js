import { drawVillager } from './villagers.js'
import {registerWalkers,lastPosition} from './footprints.js'
import {feet,heightAt,motionTime} from './walking.js'
import { closest, step, newWalker, separate, socialize, setRoutes, changeRoads } from './paths.js'
import { Effects, light, ink } from './effects.js'
import { pendingPrayer, eraUpgrades } from './sim.js'
import { environment, habitats, lighting, weather, prayerMarker, drawFire, hearthStrength } from './nature.js'
import { drawFauna } from './fauna.js'
import { drawTransport } from './transport.js'
import { scenes, loadPlate } from './epochs.js'
import { drawSettlement, homePoint, fieldPoint } from './settlement.js'
import { verse } from './soul.js'
import { perform, drawWords } from './encounters.js'
import { underfoot, air } from './microclimate.js'
import { arrangeCare,stayAtHome } from './childhood.js'

const {min,max,sin,cos,round,hypot,floor}=Math
const clamp=(v,lo,hi)=>max(lo,min(hi,v))
const W=1586,H=992
const sites={house:[292,809,215],farm:[114,243,176],temple:[1030,213,146],library:[1275,237,168],clinic:[123,818,179],fountain:[790,480,105]}
const categories=Object.keys(sites)
const buildings=[[806,249,162,110,'temple'],[506,279,90,79,'house'],[402,439,118,88,'house'],[620,607,115,98,'house'],[1109,305,128,92,'clinic'],[1126,484,125,99,'library'],[122,354,114,138,'farm'],[1007,394,50,47,'farm']]
export function structure(x,y,w){
  const scene=scenes[w.era]
  if(scene.centers){
    const i=scene.centers.findIndex(([u,v,a,b])=>Math.abs(x-u)<a&&Math.abs(y-v)<b)
    return i!==-1?categories[i]:scene.extra?.find(([u,v,a,b])=>Math.abs(x-u)<a&&Math.abs(y-v)<b)?.[4]
  }
  for(const [key,[u,v,width]] of Object.entries(sites)){
    if(w.upgrades[key] && Math.abs(x-u)<width/2&&y<v&&y>v-width)return key
  }
  return buildings.find(([u,v,a,b])=>Math.abs(x-u)<a&&Math.abs(y-v)<b)?.[4]
}
export const loadSprite = url => {const img=new Image();img.src=url;return img}
let builds
const atlas=loadSprite('./relics.webp')
function landmark(c,id,i,level){
  builds??=loadSprite('./cottages.webp')
  if(!builds.naturalWidth)return
  const [x,y,size]=sites[id]
  const d=size+min(4,(level||1)-1)*3
  c.save();c.translate(x,y)
  c.scale(1,.38)
  const shade=c.createRadialGradient(20,0,0,20,0,d*.55)
  shade.addColorStop(0,'#19140ecc');shade.addColorStop(.7,'#19140e70');shade.addColorStop(1,'#19140e00')
  c.fillStyle=shade;c.fillRect(20-d*.55,-d*.55,d*1.1,d*1.1)
  c.restore()
  c.drawImage(builds,i%3*512+2,floor(i/3)*512+3,508,506,x-d/2,y-d*.93,d,d)
}

import {closePlate,passing,focusGroup,inFrame} from './optics.js'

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
    if(!this.el.clientWidth||!this.el.clientHeight)return
    const w=this.w=this.el.clientWidth,h=this.h=this.el.clientHeight
    this.dpr=min(window.devicePixelRatio||1,2,Math.sqrt(4100000/(w*h)))
    // Assigning even the same dimensions clears the bitmap. A paused
    // decision scene may not otherwise need to repaint on this event.
    if(this.el.width!==round(w*this.dpr))this.el.width=round(w*this.dpr)
    if(this.el.height!==round(h*this.dpr))this.el.height=round(h*this.dpr)
    this.base=max(w/W,h/H)
    if(w/h<.65)this.base=max(h/H,w/580)
    this.minZoom=1
    this.bound()
    if(this.lot)this.frameLot(this,this.lot)
  }
  get scale(){return this.base*this.zoom}
  overview(canvas){
    const c=canvas.getContext('2d')
    const island=loadPlate(this.era)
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
  center(){this.lot=null;this.observing=null;this.focus=null;this.zoom=1;this.x=793;this.y=480;this.bound()}
  go(x,y){this.lot=null;this.zoom=max(this.zoom,1.46);this.x=x;this.y=y;this.bound()}
  visitHome(w,h){
    this.frameLot(w,{id:h.id,level:h.level})
  }
  visitField(w,h,worker){
    this.frameLot(w,{field:true,id:h.id,worker,since:w.time})
  }
  // Locations, scales and even the number of visible plots change across
  // ages. Keep the family's ID and the original harvest/completion clock.
  frameLot(w,view){
    const {x,y,s}=view.field?fieldPoint(w,view.id):homePoint(w,view.id)
    this.focus=null;this.hover=null;this.tour=false
    this.zoom=view.field?clamp(min(this.w/118,this.h/174)/(s*this.base),2.3,5.5):
      clamp(min(this.w/148,this.h/162)/(s*this.base),1.9,3.7)
    this.go(x,y-(view.field?17:30)*s)
    this.lot=view
  }
  snapshotView(){
    return {x:this.x,y:this.y,zoom:this.zoom,focus:this.focus,lot:this.lot}
  }
  beginPreview(){
    // A preview borrows the same resident IDs. Leave the actual walkers,
    // their unfinished journeys and effects frozen while looking ahead.
    this.returnView={...this.snapshotView(),people:this.people,fx:this.fx,t:this.t}
    this.people=new Map()
    this.fx=new Effects()
    this.center()
  }
  restoreView(view){
    Object.assign(this,view)
    if(this.lot)this.frameLot(this,this.lot)
    else this.bound()
    this.snapFocus=!!this.focus
  }
  follow(id){
    this.focus=id
    const a=this.people.get(id)
    if(a){this.zoom=max(this.zoom,1.98);this.go(a.x,a.y-30)}
  }
  point(x,y){return {x:this.x+(x-this.w/2)/this.scale,y:this.y+(y-this.h/2)/this.scale}}
  changeZoom(f,x=this.w/2,y=this.h/2){
    this.tour=false
    if(this.observing){
      this.observing.factor=clamp(this.observing.factor*f,.47,1.46)
      return
    }
    const a=this.point(x,y)
    const limit=clamp(this.h*.78/(this.spriteH*this.base),4,13)
    this.zoom=clamp(this.zoom*f,this.minZoom,limit)
    const b=this.point(x,y)
    this.x+=a.x-b.x;this.y+=a.y-b.y
    this.bound()
  }
  get spriteH(){return this.era<2?55:this.era<=5?50:46}
  personHeight(y){return heightAt(this.era,y)}
  nearby(p,range=0){
    let id=null,best=range||max(22/this.scale,22)
    for(const a of this.people.values()){
      if(!this.active&&a.id===this.praying&&hypot(a.x-p.x,a.y-this.personHeight(a.y)-17/this.scale-p.y)<max(22/this.scale,12))return a
      if(this.roofs?.occludes(a.y,p.x,p.y))continue
      const human=this.personHeight(a.y)*(a.p.age<16?.54+.024*a.p.age:1)
      const tall=human*(['ritual','plant','sow','tend','harvest','bundle','forage','build','visit','care','rest','eat'].includes(a.action)?.74:1)
      const d=a.action==='cradle'?hypot((a.x-p.x)*.5,a.y-8-p.y):
        a.action==='hospital'?hypot((a.x-p.x)*.61,a.y-6-p.y):
        this.scale>2.2?hypot(a.x-p.x,clamp(p.y,a.y-tall,a.y-4)-p.y)+.055*Math.abs(p.y-a.y+tall*.48):
        hypot(a.x-p.x,a.y-this.spriteH*(a.action==='ritual'?.28:.45)-p.y)
      if(d<best){best=d;id=a.id}
    }
    return this.people.get(id)
  }
  controls(){
    const el=this.el,pts=this.pointers
    const pinch=()=>{const [a,b]=Array.from(pts.values());return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:hypot(a.x-b.x,a.y-b.y)}}
    el.addEventListener('contextmenu',e=>e.preventDefault())
    el.addEventListener('wheel',e=>{
      e.preventDefault();if(!this.observing)this.focus=null
      this.changeZoom(Math.exp(-clamp(e.deltaY,-100,100)*.0023),e.clientX,e.clientY)
    },{passive:false})
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0)return
      // A short touch must leave the family's crop and tracker in place until
      // release. Cancel the view on a real pan, pinch or drag instead.
      if(pts.size)this.lot=null
      if(!this.observing)this.focus=null
      this.tour=false;el.setPointerCapture(e.pointerId)
      const x=e.clientX,y=e.clientY
      this.hover=this.point(x,y)
      pts.set(e.pointerId,{x,y})
      this.tapped=pts.size===1
      this.start={x,y,viewed:this.roofs?.viewed}
      if(pts.size===1&&!this.active&&!this.cinema&&!this.preview&&!this.observing){
        const a=this.nearby(this.point(x,y))
        if(a&&a.p.age>=3&&a.action!=='hospital')this.timer=setTimeout(()=>{
          if(this.tapped){this.lot=null;this.held=a;this.tapped=false;el.classList.add('holding');navigator.vibrate?.(14)}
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
        if(!this.observing){this.x-=(b.x-a.x)/this.scale;this.y-=(b.y-a.y)/this.scale}
      }else{
        if(hypot(x-this.start.x,y-this.start.y)>6){this.lot=null;this.tapped=false;clearTimeout(this.timer)}
        if(!this.tapped&&!this.held&&!this.observing){this.x-=(x-old.x)/this.scale;this.y-=(y-old.y)/this.scale}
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
      }else if(this.tapped&&pts.size===0){
        this.lot=null
        this.callback(p,this.nearby(p))
      }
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
    const [x,y]=scenes[this.era].centers?.[categories.indexOf(id)]||sites[id]
    this.construction={id,until:this.ambient+4}
    this.focus=null
    this.fx.add('upgrade',x,y-20)
    this.go(x,y-44)
  }
  sync(w,announce=true,advanceEra=false){
    if(this.era!==w.era){
      if(!advanceEra||this.preview)this.lot=null
      if(this.era!=null&&!this.reduce&&(!this.observing||this.preview)){
        const snap=document.createElement('canvas')
        snap.width=this.el.width;snap.height=this.el.height
        snap.getContext('2d').drawImage(this.el,0,0)
        this.transition={snap,time:0}
      }else this.transition=null
      this.era=w.era
      loadPlate(w.era)
      setRoutes(w.era,scenes[w.era])
      this.facilities=eraUpgrades(w)
      this.cancelHold();this.tapped=false;this.hover=null
      if(advanceEra&&!this.preview){
        // Only a live era change carries people into the new road network.
        // Previews and replacement worlds can reuse the same resident IDs.
        for(const a of this.people.values())changeRoads(a)
        if(!this.observing&&this.lot)this.frameLot(w,this.lot)
      }else this.people.clear()
      this.fx=new Effects()
      this.construction=null
      announce=false
    }
    if(!this.preview&&this.returnView)this.people=this.returnView.people
    if(!this.preview)registerWalkers(w,this.people)
    const ids=new Set(w.people.map(p=>p.id))
    for(const [id,a] of this.people){
      if(!ids.has(id)){
        if(announce)this.fx.float(a.x,a.y-44,a.p.name+' †','#fff0eb')
        this.people.delete(id)
      }
    }
    for(const p of w.people){
      if(this.people.has(p.id))continue
      const pos=!this.preview&&lastPosition(w,p.id)
      const a=this.spawn(p,pos||undefined)
      if(pos)Object.assign(a,pos)
      // An infant is assigned a cradle during arrangeCare, not at its
      // parent's feet. Wait for the actual seat before marking an arrival.
      if(announce&&!this.reduce&&!this.observing)a.arriving=true
    }
  }
  tourCamera(dt){
    const views=[[793,460,1.54],[745,402,1.96],[240,383,1.73],[173,585,2.1],[572,595,1.54],[1141,658,1.81],[1387,500,2.05],[1249,262,1.8],[815,420,1.72],[790,485,1]]
    const time=(this.ambient-this.tourStart)*.108
    const i=Math.floor(time)%views.length
    const a=views[i],b=views[(i+1)%views.length]
    const s=(1-cos((time%1)*Math.PI))*.5
    const f=1-Math.exp(-dt*.6)
    this.x+=(a[0]+(b[0]-a[0])*s-this.x)*f
    this.y+=(a[1]+(b[1]-a[1])*s-this.y)*f
    this.zoom+=(a[2]+(b[2]-a[2])*s-this.zoom)*f
    this.bound()
  }
  observe(id,auto=false){
    if(!this.people.has(id))return
    const origin=this.observing?.origin??this.snapshotView()
    this.lot=null
    this.observing={origin,auto,factor:1,since:this.ambient,snap:true}
    this.focus=id;this.hover=null;this.tour=false;this.cancelHold()
  }
  leave(){
    if(!this.observing)return
    this.restoreView(this.observing.origin)
    this.observing=null
  }
  frameScene(dt,w){
    const v=this.observing,a=this.people.get(this.focus)
    if(!a)return
    const other=this.people.get(a.with)
    const care=other&&(other.action==='tendBaby'||a.action==='tendBaby')
    const pair=other&&(care||a.action!=='walk'&&other.action!=='walk')&&hypot(a.x-other.x,a.y-other.y)<69
    const dx=pair?(other.x-a.x)*.5:0,dy=pair?(other.y-a.y)*.5:0
    const lying=a.action==='hospital',child=a.p.age<16
    const bed=lying?a:pair&&other.action==='hospital'?other:null
    const newborn=a.action==='cradle'?a:pair&&other.action==='cradle'?other:null
    const young=a.careSeat?.child?a:pair&&other.careSeat?.child?other:null
    const size=this.personHeight(a.y)*(child&&!pair?.61+.021*a.p.age:1)
    const kneeling=!pair&&['sow','tend','harvest','bundle','build'].includes(a.action)
    // Open the frame for the last strokes so that the doorway belongs
    // to the same shot when the builder stands up. Respect manual zoom.
    const house=!v.story&&!pair&&a.action==='build'&&w.homes?.[a.p.homeId-1]
    const door=!v.story&&!pair&&(a.admiring||(house&&a.p.activityUntil-w.time<=4&&
      house.level<5&&w.wood>=4+house.level*4&&homePoint(w,a.p.homeId)))
    const headroom=kneeling?(this.h<475?.49:.555):this.h<475?.465:this.w<this.h?.435:.53
    const area=door?max(89,Math.abs(a.x-door.x)+56):a.bedside?113:bed?pair?100:90:newborn?pair?72:57:young?pair?76:51:pair?88:kneeling?51:61
    const fill=min(this.h*(door?.425:headroom),this.w*size/area,570)
    const z=clamp(fill*v.factor/(size*this.base),1.8,13)
    const speed=(v.snap||this.reduce)?1:1-Math.exp(-dt*7.4)
    this.zoom+=(z-this.zoom)*speed
    // At a workstation dir is the vector to the work surface, not a unit
    // direction. Keep the frame centred on the hands even at a distant slot.
    const toward=kneeling&&a.dir?.x?a.dir.x/max(1,hypot(a.dir.x,a.dir.y)):0
    const cx=door?a.x*.56+door.x*.44:a.bedside?a.bedside.patient.x+2:bed&&pair?bed.x-4:newborn?newborn.x-(pair?6:0):a.x+dx+toward*size*.085
    const lift=v.story&&this.w>this.h&&this.h>=500?.139:a.bedside&&this.w>this.h?.117:this.h<475?.064:.044
    const cy=(door?a.y-max(size*.46,(a.y-door.y+40)*.53):bed&&pair?bed.y-size*.46:newborn?newborn.y-(pair?21:8):a.y+dy-size*(lying?.20:kneeling?.245:young?.4:.53))+this.h*lift/this.scale
    const moving=a.action==='walk'
    const pan=(v.snap||this.reduce||hypot(cx-this.x,cy-this.y)*this.scale>this.w*.76)?1:1-Math.exp(-dt*(moving?10:7))
    this.x+=(cx-this.x)*pan;this.y+=(cy-this.y)*pan
    v.snap=false
    this.bound()
  }
  movePeople(w,dt,moveDt,rate=1){
    const real=moveDt/max(1,rate),motion=motionTime(moveDt,real)
    const scene=scenes[w.era]
    const list=[...this.people.values()]
    arrangeCare(this.preview?null:w,this.people)
    for(const a of list){
      a.x-=a.shiftX||0;a.y-=a.shiftY||0
      if(this.held===a)continue
      if(a.strike>0){
        a.strike-=dt;a.action='scared';a.frame+=dt
        continue
      }
      if(a.careSeat?.child){
        const x=a.x,y=a.y
        stayAtHome(a,w,moveDt,motion)
        feet(a,x,y,w.era,motion)
      }else step(a,moveDt,w.time,this.people,this.preview?null:w,scene,real)
      if(a.arriving){
        a.arriving=false
        if(!this.reduce&&!this.observing)this.fx.add('arrival',a.x,a.y)
      }
    }
    separate(list,this.spriteH*.89,motion)
    if(this.preview||!w.homes)socialize(list,moveDt)
    if(!this.preview&&w.homes)perform(list,w,this.lot?.id,this.focus)
    return list
  }
  paint(w,dt,simDt,rate=1){
    if(this.tour)this.tourCamera(dt)
    const scene=scenes[w.era],island=loadPlate(w.era)
    // Decode can span several ticks on mobile. Keep the old canvas while
    // the actors, expressions and dialogue advance on the new road graph.
    const waiting=!island.naturalWidth&&(this.transition||this.observing)&&!island.complete
    const {c,w:width,h:height,fx}=this
    const moveDt=min(.16*rate,simDt)
    this.t+=moveDt
    this.ambient+=dt
    fx.step(dt)
    const list=this.movePeople(w,dt,moveDt,rate)
    if(waiting)return
    if(this.observing)this.frameScene(dt,w)
    else if(this.focus){
      const a=this.people.get(this.focus)
      if(a){
        const f=this.snapFocus?1:1-Math.exp(-dt*6)
        this.x+=(a.x-this.x)*f;this.y+=(a.y-30-this.y)*f;this.bound()
      }else this.focus=null
    }
    this.snapFocus=false
    const s=this.scale
    const detail=this.zoom>2?{x:this.x,y:this.y,w:width,h:height,t:this.t,reduce:this.reduce,zoom:this.zoom,scale:s,walkers:list}:null
    c.setTransform(this.dpr,0,0,this.dpr,0,0)
    const shake=this.reduce?0:fx.shake()
    c.save()
    c.translate(width/2-this.x*s+shake*sin(this.ambient*97),height/2-this.y*s+shake*cos(this.ambient*153))
    c.scale(s,s)
    c.imageSmoothingEnabled=true
    const portrait=this.observing&&this.people.get(this.focus)
    const partner=portrait&&this.people.get(portrait.with)
    const near=focusGroup(portrait,partner,s)
    const lens=near&&c.getTransform()
    const plate=island.naturalWidth&&(s>3.8||portrait&&s>2.3)?closePlate(island,W,H):island
    if(island.naturalWidth)c.drawImage(plate,0,0,W,H)
    else{c.fillStyle='#0b4561';c.fillRect(0,0,W,H)}
    environment(c,this.t,w,scene)
    if(w.era===5)for(const [i,id] of categories.entries()){
      if(id==='fountain'||!w.upgrades[id])continue
      landmark(c,id,i,w.upgrades[id])
    }
    fx.ground(c)
    if(this.lot&&!this.lot.field){
      const pt=homePoint(w,this.lot.id)
      c.save()
      c.lineWidth=1.6/s;c.strokeStyle='#ffe0a2'
      c.shadowColor='#39280f';c.shadowBlur=3
      c.beginPath();c.ellipse(pt.x,pt.y-8*pt.s,53*pt.s,21*pt.s,0,0,Math.PI*2);c.stroke()
      c.restore()
    }
    const following=this.people.get(this.focus)
    const subjects=portrait?.bedside?[portrait.bedside.patient,portrait.bedside.visitor,portrait.bedside.healer]:[following,partner]
    this.roofs=!this.preview&&w.homes?drawSettlement(c,this.t,w,scene,subjects,this.lot):null
    if(detail)underfoot(c,w,scene,detail)
    drawTransport(c,this.t,w.era,scene.land,scene.water)
    drawFauna(c,this.t,scene.habitats||(w.era===5?habitats:{}))
    this.praying=this.preview?null:pendingPrayer(w)?.person.id
    const target=this.hover&&!this.cinema&&!this.preview?this.nearby(this.hover):null
    list.sort((a,b)=>a.y-b.y)
    const h=this.spriteH
    const time=this.t
    const bubs=[]
    // Split the crowd at the front edge of the tall plaza object.
    let foreground=false
    const split=scene.fire?scene.fire[1]+6*scene.fire[2]:scene.mask?max(...scene.mask.map(q=>q[1])):467
    const plaza=()=>{
      foreground=true
      if(scene.fire){drawFire(c,time,scene,undefined,this.preview?1:hearthStrength(w));return}
      // A magnified cutout of the painted plaza has a sharp polygonal
      // edge through people. In close-up the base plate already shows it.
      if(near||!island.naturalWidth||(!scene.mask&&w.era!==5))return
      c.save()
      c.beginPath()
      for (const [x,y] of scene.mask||[[757,411],[790,389],[824,407],[816,416],[815,444],[821,449],[819,467],[807,472],[787,474],[764,467],[757,455],[764,447],[764,416]])c.lineTo(x,y)
      c.closePath();c.clip()
      c.drawImage(plate,0,0,W,H)
      c.restore()
    }
    const actionFor=a=>a.action==='walk'&&a.p.activity==='hospital'?'walk':a.action!=='hospital'&&a.action!=='cradle'&&(a.scared>0||a.p.stunnedUntil>w.time)?'scared':a.pivot?'walk':a.action
    const drawSubject=a=>{
      const {p,x,y}=a
      drawVillager(c,p,x,y,this.personHeight(y),a.frame,actionFor(a),a.pivot||a.dir,w.era,a.face,a===portrait||a===partner)
    }
    for(const a of list){
      if(this.held===a)continue
      const {x,y,p}=a
      if(y>split&&!foreground)plaza()
      this.roofs?.drawTo(y)
      this.roofs?.drawFront(this.reduce,y)
      if(near&&!inFrame(a,this.personHeight(y),this,s))continue
      const blessed=p.blessedUntil>w.time
      if(blessed){
        light(c,x,y-h*.7,h,'#ffb344',.30)
        light(c,x+sin(time*2)*13,y-h-2+cos(time*3)*5,6,'#fffabc',.9)
      }
      const marked=this.focus===a.id||a===target
      if(marked&&!this.observing){
        c.lineWidth=1.6/s;c.strokeStyle='#fff2b8';c.beginPath();c.ellipse(x,y,16,7,0,0,6.29);c.stroke()
      }
      if(near){
        if(!near.includes(a)){
          passing(c,a,this.personHeight(y),actionFor(a),w.era,portrait,partner,lens)
        }
      }else drawSubject(a)
      if(!this.observing&&['sing','court','ritual','hospital'].includes(a.action))this.moment(a,w,marked)
      if(this.cinema||this.preview||this.observing)continue
      if(marked||this.names)bubs.push([a,true])
      else if(a.id===this.praying)bubs.push([a,'prayer'])
    }
    this.roofs?.drawFront(this.reduce)
    this.roofs?.drawTo(Infinity)
    if(!foreground)plaza()
    if(!near&&w.era===6&&island.naturalWidth){
      // The southerly passage runs behind the roof of the market arcades.
      c.save();c.beginPath()
      for(const [x,y] of [[825,586],[973,525],[1051,650],[983,679],[927,670],[844,700]])c.lineTo(x,y)
      c.closePath();c.clip();c.drawImage(plate,0,0,W,H);c.restore()
    }
    // Never alpha-blend a passer or a roof through the subject's body.
    // The in-focus actors are drawn once, in order, before air and lighting.
    if(near)for(const a of near)if(a!==this.held)drawSubject(a)
    if(detail)air(c,w,scene,detail)
    lighting(c,time,w,scene)
    if(!this.cinema&&!this.observing&&!this.preview&&!this.active&&!this.held){
      const hovered=!target&&this.hover&&structure(this.hover.x,this.hover.y,w)
      for(const [i,{id,name}] of this.facilities.entries()){
        const built=this.construction?.id===id&&this.construction.until>this.ambient
        if(!built&&hovered!==id&&!(this.names&&w.upgrades[id]))continue
        const [x,y]=scene.centers?.[i]||sites[id]
        const label=name+(w.upgrades[id]?'  Lv.'+w.upgrades[id]:'  ＋')
        c.save();c.translate(x,y-(w.era===5?89:25));c.scale(1/s,1/s)
        c.font='bold 13px "Malgun Gothic", sans-serif';c.textAlign='center'
        const d=c.measureText(label).width/2+12
        c.fillStyle='#151713ea';c.strokeStyle='#f0d097'
        c.beginPath();c.roundRect(-d,-20,2*d,28,7);c.fill();c.stroke()
        c.fillStyle='#fff3d5';c.fillText(label,0,-1);c.restore()
      }
    }
    const labels=[]
    for(const [a,label] of bubs.sort(([a],[b])=>Number(b.id===this.focus)-Number(a.id===this.focus))){
      const top=a.action==='hospital'?a.y-24-24/s:a.y-this.personHeight(a.y)
      if(label==='prayer'){prayerMarker(c,a.x,top-17/s,time,s);continue}
      const name=a.p.name+(a.id===this.praying?' !':'')
      const u=a.x*s,v=top*s,r=name.length*7+5
      if(a!==target&&a.id!==this.praying&&labels.some(l=>Math.abs(l.v-v)<18&&Math.abs(l.u-u)<l.r+r))continue
      labels.push({u,v,r})
      c.save();c.translate(a.x,top-5/s);c.scale(1/s,1/s)
      c.textAlign='center';c.lineJoin='round';c.font='bold 14px "Malgun Gothic", sans-serif'
      c.lineWidth=4;c.strokeStyle='#122337';c.strokeText(name,0,0);c.fillStyle='#fffbdc';c.fillText(name,0,0);c.restore()
    }
    if(this.held&&this.hover){
      const n=closest(this.hover.x,this.hover.y)
      c.fillStyle='#ffe58ebf';c.beginPath();c.ellipse(n.x,n.y,23,10,0,0,6.29);c.fill()
      light(c,this.hover.x,this.hover.y+h*.3,h,'#ffe18d',.44)
      drawVillager(c,this.held.p,this.hover.x,this.hover.y+h,h*1.22,this.ambient,'scared','down',w.era)
    }
    if(this.active&&this.hover){
      const {x,y}=this.hover
      const r=this.active.radius||28
      c.beginPath();c.ellipse(x,y,r,r*.73,0,0,6.29)
      const color=ink[this.active.id]
      c.fillStyle=color+'32';c.fill()
      c.strokeStyle=color;c.lineWidth=2.4/s;c.setLineDash([8,5]);c.stroke();c.setLineDash([])
    }
    fx.draw(c,s,atlas,this.reduce||!!this.observing)
    c.restore()
    if(!this.reduce)weather(c,time,w,width,height)
    drawWords(c,this,list)
    if(this.transition){
      this.transition.time+=dt
      const t=min(1,this.transition.time/(this.preview?.36:1.1))
      c.save()
      c.globalAlpha=(1-t)**2
      c.drawImage(this.transition.snap,0,0,width,height)
      c.globalAlpha=sin(t*Math.PI)*(this.preview?.07:.32)
      c.fillStyle='#ffe9a5';c.fillRect(0,0,width,height)
      c.restore()
      if(t>=1)this.transition=null
    }
  }
  moment(a,w,marked){
    const {p,x,y,action}=a,c=this.c,t=this.t,s=this.scale
    const phase=(t*.71+p.id*.31)%1
    if(action==='court'&&p.companionId>p.id)return
    const unit=min(1.55,max(.79,s))
    const dy=action==='hospital'?24:action==='ritual'?39:this.personHeight(y)+3
    c.save();c.translate(x,y-dy);c.scale(unit/s,unit/s)
    c.lineJoin='round';c.lineCap='round'
    if(action==='hospital'){
      c.translate(0,-7+sin(t*3)*1.5)
      c.fillStyle='#762a29';c.strokeStyle='#ffd3ad';c.lineWidth=1
      c.beginPath();c.arc(0,0,10,0,Math.PI*2);c.fill();c.stroke()
      c.fillStyle='#fffaf3';c.fillRect(-2,-6,4,12);c.fillRect(-6,-2,12,4)
    }else if(action==='sing'){
      for(let j=0;j<2;j++){
        const k=(phase+j*.5)%1
        c.save();c.translate((j?1:-1)*(17+sin(k*5)*7),-4-k*24)
        c.globalAlpha=Math.sin(k*3.14159);c.strokeStyle='#352714';c.lineWidth=3;c.fillStyle='#fff2b5';c.font='bold 20px "Segoe UI Symbol",sans-serif';c.strokeText('♪',-6,0);c.fillText('♪',-6,0);c.restore()
      }
      if(marked&&!this.cinema){
        c.font='600 12px "Malgun Gothic",sans-serif';c.textAlign='center'
        const line=verse(w,p),d=c.measureText(line).width/2+10
        c.fillStyle='#19150fde';c.beginPath();c.roundRect(-d,-54,d*2,24,9);c.fill()
        c.fillStyle='#ffe2a0';c.fillText(line,0,-38)
      }
    }else if(action==='court'){
      c.translate(-11,-11-phase*20);c.globalAlpha=sin(phase*3.14159)
      c.fillStyle='#ff9692';c.strokeStyle='#6e2a1d';c.lineWidth=1.3
      c.beginPath();c.moveTo(0,7);c.bezierCurveTo(-17,-4,-6,-12,0,-5);c.bezierCurveTo(6,-12,17,-4,0,7);c.fill();c.stroke()
    }else{
      light(c,0,0,47,'#ffcb68',.28)
      for(let i=0;i<7;i++){
        const k=(phase+i/7)%1
        c.globalAlpha=sin(k*3.14159)
        c.fillStyle='#ffefbe';c.fillRect(16*sin(i*3.7+k),-40*k,2,2)
      }
    }
    c.restore()
  }
}
