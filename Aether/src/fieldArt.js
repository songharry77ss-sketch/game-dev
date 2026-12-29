// The beds share the projection of the paths. Small map tiles and close
// views use the same plant positions. Only visible, magnified plots use the
// larger canvas. Keep these separate from the atlas of houses and brambles.
const {sin,cos,PI,floor,min,max}=Math
const views=[new Map(),new Map()]
const anchor=(x,y)=>[x+.37*y,y+.13*x]
const stageOf=plot=>!plot||plot.stage==='fallow'?0:plot.stage==='ripe'?10:max(1,min(9,floor(plot.progress*10)))
const bedKind=era=>era<4?0:era<7?1:era===7?2:era===8?3:4
const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

function stroke(c,color,w,a,b){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
}
function shape(c,paint,...p){
  c.beginPath()
  for(const a of p)c.lineTo(...a)
  c.closePath();c.fillStyle=paint;c.fill()
}
function oval(c,color,x,y,w,h,angle=0){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,2*PI);c.fill()
}
function grad(c,a,b,colors){
  const g=c.createLinearGradient(...a,...b)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}

// A tapering blade has a raised, sunlit fold and a shaded underside.
function blade(c,x,y,dx,dy,curve,width,paint){
  c.beginPath();c.moveTo(x,y)
  c.quadraticCurveTo(x+curve-width,y+dy*.83,x+dx,y+dy)
  c.quadraticCurveTo(x+curve+width,y+dy*.58,x,y)
  c.fillStyle=paint;c.fill()
}
function ear(c,x,y,d,h,bright,fine){
  const k=h*.22,lean=d*.53
  c.save();c.translate(x,y);c.rotate(lean)
  oval(c,'#956127',0,-k*.45,k*.235,k*.69)
  if(fine){
    for(let i=0;i<7;i++){
      const s=i%2?1:-1,u=k*s*.14,v=-(i*.142+.04)*k
      oval(c,i%2?(bright?'#ffd56a':'#dda049'):(bright?'#e5ae43':'#b47a26'),u,v,k*.133,k*.225,s*.52)
      stroke(c,bright?'#ffefae':'#f1c15d',.098,[u,v],[u+s*k*.21,v-k*.55])
    }
  }else oval(c,bright?'#f8cd67':'#df9e37',-.09,-k*.54,k*.222,k*.586,d*.06)
  stroke(c,bright?'#fff2a8':'#deb059',.109,[-.11,-.27*k],[.02,-1.56*k])
  c.restore()
}
function shoot(c,x,y,h,d,growth,lit,fine){
  const ripe=growth===10,late=growth>=8
  const u=x+d,v=y-h
  const stem=ripe?(lit?'#e9bc52':'#b27c29'):late?'#b6b241':lit?'#91ad3b':'#617d25'
  c.lineWidth=ripe?.32:.38;c.strokeStyle=stem
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+d*.23,y-h*.67,u,v);c.stroke()
  const w=min(.82,.29+h*.059)
  for(let j=0;j<3;j++){
    const side=j%2?-1:1,dx=(.93+.137*h)*side+d*.26
    const b=y-j*h*.172
    const pale=ripe?(j===1?'#fee48b':'#be8e34'):late?'#bbbd4d':j===1?'#bdd458':'#739d34'
    blade(c,x+d*.087*j,b,dx,-h*(.31+.12*(j%2)),dx*.28,w,ripe?'#885a22':'#32541c')
    blade(c,x+d*.087*j-.04,b,dx-.12,-h*(.31+.12*(j%2))-.11,dx*.28-.08,w*.62,lit?pale:stem)
  }
  if(ripe)ear(c,u,v,d*.43,h,lit,fine)
  else if(late)oval(c,lit?'#d6ce65':'#8e973b',u,v,.39,1.36,d*.24)
}
function soil(c,kind,rnd,fine){
  const future=kind===4
  const corners=[anchor(-26,-16),anchor(26,-16),anchor(26,15),anchor(-26,15)]
  shape(c,'#2416098c',...corners.map(([x,y])=>[x+1,y+1.8]))
  shape(c,future?'#244d4a':'#402817',...corners)
  for(let row=0;row<5;row++){
    const y=-13+row*6
    const a=[.37*y+.36,y-2.74],b=[.37*y-.36,y+2.74]
    const colors=future?['#102c2a','#467772','#285459','#153338']:['#49301b','#95663d','#795030','#60412a','#382015']
    shape(c,grad(c,a,b,colors),anchor(-26,y-2.87),anchor(26,y-2.87),anchor(26,y+2.87),anchor(-26,y+2.87))
    if(!future){
      const specks=fine?151:45
      for(let i=0;i<specks;i++){
        const [x,v]=anchor(51*rnd()-25.5,y+rnd()*5.8-2.9)
        const r=.08+.57*rnd()**3
        oval(c,rnd()<.62?'#2c180c76':'#f4c4867a',x,v,r,.56*r,rnd()*.7-.2)
        if(fine&&r>.44)stroke(c,'#f5d69a99',.092,[x-r*.67,v-r*.31],[x-.02,v-r*.59])
      }
    }
    if(kind>=2){
      const dir=y+2.21
      stroke(c,kind===2?'#66442e':future?'#b5d9dc':'#1c2a26',.79,anchor(-26,dir),anchor(26,dir))
      stroke(c,future?'#efffff':'#bba478',.18,anchor(-26,dir-.29),anchor(26,dir-.29))
      if(kind>=3)for(let i=0;i<10;i++){
        const [x,v]=anchor(i*5.16-23,dir)
        oval(c,future?'#75f0eb':'#8298a1',x,v,.61,.41)
      }
    }
  }
  if(kind===1){
    // Short stone-lined watercourse along the furrows.
    stroke(c,'#39271a',2.56,anchor(-26,14.13),anchor(26,14.13))
    stroke(c,'#77978f',1.35,anchor(-26,14.13),anchor(26,14.13))
    for(let i=0;i<19;i++){
      const [x,y]=anchor(i*2.77-25,15.2)
      oval(c,i%3?'#a4936e':'#726444',x,y,1.29,.59,.14)
      stroke(c,'#ebeacba6',.09,[x-1,y-.18],[x+.17,y-.31])
    }
  }
  if(kind>=2){
    const rail=kind===2?'#9e7351':future?'#badada':'#6f8384'
    for(let j=0;j<4;j++){
      const a=corners[j],b=corners[(j+1)%4]
      stroke(c,'#243034',1.64,a,b)
      stroke(c,rail,1.04,a,b)
      stroke(c,future?'#f1ffff':'#e5d9b6',.29,[a[0],a[1]-.34],[b[0],b[1]-.34])
    }
    if(future){
      const [a,b]=[corners[3],corners[2]]
      const face=[a,b,[b[0],b[1]+3.6],[a[0],a[1]+3.6]]
      shape(c,'#294551',...face)
      stroke(c,'#7bf3e8',.57,[a[0],a[1]+1.82],[b[0],b[1]+1.82])
    }
  }
}

