import {fieldHand,seedFlight} from './fieldMotion.js'
import {adultContact,adultReach,childReach,rigHeight as height} from './stride.js'
// Figures are constructed in centimetres, with Z up, local Y forward.
// Orthographic projection matches the 43° view of the valley. A small depth
// rasterizer lets arms, tools, clothing folds and the head occlude each other
// correctly at any heading, without a WebGL requirement.
const { sin, cos, sqrt, hypot, floor, ceil, max, min, abs, PI } = Math
const tau=2*PI, ground=sin(43*PI/180), up=cos(43*PI/180)
const zAxis=[0,0,1], add=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z]
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const unit=(x,y,z)=>{const l=hypot(x,y,z)||1;return [x/l,y/l,z/l]}
const axis=(a,b)=>unit(b[0]-a[0],b[1]-a[1],b[2]-a[2])
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const row=(p,r,w=r,l=1)=>[p[0],p[1],p[2],r,w,l]
const IDLE='idle', WALK='walk', WORK='work', RUN='scared'
const left=106, top=162, width=264, depth=250
const families={
  farmer:[0xa0512c,0xc18a3e,0x6c8064,0x994129,0x536889],
  woodcutter:[0x8e3925,0x3b594a,0x554d45,0x774231,0x87452f],
  healer:[0x3f7660,0x2e656a,0x48857a,0x637942,0x507885],
  priest:[0x463550,0x853e31,0x304164,0x573d43,0x563e6a],
  scholar:[0x324783,0x445e79,0x683447,0x353762,0x226675]
}
const linens=[0xe0d4ad,0xf3e8db,0xe5d3b3,0xbaa583,0xddd3c4]
const breeches=[0x503c2f,0x554946,0x434851,0x41382e,0x625544]
const complexions=[0xe1a16c,0xeeb782,0xcc824e,0xd69268,0xf4be91]
const hairColours=[0x3a221a,0x75402a,0x372921,0x4c2b1d,0xa16a35,0x964422]
const leather=0x472a1b, brass=0xd7a152, iron=0x9babb2, walnut=0x754325
const flint=0x655f58, bronze=0xc48239, bone=0xe9d89e, steel=0x52616c, cyan=0x65f8ff
// Each period has its own dyes, hardware and characteristic silhouette.
// A resident keeps their features and colour preference as the ages pass.
const dyes=[
  [0x9c5134,0x713f2d,0xc3985a,0x835139,0x614234],
  [0xbd9055,0xe6ca87,0xae783e,0xc86133,0xb59b66],
  [0xa73c27,0x366966,0xe6bb76,0x96352b,0x27616c],
  [0x7d2931,0x33605e,0x545967,0x73462e,0x8c4233],
  [0xe7cfaa,0xffffe4,0xdcccb8,0xf4e8c6,0xebd8b4],
  null,
  [0x873443,0x36577b,0x4f653a,0x903222,0x25405c],
  [0x444754,0x684c35,0x445261,0x645443,0x2f3b46],
  [0x2379b8,0x45927f,0xd4492e,0xd6a138,0x4e6298],
  [0xedf6ff,0xaac8e5,0xf0e2cc,0xc7d2e6,0xf5f8fa]
]
const trim=[bone,0x9e462b,bronze,iron,0x9b2431,brass,brass,0xb39166,0xf8f4e7,cyan]
function wardrobe(p){
  const {era:e,id,job,child,female}=p
  const labour=job==='woodcutter'||job==='farmer'
  const cleric=job==='priest', medic=job==='healer'
  const hairOnly=child?'none':null
  const head=hairOnly??[
    'shag','braids',job==='farmer'?(id%3===2?'braids':'circlet'):labour&&id%3?'bronze':'circlet',
    labour&&id%3?'iron':'braids',job==='woodcutter'?'crest':'laurel',
    job==='farmer'&&id%4!==3?'straw':cleric||medic&&id%3===1?'hood':
      !female&&(job==='scholar'||job==='woodcutter'&&id%3===0)?'beret':'none',
    female?'bonnet':id%4?'tricorn':'queue',female?'bonnet':labour?'flat':'top',
    job==='woodcutter'?'safety':medic?'short':job==='farmer'||id%3===0?'baseball':'short',
    job==='scholar'?'headset':id%4?'visor':'optics'
  ][e]
  const mantle=e===3||e===4
  const gown=e===5&&(job==='scholar'||cleric)
  const long=gown||female&&e>=1&&e<=7
  const tool=child||p.atRoof?'none':[
    job==='farmer'?'spear':job==='woodcutter'?'flint':medic?'roots':cleric?'staff':'stone',
    job==='farmer'?'seed':job==='woodcutter'?'flint':medic?'basket':cleric?'staff':'pot',
    job==='farmer'?'sickle':job==='woodcutter'?'axe':medic?'basket':cleric?'tablet':'hammer',
    job==='farmer'?'hoe':job==='woodcutter'?'axe':medic?'basket':cleric?'tablet':'hammer',
    job==='woodcutter'?'axe':job==='farmer'?'hoe':medic?'basket':'scroll',
    job==='woodcutter'?'axe':job==='farmer'?'sickle':job==='scholar'?'book':medic?'basket':'none',
    job==='farmer'?'hoe':job==='woodcutter'?'axe':medic?'basket':cleric?'book':'glass',
    labour?'hammer':medic?'case':'book',
    job==='woodcutter'?'drill':job==='farmer'?'case':'phone',
    'scanner'
  ][e]
  return {...p,head,tool,long,gown,mantle,labour,accent:trim[e]}
}
const sides=[-1,1]
const grain=Uint8Array.from({length:16384},(_,i)=>(Math.imul(i,0x9e3779b1)^Math.imul(i*i,0x1b873593))>>>28)

// Scan conversion with interpolated depth and warm sunlight. The buffers are
// reused across all poses, and only the compact finished frames are cached.
function renderer(scale,portrait=false){
  // The observer camera sits at eye height. Both views share head geometry.
  const ground=portrait?.105:sin(43*PI/180),up=sqrt(1-ground*ground)
  const left=portrait?20:106,top=portrait?173.8:162
  const W=ceil((portrait?40:width)*scale), H=ceil((portrait?40:depth)*scale)
  const image=new ImageData(W,H), rgba=image.data
  const pixels=new Uint32Array(rgba.buffer), Z=new Float32Array(W*H)
  const detail=scale>1, close=scale>1.8, segments=close?20:detail?17:scale>.8?12:8
  const trackBounds=close&&!portrait
  if(trackBounds)Z.fill(-1e5)
  let xMin=W,xMax=0,yMin=H,yMax=0,shadowRight=0,shadowBottom=0
  const unitCircles=[]
  const rows=[new Float32Array(100*6),new Float32Array(100*6)]
  const faceGrid=close?new Float32Array(66*90):null
  let co,si,sunX,sunY,eyeX,eyeY,lx,ly,lz,facing
  // A face is modeled once in head space. Rotate the entire mesh (including
  // hair, eyes and hats) about the neck, rather than shearing its vertices.
  let skull=null,cs=1,sn=0,cp=1,sp=0
  function orientHead(origin,turn=0,tilt=0){
    skull=origin
    cs=cos(turn);sn=sin(turn);cp=cos(tilt);sp=sin(tilt)
    const front=sunX*sn+sunY*cs
    lx=sunX*cs-sunY*sn
    ly=front*cp-.727*sp
    lz=front*sp+.727*cp
    facing=(eyeY*cs+eyeX*sn)*cp-ground*sp
  }
  function begin(theta){
    co=cos(theta);si=sin(theta)
    sunX=-.59*co+.35*si;sunY=-.59*si-.35*co
    if(portrait){sunX=-.59;sunY=.57}
    eyeX=-up*si;eyeY=up*co
    // The previous close-up tracked every written row, including limbs
    // above the head. Shadows can extend below the feet but never write Z.
    if(trackBounds){
      Z.fill(-1e5,yMin*W,(yMax+1)*W)
      pixels.fill(0,yMin*W,(max(yMax,shadowBottom)+1)*W)
    }else{
      Z.fill(-1e5);pixels.fill(0)
    }
    xMin=W;xMax=0;yMin=H;yMax=0;shadowRight=0;shadowBottom=0
  }
  function triangle(p,a,q,b,r,c){
    const x=p[a], y=p[a+1], bx=q[b]-x, by=q[b+1]-y, cx=r[c]-x, cy=r[c+1]-y
    const det=bx*cy-by*cx
    if(det<.0001)return
    const x0=max(0,ceil(x+min(0,bx,cx))), x1=min(W-1,floor(x+max(0,bx,cx)))
    if(x1<x0)return
    const y0=max(0,ceil(y+min(0,by,cy))), y1=min(H-1,floor(y+max(0,by,cy)))
    if(y1<y0)return
    if(trackBounds){
      xMin=min(xMin,x0);xMax=max(xMax,x1);yMin=min(yMin,y0);yMax=max(yMax,y1)
    }
    const inv=1/det
    for(let j=y0;j<=y1;j++){
      let u=(x0-x)*cy-(j-y)*cx, v=(j-y)*bx-(x0-x)*by
      for(let i=x0,k=j*W+i;i<=x1;i++,k++,u+=cy,v-=by){
        if(u<-.0001||v<-.0001||u+v>det+.0001)continue
        const U=u*inv,V=v*inv,T=1-U-V
        const d=T*p[a+2]+U*q[b+2]+V*r[c+2]
        if(Z[k]>=d)continue
        Z[k]=d
        const g=((grain[k&16383]-7)*(close?.004:.008))+1
        rgba[4*k]=g*(T*p[a+3]+U*q[b+3]+V*r[c+3])
        rgba[4*k+1]=g*(T*p[a+4]+U*q[b+4]+V*r[c+4])
        rgba[4*k+2]=g*(T*p[a+5]+U*q[b+5]+V*r[c+5])
        rgba[4*k+3]=255
      }
    }
  }
  // Surface patches carry a colour per vertex for the continuous facial skin,
  // iris, eyelids and lips. Their depth is shared with the rest of the body.
  function patch(n,m,unit,vertex){
    let prev=rows[0],next=rows[1]
    for(let i=0;i<=m;i++){
      for(let j=0,l=0;j<=n;j++,l+=6){
        vertex(j/n,i/m,next,l,i,j)
        const a=next[l]*unit,b=next[l+1]*unit,c=next[l+2]*unit
        const f=b*cp+c*sp
        const x=skull[0]+f*sn+a*cs,y=skull[1]+f*cs-a*sn,z=skull[2]+c*cp-b*sp
        next[l]=(left+co*x+si*y)*scale
        next[l+1]=(top+ground*(co*y-si*x)-up*z)*scale
        next[l+2]=(co*y-si*x)*up+z*ground
      }
      if(i)for(let j=0;j<6*n;j+=6){
        triangle(prev,j,next,j,prev,j+6)
        triangle(prev,j+6,next,j,next,j+6)
      }
      const prevRow=prev;prev=next;next=prevRow
    }
  }
  function incident(x,y,z){
    return (lx*x+ly*y+lz*z)/sqrt(x*x+y*y+z*z)
  }
  function frontVisible(){return facing>-.35}
  // A sequence of elliptical sections around the local axis. Different
  // radii, radial ripples and colour at every ring form seams and pleats.
  function mesh(shape,colour,ax=zAxis,folds=0,span=PI,n=segments,sheen=0,square=false,edge=0){
    const u=abs(ax[0])<.99?unit(1-ax[0]*ax[0],-ax[0]*ax[1],-ax[0]*ax[2]):[0,0,1]
    const v=cross(ax,u)
    const red=colour>>>16,green=(colour>>>8)&255,blue=colour&255
    let prev=rows[0],next=rows[1]
    const idx=n+(span===PI?0:33)
    const angles=unitCircles[idx]??=Array.from({length:n+1},(_,j)=>{
      const a=span*(j*2/n-1),phase=a*(detail?7:4)
      return [sin(a),cos(a),sin(phase),cos(phase)]
    })
    for(let i=0;i<shape.length;i++){
      const s=shape[i],f=shape[max(0,i-1)],t=shape[min(i+1,shape.length-1)]
      const dz=max(.01,(t[0]-f[0])*ax[0]+(t[1]-f[1])*ax[1]+(t[2]-f[2])*ax[2])
      const sc=folds*sin(i*.42),cc=folds*cos(i*.42)
      for(let j=0;j<=n;j++){
        const angle=angles[j],ca=angle[1],sa=angle[0]
        const wave=cc*angle[2]+sc*angle[3]
        const amplitude=square?1/max(abs(sa),abs(ca)):1+wave
        const ru=sa*s[3]*amplitude,rv=ca*s[4]*amplitude
        let x=s[0]+ru*u[0]+rv*v[0],y=s[1]+ru*u[1]+rv*v[1]
        // Uneven pelt edges and the diagonal folds of a draped mantle.
        const offset=edge>0 ? edge*((grain[(j%n)*29]-7.5)/8+.42*sa) : edge*sa
        let z=s[2]+ru*u[2]+rv*v[2]+(edge&&i<3?offset*(1-i*.23):0)
        const dent=3.8*(cc*angle[3]-sc*angle[2])
        let nu=(sa-ca*dent)*(s[4]+.01)/(s[3]+.01),nv=ca+sa*dent
        const nh=((f[3]-t[3])*sa*sa+(f[4]-t[4])*ca*ca)/dz
        const len=1/sqrt(nu*nu+nv*nv+nh*nh)
        let nx=(nu*u[0]+nv*v[0]+nh*ax[0])*len
        let ny=(nu*u[1]+nv*v[1]+nh*ax[1])*len
        let nz=(nu*u[2]+nv*v[2]+nh*ax[2])*len
        if(skull){
          const forward=y*cp+z*sp,normal=ny*cp+nz*sp
          z=skull[2]+z*cp-y*sp
          y=skull[1]+forward*cs-x*sn
          x=skull[0]+forward*sn+x*cs
          nz=nz*cp-ny*sp;ny=normal*cs-nx*sn;nx=normal*sn+nx*cs
        }
        const key=max(0,(nx*sunX+ny*sunY+nz*.727+.13)/1.13)
        const rim=1-abs(nx*eyeX+ny*eyeY+nz*ground)
        const fill=.53+nz*.115+rim*.085
        const k=(s[5]??1)*(1+wave*2)
        const glint=(key*key*key*key)*sheen
        const l=j*6
        next[l]=(left+co*x+si*y)*scale
        next[l+1]=(top+ground*(co*y-si*x)-up*z)*scale
        next[l+2]=(co*y-si*x)*up+z*ground
        next[l+3]=red*(fill+key*.82)*k+glint
        next[l+4]=green*(fill+key*.74)*k+glint
        next[l+5]=blue*(fill*1.09+key*.61)*k+glint
      }
      if(i)for(let j=0;j<6*n;j+=6){
        triangle(prev,j,next,j,prev,j+6)
        triangle(prev,j+6,next,j,next,j+6)
      }
      const temp=prev;prev=next;next=temp
    }
  }
  function oval(p,x,y,z,c,ax=zAxis,n=detail?11:6,fold=0){
    mesh([row(add(p,-ax[0]*z,-ax[1]*z,-ax[2]*z),.01),
      row(add(p,-ax[0]*z*.65,-ax[1]*z*.65,-ax[2]*z*.65),x*.79,y*.79),
      row(p,x,y),row(add(p,ax[0]*z*.67,ax[1]*z*.67,ax[2]*z*.67),x*.76,y*.76),
      row(add(p,ax[0]*z,ax[1]*z,ax[2]*z),.01)],c,ax,fold,PI,n)
  }
  function tube(a,b,r,q,c,fold=0,shine=0){
    const ax=axis(a,b)
    const shape=fold?[row(a,r),row(mix(a,b,.18),r*1.07),row(mix(a,b,.54),(r+q)*.47),row(mix(a,b,.8),q*1.09),row(b,q)]:
      [row(a,r),row(b,q)]
    mesh(shape,c,ax,fold,PI,detail?11:6,shine)
  }
  function shadow(a,b,ra,rb){
    if(portrait)return
    const ax=(left+co*a[0]+si*a[1]+a[2]*.63)*scale
    const ay=(top+(co*a[1]-si*a[0])*ground+a[2]*.29)*scale
    const bx=(left+co*b[0]+si*b[1]+b[2]*.63)*scale
    const by=(top+(co*b[1]-si*b[0])*ground+b[2]*.29)*scale
    const dx=bx-ax,dy=by-ay,inv=1/max(.01,dx*dx+dy*dy)
    const r=max(ra,rb)*scale+3
    const x0=max(0,floor(min(ax,bx)-r)),x1=min(W-1,ceil(max(ax,bx)+r))
    const y0=max(0,floor(min(ay,by)-r)),y1=min(H-1,ceil(max(ay,by)+r))
    if(trackBounds){
      xMin=min(xMin,x0);yMin=min(yMin,y0);shadowRight=max(shadowRight,x1);shadowBottom=max(shadowBottom,y1)
    }
    for(let j=y0;j<=y1;j++)for(let i=x0,k=j*W+i;i<=x1;i++,k++){
      if(Z[k]>-1e5)continue
      const u=min(1,max(0,((i-ax)*dx+(j-ay)*dy)*inv))
      const d=(ra+(rb-ra)*u)*scale-sqrt((i-ax-u*dx)**2+(j-ay-u*dy)**2)
      const z=a[2]+(b[2]-a[2])*u
      const alpha=min(1,.52+d/(1.5+scale*z*.029))*(149-z*.42)
      if(alpha>rgba[k*4+3]){
        rgba[k*4]=18;rgba[k*4+1]=20;rgba[k*4+2]=30;rgba[k*4+3]=alpha
      }
    }
  }
  // Contact shading around overlapping cloth and facial features. Only run
  // the extra depth samples when the camera is close enough to resolve them.
  function finish(surface){
    if(!trackBounds){
      surface.putImageData(image,0,0)
      return
    }
    const a=Math.round(scale*1.75),b=a*W
    // Only sample the actual figure. Its cast shadow reaches far beyond the
    // body and does not need depth shading or an extra upload of blank pixels.
    const maxY=min(H-a-1,yMax),maxX=min(W-a-1,xMax)
    for(let y=max(a,yMin);y<=maxY;y++)for(let k=y*W+max(a,xMin),end=y*W+maxX;k<=end;k++){
      const z=Z[k]
      if(z<-1e4)continue
      const sun=Z[k-b-a]-z
      const occlusion=(Z[k-a]>z+3)+(Z[k+a]>z+3)+(Z[k-b]>z+3)+(Z[k+b]>z+3)
      const f=1-.048*occlusion-(sun>3&&sun<22 ? .091:0)
      if(f<1){
        rgba[k*4]*=f;rgba[k*4+1]*=f;rgba[k*4+2]*=f
      }
    }
    const x=max(0,xMin-5),y=max(0,yMin-5)
    const w=min(W,max(xMax,shadowRight)+6)-x,h=min(H,max(yMax,shadowBottom)+6)-y
    surface.putImageData(image,0,0,x,y,w,h)
    // Keep a transparent sampling gutter around the source rectangle. The
    // canvas may have held a different pose just outside its new bounds.
    const l=x===0?0:3,t=y===0?0:3
    surface.sourceRect={x:x+l,y:y+t,w:w-l-(x+w===W?0:3),h:h-t-(y+h===H?0:3)}
  }
  return {begin,mesh,oval,tube,shadow,image,orientHead,finish,detail,scale,W,H,
    close,portrait,faceGrid,patch,incident,frontVisible}
}

const clamp01=x=>min(1,max(0,x))
const swell=x=>x<1?(1-x)*(1-x):0
const blend=(a,b,f)=>{
  const g=1-f
  return ((a>>16)*g+(b>>16)*f)<<16|(((a>>8)&255)*g+((b>>8)&255)*f)<<8|((a&255)*g+(b&255)*f)
}
// Inner and outer brow lift, lid opening, lip corner lift, resting lip
// separation and head pitch. Values are relative to a relaxed expression.
const expressions={
  neutral:[0,0,1,.04,0,0],
  happy:[.12,.34,.8,.91,.22,-.045],
  sad:[.82,-.38,.72,-.62,.04,.13],
  worried:[1.06,-.16,1.06,-.36,.24,.05],
  tired:[.1,-.32,.51,-.19,.10,.16],
  hurt:[.65,-.6,.32,-.54,.38,.19],
  thinking:[.14,-.18,.91,-.025,0,.04],
  surprised:[1.13,1.18,1.28,-.03,.98,-.11],
  angry:[-.72,.58,.80,-.42,0,.06]
}
function expressionAt(p,action,opts,seconds){
  const seed=p.id*.873
  const t=seconds+seed
  const speaking=!!opts?.speaking,listening=!!opts?.listening
  let mood=opts?.expression
  if(!Object.hasOwn(expressions,mood))mood=action==='sing'||action==='love'?'happy':
    action==='scared'?'surprised':action==='hospital'?'hurt':action==='rest'?'tired':'neutral'
  const [inner,outer,lids,smile,open,pitch]=expressions[mood]
  const span=3.18+.43*(p.id%5), age=t%span
  const blink=swell(((age-.58)/.147)**2)
  const syllable=sin(seconds*23.26+seed)+.53*sin(seconds*35.7)+.36*sin(seconds*9.9+seed)
  const speech=speaking?clamp01(.41+.43*syllable)*clamp01(1.15+sin(seconds*4.73+seed)):0
  const nod=listening?.095*sin(t*8.4)*swell(((t%2.65-.72)/.73)**2):speaking?.05*sin(t*7.9):0
  const accent=speaking?.2*speech+.18*sin(t*5.4):.05*sin(t*2.2)
  const e={mood,speaking,listening,mentorJob:opts?.mentorJob,inner:inner+accent,outer:outer+accent,
    lid:lids*(1-blink),smile,open:max(open,speech),pitch:pitch+nod,
    gaze:(speaking||listening?.09:.28)*Math.tanh(4*sin(t*1.79))+.05*sin(t*8.8),
    glance:.12*sin(t*2.5),turn:.048*sin(t*2.09)+.022*sin(t*3.73),
    gesture:speaking?(.5+.5*sin(t*4.89))*(.72+.27*sin(t*2.18)):0}
  const singing=action==='sing',surprise=mood==='surprised'
  const role=opts?.lesson||(action==='learn'?'student':null)
  const attentive=listening||action==='listen'||mood==='thinking'||opts?.thinking
  if(p.infant||p.toddler||action==='hospital'||action==='visit'||mood==='hurt'||
    !(speaking||attentive||singing||surprise))return e

  // Eyes lead a change of attention. The head follows a fraction later.
  // Most of the time the pupil stays on the speaker, with a brief look
  // down at the demonstration or notes. The same clock drives the bust.
  const pulse=(x,w)=>swell((x/w)**2)
  const side=p.id%2?1:-1
  const thinking=mood==='thinking'||opts?.thinking||(attentive&&!surprise&&mood==='neutral')
  const ponder=thinking?pulse(t%3.04-1.85,.64):0
  const lookTime=(t+.19)%2.89
  const dip=attentive?.139*pulse(t%2.89-.73,.19)-.041*pulse(t%2.89-.97,.16):0
  const focus=surprise?0:attentive?.82:speaking?.28:0
  const glanceDown=focus*pulse(lookTime-2.01,.43)
  const lowerHead=focus*pulse(t%2.89-2.01,.52)
  const breath=.5+.5*sin(t*2.78)
  const emphasis=.5+.5*sin(t*5.01)
  e.acting=true
  e.mentor=role==='mentor'&&(speaking||listening)
  e.student=role==='student'&&(speaking||listening)
  e.ponder=ponder
  e.study=lowerHead
  e.dip=dip
  e.pitch=pitch+dip+.048*ponder+(speaking?.038*sin(t*6.47):0)
  e.turn=.036*sin(t*1.62)+.018*sin(t*3.04)+side*.095*ponder
  e.gaze=.08*Math.tanh(5*sin(t*2.29))+side*.31*ponder
  e.glance=.029*sin(t*2.14)-.15*ponder+dip*.52
  e.browSide=side*(.39*ponder+(speaking?.15*emphasis:0))
  e.inner+=.25*ponder+(attentive?.14:0)
  e.outer-=.24*ponder
  e.lid*=1-.13*ponder
  e.smile+=attentive&&mood==='neutral'?.18*(1-ponder):0
  e.round=0
  if(e.student){
    e.glance+=.29-1.03*glanceDown
    e.pitch+=.22*lowerHead-.11
    e.inner+=.21
    e.browSide+=.15*side
  }else if(e.mentor){
    e.glance-=.56+.24*glanceDown
    e.pitch+=.071+.081*lowerHead
  }
  if(speaking){
    // A held vowel, a narrower rounded lip shape and a short closure.
    // Keep the conversational rhythm below the close-up sampling rate.
    const sound=.53+.37*sin(t*16.31)+.22*sin(t*24.7+.72)
    const phrase=clamp01(1.5+1.59*sin(t*3.75))
    e.open=clamp01(sound)*phrase*.96+.048
    e.round=(.46+.46*cos(t*7.53))*e.open
    e.gesture=(.27+.73*emphasis)*(.46+.53*breath)
    e.inner+=.15*e.gesture
  }
  if(surprise){
    const intake=pulse(t%2.47-.86,.62)
    e.inner+=.29+.21*intake;e.outer+=.12
    e.lid*=1.08+.065*intake
    e.pitch-=.075*intake
    e.open=(speaking?.49*e.open:.44)+.37+.29*intake
    e.round=.83
    e.gaze*=.25;e.glance*=.46
  }else if(singing){
    const note=.5+.5*sin(t*5.48+.41*sin(t*3.17))
    const sustain=pulse(t%4.23-1.72,.61)
    const release=pulse(t%4.23-3.71,.19)
    e.open=(.62+.55*note+.19*sustain)*(1-.93*release)
    e.round=.34+.47*note
    e.inner+=.25+.35*sustain;e.outer+=.14
    e.lid*=1-.94*sustain
    e.smile=.34+.26*(1-note)
    e.pitch=-.11-.14*sustain+.084*release
    e.glance=.04+.12*breath
    e.turn=.125*sin(2.32*t)
    e.gesture=.3+.39*breath+.28*sustain
  }
  return e
}

