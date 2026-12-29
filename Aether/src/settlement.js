// Half-size survey of clear ground on each plate. Each marker is the front
// edge of the lot, not the top of the roof. Multiple families can live in
// different units in the same block as the settlement gets denser.
import {cultivatedField,frontStalks,markStrip,stripAt,stripX} from './fieldArt.js'
import {roundhouse} from './roundhouse.js'
const lots = [
  [[369,170,1.37],[121,206,1.38],[279,286,1.17],[39,297,1.53],[190,373,1.37],[454,228,1.03],
    [46,173,1.38],[600,328,1.12],[166,161,1.12],[108,398,1.47],[413,294,1.18],[75,241,1.16]],
  [[337,211,1.08],[186,389,1.42],[482,247,1.04],[454,196,1.10],[73,397,1.46],[211,313,1.01],
    [631,252,.94],[286,231,1.02],[25,351,.97],[141,420,1.25],[422,346,1.11],[597,342,.98]],
  [[379,220,1.17],[138,395,1.24],[462,206,1.10],[34,396,1.44],[404,256,1.1],[91,429,1.2],
    [588,340,1.15],[203,416,1.13],[287,409,1.01]],
  [[308,208,1.12],[219,402,1.35],[429,295,1.03],[110,407,1.43],[378,240,1.03],[36,394,1.17],
    [436,391,1.25],[623,345,1.05],[296,394,1.07]],
  [[157,391,1.19],[52,401,1.32],[432,198,1.02],[101,422,1.07],[328,228,1.02],[212,416,1.04]],
  [[179,395,1.16],[159,197,.88],[441,336,1.08],[49,406,1.28],[459,218,.93],[115,427,1.12]],
  [[329,223,1.04],[96,431,1.17],[458,222,1.12],[163,436,1.09]],
  [[108,327,1.19],[38,311,1.23],[407,227,1.06],[148,420,1.01],[342,213,.93]],
  [[367,257,1.12],[399,189,1.08],[321,211,.92],[444,231,.98],[61,441,.93]],
  [[91,321,1.31],[30,307,1.11],[149,306,.99],[40,418,1.09],[136,417,1.06],[350,255,.94]],
]

const grid=(x,y,n,m,dx,dy)=>Array.from({length:n*m},(_,i)=>[x+(i%n)*dx,y+Math.floor(i/n)*dy])
const farms = [
  [[82,267],[159,277],[193,127],[201,393],[602,160],[238,376],[34,194],[422,315],[484,318],[496,149],[190,307],[295,141]],
  grid(21,171,4,3,27,18), grid(20,155,4,3,25,16),grid(19,145,4,3,24,19),
  grid(17,146,4,3,26,18),grid(20,144,4,3,27,18),grid(14,161,4,3,22,17),
  grid(19,355,4,3,23,16),grid(75,375,3,2,22,17),grid(31,332,4,2,27,17)
]
const clinics = [[538,305],[534,322],[478,319],[497,316],[504,319],[547,329],
  [534,344],[181,265],[519,326],[502,333]]
const altars = [[392,226],[389,229],[418,184],[385,186],[396,241],[401,180],
  [385,235],[418,162],[417,155],[403,221]]
const commons = [[400,262],[405,254],[416,224],[390,218],[401,263],[381,213],
  [376,257],[386,242],[388,227],[404,248]]
const {sin,cos,floor,min,max,PI}=Math
const clamp=x=>min(1,max(0,x))
const scaleFor=(era)=>era===0?1:era>6?.72:.86
function spot(rows,era,id){
  const row=rows[era],i=(id-1)%row.length
  const [x,y,s=scaleFor(era)]=row[i]
  return {x:2*x,y:2*y,s,i}
}
export const homePoint=(w,id)=>spot(lots,w.era,id)
export const fieldPoint=(w,id)=>spot(farms,w.era,id)

// Each completed study leaves a real object in the clearing. Use the same
// anchor for the rendered tools, the artisan's path and the tap target.
export function workshop(w){
  if(w.era>1||!w.projects?.[w.era])return null
  const level=w.projects[w.era]
  return w.era?{x:754,y:366,level}:{x:644,y:383,level}
}

function primaryHome(families,field,preferred){
  const rank=h=>field?(h.plot?.progress||0):h.level+(h.progress||0)
  return (preferred&&families.find(h=>h.id===preferred))||families.reduce((a,b)=>rank(a)>=rank(b)?a:b)
}

// Workers arrive from the outer edges first. Fill the inner strips in
// pairs so the two founding households stay on opposite sides as the
// village grows. This order doesn't depend on selection or crop height.
function splitBed(families){
  const beds=new Array(families.length)
  for(let k=0;k<families.length;k++){
    const lane=k%2?floor(k/2):families.length-1-k/2
    beds[lane]=families[k]
  }
  return beds
}

export function lotAt(w,x,y,viewed){
  if(!w.homes?.length)return null
  for(const [rows,type] of [[lots,'home'],[farms,'field']]){
    const slots=rows[w.era],count=min(slots.length,w.homes.length)
    for(let i=count-1;i>=0;i--){
      const pt=spot(rows,w.era,i+1),dx=(x-pt.x)/pt.s,dy=(y-pt.y)/pt.s
      const field=type==='field'
      if(field?Math.abs(dx)<28&&dy<15&&dy>-17:Math.abs(dx)<43&&dy<6&&dy>-72){
        const homes=w.homes.filter(h=>(h.id-1)%slots.length===i)
        if(!homes.length)continue
        const frame=viewed?.find(s=>s.field===field&&s.i===i)
        let preferred=frame?.id
        if(frame?.beds){
          const u=stripX(dx,dy),n=frame.beds.length
          // Direct taps select the crop under the finger. Stay with the
          // current family on a divider or a narrow, zoomed-out strip.
          const boundary=Math.round((u+26)*n/52)
          if(boundary<=0||boundary>=n||Math.abs(u+26-52*boundary/n)>1.35)
            preferred=frame.beds[stripAt(u,n)].id
        }
        const home=primaryHome(homes,field,preferred)
        if(!field&&!home.level&&dy<=-41)continue
        return {...pt,type,home,homes}
      }
    }
  }
  return null
}

// Paths keep the goal chosen at departure. Reserve the same place for the
// whole shift, even after the neighbour on the opposite side has finished.
// This is view state only. Several households can share one physical plot.
const fieldSeats=new WeakMap()
const fieldActions=['sow','tend','harvest','forage']
function fieldSeat(w,p,slot){
  const era=w.era,count=farms[era].length
  const used=new Set(),waiting=[]
  for(const q of w.people||[p]){
    if(((q.homeId||1)-1)%count!==slot||!fieldActions.includes(q.activity)||
        q.admittedUntil>w.time||q.diedAt!=null)continue
    const place=fieldSeats.get(q)
    // A stun advances both shift timestamps without starting a new job.
    const sameShift=place?.start===q.activityStart||q.stunnedUntil>=q.activityStart
    if(place?.era===era&&place.slot===slot&&sameShift&&!used.has(place.seat))used.add(place.seat)
    else waiting.push(q)
  }
  // On loading or changing eras, assign simultaneous arrivals in a stable
  // order regardless of the order in which their walkers are drawn.
  waiting.sort((a,b)=>a.activityStart-b.activityStart||a.id-b.id)
  for(const q of waiting){
    const shared=era&&w.homes?.length>slot+count
    let seat=shared?floor(((q.homeId||1)-1)/count):q.id%2?0:1
    if(used.has(seat))seat=shared?2:1-seat
    while(used.has(seat))seat++
    used.add(seat)
    fieldSeats.set(q,{era,slot,start:q.activityStart,seat})
  }
  return fieldSeats.get(p)?.seat??(p.id%2?0:1)
}
const cropSeats=[[18,-3],[-18,-3],[4,14],[-4,-17],[-15,13],[15,-16]]
const wildSeats=[[16,10],[-16,10],[10,-13],[-10,-13],[0,15],[0,-21]]

