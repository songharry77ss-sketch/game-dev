const {sin,cos,floor,min,max,PI}=Math, tau=2*PI
const clamp=t=>min(1,max(0,t))
const chimneys=[[470,189],[392,315],[314,352],[566,464],[1155,218],[1161,366]]
const windows=[[446,272],[533,307],[566,306],[489,270],[491,415],[400,409],[771,250],[826,248],[870,249],[773,316],[818,317],[873,316],[1063,281],[1146,324],[1197,300],[1100,476],[1195,492],[687,591],[698,667],[619,664],[641,670],[417,498],[325,436],[458,330]]
const random=i=>{const r=sin(i*145.47)*15648.234;return r-floor(r)}
const seed=Array.from({length:2000},(_,i)=>random(i))
function glowSprite(hex,stops=[1,.55,.22,.05,0]){
  const c=document.createElement('canvas');c.width=c.height=96
  const b=c.getContext('2d'),g=b.createRadialGradient(48,48,0,48,48,48)
  stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),hex+Math.round(v*255).toString(16).padStart(2,'0')))
  b.fillStyle=g;b.fillRect(0,0,96,96);return c
}
const smoke=glowSprite('#eceadd'), black=glowSprite('#10201f',[1,.85,.53,.18,0]), spray=glowSprite('#f3fffd')
const sparkle=glowSprite('#fffbd2')
const lamp=glowSprite('#ff8e26')
const electric=glowSprite('#85d1ff'),neon=glowSprite('#4ee5f4')
const coal=glowSprite('#fe470a'),ash=glowSprite('#a4a09b',[1,.79,.34,.09,0])
function puff(c,img,x,y,w,h,alpha){
  c.globalAlpha=clamp(alpha)
  c.drawImage(img,x-w/2,y-h/2,w,h)
}
// The island camera only translates and scales. Include its current shake
// and two physical pixels of bleed. Effects are analytic functions of time,
// so skipping a hidden emitter doesn't change it when the camera pans back.
function visibleArea(c){
  const {a,b,c:skew,d,e,f}=c.getTransform()
  if(b||skew||a<=0||d<=0)return ()=>true
  const left=(-e-2)/a,right=(c.canvas.width-e+2)/a
  const top=(-f-2)/d,bottom=(c.canvas.height-f+2)/d
  return (x0,y0,x1,y1)=>x1>=left&&x0<=right&&y1>=top&&y0<=bottom
}
// Shoreline cross sections specify the area available to the current.
const channel=[
 [200,1408,1473],[226,1367,1484],[248,1315,1461],[280,1270,1454],
 [315,1310,1462],[350,1360,1480],[391,1341,1504],
 [449,1444,1488],[470,1404,1502],[494,1394,1521],[523,1350,1528],[565,1399,1512],
 [605,1419,1586],[647,1412,1586],[702,1461,1586],[740,1466,1586],[770,1265,1586],
 [814,1132,1586],[851,1046,1586],[910,922,1586],[957,779,1586],[993,654,1586],
]
function between(y){
  let j=1
  while(j<channel.length-1&&channel[j][0]<y)j++
  const a=channel[j-1],b=channel[j],t=(y-a[0])/(b[0]-a[0])
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
}
const river=Array.from({length:793},(_,i)=>between(i+200))
function water(c,t,channelVisible,falls,visible){
  if(!channelVisible&&!falls)return
  c.save();c.lineCap='round'
  c.globalCompositeOperation='screen'
  for(let i=0;channelVisible&&i<340;i++){
    const v=seed[i],q=seed[i+13],speed=9+v*18
    const y=201+((seed[i+710]*785+t*speed)%789)
    if((y>390&&y<458)||(y<298&&y>260&&q>.46))continue
    const [a,b]=river[floor(y)-200]
    if(!visible(a-19,y-4,b+19,y+4))continue
    const x=a+(b-a)*(.07+.84*q)+sin(t*.45+v*9)*5
    const wave=sin(t*3+i*8)*.5+.5, l=3+v*8
    c.strokeStyle=i%2?'#84d6d2':'#e6f8ed'
    c.globalAlpha=(.06+.28*wave)*min(1,(y-200)/15)
    c.lineWidth=.6+v*.85
    c.beginPath();c.moveTo(x-l,y)
    c.quadraticCurveTo(x,y-2*wave,x+l,y+sin(t+i)*1.7);c.stroke()
    if(wave>.71&&i%3===0)puff(c,sparkle,x,y,19,4,(wave-.71)*2.4)
  }
  if(!falls){c.restore();return}
  c.translate(falls[0]-1441,falls[1]-215)
  // Four streams with droplets falling under gravity and a cloud of spray.
  for(let i=0;i<122;i++){
    const lane=i%4
    const startX=[1438,1470,1500,1532][lane]+(seed[i+64]-.5)*[9,18,11,12][lane]
    const startY=[59,46,94,60][lane]
    const offset=[-19,2,-37,-72][lane]
    const u=(t*(.65+.27*seed[i])+seed[i+341])%1
    const depth=u*.36+u*u*.64
    const x=startX+offset*(1-(1-u)**1.75)+u*(seed[i+6]-.5)*19
    const y=startY+depth*(210-startY)
    c.strokeStyle='#f0ffff';c.globalAlpha=.21*sin(u*PI);c.lineWidth=.65+seed[i]*1.25
    c.beginPath();c.moveTo(x,y);c.lineTo(x+offset*.04*(1-u),y+3+u*17);c.stroke()
  }
  for(let i=0;i<30;i++){
    const u=(t*.62+seed[i+73])%1
    puff(c,spray,1408+seed[i+72]*65+sin(t*.8+i)*7,216-u*(17+seed[i+31]*29),42+u*34,23+u*22,.24*(1-u))
    const radius=10+u*38
    c.strokeStyle='#dfffff';c.globalAlpha=.28*(1-u);c.lineWidth=1
    c.beginPath();c.ellipse(1413+seed[i]*56,216+u*11,radius,radius*.23,0,.3,2.6);c.stroke()
  }
  c.restore()
}
function hearths(c,t,vents,visible){
  if(!vents?.length)return
  c.save()
  for(let j=0;j<vents.length;j++){
    const [u,v]=vents[j]
    if(vents===chimneys&&(j===2||j===4))continue
    if(!visible(u-41,v-114,u+100,v+31))continue
    for(let i=0;i<23;i++){
      const a=(t*(.14+.018*sin(j))+j*.71+i/23)%1
      const size=10+50*a
      const x=u+a*a*(35+sin(t*.43)*23)+sin(t*.65+a*7+j)*7*a
      const y=v-a*82+sin(t*.87+i*.29)*3
      puff(c,smoke,x,y,size,size*.85,.17*(1-a)**1.15)
    }
  }
  c.restore()
}
export const habitats={
  pasture:[27,549,259,92],yard:[576,418,76,30],
  dogs:[[484,563],[429,577],[385,638],[415,696],[593,736],[686,751],[721,780]],
  water:[[1529,668],[1450,614],[1440,535],[1481,500]]
}
export function environment(c,t,w,scene,visible=visibleArea(c)){
  const falls=scene?.falls===undefined&&w.era===5?[1441,215]:scene?.falls
  const cascade=falls&&visible(falls[0]-117,falls[1]-182,falls[0]+117,falls[1]+38)
  water(c,t,w.era<8&&visible(626,192,1610,1000),cascade?falls:null,visible)
  hearths(c,t,scene?.chimneys??(w.era===5?chimneys:null),visible)
  c.save()
  // Sunlit pollen above the fields and shifting patches of open shade.
  for(let i=0;i<5;i++){
    const x=(t*14+seed[138+i]*2500)%2500-510
    if(!visible(x-346,140+i*158-244,x+346,140+i*158+244))continue
    puff(c,black,x,140+i*158,690,485,.11+.03*sin(i+t*.23))
  }
  for(let i=1;i<80;i++){
    const x=(seed[i]*1600+t*(1.8+seed[i+300]*6))%1600
    const y=seed[i+819]*920+sin(i+t*1.3)*3+cos(i*10+t*.76)*7
    if(!visible(x-3,y-3,x+3,y+3))continue
    const a=.3+.28*sin(t*1.35+23*i)
    puff(c,sparkle,x,y,4.6,4.6,a)
  }
  c.restore()
}