// Model the front of the skull as a height field. A smooth brow ridge,
// sunken orbit, cheek, nose bridge and muzzle replace intersections between
// primitive shapes. Eyelids and muscles follow this same deformed surface.
function features(r,p,u,jaw,beard,hat,mouth,closed){
  const {patch,incident,portrait,faceGrid:Y}=r
  const {id,skin,hair,female,child,elder,expression:e}=p
  const n=portrait?64:42, m=portrait?80:50, stride=n+1
  const bounds=(m+1)*stride
  const smile=e.smile, aperture=closed?0:e.lid
  const acting=e.acting,rounded=e.round||0
  const family=grain[(id*9)&16383]/15-.5
  const eyeX=(child?3.26:3.07)+family*.27
  const eyeZ=p.infant?-2.01:p.toddler?-1.74:p.junior?-1.63:p.years?-1.22:child?-1.47:-.98+.27*family
  const noseW=p.infant?.61:p.toddler?.71:p.junior?.78:child?.86:female?.97+.12*family:1.09+(id%4)*.034
  const noseZ=child?-4.44:-5.12-family*.25
  const lipZ=child?-6.58:-7.47-family*.19
  const lipW=(p.infant?1.86:child?2.28:female?2.36:2.46)+.28*smile-.46*mouth-.23*family-.45*rounded
  const low=(child?-11.2:-12.14-family*.32)-mouth*.51, dz=(7.8-low)/m,dx=18/n
  const cheek=p.infant?1.19:p.toddler?1:p.junior?.93:child?.75:female?.57:.39, red=skin>>16,green=(skin>>8)&255,blue=skin&255
  const stubble=beard?blend(hair,skin,.15):!child&&!female?blend(hair,skin,.76):skin
  const wr=stubble>>16,wg=(stubble>>8)&255,wb=stubble&255
  const seed=grain[id&16383]*.006
  // Horizontal sections progress from the chin to the hairline.
  const profile=[
    [low,.37,6.83,.6],[low+.63,2.82+family*.41,4.22,4.33],[low+1.88,jaw-.75,2.2,6.7],
    [-8.39,jaw+.45,1.63,7.61],[-5.78,6.98+.41*family,.88,8.62],[-3.21,7.73,.51,9.09],
    [-1.12,7.85,.27,9.18],[1.45,8.08,.12,9.66],[4.8,8.32,-.15,9.63],[7.8,8,-.64,8.97]
  ]
  const front=(x,z)=>{
    const X=min(n-.001,max(.001,(x+9)/dx)),Z=min(m-.001,max(.001,(z-low)/dz))
    const j=floor(X),i=floor(Z),k=i*stride+j,a=X-j,b=Z-i
    return (Y[k]*(1-a)+Y[k+1]*a)*(1-b)+(Y[k+stride]*(1-a)+Y[k+stride+1]*a)*b
  }
  let rowNo=0
  for(let i=0;i<=m;i++){
    const z=i*dz+low
    while(rowNo<profile.length-2&&profile[rowNo+1][0]<z)rowNo++
    const a=profile[rowNo],b=profile[rowNo+1],t=(z-a[0])/(b[0]-a[0])
    const w=a[1]+(b[1]-a[1])*t,mid=a[2]+(b[2]-a[2])*t,d=a[3]+(b[3]-a[3])*t
    Y[bounds+2*i]=w;Y[bounds+2*i+1]=mid
    for(let j=0;j<=n;j++){
      const x=abs(dx*j-9),k=i*stride+j
      if(x>w){Y[k]=mid-(x-w)*1.46;continue}
      const xx=x*x,orbit=x-eyeX,bridge=x/noseW
      const y=mid+sqrt(max(0,1-xx/(w*w)))*d
      const eye=swell((orbit/2.94)**2+((z-eyeZ)/2.3)**2)
      const brow=swell((orbit/3.92)**2+((z-.6-e.inner*.36)/1.59)**2)
      const cheeks=swell(((x-4.62)/3.22)**2+((z+3.86-.37*smile)/2.55)**2)
      const nose=swell((bridge/1.82)**2+((z+2.81)/4.64)**2)
      const tip=swell((bridge/1.61)**2+((z-noseZ-.52)/1.48)**2)
      const alar=swell(((bridge-1.09)/.95)**2+((z-noseZ)/.84)**2)
      const muscle=swell(xx/16+((z-lipZ)/2.18)**2)
      const chin=swell(xx/12+((z+10.06+.3*mouth)/1.75)**2)
      const hollow=swell(((x-5.49)/1.84)**2+((z+6.82)/2.45)**2)
      Y[k]=y-.72*eye+.47*brow+(cheek+.23*smile)*cheeks-(elder?.83:child?.06:.34)*hollow+
        noseW*(1.87*nose+1.91*tip+.83*alar)+.47*muscle+.51*chin
    }
  }
  patch(n,m,u,(v,w,a,l,i,j)=>{
    const k=i*stride+j,x=j*dx-9,z=low+i*dz,X=abs(x),y=Y[k]
    const sx=(Y[k-(j>0)]-Y[k+(j<n)])/(2*dx)
    const sz=(Y[k-(i>0)*stride]-Y[k+(i<m)*stride])/(2*dz)
    const lit=incident(sx,1,sz)
    const eye=swell(((X-eyeX)/3.04)**2+((z-eyeZ)/2.33)**2)
    const blush=swell(((X-4.62)/3.22)**2+((z+3.87)/2.42)**2)
    const under=swell(((X-eyeX)/2.3)**2+((z-eyeZ+1.32)/.85)**2)
    const warmth=blush*(.62+smile*.35)+(e.mood==='angry'?.49:0)+
      .47*swell((X/1.73)**2+((z-noseZ)/1.24)**2)
    const fuzz=grain[(k+id*71)&16383]/15
    const shine=max(0,lit)**6*(x*x<2?9:3)
    const nasolabial=swell(((X-2.69+.48*(z+6.49))/.54)**2+((z+6.61)/2.34)**2)
    const shade=.13*eye+(elder||e.mood==='tired'?.22:.09)*under+
      .15*swell((X/2)**2+((z-noseZ+.49)/.69)**2)+.14*swell((X/2.47)**2+((z-lipZ+1.06+mouth)/.53)**2)+
      (elder?.133:child?.01:.051+.036*smile)*nasolabial+.098*clamp01((-z-9)/3)
    const cap=hat?.18*clamp01((z+4.1)/6.7):.18*clamp01((z-2.5)/2.9)
    // Warm reflected light from the soil keeps the shaded cheek readable.
    const bounce=p.fieldTask?.105*max(0,.5-lit):0
    const k0=(portrait?.744:.84)+bounce+.33*lit+.074*max(0,lit)-shade-cap-.03*max(0,X-4.2)+
      (fuzz-.5)*(elder?.063:.035)
    const chin=clamp01((-z-8.79+max(0,X-2.22)*1.21+.53*fuzz)*1.14)
    const moustache=clamp01(1-abs(z+6.34+.22*X)*1.17)*clamp01((3.54-X)*1.69)
    const f=child||female?0:max(chin,moustache)*(beard?.69+.29*fuzz:.31+seed)
    const edge=Y[bounds+2*i]
    a[l]=min(edge,max(-edge,x));a[l+1]=X>edge?Y[bounds+2*i+1]:y;a[l+2]=z
    a[l+3]=((red+8*warmth)*(1-f)+wr*f)*k0+shine
    a[l+4]=((green-19*warmth)*(1-f)+wg*f)*k0+shine
    a[l+5]=((blue-9*warmth)*(1-f)+wb*f)*(k0+.045)+shine
  })
  const place=(a,l,x,z,bias,c,q=1)=>{
    a[l]=x;a[l+1]=front(x,z)+bias;a[l+2]=z
    a[l+3]=(c>>16)*q;a[l+4]=((c>>8)&255)*q;a[l+5]=(c&255)*q
  }
  const browColour=p.infant?blend(hair,skin,.6):p.toddler?blend(hair,skin,.3):p.junior?blend(hair,skin,.21):blend(hair,0x291a17,elder?.36:.27)
  const iris=[0x526358,0x754022,0x583220,0x342b26,0x405767][(id*7)%5]
  const crease=blend(skin,0x441a16,.44), lash=blend(hair,0x25130f,.68)
  for(const s of sides){
    const cx=eyeX*s
    const span=(child?1.83:female?1.69:1.61)+.083*family
    const eyeHeight=(p.infant||p.toddler?1.04:p.junior?.985:child?.89:female?.772:.712)*aperture*(1+.041*s)
    const irisX=(portrait?e.gaze*(acting?.73:.26)-.11:e.gaze)-.05*s
    const irisZ=e.glance*(acting?.72:.63)+(portrait?.14:.26)
    const light=.88+.21*incident(s*.36,1,.05)
    // When the gaze dips, the upper lid tracks the iris over the sclera.
    const tracking=acting?max(0,-e.glance):0
    const base=q=>eyeZ+.037*s+(.128+.089*family)*q*s+.071*smile-.18*(1-min(1,aperture))-.12*tracking
    const top=q=>base(q)+eyeHeight*(1-.29*tracking)*(1-q*q)*(1-.24*q*s)
    const lower=acting?.66-.115*max(0,smile):.66
    const bottom=q=>base(q)-(lower*eyeHeight)*(1-q*q)*(1+.22*q*s)
    if(aperture>.05)patch(portrait?28:18,portrait?14:9,u,(v,w,a,l)=>{
      const q=2*v-1,x=cx+span*q,z=bottom(q)+(top(q)-bottom(q))*w
      const ex=(span*q-irisX)/(child?.863:.77),ez=(z-eyeZ-irisZ)/(child?.863:.77)
      const rr=ex*ex+ez*ez
      const bulb=(1-q*q)*(.13+.38*(1-(w*2-1)**2))
      const glint=(ex+.26)**2+(ez-.24)**2<(acting?.079:.046)
      const c=glint?0xfff8de:rr<.28?0x171211:rr<.72?iris:rr<1?0x302522:0xe2d3c5
      const g=glint?1.27:(1-.32*w**4-.21*q*q)*(.86+.11*light+(acting&&rr>.26?.079:0))
      place(a,l,x,z,.12+bulb,c,g)
    })
    patch(20,4,u,(v,w,a,l)=>{
      const q=v*2-1,x=cx+span*q
      const z=bottom(q)-(.08+.38*(1-q*q))*(1-w)
      place(a,l,x,z,.14+.15*w,w>.84?crease:skin,light*(.76+.19*sin(w*PI)))
    })
    patch(20,5,u,(v,w,a,l)=>{
      const q=v*2-1,x=cx+span*q
      const z=top(q)+(.12+.59*(1-q*q))*w
      place(a,l,x,z,.16+.16*sin(w*PI),w>.91?crease:skin,light*(.71+.24*sin(w*PI)))
    })
    patch(20,3,u,(v,w,a,l)=>{
      const q=v*2-1,x=cx+span*q,z=top(q)
      const weight=(female?.238:.201)*(1-.26*q*q)
      place(a,l,x,z+weight*(w-.27),.34,w>.86?crease:lash,light)
    })
    if(!child)patch(18,1,u,(v,w,a,l)=>{
      const q=v*2-1,x=cx+span*q,z=top(q)+.18+.43*(1-q*q)
      place(a,l,x,z+.11*w*(1-q*q),.13,crease,light)
    })
    patch(20,4,u,(v,w,a,l)=>{
      const q=s===1?v:1-v
      const x=s*(1.21+4.74*q),z=.64+.59*sin(PI*q)-.15*q*q+
        e.inner*(1-q)+e.outer*q+.16*seed+sin(4*q)*.11*s+s*(e.browSide||0)*(.83+.17*sin(q*PI))
      const weight=(female?.59:.77)*(.71+.53*sin(PI*q))*(1-.58*q)*(.92+.071*sin(57*q))
      const c=blend(browColour,skin,(w===1||q<.045||q>.91)?.35:.06)
      place(a,l,x,z+weight*(w-.5),.17,c,.74+.43*w)
    })
    patch(10,4,u,(v,w,a,l)=>{
      const q=2*v-1,x=s*noseW*.89+.46*q
      place(a,l,x,noseZ-.25+.085*q*s+(w-.5)*.39*(1-q*q),.235,0x613126,.79)
    })
    if(elder)for(let i=0;i<2;i++)patch(8,1,u,(v,w,a,l)=>{
      const x=cx+s*1.86+(v-(s<0?1:0))*1.19
      const z=eyeZ+(x-cx)*s*(i?.04:-.24)
      place(a,l,x,z+w*.105,.09,crease,.96)
    })
  }
  const lipColour=blend(skin,0x923d37,female?.62:.45)
  const lip=q=>lipZ+smile*(q*q-.22)-.36*mouth+.073*sin(6*abs(q))+.067*q+
    (acting?.14*q*e.browSide+.16*smile*(q*q-.22):0)
  const gap=q=>(.077+mouth*(.84+.19*rounded))*(1-q*q)*(1+.43*rounded*q*q)
  patch(24,8,u,(v,w,a,l)=>{
    const q=v*2-1,x=q*lipW,z=lip(q)+(2*w-1)*gap(q)
    const teeth=!p.infant&&mouth>.12&&w>.62+rounded*.14&&w<.99&&abs(q)<.78-.15*rounded&&e.mood!=='surprised'
    place(a,l,x,z,.23+.22*rounded,teeth?0xf4e7d2:w<.25&&mouth>.39?0x943f41:0x381820,.84+.13*smile)
  })
  for(const s of sides)patch(24,5,u,(v,w,a,l)=>{
    const q=v*2-1,x=q*lipW
    const thick=(1-q*q)*(s===1?.3+.14*sin(PI*abs(q)):.49)
    const z=lip(q)+s*gap(q)+(s===1?w:w-1)*thick
    place(a,l,x,z,.32+.12*sin(w*PI)+.28*rounded*(1-q*q),lipColour,(s===1?.74:.91)+.19*sin(w*PI))
  })
}

// The seam of the hair is at the nape. Each column sweeps up from an
// individual lock at the hairline to the crown. The swept highlights follow
// the lock direction and stay attached as the head turns.
function scalp(r,p,u,pt){
  const {hair,id,female,era,child,elder}=p
  const n=r.portrait?94:62,m=r.portrait?26:16
  const style=(id*13+floor(id/5))%5, wild=era===0&&!p.years
  const long=style!==2&&(wild||female)&&style!==0, pale=elder||hair===0xc7bb9f
  const part=id%2===1?-1:1, fringe=(child&&(!p.years||p.junior))||style===1||style===3
  const red=hair>>16,green=(hair>>8)&255,blue=hair&255
  const sweep=.18+style*.16
  r.patch(n,m,u,(v,t,a,l,i,j)=>{
    const theta=(v-.5)*tau
    const wave=sin(theta*13+.75*sin(theta*4+id)+2.1*t)
    const curl=sin(theta*23+sin(theta*5)+3.4*t)
    const streak=sin(theta*41+t*4.3+wave*.26)
    const start=cos(theta),side=sin(theta)
    const reach=clamp01((start-.31)/.44)
    const edge=reach*reach*(3-2*reach)
    const peak=fringe?(style===1?1.86:2.81)*swell((side*part+.37)**2*1.31):
      (style===4?1.09:.51)*swell((side+part*.21)**2*5)
    const front=(elder&&!female?7.24:style===0?6.98:5.89)-peak+.48*side*part+
      .27*wave+.23*curl+.22*streak
    const back=long?-9.69-.8*wave-1.14*curl:-4.06+1.1*wave+3.22*start
    const low=back+(front-back)*edge
    const arch=clamp01((low-3.52)/10.43)
    const angle=(Math.asin(arch)*(1-t)+t*PI*.5)
    const z=3.52+sin(angle)*10.43+(min(3.52,low)-3.52)*(1-t)**4
    const rotation=theta+part*sweep*(.78*t+.35*sin(PI*t))+.033*wave+.013*curl
    const ca=cos(rotation),sa=sin(rotation)
    const flute=(.034*wave+.026*curl+.014*streak)*(wild?1:.66)
    const rad=cos(angle)*(1+flute+.028*sin(7*theta+id))
    const x=sa*rad*(wild?10.27:9.88)
    const y=ca*rad*(wild?11.85:11.66)-.43
    const light=r.incident(sa*cos(angle)+.21*curl,ca*cos(angle),sin(angle))
    const shade=(.74+.43*light+.135*wave+.105*curl+.152*streak)*(.76+.24*clamp01(t*4))
    const sheen=max(0,light)**3*(pale?9:19)*(.72+.28*wave)
    a[l]=x;a[l+1]=y;a[l+2]=z
    a[l+3]=red*shade+sheen;a[l+4]=green*shade+sheen*.85;a[l+5]=blue*shade+sheen*.71
  })
  // Separate locks around the ears and cheeks break up the outline.
  for(const s of sides){
    const count=long?(wild?8:6):style===0?2:3
    for(let i=0;i<count;i++){
      const random=grain[(i*7+id*5+(s+1)*19)&16383]/15
      const h=long?(s===part?7:4)+random*(wild?12:9)+i*.46:(style===0?.06:1.69)+random*2.18
      const bend=sin(id+i*2.341)*(.62+.53*long)
      const base=pt(s*(6.16+i*.44),6.65-i*.78,5.58+.71*random)
      const mid=pt(s*(7.13+i*.38),6.43-i*.92,2.81-2.1*random)
      const side=pt(s*(7.92+i*.37+.4*bend),5.31-i*.87,-h*.29)
      const bottom=pt(s*(8.21+i*.34+random*.81-bend),5.16-i*.91,-h*.66)
      const tip=pt(s*(7.38+i*.43+random+.81*bend),4.21-i*.78+random,-h)
      const c=blend(hair,0xffd0a3,random*(pale?.015:.071))
      const w=long?1.11:.68
      r.mesh([row(tip,.036),row(bottom,w*.58),row(side,w),row(mid,w*1.01),row(base,w*.73)],c,
        axis(tip,base),.049,PI,7,4)
    }
  }
  // Tapered, asymmetric strands swept away from the part.
  const count=style===0?0:fringe?10:5
  for(let i=0;i<count;i++){
    const f=i/count,j=grain[(i*97+id*7)&16383]/15
    const s=part
    const root=pt(s*(1.81+2.8*f),7.1+1.01*j,10.23-1.13*f)
    const crown=pt(s*(1.62+1.92*f),8.19-.26*f,8.62+.72*j)
    const mid=pt(-s*(1.12+3.2*f),10.67-1.21*f,6.52-.91*f+j)
    const bend=pt(-s*(3.45+2.98*f),10.18-1.81*f,fringe?4.1+.71*j:5.49+.86*j)
    const tip=pt(-s*(4.67+2.7*f+j*.74),9.51-2.06*f,(fringe?1.98:3.72)+j*1.49-.81*f)
    const c=blend(hair,0xf9d59d,j*(pale?.018:.06))
    const w=.18+.21*j
    r.mesh([row(tip,.031),row(bend,w*.71),row(mid,w),row(crown,w),row(root,w*.22)],c,
      axis(tip,root),.037,PI,6,4)
  }
}

// A round crown with fine down or short, soft locks. The part and cowlick
// stay on the same side as the child grows and across portrait and world views.
function firstHair(r,p,pt,section,unit){
  const baby=p.infant,part=p.id%2?1:-1
  const hair=baby?blend(p.hair,p.skin,.68):p.hair
  const color=blend(hair,0xf5c08e,.16)
  r.mesh([section(-4.6,7.96,4.87,-4.8),section(.16,9.04,7.6,-2.64),
    section(6,9.1,10.3,-.54),section(10.1,7.94,8.94,-.48),
    section(12.33,6.41,7.56,-.55),section(13.99,3.61,4.34,-.68),
    section(14.53,.1,.11)],hair,zAxis,baby?.012:.037,PI,r.close?27:15)
  const locks=baby?6:12
  for(let i=0;i<locks;i++){
    const k=2*i/(locks-1)-1,v=grain[(p.id*71+i*43+i*i*311)&16383]/15
    const x=k*(baby?4.1:7.9)
    const z=baby?6.32+2.16*v:3.12+2.9*v-1.29*k*k
    const root=pt(x*.54,4,12.9-k*k),bend=pt(x*.86+part*1.27,8.64-3.2*k*k,9.2-k*k)
    const tip=pt(x-part*(.23+v),10.16-4*k*k,z)
    const d=(baby?.63:1.36)*unit,shade=baby?blend(p.hair,p.skin,.37+.21*v):blend(hair,color,v)
    const fall=pt(x+.8*part,9.5-3.6*k*k,z+1.86)
    r.tube(root,bend,d*.75,d,shade)
    r.tube(bend,fall,d,d*.82,shade)
    r.tube(fall,tip,d*.82,.13,shade)
  }
  for(const s of sides)if(!baby){
    r.oval(pt(s*8.11,1.96,3.57),1.5*unit,3.4*unit,4.3*unit,hair,zAxis,9,.037)
  }
  const anchor=pt(-part*1.35,1.3,12.58)
  const tuft=pt(part*1.2,3.7,baby?14.67:14.97)
  const lock=baby?blend(p.hair,p.skin,.44):hair
  r.tube(anchor,tuft,1.12*unit,.76*unit,lock)
  r.tube(tuft,pt(part*3.46,4.45,14.02),.78*unit,.12,lock)
}

// Woven head ties follow the slope of the crown above the temples. Use
// the resident's stable ID for the weave and knot, never the animation frame.
function wovenTie(r,p,u,pt){
  const style=p.id%4
  const shade=[0x614131,0x9b4328,0x865424,0x483428][style]
  if(style===0||style===3){
    const sign=style===3?-1:1
    const knot=pt(sign*3.7,-5.2,12.18)
    r.oval(knot,3.86,4.21,3.5,p.hair,zAxis,r.close?17:8,.067)
    r.tube(pt(sign*3.3,-5.31,9.3),pt(sign*3.52,-5.2,10.37),3.42,3.39,shade,.032)
    return
  }
  const narrow=style===2,n=r.portrait?90:r.close?62:20
  const bandHeight=narrow?1.25:2.45
  const red=shade>>>16,green=shade>>8&255,blue=shade&255
  r.patch(n,r.close?8:3,u,(s,t,out,l,i,j)=>{
    const th=(s-.5)*tau
    const x=sin(th),y=cos(th)
    const z=3.4+1.62*y+(narrow?.41:-.52)*x+.16*sin(3*th)+bandHeight*t
    const radius=sqrt(max(.43,1-((z-3.52)/10.43)**2))*(1.029+.023*sin(PI*t)+.008*sin(th*9))
    const gain=(.74+.48*r.incident(x,y,.16)+.043*cos(j*2.1+i))*(.83+.22*sin(t*PI))
    const seam=i===1||i===7?1:0
    const stitch=r.close?seam*(j%3===1?11:45):0
    out[l]=x*10.24*radius;out[l+1]=y*12.07*radius-.48;out[l+2]=z
    out[l+3]=red*gain+stitch;out[l+4]=green*gain+.84*stitch;out[l+5]=blue*gain+.52*stitch
  })
  if(r.close&&narrow){
    const at=pt(-7.82,7.56,4.99)
    r.oval(at,.8,.75,.86,0xd5b076,zAxis,10)
    r.tube(at,pt(-8.4,7.78,2.56),.22,.16,shade)
    r.oval(pt(-8.4,7.78,2.3),.44,.47,.77,0xede1b7,zAxis,9)
  }
}

