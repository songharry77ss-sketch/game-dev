import { homePoint, fieldPoint } from './settlement.js'

// Surveyed ground at 1:2. These are open patches on each landscape, not
// inferred from the walkable routes (which also cross bridges and stairs).
const bluff=[7,375,69,383,96,399,150,391,203,398,160,427,102,442,62,426,19,429]
const meadow=[6,277,49,269,135,301,151,313,131,328,73,340,8,323]
const sites=[
  {
    grass:[[4,107,78,112,65,153,98,171,178,181,135,207,87,238,59,230,5,240],
      [1,262,74,247,100,270,174,293,159,325,182,348,243,378,163,369,122,350,72,352,9,372],
      [8,379,59,379,156,395,225,406,118,438,83,439,39,418,6,425],
      [598,194,633,180,625,229,605,209],[543,309,617,291,579,313,543,317],
      [327,150,374,157,399,163,364,167,330,162]],
    ground:[[388,144,429,150,450,160,440,189,470,195,563,200,505,234,
      451,243,423,276,400,285,358,266,337,242,313,238,302,258,
      263,251,278,231,276,209,311,197,371,173,410,173],
      [418,287,434,302,483,318,547,325,591,318,644,276,660,249,
      637,221,639,194,644,172,648,200,645,225,668,252,656,274,
      599,327,547,335,473,327,418,302],
      [179,288,196,285,173,327,194,348,252,365,315,376,351,378,354,388,296,387,227,370,175,344,165,331],
      [89,239,112,213,146,208,119,226,103,246,149,269,196,277,183,285,101,259]],
    holes:[[392,225,40,19]]
  },
  {
    grass:[meadow,bluff,[3,353,115,357,179,334,191,359,181,391,107,386,4,370]],
    ground:[[276,189,310,162,492,161,491,197,540,207,510,238,467,246,451,283,
      468,308,546,338,531,347,444,308,415,286,371,283,326,246,286,260,266,230,241,194],
      [241,267,194,311,187,343,234,369,298,381,356,377,349,367,261,366,225,355,200,340,205,310,258,274]],
    holes:[[389,229,39,17]]
  },
  {
    grass:[bluff,[4,284,36,269,112,280,139,293,102,314,49,325,4,314]],
    ground:[[278,215,324,199,358,177,475,177,524,212,485,232,437,245,
      424,287,441,295,540,337,526,345,429,306,404,283,392,252,325,250,305,241]]
  },
  {
    grass:[meadow,bluff,[5,348,85,368,162,338,229,345,177,359,132,358,83,379,13,366]],
    ground:[[266,202,314,183,448,185,439,213,474,227,519,237,471,249,434,273,431,293,
      529,337,520,344,425,303,409,275,365,247,333,215,312,230,288,219,263,212]]
  },
  {
    grass:[meadow,bluff],
    ground:[[308,216,342,192,454,190,508,220,483,240,438,263,425,279,383,259,325,245]],
    holes:[[401,221,43,22],[400,191,16,25]]
  },
  {
    grass:[meadow,bluff,[4,351,80,359,146,342,162,363,124,381,49,376,4,367]],
    ground:[[279,208,329,198,355,184,467,184,473,211,503,225,460,243,447,269,
      432,263,388,246,358,242,321,229],[452,295,496,320,554,329,530,337,486,327,464,313]],
    holes:[[395,225,32,23],[394,205,21,15]]
  },
  {
    grass:[[7,440,47,421,104,430,121,440,65,450,19,452],[68,411,138,403,148,420,122,432]],
    ground:[[253,199,292,190,447,190,516,226,467,248,413,276,383,260,305,257,
      272,233],[528,334,598,303,618,296,598,310,542,337]],
    holes:[[386,242,44,16],[385,219,24,24]]
  },
  {
    grass:[meadow,bluff],
    ground:[[334,166,451,172,472,198,462,217,443,231,433,291,415,301,494,339,
      464,348,406,317,379,284,367,252,345,234,303,232,288,217,329,194]]
  },
  {
    grass:[],
    ground:[[388,145,443,145,488,232,458,242,430,241,401,270,416,300,
      363,282,351,247,309,224,349,198],[359,297,411,326,382,337,335,332]]
  },
  {
    grass:[[15,270,79,251,143,280,171,294,151,324,96,340,62,349,59,310,9,304],
      [40,413,63,398,151,392,153,413,100,425,47,427]],
    ground:[[381,165,440,165,478,192,523,211,483,224,451,252,424,285,
      401,268,365,242,300,241,300,215,346,191]],
    holes:[[405,217,48,19],[404,199,20,21]]
  }
]