// A location has a walking target as well as the point that the resident
// looks at on arrival. A pair shares an anchor, but not the same seat.
export function activityPoint(w,p,scene){
  const age=w.era,id=p.id,home=p.homeId||1
  const action=p.admittedUntil>w.time?'hospital':p.activity
  const at=(x,y,tx,ty)=>({x,y,action,face:[tx,ty]})
  const work=action==='work'&&p.job==='scholar'&&workshop(w)
  if(work){
    const i=w.people.filter(q=>q.job==='scholar'&&q.activity==='work').findIndex(q=>q.id===id)
    if(i===0||i===1)return at(work.x+(i?43:-39),work.y+12,work.x,work.y+22)
  }
  if(action==='hospital'||action==='care'){
    const [u,v]=clinics[age]
    const rank=w.people.findIndex(q=>q.id===id)
    let index=0
    for(let i=0;i<rank;i++)if(w.people[i].admittedUntil>w.time)index++
    const x=u*2+[0,-84,84][index%3],y=v*2+floor(index/3)*34
    if(action==='hospital')return at(x,y,x+57,y+9)
    return at(u*2-40+(id%3)*38,v*2+27,u*2,v*2)
  }
  if(fieldActions.includes(action)){
    const {x,y,i}=fieldPoint(w,home),seat=fieldSeat(w,p,i)
    const crop=age&&action!=='forage'
    const [dx,dy]=(crop?cropSeats:wildSeats)[seat]||[24*cos(seat*2.39996),19*sin(seat*2.39996)]
    return at(x+dx,y+dy,x,y+(crop?8:-2))
  }
  if(action==='ritual'||(action==='eat'&&age<2&&scene?.fire)){
    const [x,y]=age<2&&scene?.fire?scene.fire:altars[age].map(v=>2*v)
    const angle=id*2.39996,d=age<2?95:73
    return at(x+d*cos(angle),y+d*.56*sin(angle)+16,x,y)
  }
  if(['build','rest','eat'].includes(action)){
    const {x,y,s,i:lot}=homePoint(w,home)
    const offset=id%2?1:-1
    // Shape the beam on clear ground in front of the doorway. Looking
    // into the wall used to hide the entire tool stroke behind the back.
    if(action==='build'){
      // The cradle occupies the doorway. Give the whole beam room on
      // the apron at the side, even when another unit shares this lot.
      let children=0
      for(const q of w.people){
        if(q.age<3&&q.homeId&&q.activity!=='hospital'&&!(q.admittedUntil>w.time)&&homePoint(w,q.homeId).i===lot)children++
      }
      if(children){
        const edge=x+offset*59<24
        const u=edge?24:x+offset*59
        const v=y+(children>1||edge?64:18)
        return at(u,v,u-offset*14,v+13)
      }
      return at(x+offset*23*s,y+5*s,x+offset*6*s,y+14*s)
    }
    return at(x+offset*23*s,y+7,x,y-14)
  }
  if(['sing','court','social'].includes(action)){
    const [u,v]=commons[age],pair=p.companionId
    const key=pair?min(id,pair):id
    const angle=key*2.39996,d=action==='sing'?17:pair?46:67
    const x=u*2+d*cos(angle),y=v*2+d*.41*sin(angle)
    if(pair){
      const side=id<pair?1:-1
      return at(x+side*13,y+side*8,x-side*13,y-side*8)
    }
      // A soloist stands on the far edge of the gathering, looking out
      // across the listeners. Keep the near edge of the roof out of frame.
      if(action==='sing')return at(u*2+14*cos(angle),v*2-12,u*2,v*2+18)
    return at(x,y,u*2,v*2+4)
  }
  return null
}

// The local surface of each lot is rendered once per building milestone.
// Roof fibres, wood grain and masonry remain fixed while the camera moves.
const lotCache=new Map(),shelterCache=new Map()
let speckle
function textureHide(c){
  // One tiny repeating grain tile avoids a synchronous readback of
  // every large canvas as the builder adds each course of skins.
  if(!speckle){
    speckle=document.createElement('canvas')
    speckle.width=speckle.height=151
    const ctx=speckle.getContext('2d'),image=ctx.createImageData(151,151)
    let seed=2031
    const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    for(let i=0;i<image.data.length;i+=4){
      const grain=roll()+roll()-1,light=grain>0?255:0
      image.data[i]=image.data[i+1]=image.data[i+2]=light
      image.data[i+3]=Math.abs(grain)*24
    }
    ctx.putImageData(image,0,0)
  }
  c.save();c.resetTransform()
  c.globalCompositeOperation='source-atop'
  c.fillStyle=c.createPattern(speckle,'repeat')
  c.fillRect(0,0,c.canvas.width,c.canvas.height)
  c.restore()
}
const dark='#311e13',shade='#25160d95',cream='#ecd3a3'
function surface(key,seed,paint,cover,headroom=76){
  // Allow for the projecting poles of the higher reed roof. Keep at
  // most six detail canvases, each at most 1008 x 756 (17.5 MiB total).
  const fine=!!cover,cache=fine?shelterCache:lotCache
  if(cache.has(key))return cache.get(key)
  const el=document.createElement('canvas')
  el.width=fine?1008:320;el.height=fine?7*(headroom+20):288
  const c=el.getContext('2d',{willReadFrequently:true})
  if(fine)c.setTransform(7,0,0,7,64*7,headroom*7)
  else{c.translate(160,240);c.scale(2,2)}
  c.lineJoin=c.lineCap='round'
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function oval(x,y,a,b,color,rot=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,rot,0,2*PI);c.fill()
  }
  function path(color,width,...pts){
    c.beginPath()
    for(const pt of pts)c.lineTo(...pt)
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.closePath();c.fillStyle=color;c.fill()}
  }
  const fill=(color,...pts)=>path(color,0,...pts)
  function gradient(x,y,u,v,...colors){
    const g=c.createLinearGradient(x,y,u,v)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function beam(a,b,r=2.4,wood='#93653e'){
    path('#322016b0',r+.62,a,b)
    path(wood,r,a,b)
    path('#dabc88a0',r*.24,[a[0]-.35,a[1]-r*.27],[b[0]-.35,b[1]-r*.27])
  }
  function shadow(x,y,l,h,density=.63){
    c.save();c.translate(x,y);c.scale(l,h)
    const g=c.createRadialGradient(0,0,.2,0,0,1)
    g.addColorStop(0,'#150f08');g.addColorStop(.54,'#201508ac');g.addColorStop(1,'#26191200')
    c.globalAlpha=density;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  function rock(x,y,r){
    oval(x+1,y+1,r,r*.63,'#20150be0')
    const angle=rnd()*.6-.3
    if(!fine)return oval(x,y,r,r*.65,gradient(x-r*.4,y-r*.5,x+r*.23,y+r*.4,'#cdc2a7','#756957','#3a332c'),angle)
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r*.65)
    const rim=Array.from({length:12},(_,j)=>{
      const t=j*PI/6,q=.92+.13*cos(4*t+x)
      return [q*cos(t),q*sin(t)]
    })
    fill(gradient(-.4,-.77,.23,.62,'#cdc2a7','#756957','#3a332c'),...rim)
    fill('#f4e8c334',rim[6],rim[7],rim[8],rim[9],[.26,-.4],[-.27,-.29])
    fill('#1f170d43',rim[0],rim[1],rim[2],rim[3],[.36,.24])
    path('#38251b66',.05,rim[7],[-.48,-.41],[-.18,-.43])
    c.restore()
  }
  function stack(x,y,count){
    shadow(x+2,y,17,6)
    for(let i=0;i<count;i++){
      const u=x+(i%3)*4+floor(i/3)*1.7,v=y-3.1*floor(i/3)
      beam([u,v],[u+8+rnd()*4,v-6],3.4,'#674126')
      oval(u,v,1.65,1.75,rnd()>.5?'#e5b974':'#b48957')
      oval(u,v,.8,.98,'#60402b')
      if(fine){
        for(let j=1;j<=3;j++){
          c.beginPath();c.ellipse(u+.12,v,.46*j,.51*j,.13,.3*j,5.8)
          c.lineWidth=.11;c.strokeStyle='#3c1c0bc9';c.stroke()
        }
        path('#341d0f',.12,[u-1.56,v-.41],[u-.8,v-.25],[u-.32,v+.26])
      }
    }
  }
  paint({c,rnd,oval,path,fill,gradient,beam,shadow,rock,stack,fine})
  if(fine){
    textureHide(c)
    el.cover=cover
    if(cache.size>=6)cache.delete(cache.keys().next().value)
    cache.set(key,el)
    return el
  }
  // A little granular texture binds the model to the photographic plate.
  const image=c.getImageData(0,0,320,288),d=image.data
  for(let i=0;i<d.length;i+=4)if(d[i+3]>180){
    const grain=(rnd()+rnd()-1)*26
    d[i]+=grain;d[i+1]+=grain;d[i+2]+=grain
  }
  c.putImageData(image,0,0)
  // A compact opacity map for pointer hits, built from the existing
  // pixels once. Do not read the composited island back on every frame.
  if(String(key).startsWith('house.')){
    const mask=el.cover=new Uint8Array(160*144)
    for(let v=0;v<144;v++)for(let u=0;u<160;u++){
      mask[v*160+u]=d[((v*2+1)*320+u*2+1)*4+3]>225?1:0
    }
  }
  if(cache.size>=80)cache.delete(cache.keys().next().value)
  cache.set(key,el)
  return el
}