function face(r,p,o,turn,tilt,mouth=0,closed=false){
  const {mesh,oval,tube,detail}=r
  const {skin,hair,job,female,child,id,elder,cloth,linen,head,era,accent}=p
  r.orientHead(o,turn,tilt)
  const unit=p.infant?(r.portrait?1.12:.84):p.toddler?(r.portrait?1.08:.97):
    p.junior?(r.portrait?1.085:1.01):p.years?(r.portrait?1.04:1.055):child?(r.portrait?1.11:1.20):1.04
  const pt=(x,y,z)=>[x*unit,y*unit,z*unit]
  const section=(z,x,y,f=0,l=1)=>row(pt(0,f,z),x*unit,y*unit,l)
  const hat=head==='straw'||head==='tricorn'||head==='top'
  const hood=head==='hood'
  const beard=!child&&!female&&(era<2||era<=5&&(id%4!==2||elder)||era>=7&&id%4===0)
  const jaw=(p.infant?5.92:p.toddler?5.6:p.junior?5.48:female||child?5.3:6.1)+(id%3-1)*.36
  const fine=r.close&&r.frontVisible()
  if(fine)features(r,p,unit,jaw,beard,hat,mouth,closed)
  const skull=[section(-11.4-mouth*.6,2.8,3.8,4.3,.76),section(-9.4,jaw,6.5,2.18,.9),
    section(-6,7.24,8.5,.93),section(-3.55,8.07,9.08,.56,1.06),
    section(-1.1,8.16,8.96,.20,.87),section(1.4,8.3,9.77,.14,hat?.68:.98),
    section(5.8,8.6,9.4,-.42),section(10.5,6.3,7.6,-.52),section(12,.1,.1)]
  if(fine)for(const row of skull){
    row[1]-=1.21;row[3]*=.965;row[4]*=.95
  }
  mesh(skull,skin)
  for(const sign of sides){
    oval(pt(sign*8.2,-.2,-2.1),1.3,1.5,2.8,skin)
    if(detail&&!fine){
      const eye=pt(sign*3.26,8.68,-1.4), brow=pt(sign*3.84,9.05,1.14)
      if(!closed){
        oval(eye,1.60,.65,.61,0xbda78b,zAxis,8)
        const pupil=add(eye,-sign*.04+.72*p.expression.gaze,.59,.43*p.expression.glance)
        oval(pupil,.76,.41,.75,id%4?0x2d1e1a:0x27464b,zAxis,8)
        oval(add(pupil,-.19,.36,.24),.16,.12,.16,0xfff2da,zAxis,5)
      }
      const lid=closed?-1.67:-.88
      tube(pt(sign*1.81,9.01,lid),pt(sign*4.96,7.81,lid+.13),.175,.21,0x462822)
      tube(pt(sign*1.46,9.8,.84),brow,.26,.36,hair)
      tube(brow,pt(sign*5.86,7.12,.34),.36,.16,hair)
      oval(pt(sign*.95,10.6,-5.09),.55,.4,.24,0x773c2f,zAxis,7)
    }
  }
  if(!fine)mesh([section(-5.7,.8,.7,9.56,.7),section(-4.42,1.34,1.75,10.19),
    section(-2.5,.93,1.46,9.7,1.05),section(.9,.74,.7,9.48)],skin)
  if(fine&&beard&&(era<2||elder)){
    mesh([section(-13.13-id%3,1.47,1.94,5.74,.95),section(-11.41,4.07,5.21,4.3,1.1),
      section(-9.44,5.54,6.41,3.01,1.1),section(-8.54,6.43,7.43,1.29,1.1)],blend(hair,skin,.075),zAxis,.046,PI,26)
    for(let i=-7;i<=7;i++){
      const q=i/7,t=grain[i+8]/15
      const a=pt(q*5.46,9.48-3.07*q*q,-9.18+.31*t)
      const b=pt(q*4.47,8.12-1.92*q*q,-13-id%3+3.49*q*q-t)
      tube(a,b,.205,.06,blend(hair,0xedce9b,t*.075),.018)
    }
  }else if(beard&&!fine){
    mesh([section(era<2||elder?-14.8-id%3:-12,2.67,2.5,6,.72),section(-10,6.1,6.4,3.6,.95),
      section(-7.5,6.8,7.21,2.34),section(-5.5,7.04,8.25,1.01)],hair,zAxis,.049)
    for(const s of sides)tube(pt(0,9.73,-5.68),pt(3.54*s,8.8,-7.4),.49,.79,hair)
    if(detail&&era<2)for(let i=-3;i<=3;i++){
      const z=-12.4+abs(i)*.75-grain[i+8]*.16
      tube(pt(i*1.28,9.32,-8.7),pt(i,8.3,z),.8,.25,hair,.135)
    }
  }
  if(!fine&&(detail||mouth>.2)){
    const z=-7-mouth*.48
    oval(pt(0,9.75,z),2.37,.44,.48+mouth,0x914c3e,zAxis,8)
    oval(pt(0,10.11,z),2.11,.25,.16+mouth,0x392020,zAxis,8)
    for(const s of sides)tube(pt(s*1.16,10.18,z),pt(s*2.47,9.42,z+.37),.23,.13,0x6a3027)
    if(mouth>.5)tube(pt(-1.24,10.77,z+.65),pt(1.24,10.77,z+.65),.24,.23,0xf6e6bf)
  }
  if(p.infant||p.toddler&&head!=='bandaged'){
    firstHair(r,p,pt,section,unit)
    if(head==='bandaged'){
      mesh([section(1.96,9.53,10.74),section(3.27,9.67,10.94),
        section(7.4,9.61,10.91),section(8.87,9.26,10.45)],0xf5ead6,zAxis,.014)
      oval(pt(-8.76,3.47,4.79),1.81,2.18,2.43,0xe8d8bf)
    }
  }else if(hood){
    const hoodColor=job==='priest'?cloth:linen
    mesh([section(-20,20,12,-3,.7),section(-14,15,10,-4),section(-6,12.8,10.6,-5),
      section(2,12.6,12.3,-5),section(9,12.6,15.3,-2),section(14,9.4,11.8,-1),section(16,.01,.01)],
      hoodColor,zAxis,.048,PI,detail?26:13)
    for(const s of sides){
      if(!r.close||job!=='priest'){
        tube(pt(s*8,7,7),pt(s*10.7,7,-14),3.4,4.1,hoodColor,.065)
        continue
      }
      // Tuck the side folds under the crown. Their depth increases at the
      // nape, so a sideways glance never exposes an open tube at the temple.
      const fold=(x,y,z,w,d)=>row(pt(s*x,y,z),w,d)
      mesh([fold(5.8,3.7,11.23,.2,.46),fold(7.25,5.4,8.7,3.12,5.63),
        fold(8.52,5.2,5.27,3.23,5.7),fold(9.73,3.84,.3,3.42,6.67),
        fold(10.78,3.36,-7.91,3.77,7.34),fold(11.75,1.96,-14.39,4.74,8.2),
        fold(12.53,-1.3,-17.82,5.09,6.32),fold(12.31,-2.14,-18.02,.11,.16)],
        hoodColor,[0,0,-1],.049,PI,14)
      const trim=blend(hoodColor,linen,.22)
      const seam=[pt(s*6.24,9.48,6.84),pt(s*7.88,9.42,.46),
        pt(s*8.8,9.44,-7.85),pt(s*9.38,8.74,-14.11)]
      for(let i=1;i<seam.length;i++)tube(seam[i-1],seam[i],.44,.46,trim)
    }
  }else{
    // Hair at the nape, crown, temples and the short stray locks around the face.
    if(r.close){
      mesh([section(6.87,8.21,9.48,-.14),section(7.59,8.46,9.67,-.39),
        section(10.57,6.88,8.33,-.39),section(12.71,3.22,3.74),section(13.41,.01,.01)],
        hair,zAxis,.013,PI,30)
      scalp(r,p,unit,pt)
    }
    else{
      mesh([section(-9,6.6,5.2,-5),section(-2,9.5,8.7,-3.2),section(5,10.1,11,-1),
        section(9.6,9.1,9.5),section(12.3,6.5,6.4),section(13.6,.1,.1)],
        hair,zAxis,.06,PI,detail?30:12)
      for(const side of sides)oval(pt(7.45*side,4.4,3),1.87,3.5,5.9,hair,zAxis,7,.09)
    }
    if(p.years){
      if(head!=='bandaged'){
        // Side ties on a short bob give way to a swept fringe or loose plait.
        if(p.junior)for(const side of sides){
          const long=female||id%3===0
          const knot=pt(side*(long?9.21:7.84),-3.1,long?5.18:1.8)
          oval(knot,long?3.9:2.1,3.38,long?3.89:2.76,hair,zAxis,9,.059)
          if(long)tube(add(knot,-side*1.2,1,-1.3),add(knot,-side*1.2,1,.29),3.43,3.66,p.ribbon)
        }
        else if(female||id%4===0){
          tube(pt(0,-9.82,4.7),pt(0,-11.42,2.8),4.81,4.42,p.ribbon)
          for(let i=0;i<5;i++)
            oval(pt(.66*sin(i*2),-11.12-i*.87,1-i*3.68),4.16-i*.42,3.84-i*.42,4.72-i*.29,hair,zAxis,9,.048)
          tube(pt(0,-15.2,-14.3),pt(0,-15.6,-16.2),2.33,2.17,p.ribbon)
        }
      }
    }else if(era===0&&head!=='bandaged'){
      // Untrimmed hair, with separate locks framing the cheek and shoulders.
      if(r.close){
        const tied=(id*13+floor(id/5))%5
        mesh([section(tied===0||tied===2?-8:-12-id%8,7.87,5.82,-6.6,.71),section(-7,9.22,7.54,-4.66),
          section(4,9.88,8.33,-3.1),section(9.9,6.5,6.8,-1.67)],hair,zAxis,.063,PI,30,0,false,3.4)
        if(job==='priest'&&!child)for(const s of sides)tube(pt(3*s,9.38,-3.67),pt(6*s,6.58,-4.49),.35,.26,0x9b4028)
      }else{
      mesh([section(-12-id%8,8,6,-7,.76),section(-7,10,9.4,-4.8),section(5,10.6,11.4,-1.7),
        section(11.3,9.1,10),section(13.5,5.75,6.7),section(14.3,.1,.1)],hair,zAxis,.077,PI,detail?28:12,0,false,4)
      for(const side of sides){
        const a=pt(side*8,3.8,6),b=pt(side*9.35,4.1,-4),end=pt(side*8,3,-9-id%7)
        tube(a,b,2.75,2.04,hair,.105)
        tube(b,end,2.12,.47,hair,.106)
        if(detail){
          for(let i=0;i<4;i++){
            const start=pt(side*(2+i*1.6),4,12.25-i*.72)
            const mid=pt(side*(4.5+i*1.3),9-i*1.05,8-i*.98)
            const tip=pt(side*(7+i*1.32),8.1-i*2,1.72-i*3.62)
            tube(start,mid,1.14,1.43,hair,.19)
            tube(mid,tip,1.45,.23,hair,.16)
          }
          if(job==='priest'&&!child)tube(pt(3*side,8.8,-3.8),pt(6*side,6.3,-5),.44,.33,0x9b4028)
        }
      }
      }
      if(female||id%3===0)oval(pt(0,-8.5,10.6),5.4,5.5,5.6,hair,zAxis,8,.09)
    }else if(female||head==='braids'||head==='queue'){
      oval(pt(0,-9.4,5),6.8,6.6,6.8,hair,zAxis,12,.085)
      if(id%3===2||era===6||head==='braids'||era===8)tube(pt(0,-10,6),pt(0,-13,-22),4.4,2.5,hair,.1)
    }
    if(head==='straw'){
      const straw=0xd7ae65
      mesh([section(4,11,11),section(4.6,19.7,20),section(6,20,20),section(7.2,11,12),
        section(14,10,10),section(16.7,8.3,8.5),section(17.5,.1,.1)],straw,zAxis,.022,PI,detail?32:16)
      mesh([section(7.3,11.4,12.3),section(10.1,11.1,11.8)],leather)
    }else if(head==='beret'){
      mesh([section(3,10.7,11.3),section(6,11,12),section(9,12.7,13),
        section(14.8,11.2,11),section(16,6,6),section(15.9,.1,.1)],cloth,zAxis,.05)
      mesh([section(4.6,11.3,12),section(6.1,11.4,12.5)],leather)
    }else if(head==='bandaged'){
      mesh([section(1.3,11.3,12.7),section(3,11.5,12.8),section(5.4,11.8,13.1),
        section(8.3,11.8,13),section(10.4,11.2,12.8)],0xf5ead6,zAxis,.014)
      oval(pt(-10.3,4,5),2.85,3.1,3.8,0xe7d9c4)
    }else if(era===5&&!female&&!child&&id%2===0){
      mesh([section(4.5,10.3,11.6),section(7.5,10.6,11.7)],cloth)
    }else if(head==='bronze'||head==='iron'||head==='crest'){
      const metal=head==='iron'?steel:bronze
      mesh([section(-2,11.5,12,-1),section(0,11.9,13),section(9,11,12),
        section(14,8.6,9),section(16,.1,.1)],metal,zAxis,0,PI,detail?24:12,78)
      mesh([section(0,12,13.5),section(2,12,13.5)],brass,zAxis,0,PI,12,44)
      for(const side of sides)oval(pt(side*9.5,2,-4),2.1,5.7,7.1,metal)
      if(head==='crest')oval(pt(0,-3,16),3.5,17.5,9.5,0xb52924,zAxis,13,.063)
      else if(head==='bronze')tube(pt(0,0,14),pt(0,0,20),4.5,.7,bronze,0,88)
    }else if(head==='braids'&&era===1){
      wovenTie(r,p,unit,pt)
    }else if(head==='laurel'||head==='circlet'||head==='braids'){
      const c=head==='laurel'?0x7a8731:head==='braids'?0x993d23:brass
      mesh([section(4,11.2,12),section(7.7,11.4,12.1)],c,zAxis,.015,PI,13,22)
      if(head==='laurel')for(const side of sides){
        for(let i=-1;i<=1;i++)oval(pt(side*10,i*5,7),2,4,3.4,0xa0a238)
      }
      if(head==='circlet')oval(pt(0,12.3,5.5),2.1,1,3,0x2bbcb4)
    }else if(head==='tricorn'||head==='top'){
      const high=head==='top',c=0x28252a
      mesh([section(3,10,11),section(4,high?16:21,high?17:20),
        section(high?5:11,high?16:20,high?17:20),section(high?5:8,11,12),
        section(high?25:15,11.8,12),section(high?26:17,.1,.1)],c,zAxis,0,PI,high?16:6,13)
      mesh([section(7,12.2,12.3),section(10,12.2,12.3)],high?0x673329:brass)
      if(!high)oval(pt(-12,0,11),4,5,5,0xb83626)
    }else if(head==='bonnet'){
      mesh([section(-9,10,7,-5),section(3,12.8,13,-1),section(11,12.5,12.1,-1),
        section(16,8,8),section(17,.1,.1)],linen,zAxis,.066)
      oval(pt(0,10,6),13.8,4.7,2.7,linen)
    }else if(head==='flat'||head==='baseball'||head==='safety'){
      const c=head==='safety'?0xffa71c:head==='flat'?0x5e5248:cloth
      const h=head==='flat'?15.3:17
      mesh([section(2,11.5,12.3),section(5,12.4,13),section(10,11.3,12),
        section(h-1,7.8,8.3),section(h,.1,.1)],c,zAxis,.012,PI,12,head==='safety'?55:4)
      oval(pt(0,head==='flat'?10:13,3.6),10.2,7.2,1.6,c)
      if(head==='safety')oval(pt(0,0,16),2,10,2.2,c)
    }else if(head==='headset'){
      // An open headset leaves the eye free for the eyepiece.
      for(const s of sides){
        const n=[s,0,0]
        oval(pt(s*9.6,-.3,-1),3.82,4.47,2.45,0x263646,n)
        oval(pt(s*11.16,-.3,-1),3.36,3.91,1.8,cloth,n)
        oval(pt(s*12.56,-.3,-1),1.88,2.24,.65,cyan,n)
      }
      const mic=pt(-5.2,10.54,-5.4)
      tube(pt(-10.87,2,-1.9),mic,.55,.46,steel)
      oval(mic,1.38,1.17,.95,0x253446)
    }else if(head==='visor'||head==='optics'){
      if(head==='visor')mesh([section(-10,9,9),section(-4,11.8,12.7),section(6,12.6,13.6),
        section(13,10.8,11.5),section(17,.1,.1)],cloth,zAxis,0,PI,16,47)
      oval(pt(0,8,1.3),12,8,8,0x172f49)
      oval(pt(0,14,2.1),10.2,2.5,1.6,accent)
      for(const side of sides)oval(pt(side*11.7,-1,1),2.1,4.3,5,0x40baca)
    }
  }
  r.orientHead(null)
}

// An analytic two-link chain keeps knees and elbows at a natural distance
// from the planted foot or the hand gripping a tool.
function joint(a,b,length,pole){
  const line=axis(a,b),t=pole[0]*line[0]+pole[1]*line[1]+pole[2]*line[2]
  const v=unit(pole[0]-line[0]*t,pole[1]-line[1]*t,pole[2]-line[2]*t)
  const d2=(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
  const bend=sqrt(max(.8,length*length-d2*.25))
  return add(mix(a,b,.5),v[0]*bend,v[1]*bend,v[2]*bend)
}

// A horizontal patient has a different ground footprint from an upright
// figure. Keep the cot, pillow and linen still while the chest expands.
function patient(r,p,phase){
  const {mesh,oval,tube,shadow}=r
  const e=p.expression
  // The patient rests with closed eyes until another resident reaches the
  // bedside. Speech and breathing are independent, so the pose can hold
  // between lines while the lips and eyelids continue to move.
  const attention=e.speaking||e.listening?1:p.bedside||0
  const modern=p.era>=7, frame=modern?steel:walnut
  const sheet=modern?0xd3e7ee:p.era>1?0xd0b78c:0xac794d
  const blanket=modern?(p.era===9?0x79cee3:0x83a9ae):p.cloth
  const t=sin(phase), h=t*.86
  const board=(a,b,x,y,c)=>mesh([row(a,.1),row(a,x,y),row(b,x,y),row(b,.1)],c,zAxis,0,PI,8,0,true)
  for(const s of sides){
    const x=s*27
    const a=[x,-96,15],b=[x,96,15]
    tube(a,b,3,3,frame)
    shadow(a,b,3.6,3.6)
    for(const j of sides){
      const foot=[x,75*j,1]
      tube(foot,add(foot,0,0,15),3,2.8,frame)
      shadow(foot,add(foot,0,0,15),3,3)
    }
  }
  shadow([0,-65,15],[0,65,15],28,29)
  board([0,0,11],[0,0,17],26,85,sheet)
  oval([0,-64,21],23,20,8,p.linen)
  // Low profile under the blanket, with raised knees, toes and folded edge.
  const torso=[0,-1,0]
  mesh([row([0,80,22],16,5),row([0,74,23],21,10),
    row([0,49,23],21,9),row([0,28,23],23,13),row([0,-5,24],21,12),
    row([0,-22,25+h],19,14.2)],blanket,torso,.037)
  mesh([row([0,-15,25+h],21,14.6),row([0,-23,25+h],20,15.4)],sheet,torso,.015)
  oval([0,-33,26+h],19,22,12.7,p.cloth)
  for(const s of sides){
    const shoulder=[s*17,-41,27+h],elbow=[s*22,-15,26]
    let hand=[s*5,6,38+h*.5]
    if(s===1&&attention){
      // Pivot the wrapped forearm about the planted elbow. Swinging along
      // an arc keeps the wrist clear of the blanket throughout the reach.
      const a=attention*(1.66+.043*t+.035*e.gesture)
      const d=17-13*attention, length=sqrt(29*29-d*d)
      hand=add(elbow,-d,length*cos(.52+a),length*sin(.52+a))
    }
    tube(shoulder,elbow,7,5.4,p.cloth,.034)
    oval(shoulder,6.7,8,7,p.cloth)
    oval(elbow,5.6,5.58,5.8,p.cloth)
    tube(elbow,hand,5.6,3.8,p.skin)
    if(s===1)tube(elbow,mix(elbow,hand,.71),6,5.2,0xece0c9,.016)
    if(s===1&&attention){
      const palm=axis(elbow,hand)
      oval(hand,3.76,3.22,4.82,p.skin,palm)
      if(r.detail){
        oval(add(hand,-2.86,-.66,.64),1.32,1.82,2.55,p.skin,palm)
        for(let i=0;i<4;i++){
          const base=add(hand,(i-1.5)*1.61,-.82,1.2)
          const tip=add(base,.27,-3.45-.38*t,3.41-.5*abs(i-1.5))
          tube(base,tip,.99,.76,p.skin)
        }
      }
    }else if(s===-1&&r.detail){
      // A linen cuff holds the dressing where the healer checks the wrist.
      // Rest the fingertips on the moving blanket rather than inside it.
      tube(mix(elbow,hand,.56),mix(elbow,hand,.89),5.05,4.35,p.linen,.024)
      tube(mix(elbow,hand,.72),mix(elbow,hand,.77),4.99,4.88,0xceb896)
      oval(hand,4.55,4.9,2.75,p.skin)
      const thumb=add(hand,4.82,-1.41,.64+.26*t)
      tube(add(hand,1,-2,0),thumb,1.79,1.22,p.skin)
      oval(thumb,1.2,1.3,1.21,p.skin)
      for(let i=0;i<4;i++){
        const side=(i-1.5)*1.78,reach=4.8-.53*abs(i-1.8)
        const base=add(hand,1.74+.79*side,2.2-.61*side,.64)
        const knuckle=add(base,.38*reach,.51*reach,-.18)
        const tip=add(knuckle,.33*reach,.42*reach,-1.35+.24*t)
        tube(base,knuckle,1.08,.94,p.skin)
        tube(knuckle,tip,.94,.74,p.skin)
        oval(tip,.73,.76,.7,p.skin)
      }
    }else oval(hand,4,6,3.2,p.skin)
    oval([s*10,77,25],5.5,8.5,8,leather)
  }
  tube([0,-43,31],[0,-57,35],5.2,6.5,p.skin)
  const lid=attention*min(.92,e.lid*(e.mood==='hurt'?2.72:e.mood==='tired'?1.72:1))
  const expression={...e,lid,gaze:.21+.47*e.gaze,glance:.19+.57*e.glance}
  const head=[1.2*attention,-65+attention,38+attention*(.95+.19*t)]
  const turn=.075*t+attention*(.16+e.turn*.72)
  const tilt=-1.26+.026*t-attention*(.23-.28*e.pitch)
  face(r,{...p,head:'bandaged',expression},head,turn,tilt,e.speaking?e.open:.06*attention,lid<.08)
}

// A planted work boot has one continuous instep. Keep the toe beside
// the log and carry its contact shadow all the way to the front sole.
function plantedBoot(r,ankle,toe,shoe){
  const upper=[],sole=[],forward=[0,1,0]
  // Forward position, lateral offset, half-width and half-height.
  const sections=[
    [-7.53,0,.07,.34],[-6.45,0,4.52,4.35],[-3.55,0,6.21,5.37],
    [0,0,6.52,5.77],[4.1,-.29,6.07,5.19],[7.6,-1.03,5.54,4.12],
    [11.9,-1.84,5.62,3.66],[16.3,-2,5.44,3.29],[20,-2,3.73,2.38],[21.39,-2,.07,.43]
  ]
  for(const [y,x,w,h] of sections){
    const p=[ankle[0]+x,ankle[1]+y,0]
    upper.push(row(add(p,0,0,h+.21),w,h))
    sole.push(row(add(p,0,0,.87),w*(y>7?.91:.82),.87))
  }
  r.mesh(upper,shoe,forward,0,PI,14)
  r.mesh(sole,0x281910,forward,0,PI,10)
  r.shadow([ankle[0],ankle[1]-2,.2],[toe[0],toe[1]+5.7,.2],5.63,5.44)
}

// Bent legs have explicit, planted contact points. The far shin folds back
// onto the earth. A bracing foot or a second folded leg carries the weight.
function lowBody(r,p,hip,seated,bowing,waist,treating,building){
  const {mesh,tube,oval,shadow}=r
  const {era,cloth,long}=p
  const seat=era>=7?steel:walnut
  if(seated){
    for(const s of sides)for(const j of sides){
      const foot=[s*19,hip[1]+j*14,1],upper=[s*15,hip[1]+j*12,38]
      tube(foot,upper,2.5,3.3,seat)
      shadow(foot,upper,2.5,3.3)
    }
    mesh([row(add(hip,0,0,-16),.1),row(add(hip,0,0,-16),23,18),
      row(add(hip,0,0,-10),23,18),row(add(hip,0,0,-10),.1)],seat,zAxis,0,PI,8,0,true)
    shadow(add(hip,-5,0,-12),add(hip,5,0,-12),18,18)
  }
  const breech=era===8?0x334e6b:breeches[p.id%5]
  const leg=era<5?p.skin:breech
  const shoe=treating&&era>=8?0x263141:leather
  // Keep the near knee clear of the tool path. A long garment drapes
  // over two folded knees, rather than through the basket in the lap.
  const kneeling=p.fieldTask&&(long||p.fieldTask!=='harvest')
  for(const s of sides){
    const folded=!seated&&(bowing||s===1||kneeling)
    const root=add(hip,s*9,0,0)
    const rise=hip[2]-8
    const stride=sqrt(max(1,44*44-rise*rise))
    // The support foot goes beside the beam instead of through its end.
    const knee=folded?[(treating?hip[0]+4:0)+s*13,hip[1]+stride,8]:
      building?[s*29,hip[1]+39,46]:p.fieldTask?[s*32,hip[1]+36,46]:[s*16,hip[1]+43,47]
    const ankle=folded?add(knee,s*1.5,-43,0):building?add(knee,s*12,0,-40):add(knee,p.fieldTask?s*3:0,12,-40)
    const toe=add(ankle,s*2,folded?-11:10,-3)
    shadow(root,knee,10,8);shadow(knee,ankle,7,5);shadow(ankle,toe,6,6)
    if(p.fieldTask||r.close){
      // End the calf inside the cuff. Two independently folded tubes used
      // to intersect halfway down the boot, exposing triangles of skin.
      const dir=axis(ankle,knee),n=r.close?12:r.detail?10:6
      const ring=(t,r,l=1)=>row(mix(ankle,knee,t),r,r,l)
      mesh([row(knee,7),ring(.82,7.49),ring(.46,5.83),ring(.31,5.63)],
        leg,axis(knee,ankle),.025,PI,n)
      const upper=[row(ankle,5.89),ring(.068,6.22),ring(.2,6.28)]
      if(r.close)upper.push(ring(.263,6.87,.87),ring(.28,7.27,1.63),
        ring(.323,7.24,1.58),ring(.34,6.8,.86))
      upper.push(ring(.36,6.81),ring(.382,6.51),ring(.382,4.96,.7))
      mesh(upper,shoe,dir,.013,PI,n)
    }else{
      tube(knee,ankle,7,5.4,leg,.025)
      tube(ankle,mix(ankle,knee,.36),5.89,treating?7.12:6.63,shoe,.016)
    }
    if(building&&!folded&&r.close)plantedBoot(r,ankle,toe,shoe)
    else{
      oval(ankle,5.65,7.6,6.7,shoe)
      oval(toe,5.7,11.5,4.4,shoe)
    }
    if(treating&&era>=8)oval(add(toe,0,0,-2.63),5.7,11.57,1.99,era===8?0xc8d0da:cyan)
    tube(root,knee,10.4,7.5,era<7?cloth:breech,.045)
    oval(knee,8.3,8.7,7.7,era<7?cloth:leg)
    if(long&&!folded)tube(knee,mix(knee,ankle,.62),10,12,cloth,.041)
  }
  if(long&&kneeling){
    const drape=add(hip,0,10,4-hip[2])
    const pleats=r.detail?32:16
    mesh([row(drape,28,29,.65),row(add(drape,0,0,5),28.6,30.1),
      row(add(drape,0,2,14),26.1,26.5),row(add(hip,0,6,-6),21.3,19),row(waist,16.2,13.7)],
      cloth,zAxis,.067,PI,pleats)
    mesh([row(add(drape,0,0,1),28.6,29.56),row(add(drape,0,0,3.1),29,30.06)],p.accent,zAxis,.067,PI,pleats)
  }else if(long&&treating){
    // A broad rounded fold follows both knees under long skirts.
    const edge=add(hip,3.4,17,-hip[2]+5.3)
    mesh([row(edge,30.7,36.5,.75),row(add(edge,0,0,4),31.2,37.4),
      row(add(edge,0,0,12),29.9,35.8),row(add(hip,1,6,-3),23,22),row(waist,16,13.7)],
      cloth,zAxis,.048,PI,r.detail?24:12)
    mesh([row(add(edge,0,0,.4),31.24,37.1),row(add(edge,0,0,2.4),31.52,37.83)],p.linen,zAxis,.041)
  }else if(long){
    const y=hip[1]+(bowing?4:19)
    mesh([row([0,y,7],24,29,.75),row([0,y,11],26,30),
      row([0,y,hip[2]-.5],23,bowing?18:30),row(waist,16,13.7)],cloth,zAxis,.047)
  }
  if(!(long&&treating))oval(hip,19.4,15.2,13.75,era<7?cloth:breech)
}

// Props are anchored to the same coordinates as the hands and ground, so
// each repeated hammer blow lands on the beam and each seedling stays put.
// A standing sower dips the palm into the basket, sweeps it outward and
// clears the rim on the return. Each kernel leaves from that instant's palm.
function castingPalm(phase){
  const sweep=(1-cos(phase))*.5,lift=sin(phase)
  return [-13.4+44*sweep+6*lift,34+15*sweep+3*lift,104+6*sweep+8*lift*lift+4*lift]
}
function castGrain(r,phase){
  for(let i=0;i<10;i++){
    const release=1.36+.069*i,t=(phase-release)/(1.71+.05*sin(i*2.4))
    if(t<0||t>1)continue
    const [x,y,z]=castingPalm(release)
    const seed=[x+t*(17+10*cos(i*2.4)),y+t*(22+8*sin(i*2.4)),z*(1-t*t)+15*t*(1-t)]
    r.oval(seed,1.08,.84,1.39,i%2?0xf5bc47:0xffe4a0,zAxis,6)
  }
}
const grainHeads=[[-10.8,6.2,18.6],[-5.4,5.8,23.7],[.1,6.3,21.3],[5.5,5.9,24.4],[10.9,6.2,19.6]]
const sickleGrip=unit(-6,19,-4.5),stemGrip=unit(0,.27,1)
function fieldTools(r,p,side,grip,reach,phase,task=p.fieldTask){
  const {oval,tube,mesh,shadow}=r
  if(task==='sow'){
    if(side===-1){
      const base=add(grip,12,4,-14)
      // Join each wicker coil to the next. Roll the rim inwards and close
      // the basket under the grain so the far lip is visible from above.
      const coil=(h,k,l)=>row(add(base,0,0,h),k,k*.88,l)
      const basket=[row(base,.01),row(base,9.7,8.7,.8)]
      for(let j=0;j<4;j++){
        const h=j*2.9+2.2,k=11.4+j*.93
        basket.push(coil(h-.72,k+.18,.94),coil(h,k+.6,1.09),coil(h+1.31,k,.76))
      }
      basket.push(coil(13.03,15.11,1.12),coil(13.81,15.71,1.23),
        coil(14.71,15.29,1.27),coil(15.04,14.27,1.18),
        coil(14.53,12.64,.81),coil(13.48,.01,.72))
      mesh(basket,0xbf8043,zAxis,.023,PI,r.close?16:r.detail?12:6)
      oval(add(base,0,0,13.6),13.8,11.9,2.66,0xde9b38)
      if(r.close)for(let i=0;i<24;i++){
        const d=sqrt(i)*2.25
        oval(add(base,d*cos(i*2.4),d*.88*sin(i*2.4),16.28-d*d*.009),1.54,.81,.82,i%2?0xffe4a0:0xf8c058,zAxis,6)
      }
      shadow(base,base,10,10)
    }else for(let i=0;i<10;i++){
      const a=seedFlight(phase,i)
      if(a)oval(a,1.08,.87,1.49,i%2?0xf4bd48:0xffe2a1)
    }
  }else if(task==='tend'&&side===1){
    // The lip rotates with the hand. Water drops from the low edge.
    const angle=.22+1.58*reach,dir=[0,sin(angle),cos(angle)]
    const at=d=>add(grip,-6,dir[1]*d,dir[2]*d)
    mesh([row(at(-10),5),row(at(-7),9),row(at(-1),10.4),row(at(5),8.4),row(at(8),4.5),row(at(12),5.5)],
      p.era<7?0xa64e2e:0x4e8187,dir,.038)
    tube(at(10),at(12),6,6,0xe3a567)
    oval(at(12.1),4.75,4.75,.65,0x3a221c,dir)
    if(reach>.51)for(let i=0;i<8;i++){
      const origin=add(at(12),0,0,-3),t=(phase*1.46+i*.126)%1
      oval(add(origin,(i-3.5)*t*.8,t*6,-origin[2]*t*t),.96,.88,2.1,0x9adbee)
    }
  }else if(task==='bundle'&&side===-1){
    // Hold the sheaf across both palms. The right hand slides in to bind
    // the stems while the left supports their weight as they are lifted.
    const mid=add(grip,10,1,3)
    for(let i=0;i<16;i++){
      const y=sin(i*2.4),z=cos(i*2.4),spread=7+i%4
      const root=add(mid,-24+i%5,spread*y,spread*z-4)
      const stem=add(mid,0,3*y,3*z)
      const head=add(mid,24+4*cos(i*7),spread*y,spread*z+3)
      tube(root,stem,1.1,.92,i%2?0xcca74f:0xbe8536)
      tube(stem,head,.95,.84,0xb88328)
      oval(head,1.96,1.93,6.8,i%2?0xf4c257:0xd9a139,axis(stem,head))
    }
    for(let j=-1;j<=1;j++)tube(add(mid,j*2-1,0,0),add(mid,j*2+1,0,0),5,5,j?0x9d6034:0x683a1c)
    shadow(add(mid,-22,0,0),add(mid,22,0,0),8,9)
  }else if(task==='harvest'){
    if(side===-1){
      // Stems pinch together in the palm, then fan out above it. Vary
      // height and width independently so the ears separate at both 45° views.
      for(let j=0;j<grainHeads.length;j++){
        const i=j-2,head=add(grip,...grainHeads[j]),dir=axis(grip,head)
        const grain=(d,k,l=1)=>row(add(head,dir[0]*d,dir[1]*d,dir[2]*d),k,k*.91,l)
        const root=add(grip,i*.89,-3,-11+sin(j*3.9))
        mesh([row(root,.5),row(add(grip,i*.63,0,0),.44),grain(-4,.32)],
          j%2?0xc58c34:0xb17b32,dir,0,PI,5)
        const ear=[grain(-4.5,.19,.8),grain(-3.18,1,.95)]
        if(r.close)ear.push(grain(-2.62,.82,.77),grain(-1.35,1.15,1.13),grain(-.91,.97,.85))
        ear.push(grain(.36,1.17,1.06))
        if(r.close)ear.push(grain(.87,.91,.81),grain(2.1,.95,1.08))
        ear.push(grain(3.81,.31),grain(5.72,.04,1.13))
        mesh(ear,j%2?0xf6c451:0xe3ab3b,dir,.037,PI,r.close?6:5)
      }
      tube(add(grip,0,-1.82,-6.6),add(grip,0,-1.44,-5.22),2.27,2.21,0x87612f)
    }else{
      const start=add(grip,2,-7,1.5),end=add(grip,-4,12,-3)
      const blade=p.era<2?flint:p.era===2?bronze:steel
      const edge=p.era<2?0xb6aa95:p.era===2?0xeebf81:0xc3d4dc
      tube(start,end,1.72,1.53,walnut)
      if(r.close)tube(mix(start,end,.78),end,1.83,2.02,leather)
      let prev=end,inner=add(end,-1.94,0,1.07)
      for(let j=1;j<=7;j++){
        const t=j*.396,next=add(end,11*cos(t)-11,11*sin(t),t*.43)
        const w=j===7?.3:2.28-j*.17
        tube(mix(prev,next,-.16),next,2.34-j*.17,w,blade,0,p.era<2?0:18)
        if(r.close){
          // The honed edge follows the inside of the hook to its point.
          const rim=add(next,-.89*w*cos(t),-.89*w*sin(t),.49*w)
          mesh([row(mix(inner,rim,-.08),.35),row(rim,j===7?.06:.32)],edge,axis(inner,rim),0,PI,5)
          inner=rim
        }
        prev=next
      }
    }
  }
}
const hammerAngle=contact=>(1-contact)*2.03-.48

function builderHand(r,skin,wrist,hand,side,contact){
  const {oval,mesh}=r
  // Cap the base and pad of each finger. An oblique knuckle can expose
  // the open edge of a tube even when its centre lies inside the palm.
  function digit(points,width){
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],w=width*(1-i*.065)
      const dir=axis(a,b),shift=(p,d)=>add(p,d*dir[0],d*dir[1],d*dir[2])
      const shape=[row(a,w+width*.065),row(b,w)]
      if(i===1)shape.unshift(row(shift(a,-.82*width),.01),row(shift(a,-.5*width),.8*width))
      if(i===points.length-1)shape.push(row(shift(b,.59*w),.79*w),row(shift(b,.97*w),.01))
      else oval(b,w*1.09,w*1.09,w*1.09,skin,dir,8)
      mesh(shape,skin,dir,0,PI,8)
    }
  }
  if(side<0){
    // The heel moves with the arm, the fingertips drape over the kneecap.
    const heel=add(hand,-.62,-1,2.06)
    mesh([row(wrist,3.17),row(heel,2.48),row(mix(wrist,heel,1.26),.05)],skin,axis(wrist,heel),0,PI,11)
    mesh([row(add(heel,0,-2.85,.32),1.65,1.38),row(heel,3.58,2.12),
      row(add(heel,-.38,3.28,.23),3.96,1.72),row(add(heel,-.45,5,-.44),3.39,1.16),
      row(add(heel,-.45,5.55,-.76),.05)],skin,[0,1,0],0,PI,10)
    for(let j=0;j<4;j++){
      const dx=(j-1.5)*1.79,x=hand[0]-1+dx
      const reach=[-.96,.16,.54,-.34][j]
      digit([[x,hand[1]+3,54.34-.08*dx*dx],
        [x+dx*.06,32.89+reach*.37,52.93-.09*dx*dx],
        [x+dx*.12,35.12+reach*.44,50.17-.1*dx*dx],
        [x+dx*.09,36.13,47.94-reach]],j===0?.94:1.035)
    }
    digit([add(heel,2.35,.33,0),add(heel,4.46,1.68,-1.56),add(heel,5.24,4.4,-3.48)],1.37)
    return
  }
  // The four knuckles and opposing thumb share the shaft's moving frame.
  const theta=hammerAngle(contact),c=cos(theta),s=sin(theta)
  const at=(along,x,h)=>add(hand,x,along*c-h*s,along*s+h*c)
  const palm=at(-.35,2.31,.15)
  mesh([row(wrist,3.16),row(palm,2.93),row(mix(wrist,palm,1.18),.05)],skin,axis(wrist,palm),0,PI,11)
  oval(palm,2.15,3.61,4.21,skin,[0,c,s],10)
  for(let j=0;j<4;j++){
    const d=(j-1.5)*1.95
    digit([at(d,1.91,-1.94),at(d-.08,-.48,-2.88),at(d,-2.56,-1.39),
      at(d+.06,-2.81,1.04),at(d-.16,-1.15,2.58)],j===0?.99:1.12)
  }
  digit([at(1.54,2.36,1.83),at(3.52,.69,3.12),at(3.21,-1.66,3.44),
    at(1.75,-3.07,2.41)],1.48)
}