const {sin,cos,PI,abs,min,max,floor}=Math
const TAU=PI*2
const clamp=a=>min(1,max(0,a))
function smooth(x){
  x=clamp(x)
  return x*x*(3-2*x)
}
function noise(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
function contains(poly,x,y){
  let inside=false
  for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
    const a=poly[i+1],b=poly[j+1]
    if((a>y)!==(b>y)&&x<(poly[j]-poly[i])*(y-a)/(b-a)+poly[i])inside=!inside
  }
  return inside
}

// Small transparent stamps keep the facets of the smallest stone sharp at
// portrait zoom. One sheet for all cameras, including high DPI displays.
const CELL=128,VARIANTS=12
const turf=0,bloom=1,grit=2,stick=3,chip=4,petal=5
let sheet
function atlas(){
  const canvas=document.createElement('canvas')
  canvas.width=CELL*VARIANTS
  canvas.height=CELL*6
  const c=canvas.getContext('2d')
  const r=noise(5603)
  const oval=(x,y,a,b,ink,angle=0)=>{
    c.beginPath();c.ellipse(x,y,a,b,angle,0,TAU)
    c.fillStyle=ink;c.fill()
  }
  const shape=(ink,...p)=>{
    c.beginPath()
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.fillStyle=ink;c.fill()
  }
  const line=(ink,d,x,y,x1,y1)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1)
    c.lineWidth=d;c.strokeStyle=ink;c.stroke()
  }
  function contact(x,y,a){
    c.save()
    c.translate(x,y);c.scale(a,a*.42)
    const z=c.createRadialGradient(0,0,0,0,0,1)
    z.addColorStop(0,'#211809b8');z.addColorStop(1,'#2b150900')
    c.fillStyle=z;c.fillRect(-1,-1,2,2)
    c.restore()
  }
  function tuft(flowers,k){
    contact(.5,.12,3.15)
    const yellow=k%3===0
    const light=yellow?'#dbba63':'#c8ca67'
    const middle=yellow?'#9d853d':'#869944'
    for(let i=0;i<13;i++){
      const u=(r()-.5)*3,v=(r()-.5)*1.3
      const h=(2+r()*3.1)*(i>8?.68:1)
      const dx=u*1.16+(r()-.5)*3.3,bend=(r()-.5)*1.45,th=.09+r()*.14
      const tipX=u+dx,tipY=v-h
      const midX=u+dx*.31-bend,midY=v-h*(.66+r()*.28)
      line('#44351853',.18,u,v,u+h*.51+dx*.76,v+h*.16)
      const col=c.createLinearGradient(u,v,tipX,tipY)
      col.addColorStop(0,'#333216');col.addColorStop(.47,i%3?'#61672a':'#475424')
      col.addColorStop(1,i%3===0?light:middle)
      c.fillStyle=col;c.beginPath();c.moveTo(u-th,v)
      c.quadraticCurveTo(midX-th,midY,tipX,tipY)
      c.quadraticCurveTo(midX+.86*th,midY+.12,u+.38*th,v)
      c.fill()
      if(i%3!==1){
        c.strokeStyle='#ffee9890';c.lineWidth=.084
        c.beginPath();c.moveTo((u+midX*2+tipX)*.25-th*.7,(v+midY*2+tipY)*.25)
        c.quadraticCurveTo((midX-th+tipX)*.5,(midY+tipY)*.5,tipX,tipY);c.stroke()
      }
    }
    if(!flowers)return
    for(let j=0;j<2+(k%2);j++){
      const x=(j-.6)*1.42+r()*.67,y=-3-r()*2.4
      line('#7e7733',.14,x*.43,-.35,x,y)
      oval(x,y+.1,.67,.36,'#7e5529',-.14)
      for(let f=0;f<5;f++){
        const a=f*TAU/5+j
        oval(x+.48*cos(a),y+.32*sin(a),.36,.2,k%3?'#f7d667':'#f8f0ca',a)
      }
      oval(x,y,.26,.21,'#db8337')
    }
  }
  function stone(x,y,a,k){
    const b=a*(.48+r()*.33)
    c.save();c.translate(x,y);c.scale(a,b)
    contact(.51,.15,1.57)
    const tone=k%3
    const top=['#ac8e72','#c8b7a1','#978373'][tone]
    const v=.36+r()*.45
    shape('#41322a',-1,-.29,-.47,-1,.48,-.88,.92,-.23,.86,.4,.21,.69,-.68,.52)
    shape('#705743',-1,-.29,-.47,-1,.55,-.62,v,.18,-.33,.39,-.89,.26)
    shape(top,-1,-.29,-.43,-1,.45,-.9,.85,-.35,-.33,0)
    shape('#f2dac395',-1,-.29,-.43,-1,.45,-.9,-.28,-.68)
    c.restore()
  }
  function dust(count,urban){
    if(!urban)for(let i=0;i<36;i++){
      const x=r()*9-4.5,y=r()*5-2.5
      const d=.25+r()*.88
      oval(x,y,d,d*.51,i%2?'#ffdaa427':'#582b1514',r()*.6-.3)
    }
    for(let i=0;i<count;i++){
      const angle=r()*TAU,radius=5.3*Math.sqrt(r())
      const x=cos(angle)*radius,y=sin(angle)*radius*.57
      const d=.08+r()*.22
      oval(x+.08,y+.08,d*1.32,d*.67,urban?'#281e165c':'#40281599')
      oval(x,y-d*.47,d,d*.63,i%3?'#f7deb790':'#5b3e2b70')
    }
  }
  function twig(k){
    const x=1.3+2*r(),y=(r()-.5)*3
    const dry=k%2?'#6c4225':'#9c7946'
    line('#3828198a',.57,-x+.38,-y+.18,x+.28,y+.25)
    line(dry,.36,-x,-y,x,y)
    line('#f0cd87b9',.1,-x,-y-.12,x,y-.16)
    line(dry,.26,.04,.07,x*.53,y-1.12)
    if(k%3===0)oval(x*.6,y-1,.94,.36,'#9c702e',-.6)
  }
  function drift(k){
    for(let j=0;j<2+k%3;j++){
      const x=r()*7-3.5,y=r()*3-1.5
      const a=-.76+r()*1.24,d=.41+r()*.64
      const base=k%3===0?'#ab743c':k%3===1?'#df9881':'#cfb26d'
      oval(x+.19,y+.24,d*1.1,d*.51,'#3825165e',a)
      oval(x,y,d,d*.48,base,a)
      oval(x-.07,y-.12,d*.83,d*.24,'#fff4c99e',a)
      if(k%3===0)line('#693b216e',.095,x-d*cos(a),y-d*sin(a),x+d*cos(a),y+d*sin(a))
    }
  }
  c.lineCap='round'
  for(let row=0;row<6;row++)for(let k=0;k<VARIANTS;k++){
    c.save();c.translate(CELL*(k+.5),CELL*(row+.6875));c.scale(CELL/12,CELL/12)
    if(row<=bloom)tuft(row===bloom,k)
    else if(row===petal)drift(k)
    else{
      dust(row===chip?10:15,row===chip)
      if(row===grit){
        if(k%3)stone(-1+r()*2,r()-.5,.54+r()*.77,k)
        for(let j=0;j<k%4;j++)stone(r()*6-3,r()*3-1.5,.22+r()*.36,k+j)
      }else if(row===stick)twig(k)
      else if(k%2)line('#47312652',.124,-1,-.23,1.2,.04)
    }
    c.restore()
  }
  return canvas
}