// Height, spread, ridge half-length, lean, arch, door opening and hide palette.
// A sapling shelter can be a low bent bower, a ridge shelter or a tied tripod.
const frames=[
  [48,45,16,-3,.42,-12,13,0],[60,40,3,6,.11,9,10,1],
  [49,40,11,-2,.28,-2,12,2],[51,43,8,-4,.34,12,11,1],
  [53,43,17,4,.09,-13,15,2],[57,43,7,-7,.25,7,10,0],
  [46,44,11,-4,.62,4,16,2],[51,39,14,-3,.22,-10,12,0],
  [48,43,18,4,.14,1,12,0],[52,41,4,7,.53,-9,11,1],
  [60,42,6,5,.04,8,13,0],[49,41,10,2,.37,2,11,1]
]
const hides=[
  ['#a47755','#d6b48e','#875339','#ac805d','#e1c298'],
  ['#7c4328','#b77848','#ba9371','#693b2a','#a35b37'],
  ['#d3b990','#c6a779','#916147','#dcc8a9','#a18a6d']
]
function hideShelter(tools,index,phase){
  const {c,rnd,oval,path,fill,gradient,shadow,rock,stack,fine}=tools
  // Keep the original shelter's layout, colour and lighting stable at
  // all distances. Bark, hair and stitching use an independent stream.
  let detailSeed=2153+index*709
  const fleck=()=>((detailSeed=Math.imul(detailSeed,1664525)+1013904223>>>0)/4294967296)
  const [height,radius,ridge,lean,bow,door,opening,tone]=frames[index]
  const slope=index%3===0?.22:index%3===1?-.27:.10
  const back=lean-ridge,front=lean+ridge
  const rim=x=>-12+12*Math.sqrt(max(0,1-(x/radius)**2))
  // Sag between poles, a bent lower section, and a high side on the ridge.
  function surfacePoint(u,v){
    const angle=u*PI/2
    const spread=v+bow*sin(PI*v)*.58
    const x=(lean+ridge*u)*(1-spread)+radius*sin(angle)*spread
    const y=(-height+slope*u*ridge+2.2*(1-u*u))*(1-v)+v*rim(radius*sin(angle))
    const fold=sin(10*u+index+v*1.3)*sin(v*PI)
    return [x+fold*1.45,y+fold*.95+v*v*sin(11*u+index)*1.2]
  }
  function sapling(points,width,wood='#7a5434'){
    path('#271a10dd',width+.68,...points)
    path(wood,width,...points)
    path('#e7c89a97',width*.29,...points.map(([x,y])=>[x-width*.24,y-.45]))
    if(!fine)return
    for(let i=1;i<points.length;i++){
      const [u,v]=points[i-1],dx=points[i][0]-u,dy=points[i][1]-v,len=Math.hypot(dx,dy)
      if(!len)continue
      const grain=(t,k)=>[u+dx*t+dy*k/len,v+dy*t-dx*k/len]
      for(let j=0;j<1.7*len;j++){
        const t=fleck()*.93,k=(fleck()-.5)*width*.89
        const end=min(1,t+(.8+fleck()*3.7)/len)
        path(j%4?'#32180976':'#f9dabd90',.08+fleck()*.13,
          grain(t,k),grain((t+end)*.5,k+.17),grain(end,k-.04))
      }
    }
    const [u,v]=points.at(-1)
    oval(u,v,width*.45,width*.28,'#d4ac79',-.27)
    oval(u+.12,v,width*.28,width*.14,'#80512b',-.27)
  }
  function cord(x,y,n=4){
    for(let j=0;j<n;j++){
      const v=y+(j-n*.5)*.59
      const from=[x-2.25-fleck()*.5,v+.14],to=[x+2.52,v+.69-fleck()*.65]
      const bend=[x+.24,v+.64]
      path('#271506bf',.83,from,bend,to)
      path('#b4824c',.5,from,bend,to)
      path('#ffe1a1bb',.17,from,[x+.14,v+.43],to)
    }
    path('#392515',.72,[x+1.51,y-1.14],[x-1.48,y+1.21],[x-1.94,y+2.06],[x-1.12,y+4.61])
    path('#d4ac72',.31,[x+1.39,y-1.29],[x-1.67,y+1.12],[x-2,y+2.01],[x-1.3,y+4.61])
    path('#af8154',.29,[x-.96,y+.81],[x-.55,y+3.04],[x-.11,y+3.97])
  }
  function binding([x,y]){
    const n=3+floor(rnd()*3)
    for(let j=0;j<n;j++){
      const v=y+(j-n*.5)*.87
      path(j%2?'#463021':'#bf9865',.86,[x-2-rnd(),v],[x+2.5,v+(rnd()-.5)*2])
    }
  }
  shadow(4,-9,radius*1.19,20,.86)
  shadow(21,-2,radius*1.16,15,.43)
  const frame=[-1,-.67,-.36,.04,.4,.71,1]
  for(let i=0;i<frame.length;i++){
    if(i%2&&phase<.21)continue
    const a=frame[i]
    sapling([surfacePoint(a,1),surfacePoint(a,.57),surfacePoint(a,.24),surfacePoint(a,0)],1.6+rnd()*.89)
  }
  const crest=[back,-height-ridge*slope],tip=[front,-height+ridge*slope]
  const joints=ridge>10?[crest,tip]:[[lean,-height]]
  if(phase>.18)sapling([crest,[lean,-height+2],tip],2.36)
  for(const [x,y] of joints){
    const left=4+rnd()*6,right=2+rnd()*7
    sapling([[x-3,y+5],[x+left*.83,y-left]],1.97)
    sapling([[x+2,y+4],[x-right*.62,y-right]],2.42,'#9d7650')
    binding([x,y+1])
  }
  if(phase<.32)return
  // Skins wrap around the frame in overlapping courses. The edges are
  // chipped, and folds taper toward the supporting poles rather than radiate.
  const material=hides[tone]
  function pelt(a,b,top,bottom,color){
    const pts=[]
    const edge=(a,b,v,rag)=>Array.from({length:15},(_,i)=>{
      const u=a+(b-a)*i/14
      const [x,y]=surfacePoint(u,v)
      return [x+(rnd()-.5)*rag*.63,y+(rnd()-.5)*rag]
    })
    pts.push(...edge(a,b,top,1.7))
    for(let j=1;j<10;j++)pts.push(surfacePoint(b,top+(bottom-top)*j/10))
    const hem=edge(b,a,bottom,3.6)
    pts.push(...hem)
    for(let j=9;j>=1;j--)pts.push(surfacePoint(a,top+(bottom-top)*j/10))
    fill(color,...pts)
    c.save();c.clip()
    const start=surfacePoint((a+b)/2,top),end=surfacePoint((a+b)/2,bottom)
    const fade=gradient(...start,...end,'#fff4d02b','#b9875a0c','#160a0352')
    c.fillStyle=fade;c.fillRect(-55,-80,110,96)
    for(let j=0;j<12;j++){
      const u=a+(b-a)*rnd(),f=top+(bottom-top)*rnd()*.7
      const p=surfacePoint(u,f),q=surfacePoint(u+.031,f+.24)
      const [x,y]=surfacePoint(u+(rnd()-.5)*.14,bottom+.05)
      fill(j%2?'#2e150d29':'#f9d6ad24',p,q,[x,y])
      path('#3b201b2d',.35+rnd()*.4,p,[q[0]-1,q[1]],[x,y])
    }
    for(let j=0;j<40;j++){
      const [x,y]=surfacePoint(a+(b-a)*rnd(),top+(bottom-top)*rnd())
      oval(x,y,.5+rnd()*2,.75+rnd()*3,rnd()>.5?'#2f1c1319':'#f2d39b15',rnd()*.9-.4)
    }
    if(fine){
      // Short tufts follow the fall of each skin. An inset shadow
      // under each overlapping edge gives the lacing some thickness.
      const side=Array.from({length:13},(_,j)=>surfacePoint(a,top+(bottom-top)*j/12))
      path('#3e170e39',1.15,...side)
      path('#fbd59d8c',.42,...side.map(([x,y])=>[x+.58,y]))
      for(let pass=0;pass<3;pass++){
        c.beginPath()
        for(let j=0;j<137*(bottom-top);j++){
          const u=a+(b-a)*fleck(),v=top+(bottom-top)*fleck()
          const [x,y]=surfacePoint(u,v),[e,f]=surfacePoint(u,v+.01+.044*fleck())
          c.moveTo(x,y);c.lineTo(e+fleck()*.55-.28,f)
        }
        c.strokeStyle=pass?'#41230f38':'#fff3d95c';c.lineWidth=.11+pass*.047;c.stroke()
      }
    }
    c.restore()
    if(fine&&a>-.99){
      const length=(bottom-top)*height
      for(let j=2.5;j<length-1;j+=1.89+fleck()*1.26){
        const [x,y]=surfacePoint(a,top+j/height)
        const l=[x-.56-fleck()*.52,y+fleck()*.58],r=[x+.6+fleck()*.47,y-fleck()*.73]
        oval(...l,.29,.27,'#431d0dbb')
        oval(...r,.29,.27,'#421d0dbb')
        path('#301606ba',.43,l,[x,y+.15],r)
        path('#f7cd88b5',.21,l,[x,y-.08],r)
      }
    }
    path('#29150b85',1.13,...hem)
    path('#ebc59262',.61,...hem.map(([x,y])=>[x,y-.8]))
    if(fine)for(let j=1;j<hem.length;j++){
      const [x,y]=hem[j-1],[u,v]=hem[j]
      for(let k=0;k<5;k++){
        const t=fleck(),e=x+t*(u-x),f=y+t*(v-y)
        path(k%2?'#3922119e':'#bb8a58ae',.16,[e,f-.32],[e+.41,f+fleck()*1.14])
      }
    }
    for(let j=1;j<hem.length-1;j+=2){
      const [x,y]=hem[j]
      path('#412817a1',.63,[x-.56,y-2],[x+.5,y+1])
    }
  }
  const spans=[-1,-.67+rnd()*.2,-.21+rnd()*.16,.2+rnd()*.22,.69+rnd()*.13,1]
  const count=min(5,Math.ceil((phase-.31)*8.1))
  for(let j=0;j<count;j++){
    const a=spans[j],b=spans[j+1]
    pelt(a,b+.025,0,1,material[(j+index)%5])
    if(j>0&&j<4)pelt(a-.075,b+.04,0,.41+.24*rnd(),material[(j+index+3)%5])
  }
  // A continuous gradient gives all the skins the same direction of light.
  if(count===5){
    const hull=[]
    for(let j=0;j<=12;j++)hull.push(surfacePoint(-1,j/12))
    for(let j=1;j<=24;j++)hull.push(surfacePoint(j/12-1,1))
    for(let j=11;j>=0;j--)hull.push(surfacePoint(1,j/12))
    fill(gradient(-radius*.7,-height*.81,radius*.73,-7,'#fff2c945','#9c704605','#1b0d0680'),...hull)
  }
  if(fine)for(const [x,y] of joints)cord(x,y+.17)
  if(phase>.65){
    const left=door-opening,right=door+opening
    const h=height*.66
    const at=rim(door)
    const outer=[[left-1,at],[left+1,-h*.56],[door-6,-h],[door+5,-h+1],[right-2,-h*.61],[right,at]]
    fill(gradient(door,-h,door,at,'#130d09','#281c14','#5d402a'),...outer)
    c.save();c.clip()
    oval(door+1,at,opening*1.16,4.55,'#8e6c4b')
    for(let i=0;i<6;i++)oval(door-7+rnd()*14,at-2-rnd()*4,1+rnd()*4,1.5,i%2?'#7a5f45':'#493224')
    if(fine){
      for(let j=0;j<134;j++){
        const x=left+fleck()*opening*2,y=at-5.3+fleck()*5.7
        path(j%4?'#341e11b0':'#edc07ea3',.1+.19*fleck(),[x,y],[x+fleck()*6,y+fleck()*2-1])
      }
      c.fillStyle=gradient(left,0,right,0,'#1c0b05df','#1c0c050a','#0d0805bc')
      c.fillRect(left-1,-h,2*opening+2,h+1)
    }
    if(index%3===1){
      const low=at-7
      sapling([[left,low],[right,low-1]],1.9)
      for(let j=0;j<3;j++)oval(left+6+j*4,low-3,2.6,3,'#563a22')
    }
    c.restore()
    for(const side of [-1,1]){
      const x=door+opening*side
      const support=[[x+side*.6,at+1],[x-side*.9,-h*.39],[x-side*3,-h*.76],[door+side*4,-h-2]]
      sapling(support,2.2+1.33*rnd(),side===1?'#765638':'#af8860')
      if(side===(index%2?-1:1)){
        // One open flap is rolled and tied back, the other hangs loose.
        fill(gradient(x,-h,x,at,'#60351f','#cc9a69','#7b4326'),
          [door+side*2,-h-3],[x+8*side,-h*.67],[x+5*side,-h*.34],[x+side,-h*.42],
          [door+side*4,-h*.77])
        binding([x+side*3,-h*.42])
        if(fine){
          for(let i=0;i<6;i++){
            const q=x+side*(i+1.2)
            path(i%2?'#3016077a':'#ffe4a873',.25,[q,-h*.67],[q-.7*side,-h*.53],[x+side*(i*.44+1),-h*.42])
          }
          cord(x+side*3,-h*.42,5)
        }
      }
    }
    sapling([[left+2,-h+1],[door,-h-1],[right-1,-h+4]],1.7)
    if(fine)for(const side of [-1,1])cord(door+side*5.1,-h+(side<0?-.19:1),3)
    for(let j=0;j<3;j++){
      const u=door+2+j*2.2
      path('#a48864',.86,[u,-h+1],[u+.8,-h+5+rnd()*4])
    }
  }
  if(phase>.83){
    for(let j=0;j<11;j++){
      const x=radius*(rnd()*2-1)
      if(Math.abs(x-door)>opening)rock(x,rim(x)+.8,1.6+rnd()*3.6)
    }
    if(index%3===0)stack(-39,0,3+index%4)
    if(index%3===1){
      const a=surfacePoint(-.63,.41)
      sapling([a,[-radius-3,-7]],1.87)
      path('#775439',.85,a,[-radius-9,-4])
      rock(-radius-8,-4,2.75)
    }
  }
}