function buildingTimber(r){
  // Continuous ridges along the bark, narrowing to a clean sawn edge.
  r.orientHead([0,48,9])
  r.patch(60,12,1,(u,v,out,k)=>{
    const a=tau*u,x=70*v-35,ny=-cos(a),nz=sin(a)
    const phase=a+.027*sin(.12*x+2*a)+.012*sin(.29*x+5*a)
    const grain=.51*sin(19*phase)+.32*sin(11*phase)+.21*cos(27*phase)
    const radius=9.15+.28*grain*sin(PI*v)
    const light=(.58+.14*nz+.76*max(0,r.incident(0,ny,nz)))*(.98+.36*grain)
    out[k]=x;out[k+1]=ny*radius;out[k+2]=nz*radius
    out[k+3]=119*light;out[k+4]=69*light;out[k+5]=37*light
  })
  r.orientHead(null)
  for(const s of sides){
    const ax=[s,0,0]
    const ring=(d,rad,l)=>row([s*d,48+.067*(9-rad),9-.076*(9-rad)],rad,rad,l)
    r.mesh([ring(34.65,8.76,.54),ring(34.95,9.48,.55),ring(35.24,8.24,.4),
      ring(35.32,8.09,1.17),ring(35.33,7,1.1),ring(35.34,6.77,.78),
      ring(35.35,6.47,1.04),ring(35.36,5.08,1),ring(35.37,4.79,.71),
      ring(35.38,4.54,.97),ring(35.39,3.13,.94),ring(35.4,2.88,.68),
      ring(35.41,2.65,.92),ring(35.42,1.26,.9),ring(35.43,.01,.58)],
      0xbf8952,ax,.014,PI,21)
    r.tube([s*35.4,53.6,15.28],[s*35.47,50.3,10.94],.17,.04,leather)
    r.tube([s*35.4,41,4.52],[s*35.45,43.46,5.89],.13,.04,leather)
  }
}

function earlyHammer(r,tip,tail,head,n,theta,era){
  const h=[0,cos(theta),sin(theta)]
  const at=(d,x=0,y=0)=>add(tip,x,n[1]*d+h[1]*y,n[2]*d+h[2]*y)
  const {mesh}=r
  mesh([row(tail,.01),row(tail,1.98),row(mix(tail,tip,.08),2.08),
    row(mix(tail,tip,.47),1.91),row(tip,2.17)],walnut,h,.028,PI,11)
  // All four tools keep the same grip and striking plane. The metal
  // heads fit over the haft instead of being tied on with hide.
  if(era>=2){
    const cast=era===2
    if(cast){
      mesh([row(at(-8.5),.01),row(at(-8.46),3.99,3.71,1.18),
        row(at(-7.83),4.91,4.52),row(at(-6.9),4.84,4.46),
        row(at(-4.27),3.63,3.54,.8),row(at(-2.5),4.03,3.81),
        row(at(-2.13),4.65,4.37,1.23),row(at(2.23),4.63,4.34),
        row(at(2.65),3.97,3.82,.76),row(at(6.95),3.1,2.86),
        row(at(8.11),2.73,2.34,1.12),row(at(8.5),.01)],head,n,.01,PI,12,32)
    }else{
      // The forged iron poll thins into a transverse peen.
      mesh([row(at(-8.5),.01),row(at(-8.45),3.43,3.11,1.52),
        row(at(-7.94),4.04,3.72,1.34),row(at(-6.08),4.01,3.68),
        row(at(-4.25),3.31,3.26,.8),row(at(-2.56),3.94,3.84),
        row(at(2.56),3.97,3.82,1.15),row(at(6.98),4.25,1.54),
        row(at(8.21),4.16,.94,1.38),row(at(8.5),.01)],head,n,0,PI,8,21,true)
    }
    const collar=d=>at(0,0,d)
    mesh([row(collar(-7.39),2.1),row(collar(-7.28),2.82,2.82,1.31),
      row(collar(-6.58),2.87),row(collar(-6.23),2.51,2.51,.76),
      row(collar(-3.05),3.05)],head,h,0,PI,10,17)
    // Exposed end grain inside the eye.
    const end=cast?4.72:4.11
    mesh([row(collar(3.13),2.23),row(collar(end),2.15),
      row(collar(end+.19),1.88,1.88,1.38),row(collar(end+.21),.01)],
      0x895329,h,.018,PI,10)
    return
  }
  if(era===1){
    // Ground stone with smoothed shoulders and a shallow groove for the ties.
    mesh([row(at(-8.5),.01),row(at(-8.4),3.85,3.43,1.11),
      row(at(-7.62),4.79,4.28),row(at(-5.31),5.42,5.06),
      row(at(-3.08),5.52,5.37),row(at(-1.83),5.09,5.02,.86),
      row(at(1.85),5.11,5.02,.86),row(at(3.07),5.51,5.28),
      row(at(5.58),5.11,4.73),row(at(7.41),3.91,3.72),
      row(at(8.28),2.37,2.05),row(at(8.5),.01)],0x58665d,n,.019,PI,14,14)
  }else mesh([row(at(-8.5),.01),row(at(-8.38,-.2),3.89,3.58,.88),
    row(at(-7.1,.19),5.12,4.7,1.11),row(at(-4.51,-.45,.22),5.8,5.62),
    row(at(-1.42),5.18,5.13,.83),row(at(1.62),5.08,5.1,.81),
    row(at(4.62,.47,-.26),5.75,5.38,1.04),row(at(6.98,.08,.54),4.33,4.62,.95),
    row(at(8.18,-.56,.61),2.61,2.54,1.12),row(at(8.5,-.52),.01)],
    head,n,.074,PI,10,3)
  mesh([row(at(-2.1),5.5),row(at(-1.8),5.79),row(at(1.81),5.77),row(at(2.1),5.5)],
    leather,n,.013,PI,12)
  for(const s of sides){
    const loop=unit(0,n[1]+s*.31*h[1],n[2]+s*.31*h[2])
    const band=d=>add(tip,0,loop[1]*d,loop[2]*d)
    mesh([row(band(-.48),5.75,5.95,.7),row(band(-.27),5.99,6.31),
      row(band(.26),6.03,6.3),row(band(.49),5.73,5.97,.81)],
      s<0?0xb08252:0x916139,loop,.009,PI,14)
  }
  for(let i=0;i<3;i++){
    const d=-8.52+i*.93
    mesh([row(at(0,0,d-.52),2.08),row(at(0,0,d),2.56),row(at(0,0,d+.52),2.16)],
      i===1?0x916139:0xb18551,h,0,PI,10)
  }
}

function taskSite(r,p,action,grip,contact){
  const {mesh,tube,oval,shadow}=r
  if(action==='build'){
    const log=p.era>=8?steel:walnut
    const a=[-35,48,9],b=[35,48,9]
    if(r.close&&p.era<8)buildingTimber(r)
    else{
      tube(a,b,9,9,log,.018)
      for(const s of sides)oval([s*35,48,9],1.1,8.9,9,p.era>=8?iron:0xbf8c5b)
    }
    shadow(a,b,9.5,9.5)
    const theta=hammerAngle(contact)
    const tip=add(grip,0,22*cos(theta),22*sin(theta))
    const tail=mix(grip,tip,-.26)
    shadow(tail,tip,1.97,2.1)
    const head=p.era<2?flint:p.era===2?bronze:steel
    const n=unit(0,-sin(theta),cos(theta))
    const top=add(tip,0,n[1]*7,n[2]*7),base=add(tip,0,-n[1]*7,-n[2]*7)
    if(r.close&&p.era<4)earlyHammer(r,tip,tail,head,n,theta,p.era)
    else{
      tube(tail,tip,1.94,2.15,log)
      tube(top,base,5.7,5.4,head,p.era<2?.066:.014,35)
      oval(top,5.5,5.6,1.5,head,n);oval(base,5.5,5.6,1.5,head,n)
    }
    shadow(top,base,5,5)
  }else if(action==='plant'){
    const root=[4,50,1]
    oval(root,25,13,5,0x654327,zAxis,10,.08)
    for(let i=-1;i<=1;i++){
      const stem=add(root,i*10,i*5,0), bud=add(stem,i*4,1,17+4*i)
      tube(stem,bud,1.65,.86,0x728c2c)
      for(const s of sides){
        const end=add(bud,s*7,2,5)
        oval(mix(bud,end,.5),2.1,3,6,s>0?0x99ae42:0x47682e,axis(bud,end))
      }
      shadow(stem,bud,2.8,3.1)
    }
  }else if(action==='ritual'||action==='eat'){
    const b=[0,grip[1],grip[2]+1],radius=action==='eat'?8:11
    mesh([row(add(b,0,0,-4),4),row(b,radius-2),row(add(b,0,0,3),radius),
      row(add(b,0,0,4),.1,.1,.44)],p.era<2?walnut:p.accent)
    for(let i=-1;i<=1;i++)oval(add(b,i*3,i*2,5-abs(i)),3.4,3.4,3,i===1?0xae3520:0xd6a844)
  }
}

// The observer crop only shows the top 12 cm of the costume. A denser curved
// collar follows the clavicles and the neck muscles down to the same garment.
function collar(r,p,breathe){
  const {id,cloth,skin,era,female,child,linen}=p
  const h=144.37+breathe,fur=era===0
  const neckR=child?4.27:female?4.77:5.36
  const neck=[0,2.2,h]
  r.orientHead(neck)
  r.patch(40,18,1,(u,v,a,l)=>{
    const t=(u-.5)*PI,sa=sin(t),ca=cos(t)
    const width=neckR+1.91*(1-v)**3+.77*v*v
    const x=sa*width,z=-5.13+v*12.6
    const tendon=swell(((abs(x)-1.84-.23*z)/1.19)**2)
    const y=ca*width+.32*tendon
    const shade=(.65+.24*r.incident(sa,ca,.2)+.071*tendon)*
      (1-.58*clamp01((z+.82)/8.23))+.18*swell((x/5)**2+((z-1.2)/2.1)**2)
    a[l]=x;a[l+1]=y;a[l+2]=z
    a[l+3]=(skin>>16)*shade;a[l+4]=((skin>>8)&255)*shade;a[l+5]=(skin&255)*shade
  })
  const pelt=id%3===1?0xc48141:id%3===2?0x854326:0xe4ba82
  const clinician=era===8&&p.job==='healer'&&!child
  const base=fur?pelt:clinician?0xefefdc:era===5&&p.job==='healer'?p.linen:cloth
  const mantle=era===3||era===4
  const hem=fur?blend(pelt,0x422419,.58):clinician?0x247478:mantle?0x80342a:era===9?steel:linen
  const edge=x=>2.31-.24*sqrt(x*x+.3)-.031*(abs(x)-10)**2-.029*x+
    .38*cos(x*.23)-1.91*swell(x*x/32)
  r.patch(95,32,1,(u,v,a,l,i,j)=>{
    const x=u*50-25,theta=x*.058
    const ragged=grain[j*63]/15
    const z=(edge(x)+(fur?.88*(ragged-.5):0))*v-16*(1-v)
    const fold=.47*sin(x*1.13+z*.42)+.29*sin(x*2.26-z*.58)
    const y=(9.85+.43*fold)*cos(theta)-.44*z
    const trim=v>.897-.012*abs(x)/4
    const col=clinician?blend(base,hem,clamp01((v-.837)*8)):trim?hem:fur&&x>5?cloth:base
    const light=.77+.18*r.incident(sin(theta)+fold*.57,cos(theta),.61)+.04*fold+
      (grain[(i*89+j)&16383]-7)*(fur?.014:.007)-.14*swell((x/6)**2+((z+1)/3)**2)
    a[l]=x;a[l+1]=y;a[l+2]=z
    a[l+3]=(col>>16)*light;a[l+4]=((col>>8)&255)*light;a[l+5]=(col&255)*light
  })
  if(clinician)for(const s of sides){
    const curve=[[3.65,-3.6,.98],[6.41,1.86,1.45],[8.34,4.41,1.12],[10.3,8.26,-.64],
      [11.37,10.33,-3.4],[11.64,12.48,-8.12],[10.8,15.02,-14]]
    const hose=0x23485a
    let previous
    for(const [x,y,z] of curve){
      const q=[s*x,y,z]
      if(previous)r.tube(previous,q,1.04,1.04,hose)
      r.oval(q,1.05,1.05,1.05,hose)
      previous=q
    }
  }
  if(fur)for(let i=0;i<88;i++){
    const x=-20+i*.46,t=grain[(i*971+id)&16383]/15
    const z=edge(x),y=9.92*cos(x*.058)-.44*z
    const top=[x,y,z+.16*t],tip=add(top,t-.71,1.02+t,-.73-t*1.94)
    const shade=blend(hem,pelt,t)
    r.tube(top,tip,.14+.11*t,.042,shade)
  }
  r.orientHead(null)
}

// Asleep through most of a breathing cycle, then a brief look around and a
// slow blink. Use pose time alone, including when the simulation is paused.
function infantExpression(p,phase){
  const waking=clamp01((cos(phase)-.48)*2.7)
  const lid=waking*(1-swell(((sin(phase)-.21)/.19)**2))
  const mouth=.08+.28*swell(((sin(phase)+.52)/.21)**2)
  return {...p.expression,lid,inner:.08*waking,outer:.02,smile:.09+.14*waking,
    gaze:-.12+.19*sin(phase*2),glance:.04*cos(phase),open:mouth}
}

function cradle(r,p,phase){
  const {mesh,oval,shadow,tube,detail}=r
  const modern=p.era>=7
  const dye=modern?blend(p.cloth,0x58999c,.37):blend(p.cloth,0xa66d44,.4)
  const linen=blend(p.linen,0xfff2db,.44),wood=modern?0xb18057:0x87512d
  const border=modern?0xeff3e9:0xd5a467
  const ring=(x,y,z)=>row([0,0,z],x,y)
  const count=detail?32:16
  shadow([0,-24,6],[0,24,6],19,19)
  for(const s of sides){
    const a=[s*11,-30,2.3],b=[s*11,30,2.3]
    tube(a,b,2.4,2.4,wood)
    shadow(a,b,2.6,2.6)
  }
  // The flared basket has a low padded rim so the face is visible even
  // from across the village. The mattress sits below both folded hems.
  mesh([ring(.1,.1,3),ring(15,34,3),ring(19.5,42,14),ring(18,40.2,14.4)],wood,zAxis,.012,PI,count)
  for(let i=0;i<3;i++){
    const k=i/3
    mesh([ring(15.79+k*4.5,35.38+k*8,4.2+i*3.6),ring(16.2+k*4.5,36.3+k*8,5.46+i*3.6)],
      modern?0xd8b181:0xb87e47,zAxis,.009,PI,count)
  }
  if(detail&&!modern)for(let j=0;j<24;j++){
    const a=tau*j/24,x=sin(a),y=cos(a)
    tube([15.5*x,34.3*y,3.7],[19.6*x,42*y,13.5],.53,.74,0x9c6840)
  }
  mesh([ring(19.1,41.5,12.6),ring(20.23,42.75,14),ring(19.6,42,15.6),
    ring(17.8,40,15.8),ring(16.92,39.38,13.8)],border,zAxis,.018,PI,count)
  oval([0,0,13],18.3,40.8,4.2,linen,zAxis,count,.017)
  oval([0,-21,17],15.8,18.4,5.4,linen,zAxis,count,.025)
  swaddle(r,p,phase,dye,linen)
}

// The clinical cot has a taller mattress at the visitor's hand level. The
// infant lies near its headboard, with a folded quilt at the foot.
function infantWard(r,p,phase){
  const {mesh,shadow,tube,oval}=r
  const frame=p.era>=7?steel:walnut,linen=0xf3e6d2
  const board=(w,d,z,h,color)=>mesh([row([0,0,z],.1),row([0,0,z],w,d),
    row([0,0,z+h],w,d),row([0,0,z+h],.1)],color,zAxis,0,PI,8,0,true)
  const quilt=p.era>=7?0x78aab8:blend(p.cloth,p.linen,.31)
  shadow([0,-41,17],[0,39,17],24,24)
  board(22,58,15,4.8,frame)
  board(21,57,19,7,linen)
  for(const s of sides){
    tube([s*22,-60,21],[s*22,60,21],2.23,2.23,frame)
    for(const j of sides){
      const foot=[s*20,j*51,1],rail=add(foot,0,0,21)
      tube(foot,rail,2.3,2.65,frame);shadow(foot,rail,2.5,2.5)
    }
  }
  oval([0,-37,30],17.69,17.8,5.6,linen)
  oval([0,27,27],20.4,28,5.5,quilt,zAxis,18,.022)
  tube([-18,12,31],[18,12,31],3.78,3.78,quilt,.024)
  swaddle(r,{...p,head:'bandaged'},phase,quilt,linen,-17,13)
  const lift=.58*sin(phase)
  const elbow=[10,-18,39],wrist=[11,-22,46+lift]
  tube([8,-25,37],elbow,3.5,3.24,linen)
  oval(elbow,3.3,3.26,3.37,linen)
  tube(elbow,wrist,3.3,2.1,linen,.021)
  const palm=add(wrist,-.57,-1.46,1.46)
  oval(palm,2.36,2.57,2.34,p.skin)
  if(r.detail)for(let j=0;j<4;j++)oval(add(palm,(j-1.5)*.88,-1.67,.83),.63,1.33,.85,p.skin)
}

function swaddle(r,p,phase,dye,linen,y0=0,z0=0){
  const {mesh,oval,detail}=r,count=detail?32:16
  const breath=.62*sin(phase*2),kick=.74*swell(((sin(phase)+.89)/.12)**2)
  const chest=23.6+breath,back=[0,-1,0]
  const tuck=(y,z,a,b)=>row([0,y+y0,z+z0],a,b)
  mesh([tuck(33,21,.1,.1),tuck(31,21,6,4),tuck(24,22+kick,10,7.1),
    tuck(13,22,10.7,8),tuck(1,chest,12.4,8.35),tuck(-8,chest,11.7,7),
    tuck(-14,chest,6.7,5.8),tuck(-18,chest,.2,.2)],linen,back,.027,PI,count)
  mesh([tuck(29,21,8.8,5.77),tuck(23,22+kick,10.84,7.85),tuck(12,22.12,11.43,8.58),
    tuck(6,chest,12.38,8.38)],dye,back,.033,PI,count)
  // Two overlapping folds follow the round ribcage, including breathing.
  r.orientHead([0,y0,z0])
  for(const s of sides)r.patch(detail?20:10,detail?10:6,1,(u,v,a,l)=>{
    const k=2*u-1,x=k*11.46,y=9.1-(10.2+s*k*7)*v
    const h=sqrt(1-.85*k*k),rim=swell(((v-.9)/.092)**2)
    const col=v>.84&&v<.95?blend(linen,dye,.48):linen
    const shade=(.69+.29*h-.18*k+.08*rim-.09*v**9)*(s===1?1:.88)
    a[l]=x;a[l+1]=y
    a[l+2]=chest+h*8.52+(s===1?.96:.51)+rim*.45-3.16*k**8
    a[l+3]=(col>>16)*shade;a[l+4]=((col>>8)&255)*shade;a[l+5]=(col&255)*shade
  })
  r.orientHead(null)
  mesh([tuck(12,22.8,11.98,8.78),tuck(8,chest,12.35,8.71)],linen,back,.01,PI,count)
  oval([0,10+y0,chest+z0+8.75],1.68,1.35,.63,dye)
  const e=infantExpression(p,phase)
  const head=[.33*sin(phase),-20+y0,z0+25.1+breath*.22]
  face(r,{...p,expression:e},head,-.15+.085*sin(phase),-1.28+.043*cos(phase),e.open,e.lid<.07)
}