// Sample once per landscape. The empty spaces, placement, and scales stay
// identical across zoom, camera movement, construction and save/reload.
let surface
function scatter(w){
  const era=w.era, site=sites[era]
  const lots=min(12,w.homes?.length||0)
  const key=era+'-'+lots+'-'+(era===5&&!!w.upgrades?.house)+'-'+(era===5&&!!w.upgrades?.clinic)
  if(surface?.key===key)return surface.points
  const blocked=[],points=[]
  for(let i=1;i<=lots;i++){
    const h=homePoint(w,i),f=fieldPoint(w,i)
    blocked.push([h.x,h.y,54*h.s+3,era===0?70*h.s:104*h.s,8*h.s,era===0])
    blocked.push([f.x,f.y,34*f.s+2,28*f.s,22*f.s])
  }
  if(era===5){
    if(w.upgrades?.house)blocked.push([292,809,116,222,22])
    if(w.upgrades?.clinic)blocked.push([123,818,99,183,20])
  }
  const random=noise(4399+era*501),earth=era<4||era===5
  const add=(x,y,kind,size,opacity)=>{
    const variant=floor(random()*VARIANTS)
    const level=2+random()*min(4,2.1/size)
    // The upper half of a hide roof is narrower than its footprint.
    if(!blocked.some(([u,v,a,b,d,taper])=>y>v-b&&y<v+d&&abs(x-u)<a*(taper?1-.52*clamp((v-y)/b):1)))
      points.push({x,y,kind,size,opacity,variant,level})
  }
  for(const grass of [false,true]){
    for(const poly of grass?site.grass:site.ground){
      let left=793,top=496,right=0,bottom=0
      for(let i=0;i<poly.length;i+=2){
        left=min(left,poly[i]);right=max(right,poly[i])
        top=min(top,poly[i+1]);bottom=max(bottom,poly[i+1])
      }
      const count=(right-left)*(bottom-top)/(grass?20:earth?17:32)
      for(let j=0;j<count;j++){
        const u=left+random()*(right-left),v=top+random()*(bottom-top)
        if(!contains(poly,u,v)||site.holes?.some(([x,y,a,b])=>((x-u)/a)**2+((y-v)/b)**2<1))continue
        const x=u*2,y=v*2,r=random(),s=.6+random()*.56
        if(grass){
          const size=era===9?.62:era===0?1:.85
          const wild=era!==9&&sin(u*.11+v*.09)+cos(v*.17)>1
          add(x,y,wild&&r<.37?bloom:turf,s*size,.59+random()*.25)
          if(r<.59)add(x+random()*6-3,y+random()*4-1,turf,s*size*.67,.54)
        }else if(earth){
          const twigs=era<2?.052:.025
          add(x,y,r<twigs?stick:r>.97?petal:grit,s,.49+random()*.31)
        }else{
          const leaves=era===7?.018:era===4?.14:.08
          add(x,y,r<leaves?petal:chip,s*.81,.38+random()*.29)
        }
      }
    }
  }
  points.sort((a,b)=>a.y-b.y)
  surface={key,points}
  return points
}