function camp(tools,level,phase,variation){
  const {rnd,oval,path,fill,gradient,beam,rock}=tools
  const h=71+variation*2,wall=27,apex=[0,-h],width=38
  const base=(a,r=width,lift=wall)=>[r*cos(a),-13+sin(a)*r*.35-lift]
  oval(0,-13,width,14,'#342216b6')
  if(phase<.08)return
  // Free-standing tripod and poles are tied together before cladding begins.
  for(let i=0;i<12;i++){
    if(i%4&&phase<.21)continue
    const a=i*PI/6
    const foot=base(a,width,0),tip=[apex[0]-cos(a)*6,apex[1]-8+2*rnd()]
    beam(foot,tip,1.7+rnd())
  }
  for(let i=0;i<4;i++)path('#dfc08c',.6,[apex[0]-5,-h+i],[apex[0]+3,-h+1+i])
  if(phase>.24){
    const top=-13-clamp((phase-.24)*4)*wall
    fill(gradient(-39,top,36,-7,'#a78150','#ba9156','#744821','#402515'),
      [-38,top],[38,top],[38,-13],[30,-6],[14,-1],[-12,-1],[-31,-6],[-38,-13])
    for(let i=0;i<22;i++){
      const u=-37+i*3.4
      path('#3c210d6e',.65,[u,top],[u,-1-u*u*.008])
    }
    if(phase>.44){
      for(const u of [-28,-9,10,26])beam([u,top],[u,-1-u*u*.008],2.25)
      fill('#22160e',[-8,-26],[9,-26],[9,-1],[-8,-1])
    }
    if(phase<.5)return
  }
  const cover=clamp((phase-.49)*2)
  const n=24
  const radius=width+7
  // Each panel is shaded by the orientation of the skin to the afternoon sun.
  for(let i=0;i<n;i++){
    if(i/n>cover||!cover)break
    const a=i*PI/n,b=(i+1)*PI/n
    const left=base(a,radius),right=base(b,radius)
    const sun=sin((a+b)*.5-.45)*.69+.26
    const col=floor(38+sun*108+rnd()*13)
    const cloth=gradient(...apex,...right,
      '#dcc181',
      'rgb('+floor(col*1.42)+','+floor(col*.97)+','+floor(col*.60)+')',
      'rgb('+floor(col*1.16)+','+floor(col*.73)+','+floor(col*.39)+')')
    const mid=[(left[0]+right[0])/2,(left[1]+right[1])/2+1+rnd()*3]
    fill(cloth,apex,left,mid,right)
    for(let j=0;j<14;j++){
      const k=rnd(),u=left[0]+(right[0]-left[0])*k,v=left[1]+(right[1]-left[1])*k
      const f=.08+.88*rnd(),g=min(1.04,f+.2+rnd()*.37)
      const at=d=>[apex[0]+(u-apex[0])*d,apex[1]+(v-apex[1])*d]
      path(j%2?'#36211156':'#fff1b65c',.44+rnd()*.49,at(f),at(g))
    }
  }
  if(phase>.86){
    for(let i=1;i<=6;i++){
      const a=i*PI/7
      beam(base(a,37,0),base(a,39,19),1.6)
    }
    for(let i=0;i<24;i++){
      const a=i*PI/24
      path('#68401d',1.45,base(a,42,26),base(a+.14,42,26))
    }
  }
  if(level>0){
    for(let i=0;i<15;i++){
      const [x,y]=base(PI*(i+.25)/15,width+rnd()*5,0)
      if(Math.abs(x)>12)rock(x,y,1.45+rnd()*2.5)
    }
  }
}