// Advect a small heat field up through rising eddies. Cache the field at
// 30 Hz and composite it at world resolution so zooming keeps the edges soft.
const firePulse=t=>.92+.043*sin(9*t)+.05*sin(14.2*t+1.5)+.08*cos(4.6*t)
const noise=Float32Array.from({length:128*128},(_,i)=>random(i)*2-1)
function eddy(x,y){
  const i=floor(x),j=floor(y),f=x-i,g=y-j
  const u=f*f*(3-2*f),v=g*g*(3-2*g)
  const a=(j&127)*128,b=((j+1)&127)*128,r=i&127,s=(i+1)&127
  return (noise[a+r]*(1-u)+noise[a+s]*u)*(1-v)+(noise[b+r]*(1-u)+noise[b+s]*u)*v
}
let flame
function heatField(t){
  const frame=floor(t*30)
  if(!flame){
    const canvas=document.createElement('canvas')
    canvas.width=144;canvas.height=108
    const ctx=canvas.getContext('2d')
    flame={canvas,ctx,pixels:ctx.createImageData(144,108)}
  }
  if(flame.frame===frame)return flame.canvas
  flame.frame=frame
  const {canvas,ctx,pixels}=flame,d=pixels.data
  const gust=3.5*sin(t*1.23)+2*cos(t*2.53),pulse=firePulse(t)
  for(let row=0;row<108;row++){
    const y=48-row*.5,f=y/44,h=max(0,f)
    const width=24-11*h,wind=gust*h*h
    const v=y*.09-t*4.9
    for(let col=0;col<144;col++){
      const i=(row*144+col)*4,x=col*.5-36-wind
      const bend=eddy(x*.104,v*.68)*(2.5+6*h)
      const u=x+bend
      const large=eddy(52+u*.148,v),fine=eddy(12+x*.37,v*1.85)
      const edge=eddy(u*.78,v*3)
      const heat=(1.37+.34*(pulse-1)-1.28*h-Math.abs(u)/width+
        large*.47+fine*.27+edge*.09)*clamp((y+4+large*4)*.29)
      if(heat<=.075){d[i+3]=0;continue}
      d[i]=255
      d[i+1]=min(255,29+heat*235)
      d[i+2]=max(0,(heat-.58)*245)
      d[i+3]=min(250,(heat-.075)*440)*clamp((48-y)*.12)
    }
  }
  ctx.putImageData(pixels,0,0)
  return canvas
}