// The child's ankle follows an arc only when lifted. During contact its
// travel must cancel the path displacement, even through the cycle seam.
function childStep(phase,side){
  const t=(phase/tau+(side===1?.75:.25))%1
  return t<.5?1-4*t:cos(t*tau)
}
function toddler(r,p,action,phase){
  const {mesh,oval,tube,shadow,detail}=r
  const walking=action===WALK||action===RUN
  const sitting=action==='rest'||action==='eat'||action==='care'
  const e=p.expression,step=sin(phase),lift=cos(phase),first=p.toddler===1
  const weight=p.walkWeight??1
  const shift=walking?step*2.12*weight:.45*step
  const bodyH=sitting?10:(first?34:37)+(walking?1.8*lift*lift*weight:.34*step)
  const hip=[shift,sitting?-4:0,bodyH],chest=add(hip,-shift*.55,1.65,22)
  const head=add(chest,-.32*shift,2.15,15.8+.37*sin(phase))
  const tunic=blend(p.cloth,p.linen,.22),seam=blend(p.linen,0xffebc9,.39)
  const trouser=blend(p.cloth,0x322a27,.62)
  const shoe=p.era<7?leather:0x324150
  shadow(hip,head,10.8,11.8)
  oval(hip,11.56,9.28,10,trouser)
  for(const s of sides){
    const root=add(hip,5.8*s,0,0)
    const stride=walking?childReach(p.toddler)*(p.walkWeight==null?step*s:childStep(phase,s))*weight:s*1.25
    const heel=walking?max(0,lift*s)*weight:0
    const ankle=[s*(sitting?13:8.9),sitting?19:stride,4+4.4*heel]
    const knee=joint(root,ankle,first?16.2:17.6,[s*.21,1,.2])
    tube(root,knee,5.9,4.6,trouser,.024)
    oval(knee,4.74,4.78,4.83,trouser)
    tube(knee,ankle,4.64,3.41,trouser,.02)
    tube(mix(ankle,knee,.13),mix(ankle,knee,.24),3.95,4.12,seam)
    const toe=add(ankle,s*.56,2.71,-.52-heel)
    oval(toe,3.96,6.34,3.56,shoe)
    if(detail)oval(add(toe,0,0,-2.13),4.06,6.32,1.21,0x32221b)
    shadow(ankle,toe,4.26,5)
  }
  mesh([row(add(hip,0,0,-4),12,10),row(add(hip,0,0,3),12.36,10.7),
    row(add(hip,0,1.6,11),11.23,10.19),row(chest,11.6,8.95),
    row(add(chest,0,0,4),7.74,6.34),row(add(chest,0,0,5),3.98,4.3)],tunic,zAxis,.027)
  tube(chest,head,4.3,4.55,p.skin)
  tube(add(chest,0,0,3.2),add(chest,0,0,5.36),8.46,6.34,seam)
  for(const s of sides){
    const arm=add(chest,s*10,0,-1.42)
    // First steps have a broad stance and raised hands for balance.
    const hand=walking?add(arm,s*(first?11.31:8.4),14-s*step*5*weight,(first?2:-6)+s*lift*4.2*weight):
      sitting?add(hip,s*5,13,7+step):add(arm,s*4.16,7+step*1.74,-18+lift)
    const elbow=joint(arm,hand,12.1,[s*.63,-.91,-1])
    oval(arm,4.55,4.43,4.8,tunic)
    tube(arm,elbow,4.49,3.61,tunic,.023)
    oval(elbow,3.69,3.74,3.72,tunic)
    const wrist=mix(elbow,hand,.81)
    tube(elbow,wrist,3.84,2.95,tunic,.016)
    tube(mix(elbow,hand,.64),wrist,3.43,3.25,seam)
    tube(wrist,hand,2.39,2.48,p.skin)
    oval(hand,2.67,2.23,3.2,p.skin,axis(elbow,hand))
    if(detail)oval(add(hand,-s*1.61,1.44,.36),1.06,1.24,1.4,p.skin)
  }
  const asleep=action==='rest'
  face(r,p,head,.16*step+e.turn,asleep?.18:-.26+.048*lift+e.pitch*.31,
    e.open,asleep||e.lid<.07)
}

function littleBust(r,p,phase){
  const infant=p.infant,e=infant?infantExpression(p,phase):p.expression
  const linen=blend(p.linen,0xfff2db,.44)
  const y=infant?155.7:156.49,hem=infant?linen:blend(p.cloth,p.linen,.22)
  r.oval([0,0,y-19],18.5,10,11.81,hem)
  r.tube([0,0,y-16],[0,0,y-6],4.78,5.62,p.skin)
  for(const s of sides){
    const a=[s*11,2,y-10.8],b=[-s*5,10,y-(infant?18:15)]
    r.tube(a,b,infant?4.42:2.2,infant?3.88:2.47,linen,.023)
    if(infant)r.tube(add(a,0,1.4,-3.3),add(b,0,2,-2.9),.8,1.2,p.cloth)
  }
  face(r,{...p,expression:e},[0,1,y+.3*sin(phase)],-.054+e.turn*.56,-.095+.022*cos(phase),e.open,e.lid<.07)
}

// Ages 3–15. The head stays nearly the same size as the legs lengthen and
// shoulders broaden. The two portrait groups share the in-world collar.
function schoolwear(p){
  const modern=p.era>=7
  const shirt=blend(p.cloth,p.linen,p.junior?.37:.11)
  const trim=blend(p.linen,0xffeed9,.55)
  const pants=blend(p.cloth,modern?0x25395d:0x433126,.78)
  const ribbon=[0x3b7775,0x995331,0x526da2,0xb95d45,0x8a603d][p.id%5]
  return {shirt,trim,pants,ribbon,shoe:modern?0x38465b:leather}
}
function schoolPortrait(r,p,phase){
  const {shirt,trim,ribbon}=schoolwear(p)
  const z=p.junior?156.1:156.77,e=p.expression
  r.mesh([row([0,0,130],22,12),row([0,0,139],18,10.71),row([0,0,144],9,7.15),
    row([0,0,147],4.18,5.23)],shirt,zAxis,.038)
  r.tube([0,1,142],[0,1.83,z-3],4.14,4.29,p.skin)
  for(const s of sides){
    const a=[s*8,1.36,144.17],b=[s*1.21,p.junior?9.31:11.62,140.13]
    r.tube(a,b,p.junior?2.56:1.42,p.junior?2.91:1.65,trim)
  }
  if(p.junior)r.oval([0,12,139.73],1.87,1.22,1.73,ribbon)
  else{
    r.tube([-10.3,4.3,145.51],[-8.2,10.63,139.13],1.93,2.18,ribbon)
    r.tube([-8.2,10.63,139.13],[-5.81,11.73,132.21],2.21,2.35,ribbon)
  }
  face(r,{...p,ribbon},[.1*sin(phase),1.88,z+.27*sin(phase)],-.085+e.turn,
    -.076+e.pitch*.43+.011*cos(phase),e.open,e.lid<.07)
}

// The toy's release and catch coincide with the hands. Its centre follows
// a parabola in flight. Lacing across a contrasting band rotates with it.
function clothBall(r,centre,radius,ribbon,trim,spin){
  const a=[sin(spin)*.62,cos(spin)*.62,.7846]
  const at=k=>add(centre,a[0]*k,a[1]*k,a[2]*k)
  r.oval(centre,radius,radius,radius,ribbon,a,r.detail?17:9,.015)
  r.tube(at(-1.43),at(1.43),radius+.07,radius+.07,trim)
  if(r.detail)for(let i=0;i<7;i++){
    const t=i*tau/7+spin,x=radius*cos(t),y=radius*sin(t)
    const b=add(centre,x*cos(spin)-y*a[2]*sin(spin),-x*sin(spin)-y*a[2]*cos(spin),y*.62)
    r.tube(add(b,-a[0],-a[1],-a[2]),add(b,a[0],a[1],a[2]),.226,.26,walnut)
  }
  r.shadow(at(-1),at(1),radius,radius)
}

// The pupil and the knapper use the same flint model. The chamfered edge
// and the percussion pebble meet at the end of the downstroke. The two
// points returned here are also the targets of the arm solver.
function knap(r,o,k,lift){
  const {mesh,oval,detail}=r
  const at=(x,y,z)=>add(o,x*k,y*k,z*k)
  const core=(x,y,z,w,d,light)=>row(at(x,y,z),w*k,d*k,light)
  const n=detail?9:6
  mesh([core(-2,0,-3,.3,.3),core(-2,.1,-2.28,4.6,3.1),
    core(-1,0,-.6,6.72,4.4),core(-1,0,.31,6.55,4.34,1.1),
    core(-1.36,-.3,1.73,4.68,3.85,.83),core(-2,.6,2.92,2.52,1.76,1.24),
    core(-2,.35,3.14,.1,.1)],0x514f4b,zAxis,.085,PI,n,16)
  if(detail){
    mesh([core(-1,0,-.63,6.76,4.51),core(-1,0,-.22,6.84,4.53),
      core(-1,0,.35,6.63,4.43)],0xbdb6a0,zAxis,.065,PI,n,25)
    for(let i=-1;i<=1;i++){
      const a=at(-2+i*.87,1.31,3.09),b=at(-1+3.23*i,4.37-abs(i)*.7,.28)
      const mid=at(-1.49+2.3*i,3.26-abs(i)*.25,2.18)
      r.tube(a,mid,.09*k,.27*k,0x949084)
      r.tube(mid,b,.27*k,.13*k,0x949084)
    }
  }
  const pebble=at(2.2+2.5*lift,.3,4.59+10.6*lift)
  oval(pebble,3.67*k,3.4*k,3.16*k,0x81634d,zAxis,n,.035)
  return [at(-7.39,-1.71,-.12),add(pebble,3.36*k,-1.62*k,1.14*k)]
}

// Objects are in the seated learner's local coordinates. Lay down the
// contact point before placing a hand or stylus so a change of age or view
// cannot slide the tip off a surface.
function learnByHand(r,p,o,phase,study,ask){
  const {mesh,oval,tube,detail}=r
  const {era,expression:e,skin}=p
  const at=(x,y,z)=>add(o,x,y,z)
  const wave=sin(phase),sweep=sin(phase*2)
  const effort=e.student?study:1
  const lift=.5+.5*cos(2*phase)
  const up=ask+.72*(1-ask)*(1-effort)
  if(era===0){
    if(e.mentorJob==='farmer'){
      // Bend the twig and pinch the ripest berry, keeping it on the stalk.
      const stem=at(-6,0,-1),fork=at(-2,1,4),tip=at(3,1,8+wave)
      tube(add(stem,-3,-1,-2),fork,.75,.54,walnut)
      tube(fork,tip,.61,.34,walnut)
      for(let i=0;i<5;i++){
        const s=i%2?1:-1
        const a=mix(fork,tip,.23*i),b=add(a,s*(6.38-i*.43),2.71,1.8+i*.53)
        if(detail)tube(a,b,.28,.08,0x65712c)
        oval(mix(a,b,.58),1.79,.74,3.14,i%2?0x657830:0x8a993d,axis(a,b))
      }
      for(let i=-1;i<=1;i++){
        const fruit=add(tip,i*2,1.42-i,.5-abs(i))
        oval(fruit,1.64,1.51,1.87,i===1?0xb74630:0x862a1d)
        if(detail)oval(add(fruit,0,0,1.72),.42,.38,.37,leather)
      }
      return [stem,add(tip,4.55+1.88*lift,-2,1.14+ask*4)]
    }
    if(e.mentorJob==='woodcutter'){
      // Slice through a branch with bark, pale sapwood and growth rings.
      const a=at(-1,0,-3.3),b=at(-1,0,2.2)
      tube(a,b,7.48,7.19,0x633b22,.048)
      for(let j=detail?6:0;j>=0;j--){
        const c=add(b,-.94+j*.14,.4,(6-j)*.077)
        const size=detail?1.37+j*.82+(j%2?.24:0):6.4
        mesh([row(c,size,size*.95),row(c,.01)],j%2?0xa86c3d:0xd19c69,zAxis,.041,PI,13)
      }
      const trace=phase*2
      const tip=at(-1+3.21*cos(trace),3.17*sin(trace),2.81+ask*6)
      const hand=add(tip,3.07,-2.72,3.96)
      tube(hand,tip,1.32,.79,skin)
      oval(tip,.84,.8,.82,skin)
      return [at(-8,-1,0),hand]
    }
    if(e.mentorJob==='healer'||e.mentorJob==='priest'){
      // Checking a pulse, or clasping both hands in a short prayer.
      if(e.mentorJob==='priest')return [at(-2.62,-3,7+wave),at(2.62,-3,7+wave)]
      const left=at(1,4.53,2.25),right=at(1.82,-.86,7.65+.37*sweep)
      for(const j of sides){
        const tip=add(left,-3.72+.51*j,-2.8-.76*j,2.27)
        tube(right,tip,1.29,.77,skin)
        oval(tip,.78,.78,.81,skin)
      }
      return [left,right]
    }
    const tap=clamp01((lift-.12)*1.24)
    return knap(r,add(o,-.7,0,1.63+ask*3.1),.99,up*.79+(1-up)*tap)
  }
  if(era===1){
    // A thumb-built vessel. The outer hand supports the belly as the
    // working hand pinches around the lip. The mouth is recessed.
    const pot=(z,x,l=1)=>row(at(0,0,z),x,x*.94,l)
    mesh([pot(-5,.1),pot(-5,4.25),pot(-1.4,6.81),pot(1.38,6.96),
      pot(4.72,5.41),pot(6.32,5.59),pot(6.83,4.59),pot(4.91,4.46,.58),
      pot(1.11,.1,.21)],0xb7613d,zAxis,.019,PI,detail?16:8)
    mesh([pot(5.71,5.68),pot(6.24,5.73),pot(6.6,5.39)],0xe9a05a)
    if(detail)for(let j=0;j<2;j++)
      mesh([pot(.37+j,7.09),pot(.79+j,7.12)],0x783e2e)
    return [at(-7.9,-1,-.31),at(5+.87*wave,-1.6+2.41*sweep,7.4+.47*sweep+ask*5)]
  }

  const clay=era===2,wax=era===3||era===4,scroll=era===5,book=era===6
  const slate=era===7,touch=era>=8
  const panel=(z,d,x,y,color,round=false)=>{
    const a=at(0,0,z-d),b=at(0,0,z)
    mesh([row(a,.01),row(a,x-.42,y-.42),row(at(0,0,z-.26),x,y),
      row(b,x-.23,y-.23),row(b,.01)],color,zAxis,clay?.018:0,PI,round?14:8,0,!round)
  }
  const pen=clay?0x764629:wax?0xd3ae66:slate?0xe7e4d7:touch?cyan:0x573626
  if(clay)panel(0,2.97,10.69,7.18,0xc88051,true)
  else if(scroll||book){
    panel(-.24,book?1.74:.58,10.05,6.51,book?0x784329:0xd69b60)
    panel(0,.71,9.72,6.16,book?0xf1dfb1:0xecc689)
    if(scroll)for(const s of sides){
      tube(at(s*9.51,-6.61,.78),at(s*9.51,6.61,.78),1.26,1.26,0xe6b979)
      oval(at(s*9.51,6.61,.78),1.16,.27,1.16,0x916136)
    }
    if(book)tube(at(0,-6,.1),at(0,6,.1),.29,.29,0xb7834f)
  }else{
    panel(-.16,1.35,10.08,6.5,touch?0x283343:era===3?0x8f5834:walnut)
    panel(0,.58,9.11,5.47,wax?(era===3?0x73422c:0x4d2b1c):slate?0x313e40:0x16506e)
    if(era===4)for(const s of sides)oval(at(-9.47,s*3.1,.21),.72,.91,.72,bronze)
  }
  if(detail){
    if(clay){
      for(let i=0;i<9;i++){
        const x=(i%3)*3-4.93,y=floor(i/3)*2.87-2.89
        tube(at(x,y,.25),at(x+1.02,y+1.01,.22),.53,.08,pen)
      }
    }else if(touch){
      tube(at(-6,-2,.25),at(-1,3,.25),.27,.27,cyan)
      for(let i=0;i<3;i++)oval(at(-6+i*2.5,-2+i*2.5,.36),.93,.93,.26,i===2?0xf6ce58:cyan)
      for(let j=0;j<3;j++)tube(at(1,-3+j*2,.22),at(6-j,-3+j*2,.22),.33,.33,0x83c9ed)
    }else for(let i=0;i<3;i++){
      const y=-2.8+i*2.8
      tube(at(-6.93,y,.15),at(-4.4+i*.32,y,.15),.24,.19,pen)
      tube(at(-3,y,.15),at(-.9,y,.15),.19,.23,pen)
      if(i!==2)tube(at(1.52,y,.15),at(6.08-i*.73,y,.15),.21,.19,pen)
    }
  }
  const left=at(-9.23,-2,-.35)
  if(era===9){
    // A small spatial model above the display, with a rotating satellite.
    const globe=at(-2,1,9+wave)
    oval(globe,4.37,4.37,4.37,0x2698b6)
    const n=unit(.28,.16,.95)
    mesh([row(globe,5.56),row(globe,7.47)],cyan,n,0,PI,18)
    const moon=add(globe,7.1*cos(phase),7.1*wave,-2.1*cos(phase)-1.19*wave)
    oval(moon,1.13,1.13,1.13,0xfee0ae)
    return [left,at(8.37,-1,6+2*wave+ask*4)]
  }
  const x=book?3.83+1.9*wave:2.43+2.8*wave
  const tip=at(x,1.3+1.43*sweep*effort,.24+7.3*ask+.82*(1-effort))
  const end=add(tip,3.92-2.41*ask,-3.73,slate||touch?7.42:12.83)
  if(touch){
    const hand=add(tip,2.52,-2.61,4.19)
    tube(hand,tip,1.25,.76,skin)
    oval(tip,.74,.72,.71,skin)
    return [left,hand]
  }
  tube(tip,end,.34,slate?.93:.62,slate?pen:clay?0xb87e3d:wax?bone:walnut)
  if(scroll)oval(add(end,1.48,-1.86,4.2),1.96,.54,7.85,0xf6eece,axis(tip,end))
  if(detail&&(book||scroll))tube(tip,mix(tip,end,.23),.17,.62,0x483421)
  return [left,add(mix(tip,end,slate?.62:.36),1.43,-1,.12)]
}

function youth(r,p,action,phase,theta){
  const {tube,oval,shadow,mesh,detail}=r
  const {shirt,trim,pants,ribbon,shoe}=schoolwear(p)
  const {junior,years,id,skin,era}=p
  const growth=(years-3)/12
  const walking=action===WALK||action===RUN,running=action===RUN
  const playing=action==='play',learning=action==='learn',listening=action==='listen'
  const eating=action==='eat',resting=action==='rest',ritual=action==='ritual'
  const singing=action==='sing',chat=action==='talk'||action==='social'
  const seated=learning||listening||eating||resting||ritual
  const annoyed=p.expression.mood==='angry'||p.expression.mood==='hurt'
  const e={...p.expression}
  const step=sin(phase),beat=cos(phase),twice=sin(phase*2)
  const cycle=phase/tau
  const flight=clamp01((cycle-.17)/.53)
  const arc=4*flight*(1-flight)
  const release=playing?max(0,-cos((cycle-.435)*tau))**2:0
  const spring=playing?arc*2.56-release*2.37:0
  const weight=p.walkWeight??1
  const shift=walking?step*(2.21+.4*growth)*weight:playing?1.14*twice:.62*step
  const lift=walking?beat*beat*(running?3.21:1.86)*weight:0
  const leg=44.8+40.4*growth
  const rise=seated?11.7+growth*4.1:leg+lift+spring
  const hip=[shift,seated?-6:-1,rise]
  const shoulderH=26.4+14.7*growth,wide=10.8+growth*5.42
  const breath=(.48+growth*.26)*step
  const lean=running?9:walking?3.8:seated?(resting?5.48:2.92):playing?2.05+release*3:1.1
  const pos=(x,y,z)=>add(hip,x-shift*z/shoulderH*.64,y+lean*z/shoulderH,z+breath*z/shoulderH)
  const shoulder=pos(0,0,shoulderH)
  const head=pos(0,2.33,shoulderH+16.9+growth*3.42)
  const neck=add(shoulder,0,1.44,4.4)
  const shirtAxis=axis(hip,neck)
  const boot=p.era>=7?trim:0x281b14
  const sole=2.92+growth*1.03
  const radius=5.59+growth*2.83
  const knees=[]
  shadow(hip,shoulder,wide,wide+1.4)
  shadow(shoulder,head,wide,10)
  oval(hip,wide+1.8,wide*.87,radius+3,pants)
  for(const s of sides){
    // A shorter planted step and a quick flex at the ankle on recovery.
    const stride=walking?(p.walkWeight==null?s*step:childStep(phase,s))*childReach(years)*(running?1.2:1)*weight:s*(2.7+growth)
    const heel=walking?max(0,s*beat)*weight:0
    const root=add(hip,s*wide*.48,0,0)
    const ankle=seated?[-s*2.75,leg*.34+3.2*s,5.1+(s===1?3.2:0)]:
      [s*(wide*.61+2.22),stride,sole+1.65+heel*(6.43+growth*3.4)]
    const knee=seated?[s*(leg*.445),leg*.219,radius+3.3]:joint(root,ankle,leg*.51,[s*.07,1,.17])
    const toe=seated?add(ankle,-s*5.15,1.2,-.28):add(ankle,s*.82,3.11+growth*2,-1.15-heel)
    knees.push(knee)
    tube(root,knee,radius+1.22,radius*.82,pants,.025)
    oval(knee,radius*.83,radius*.85,radius*.84,pants)
    tube(knee,ankle,radius*.81,radius*.56,pants,.019)
    tube(mix(ankle,knee,.1),mix(ankle,knee,.26),radius*.636,radius*.684,junior?trim:ribbon)
    const shoeX=sole*(seated?2.35:1.35),shoeY=sole*(seated?1.35:2.35)
    oval(toe,shoeX,shoeY,sole*1.3,shoe)
    oval(add(toe,0,.13,-sole*.76),shoeX+.12,shoeY+.13,sole*.37,boot)
    shadow(ankle,toe,sole*1.42,sole*1.32)
    shadow(root,knee,radius,radius*.88)
    shadow(knee,ankle,radius*.86,radius*.56)
  }
  // Tunic, round collar and contrasting edging for early childhood. Older
  // pupils wear a short overshirt with a woven satchel strap across it.
  const waist=pos(0,0,shoulderH*.36)
  const hem=add(hip,0,0,seated?-.9:junior?-6:-3)
  mesh([row(hem,wide+3.42,wide+.89),row(add(hem,0,0,3.83),wide+3.22,wide+.79),
    row(waist,wide+.8,wide*.91),row(pos(0,1.02,shoulderH*.71),wide+1.04,wide*.83),
    row(shoulder,wide+.52,wide*.69),row(neck,wide*.55,wide*.54)],
    shirt,shirtAxis,junior?.038:.021)
  mesh([row(add(hem,0,0,1.12),wide+3.88,wide+1.34),
    row(add(hem,0,0,3.24),wide+3.78,wide+1.19)],ribbon,shirtAxis,.023)
  tube(neck,head,4.02+growth,4.49+growth*.61,skin)
  tube(add(neck,0,0,-1.34),add(neck,0,0,1.05),wide*.78,wide*.55,trim)
  if(junior){
    const bead=add(shoulder,0,wide*.73,1.35)
    oval(bead,1.33,1.27,1.41,ribbon)
    if(detail)oval(add(bead,0,.28,-3.56),1.17,1.37,1.16,trim)
  }else{
    const a=add(shoulder,-wide*.72,3,2.84),b=pos(-wide*.26,wide*.92+1.7,shoulderH*.7)
    const d=pos(wide*.52,wide*.88,shoulderH*.33),f=pos(wide+1,6,4)
    const seam=pos(-wide*.58,wide*.66+1.5,shoulderH*.91)
    tube(a,seam,1.78,1.79,ribbon);tube(seam,b,1.79,1.88,ribbon)
    tube(b,d,1.9,1.94,ribbon);tube(d,f,1.96,1.88,ribbon)
    oval(f,5.32,4.62,7.23,leather)
    oval(add(f,0,3.52,1.81),4.62,1.65,3.26,ribbon)
    oval(add(f,.1,4.91,1.41),.92,.91,.89,brass)
  }
  const radiusBall=5.49+growth*1.53
  // Choose the outside hand for an unobstructed toss at any view angle.
  const side=sin(2*theta)>.01?1:sin(2*theta)<-.01?-1:id%2?1:-1
  const ballX=side*(18.93+growth*5),ballY=21.8+growth*5.3
  const ball=add(shoulder,ballX,ballY,
    -5.21-3*release+arc*(32+growth*12))
  const lesson=pos(0,wide+7.3,shoulderH*.42)
  const study=learning?(e.student?e.study:clamp01(.57+.75*step)):0
  const teacherSide=sin(theta)<0?-1:1
  const ask=e.student&&e.speaking?e.gesture:0
  const lessonHands=learning?learnByHand(r,p,lesson,phase,study,ask):null
  const praying=learning&&era===0&&e.mentorJob==='priest'&&!e.speaking&&study>.69
  const wave=(1+beat)*.5
  if(playing){
    e.glance=.42*arc-.23;e.gaze=side*.27
    if(!annoyed)e.smile=.46+.36*arc
  }else if(e.student){
    if(!r.portrait)e.gaze+=teacherSide*.23*(1-study)
  }else if(listening&&e.acting){
    e.glance+=.19
  }else if(chat&&e.acting&&!r.portrait){
    e.gaze+=.26*sin(theta)
  }else if(learning||listening){
    e.gaze=.08*twice;e.glance=.23-.82*study
  }
  const tilt=e.student?-.51+.48*study+e.dip*.58+.013*twice:playing?-.12-arc*.52+release*.12:
    resting?.24:learning||listening?-.29+.5*study+.078*twice:
    singing?-.39+.07*step:ritual?.25+.18*wave:walking?-.24+.05*twice:-.24+.073*beat
  const yaw=e.student?teacherSide*(.17-.24*study)+e.turn*.64:
    playing?side*(.44+.057*arc):chat||singing?e.turn:walking?.062*step:.17*step+e.turn
  face(r,{...p,ribbon,expression:e},head,yaw,tilt+e.pitch*.37,
    playing?.11+.33*arc:e.open,resting||praying||e.lid<.076)
  const armLength=16.22+growth*9.66
  for(const s of sides){
    const upper=add(shoulder,s*wide,walking?s*step*2.14*weight:0,-.92)
    let hand=add(upper,s*6.25,6.34+wave,-armLength*1.68)
    if(playing)hand=s===side?
      add(shoulder,ballX,ballY-1.27,-5.21-radiusBall-3*release+arc*5.5):
      add(upper,s*(7.31+4.3*arc),11.27+5*wave,-armLength*(.76+.35*arc))
    else if(walking)hand=add(upper,s*(junior?5.63:4.96),5.12-s*step*armLength*.74*weight,
      -armLength*(running?1.09:1.83)+3.86*step*step*weight)
    else if(learning)hand=lessonHands[s===1?1:0]
    else if(listening&&s===1)hand=add(head,6,7,-10.1+wave*2.56)
    else if(ritual)hand=add(shoulder,s*3,16,1+3.21*wave)
    else if(eating&&s===1)hand=add(head,1,11,-8-6.69*wave)
    else if(seated)hand=add(knees[s===1?1:0],-s*1.4,1.08,4.4)
    else if(singing){
      const lead=s===(id%2?1:-1)
      hand=lead?add(upper,s*armLength*(.65+.62*e.gesture),14+3.2*step,armLength*(e.gesture-.2)):
        add(shoulder,s*6.3,wide+1.24,-3.7+1.49*beat)
    }else if(chat){
      const accent=e.gesture*(s===(id%2?1:-1)?1:.36)
      hand=e.listening&&s===1?add(shoulder,6,wide+2.4,-4.8+1.8*wave):
        add(upper,s*(6.7-5.62*accent),10+10.6*accent,-armLength*(1.2-1.24*accent))
    }
    const length=hypot(hand[0]-upper[0],hand[1]-upper[1],hand[2]-upper[2])
    if(length>armLength*1.99)hand=mix(upper,hand,armLength*1.99/length)
    const elbow=joint(upper,hand,armLength,[s*.56,-.78,-1])
    const width=4.43+growth*1.95
    const wrist=mix(elbow,hand,.83)
    oval(upper,width*1.2,width*1.18,width*1.18,shirt)
    tube(upper,elbow,width*1.13,width*.86,shirt,.033)
    oval(elbow,width*.89,width*.93,width*.91,shirt)
    tube(elbow,wrist,width*.84,width*.64,junior?shirt:skin,.019)
    const start=junior?.62:.08
    tube(mix(elbow,hand,start),mix(elbow,hand,start+.16),width*.92,width*.86,trim)
    tube(wrist,hand,width*.56,width*.58,skin)
    oval(hand,width*.67,width*.54,width*.8,skin,axis(elbow,hand))
    if(detail)oval(add(hand,-s*width*.45,width*.22,.74),1.24,1.63,1.56,skin)
    shadow(elbow,hand,width*.85,width*.6)
    if(learning&&r.close){
      // Curl fingertips around the front edge, leaving the thumb above.
      const pointing=s===1&&(era===8||era===0&&(e.mentorJob==='woodcutter'||e.mentorJob==='healer'))
      const holding=!pointing&&(s===-1||era<2)
      const cradled=era===0&&e.mentorJob==='farmer'&&s===-1
      for(let j=0;j<3;j++){
        const start=add(hand,-s*width*.14,width*.32,(j-1)*1.21-.24)
        const tip=add(start,-s*((cradled?2.12:holding?3.1:2.1)-.28*abs(j-1)),holding?1.85:.92,.36-j*.32)
        tube(start,tip,.83,.64,skin)
        oval(tip,.68,.68,.63,skin,zAxis,5)
      }
    }
  }
  if(playing)clothBall(r,ball,radiusBall,ribbon,trim,phase*2)
}