function dwelling(tools,era,level,phase,variant){
  const {rnd,path,fill,gradient,beam,oval}=tools
  const modern=era>7,flat=modern||era===2,brick=era===7
  const width=66,depth=41,wall=30+(brick||modern?15:0)+max(0,level-1)*2.3
  const p=(x,y,z=0)=>[(x-width/2)*.94+(y-depth/2)*.56,(x-width)*.227-y*.46-z]
  const plane=(color,z,inset=0)=>fill(color,p(inset,inset,z),p(width-inset,inset,z),
    p(width-inset,depth-inset,z),p(inset,depth-inset,z))
  const wood=modern?'#756b59':'#754424',trim=modern?'#ced6d7':'#c7995d'
  const paint=brick?'#a65835':modern?['#c0bab0','#b09879','#939895','#c2c7be'][variant]:era===2?'#c49158':era===5?'#c1aa86':'#e4cca6'
  plane('#5d4731',1,-1)
  plane('#ad926e',2,1)
  if(phase<=.09)return
  for(const x of [0,20,44,width])for(const y of [0,depth])beam(p(x,y),p(x,y,wall),2.5,wood)
  if(phase<=.16)return
  for(const y of [0,depth])beam(p(0,y,wall),p(width,y,wall),2,wood)
  for(const x of [0,width])beam(p(x,0,wall),p(x,depth,wall),2,wood)
  if(phase<=.24)return
  const rise=wall*clamp((phase-.18)/.42)
  plane('#382317',rise,0)
  fill(gradient(-19,-rise,-27,-5,paint,paint,'#84674e'),
    p(0,0),p(0,0,rise),p(width,0,rise),p(width,0))
  fill(gradient(20,-20,43,-20,brick?'#542c20':modern?'#626c70':'#735139',brick?'#733b26':'#967653'),
    p(width,0),p(width,0,rise),p(width,depth,rise),p(width,depth))
  for(let z=2;z<rise;z+=brick?2.7:5.2){
    path('#321c154b',.64,p(0,0,z),p(width,0,z),p(width,depth,z))
    if(!modern)for(let x=4+rnd()*7;x<width;x+=10)path('#3d221537',.74,p(x,0,z),p(x,0,min(rise,z+4)))
  }
  if(era===5||era===6||era===3){
    for(const x of [1,21,43,65])beam(p(x,0),p(x,0,rise),1.9,'#68462d')
  }
  const pane=(x,y,w,h,z=6)=>{
    const q=(i,j)=>p(x+i,y,j+z)
    const glass=gradient(...q(0,h),...q(0,0),modern?'#a3c5d0':'#37291e',modern?'#405463':'#140e09','#5c4833')
    fill(glass,q(0,0),q(w,0),q(w,h),q(0,h))
    path('#4b3d2f',.82,q(0,0),q(0,h),q(w,h),q(w,0))
    path(trim,.9,q(0,0),q(w,0))
    if(w>7){
      path(wood,.91,q(w*.48,h),q(w*.48,0))
      path(trim,.77,q(0,h*.63),q(w,h*.63))
    }
  }
  if(rise>11){
    pane(26,-.5,13,min(rise-2,23),1)
    for(const x of [6,48])pane(x,-.5,12,min(rise-11,13),10)
    for(const y of [6,23]){
      const z=min(rise-1,24)
      fill('#261f1f',p(width,y,8),p(width,y+10,8),p(width,y+10,z),p(width,y,z))
      path('#988775',.65,p(width,y,8),p(width,y+10,8))
    }
    if(rise>37)for(const x of [6,26,48])pane(x,-.4,12,min(12,rise-30),28)
  }
  if(phase<.58)return
  if(modern){
    // Continuous shaded glass, vertical mullions and planted sun balconies.
    for(const z of [0,wall*.5]){
      const high=z+wall*.5-2
      fill(gradient(...p(0,0,high),...p(0,0,z),'#132023','#596465','#274048'),
        p(0,0,z),p(0,0,high),p(width,0,high),p(width,0,z))
      fill('#1c2726',p(width,0,z),p(width,depth,z),p(width,depth,high),p(width,0,high))
      for(let x=0;x<=width;x+=6){
        path(x%18?'#a7a597':'#e6d6b6',x%18?.77:1.8,p(x,0,z),p(x,0,high))
        if(rnd()<.26)path('#f3cb898a',1.5,p(x+2,0,z+2),p(x+2,0,high-4))
      }
      for(let y=0;y<=depth;y+=5)path('#ac9a82',.79,p(width,y,z),p(width,y,high))
      plane(era===9?'#efece0':'#c8bdac',high,-3)
      path('#37291a',1.86,p(-3,-3,high-2),p(width+3,-3,high-2),p(width+3,depth,high-2))
      for(let i=0;i<24;i++){
        const x=(variant%2?38:4)+rnd()*22
        oval(...p(x,-3,high+rnd()*3),2.3,1.87,i%2?'#799247':'#3b5928')
      }
    }
  }
  if(flat){
    plane('#3e3226',wall+1,-2)
    plane(phase<.76?'#66513d':modern?'#ebeddf':'#f0c689',wall+3,-2)
    if(phase>.79){
      plane(modern?'#879da1':'#b59463',wall+4,3)
      if(modern){
        for(let i=0;i<3;i++){
          const x=6+i*13
          fill('#2e465b',p(x,7,wall+6),p(x+11,7,wall+6),p(x+11,30,wall+10),p(x,30,wall+10))
          for(let j=1;j<5;j++)path('#bed2d59c',.56,p(x,7+j*4,wall+6+j*.7),p(x+11,7+j*4,wall+6+j*.7))
        }
        for(let i=0;i<20;i++)oval(...p(47+rnd()*10,8+rnd()*21,wall+6),2,2,i%2?'#7b8f48':'#465e33')
        if(era===9){
          for(const z of [wall+4,wall*.55,5])path('#5cd8db',1.17,p(0,0,z),p(width,0,z),p(width,depth,z))
        }
      }else{
        for(let n=0;n<4;n++)beam(p(4+n*17,28,wall+6),p(4+n*17,28,wall+14),1.88)
        fill('#d8af71',p(4,4,wall+9),p(56,4,wall+9),p(56,28,wall+15),p(4,28,wall+15))
      }
    }
  }else{
    const h=wall+(brick?17:23)
    for(let x=0;x<=width;x+=11){
      beam(p(x,-2,wall),p(x,depth/2,h),1.7)
      beam(p(x,depth/2,h),p(x,depth+2,wall),1.7)
    }
    if(phase<.71)return
    const slate=brick||era===5&&variant===1
    const tile=gradient(...p(0,20,h),...p(0,-5,wall),...(slate?
      ['#737779','#48494b','#39332c']:['#d58b58','#944222','#69311e']))
    fill(wood,p(width,0,wall),p(width,depth,wall),p(width,depth/2,h))
    const x=-4+(width+8)*clamp((phase-.68)/.28)
    fill(tile,p(-4,-4,wall),p(x,-4,wall),p(x,20,h),p(-4,20,h))
    for(let i=-3;i<x;i+=2.85){
      path('#24140d86',1,p(i,-4,wall),p(i,20,h))
      path('#f4d9a47d',.9,p(i+.88,-4,wall),p(i+.88,20,h))
    }
    for(let j=0;j<6;j++)path('#2f130d91',.62,p(-4,-4+4*j,wall+j*(h-wall)/6),p(x,-4+4*j,wall+j*(h-wall)/6))
    beam(p(-4,-4,wall),p(x,-4,wall),2.2,'#563823')
    beam(p(-4,20,h),p(x,20,h),2.2,slate?'#6a6d70':'#bb6637')
    if(era===4||era===6){
      for(const u of [2,20,44,64])beam(p(u,-4,1),p(u,-4,wall-2),2.95,'#f3e2c1')
    }
    if((brick||level>=3)&&phase>.87){
      fill('#82452b',p(47,12,h-6),p(54,12,h-6),p(54,12,h+9),p(47,12,h+9))
      beam(p(46,12,h+9),p(55,12,h+9),2.3,'#b98760')
    }
  }
}