// The pair shields the embers and blows on them in the third turn.
export function hearthStrength(w){
  const s=w?.road?.active
  if(s?.id!=='ember'||s.at==null)return 1
  const age=w.time-s.at
  const fade=clamp(age/.7)
  const recover=clamp((age-7.5)/2.2)
  return 1-.85*fade*(1-recover*recover*(3-2*recover))
}
export function drawFire(c,t,scene,visible=visibleArea(c),strength=1){
  if(!scene?.fire)return
  const [x,y,s=1]=scene.fire,k=firePulse(t)*strength
  if(!visible(x-112*s,y-186*s,x+112*s,y+50*s))return
  c.save();c.translate(x,y);c.scale(s,s)
  // Smoke curls downwind as it cools. Keep its base clear of the bright core.
  for(let i=0;i<34;i++){
    const a=(t*(.235+.02*seed[i])+i/34)%1
    const size=17+74*a
    const offset=29*a*a+sin(t*1.5-a*10)*13*a+sin(t*1.25+a*5.4)*8
    const u=offset+size*(seed[i+165]-.5)*.47
    puff(c,i%3===1?ash:smoke,u,-19-a*116,size*.71,size,
      .22*clamp(a*7)*(1-a)**1.32)
  }
  c.globalCompositeOperation='screen'
  puff(c,lamp,0,0,184,91,.46*k)
  puff(c,coal,0,-8,94,71,.82*k)
  for(let i=0;i<36;i++){
    const r=seed[i+65]**.5,a=i*2.4
    const u=r*cos(a)*33,v=r*sin(a)*8
    const glint=.55+.41*sin(t*(2+seed[i]*4)+i)
    puff(c,coal,u,v,10,6,glint)
    puff(c,lamp,u,v,4,2.8,glint*.85)
  }
  c.globalCompositeOperation='source-over'
  c.globalAlpha=strength
  c.drawImage(heatField(t),-36,6-54*strength,72,54*strength)
  c.globalCompositeOperation='screen'
  puff(c,lamp,0,-16,57,58,.58*k)
  puff(c,sparkle,-1,-7,32,22,.57*k)
  c.lineCap='round'
  // Hot flecks lift off at different times and drift into the smoke.
  for(let i=0;i<23;i++){
    const a=(t*(.53+.58*seed[i+31])+seed[i+97])%1
    const u=(seed[i+56]-.5)*42+sin(t*3+i+a*5)*a*11+21*a*a
    const v=-2-a*(43+seed[i+71]*52)
    const energy=strength*clamp((1-a)*1.36)*(.8+.2*cos(t*11+i))
    puff(c,coal,u,v,6,7,energy*.95)
    c.globalAlpha=energy
    c.strokeStyle=i%3?'#ffde86':'#fff2ce'
    c.lineWidth=.45+.82*seed[i]
    c.beginPath();c.moveTo(u,v);c.lineTo(u+a*.59,v-1.95*energy);c.stroke()
  }
  c.restore()
}