// Wrap four bent fingers across the front of the handle. The transverse
// frame follows the swing of the haft so the grip cannot stay behind.
function haftGrip(r,p,hand,side,direction){
  const {tube,oval}=r
  const edge=unit(side,-side*direction[0]*direction[1],-side*direction[0]*direction[2])
  const arc=cross(direction,edge)
  const at=(i,u,v)=>add(hand,
    direction[0]*i+edge[0]*u+arc[0]*v,
    direction[1]*i+edge[1]*u+arc[1]*v,
    direction[2]*i+edge[2]*u+arc[2]*v)
  const c=p.skin
  for(let j=0;j<4;j++){
    const d=(j-1.5)*1.79
    const from=at(d,2.1,1.4),bend=at(d,.16,3.12)
    const end=at(d*.94,-2.32+.12*abs(j-1.5),1.81)
    tube(from,bend,1.12,1.01,c)
    oval(bend,1.02,1.08,1.07,c,zAxis,6)
    tube(bend,end,1,.86,c)
    oval(end,.9,.96,.85,c,zAxis,6)
  }
  tube(at(2,1.88,-.6),at(3.45,-2.3,-1.8),1.64,1.23,c)
  oval(at(3.45,-2.3,-1.8),1.23,1.36,1.23,c)
}

// A folded compress follows the palm. The underside flattens against
// the patient's arm during a dab, then hangs loose over the fingertips.
function compress(r,p,hand,pressure){
  const {mesh,tube,oval,detail}=r
  const linen=p.era<2?0xdac697:p.era<7?0xf6e6c2:0xecf6f7
  const edge=p.era<7?0xbaa283:0xafc6c6
  const pad=add(hand,1.2,3,-4.23+.71*pressure)
  const at=(x,y,z)=>add(pad,x,y,z)
  const width=6.38+pressure*.67,depth=5.39+pressure*.38
  mesh([row(at(0,.3,-1.86),.01),row(at(-.42,.37,-1.83),width-.23,depth-.38),
    row(pad,width,depth),row(at(.22,-.33,1.14),width-.31,depth-.48),
    row(at(.24,-.44,1.38),.01)],linen,unit(-.06,.12*(1-pressure),1),.047,PI,detail?16:8,0,true)
  // The loose corner turns under as the pressure increases.
  const fold=at(width-.4,.8,-1.5)
  const tail=at(width+1.97,2.62,-6.7+4.37*pressure)
  tube(at(width-1.4,.15,.35),fold,1.98,2.12,linen)
  mesh([row(tail,.19,1.38),row(mix(tail,fold,.37),.72,3.57),row(fold,1.18,4.62)],
    linen,zAxis,.09,PI,10,0,false,1.56)
  if(detail){
    tube(at(4.78,depth-.2,.83),at(3.28,-depth+.65,1.16),.75,.52,linen)
    tube(at(-width+.38,depth,-.46),at(width-.64,depth,-.46),.39,.31,edge)
    tube(at(width,-depth+.61,-.46),at(width,depth,-.46),.35,.36,edge)
  }
}

function remedies(r,p,hand,wave){
  const {mesh,tube,oval,detail}=r
  const era=p.era
  // The carrying palm supports the base. Each rim has a recessed interior.
  const at=(x,y,z)=>add(hand,x-1.57,y+3.6,z+2.63)
  const rim=(z,w,l=1)=>row(at(0,0,z),w,w*.97,l)
  if(era<=6){
    const ware=era===0?0x76452a:era===1?0xab5435:era<=4?0xa66832:0xe9dfc6
    const line=era===0?0xc68f58:era===1?0xe2ad61:era<=4?brass:0x316983
    mesh([rim(-1,.1),rim(-1,5.1),rim(1.2,7.37),rim(4.91,9.46),
      rim(6.72,9.98),rim(7.41,9.79),rim(7.38,8.56),
      rim(5.31,7.96,.62),rim(2.12,.1,.31)],ware,zAxis,era<2?.019:0,PI,
      detail?18:9,era>1&&era<5?26:0)
    mesh([rim(5.64,9.81),rim(6.44,10)],line)
    oval(at(0,0,5.56),8.01,7.96,.78,0x474425)
    // Stems dip into the infusion. Leaves bend outwards over the rim.
    const count=detail?6:3
    for(let i=0;i<count;i++){
      const a=2.4*i+.08*wave,length=6.3+(i%3)*1.6
      const base=at(1.12*cos(a),1.1*sin(a),5.74)
      const tip=at(length*cos(a),length*sin(a),12.62+3.1*cos(i*2.69))
      const mid=mix(base,tip,.58)
      const leaf=axis(base,tip)
      const green=i%2?0x698238:0x92a342
      tube(base,mid,.61,.5,0x48552b)
      mesh([row(mix(base,tip,.25),.27),row(mid,2.26,.87),
        row(mix(base,tip,.78),1.62,.57),row(tip,.08)],green,leaf,.018,PI,8)
      if(detail)tube(mid,tip,.23,.09,0xa7b65c)
    }
    if(detail)for(let i=0;i<3;i++){
      const bloom=at(4.3+i*1.27,4.55-i*2.37,9.2+sin(i*1.62))
      tube(at(1.4,1,5.6),bloom,.46,.38,0x536228)
      oval(bloom,1.36,1.52,1.49,i===1?0xffe3a1:0xe2af48)
    }
    return
  }
  // Travel case with rolled gauze and a stoppered bottle. The modern
  // version has a sealed rim and the future version adds a pulse display.
  const strap=era===7?leather:era===8?0x217d81:0x337b9d
  const body=era===7?0x8c4e31:era===8?0xe4eeee:0x254457
  const panel=(z,h,x,y,col)=>mesh([row(at(0,0,z),.1),row(at(0,0,z),x-.6,y-.6),
    row(at(0,0,z+.57),x,y),row(at(0,0,z+h),x,y),row(at(0,0,z+h),.1)],col,zAxis,0,PI,8,8,true)
  panel(-.74,7.56,8.58,10.16,body)
  panel(5.48,1.95,8.79,10.33,strap)
  panel(7.48,.7,7.48,9.19,0x293f42)
  if(era<9){
    for(const s of sides){
      const a=at(s*3.4,2.63,8.06),b=add(a,0,0,4.82+s)
      tube(a,b,3.05,3.08,0xe2ddd2)
      oval(b,3.11,3.04,.55,0xfff8e5)
      oval(add(b,0,0,.36),1.14,1.19,.42,0x826344)
    }
    const bottle=at(1,-4,8.14)
    const amber=era===7?0x974329:0x69b9bf
    tube(bottle,add(bottle,0,0,4.14),2.72,2.67,amber,0,41)
    tube(add(bottle,0,0,4),add(bottle,0,0,6.42),2.72,1.62,amber,0,44)
    oval(add(bottle,0,0,6.64),2,2,1.42,era===7?0xc09054:0xeff9f6)
    tube(add(bottle,0,0,1.21),add(bottle,0,0,3.48),2.83,2.84,0xffebe0)
  }else{
    const line=[0,0,-2.8,4,-1.64,0,0]
    for(let i=1;i<line.length;i++)
      tube(at(line[i-1],(i-4)*2.36,8.73),at(line[i],(i-3)*2.36,8.73),.56,.56,cyan)
    oval(at(-4,6*wave,8.69),.88,.87,.61,cyan)
  }
}

function finger(r,colour,a,b,c,radius=1){
  r.tube(a,b,radius*1.09,radius,colour)
  r.oval(b,radius,radius,radius,colour,zAxis,6)
  r.tube(b,c,radius,radius*.81,colour)
  r.oval(c,radius*.83,radius*.82,radius*.85,colour,zAxis,6)
}

// The rear cup lines up with the turned head, not the torso. Both hands
// ride the same rigid optical axis, from the chest to the observing eye.
function telescope(r,head,turn,tilt,lift,chest){
  const {tube,oval,mesh,detail}=r
  const s=sin(turn),c=cos(turn),a=sin(tilt),b=cos(tilt)
  const eye=add(head,c*3.58+s*(13.4*b-a),-s*3.58+c*(13.4*b-a),-13.4*a-b)
  const origin=mix(chest,eye,lift)
  const angle=tilt*lift+.17*(1-lift)
  const n=[s*cos(angle),c*cos(angle),-sin(angle)]
  const vertical=cross([c,-s,0],n)
  const at=(d,x=0,z=0)=>add(origin,d*n[0]+x*c+z*vertical[0],
    d*n[1]-x*s+z*vertical[1],d*n[2]+z*vertical[2])
  const ring=(d,radius)=>row(at(d),radius)
  const rubber=0x192633,shell=0xe3ebf1
  mesh([ring(0,.1),ring(0,3.45),ring(2.2,3.62),ring(3,2.51),ring(5.4,2.64),
    ring(6.2,4.69),ring(22.2,5.29),ring(23,6.5),ring(29.3,6.67),ring(29.3,.1)],
    rubber,n,0,PI,detail?18:9,15)
  tube(at(10.6),at(21.3),5.08,5.51,shell,0,23)
  tube(at(23.4),at(27.91),6.8,6.89,shell,0,31)
  tube(at(26.37),at(27.28),6.96,6.98,cyan)
  oval(at(29.32),5.64,5.64,.65,0x165481,n,detail?18:9)
  if(detail){
    tube(at(6.4),at(10.46),5.13,5.03,steel,.077,11)
    tube(at(11.5),at(12.5),5.26,5.28,0x27a1b2)
    oval(at(29.88),3.76,3.76,.34,0x112245,n)
    oval(at(30,-2,2.68),1.41,.85,.26,0x8ceaf6,n)
    oval(at(30.21,-.8,1.84),.43,.46,.19,0xe1ffff,n)
    tube(at(13,0,4.7),at(13,0,6.88),1.85,2.02,steel,.07,24)
    oval(at(13,0,6.86),1.96,2.04,.37,cyan,vertical)
  }
  r.shadow(at(0),at(29),3.42,6.32)
  const grips=[at(18,-4.18,-5.21),at(8.62,4.31,-4.09)]
  if(r.close)for(const side of sides){
    const d=side<0?18:8.62
    for(let i=0;i<4;i++){
      const t=d+1.62*(i-1.5)
      finger(r,0x2c4351,at(t,side*5.1,-3.76),at(t,side*6.21,-1.26),
        at(t,side*5.83,1.14-.32*abs(i-1.5)),.98)
    }
    finger(r,0x2c4351,at(d,side*3.2,-5),at(d+1.7,side*.86,-6.22),at(d+2.88,-side*1.42,-5.77),1.32)
  }
  return grips
}

// The monitor rests in one palm. Its controls, moving trace and tapping
// index finger share a plane pitched toward the clinician.
function pulseReader(r,o,phase,skin){
  const {mesh,oval,tube}=r
  const push=swell(((phase-3.31)/1.05)**2)
  const a=.26+.064*cos(phase),s=sin(a),c=cos(a),n=[0,-s,c]
  const at=(x,y,z)=>add(o,x,c*y-s*z,s*y+c*z)
  const panel=(z,x,y)=>row(at(0,0,z),x,y)
  mesh([panel(-3.7,.1,.1),panel(-3.7,12.8,8.1),panel(-2.61,14.2,9.3),
    panel(.28,14.2,9.3),panel(1,13.62,8.68),panel(1,.1,.1)],0x205865,n,0,PI,8,21,true)
  mesh([row(at(-2,0,1.1),10,7.24),row(at(-2,0,1.19),10,7.24),row(at(-2,0,1.19),.01)],
    0x102b36,n,0,PI,8,0,true)
  const control=at(10.66,1,1.33)
  oval(control,1.82,1.82,.61,push>.77?0xffd374:0x8adcd2,n)
  if(r.detail){
    const trace=[[-10.83,0],[-9,0],[-7.8,1.05],[-6.6,0],[-5,-.83],[-3.68,4.59],[-2.18,-3],
      [-1.02,0],[.42,0],[1.83,1.54],[3.43,.13],[5.87,0]]
    const pulse=(phase/PI%1)*(trace.length-1)
    for(let i=1;i<trace.length;i++){
      const start=at(...trace[i-1],1.58),end=at(...trace[i],1.58)
      tube(mix(start,end,-.09),mix(start,end,1.06),.43,.43,i-1>pulse?0x389c8a:0x73ffc1)
      if(i-1<=pulse&&pulse<i)oval(mix(start,end,pulse-i+1),.8,.8,.63,0xe5ffb0,n,6)
    }
    tube(at(-10.5,-5.26,1.6),at(-4,-5.26,1.6),.39,.39,0x64c4dd)
    tube(at(1,-5.26,1.6),at(5.95,-5.26,1.6),.39,.39,0xffb56e)
  }
  const palm=at(-10.2,-1.5,-5.96),press=at(15.67,-3.12,7.34-2.51*push)
  if(r.detail){
    finger(r,skin,add(press,-1.1,1.2,0),at(12.75,.28,7.6-2.6*push),
      at(10.66,1,6.65-4.12*push))
    finger(r,skin,at(-12,-3.87,-4.69),at(-14.42,-4.18,-1.72),at(-13.16,-4.25,1.74),1.42)
    if(r.close){
      for(let j=0;j<4;j++){
        const y=(j-1.5)*1.65
        finger(r,skin,at(-11,y,-5.78),at(-14.22,y,-4.27),at(-14.8,y,.22),.97)
      }
      for(let j=0;j<3;j++)finger(r,skin,add(press,j*1.59,0,0),
        add(press,1.3+j*1.62,2.47,-1),add(press,1.46+j*1.64,1.87,-3.4),.98)
    }
  }
  r.shadow(at(-10,0,-1),at(10,0,-1),7,7)
  return [palm,press]
}

// Check the surroundings between prayers or observations. The first
// step opens the stance, the second gathers it. On the return, reverse
// their order, arriving at the original heading before raising the hands.
function surveyTurn(p,theta,time){
  const priest=p.era===5&&p.job==='priest'
  if(!priest&&!(p.era===9&&p.job==='scholar'))return null
  const e=p.expression
  if(p.child||p.lookUp||e.mentor||e.listening||e.speaking)return null
  const lowered=abs(2*time-1)
  const rest=priest?1-lowered:lowered
  if(rest<=.16)return null
  const bearing=Math.atan2(sin(theta),cos(theta))
  if(abs(bearing)<.92)return null
  const side=abs(bearing)>PI-.01?(p.id%2?1:-1):bearing>0?-1:1
  const arc=side*min(2.44,(abs(bearing)-.92)*1.14)
  const ease=(start,span)=>{
    const k=clamp01((rest-start)/span)
    return k*k*(3-2*k)
  }
  return {side,arc,lead:ease(.16,.36),trail:ease(.53,.36),
    torso:arc*.58*ease(.18,.66),neck:ease(.4,.45),eyes:ease(.33,.4)}
}

function prayerHand(r,wrist,hand,side,skin,rest){
  const angle=.24+rest*.87,s=sin(angle),c=cos(angle)
  const at=(x,y,z)=>add(hand,side*x,y*c+z*s,z*c-y*s)
  r.tube(wrist,hand,3.19,2.73,skin)
  r.oval(hand,2.42,3.34,4.62,skin,[0,s,c])
  if(!r.close)return
  for(let i=0;i<4;i++){
    const y=(i-1.5)*1.63,length=i===0?8.34:i===3?7.58:8.96
    finger(r,skin,at(-.28,y,2.44),at(-.83,y,5.67),at(-1.47,y*.95,length),.93)
  }
  finger(r,skin,at(.18,-2.21,-1.48),at(-.09,-4.11,.96),at(-.97,-3.77,3.61),1.34)
}