export function homeImage(era,h,index,close=false){
  const level=h.level||0, phase=level?1:floor(h.progress*12)/12, variant=index%4
  const scaffolding=level?floor(h.progress*6):0
  const style=era===0?index:variant
  const key=['house',era,style,level,phase,scaffolding].join('.')
  // Always use the same pointer and depth mask on both sides of the
  // zoom threshold. Small hairs must never make someone unselectable.
  const fine=close&&era<=1
  if(fine&&shelterCache.has(key))return shelterCache.get(key)
  const cover=fine?homeImage(era,h,index).cover:null
  return surface(key,86+era*17+style*138,tools=>{
    const {c,rnd,shadow,path,oval,rock,beam,stack}=tools
    if(era!==0&&variant%2)c.scale(-1,1)
    if(era!==0||phase<=.09){
      shadow(9,-7,58,25,.8)
      if(phase>.2){
        if(era===1)shadow(10,-3,49,16,.41)
        else shadow(23,-2,55,19,.41)
      }
    }
    if(era<4){
      for(let i=0;i<47;i++){
        const a=i*2.4,r=38+rnd()*9
        oval(r*cos(a),-12+r*.36*sin(a),1+rnd()*3,1+rnd(),i%2?'#b98d5f77':'#5f432a85')
      }
    }
    if(phase<=.09){
      if(era===0){
        // Picked branches roughly outline the floor of a new shelter.
        const dir=index%2?1:-1
        for(let j=0;j<5;j++){
          const x=(j-2)*14+rnd()*4,y=-4-rnd()*15
          rock(x,y,2+rnd()*2)
          beam([x,y],[x+dir*rnd()*5,y-6-rnd()*11],1.5+rnd())
        }
        stack(-11+dir*16,1,3+index%6)
        return
      }
      // The corner stakes and small timber pile mark a claimed, unbuilt lot.
      for(const y of [-18,0]){
        path('#d0b788',1,[-33,y-9],[34,y-6])
        for(const x of [-33,34])beam([x,y+3],[x,y-10],2)
      }
      stack(-22,1,7)
      for(let j=0;j<5;j++)rock(11+rnd()*13,-2-rnd()*5,1.4+rnd()*2)
      return
    }
    if(era===0)hideShelter(tools,index,phase)
    else if(era===1)roundhouse(tools,level,phase,variant)
    else if(era===3)camp(tools,level,phase,variant)
    else dwelling(tools,era,level,phase,variant)
    if(phase<1||level>1)stack(-36,3,level>2?8:5)
    // Improvements accumulate, while an active extension keeps its scaffold.
    if(level>=3)for(let i=0;i<3;i++){
      const x=21+8*i
      rock(x,2,3)
      beam([x,3],[x,-10],1.7)
      if(i)beam([x-8,-7],[x,-7],1.65)
    }
    if(level>=4){
      const fabric=era>6?'#66818b':'#a87741'
      for(const x of [-40,-21])beam([x,4],[x,-21],2.25)
      tools.fill(fabric,[-43,-20],[-18,-19],[-5,-30],[-32,-34])
      path('#e6c98a',1,[-42,-20],[-18,-19],[-5,-30])
    }
    if(level>=5){
      for(const x of [43,54])beam([x,0],[x,-27],2.3)
      beam([39,-26],[56,-26],2.2)
      for(const x of [43,48,53])path('#c1a678',2.1,[x,-26],[x,-11])
    }
    if(scaffolding>0){
      const h=12+7*scaffolding
      for(const x of [9,39])beam([x,1],[x,-h],1.6)
      for(let j=0;j<scaffolding;j++)beam([7,-4-7*j],[42,-4-7*j],1.5)
      beam([8,-h],[39,0],1.32)
    }
  },cover,era===1?88:76)
}

