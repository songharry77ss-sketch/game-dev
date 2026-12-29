// The settled village: bent hazel wattle, a reed roof laid in courses,
// and a raised shelf of storage pots after the first extension.
const {PI,cos,sin,max,min,floor}=Math

export function roundhouse(tools,level,phase,variant){
  const {c,fine,oval,fill,path,gradient,beam,rock,shadow}=tools
  let seed=891+variant*173
  const pick=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  let micro=1543+variant*971
  const fleck=()=>((micro=Math.imul(micro,1664525)+1013904223>>>0)/4294967296)
  const door=[-4,1,-6,3][variant],height=69+variant*2,lean=3-variant*2
  // Stations around the front half of a circle, seen from above.
  const edge=(x,r=38)=>-13+13*Math.sqrt(max(0,1-(x/r)**2))
  function tied(x,y,width=1.64){
    for(let j=-1;j<2;j++){
      const a=[x-width,y+j*.71],b=[x+.11,y+.52+j*.71],d=[x+width,y+.23+j*.65]
      path('#291609e8',.94,a,b,d)
      path('#ae7a44',.6,a,b,d)
      if(fine)path('#ffda8cae',.21,a,[x,y+.32+j*.71],d)
    }
    path('#543519',.61,[x+width*.78,y-.97],[x-width*.76,y+1.72],[x-width*.55,y+3.21])
    path('#d5b97d',.32,[x+width*.63,y-1.07],[x-width*.9,y+1.62],[x-width*.71,y+3.13])
  }
  function support(x,bottom,top,r){
    beam([x,bottom],[x,top],r,'#764623')
    if(!fine)return
    for(let j=0;j<16;j++){
      const u=x+(fleck()-.5)*r,y=top+fleck()*(bottom-top)
      path(j%4?'#2a160a9c':'#f9d59d91',fleck()*.17+.08,[u,y],[u-.15,y+1],[u+.03,min(bottom,y+fleck()*5+1)])
    }
  }
  shadow(2,-7,48,13,.72)
  const ground=[]
  for(let j=0;j<=24;j++)ground.push([38*cos(j*PI/24),-13+13*sin(j*PI/24)])
  fill('#342518',...ground)
  const roof=[lean,-height]
  for(let j=0;j<=10;j++){
    if(phase<.21&&j%3)continue
    const x=38*cos(j*PI/10),y=edge(x)
    support(x,y,y-29,2.3)
    beam([x,y-29],[lean-x*.12,-height-5],2.26)
  }
  if(phase<.22)return
  const rise=min(30,(phase-.18)*114)
  const top=ground.map(([x,y])=>[x,y-rise])
  fill(gradient(-36,-4,35,-14,'#62432a','#dcab6b','#98623a','#472714'),...ground,...top.reverse())
  // Weave alternate rods behind and in front of the same set of stakes.
  for(let j=1;j<rise-1;j+=1.42){
    const line=[]
    for(let i=0;i<=40;i++){
      const x=38*cos(i*PI/40),y=edge(x)-j
      line.push([x,y+.16*sin(j+4*i)])
    }
    path('#32180985',1.07,...line)
    if(fine)path('#ffdf9280',.28,...line.map(([x,y])=>[x,y-.51]))
  }
  for(let i=1;i<16;i++){
    const x=38*cos(i*PI/16),y=edge(x)
    support(x,y,y-rise,i%2?1:2.14)
    if(fine)for(let j=1;j<rise-1;j+=2.84){
      const v=y-j-(i%2?1.42:0)
      path('#562b16',1.2,[x-1,v],[x,v-.12],[x+1,v])
      path('#ce935d',.68,[x-1.15,v-.24],[x,v-.4],[x+1.04,v-.25])
    }
  }
  if(phase<.4)return
  // Overhang and a partly rolled reed door. The light dies inside the hut.
  fill(gradient(0,-32,0,-11,'#241406e8','#2c160900'),...ground,...top)
  fill(gradient(0,-12,0,.22,'#140e09','#865531'),
    [door-9,-25],[door+9,-25],[door+9,-.4],[door-9,-.4])
  for(const x of [door-9,door+9])support(x,.1,-26,2.4)
  beam([door-12,-24],[door+12,-24],2.83)
  beam([door-9,0],[door+9,-.25],1.45)
  for(let i=0;i<11;i++){
    const x=door+2+i*.49
    path(i%2?'#6c411d':'#bb8b51',.56,[x,-23],[door+5+i*.24,-10],[x+pick(),-2.5-pick()])
  }
  tied(door+6,-10,1.59)
  for(const x of [door-9,door+9])tied(x,-23)
  if(phase<.5)return
  // Fringed, overlapping thatch. A new course covers the stalk ends
  // beneath it, with a few broken straws protruding into the shadow.
  const cols=34,covered=min(cols,Math.ceil((phase-.49)*cols*2.26))
  const at=(i,t)=>{
    const a=PI*i/cols
    return [lean*(1-t)+45.8*t*cos(a),-height+(height-39+15.2*sin(a))*t+2.25*sin(PI*t)]
  }
  const tones=['#eed098','#ddb068','#bc8047','#936137']
  for(let row=0;row<3;row++){
    const end=[1,.74,.45][row],start=[.63,.36,0][row]
    for(let i=0;i<covered;i++){
      const u=at(i,start),v=at(i+1,start),a=at(i,end),b=at(i+1,end)
      const hue=floor(48+104*sin(.2+2.84*i/cols)+pick()*13)
      const straw=(k,l)=>'rgb('+floor(hue*1.32*k)+','+floor(hue*k)+','+floor(hue*l)+')'
      const g=gradient(...u,...a,straw(.65,.29),straw(1.11,.62),straw(.96,.45))
      const m=at(i+.53,end+pick()*.038)
      fill(g,u,v,b,m,a)
      path('#4820068f',.87,a,m,b)
      for(let j=0;j<9;j++){
        const id=i+pick(),t=start+(end-start)*pick()*.55
        const point=at(id,end+.017+pick()*.064)
        path(j%3?'#50281050':'#ffdd9396',.32+pick()*.41,at(id,t),point)
      }
      if(fine){
        for(let j=0;j<22;j++){
          const id=i+fleck(),t=start+(end-start)*fleck()*.78
          path(j%3?'#421b0968':'#ffdfa68c',.105+fleck()*.09,at(id,t),at(id,end+fleck()*.075))
        }
      }
    }
  }
  if(covered<cols)return
  for(let j=0;j<7;j++){
    const p=at(j*cols/6,1),q=at(j*cols/6,.37)
    path('#49250fba',1.26,p,q)
    path('#e8bd78a1',.53,p,q)
  }
  for(const t of [.38,.8]){
    const band=Array.from({length:35},(_,i)=>at(i,t))
    path('#422612',1.13,...band)
    path('#bb9350',.68,...band.map(([x,y])=>[x,y-.32]))
  }
  for(let j=0;j<13;j++){
    const d=(j-6)*.58
    path(tones[j%4],.84,[lean+d*.5,-height+4],[lean+d,-height-pick()*4.6])
  }
  tied(roof[0],roof[1]+2.62,3.1)
  if(phase<.88)return
  for(let j=0;j<15;j++){
    const x=38*cos(PI*(j+.31)/15)
    if(Math.abs(x-door)>12)rock(x,edge(x)+.77,1.34+pick()*2.39)
  }
  if(level<2)return
  // The construction trestle becomes a permanent dry shelf. Incised
  // earthenware gives the second level a distinct agricultural silhouette.
  shadow(26,2,18,5,.58)
  for(const x of [14,34])support(x,3,-8,2.2)
  beam([11,-6],[38,-6],3.41)
  for(const x of [14,34])tied(x,-6)
  for(const [x,r] of [[17,4.45],[27,5.7],[35,3.36]]){
    const y=-7-r
    oval(x+.22,y+.47,r+.23,r*1.07,'#31180d')
    oval(x,y,r,r*1.04,gradient(x-r,y,x+r,y,'#783b23','#df9553','#994720','#472617'))
    const lip=y-r*.92
    oval(x,lip,r*.71,r*.26,'#da9255')
    oval(x,lip+.04,r*.53,r*.16,'#241713')
    path('#572817',.38,[x-r*.93,y-1],[x,y+.06],[x+r*.95,y-1])
    for(let j=0;j<7;j++){
      const a=x-r*.91+2*r*.13*j,b=a+r*.26
      const curl=u=>y+.56-.73*((x-u)/r)**2
      path('#ffcf86bd',.25,[a,curl(a)],[a+r*.14,curl(a)+1],[b,curl(b)])
    }
  }
}