function pose(r,p,action,time,theta){
  const phase=time*tau,beat=cos(phase),swing=sin(phase)
  const survey=action===WORK&&r.detail&&!r.portrait?surveyTurn(p,theta,time):null
  r.begin(survey?theta+survey.torso:theta)
  if(action==='hospital')return p.infant?infantWard(r,p,phase):patient(r,p,phase)
  if(r.portrait&&(p.infant||p.toddler))return littleBust(r,p,phase)
  if(r.portrait&&p.years)return schoolPortrait(r,p,phase)
  if(action==='cradle')return cradle(r,p,phase)
  if(p.toddler)return toddler(r,p,action,phase)
  if(p.years&&!adultRig.has(action))return youth(r,p,action,phase,theta)
  const tending=action==='tendBaby'
  const singing=action==='sing',bowing=action==='ritual',eating=action==='eat'
  const visiting=action==='visit',treating=action==='treat'
  const caring=action==='care',seated=action==='rest'||eating||caring||visiting
  const building=action==='build',planting=action==='plant'
  const low=seated||bowing||building||planting||tending||treating
  const couple=action==='love',talk=action==='talk',social=action==='social'
  const eFace=p.expression
  const special=singing||low||couple||social||talk
  if(special)p={...p,tool:'none',head:caring?'bandaged':tending||treating||singing||bowing||couple||
    talk&&['visor','optics','straw','crest','iron','bronze','baseball','safety','tricorn','flat','bonnet','hood','top','beret'].includes(p.head)?'none':p.head}
  const {mesh,oval,tube,shadow,detail}=r
  const {id,skin,linen,cloth,job,child,female,elder,era:e,long,gown,tool,mantle,accent}=p
  const ancient=e<5,fur=e===0,modern=e>=8,suit=e===9
  const working=action===WORK&&!child,run=action===RUN,walking=action===WALK||run
  const chopping=working&&(tool==='flint'||tool==='axe'||tool==='hoe'||tool==='hammer')
  const thrust=working&&tool==='spear'
  const sowing=working&&tool==='seed',reaping=working&&tool==='sickle'
  const monitoring=working&&e===8&&job==='healer'
  const observing=working&&e===9&&job==='scholar'
  const praying=working&&e===5&&job==='priest'
  const weight=p.walkWeight??1
  const sway=walking?sin(phase-.42)*weight:beat
  const reach=(1-beat)*.5
  const raising=observing&&!eFace.mentor&&!p.lookUp?clamp01((reach-.045)*1.44):0
  const sight=raising*raising*(3-2*raising)
  // Lift the gaze briefly as the spine straightens between strokes.
  const tendingField=planting&&p.fieldTask
  const restGaze=tendingField?(1-reach)**2:0
  const contact=building?1-(1-reach)**2:reach
  const span=treating?clamp01((reach-.047)*1.56):0
  const dab=span*span*(3-2*span)
  const pressure=treating?clamp01((reach-.602)*3.45):0
  const down=sowing?.32-.16*reach:reaping?.30+.66*reach:
    chopping?reach:thrust?(1-beat)*.23:working&&tool==='roots' ? .5+.26*beat:0
  // A glance back at home turns the shoulders as well as the neck.
  // Keep the pelvis, gait, hand-held tools and travel direction fixed.
  const joy=p.lookBack||0
  const glance=joy?joy*max(-1.49,min(1.49,.77*Math.atan2(-sin(theta),cos(theta)))):0
  const shoulders=glance*.28
  const breathe=joy?joy*(1.16+.76*p.inhale):walking?0:swing*(r.portrait?.32:talk?.74:1.12)
  const roll=r.portrait?sway*.21:walking?sway*2.7:singing?3.3*sway:sway*(talk?1.7:.72)
  const lean=treating?.34+.265*dab+.039*pressure:
    monitoring?.064+.079*reach+(elder?.08:0):observing?.032-.096*sight:
    praying?.18*(1-reach)+(elder?.083:0):
    tending?.46+.12*reach:bowing ? .13+reach*.97:building ? .24+.39*contact:
    tendingField?p.fieldTask==='sow'?.22+.32*reach:.23+.59*reach:planting ? .43+.5*reach:
    visiting ? .29+.13*reach:seated ? .085+reach*.125:singing ? -.04-.057*swing:couple ? .11+.024*swing:
    talk?(r.portrait?0:.04+eFace.gesture*.033+(elder?.069:0)+eFace.pitch*.25):
      (elder ? .16:0)+(walking ? .08*weight:0)+(run ? .18:0)+down*.52+(working&&job==='healer' ? .24+.14*beat:0)
  const pitch=sin(lean),lift=cos(lean)
  // Knees stay outside the near rail. Lean diagonally across the bedside
  // while keeping the folded cloth aligned with the arm in the cot.
  const hip=[(treating?47.5:0)-roll,low?-12:walking?-.6:-1.2,
    treating?33+3.66*dab:seated?50:tending?32+reach*2:bowing?29+reach*9:low?46-3*contact:91.8-(walking?2.2*cos(phase*2)*weight:0)-down*8-(run?5:0)]
  const leanSide=treating?.223+.183*dab:0
  const leanUp=treating?sqrt(1-leanSide*leanSide):1
  const pos=(x,y,h)=>{
    if(shoulders&&h>22){
      const a=shoulders*clamp01((h-22)/24),c=cos(a),s=sin(a)
      const lateral=x*c+y*s
      y=y*c-x*s
      x=lateral
    }
    return add(hip,x-h*leanSide,h*leanUp*pitch+y*lift,h*leanUp*lift-y*pitch)
  }
  const waist=pos(0,0,15)
  const shoulder=pos(0,0,47+breathe)
  const neck=pos(0,1,54+breathe)
  const head=glance?pos(2.5*sin(glance-shoulders),1+2.5*cos(glance-shoulders),66+breathe):
    pos(0,3.5,(talk?67.1:66)+breathe-(run?3:0))
  if(r.portrait){
    head[2]=157.11+breathe
    collar(r,p,breathe)
    const tilt=-.054+eFace.pitch*.42+.016*beat
    return face(r,p,head,-.073+eFace.turn,tilt,eFace.open,eFace.lid<.08)
  }
  const twist=walking?beat*3.6*weight:talk?2.1*sway+1.3*eFace.gesture:1.4*sway
  const trousers=e===6?linen:e===8?0x324e74:suit?0x22384a:breeches[id%5]
  const sandal=ancient&&e!==3
  const hem=long?(child?30:21):fur?67:ancient||e===6?64:e===5?73:84
  let heel=0
  if(low)lowBody(r,p,hip,seated,bowing||tending||treating,waist,treating,building)
  else for(const side of sides){
    const t=(time+(side===1?0:.5))%1
    const recovery=t>adultContact ? (t-adultContact)/(1-adultContact) : 0
    // Move the planted foot back at path speed. Ease into the resting
    // stance as the walker slows, with both boots level at zero weight.
    const travel=walking?adultReach*weight*(recovery ? -cos(PI*recovery) : 1-2*t/adultContact)+side*4*(1-weight) : side*(chopping||thrust?16:reaping?10:4)
    let raise=walking?sin(PI*recovery)*(run?24:13)*weight:0
    if(side===1)heel=travel
    const hipJoint=add(hip,side*9,side*twist*.67,0)
    const ankle=[side*(walking?11-4*weight:chopping||thrust?16:11),travel,7+raise]
    let heading
    if(survey){
      const step=side===survey.side?survey.lead:survey.trail
      // Subtract torso rotation so a planted foot cannot slide with the
      // shoulders. The unloaded foot rises a few centimetres as it turns.
      const yaw=survey.arc*.42*step-survey.torso,c=cos(yaw),s=sin(yaw)
      heading=[s,c,0]
      raise=4*step*(1-step)*min(5.6,abs(survey.arc)*3)
      ankle[0]=side*11*c+travel*s
      ankle[1]=travel*c-side*11*s
      ankle[2]+=raise
    }
    const knee=joint(hipJoint,ankle,44.6,[side*.135,1,0])
    const toe=heading?add(ankle,side*2.1*heading[1]+11*heading[0],11*heading[1]-side*2.1*heading[0],-3.2-raise*.14):
      add(ankle,side*2.1,11,-3.2-raise*.25)
    shadow(hipJoint,knee,10,7);shadow(knee,ankle,7,5)
    shadow(ankle,toe,6,7)
    if(raise<4)shadow(add(ankle,0,0,-7),add(toe,0,1,-3),6,6)
    const thigh=sandal?skin:trousers
    if(!long){
      // Start the visible thigh inside the hem, rather than allowing its
      // upper rings to pierce the tunic as the knee swings forward.
      const top=e<7?mix(hipJoint,knee,min(.9,max(0,(hipJoint[2]-hem-4)/(hipJoint[2]-knee[2])))):hipJoint
      tube(top,knee,e<7?7.5:10,7,thigh,sandal ? .008:.038)
      oval(knee,7.2,7.1,7.4,thigh)
    }
    if(sandal){
      // Exposed calves, low hide wraps or laced sandals.
      const upper=mix(ankle,knee,long ? .38:1)
      mesh([row(ankle,3.64),row(mix(ankle,upper,.24),4.3),row(mix(ankle,upper,.53),5.87),
        row(mix(ankle,upper,.68),6.12),row(mix(ankle,upper,.87),5.25),row(upper,5.86)],skin,axis(ankle,upper))
      const wrap=mix(ankle,knee,fur ? .35:.13)
      tube(ankle,wrap,5.71,5.91,fur?walnut:leather,.025)
      if(fur)tube(mix(ankle,wrap,.77),wrap,6.09,6.28,leather)
      if(!long&&e>=2)tube(mix(ankle,knee,.3),mix(ankle,knee,.37),5.98,6.26,leather)
    }else if(e>=7){
      const calf=suit?cloth:trousers
      tube(ankle,long?mix(ankle,knee,.38):knee,6.8,7.5,calf,.033,suit?35:0)
      if(suit){
        tube(mix(ankle,knee,.56),mix(ankle,knee,.65),7.8,8,cyan)
        tube(mix(hipJoint,knee,.13),mix(hipJoint,knee,.78),10,8.4,cloth,0,32)
      }
    }else{
      const edge=mix(ankle,knee,long ? .23:.69)
      tube(ankle,edge,5.05,6.8,leather,.046)
      if(!long){
        tube(edge,mix(ankle,knee,.79),7.05,7.8,0x6b3e23,.025)
        tube(mix(ankle,knee,.76),knee,7.5,6.8,trousers,.046)
      }
    }
    const shoe=sandal&&!fur?skin:modern?0x263141:leather
    if(heading){
      oval(ankle,5.2,6.9,7,shoe,heading)
      oval(toe,5.5,4.45,10.6,shoe,heading)
      oval(add(toe,-2*heading[0],-2*heading[1],-3.2),5.82,1.76,12.8,modern?accent:0x231715,heading)
      continue
    }
    oval(ankle,5.2,7,6.9,shoe)
    oval(toe,5.5,10.6,4.45,shoe)
    if(sandal&&!fur)oval(add(toe,0,0,2.4),5.8,3.4,2.7,leather)
    if(detail||modern)oval(add(toe,0,-2,-3.2),5.82,12.8,1.76,modern?accent:0x231715)
  }
  shadow(hip,shoulder,17,22)
  shadow(neck,head,12,p.head==='straw'||p.head==='tricorn'?17:11)
  const apron=(job==='farmer'||job==='healer')&&e>=5&&e<8
  const robe=gown||e===6
  const base=[-roll*.5,walking&&!long?5:walking?-2:0,hem]
  const hemX=long?26:23, hemY=long?(walking?28+abs(heel)*.4:22):walking?26:21
  if(long&&!low)shadow(base,hip,24,17)
  const skirt=[row(base,hemX,hemY,.72),row(add(base,0,0,3.1),hemX+.6,hemY+.6),
    row(mix(base,hip,.32),hemX-1,hemY-1),row(mix(base,hip,.63),20.5,hemY*.75),
    row(hip,18.8,14,.94),row(waist,15.6,11.9,.72)]
  if(!low&&(long||e<7)){
    mesh(skirt,cloth,zAxis,fur ? .087:long ? .064:.036,PI,detail?30:14,0,false,fur?6:0)
    if(female&&apron){
      const apronRows=skirt.map(a=>[a[0],a[1]+1.4,a[2]+(a[2]<50?6:0),a[3],a[4]+1,a[5]])
      mesh(apronRows,linen,zAxis,.035,.74,detail?15:6)
    }
    if(robe||e>=1&&e<=4)mesh([row(add(base,0,0,2),hemX+1.2,hemY+1.2),
      row(add(base,0,0,5),hemX+1.2,hemY+1.2)],accent,zAxis,.065,PI,detail?30:14)
  }else if(!low){
    oval(hip,18,13.5,13,trousers)
  }
  const chest=pos(0,1,37+breathe)
  const coat=e===5&&job==='woodcutter'&&!female?0x653a23:
    e===3&&p.labour?0x5c6261:e===8&&job==='healer'?0xefefdc:cloth
  mesh([row(hip,17.1,13,.83),row(waist,14.9,11,.85),row(pos(0,0,20),15.7,13.3),
    row(pos(0,.2,26),16,12.5,.96),row(chest,female?18.2:19.4,female?14.6:13.5),
    row(shoulder,female?18.5:21,11.9),row(add(neck,0,-.5,-3),11,9,.8),row(neck,7.1,7.2,.76)],
    coat,axis(hip,neck),fur ? .065:.033,PI,undefined,suit?45:e===3?25:0)
  const strap=(p1,p2,c,w)=>tube(p1,p2,w,w,c)
  const torsoAxis=axis(hip,neck)
  if(e!==8){
    mesh([row(pos(0,0,12),17.1,14.9),row(pos(0,0,e<2?15:17),16.8,14.1)],suit?steel:leather,torsoAxis)
    oval(pos(0,14.6,14.5),3.74,1.4,2.4,accent)
    if(e<8){
      oval(pos(-15.3,9.8,9.7),5.5,4.4,6.2,walnut)
      if(detail)oval(pos(-15.3,13.7,10.7),.85,1,1,accent)
    }
  }
  if(fur){
    // Rough hide wraps over one shoulder. Each tassel follows the underlying
    // ribcage instead of floating above it when the hunter leans forward.
    const pelt=id%3===1?0xc48141:id%3===2?0x854326:0xe4ba82
    mesh([row(pos(-6,0,30),18.1,16.6,.7),row(pos(-5,0,36),20.3,17.7),
      row(pos(-5,0,45),21.1,16.7),row(pos(-4,0,51),18.4,14),
      row(pos(-3,0,56),10.1,8.7)],pelt,torsoAxis,.12,PI,detail?30:14,6,false,7.7)
    oval(pos(-18,1,46),10.3,13,10,pelt,zAxis,detail?15:8,.12)
    strap(pos(13,9,49),pos(-13,18,20),leather,1.72)
    if(detail)for(let i=0;i<10;i++){
      const a=(i-4)*.32,dx=18*sin(a)-5,dy=17*cos(a)
      tube(pos(dx,dy,36),pos(dx,dy+1,26-grain[i]*.47),2.3,.6,i%2?pelt:cloth,.07)
    }
    const pendant=pos(0,19.4,34)
    for(const side of sides)strap(pos(side*9,8,52),pendant,bone,1.14)
    tube(pendant,add(pendant,-1,2,-9),3,.26,bone)
  }else if((e===1||e===2)&&job==='farmer'){
    // A cloth wrap leaves both shoulders free to swing. A little cast
    // clasp holds the crossing folds in place on a Bronze Age tunic.
    const binding=e===1?linen:blend(linen,cloth,.29)
    for(const side of sides){
      strap(pos(side*11.1,7.4,50),pos(side*5,14.8,41),binding,2.54)
      strap(pos(side*5,14.8,41),pos(-side*2,15.6,34),binding,2.42)
    }
    const clasp=pos(0,17.1,36.3),normal=axis(pos(0,0,36.3),clasp)
    if(e===2){
      oval(clasp,3.39,3.39,1.37,bronze,normal)
      oval(pos(0,18.4,36.3),1.93,1.93,.91,0x43a699,normal)
    }else tube(pos(-2.32,17.34,36.3),pos(2.32,17.34,36.3),.82,1.12,bone)
  }else if(e===1||e===2){
    // Woven over-tunic or bronze shoulder pieces and a hammered gorget.
    const c=e===1?linen:bronze
    for(const side of sides){
      strap(pos(side*12,10,48),pos(side*6,14,16),c,2.26)
      oval(pos(side*16,1,48),9.6,12.5,6.4,c)
    }
    mesh([row(pos(0,0,44),15.2,15.2),row(pos(0,0,51),11.3,12.4),row(neck,7.5,8.8)],c,torsoAxis,.025,PI,12,50)
    if(e===2)oval(pos(0,14.5,43),3.3,2.4,4.5,0x39a9ac)
  }else if(mantle){
    const c=e===4?accent:id%2===1?0x922f2b:0x435753
    const drape=pos(-4,-9,-11+3*swing)
    mesh([row(drape,24,11,.78),row(pos(-4,-10,1),23,11),row(pos(-3,-11,20),24,10),
      row(pos(-3,-7,40),23,14),row(pos(-1,0,48),23,16),row(pos(0,0,54),10,9)],
      c,torsoAxis,.05,PI,detail?24:12,0,false,-11)
    strap(pos(-16,10,49),pos(11,15,18),c,e===4?5.1:3.6)
    oval(pos(-13,15,46),4.4,2.2,4.3,brass)
    if(e===3&&detail)for(let i=0;i<4;i++)
      mesh([row(pos(0,0,21+i*6),17+i,14.6),row(pos(0,0,22+i*6),17+i,14.6)],iron,torsoAxis,.02)
  }else if(e===5&&job==='priest'){
    for(const side of sides)strap(pos(side*8,9,50),pos(side*6,16,16),linen,2.7)
    strap(pos(0,16,27),pos(0,15.8,39),brass,1.05)
    strap(pos(-4.5,16,35),pos(4.5,16,35),brass,1.05)
  }else if(e===5){
    const collar=pos(0,15.5,37.5)
    for(const side of sides)strap(pos(side*8,6.7,51.3),collar,linen,2.4)
    if(detail)for(let i=0;i<4;i++)oval(pos(0,14.6,21+i*4),.8,1,.8,brass)
    if(!female&&!child)strap(pos(-13,9,48),pos(12,14,15),walnut,1.7)
  }else if(e===6){
    // High linen cravat, contrasting lapels and double rows of brass buttons.
    oval(pos(0,1,53),14,13,5,linen,torsoAxis,16,.088)
    for(const side of sides){
      strap(pos(side*11,10,48),pos(side*3,13.5,17),linen,3.6)
      if(detail)for(let i=0;i<5;i++)oval(pos(side*(6+i),14.2,20+i*6),1.5,1.2,1.4,brass)
    }
  }else if(e===7){
    const bib=p.labour?0x724027:0x272d38
    if(p.labour)mesh([row(pos(0,15,-23),18,6),row(pos(0,13,15),15,5),row(pos(0,12,38),11,4)],bib,torsoAxis,.031)
    for(const side of sides)strap(pos(side*12,8,50),pos(side*9,15,19),bib,2.1)
    if(!p.labour)strap(pos(0,13,49),pos(0,15,26),0x933634,2.7)
  }else if(e===8&&job==='healer'&&!low&&!child){
    // Hang the chestpiece and ear tubes on opposite sides of the neck.
    const hose=0x23485a
    for(const side of sides){
      const top=pos(side*7.43,3,52),curve=pos(side*10.86,9.2,47.3)
      const bend=pos(side*10.87,13.1,41),end=pos(side*9.24,14.44,36.3)
      strap(pos(side*8.3,8.2,50),pos(0,16.7,40.3),0x247478,1.6)
      tube(top,curve,1.14,1.17,hose)
      tube(curve,bend,1.17,1.11,hose)
      tube(bend,end,1.11,1.03,hose)
      if(detail)for(const q of [curve,bend,end])oval(q,1.19,1.19,1.19,hose,zAxis,7)
      if(side===1){
        const disc=pos(6.48,16.43,29.49),n=axis(pos(6.48,0,29.49),disc)
        tube(end,disc,1.13,1.25,hose)
        oval(disc,3.21,3.21,1.52,steel,n)
        oval(pos(6.48,17.66,29.49),2.72,2.72,.64,0xcedeef,n)
        if(detail)oval(pos(6.48,18.1,29.49),1.98,1.98,.48,0x609298,n)
      }else for(const branch of sides){
        const arc=pos(-8.83+branch*3.05,15.84,28.5)
        const ear=pos(-8.83+branch*1.62,15.84,27.39)
        tube(end,arc,.81,.61,steel,0,36)
        tube(arc,ear,.65,.66,steel,0,32)
        oval(ear,.94,.87,1.27,hose)
      }
    }
  }else if(e===8){
    const vest=job==='woodcutter'
    const c=vest?0xfd931b:0x374251
    oval(pos(1,-12,31),15,11,19,c,torsoAxis)
    for(const side of sides)strap(pos(side*14,7,50),pos(side*9,13,19),c,2.7)
    if(vest)mesh([row(pos(0,0,21),17,16),row(pos(0,0,26),17.5,16)],0xffe460,torsoAxis)
    if(job==='healer'){
      strap(pos(5,15,34),pos(5,15,43),0xc93e32,1.42)
      strap(pos(1,15,39),pos(9,15,39),0xc93e32,1.42)
    }
  }else if(suit){
    mesh([row(pos(0,0,41),19,15),row(pos(0,0,49),21,14),row(pos(0,0,54),10,9)],steel,torsoAxis,.016,PI,13,37)
    for(const side of sides){
      tube(pos(side*8,-14,13),pos(side*8,-14,46),5.8,6.2,0x34495e,0,62)
      strap(pos(side*9,-20,24),pos(side*9,-20,42),cyan,1.88)
      strap(pos(side*14,11,45),pos(side*2,17,38),cyan,2.13)
    }
    oval(pos(0,16,34),5.2,2.1,5,0x265373)
    oval(pos(0,18,35),3.3,1.8,3.5,cyan)
  }
  if(r.close){
    const root=add(neck,0,.8,-5),throat=add(head,0,0,-5.8)
    const radius=female?4.88:5.66
    mesh([row(root,7.13,6.76,.77),row(mix(root,throat,.31),radius+.24,radius+.6,.89),
      row(mix(root,throat,.62),radius,radius+.53,.65),row(throat,radius+.38,radius+.83,.34)],
      skin,axis(root,throat))
  }else tube(add(neck,0,0,-5),add(head,0,0,-6),6.7,6.2,skin)
  const looking=!walking&&modern
  const pupilSide=sin(theta)<0?-1:1
  if(eFace.mentor){
    if(!r.portrait)eFace.gaze+=pupilSide*.27*(1-eFace.study)
  }else if(talk&&eFace.acting&&!r.portrait){
    eFace.gaze+=.26*sin(theta)
  }else if(treating){
    eFace.gaze=-.16-.39*dab+.17*eFace.gaze
    eFace.glance=-.82+.21*dab+.31*eFace.glance
    eFace.lid*=.93
    if(eFace.mood==='neutral')eFace.smile+=.21-.085*dab
  }else if(sowing||reaping){
    eFace.gaze=.4*eFace.gaze+(sowing?-.27+.57*reach:-.18+.14*reach)
    eFace.glance=.32*eFace.glance+(sowing?-.76+.44*reach:-.42-.36*reach)
  }else if(observing){
    eFace.gaze=.22*swing*(1-sight)
    eFace.glance=-.38+.53*sight
  }else if(monitoring){
    eFace.gaze=.18*swing+.24*reach-.12
    eFace.glance=-.31-.53*reach
  }else if(tendingField){
    eFace.gaze=.59*eFace.gaze+.18*swing
    eFace.glance=-.64+.61*restGaze+.46*eFace.glance
  }else if(visiting||tending){
    eFace.gaze=(tending?-.3:-.16)+.53*eFace.gaze
    eFace.glance=-.91+.4*eFace.glance
  }
  const tilt=eFace.mentor?-.18+.81*eFace.pitch+.12*eFace.study+.045*down:
    observing?.076-.484*sight+.021*swing:
    praying?.24-.31*reach+.37*eFace.pitch:
    monitoring?-.145+.386*reach+.43*eFace.pitch:
    talk?-.255+eFace.pitch*.83+.026*swing:
    treating?.18+.064*dab+.023*swing+.27*eFace.pitch:
    tending?.19+.12*reach+.21*eFace.pitch:
    visiting?.115+.061*reach+.28*eFace.pitch:
    sowing?.15-.28*reach+.36*eFace.pitch:reaping?.014+.19*reach+.4*eFace.pitch:
    singing?-.34+.07*swing+.77*eFace.pitch:couple?-.135+.045*beat:bowing?lean+.12:
    tendingField?.12+.28*reach-(eFace.speaking?.48:.35)*restGaze+.38*eFace.pitch:
    seated ? .28+.14*reach:building||planting ? .31+pitch*.41:
    (working||looking ? .14:-.18+.10*beat)+pitch*.34+eFace.pitch*.72
  const turn=eFace.mentor?pupilSide*(.18-.24*eFace.study)+.68*eFace.turn:
    observing?.135+.239*swing:monitoring?-.083+.132*swing+.42*eFace.turn:
    talk?eFace.turn+.025*sway:singing?eFace.turn+.061*sway:
    treating?.456-.17*dab+.61*eFace.turn:
    tending?-.21+eFace.turn+.048*beat:
    visiting?-.15+.68*eFace.turn+.04*sway:
    sowing?-.18+.53*reach+.073*swing:reaping?-.15+.1*reach+.063*swing:
    tendingField?eFace.turn+.085*swing-.36*restGaze*sin(theta):
    (walking||couple ? .075:low ? .095:fur ? .33:.23)*sway
  const mouth=social&&!eFace.acting?.45*max(0,sin(phase*3)):eFace.open
  const closed=bowing&&reach>.28||action==='rest'&&reach>.35||eFace.lid<.08
  if(survey){
    // The eyes lead the turn. As the eyepiece drops, the gaze can leave
    // its axis without turning the barrel away from the supporting hand.
    const {arc,neck,eyes}=survey
    const yaw=turn*(1-neck)+arc*.42*neck+.044*neck*swing
    const up=tilt+(-.275+.04*swing-tilt)*neck
    eFace.gaze=eFace.gaze*(1-eyes*.7)+arc*.21*(eyes-neck)+.17*swing*neck
    eFace.glance+=eyes*.39
    face(r,p,head,yaw,up,mouth,closed)
  }else if(joy){
    // Let the chin rise, keeping the eyes on the far side of the turn.
    const yaw=glance+turn*(1-.61*joy)+.42*joy*eFace.turn
    const lift=-.335+.032*beat+.72*eFace.pitch
    eFace.gaze=eFace.gaze*(1-.57*joy)+.13*glance
    eFace.glance+=.085*joy
    face(r,p,head,yaw,tilt+(lift-tilt)*joy,mouth,closed)
  }else if(p.lookUp&&!low&&!couple&&!singing&&!eFace.mentor){
    // Roof inspections track the eaves. Prayer replies face the player.
    const toward=p.atRoof?turn*.4:max(-1.04,min(1.04,Math.atan2(-sin(theta),cos(theta))))
    const weight=p.lookUp*(.92+.06*beat)
    eFace.glance+=.32*weight
    eFace.gaze*=1-.52*weight
    face(r,p,head,turn+(toward-turn)*weight,tilt-(tilt+.38)*weight,mouth,closed)
  }else face(r,p,head,turn,tilt,mouth,closed)

  let shaft,toolEnd
  const instrument=observing?telescope(r,head,turn,tilt,sight,pos(-3,23,29+breathe)):
    monitoring?pulseReader(r,pos(-4,32,26.5+breathe+3*reach),phase,skin):null
  const spear=(tool==='spear'||tool==='staff')&&!run
  const screen=!instrument&&(tool==='phone'||tool==='scanner')
  const handle=tool==='axe'||tool==='hammer'||tool==='flint'||tool==='hoe'
  const studying=working&&(tool==='book'||tool==='tablet'||tool==='scroll')
  const heldTool=tool==='glass'||tool==='drill'
  const stoneHands=working&&tool==='stone'?
    knap(r,pos(-1,31,22+breathe+3.52*(eFace.mentor?eFace.gesture:0)),1.39,clamp01((beat+.81)*.61)):null
  if(working&&tool==='hoe'){
    // The wide edge touches soil while the rear hand pulls back. Solve
    // forward reach from the fixed handle length, even on a bent back.
    shaft=pos(-5,22+5*swing,14+beat)
    const drop=15.4+40*(1-reach)**2-shaft[2]
    toolEnd=add(shaft,5,sqrt(max(0,82*82-25-drop*drop)),drop)
  }else if(chopping){
    const a=-.1+down*(tool==='hammer'?1.72:2.27)
    const length=tool==='hammer'?38:tool==='flint'?47:60
    shaft=pos(-7,25,29+beat*15)
    toolEnd=add(shaft,5,sin(a)*length,cos(a)*length)
  }else if(spear){
    // The shaft passes through the palm. When thrusting it rotates through
    // both grips, otherwise the butt swings clear of the walking foot.
    const a=thrust?1.15+.46*(1-beat):.09+.083*sway
    const grip=thrust?pos(-7,19+down*23,32-12*down):
      pos(-26,16+3*beat,17+3*swing+(working?3+6*beat:0))
    const origin=thrust?55:91
    shaft=add(grip,thrust?-9:0,-sin(a)*origin,-cos(a)*origin)
    toolEnd=add(grip,thrust?11:0,sin(a)*63,cos(a)*63)
  }
  const haft=working&&shaft?axis(shaft,toolEnd):null
  const bunch=reaping?add(pos(-11+6*reach,36+9*reach,22-4*reach),0,3*reach,0):null
  for(const side of sides){
    const arm=shoulders?pos(side*(female?17.4:19.1),-twist*side*(1-.62*joy),46.7+breathe):
      add(shoulder,side*(female?17.4:19.1),-twist*side,-.3)
    let hand=add(hip,side*23,4+side*2,-8)
    if(walking){
      const arc=side*beat*weight
      hand=add(hip,side*(23+weight),5-arc*26,-7+arc*arc*7+1.6*swing*weight)
    }
    if(treating){
      // In bed coordinates the covered forearm lies just past centre.
      // Dip the cloth, lift over the bowl and settle for a short wipe.
      const arc=dab*(1-dab)
      hand=side===-1?[18.66-31.07*dab-1.41*pressure*swing,32.61+23.37*dab+3.34*pressure*swing,
        64.25-20.18*dab+17.4*arc-1.13*pressure]:
        [36.26+1.64*dab,27.83+2.31*swing,48.1-5.24*dab+.62*swing]
    }else if(tending){
      hand=side===1?[10+1.2*swing,43+5*reach,38-5*reach]:[-17.4,27+reach,29]
    }else if(building){
      hand=side===1?[14,17+12*contact,75-41*contact]:[-27,26+2*beat,52]
    }else if(planting){
      hand=fieldHand(p.fieldTask,side,phase)
    }else if(bowing){
      hand=[side*9.7,27+42*reach,61-42*reach]
    }else if(singing){
      const lead=side===(id%2?1:-1)
      hand=lead?add(shoulder,side*(28+22*eFace.gesture),28+6*swing,-15+34*eFace.gesture):
        add(shoulder,side*(5.5+9*reach),16+6*reach,-6.21+4*beat)
    }else if(couple){
      hand=[side*10,34.5,106+2.1*swing]
    }else if(talk){
      const lead=side===(id%2?-1:1)
      if(eFace.speaking){
        const lift=lead?.42+eFace.gesture*.62:.14+.27*eFace.gesture
        hand=pos(side*(22-9*lift+4*beat),8+lift*28+3*swing,-7+lift*(46+5*beat))
      }else if(eFace.listening&&lead&&(id%3===0||eFace.mood==='thinking')){
        const thinking=eFace.ponder||0
        hand=pos(side*(6+2.1*swing),17+beat-3.24*thinking,43+11.3*thinking+1.6*reach)
      }else hand=pos(side*23,9+4*beat,-7+4*reach)
    }else if(visiting){
      hand=side===1?[26+1.2*swing,46+1.6*reach,64-1.8*reach+eFace.gesture]:[-16,31,54]
    }else if(caring){
      hand=side===1?[6,11,61+5*swing]:[-13,18,59]
    }else if(seated){
      hand=eating?[side*7,22-14*reach,76+23*reach]:
        side===-1?[-16,31,54]:[14,25+4*beat,55+3*reach]
    }else if(social){
      hand=pos(side*19,21+side*12*beat,10+15*reach+side*8*beat)
    }else if(run)hand=add(head,side*11,7,-4+side*4*beat)
    else if(instrument)hand=instrument[side===1?1:0]
    else if(spear&&(side===-1||thrust))hand=mix(shaft,toolEnd,thrust?(side===1 ? .645:.46):.59)
    else if(chopping)hand=mix(shaft,toolEnd,side===1?(tool==='hoe'?.14:.23):0)
    else if(sowing)hand=side===-1?[-26,30+1.1*swing,101-2*reach]:castingPalm(phase)
    else if(reaping){
      // Draw the inside of the hook across the stems below the thumb,
      // then lift the bunch while withdrawing the blade away from it.
      hand=side===-1?bunch:add(bunch,29-13.85*reach+9*swing,-16-9.8*reach+4*swing,-10+2.5*reach)
    }else if(tool==='seed'&&side===-1)hand=[-28,29+2*beat,99+1.6*swing]
    else if(tool==='sickle'&&side===1)hand=pos(28,16+4*beat,-5+3*swing)
    else if(tool==='pot')hand=pos(side*11,28,17+breathe+2*beat*side)
    else if(stoneHands)hand=stoneHands[side===1?1:0]
    else if(studying)hand=pos(side*12,29,27+breathe+2*swing)
    else if(screen&&!walking&&(side===-1||working)){
      hand=side===-1?pos(-8,27,29+4*beat):pos(6+4*swing,26,31+2*beat)
    }else if(heldTool&&working){
      const high=tool==='glass'
      hand=pos(side*6,(high?23:36)+6*swing,(high?55:24)+beat*3)
    }
    else if(working){
      if(job==='priest')hand=praying?pos(side*2.23,21.8+3.2*reach,28+14*(1-reach)):pos(side*11,25,35+7*beat)
      if(job==='healer')hand=pos(side*10,26,12+side*beat*9)
    }else if(!walking&&!child&&e<=1&&side===1){
      const reach=max(0,beat)
      hand=pos(23-9*reach,7+15*reach,-6+38*reach)
    }else if(!walking)hand[1]+=3*swing
    // Resolve the elbow around a reachable target. Without the limit, a tool
    // or a distant companion could pull the forearm past its full extension.
    const reachLength=hypot(hand[0]-arm[0],hand[1]-arm[1],hand[2]-arm[2])
    if(reachLength>59.8)hand=mix(arm,hand,59.8/reachLength)
    // The normal backswing pole nearly aligns with the raised eyepiece.
    // Keep the supporting elbow forward and the focusing elbow tucked.
    const pole=observing?[side===1?.53:-.82,.25,-1]:[side*(singing ? .78:.42),singing?-.3:-.84,-1]
    const elbow=joint(arm,hand,30,pole)
    shadow(arm,elbow,7,6);shadow(elbow,hand,5,4)
    const sleeve=fur?skin:treating&&e===1?linen:treating&&e===2?bronze:robe||ancient||modern?coat:linen
    const short=ancient&&e!==3||e===8
    oval(arm,suit?9.4:7.1,suit?10:7.6,suit?9:7.4,sleeve,zAxis,detail?12:8,fur ? .018:.05)
    if(short){
      mesh([row(arm,6.79),row(mix(arm,elbow,.24),6.83),row(mix(arm,elbow,.52),6.41),
        row(mix(arm,elbow,.79),5.18),row(elbow,4.43)],skin,axis(arm,elbow))
    }else tube(arm,elbow,7.02,5.2,sleeve,.047)
    if(short&&!fur){
      if(job==='farmer'&&(e===1||e===2)){
        const hem=mix(arm,elbow,.44),along=axis(arm,elbow)
        mesh([row(arm,7.02),row(mix(arm,elbow,.25),7.45),row(hem,7.15),row(hem,5.5)],
          sleeve,along,.035)
        if(detail)tube(mix(arm,elbow,.372),hem,7.54,7.4,e===1?linen:accent,.02)
      }else if(e===8&&job==='healer'&&!low&&!child){
        const seam=mix(arm,elbow,.41)
        mesh([row(mix(arm,elbow,-.19),.08),row(mix(arm,elbow,-.09),6.67),
          row(arm,7.44),row(mix(arm,elbow,.27),7.54),row(seam,7.52)],sleeve,axis(arm,elbow),.021)
        tube(mix(arm,elbow,.395),mix(arm,elbow,.45),7.65,7.56,0x247478)
      }else tube(arm,mix(arm,elbow,.44),7.8,8.1,sleeve,.032)
    }
    oval(elbow,5.4,5.5,5.6,short?skin:suit?steel:sleeve)
    const wrist=mix(elbow,hand,.83),cuff=mix(elbow,hand,.3)
    if(short){
      mesh([row(elbow,4.65),row(mix(elbow,hand,.2),5.2),row(cuff,5.09),
        row(mix(elbow,hand,.63),3.79),row(wrist,3.18)],skin,axis(elbow,hand))
    }else{
      tube(elbow,cuff,6.3,6.7,sleeve,.055)
      tube(cuff,wrist,5.2,3.25,suit||robe||e===5&&job==='healer'?sleeve:skin,.018)
    }
    if(robe||ancient||suit){
      tube(mix(elbow,hand,.68),wrist,4.58,4.25,fur?leather:accent,0,suit?38:7)
      if((tendingField||building)&&r.close)oval(wrist,4.25,4.25,.89,fur?leather:accent,axis(elbow,hand))
    }
    if(caring&&side===1)tube(mix(elbow,hand,.29),wrist,5.73,4.68,0xf5ead6,.04)
    const glove=treating&&e>=8?0x97d6da:suit?0x2c4351:skin
    if(praying){
      prayerHand(r,wrist,hand,side,skin,reach)
      continue
    }
    if(building&&r.close){
      builderHand(r,glove,wrist,hand,side,contact)
      if(side===1)taskSite(r,p,action,hand,contact)
      continue
    }
    const palm=axis(wrist,hand)
    tube(wrist,hand,3.17,3.45,glove)
    oval(hand,3.75,2.82,4.54,glove,palm)
    if(instrument)continue
    if(detail){
      if(haft&&r.close&&(chopping||thrust||side===-1))haftGrip(r,p,hand,side,haft)
      else if(r.close&&!run&&tool==='sickle'&&(side===1||reaping))
        haftGrip(r,p,hand,side,side===1?sickleGrip:stemGrip)
      else oval(add(hand,-side*2.6,2,1),1.37,1.49,2.75,glove)
      if(r.close&&(stoneHands||tool==='pot'&&working)){
        const palmStone=stoneHands&&side===1
        for(let j=-1;j<=1;j++){
          const start=add(hand,-side*.78,1.97,j*1.58)
          const bend=add(start,-side*2.74,1.88,palmStone?.84:-.27)
          const tip=add(bend,-side*(palmStone?2.15:1.16),-.13,palmStone?.59:.72)
          tube(start,bend,1.14,1.04,skin)
          tube(bend,tip,1.04,.84,skin)
          oval(tip,.9,.91,.9,skin,zAxis,6)
        }
      }
      if(r.close&&(tendingField||!run&&tool==='seed'&&(sowing||side===-1))){
        const scatter=p.fieldTask==='sow'&&side===1
        const release=sowing&&side===1?clamp01((phase-1.22)*1.74)*clamp01((5.5-phase)*.7):
          scatter?clamp01((reach-.25)*1.78):0
        // Curl four fingers around the wicker rim, stalks or tool. Uncurl
        // the throwing hand over the furrow when the seeds leave it.
        for(let j=0;j<4;j++){
          const across=(j-1.5)*1.57
          const root=add(hand,across,1.64,-1.13)
          const bend=add(root,-side*1.54+release*across*.39,1.33+release*1.22,-1.97)
          const tip=add(bend,-side*(1.69-release*1.32),-.36+2.24*release,-.79-release*1.17)
          tube(root,bend,1.12,.98,glove)
          tube(bend,tip,.99,.83,glove)
          oval(tip,.84,.85,.84,glove,zAxis,6)
        }
      }else if(singing||social||bowing||couple||talk||(tending||visiting)&&side===1){
        const edge=unit(-palm[1],palm[0],0)
        for(let j=0;j<4;j++){
          const f=(j-1.5)*1.6, l=(j===0||j===3?5.6:6.55)
          const base=add(hand,edge[0]*f,edge[1]*f,0)
          tube(base,add(base,l*palm[0],l*palm[1],l*palm[2]),1.05,.71,glove)
        }
      }
    }
    if(treating){
      if(side===-1)compress(r,p,hand,pressure)
      else remedies(r,p,hand,swing)
      if(side===1&&detail){
        const tip=e<7?add(hand,6.54,2.73,7.11):add(hand,7.71,-1.41,6.24)
        tube(add(hand,1.62,0,.1),tip,1.88,1.37,glove)
        oval(tip,1.47,1.42,1.8,glove)
      }
      if(detail)for(let j=0;j<4;j++){
        const across=(j-1.5)*1.64
        const start=add(hand,across,1.29,side*.52)
        const bend=add(start,.32,2.81,-.27)
        const end=add(bend,side===1?-.46:.42,1.99-.29*abs(across),side===1?1.3:-1.33)
        tube(start,bend,1.12,.96,glove)
        tube(bend,end,.96,.82,glove)
        oval(end,.85,.87,.85,glove,zAxis,6)
      }
      continue
    }
    if(special){
      if(planting&&p.fieldTask)fieldTools(r,p,side,hand,contact,phase)
      else if(side===1)taskSite(r,p,action,hand,contact)
      continue
    }
    if(chopping||child||run||spear)continue
    if(tool==='seed'){
      if(side===-1)fieldTools(r,p,side,hand,reach,phase,'sow')
      else if(sowing)castGrain(r,phase)
      continue
    }
    if(tool==='sickle'){
      if(side===1||reaping)fieldTools(r,p,side,hand,reach,phase,'harvest')
      continue
    }
    if(side===-1&&handle){
      shaft=add(hand,0,-16,5)
      toolEnd=add(hand,0,tool==='hammer'?21:34,-13)
    }
    if(side===1&&tool==='basket'){
      const basket=add(hand,1,0,-15)
      mesh([row(add(basket,0,0,-7),8,11),row(add(basket,0,0,6),10,13),
        row(add(basket,0,0,7),9.8,12.8),row(add(basket,0,0,8),.3,.5,.32)],0xb77638,zAxis,.038)
      for(const sign of sides){
        strap(add(basket,0,sign*11,6),add(hand,1,0,1),walnut,1.12)
        oval(add(basket,sign*5,2,7),4.2,4.4,5.8,0x627331)
        oval(add(basket,sign*3,-5,7),3.25,3.4,3.4,0xbf492a)
      }
    }
    if(side===1&&tool==='roots'){
      for(let i=-1;i<=1;i++){
        const tip=add(hand,7*i,9,19-3*i)
        tube(hand,tip,1.4,.5,0x405124)
        oval(tip,3,3.5,5,i===0?0xbd3b1f:0x839439)
      }
    }
    if(tool==='stone'&&!working&&side===-1){
      oval(add(hand,-side*3,2,1),5.7,4.3,6.8,flint,zAxis,7,.105)
    }
    if(side===-1&&tool==='pot'){
      const o=pos(0,28,18+breathe)
      mesh([row(add(o,0,0,-11),6),row(add(o,0,0,-7),10),row(o,11),
        row(add(o,0,0,7),7),row(add(o,0,0,11),6),row(add(o,0,0,13),7.5),
        row(add(o,0,0,13),.2,.2,.17)],0xb76038)
      mesh([row(o,11.2),row(add(o,0,0,2.8),10)],bone)
    }
    if(side===-1&&tool==='scroll'){
      const a=add(hand,0,-9,-3),b=add(hand,1,14,5)
      tube(a,b,3.2,3.2,bone)
      tube(mix(a,b,.67),mix(a,b,.8),3.6,3.6,0x973520)
    }
    if(side===-1&&tool==='case'){
      const a=add(hand,0,0,-24),b=add(hand,0,0,-6)
      strap(hand,b,steel,1.6)
      mesh([row(a,.1),row(a,6,14),row(b,6,14),row(b,.1)],e===8?0x335871:walnut,zAxis,0,PI,8,0,true)
    }
    if(side===-1&&heldTool){
      const a=add(hand,0,-4,6),b=add(hand,0,tool==='glass'?24:11,5)
      tube(a,b,3.8,5.8,tool==='glass'?brass:0xffa91e,0,32)
      tube(b,add(b,0,tool==='glass'?3:10,0),3,tool==='glass'?5.9:1.2,steel)
    }
    if(side===-1&&screen){
      const a=add(hand,2,1,3),b=add(a,0,-.6,1),c=add(b,0,-.5,.7)
      const n=unit(0,-.6,1),x=suit?10:5,y=suit?12:8
      mesh([row(a,.01),row(a,x,y),row(b,x,y),row(b,.01)],steel,n,0,PI,8,0,true)
      mesh([row(b,x-1,y-1),row(c,x-1,y-1),row(c,.01)],suit?cyan:0x56cbf3,n,0,PI,8,37,true)
      if(suit&&working){
        const orb=add(c,0,1,17+swing*5)
        oval(orb,6,6,6,0x1dccef)
        oval(add(orb,0,0,1),9,8,1,0x8cffff)
      }
    }
    if((tool==='book'||tool==='tablet')&&(side===-1||working)){
      const a=working?add(hand,-side*5,0,1):add(hand,-5,1,0)
      const n=working?unit(-side*.25,-.32,1):unit(-1,.4,0)
      const b=add(a,3*n[0],3*n[1],3*n[2]),c=add(b,n[0],n[1],n[2])
      mesh([row(a,.1),row(a,8,10),row(b,8,10),row(b,.01)],walnut,n,0,PI,8,0,true)
      mesh([row(b,7,9.4),row(c,6.9,9.4),row(c,.01)],tool==='tablet'?0xb87345:linen,n,0,PI,8,0,true)
    }
  }
  if(shaft){
    const tip=haft?add(shaft,-6*haft[0],-6*haft[1],-6*haft[2]):add(shaft,0,0,-6)
    tube(tip,toolEnd,2.16,1.98,walnut)
    shadow(tip,toolEnd,1.7,1.8)
    const metal=e===2||e===4?bronze:e<2?flint:iron
    if(tool==='staff'){
      const crossbar=add(toolEnd,0,0,-6)
      for(const sign of sides){
        const tine=add(toolEnd,sign*8,0,5)
        tube(crossbar,tine,2.2,.9,bone)
        tube(tine,add(tine,sign*1.4,1,6),1.36,.16,bone)
      }
      tube(mix(shaft,toolEnd,.9),toolEnd,3.1,3.6,0xb9371d,.088)
      return
    }
    if(spear){
      const tail=mix(shaft,toolEnd,.92),point=mix(shaft,toolEnd,1.09)
      tube(tail,toolEnd,2.8,2.7,fur?bone:leather,.085)
      const n=axis(shaft,toolEnd)
      mesh([row(toolEnd,1),row(mix(toolEnd,point,.26),4.8,2),row(point,.05)],metal,n,.025,PI,6,50)
      shadow(toolEnd,point,3.6,.5)
      return
    }
    if(tool==='flint'){
      if(haft){
        // The ground edge sweeps along the cutting arc. Bind a tapered
        // stone across the end of the forked wooden handle.
        const normal=unit(0,haft[2],-haft[1])
        const at=(v,h)=>add(toolEnd,h*haft[0],v*normal[1]+h*haft[1],v*normal[2]+h*haft[2])
        const blade=(v,x,y,l=1)=>row(at(v,0),x,y,l)
        mesh([blade(-5,.17,.25),blade(-4,2.63,3.34),blade(1.68,3.08,4.71),
          blade(6.71,2.18,5.34),blade(9.26,.76,5.71)],0x524d46,normal,.042,PI,8,17)
        mesh([blade(9.25,.81,5.71),blade(10.79,.12,5.57)],0xb0aa98,normal,.015,PI,8,29)
        tube(at(0,-9.43),at(0,4.82),2.51,3.16,0x694126)
        tube(at(0,-8.2),at(0,-4),2.93,3.14,0xc59b64)
        if(detail)for(const s of sides)for(const v of sides){
          const a=add(at(v*1.47,-5.6),s*2.32,0,0),b=add(at(-v*2,3.66),s*2.53,0,0)
          tube(a,b,.55,.58,0xd4b57d)
        }
        shadow(at(-5,0),at(10,0),3,3.2)
        return
      }
      oval(toolEnd,5.6,5.3,8,flint,zAxis,8,.112)
      tube(mix(shaft,toolEnd,.82),toolEnd,2.5,3.85,bone,.05)
      return
    }
    if(tool==='hammer'){
      tube(add(toolEnd,-8,0,0),add(toolEnd,9,0,0),5,4.9,e===2?bronze:steel,0,37)
      return
    }
    const end=tool==='axe'?add(toolEnd,-8,1,-5):add(toolEnd,0,-4,-14)
    const n=axis(toolEnd,end),a=add(toolEnd,-4*n[0],-4*n[1],-4*n[2])
    const blade=add(end,n[0],n[1],n[2])
    if(tool==='hoe'){
      mesh([row(a,.01),row(a,2.7,2.7),row(toolEnd,3.5,3.3),row(end,7.4,.92)],
        iron,n,0,PI,8,28,true)
      mesh([row(end,7.52,1),row(blade,7.68,.22)],0xb5bec4,n,0,PI,8,58,true)
      const lug=mix(tip,toolEnd,.94)
      tube(lug,toolEnd,2.64,2.83,metal,.01,24)
      shadow(add(end,-7,0,0),add(end,7,0,0),1.79,1.79)
      return
    }
    mesh([row(a,.01),row(a,2,3),row(toolEnd,2.3,4),row(end,.8,7.3)],e===2?bronze:0x606d77,n,0,PI,8,35,true)
    mesh([row(end,1.1,7.4),row(blade,.2,7.7)],metal,n,0,PI,8,110,true)
  }
}