// The strips share a bed of earth, irrigation channels and a grassy verge.
// Paint this once per era, leaving the changing crops on separate layers.
let land
function paintFarmland(c,era,wet){
  if(land?.era!==era){
    const row=farms[era],x=row[0][0]*2-33,y=row[0][1]*2-21
    const width=2*(row.at(-1)[0]-row[0][0])+66,height=2*(row.at(-1)[1]-row[0][1])+42
    const tile=document.createElement('canvas')
    tile.width=(width+48)*3;tile.height=(height+48)*3
    const ctx=tile.getContext('2d')
    ctx.scale(3,3);ctx.translate(24,24)
    let seed=103
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const dot=(a,b,rx,ry,color)=>{
      ctx.beginPath();ctx.fillStyle=color
      ctx.ellipse(a,b,rx,ry,0,0,PI*2);ctx.fill()
    }
    const line=(a,b,u,v,l,color)=>{
      ctx.lineWidth=l;ctx.strokeStyle=color
      ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(u,v);ctx.stroke()
    }
    const gradient=ctx.createLinearGradient(0,0,0,height)
    gradient.addColorStop(0,'#443620');gradient.addColorStop(.6,'#92774a');gradient.addColorStop(1,'#756239')
    ctx.fillStyle=gradient;ctx.shadowColor='#1c130fcc';ctx.shadowBlur=24
    ctx.beginPath();ctx.roundRect(0,0,width,height,9);ctx.fill();ctx.shadowBlur=0
    for(let i=0;i<3300;i++){
      const a=rand()*width,b=rand()*height
      dot(a,b,.2+rand()*2.2,.4+rand()*.9,rand()<.46?'#38260e68':'#dabb854e')
    }
    for(const yy of [...new Set(row.map(r=>r[1]))].slice(1)){
      const b=2*yy-y-(row[1][0]-row[0][0])*.65
      line(0,b+1,width,b+1,5,'#4b361f')
      line(0,b,width,b,3.2,'#525b4c')
      for(let i=0;i<54;i++){
        const a=rand()*width
        line(a,b,a+1+rand()*6,b+rand()-.5,.46,rand()>.5?'#c4d3ac8a':'#a9c6c278')
      }
    }
    for(let i=0;i<1200;i++){
      const d=rand(),top=d<.33,bottom=d>=.33&&d<.66
      const a=top||bottom?rand()*width:(d<.83?0:width)+(rand()-.5)*9
      const b=top||bottom?(top?0:height)+rand()*8-4:rand()*height
      const color=['#b0a04e','#52602c','#777338','#5f632c','#a68956'][floor(rand()*5)]
      dot(a,b,1+rand()*3.6,.5+rand()*1.8,color+'bb')
      line(a,b,a+rand()*4-2,b-rand()*5,.7,color)
    }
    if(era<7){
      ctx.lineCap='round'
      for(let u=8;u<width-12;u+=19){
        line(u,1,u-2,-10,2.7,'#372412')
        line(u-.5,0,u-2.5,-10,.86,'#bd9665')
        if(u+19<width-12){
          line(u-1,-5,u+18,-5,2.1,'#4e351e')
          line(u-1,-6,u+18,-6,.7,'#c4a674')
        }
      }
    }
    land={era,x,y,width,height,tile}
  }
  const {tile,x,y,width,height}=land
  c.drawImage(tile,x-24,y-24,width+48,height+48)
  if(wet){
    c.fillStyle='#355d692e'
    c.beginPath();c.roundRect(x,y,width,height,8);c.fill()
  }
}
export function fieldImage(h,index,era,close=false,beds=null){
  if(era)return cultivatedField(h,index,era,close,beds)
  return surface('wild.'+index,71+index*501,({rnd,shadow,fill,oval,gradient})=>{
    // Uneven clusters of brambles, lower herbs and dry grass at each patch.
    const n=2+index%3, size=.8+rnd()*.38
    const leaf=index%3===1?['#364426','#506435','#808745','#acac60']:['#393e1c','#52632a','#777e39','#a0a34e']
    const fruit=index%3===0?'#813c26':index%3===1?'#43313b':'#915322'
    for(let k=0;k<n;k++){
      const x=(k*19+index*3)%30-15+rnd()*6-3,y=-6+k*3+rnd()*3,r=(7+rnd()*5)*size
      shadow(x+3,y+1,r*1.8,r*.7,.64)
      for(let i=0;i<18;i++){
        const u=x+(rnd()-.5)*r*2.6,v=y+(rnd()-.5)*r*.6
        const s=rnd()*7-3.5,h=2+rnd()*8
        fill(i%3?'#67632bc2':'#b5a966a0',[u-1,v],[u+1,v],[u+s*.4,v-h*.71],[u+s,v-h])
      }
      oval(x,y-r*.38,r*.9,r*.72,gradient(x-3,y-r,x+2,y+4,leaf[2],leaf[1],'#282614'))
      for(let j=0;j<39;j++){
        const a=j*2.4,d=Math.sqrt(rnd())*r
        const u=x+cos(a)*d,v=y-r*.62+sin(a)*d*.78
        const light=clamp((y-v)/r*.65+(x-u)/r*.28+rnd()*.45-.12)
        oval(u,v,1.55+rnd()*1.24,1.21,leaf[floor(light*3.45)],a)
        if(j%11===0&&light>.25){
          oval(u,v+1.1,1.33,1.18,'#2f1811b6')
          oval(u-.22,v+.71,1.08,1.02,fruit)
          oval(u-.52,v+.18,.52,.41,'#e8b777af')
        }
      }
    }
  })
}