// Rows slope across the screen while the furrows are skewed the other way.
// Pick a strip in bed coordinates, before applying the camera projection.
export const stripX=(x,y)=>(x-.37*y)/(1-.37*.13)
export const stripAt=(u,n)=>min(n-1,max(0,floor((u+26)*n/52)))
export function markStrip(c,left,right){
  c.beginPath()
  for(const p of [anchor(left,-16),anchor(right,-16),anchor(right,15),anchor(left,15)])c.lineTo(...p)
  c.closePath();c.stroke()
}

export function cultivatedField(h,index,era,close=false,beds=null){
  const style=index%3,stages=beds?.map(b=>stageOf(b.plot)),kind=bedKind(era)
  const single=stageOf(h.plot)
  // The complete bed is independent of who is being watched. Rendering
  // roots in their own strip lets tall stalks lean across a boundary.
  const cache=views[+close],key=beds?kind+':'+style+':'+stages.join('.'):kind*100+style*11+single
  const prior=cache.get(key)
  if(prior){cache.delete(key);cache.set(key,prior);return prior}
  const d=close?8:2.5
  const el=document.createElement('canvas')
  el.width=80*d;el.height=64*d
  const c=el.getContext('2d')
  c.scale(d,d);c.translate(40,40)
  c.lineJoin=c.lineCap='round'
  soil(c,kind,random(style*529+94),close)
  const n=beds?.length||1
  if(beds)for(let m=1;m<n;m++){
    const u=-26+52*m/n
    stroke(c,'#160f0bbe',1.36,anchor(u,-15.75),anchor(u,13.36))
    stroke(c,kind===4?'#85d4d4':'#cba16e',.42,anchor(u-.28,-15.75),anchor(u-.28,13.36))
    for(const v of [-14.5,12.95]){
      const [x,y]=anchor(u,v)
      stroke(c,'#3c281c',1.13,[x,y],[x,y-2.3])
      stroke(c,kind>=2?'#96b5bc':'#b17b42',.59,[x-.18,y],[x-.18,y-2.3])
      oval(c,kind>=2?'#deebef':'#e5bc88',x,y-2.3,.56,.32)
    }
  }
  // Keep the roots, colour variation and lean of each stalk stable as a
  // sprout grows. Every pass consumes the same six draws per clump.
  const rnd=random(style*617+23)
  const cols=beds?n*max(1,Math.round(10/n)):11
  for(let row=0;row<5;row++)for(let j=0;j<cols;j++){
    const u=beds?-26+(j+.43+rnd()*.14)*52/cols:-23.94+j*4.73+rnd()*.67
    const growth=stages?stages[stripAt(u,n)]:single
    const [x,y]=anchor(u,-13+row*6+rnd()*.87-.4)
    const h=1.26+growth*(.6+rnd()*.455),bend=rnd()*2.7-1.66,lit=rnd()>.25,k=rnd()
    oval(c,'#1a110841',x+.36,y+.14,.93,.49)
    if(!growth)continue
    oval(c,'#21170243',x+h*.22,y+.29*h,h*.079,.412*h,-.56)
    shoot(c,x-.4,y,h,bend,growth,lit,close)
    if(growth>2)shoot(c,x+.12,y+.26,h*(.77+k*.22),1.6+k*.72,growth,!lit||k>.48,close)
  }
  if(cache.size>=(close?12:40))cache.delete(cache.keys().next().value)
  cache.set(key,el)
  return el
}

// A few real stems and kernels in front of a worker ground the feet in
// the bed. Only the selected plot needs per-frame geometry.
export function frontStalks(c,t,site,wet){
  const {x,y,s,i,h,beds}=site
  if(!beds&&stageOf(h.plot)<3)return
  c.save();c.translate(x,y);c.scale(s,s);c.lineCap='round'
  const wind=sin(t*2.18+i)*.54+sin(t*3.54+i*5)*.19
  for(let j=0;j<10;j++){
    const u=j*4.94-22,growth=stageOf((beds?beds[stripAt(u,beds.length)]:h).plot)
    if(growth<3)continue
    const [a,b]=anchor(u,12.4+cos(j*13)*.37)
    const ht=1.29+growth*(.61+.18*sin(j*7+i))
    const lean=(.72+.23*sin(j*9))*wind+.81*cos(i*12+j*17)
    shoot(c,a,b,ht,lean,growth,j%4!==1,true)
    if(wet)oval(c,'#d8fbf9ea',a+.58*lean,b-.69*ht,.17,.26)
  }
  c.restore()
}