export function lighting(c,t,w,scene,visible=visibleArea(c)){
  const dusk=clamp((cos((w.time-92)*tau/120)+.54)/1.54)
  const night=clamp((dusk-.46)*1.85),autumn=clamp(cos((w.time-38)*tau/60))
  const wet=w.rainUntil>w.time
  const modern=w.era>=8
  const lamps=scene?.lights??(w.era===5?windows:[])
  c.save()
  c.fillStyle=modern?'#eda879':'#e4933e';c.globalCompositeOperation='overlay';c.globalAlpha=.06*autumn+(modern?.10:.18)*dusk;c.fillRect(0,0,1586,992)
  c.globalCompositeOperation='source-over'
  const shade=modern?'#123561':'#112745'
  c.globalAlpha=clamp((modern?.42:.47)*night+(wet?.13:0))
  if(scene?.fire&&c.globalAlpha>.01){
    const [x,y,s=1]=scene.fire
    const shadeFalloff=c.createRadialGradient(x,y-12*s,8*s,x,y-12*s,112*s)
    shadeFalloff.addColorStop(0,shade+'00')
    shadeFalloff.addColorStop(.22,shade+'42')
    shadeFalloff.addColorStop(.63,shade+'df')
    shadeFalloff.addColorStop(1,shade)
    c.fillStyle=shadeFalloff
  }else c.fillStyle=shade
  c.fillRect(0,0,1586,992)
  c.globalCompositeOperation='screen'
  if(night>.06){
    for(const [x,y] of lamps){
      if(!visible(x-40,y-35,x+40,y+35))continue
      if(modern){
        const a=night*(.87+.04*cos(t*.85+x))
        const light=w.era===9&&x%3===0?neon:electric
        puff(c,light,x,y,78,64,a*.8)
        puff(c,light,x,y,42,5,a*.61)
        puff(c,spray,x,y,13,18,a)
      }else{
        const a=night*(.76+.09*cos(t*3+x*.81)+.04*sin(t*14+y))
        puff(c,lamp,x,y,63,67,a*.75)
        puff(c,sparkle,x,y,13,20,a)
      }
    }
    if(scene?.fire){
      const [x,y,s=1]=scene.fire,k=firePulse(t)*night*hearthStrength(w)
      puff(c,lamp,x,y,370*s,213*s,k*.49)
      puff(c,coal,x,y-9*s,123*s,104*s,k*.39)
    }
    for(let i=0;i<27;i++){
      const x=seed[i]*1586,y=462+seed[i+21]*385+sin(i+t)*10
      if(visible(x-4,y-4,x+4,y+4))puff(c,sparkle,x,y,8,8,night*clamp(sin(t*.8+i)))
    }
  }
  c.restore()
}
export function weather(c,t,w,width,height){
  c.save()
  if(w.rainUntil>w.time){
    c.strokeStyle='#dcf4ff61';c.lineWidth=1;c.beginPath()
    for(let i=0;i<min(1700,width*.38);i++){
      const x=(seed[i]*width+t*184)%width,y=(seed[i+148]*height+t*(405+i%7*38))%height
      c.moveTo(x,y);c.lineTo(x+4,y+13)
    }
    c.stroke()
    for(let i=0;i<60;i++){
      const a=(t*2.6+seed[i+128])%1
      c.beginPath()
      c.globalAlpha=1-a
      c.ellipse(seed[i]*width,seed[i+12]*height,1+a*5,1+a*1.6,0,0,tau)
      c.stroke()
    }
  }else if(w.time%60>45){
    const k=min(1,(w.time%60-45)/2,(60-w.time%60)/2)
    for(let i=0;i<Math.min(width*.11,180);i++){
      const x=(seed[i+90]*width+t*(16+seed[i]*9)+sin(t+i*35)*9)%width
      const y=(seed[i+27]*height+t*(23+seed[i]*28))%height
      const d=3+seed[i]*4
      puff(c,spray,x,y,d,d,k*(.42+.35*sin(t*2+i)))
    }
  }
  c.restore()
}
export function prayerMarker(c,x,y,t,s){
  c.save();c.translate(x,y+sin(t*2.5)*3);c.scale(1/s,1/s)
  c.shadowColor='#23170d';c.shadowBlur=7
  c.fillStyle='#503a20';c.strokeStyle='#ffe5ab';c.lineWidth=1.3
  c.beginPath();c.moveTo(-4,8);c.lineTo(0,15);c.lineTo(4,8);c.fill();c.stroke()
  c.beginPath();c.arc(0,0,11,0,tau);c.fill();c.stroke()
  c.shadowBlur=0;c.font='bold 17px Georgia';c.fillStyle='#ffe5ab';c.textAlign='center';c.fillText('!',0,5)
  c.restore()
}
