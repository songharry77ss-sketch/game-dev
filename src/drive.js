import {MathUtils} from 'three'
import {World,Body,Plane,Box,Sphere,Vec3} from 'cannon-es'
import {plaza} from './plaza-layout.js'
const {sin,cos,abs,hypot,min,max,sign}=Math
const {damp,clamp}=MathUtils
export const limits=[-500,625,-790,600]
const tile=(x,z)=>Math.floor(x/32)+128*Math.floor(z/32)
function covered(x,z,poly,radius=0){
  let inside=false
  for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
    const x1=poly[i],z1=poly[i+1],x2=poly[j],z2=poly[j+1]
    if((z1>z)!==(z2>z) && x<(x2-x1)*(z-z1)/(z2-z1)+x1)inside=!inside
    if(radius>0){
      const a=x2-x1,b=z2-z1,t=clamp(((x-x1)*a+(z-z1)*b)/(a*a+b*b||1),0,1)
      if((x-x1-a*t)**2+(z-z1-b*t)**2<radius*radius)return true
    }
  }
  return inside
}
function grid(items){
  const cells=new Map()
  for(const rings of items){
    const xs=[],zs=[]
    for(let i=0;i<rings[0].length;i+=2){xs.push(rings[0][i]);zs.push(rings[0][i+1])}
    for(let i=Math.floor((min(...xs)-3)/32);i<=Math.floor((max(...xs)+3)/32);i++)
      for(let j=Math.floor((min(...zs)-3)/32);j<=Math.floor((max(...zs)+3)/32);j++){
        const k=i+128*j
        if(!cells.has(k))cells.set(k,[])
        cells.get(k).push(rings)
      }
  }
  return (x,z,r)=>cells.get(tile(x,z))?.some(([poly,...holes])=>covered(x,z,poly,r)&&!holes.some(h=>covered(x,z,h)))||false
}
// Store lightweight oriented bounds in the spatial index. Only the few
// surfaces within reach of the player need full rigid bodies in Cannon.
function bounds(x,z,w,d,yaw,height,kind='solid',base=0){
  return {x,z,w,d,yaw,height,kind,base,c:cos(yaw),s:sin(yaw)}
}
function distanceSq(b,x,z){
  const u=x-b.x,v=z-b.z
  return max(0,abs(u*b.c-v*b.s)-b.w*.5)**2+max(0,abs(u*b.s+v*b.c)-b.d*.5)**2
}
function indexSolids(){
  const cells=new Map()
  const add=b=>{
    const rx=5+(abs(b.c)*b.w+abs(b.s)*b.d)/2
    const rz=5+(abs(b.s)*b.w+abs(b.c)*b.d)/2
    for(let i=Math.floor((b.x-rx)/16);i<=Math.floor((b.x+rx)/16);i++){
      for(let j=Math.floor((b.z-rz)/16);j<=Math.floor((b.z+rz)/16);j++){
        const k=i+256*j
        if(!cells.has(k))cells.set(k,[])
        cells.get(k).push(b)
      }
    }
  }
  function perimeter(ring,kind){
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const dx=ring[i]-ring[j],dz=ring[i+1]-ring[j+1],length=hypot(dx,dz)
      if(length<.01)continue
      add(bounds(ring[j]+dx/2,ring[j+1]+dz/2,length+.03,.09,Math.atan2(-dz,dx),4,kind))
    }
  }
  const empty=[]
  return {add,perimeter,near:(x,z)=>cells.get(Math.floor(x/16)+256*Math.floor(z/16))||empty}
}