function toolsImage(age,n){
  return surface('craft-'+age+'-'+n,217+age,({c,oval,fill,gradient,beam,rock,path,shadow,rnd})=>{
    shadow(7,1,55,13,.83)
    function stone(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s)
      oval(1,0,6,2,'#1a110a99')
      fill('#4a4749',[-6,-4],[-1,-11],[4,-8],[6,-3],[2,0],[-5,-1])
      fill('#d6cabc',[-6,-4],[-1,-11],[3,-8],[-2,-5])
      fill('#999693',[-2,-5],[3,-8],[6,-3],[2,-2])
      path('#eee6d4',.6,[-6,-4],[-2,-5],[3,-8]);c.restore()
    }
    function jar(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s)
      shadow(1,0,14,5)
      const clay=gradient(-10,-9,10,-9,'#98552c','#d89861','#955026','#482210')
      oval(0,-10,11,11,clay)
      c.fillStyle=clay;c.fillRect(-7,-23,14,8)
      oval(0,-23,8,3,'#fbca89');oval(0,-23,6.3,2.1,'#401e12')
      for(let j=0;j<2;j++)for(let i=-9;i<9;i+=4)path('#703619',.83,[i,-15+j*4],[i+2,-12+j*4],[i+4,-15+j*4])
      c.restore()
    }
    if(age&&n===3){
      for(let j=0;j<2;j++)beam([-47,-15-j*11],[42,-15-j*11],2.4)
      for(let i=-42;i<45;i+=14)beam([i,-7],[i,-30+rnd()*4],3.4)
    }
    if(!age&&n>=2){
      for(const dir of [-1,1]){
        beam([dir*25,-1],[dir*21,-42],2.5)
        beam([dir*29,-12],[dir*21,-40],2.2)
      }
      beam([-27,-36],[26,-36],2.3)
      fill(gradient(-20,-35,12,-10,'#e7b575','#bf844d','#85502b'),[-18,-35],[-10,-32],[1,-33],[17,-35],[13,-23],[17,-11],[5,-15],[-5,-12],[-16,-14],[-12,-24])
      for(let j=0;j<6;j++){
        path('#f1d395',.55,[-15+6*j,-37],[-15+6*j,-31])
        path('#704426',.65,[-10+j*4,-24],[-8+j*4,-21])
      }
      if(n===3)for(let i=0;i<3;i++){
        const x=21+i*6
        beam([x,2],[x+7,-45-i*3],1.8)
        stone(x+7,-44-i*3,.54)
      }
    }
    // Raised stump with a pale end-grain surface and obsidian flakes.
    const bark=gradient(-24,0,4,0,'#522f18','#ad7142','#75431e','#39200f')
    oval(-10,-1,14,6,bark);c.fillStyle=bark;c.fillRect(-24,-13,28,13)
    for(let i=-22;i<4;i+=3)path('#41200c89',.6,[i,-10],[i+rnd(),-2])
    oval(-10,-13,14,6,'#daaa71')
    for(let i=0;i<3;i++)oval(-10,-13,11-3*i,4-i,i%2?'#c8945c':'#b77b47')
    stone(-13,-12,.93);stone(-5,-11,.48)
    for(let i=0;i<12;i++)rock(-27+rnd()*31,3+rnd()*5,.65+rnd()*1.4)
    if(age){
      beam([1,0],[13,-37],3.3)
      fill('#464549',[10,-36],[12,-30],[-2,-30],[-5,-35])
      path('#d3cdbb',1.5,[-5,-35],[11,-36])
      for(let i=0;i<3;i++)path('#eab979',.9,[9,-36+i*2],[15,-34+i*2])
      if(n>=2){jar(28,-3,1.12);jar(14,3,.76)}
    }else{
      stone(11,-2,1.1)
      for(let i=0;i<5;i++)stone(15+i*3,2-rnd()*5,.37+rnd()*.24)
      if(n>=2)beam([-5,3],[7,-7],1.15,'#f5d6a0')
    }
  })
}
export function drawSettlement(c,t,w,scene,focus,lot){
  if(!w.homes?.length)return
  const transform=c.getTransform(),slots=[],viewed=[]
  const inView=({x,y})=>{
    const u=x*transform.a+transform.e,v=y*transform.d+transform.f
    return u>-80*transform.a&&u<c.canvas.width+80*transform.a&&v>-30*transform.d&&v<c.canvas.height+130*transform.d
  }
  for(const [rows,field] of [[lots,false],[farms,true]]){
    const count=rows[w.era].length
    for(let i=0;i<min(count,w.homes.length);i++){
      const site=spot(rows,w.era,i+1)
      if(!inView(site))continue
      const families=[]
      for(let j=i;j<w.homes.length;j+=count)families.push(w.homes[j])
      // An occupied block shows the most developed facade or its extension.
      const selected=lot&&!!lot.field===field&&families.find(h=>h.id===lot.id)
      // When several homes share a plot, a close-up should show the
      // worker's own crop, even when another family has taller grain.
      const worker=field&&focus?.find(a=>a&&['harvest','sow','tend','bundle'].includes(a.action)&&
        families.some(h=>h.id===a.p?.homeId))
      const watched=worker&&families.find(h=>h.id===worker.p.homeId)
      const h=primaryHome(families,field,selected?.id||watched?.id)
      const beds=field&&w.era&&families.length>1?splitBed(families):null
      viewed.push({field,i,id:h.id,beds:beds&&52*transform.a*site.s/beds.length>=28?beds:null})
      slots.push({...site,field,h,beds,active:!!(selected||watched)})
    }
  }
  const roofs=[],front=[]
  c.save()
  if(w.era&&slots.some(site=>site.field))paintFarmland(c,w.era,w.rainUntil>w.time)
  const shop=workshop(w)
  if(shop&&inView(shop))c.drawImage(toolsImage(w.era,shop.level),shop.x-104,shop.y-156,208,187.2)
  for(const site of slots){
    const {x,y,s,field,h,i,active,beds}=site
    if(field&&w.era){
      // The base soil already covers this plot. Skip only the separate
      // crop canvas, keeping the frame's family in the tap lookup.
      const u=x*transform.a+transform.e,v=y*transform.d+transform.f,k=transform.a*s
      if(u+40*k<-2||u-40*k>c.canvas.width+2||v+24*k<-2||v-40*k>c.canvas.height+2)continue
    }
    const close=field&&transform.a*s>3.1
    const size=field?s:s*(.96+.027*h.level)
    const k=transform.a*size
    let detail=false
    if(!field&&w.era<=1&&k>3.5){
      const u=x*transform.a+transform.e,v=y*transform.d+transform.f
      detail=u+60*k>0&&u-60*k<c.canvas.width&&v+15*k>0&&v-88*k<c.canvas.height
    }
    const image=field?fieldImage(h,i,w.era,close,beds):homeImage(w.era,h,i,detail)
    if(!field){
      const depth=y-5*size
      // When following a family, cut away only the foreground hut.
      const cutaway=focus?.some(a=>a&&a.y<depth&&a.y>y-108*size&&Math.abs(a.x-x)<54*size)
      roofs.push({x,y,size,image,h,i,depth,cutaway,detail})
      continue
    }
    if(!beds&&lot?.field&&lot.id===h.id){
      c.save()
      c.translate(x,y);c.scale(size,size)
      c.lineJoin='round';c.lineWidth=1
      c.strokeStyle='#ffe4a0';c.shadowBlur=3;c.shadowColor='#4a2600'
      c.beginPath();c.moveTo(-33,-20);c.lineTo(21,-13);c.lineTo(33,20);c.lineTo(-21,13);c.closePath();c.stroke()
      c.restore()
    }
    if(w.era){
      c.drawImage(image,x-40*size,y-40*size,80*size,64*size)
      if(beds&&lot?.field&&lot.id===h.id){
        const lane=beds.indexOf(h),step=52/beds.length
        c.save()
        c.translate(x,y);c.scale(size,size);c.lineJoin='round'
        c.lineWidth=1.35;c.strokeStyle='#371f0fad'
        markStrip(c,lane*step-26,(lane+1)*step-26)
        c.lineWidth=.68;c.strokeStyle='#ffe5a5'
        markStrip(c,lane*step-26,(lane+1)*step-26)
        c.restore()
      }
      if(close&&active)front.push(site)
    }else c.drawImage(image,x-80*size,y-120*size,160*size,144*size)
  }
  c.restore()
  roofs.sort((a,b)=>a.depth-b.depth)
  let painted=0
  function drawHouse({x,y,size,image,h,i,cutaway,detail}){
    if(cutaway){c.save();c.globalAlpha*=.14}
    if(detail)c.drawImage(image,x-64*size,y-(image.height/7-20)*size,144*size,image.height/7*size)
    else c.drawImage(image,x-80*size,y-120*size,160*size,144*size)
    if(cutaway)c.restore()
    if(h.progress>0&&w.people.some(p=>p.activity==='build'&&p.homeId===h.id&&!(p.stunnedUntil>w.time))){
      c.save()
      for(let j=0;j<6;j++){
        const a=(t*.82+j*.167)%1
        c.globalAlpha=.28*(1-a)
        c.fillStyle='#ebcf9a'
        c.beginPath();c.ellipse(x+(i%2?-1:1)*(28+a*21)*size,y-20*a,3+a*8,2+a*5,0,0,2*PI);c.fill()
      }
      c.restore()
    }
  }
  function drawTo(y){
    while(painted<roofs.length&&roofs[painted].depth<=y)drawHouse(roofs[painted++])
  }
  function occludes(feet,x,y){
    for(const r of roofs){
      if(r.depth<=feet||r.cutaway||!r.image.cover)continue
      const u=floor((x-r.x)/r.size+80),v=floor((y-r.y)/r.size+120)
      if(u>=0&&u<160&&v>=0&&v<144&&r.image.cover[u+160*v])return true
    }
    return false
  }
  if(focus===undefined)drawTo(Infinity)
  // The nearest furrow hides kneeling workers' shoes, but never grows
  // through the coat of someone walking past on the path in front.
  front.sort((a,b)=>a.y+12.4*a.s-b.y-12.4*b.s)
  let ripe=0
  function drawFront(reduce,feet=Infinity){
    while(ripe<front.length&&front[ripe].y+12.4*front[ripe].s<=feet){
      frontStalks(c,reduce?0:t,front[ripe++],w.rainUntil>w.time)
    }
  }
  return {drawTo,occludes,drawFront,viewed}
}
