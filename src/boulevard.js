import * as T from 'three'
import {Cubes,Surface,canvasTexture,rng} from './geometry.js'
import {furniture} from './plaza-layout.js'

export const mediaSites=[-54,-116,-167,-220,-270,-320,-376,-427,-478,-529,-580,-631,-682,-733]

function display(){
  const time=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'})
  let stamp='',paint
  const tex=canvasTexture(256,1024,(c,w,h)=>{
    paint=()=>{
      const clock=time.format(new Date())
      if(stamp===clock)return false
      stamp=clock
      const g=c.createLinearGradient(0,0,45,h)
      g.addColorStop(0,'#121953');g.addColorStop(.55,'#1264da');g.addColorStop(1,'#0368ce')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      c.textAlign='center';c.fillStyle='#e9f9ff';c.font='700 29px Arial'
      c.fillText('GANGNAM',128,90);c.font='bold 41px Malgun Gothic';c.fillText('강남대로',128,159)
      c.font='700 158px Arial'
      const [hour,minute]=clock.split(':')
      c.fillText(hour,128,364);c.fillText(minute,128,520)
      c.fillStyle='#bbffff';c.font='700 33px Arial'
      c.fillText('SEOUL',128,599);c.fillRect(35,656,186,3)
      c.font='bold 80px Arial';c.fillText('↑',128,799)
      c.font='bold 34px Malgun Gothic';c.fillText('신논현역',128,873)
      c.font='22px Arial';c.fillText('Sinnonhyeon',128,912)
      c.fillStyle='#0002'
      for(let i=0;i<1024;i+=4)c.fillRect(0,i,256,1)
      return true
    }
    paint()
  })
  return {tex,update(){if(paint())tex.needsUpdate=true}}
}
export function boulevard(scene,solids,dark){
  const metal=new Cubes(),lightPanels=new Surface(),led=display()
  function solid(x,z,w,d,height,yaw=0){solids.push({x,z,w,d,yaw,height})}
  for(const z of mediaSites){
    const x=19.08
    metal.box(x,5.09,z,1.03,9.88,1.03,0x32394a)
    metal.box(x,.365,z,1.18,.43,1.18,0x666c72)
    metal.box(x,10.09,z,1.07,.1,1.07,0x1a2e39)
    solid(x,z,1.05,1.05,10)
    for(const dir of [-1,1]){
      const face=z+dir*.521
      lightPanels.quad(x-dir*.483,face,x+dir*.483,face,2.66,9.95)
      lightPanels.quad(x+dir*.521,z+dir*.483,x+dir*.521,z-dir*.483,2.66,9.95)
      for(let i=0;i<13;i++)metal.box(x+dir*.519,.79+i*.068,z,.026,.025,.65,0x101722)
    }
  }
  lightPanels.build(scene,new T.MeshBasicMaterial({map:led.tex}),false,false)
  // Raised yellow tactile guidance strip, curb drain and tree openings.
  const tiles=(()=>{
    // Three slightly different pavers, 2 mm per texel. Give the ribs their
    // own height field so scuffed paint doesn't turn into sharp bumps.
    const w=160,h=w*3,n=w*h,random=rng(179)
    const height=new Float32Array(n),albedo=new Uint8Array(n*4)
    const normal=new Uint8Array(n*4),rough=new Uint8Array(n*2)
    const ramp=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
    const shade=[.97,1,.93]
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,u=2*x+1,v=2*(y%w)+1
      const end=Math.min(v,320-v),edge=Math.min(u,320-u,end)
      const joint=ramp((edge-1.5)/6)
      // Rounded 34 mm ribs on 80 mm centres, with a 6 mm sloped shoulder.
      const offset=u%80-40,a=Math.abs(offset)-12,b=18-end
      const d=Math.hypot(Math.max(0,a),Math.max(0,b))+Math.min(0,Math.max(a,b))-5
      const top=ramp(-d/6),slope=4*top*(1-top)
      const dirt=Math.max(0,1-Math.abs(d-1)/5)
      const grain=random()-.5,pit=random()<.024?random():0
      const wear=.5+.25*Math.sin(.28*x+.13*y)+.25*Math.sin(.09*x-.19*y)
      height[i]=4.8*top-2.7*(1-joint)+grain*(.38-.22*top)-.65*pit
      const tone=shade[Math.floor(y/w)]*(1-.34*dirt-.4*pit+.115*grain+.073*(wear-.5))
      const polish=top*(.5+.5*wear),rim=slope*(offset<0?1:-.6)
      albedo[4*i]=Math.min(255,tone*(75+joint*(147+17*polish+23*rim)))
      albedo[4*i+1]=tone*(66+joint*(101+28*polish+36*rim))
      albedo[4*i+2]=tone*(50+joint*(4+25*polish+54*rim))
      albedo[4*i+3]=255
      // Water catches the light on the bevels. The gritty recesses stay matte.
      rough[2*i+1]=255*(.55+.08*grain-.17*polish-.25*slope+.16*dirt+.14*(1-joint))
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x
      const dx=height[x?i-1:i]-height[x<w-1?i+1:i]
      const dy=height[(i+n-w)%n]-height[(i+w)%n]
      const scale=127/Math.hypot(dx,dy,4)
      normal[4*i]=128+dx*scale
      normal[4*i+1]=128+dy*scale
      normal[4*i+2]=128+4*scale
      normal[4*i+3]=255
    }
    function texture(bytes,format=T.RGBAFormat){
      const tex=new T.DataTexture(bytes,w,h,format)
      tex.wrapT=T.RepeatWrapping;tex.repeat.y=127
      tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
      tex.generateMipmaps=true;tex.anisotropy=8;tex.needsUpdate=true
      return tex
    }
    const map=texture(albedo)
    map.colorSpace=T.SRGBColorSpace
    return {map,normalMap:texture(normal),roughnessMap:texture(rough,T.RGFormat)}
  })()
  const path=new T.Mesh(new T.PlaneGeometry(.32,122),new T.MeshStandardMaterial({...tiles,color:0xdfc6a5}))
  path.position.set(23.56,.158,-116)
  path.rotation.x=-Math.PI/2;path.receiveShadow=true;scene.add(path)
  const drain=canvasTexture(128,256,c=>{
    c.fillStyle='#707070';c.fillRect(0,0,128,256)
    for(let j=2;j<256;j+=18){c.fillStyle='#24292e';c.fillRect(10,j,108,12);c.fillStyle='#161921';c.fillRect(62,j,4,16)}
  })
  drain.wrapT=T.RepeatWrapping;drain.repeat.y=218
  const grid=new T.Mesh(new T.PlaneGeometry(.28,126),new T.MeshLambertMaterial({map:drain}))
  grid.rotation.x=-Math.PI/2;grid.position.set(17.844,.016,-115);grid.receiveShadow=true;scene.add(grid)
  // A black central rail with yellow reflectors between the two bus lanes.
  for(const [start,end] of [[-133,-34],[-257,-151],[-412,-310],[-571,-468],[-670,-636],[49,129],[163,281],[323,415]]){
    const length=end-start
    for(const y of [.26,.52,.76])metal.box(0,y,(start+end)/2,.045,.04,length,0x363a3d)
    for(let t=start;t<=end;t+=2.35){
      metal.box(0,.43,t,.105,.86,.105,0x22272e)
      for(const y of [.21,.67])metal.box(0,y,t,.113,.079,.113,0xf5bf49)
    }
    solid(0,(start+end)/2,.15,length,.85)
  }
  // Curved edge of the pedestrian plaza, next to the right-turn slip road.
  for(const [ax,az,bx,bz] of [[18.5,-51.14,19.96,-46.69],[19.96,-46.69,25.17,-38.65],[25.17,-38.65,30.5,-32.8],[30.5,-32.8,36.6,-27.32]]){
    const dx=bx-ax,dz=bz-az,w=Math.hypot(dx,dz),a=Math.atan2(-dz,dx),x=(ax+bx)/2,z=(az+bz)/2
    for(const y of [.79,1.04])metal.box(x,y,z,w,.044,.05,0xabb0b4,a)
    const n=Math.ceil(w/2.25)
    for(let i=0;i<n;i++)metal.box(ax+dx*i/n,.606,az+dz*i/n,.067,.91,.067,0x8d9296)
    solid(x,z,w,.065,.92,a)
  }
  // Low plinth beside the kerb. The intake now runs across its top, so a
  // pedestrian looking over the rail can see oncoming taxis and buses.
  const vx=19.37,vz=-70.3
  metal.box(vx,.38,vz,1.57,.46,3.54,0x55575b)
  metal.box(vx,.199,vz,1.6,.098,3.6,0x373c42)
  metal.box(vx,.607,vz,1.62,.045,3.62,0x22272a)
  for(const s of [-1,1]){
    metal.box(vx+s*.79,.634,vz,.062,.069,3.66,0xadb6ba)
    metal.box(vx,.634,vz+s*1.798,1.55,.069,.064,0xadb6ba)
    metal.box(vx+s*.786,.412,vz,.018,.305,3.49,0x77797c)
  }
  for(let i=-12;i<=12;i++)metal.box(vx+i*.061,.649,vz,.033,.034,3.51,0x939a9e)
  for(const u of [-.87,0,.87]){
    metal.box(vx,.651,vz+u,1.53,.038,.042,0xa5abad)
    metal.box(vx+.796,.412,vz+u,.012,.316,.016,0x45494c)
  }
  solid(vx,vz,1.64,3.66,.52)
  // Smart canopies at the rear of the plaza with integrated seating.
  for(const [x,z] of [[42,-55],[49,-42],[58,-37]]){
    const canopy=new T.Mesh(new T.CylinderGeometry(.36,3.1,.42,24),new T.MeshStandardMaterial({color:0xe5e1d8,side:T.DoubleSide}))
    canopy.castShadow=canopy.receiveShadow=true;canopy.position.set(x,3.88,z);scene.add(canopy)
    metal.box(x,2.02,z,.24,3.75,.24,0x586371)
    solid(x,z,.24,.24,3.75)
    for(const k of [-1,1]){
      metal.box(x,.38,z+k*1.27,3.24,.45,.59,0x999894)
      for(let j=-2;j<=2;j++)metal.box(x,.635,z+k*1.27+j*.122,3.3,.06,.11,0x986442)
      solid(x,z+k*1.27,3.3,.61,.53)
    }
  }
  solids.push(...furniture)
  metal.build(scene)
  const leds=new Cubes()
  for(let j=0;j<4;j++)for(let i=0;i<14;i++){
    const dx=(i-6.5)*.88,dz=-1.68-j*.6
    leds.box(33.15+.847*dx-.531*dz,.165,-43.05+.531*dx+.847*dz,.75,.018,.063,j%2?0x49efff:0xff4887,-.56)
  }
  const ground=leds.build(scene,false,new T.MeshBasicMaterial())
  let last=-1
  return time=>{
    ground.visible=!!dark.value
    if(Math.floor(time)!==last){led.update();last=Math.floor(time)}
  }
}
