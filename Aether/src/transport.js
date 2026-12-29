// Vehicles share the same 43° ground plane as the people and animals.
// Model coordinates are metres scaled to map units, along / across / up.
const {sin,cos,PI,hypot,atan2,abs,min,max,floor}=Math
const TAU=2*PI, S=sin(43*PI/180), C=cos(43*PI/180)
const ease=x=>{x=min(1,max(0,x));return x*x*(3-2*x)}
const routes=new WeakMap()

function route(path){
  if(!path || path.length<2)return
  if(routes.has(path))return routes.get(path)
  const points=[]
  let length=0
  for(const [x,y] of path){
    const last=points.at(-1)
    if(last){
      const d=hypot(x-last.x,(y-last.y)/S)
      if(!d)continue
      length+=d
    }
    points.push({x,y,s:length})
  }
  if(!length)return
  function at(d){
    d=min(length,max(0,d))
    let i=1
    while(points[i].s<d)i++
    const a=points[i-1],b=points[i],k=(d-a.s)/(b.s-a.s)
    return [a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k]
  }
  const result={length,at}
  routes.set(path,result)
  return result
}

// Smooth the tangent through corners. Turn the model outside the visible
// part of the route and fade it back in once it has cleared the endpoint.
function travel(track,t,speed,offset){
  const {length,at}=track
  const cycle=t*speed/length+offset,k=cycle-floor(cycle)
  const reverse=floor(cycle)%2!==0,d=(reverse?1-k:k)*length
  const reach=min(length*.12,24)
  const [x0,y0]=at(d-reach),[x1,y1]=at(d+reach),[x,y]=at(d)
  return {
    x:(x0+x*4+x1)/6,y:(y0+y*4+y1)/6,
    a:atan2((y1-y0)/S,x1-x0)+(reverse?PI:0),
    alpha:ease(min(d,length-d)/min(length*.2,50)),
    distance:t*speed,
  }
}