const aliases={court:'love',sow:'plant',tend:'plant',harvest:'plant',bundle:'plant',forage:'plant',study:'learn',learning:'learn',playing:'play',listening:'listen'}
// Existing bedside and trade poses are anchored to equipment in the scene.
const adultRig=new Set(['hospital','care','visit','tendBaby','build','plant','love'])
const frames={idle:12,walk:18,work:22,scared:16,build:22,plant:20,sing:26,talk:32,
  play:29,learn:22,listen:18,
  ritual:24,love:14,rest:12,hospital:10,eat:18,care:15,social:18,visit:14,treat:36,cradle:32,tendBaby:22}
const frequency={idle:.26,walk:.93,work:.56,scared:1.42,build:.82,plant:.57,sing:.45,talk:.36,
  play:.83,learn:.32,listen:.28,
  ritual:.31,love:.29,rest:.19,hospital:.22,eat:.46,care:.51,social:.38,visit:.26,treat:.32,cradle:.166,tendBaby:.27}
const directions={down:0,right:2,up:4,left:6}
// One surface per pose avoids re-uploading an entire texture atlas when one
// frame changes. Slots are recycled across generations (~60 MB maximum).
const caches=[]
function makeCache(ctx,level){
  const r=renderer([.54,.94,1.58,3.12][level])
  const entries=new Map(),capacity=[208,68,26,9][level]
  function obtain(cacheKey,p,action,t,heading,face,clock){
    let surface=entries.get(cacheKey)
    if(surface){
      entries.delete(cacheKey)
      entries.set(cacheKey,surface)
      return surface
    }
    // Evict the least recently displayed pose. This keeps an idle villager
    // resident even while a nearby worker cycles through many tool poses.
    if(entries.size>=capacity){
      const oldest=entries.keys().next().value
      surface=entries.get(oldest)
      entries.delete(oldest)
    }
    if(!surface){
      const doc=ctx.canvas.ownerDocument
      const buffer=doc?doc.createElement('canvas'):new OffscreenCanvas(1,1)
      buffer.width=r.W;buffer.height=r.H
      surface=buffer.getContext('2d',{willReadFrequently:true})
    }
    p.expression=expressionAt(p,action,face,clock)
    pose(r,wardrobe(p),action,t,heading*PI/4)
    r.finish(surface)
    entries.set(cacheKey,surface)
    return surface
  }
  return {obtain}
}
function identity(person,era){
  const id=person.id|0, female=person.sex==='여',elder=person.age>=60,child=person.age<16
  const seed=Math.imul(id,0x9e3779b9)>>>0
  const job=person.job||'farmer'
  const colours=dyes[era]||families[job]||families.farmer
  return {id,female,elder,child,job,era,
    infant:person.age===0,toddler:person.age>=1&&person.age<3?floor(person.age):0,
    years:person.age>=3&&child?floor(person.age):0,junior:person.age>=3&&person.age<8,
    ribbon:person.age>=3&&child?trim[era]:null,
    skin:complexions[(seed>>>9)%complexions.length],linen:linens[(seed>>>6)%linens.length],
    cloth:colours[(seed>>>19)%5],
    hair:elder?0xbfbab1:era===6&&id%3===0?0xc7bb9f:hairColours[(seed>>>12)%(era<2?4:hairColours.length)]}
}
export function drawVillager(ctx,person,x,y,size,time=0,action=IDLE,direction='down',era=5,face=null,observed=false){
  const m=ctx.getTransform()
  const k=m.a*size,px=m.a*x+m.e,py=m.d*y+m.f
  if(px < -k*1.1||px>ctx.canvas.width+.77*k||py<-.64*k||py>ctx.canvas.height+1.17*k)return
  const fieldTask=action==='sow'||action==='tend'||action==='harvest'||action==='bundle'?action:null
  action=aliases[action]??action
  if(person.age===0&&action!=='hospital')action='cradle'
  if(action===IDLE&&person.age>=3&&person.age<16){
    const activity=aliases[person.activity]??person.activity
    if(activity==='play'||activity==='learn'||activity==='listen')action=activity
  }
  if(!Object.hasOwn(frames,action))action=IDLE
  const level=k>300?3:k>160?2:k>77?1:0
  const angles=observed&&level>=2&&action===WALK?64:16
  const heading=action==='cradle'?1.5:direction&&typeof direction==='object'?
    ((Math.round(Math.atan2(direction.x,direction.y/ground)*angles/(2*PI))+angles)%angles)*8/angles:directions[direction]??0
  const p=identity(person,min(9,max(0,era|0)))
  p.fieldTask=fieldTask
  if(face?.atRoof&&action===IDLE)p.atRoof=true
  if(face?.lookUp)p.lookUp=Math.round(face.lookUp*10)/10
  // Smaller strides and variable pace match the gait to the path follower.
  const ownRig=p.years&&!adultRig.has(action)
  const stature=p.infant||action==='cradle'||(p.toddler&&action!=='hospital')||ownRig?1:p.child ? .54+.024*person.age : p.female ? .964:1
  const cadence=action===WALK || action===RUN ?
    p.toddler?1.21:ownRig?1.26-(p.years-3)*.019:(.84+(p.id%7)*.056)*(p.child?1.14:p.elder?.82:1)/stature:1
  const now=Number.isFinite(face?.time)?face.time:time
  if(action==='hospital'&&person.visited&&face?.hasVisitor!==false){
    const arrival=clamp01((now-person.activityStart-6.18)/.82)
    p.bedside=Math.round(arrival*10)/10
  }
  // Stagger frame changes so a group does not all need a fresh pose during
  // the same animation tick. Facial and body samples share the same clock.
  const skyWatch=action===WORK&&!p.child&&p.era===9&&p.job==='scholar'
  const prayer=action===WORK&&!p.child&&p.era===5&&p.job==='priest'
  const rate=(skyWatch?.237:prayer?.209:frequency[action])*cadence*(fieldTask&&p.elder?.81:1)
  const offset=action==='love'?0:(p.id%101)*.631
  const conversing=action==='talk'||face?.speaking||face?.listening
  // Resume the same stroke after a save and match the observer's face
  // clock. Only the one or two foreground actors need extra blink frames.
  const fieldTime=fieldTask&&Number.isFinite(face?.time)&&Number.isFinite(person.activityStart)
  const timedCycle=(fieldTime?now-person.activityStart:action==='talk'||conversing&&action===IDLE?now:time)*rate+offset
  // Foot phase is integrated from the road, never from a speed multiplier.
  // Keep the time clock for blinking and calls without a measured stride.
  const gait=action===WALK&&Number.isFinite(direction?.walkCycle)
  const cycle=gait?direction.walkCycle:timedCycle
  const closeup=observed&&level>=2
  if(gait){
    const bands=level===0?4:closeup?12:8
    p.walkWeight=Number.isFinite(direction.walkWeight)?Math.round(clamp01(direction.walkWeight)*bands)/bands:1
  }
  if(closeup&&action===WALK&&!p.child&&!p.lookUp&&Number.isFinite(face?.lookBack)&&face.lookBack>0){
    p.lookBack=Math.round(clamp01(face.lookBack)*24)/24
    p.inhale=sin(now*2.12+p.id*.77)
  }
  const samples=gait&&closeup?24:level===0&&action===WALK?14:closeup||level===3&&conversing?max(frames[action],Math.round((face?.speaking?15:10)/rate)):
    (skyWatch||prayer)&&level>=2?40:level===3&&action===IDLE?21:frames[action]
  const frame=gait?Math.round((cycle-floor(cycle))*samples)%samples:floor((cycle-floor(cycle))*samples)
  const cache=caches[level]??=makeCache(ctx,level)
  // Clinical dialogue advances in whole game seconds. Sample the expression
  // on the continuous body clock so a blink never lasts a whole second.
  const bedsideCloseup=level===3&&!closeup&&(action==='hospital'||action==='visit')
  const clock=Number.isFinite(face?.time)&&!bedsideCloseup||gait?now:level===3?(floor(cycle)+frame/samples-offset)/rate:frame/samples
  const tile=cache.obtain([p.era,p.id,p.job,p.female,p.elder,p.child,p.infant,p.toddler,p.years,action,heading,frame,
    face?.expression,+!!face?.speaking,+!!face?.listening,face?.lesson,+!!face?.thinking,face?.mentorJob,
    level===3||closeup?floor(timedCycle):0,p.bedside,p.lookUp,p.atRoof,fieldTask,samples,p.walkWeight,closeup?p.lookBack?'look'+p.lookBack:1:0].join('|'),
    p,action,frame/samples,heading,face,clock)
  const scale=size/height*stature
  const smoothing=ctx.imageSmoothingEnabled
  if(!smoothing)ctx.imageSmoothingEnabled=true
  const quality=ctx.imageSmoothingQuality
  ctx.imageSmoothingQuality='medium'
  if(tile.sourceRect){
    const {x:sx,y:sy,w,h}=tile.sourceRect
    const a=width*scale/tile.canvas.width,b=depth*scale/tile.canvas.height
    ctx.drawImage(tile.canvas,sx,sy,w,h,x-left*scale+sx*a,y-top*scale+sy*b,w*a,h*b)
  }else ctx.drawImage(tile.canvas,x-left*scale,y-top*scale,width*scale,depth*scale)
  ctx.imageSmoothingQuality=quality
  if(!smoothing)ctx.imageSmoothingEnabled=false
}

function portraitPose(r,person,era,face){
  const now=Number.isFinite(face?.time)?face.time:0
  const p=wardrobe(identity(person,min(9,max(0,era|0))))
  p.expression=expressionAt(p,person.activity==='sing'?'sing':'talk',face,now)
  if(person.activity==='hospital')p.head='bandaged'
  pose(r,p,'talk',now*(p.infant?frequency.cradle:.36)+p.id*.631,.145)
}

// Render the stored pose once at print resolution. The large depth buffer
// is released with the render, never carried into the live portrait cache.
export function drawPrintBust(canvas,person,era,face){
  const r=renderer(22,true)
  canvas.width=r.W;canvas.height=r.H
  portraitPose(r,person,era,face)
  canvas.getContext('2d').putImageData(r.image,0,0)
}

// The observer view uses the same rig and animated skin as the in-world
// character. A single supersampled, transparent surface serves all observers.
let bustRenderer,bustSurface
export function drawBust(ctx,person,era=5,face=null){
  const r=bustRenderer??=renderer(8,true)
  if(!bustSurface){
    const doc=ctx.canvas.ownerDocument
    const buffer=doc?doc.createElement('canvas'):new OffscreenCanvas(r.W,r.H)
    buffer.width=r.W;buffer.height=r.H
    bustSurface=buffer.getContext('2d',{willReadFrequently:true})
  }
  portraitPose(r,person,era,face)
  bustSurface.putImageData(r.image,0,0)
  const {width:w,height:h}=ctx.canvas
  ctx.save()
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,w,h)
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bustSurface.canvas,0,0,w,h)
  ctx.restore()
}