export function makeDrive(data,audio,notify){
  const building=grid(data.buildings.map(([l])=>[l])),sidewalk=grid(data.blocks)
  const height=(x,z)=>sidewalk(x,z,0) ? .15 : 0
  const walls=indexSolids()
  for(const [poly] of data.buildings)walls.perimeter(poly,'building')
  for(const rings of data.blocks)for(const ring of rings)walls.perimeter(ring,'curb')
  const [west,east,north,south]=limits
  walls.perimeter([west,north,east,north,east,south,west,south],'edge')
  for(const {x,z,nx,nz} of data.exits){
    walls.add(bounds(x+nx*2.4,z+nz*2.4,nx?3.7:10.8,nz?3.7:10.8,0,3))
  }
  walls.add(bounds(plaza.x,plaza.z,plaza.width,plaza.depth,plaza.yaw,2.65))
  let props=indexSolids()
  function setProps(items){
    props=indexSolids()
    for(const {x,z,w,d,yaw=0,height:h=2} of items){
      if(w>0&&d>0&&h>0)props.add(bounds(x,z,w,d,yaw,h,'prop',height(x,z)))
    }
  }
  // A walking partner stays on the pavement. Check the same entrance,
  // prop and building bounds that resolve the player's physical contacts.
  function canStroll(x,z,playerContact=false){
    // Cannon lets the .31 m player capsule slide along walls and planters.
    // Leave a small contact tolerance for its centre. Keep the full margin
    // for the companion and every intermediate route sample.
    const r=playerContact?radius-.015:.33
    return height(x,z)>.1&&!building(x,z,r)&&
      !walls.near(x,z).some(b=>distanceSq(b,x,z)<r*r)&&
      !props.near(x,z).some(b=>distanceSq(b,x,z)<r*r)&&
      !(parked&&distanceSq(parked,x,z)<r*r)
  }

  const world=new World({gravity:new Vec3(0,-9.81,0)})
  world.defaultContactMaterial.friction=0
  world.defaultContactMaterial.restitution=0
  world.solver.iterations=8
  const floor=new Body({shape:new Plane(),mass:0})
  floor.quaternion.setFromEuler(-Math.PI/2,0,0)
  const radius=.31,hip=.89
  const person=new Body({mass:76,fixedRotation:true,linearDamping:0})
  for(const y of [radius-hip,0,hip-radius])person.addShape(new Sphere(radius),new Vec3(0,y,0))
  const car=new Body({mass:1540,shape:new Box(new Vec3(.97,.67,2.4)),fixedRotation:true,linearDamping:0})
  // Road contact constrains the chassis vertically. Lateral and longitudinal
  // velocities are solved separately so that steering preserves momentum.
  car.linearFactor.set(1,0,1)
  const p={color:'#ff3216'}
  let body,parked,lastWarning=-3500,crash=0,jumpHeld=false,jumpBuffer=0,groundGrace=0
  let traffic=[]
  const contacts=new Map(),actorPool=[]
  function place(mode,x,z,yaw){
    if(body)world.removeBody(body)
    if(floor.world)world.removeBody(floor)
    const walking=mode==='walk',y=walking?height(x,z):0
    body=walking?person:car
    body.velocity.setZero()
    body.angularVelocity.setZero()
    body.position.set(x,y+(walking?hip:.67),z)
    body.quaternion.setFromEuler(0,walking?0:yaw,0)
    world.addBody(body)
    if(walking)world.addBody(floor)
    Object.assign(p,{mode,x,y,z,yaw,travelYaw:yaw,speed:0,vy:0,grounded:true,gas:false,steer:0,braking:false})
    parked=bounds(p.carX,p.carZ,1.94,4.8,p.carYaw,1.41)
    jumpHeld=false
    jumpBuffer=crash=0
    groundGrace=.08
  }
  function placeWalker(yaw){
    Object.assign(p,{carX:16.6,carZ:-62,carYaw:0})
    traffic=[]
    place('walk',24.3,-65,yaw)
  }
  function spawn(){placeWalker(Math.PI)}
  function startRelay(){placeWalker(0)}
  function startRace(){
    Object.assign(p,{carX:8.95,carZ:47,carYaw:0})
    traffic=[]
    place('car',p.carX,p.carZ,p.carYaw)
  }
  function canExit(x,z){
    if(building(x,z,.34)||x<west||x>east||z<north||z>south)return false
    for(const b of [...walls.near(x,z),...props.near(x,z),...traffic]){
      if(b.kind!=='curb'&&distanceSq(b,x,z)<.34**2)return false
    }
    return true
  }
  function canBoard(){return p.mode==='walk'&&hypot(p.x-p.carX,p.z-p.carZ)<=4.6}
  function jump(){if(p.mode==='walk')jumpBuffer=.105}
  // Camera sweep in the same spatial index used by the contact solver.
  function cameraBlocked(x,y,z){
    if(building(x,z,.16))return true
    for(const index of [walls,props])for(const b of index.near(x,z)){
      if(b.kind==='curb'||b.kind==='edge'||y>b.base+b.height+.16||y<b.base-.16)continue
      if(distanceSq(b,x,z)<.16**2)return true
    }
    return p.mode==='walk'&&y<1.53&&distanceSq(parked,x,z)<.16**2
  }
  function toggle(){
    if(p.mode==='car'){
      if(abs(p.speed)>2.4){notify('정차 후 내릴 수 있어요.');return}
      const kerb=sidewalk(p.x+1.76*cos(p.yaw),p.z-1.76*sin(p.yaw),0)
      for(const k of kerb?[1,-1]:[-1,1]){
        const x=p.x+1.76*k*cos(p.yaw),z=p.z-1.76*k*sin(p.yaw)
        if(!canExit(x,z))continue
        place('walk',x,z,p.yaw)
        audio.door()
        return
      }
      notify('차 문을 열 공간이 부족합니다.')
    }else{
      if(!canBoard()){notify('차량 가까이에서 탑승하세요. 지도에 P로 표시됩니다.');return}
      place('car',p.carX,p.carZ,p.carYaw)
      audio.door()
    }
  }

  // Vehicle and pedestrian trajectories come from traffic.js. Give each
  // a kinematic collider, reused across frames, moving at its actual speed.
  function actorsAt(actors,dt){
    traffic.length=0
    for(const a of actors){
      const w=a.width||2*a.radius,d=a.length||w
      if(!(w>0&&d>0))continue
      const yaw=a.yaw||0,velocity=a.speed||0
      const vx=-sin(yaw)*velocity,vz=-cos(yaw)*velocity
      const i=traffic.length
      let b=actorPool[i]
      if(!b||b.w!==w||b.d!==d||b.radius!==a.radius){
        b=actorPool[i]=bounds(0,0,w,d,0,a.radius?1.78:w>2.2?3.1:1.5,'actor',a.radius ? .15 : 0)
        b.radius=a.radius
      }
      Object.assign(b,{x:a.x-vx*dt,z:a.z-vz*dt,yaw,c:cos(yaw),s:sin(yaw),vx,vz})
      traffic.push(b)
    }
  }
  let tick=0
  function activate(b){
    let proxy=contacts.get(b)
    if(!proxy){
      proxy=new Body({mass:0,type:b.kind==='actor'?Body.KINEMATIC:Body.STATIC})
      if(b.radius){
        for(const y of [-.5,0,.5])proxy.addShape(new Sphere(b.radius),new Vec3(0,y,0))
      }else proxy.addShape(new Box(new Vec3(b.w/2,b.height/2,b.d/2)))
      contacts.set(b,proxy)
      world.addBody(proxy)
    }
    if(b.kind==='actor'||!proxy.last){
      proxy.position.set(b.x,b.base+b.height/2,b.z)
      proxy.quaternion.setFromEuler(0,b.yaw,0)
      proxy.velocity.set(b.vx||0,0,b.vz||0)
      proxy.aabbNeedsUpdate=true
    }
    proxy.last=tick
  }
  function surroundings(walking){
    tick++
    const {x,z}=p
    const reachSq=walking?1.5**2:4**2
    for(const b of walls.near(x,z)){
      if(walking&&b.kind==='curb')continue
      if(distanceSq(b,x,z)>reachSq)continue
      activate(b)
      if(b.kind==='edge'&&performance.now()-lastWarning>3500){
        lastWarning=performance.now()
        notify('탐험 구역 끝입니다. R 키로 강남역에 돌아갈 수 있어요.')
      }
    }
    // A changing support plane follows the street and small risers. Tall
    // obstacles remain solid until the feet clear them during a jump.
    let support=walking?height(x,z):0
    for(const b of props.near(x,z)){
      const dist=distanceSq(b,x,z)
      if(dist>reachSq)continue
      const top=b.base+b.height
      if(walking&&top<=p.y+(p.grounded ? .215 : .015)){
        if(dist<.19**2)support=max(support,top)
      }else activate(b)
    }
    if(walking&&distanceSq(parked,x,z)<reachSq)activate(parked)
    for(const b of traffic)if(distanceSq(b,x,z)<reachSq)activate(b)
    for(const [b,proxy] of contacts)if(proxy.last!==tick){
      world.removeBody(proxy)
      contacts.delete(b)
    }
    if(walking){
      floor.position.y=support
      floor.aabbNeedsUpdate=true
      if(p.y<support)person.position.y=hip+support
    }
    return support
  }
  function walk(h,target,speed){
    const v=person.velocity
    if(p.grounded)groundGrace=.08
    if(jumpBuffer>0&&groundGrace>0){
      person.applyImpulse(new Vec3(0,person.mass*3.25,0))
      jumpBuffer=groundGrace=0
      p.grounded=false
    }
    jumpBuffer-=h
    groundGrace-=h
    const dx=-sin(target)*speed-v.x,dz=-cos(target)*speed-v.z
    const acceleration=p.grounded?(speed>2?5.8:speed?4.45:6.3):(speed?1.5:.23)
    const t=min(1,acceleration*h/(hypot(dx,dz)||1))
    v.x+=dx*t
    v.z+=dz*t
    if(speed)p.yaw+=Math.atan2(sin(target-p.yaw),cos(target-p.yaw))*(1-Math.exp(-15*h))
  }
  function drive(h,gas,back,side,brake){
    const v=car.velocity,s=sin(p.yaw),c=cos(p.yaw)
    const forward=-v.x*s-v.z*c,speed=abs(forward),lateral=v.x*c-v.z*s
    p.braking=!!(brake||back&&forward>.01||gas&&forward<-.01)
    p.gas=!!gas
    p.steer=damp(p.steer,side,9,h)
    // Wheel torque tapers at high RPM. Add rolling resistance, engine
    // braking on lift-off, and aerodynamic drag proportional to v².
    const drag=.22+.00155*speed*speed
    const resistance=p.braking?12.7+drag:gas||back?drag:1.52+.036*speed+drag
    const thrust=p.braking?0:gas?10.4/(1+speed*.034):back?-5.3:0
    const next=clamp(sign(forward)*max(0,speed-h*resistance)+h*thrust,-10,52)
    const slip=lateral*Math.exp(-15*h)
    v.set(-s*next+c*slip,0,-c*next-s*slip)
    // Bicycle model with a 2.78 m wheelbase and speed-limited cornering.
    const lock=Math.atan(2.78/(6.72+.0165*speed*speed))
    const limit=13.2/max(speed,1)
    let yaw=p.yaw+h*clamp(next*Math.tan(lock*p.steer)/2.78,-limit,limit)
    if(!side&&abs(p.steer)<.075&&speed>3){
      const heading=Math.round(yaw/(Math.PI*.5))*(Math.PI*.5)
      if(abs(yaw-heading)<.049)yaw=damp(yaw,heading,4,h)
    }
    p.yaw=yaw
    car.quaternion.setFromEuler(0,yaw,0)
    car.aabbNeedsUpdate=true
  }
  function move(dt,keys,view,actors=[],focus=false){
    if(!(dt>0))return
    dt=min(dt,.15)
    const pressed=k=>+keys.has(k)
    const gas=pressed('KeyW')||pressed('ArrowUp'),back=pressed('KeyS')||pressed('ArrowDown')
    const side=(pressed('KeyA')||pressed('ArrowLeft'))-(pressed('KeyD')||pressed('ArrowRight'))
    const walking=p.mode==='walk',space=pressed('Space')
    const target=view+Math.atan2(side,gas-back)
    const speed=(side||gas!==back)?(pressed('ShiftLeft')||pressed('ShiftRight')?5.65:1.55):0
    if(walking&&space&&!jumpHeld)jump()
    jumpHeld=space
    actorsAt(actors,dt)
    body.position.set(p.x,walking?p.y+hip:.67,p.z)
    const steps=Math.ceil(dt*120),h=dt/steps
    for(let i=0;i<steps;i++){
      const support=surroundings(walking)
      if(walking)walk(h,target,speed)
      else drive(h,gas,back,side,space||focus)
      const v=body.velocity,oldX=v.x,oldZ=v.z
      world.step(h)
      p.x=body.position.x
      p.z=body.position.z
      for(const b of traffic){b.x+=b.vx*h;b.z+=b.vz*h}
      if(walking){
        p.y=body.position.y-hip
        p.grounded=v.y<=.05&&p.y<=support+.015
        if(p.grounded){
          p.y=support
          v.y=0
          person.position.y=support+hip
        }
        p.vy=v.y
        p.speed=hypot(v.x,v.z)
        // Feet track momentum during a sharp change of direction. Steering
        // still uses the intended view, so movement controls are unchanged.
        if(p.speed>.08)p.travelYaw=Math.atan2(-v.x,-v.z)
      }else{
        p.carX=p.x;p.carZ=p.z;p.carYaw=p.yaw
        p.speed=-sin(p.yaw)*v.x-cos(p.yaw)*v.z
      }
      if(abs(p.speed)<.001)p.speed=0
      crash-=h
      const impulse=hypot(v.x-oldX,v.z-oldZ)
      if(impulse>3&&crash<=0){audio.impact(min(1,impulse/17));crash=.65}
    }
  }
  spawn()
  return {p,spawn,syncLanding:(x,z,yaw)=>place('walk',x,z,yaw),startRace,startRelay,setProps,move,toggle,jump,canBoard,cameraBlocked,height,building,canStroll}
}