export function underfoot(c,w,scene,view){
  const {x,y,scale,zoom}=view
  if(zoom<=2||!sites[w.era])return
  const rx=view.w/(2*scale)+9,ry=view.h/(2*scale)+9
  const wet=w.rainUntil>w.time
  const t=view.reduce?0:view.t
  const alpha=c.globalAlpha*(wet?.83:1)
  c.save()
  for(const p of scatter(w)){
    if(p.y>y+ry)break
    if(p.y<y-ry||abs(p.x-x)>rx||zoom<=p.level)continue
    if(!sheet)sheet=atlas()
    c.globalAlpha=alpha*p.opacity*smooth((zoom-p.level)/1.55)
    const d=12*p.size
    const sway=t&&p.kind<=bloom
    let u=p.x,v=p.y
    if(sway){
      c.save();c.translate(u,v)
      const flutter=sin(2.3*t+.07*u+.029*v)+.42*sin(4.6*t+.19*v)
      c.transform(1,0,flutter*(wet?.13:.075),1,0,0)
      u=0;v=0
    }
    c.drawImage(sheet,CELL*p.variant,CELL*p.kind,CELL,CELL,u-d*.5,v-d*.6875,d,d)
    if(sway)c.restore()
  }
  c.restore()
}

// Windborne seeds move in a fixed patch of air. For a close portrait, fade
// them gently out of the space occupied by a head, including seated poses.
function clearance(walkers,x,y){
  let k=1
  if(walkers)for(const a of walkers){
    const dx=abs(a.x-x),dy=a.y-y
    if(dx>46||dy>80||dy< -15)continue
    const margin=a.action==='hospital'?34:12
    k=min(k,smooth(max(dx-margin,dy-66,-dy-3)/10))
    if(k===0)break
  }
  return k
}
export function air(c,w,scene,view){
  const {x,y,scale,zoom,t,walkers}=view
  if(zoom<=2||view.reduce||w.rainUntil>w.time)return
  const rx=view.w/(2*scale),ry=view.h/(2*scale)
  const night=clamp((cos((w.time-92)*TAU/120)-.11)*1.32)
  const strength=smooth((zoom-2)/2.7)*c.globalAlpha*(w.era===7?.47:.68)*(walkers?1:.48)
  const step=54
  c.save()
  for(let j=floor((y-ry)/step)-1;j<=(y+ry)/step+1;j++){
    for(let i=floor((x-rx)/step)-1;i<=(x+rx)/step+1;i++){
      const seed=noise((i+91)*74261+(j+84)*15377+w.era*73141)
      const phase=seed()*TAU,cycle=t*(.038+.037*seed())+seed()
      const u=(i+seed())*step+35*(cycle-floor(cycle)-.5)+4*sin(t*.68+phase)
      const v=(j+seed())*step+6*cos(.6*t+phase)-2.4*sin(t*1.3+phase)
      if(abs(x-u)>rx+2||abs(y-v)>ry+2)continue
      const small=seed()<.90,r=small?.09+seed()*.18:.38
      const a=strength*sin(cycle*PI)**2*clearance(walkers,u,v)
      if(a<.028)continue
      c.globalAlpha=a*(.78+.21*sin(2.1*t+phase))
      c.fillStyle=night>.6?'#fee49d':w.era>7?'#f8f7ed':'#fff2bd'
      c.beginPath()
      c.ellipse(u,v,r,small?r*.86:.135,phase+.67*t,0,TAU)
      c.fill()
      if(!small){
        c.globalAlpha=a*.14
        c.beginPath();c.arc(u,v,1.06,0,TAU);c.fill()
      }
    }
  }
  c.restore()
}