function view(c,a){
  const dx=cos(a),dy=sin(a)
  const p=(u,v=0,h=0)=>[dx*u-dy*v,S*(dy*u+dx*v)-C*h]
  p.c=c;p.x=dx;p.y=dy;p.near=dx>=0?1:-1;p.end=dy>=0?1:-1
  return p
}
function shape(p,paint,points,stroke,width=.65){
  const c=p.c
  c.beginPath()
  for(const point of points)c.lineTo(...p(...point))
  if(paint){c.closePath();c.fillStyle=paint;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
const line=(p,paint,width,...points)=>shape(p,null,points,paint,width)
function oval(c,x,y,w,h,paint,a=0){
  c.beginPath();c.ellipse(x,y,w,h,a,0,TAU);c.fillStyle=paint;c.fill()
}
function gradient(c,a,b,colors){
  const g=c.createLinearGradient(...a,...b)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function ball(p,u,v,z,r,w,h,colors,tilt=0){
  const c=p.c,[x,y]=p(u,v,z)
  const [ax,ay]=p(r*cos(tilt),0,r*sin(tilt))
  const [bx,by]=p(0,w,0)
  const [cx,cy]=p(-h*sin(tilt),0,h*cos(tilt))
  // Project a rotated ellipsoid exactly onto the screen.
  const xx=ax*ax+bx*bx+cx*cx,yy=ay*ay+by*by+cy*cy,xy=ax*ay+bx*by+cx*cy
  const root=hypot(xx-yy,2*xy)
  const fill=typeof colors==='string'?colors:gradient(c,[x-w*.5,y-Math.sqrt(yy)],[x+w*.4,y+Math.sqrt(yy)],colors)
  oval(c,x,y,Math.sqrt((xx+yy+root)/2),Math.sqrt(max(.01,(xx+yy-root)/2)),fill,.5*atan2(2*xy,xx-yy))
}
function shadow(p,u,v,rx,ry,opacity=.42){
  const c=p.c,[x,y]=p(u,v)
  c.save()
  c.translate(x,y);c.transform(p.x,S*p.y,-p.y,S*p.x,0,0);c.scale(rx,ry)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,'#120e0c');g.addColorStop(.54,'#171210df');g.addColorStop(1,'#17121000')
  c.globalAlpha*=opacity;oval(c,0,0,1,1,g);c.restore()
}
function rect(u,v,z,l,w,inset=0){
  return [[u-l/2+inset,v-w/2,z],[u+l/2-inset,v-w/2,z],[u+l/2,v-w/2+inset,z],[u+l/2,v+w/2-inset,z],
    [u+l/2-inset,v+w/2,z],[u-l/2+inset,v+w/2,z],[u-l/2,v+w/2-inset,z],[u-l/2,v-w/2+inset,z]]
}
function shell(p,lower,upper,side,top,edge){
  for(let i=0;i<lower.length;i++){
    const j=(i+1)%lower.length,a=lower[i],b=lower[j]
    const nx=b[1]-a[1],ny=a[0]-b[0]
    if(nx*p.y+ny*p.x<0||(!ny&&!nx))continue
    let fill=side
    if(Array.isArray(side)){
      const sun=(nx*p.x-ny*p.y)/hypot(nx,ny)
      fill=side[sun<-.3?0:sun>.3?2:1]
    }
    shape(p,fill,[a,b,upper[j],upper[i]],fill,.45)
  }
  if(top)shape(p,top,upper,edge)
}
function box(p,u,v,z,l,w,h,side,top,inset=0){
  shell(p,rect(u,v,z,l,w,inset),rect(u,v,z+h,l,w,inset),side,top,'#211b1b62')
}
const copper=['#f8d489','#af6630','#512813'],skin=['#ffd3a1','#bd784e','#563125']
const oak=['#9a6038','#754124','#4e2e1c'],iron=['#778184','#2a373f','#0c141b']
function driver(p,u,h,cloth,hat){
  ball(p,u,0,h+8,5.3,6.2,9.2,cloth,.12)
  for(const side of [-1,1]){
    line(p,cloth[1],3.2,[u,side*5,h+12],[u+3,side*6,h+7],[u+10,side*4,h+9])
    ball(p,u+10,side*4,h+9,1.5,1.5,1.5,skin)
  }
  ball(p,u+1,0,h+19,4.6,4.3,5.8,skin)
  ball(p,u+.8,0,h+22,hat?6.5:4.7,hat?6.3:4.5,hat?1:3.6,hat||'#322318')
  if(hat)ball(p,u,0,h+23,4.8,4.8,3.8,hat)
}
function wheel(p,u,v,z,r,spin,tyre=false){
  const c=p.c,[x,y]=p(u,v,z),near=Math.sign(v)
  c.save();c.translate(x,y)
  // Elliptical projection of a vertical wheel, including tyre thickness.
  c.transform(abs(p.x)<.035?.035:p.x,p.y*S,0,C,0,0)
  oval(c,0,0,r,r,tyre?'#16191a':'#473322')
  oval(c,0,0,r*.83,r*.83,tyre?'#394047':'#b57941')
  oval(c,0,0,r*.7,r*.7,tyre?'#707880':'#35281f')
  c.rotate(spin)
  const count=tyre?6:12
  for(let i=0;i<count;i++){
    c.rotate(TAU/count)
    c.fillStyle=tyre?'#c9ced2':'#c08a52'
    c.fillRect(-.7,r*.12,1.35,r*(tyre?.52:.72))
  }
  c.restore()
  ball(p,u,v+near*.5,z,r*.19,r*.14,r*.19,tyre?iron:copper)
}
function steam(p,u,z,t,rate){
  const c=p.c
  c.save()
  const alpha=c.globalAlpha
  for(let i=0;i<8;i++){
    const phase=t*rate+i/8,d=phase-floor(phase)
    const [x,y]=p(u-48*d,4*sin(i*3+d*3),z+d*34)
    const r=3+14*d
    c.globalAlpha=alpha*(1-d)*.66
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,d<.25?'#514e49':'#c1bfba')
    g.addColorStop(.6,'#acaba484');g.addColorStop(1,'#cccccc00')
    oval(c,x,y,r,r,g)
  }
  c.restore()
}

function wake(p,t,fast){
  const c=p.c,alpha=c.globalAlpha
  shadow(p,-4,0,50,18,.35)
  for(const sign of [-1,1]){
    for(let j=0;j<23;j++){
      const k=(j/23+t*(fast?.61:.24))%1
      const u=33-(fast?141:97)*k,v=sign*(4+9*sin(min(1,k*4)*1.57)+k*(fast?18:8))
      c.globalAlpha=alpha*(1-k)*(.55+.24*sin(j*387))
      line(p,'#d9f5ee',.6+(j%3)*.52,[u,v,0],[u-2-5*k,v+sign*.95,0])
      if(k>.5)line(p,'#caefe9',1.4,[u,v*.25],[u-3,v*.14])
    }
  }
  c.globalAlpha=alpha
}
function sail(p,t,era){
  const h=era===2?54:65, span=era<4?19:23
  const wind=sin(t*1.8)
  const mast=5
  line(p,'#43281c',3,[mast,0,10],[mast,0,h+5])
  line(p,'#bb8450',.8,[mast,1,11],[mast,1,h+5])
  line(p,'#4b3527',.75,[-41,0,14],[mast,0,h+3],[46,0,17])
  const cloth=era===3?'#b75436':era===4?'#8e3430':era===5?'#913431':'#e8d5b4'
  if(era>=5){
    shape(p,'#eadfc4',[[mast+2,0,h-3],[42,0,19],[mast+8,wind*2,17]],'#6c5b40')
    line(p,'#bfa888',.7,[mast+4,0,h-11],[31,0,18])
  }
  // A square sail trimmed diagonally to the wind. Curvature changes as the
  // cloth fills, while the four attachment points stay on the spars.
  function clothPoint(u,v){
    const fullness=sin(v*PI)*(1-.27*u*u)
    return [mast+u*span*.56+fullness*(7+wind),u*span*.83+fullness*2,
      h-v*(h-21)+u*1.8-(1-u*u)*v*2]
  }
  for(const v of [0,1]){
    line(p,'#56351d',1.7,clothPoint(-1.1,v),clothPoint(1.1,v))
    line(p,'#402c1c',.65,clothPoint(-1,v),[-33,-8,12])
  }
  const panels=[-1,-.75,-.5,-.25,0,.25,.5,.75]
  if(p.y*.56+p.x*.83<0)panels.reverse()
  for(const u of panels){
    const color=era===4&&abs(u+.125)<.25||era===5&&floor(u*4)%2===0||era===3?cloth:'#eee0c0'
    const pts=[]
    for(let j=0;j<=6;j++)pts.push(clothPoint(u,j/6))
    for(let j=6;j>=0;j--)pts.push(clothPoint(u+.25,j/6))
    const a=p(...clothPoint(u,0)),b=p(...clothPoint(u,1))
    const g=gradient(p.c,a,b,[color==='#eee0c0'?'#c2ae8e':'#743526',color,color,color==='#eee0c0'?'#a69474':'#63271e'])
    shape(p,g,pts,'#70543280',.4)
  }
  const f=h+6
  shape(p,era>4?'#c33829':'#de9c44',[[mast,0,f],[-4,wind,f+1],[-13,wind*2,f-2],[mast,0,f-5]])
}
function boat(p,t,era){
  const n=p.near,modern=era>=8,steamAge=era===7
  wake(p,t,modern||steamAge)
  const c=p.c
  c.save();c.translate(0,.65*sin(t*2.24));c.rotate(.016*sin(t*1.7))
  const rim=[[-42,-7,14],[-28,-12,12],[10,-13,12],[31,-8,14],[47,0,19],[31,8,14],[10,13,12],[-28,12,12],[-42,7,14]]
  const ring=k=>rim.map(([u,v,h])=>[u*(.82+.18*k),v*(.68+.32*k),h*k])
  shell(p,ring(0),ring(.26),modern?'#203348':'#34251f')
  shell(p,ring(.26),ring(.75),modern?['#d8dce3','#8c9baf','#516174']:steamAge?'#783126':oak)
  shell(p,ring(.75),ring(.85),modern?'#19638b':'#c39962')
  shell(p,ring(.85),rim,modern?'#e9f1f7':'#503422',modern?'#eef4f6':'#b78d61','#4b3525')
  if(!modern){
    for(let i=-34;i<32;i+=6)line(p,'#825633',.9,[i,-8,12.5],[i,8,12.5])
  }
  if(steamAge){
    box(p,-3,0,12,46,22,12,['#f9e8cf','#e7cb99','#9c835e'],'#673a2c',2)
    for(let i=-21;i<20;i+=7)box(p,i,10.9*n,16,4,.5,6,'#203341','#e7d4b1')
    box(p,-3,0,24,49,24,2,'#6e3d2b','#c1ab81')
    box(p,10,0,26,13,15,10,iron,'#ede0bd')
    for(const u of [-14,1]){
      line(p,'#292626',6,[u,0,25],[u-1,0,46])
      line(p,'#bb4529',6.5,[u-.6,0,38],[u-.8,0,42])
      steam(p,u-1,46,t+u,.62)
    }
    wheel(p,-9,n*14,10,11,t*3.2)
    for(let i=0;i<8;i++){
      const a=-t*3.2+i*TAU/8
      const u=-9+9*cos(a),z=10-9*sin(a)
      line(p,'#cf542f',2.2,[u,n*12,z],[u,n*16,z])
    }
  }else if(modern){
    if(era===9)line(p,'#43f5ff',1.5,...ring(.8))
    box(p,-4,0,12,45,21,3,'#8c9baa','#f5f5eb',3)
    shell(p,rect(-2,0,15,38,20,3),rect(-6,0,25,23,16,2),['#86a7bf','#294558','#152639'],'#e4eef4')
    box(p,-6,0,25,25,17,1,'#7c8f9f','#fff',2)
    line(p,'#f5f5e8',1,[-9,0,26],[-11,0,36])
    ball(p,-11,0,35,2,2,2,'#d9e7ed')
  }else{
    line(p,'#492d1b',1.7,[-39,-5,15],[-49,-9,4])
    for(const u of [-25,-14,-3]){
      const phase=t*2.9+u*.008
      const blade=[u+8*sin(phase),n*23,2+3*cos(phase)]
      line(p,'#66422a',1.3,[u,-3*n,17],blade)
      line(p,'#b7854f',2.7,[blade[0]+1,n*20,blade[2]+2],blade)
    }
    const sailor=()=>driver(p,-24,11,['#e9d7b3','#968169','#403326'],era>4?'#613d26':null)
    if(p.y>0)sailor()
    sail(p,t,era)
    if(p.y<=0)sailor()
  }
  c.restore()
}

function horse(p,distance){
  const n=p.near,cycle=distance/46,bob=sin(cycle*TAU*2)*1.2
  const chestnut=['#d0945b','#99502b','#522916','#2b1710'],mane='#28160f'
  const gait=(front,v)=>{
    const hip=front?42:18
    const phase=(cycle+(front?.24:0)+(v>0?.5:0))%1
    const lift=max(0,-sin(phase*TAU))
    const x=hip+(phase<.5?11.5-46*phase:-11.5*cos((phase-.5)*TAU))
    const toe=[x,v,2+lift*8]
    const knee=[(hip+x)*.5+(front?4:-4)*lift,v,13+lift*5]
    const shade=v===n*4?'#61361e':'#382011'
    line(p,shade,4.2,[hip,v,27+bob],knee)
    line(p,shade,2.8,knee,toe)
    ball(p,x+1,v,toe[2],2.6,2,2,'#18130f')
  }
  gait(false,-n*4);gait(true,-n*4)
  line(p,mane,4.2,[11,0,32+bob],[6,0,24],[4,sin(cycle*TAU)*2,11])
  ball(p,30,0,27+bob,20,8.1,9.6,chestnut)
  ball(p,17,0,28+bob,9.8,8.3,10,chestnut,-.28)
  ball(p,44,0,36+bob,14,6.5,6.1,chestnut,1.1)
  line(p,mane,3,[38,0,35+bob],[44,0,46+bob],[50,0,50+bob])
  const z=46+bob*1.6
  ball(p,52,0,z,9,4.9,5.1,chestnut,-.64)
  ball(p,58,0,z-5,4.8,3.6,3.8,['#614334','#241911'],-.4)
  for(const v of [-2,2])ball(p,49,v,z+6,4,1.5,1.5,mane,1.48)
  ball(p,53,n*4.6,z+.4,1,1,1,'#0e0e0b')
  line(p,'#412311',1.3,[50,-n*4,z+4],[55,n*4,z-6],[49,n*4.2,z+4])
  line(p,'#e2b861',.9,[56,n*4,z-5],[56,-n*4,z-5])
  gait(false,n*4);gait(true,n*4)
  line(p,'#3b2417',3,[40,-n*7,22],[39,0,39+bob],[41,n*8,26],[46,n*6,25])
  line(p,'#54321d',2.2,[-16,n*10,21],[40,n*8,26])
  line(p,'#38271f',.9,[-10,n*5,32],[20,n*10,31],[54,n*5,z-5])
}

function carriage(p,t,era,distance){
  const n=p.near,b=.42*sin(distance*.32),steamAge=era===7
  const wood=era===6?['#903c28','#632316','#381915']:oak
  const wheelAt=(u,r,side)=>wheel(p,u,side*(steamAge?15:14),r,r,distance/r)
  const wheels=side=>{
    wheelAt(steamAge?-24:-42,14,side)
    if(era!==4)wheelAt(steamAge?24:-13,10,side)
  }
  wheels(-n)
  function wagon(){
    const x=era===4?-31:-28,l=era===4?31:47
    box(p,x,0,12+b,l,25,5,'#422c20','#855631')
    box(p,x,0,17+b,l-2,24,10,wood,'#ad7b47',1)
    for(let i=-1;i<2;i++)line(p,'#38261c',1,[x+i*12,n*12.4,14+b],[x+i*12,n*12.4,28+b])
    if(era===4){
      for(const v of [-10,10])ball(p,-39,v*.58,27+b,5.4,5.4,10,['#ce7b47','#994d29','#583122'])
    }else if(era===5){
      for(let i=0;i<4;i++){
        const u=-42+(i%2)*11,v=i<2?-6:6
        ball(p,u,v,28+b,7,5.9,6.5,['#efe0b3','#c7a269','#745032'])
      }
      box(p,-38,0,32+b,19,13,9,oak,'#c9945d')
      line(p,'#785632',1.5,[-47,n*6,41+b],[-29,n*6,32+b])
    }else{
      box(p,-36,0,27+b,28,24,17,wood,'#332c2a',2)
      for(const u of [-42,-30])box(p,u,n*12,30+b,9,.8,11,'#2d3940','#eac386')
      box(p,-36,0,43+b,31,27,3,'#352922','#584239',3)
      line(p,'#deac5e',1,[-49,n*12,27+b],[-22,n*12,27+b])
    }
    driver(p,-15,23+b,['#ba9b72','#71543d','#393330'],era===4?null:'#583f2b')
  }
  if(!steamAge){
    if(p.y>0){wagon();horse(p,distance)}
    else {horse(p,distance);wagon()}
  }else{
    box(p,0,0,11+b,74,28,6,'#531f15','#713829',2)
    box(p,-21,0,17+b,26,25,12,oak,'#a57b47')
    driver(p,-15,25+b,['#6d7987','#334353','#142230'],'#252c32')
    for(const v of [-12,12])for(const u of [-33,-9])line(p,'#412c22',1.7,[u,v,27+b],[u,v,50+b])
    box(p,-21,0,50+b,31,29,3,'#302a22','#444947',2)
    ball(p,12,0,26+b,22,11,12,iron)
    for(const u of [0,14,25])line(p,'#c89950',1.3,[u,-11,23+b],[u,-8,34+b],[u,0,38+b],[u,8,34+b],[u,11,23+b])
    line(p,'#242628',7,[23,0,33+b],[23,0,51+b])
    line(p,'#c0975e',8,[23,0,47+b],[23,0,50+b])
    ball(p,23,0,51+b,5,5,1.5,iron)
    ball(p,6,0,39+b,4,4,5,copper)
    steam(p,23,52+b,t,.82)
  }
  wheels(n)
}

function car(p,t,hover,color,distance){
  const n=p.near,front=p.end,z=hover?8+sin(t*2)*1.4:0
  const paint=hover?['#dae8ed','#9babba','#596c79']:color?
    ['#d9e0de','#9fa9ad','#5c666e']:['#b63d28','#872619','#541b16']
  const finish=hover?'#f3f7fa':color?'#f3f2eb':'#ce4731'
  const glass=['#819bab','#425465','#243549']
  const tyres=side=>{
    for(const u of [-26,25]){
      if(hover){
        const q=side*16
        ball(p,u,q,z+4,11,4,4,iron)
        line(p,'#8cf8ff',2.4,[u-7,q+side*3.7,z+4],[u+7,q+side*3.7,z+4])
      }else wheel(p,u,side*15,7,7,distance/7,true)
    }
  }
  tyres(-n)
  // Stacked, chamfered cross sections for the sills, shoulder and glasshouse.
  const sill=rect(0,0,z+5,78,30,4),belt=rect(0,0,z+12,82,33,5)
  const deck=rect(-1,0,z+17,77,31,5)
  shell(p,sill,belt,['#45474c','#292e32','#181c22'])
  shell(p,belt,deck,paint,finish,'#121b2e77')
  const windowBase=rect(-4,0,z+17,hover?65:53,30,3)
  const roof=rect(-6,0,z+27.5,32,25,4)
  shell(p,windowBase,roof,glass,hover?'#51677b':finish,'#273846')
  line(p,'#151e26',1.2,[-8,n*14.9,z+17],[-8,n*12.5,z+27.6])
  line(p,'#d6e3eab3',.7,[-26,n*14.8,z+17.5],[19,n*14.8,z+17.5])
  line(p,'#c4e0e982',1.3,[12,n*9,z+26],[21,n*11,z+18.5])
  line(p,paint[2],.85,[25,-14,z+17],[26,14,z+17])
  for(const side of [-1,1]){
    const u=front*39+1
    line(p,front===1?'#fff4c9':'#fa3120',2.7,[u,side*7,z+14],[u-front,side*13,z+14])
    ball(p,12,side*16.5,z+18,2.8,1.9,1.6,paint)
  }
  if(front===1)line(p,'#1d222a',3.6,[40,-6,z+11],[40,6,z+11])
  line(p,'#dce3e5',2.3,[front*41,-3.5,z+9],[front*41,3.5,z+9])
  if(hover){
    line(p,'#7efff5',1.6,[-34,n*16.5,z+11],[34,n*16.5,z+11])
    for(const u of [-26,25])line(p,'#aaf8ff85',1.5,[u,n*15,0],[u,n*15,z+1])
    line(p,'#5cd6ed',.85,[-16,-8,z+28],[3,-8,z+28])
  }
  tyres(n)
}

function plane(c,t){
  const d=(t+1)%24
  if(d>=9)return
  const x=-140+d*211,y=768-d*58
  c.save();c.translate(x,y);c.globalAlpha*=ease(d/.65)*ease((9-d)/.5)
  const p=view(c,-.37)
  const wing=[[-21,-7,0],[-38,-77,0],[-29,-76,0],[12,-6,0],[12,6,0],[-29,76,0],[-38,77,0],[-21,7,0]]
  c.save();c.translate(111,124);c.globalAlpha*=.16
  shape(p,'#192127',wing)
  ball(p,1,0,0,76,9,10,'#192127')
  c.restore()
  const white=['#fff','#d8dce0','#707e8a']
  shape(p,'#cdd5dc',wing,'#54606c')
  for(const v of [-1,1]){
    line(p,'#697583',1,[-19,v*9,0],[-35,v*74,0])
    line(p,'#f2f7ff',2,[10,v*10,0],[-29,v*75,0])
    line(p,'#475361',1,[-26,v*70,0],[-36,v*70,0])
    line(p,'#bd362b',2,[-38,v*77,0],[-29,v*76,0])
    ball(p,4,v*30,-1,12,5,5,white)
    ball(p,13,v*30,-1,2.4,4.5,4.5,iron)
    shape(p,'#f0f2f5',[[-53,0,1],[-66,v*31,1],[-73,v*31,1],[-66,0,1]],'#69798b')
    if(t%1.36<.16)ball(p,-35,v*77,0,1.8,1.8,1.8,v>0?'#8cffad':'#ff6756')
  }
  ball(p,3,0,4,74,9.4,10,white)
  line(p,'#235584',1.7,[-43,7.7,4],[48,7.6,4],[57,6,4])
  for(let i=-38;i<52;i+=4)line(p,'#253a4f',1.5,[i,8,6],[i,8,7])
  line(p,'#304055',3,[66,-3,9],[68,0,9],[65,4,9])
  shape(p,'#b93727',[[-42,0,11],[-65,0,33],[-73,0,33],[-66,0,8]],'#6f211b')
  line(p,'#f7e9ca',2.2,[-69,0,24],[-57,0,18])
  c.restore()
}

function drone(c,t,offset){
  const a=t*.49+offset, x=765+496*cos(a), y=433+179*sin(a*2)
  const z=87+9*sin(a*3)
  const p=view(c,atan2(358*cos(a*2)/S,-496*sin(a)))
  c.save();c.translate(x,y)
  shadow(p,0,0,22,17,.26)
  ball(p,0,0,z-5,4,4,4,iron)
  for(const u of [-1,1])for(const v of [-1,1]){
    const h=17*u,k=15*v
    line(p,'#2d3643',3,[u*5,v*4,z],[h,k,z+1])
    ball(p,h,k,z+1,2.9,2.9,3.6,iron)
    const [rx,ry]=p(h,k,z+4)
    oval(c,rx,ry,10,10*S,'#cad9e950')
    const theta=t*35*u*v,dx=9*cos(theta),dy=9*sin(theta)
    line(p,'#14213496',1.6,[h-dx,k-dy,z+4],[h+dx,k+dy,z+4])
    ball(p,h,k,z-1,1.5,1.5,1.5,u>0?'#88ffee':'#ff3939')
  }
  ball(p,0,0,z,12,7,6,['#fff','#e6eaef','#546571'])
  line(p,'#3db7d2',1.5,[-7,0,z+5],[8,0,z+5])
  c.restore()
}

function onRoute(c,track,t,speed,offset,draw){
  const pose=travel(track,t,speed,offset)
  if(pose.alpha<.01)return
  const scale=min(1.04,.77+pose.y*.00035)
  c.save()
  c.lineJoin=c.lineCap='round'
  c.translate(pose.x,pose.y)
  c.scale(scale,scale)
  c.globalAlpha*=pose.alpha
  draw(view(c,pose.a),pose.distance/.94)
  c.restore()
}

export function drawTransport(c,t,era,landPath,waterPath){
  if(era<2)return
  const water=route(waterPath)
  if(water)onRoute(c,water,t,era<7?24:era===7?43:74,.37,p=>boat(p,t,era))
  if(era<4)return
  const land=route(landPath)
  if(!land)return
  const modern=era>=8
  const speed=modern?(era===9?175:130):era===7?77:47
  const count=modern&&land.length>370?2:1
  for(let j=0;j<count;j++){
    // A second car follows at a fixed spacing on each one-way pass.
    const offset=.32+j*.5
    const lap=floor(t*speed/land.length+offset)
    onRoute(c,land,t,speed,count===2?offset-lap:offset,(p,d)=>{
      if(modern){
        shadow(p,-2,0,52,23,era===9?.39:.61)
        car(p,t,era===9,j,d)
      }else{
        shadow(p,era===7?0:-29,0,43,21,.58)
        if(era!==7)shadow(p,32,1,36,14,.47)
        carriage(p,t,era,d)
      }
    })
  }
  if(era===8)plane(c,t)
  if(era===9)drone(c,t,1.7)
}
