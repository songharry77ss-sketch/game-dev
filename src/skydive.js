import * as T from 'three'
import {Cubes} from './geometry.js'

const {sin,cos,hypot,min,max,PI,atan2}=Math
const {clamp,damp,smoothstep,lerp}=T.MathUtils
const cells=11

// A double-skin ram-air wing. Each chamber is tensioned at its two ribs,
// with a rounded inlet, an inflated crown and a thin sewn trailing edge.
function section(i,u,v,upper){
  const span=2*(i+u)/cells-1
  const x=span*3.86
  const z=(v-.5)*(2.58-.28*span*span)+span*span*.28
  const crown=sin(PI*u)*(.51+.49*sin(PI*v))
  const camber=.25*sin(PI*v)+.135*(1-v)
  const thickness=(.27+.24*sin(PI*Math.sqrt(v)))*(1-v)+.019
  const y=-1.27*span*span+camber+(upper?thickness+.112*crown:-.071*crown)
  return new T.Vector3(x,y,z)
}

function wing(){
  const p=[],rgb=[],indices=[]
  const red=0xf13825,orange=0xff6c19,white=0xf9f7e9,navy=0x13213a,amber=0xffbb2b
  function grid(w,h,fn){
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const [point,color,tint]=fn(i/w,j/h)
      const k=p.length/3,n=w+1
      p.push(point.x,point.y,point.z)
      rgb.push(...new T.Color(color).multiplyScalar(tint).toArray())
      if(i&&j)indices.push(k-n-1,k-n,k,k-n-1,k,k-1)
    }
  }
  for(let i=0;i<cells;i++){
    const side=min(i,cells-1-i)
    const base=[navy,white,red,orange,amber,white][side]
    for(const upper of [false,true]){
      grid(8,15,(u,t)=>{
        const v=upper?1-t:t
        const tint=(.7+.3*sin(PI*u))*(.88+.12*sin(PI*v))
        return [section(i,u,v,upper),base,tint]
      })
      // Dark stitched edging on the trailing hem.
      grid(8,1,(u,t)=>{
        const q=section(i,u,.948+t*.052,upper)
        q.y+=upper?.004:-.004
        return [q,navy,1]
      })
    }
    for(const u of [0,1])grid(15,1,(v,t)=>[
      section(i,u,v,false).lerp(section(i,u,v,true),t),side===0?navy:base,.65
    ])
    for(const v of [0,1])grid(8,1,(u,t)=>[
      section(i,u,v,false).lerp(section(i,u,v,true),t),v?navy:0x161625,.83
    ])
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const cloth=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x120e0c})
  const canopy=new T.Mesh(g,cloth)
  canopy.castShadow=canopy.receiveShadow=true
  return canopy
}

function equipment(ped){
  const rig=new T.Group(),pack=new T.Group(),canopy=wing()
  rig.name='낙하산'
  pack.name='낙하산 가방'
  const kit=new Cubes()
  kit.box(0,1.23,.189,.35,.488,.174,0x222833)
  kit.box(0,1.285,.283,.309,.287,.039,0x363d44)
  kit.box(0,1.092,.278,.317,.083,.029,0xf3552c)
  for(const s of [-1,1]){
    kit.box(s*.126,1.26,.303,.032,.384,.013,0x13151c)
    kit.box(s*.136,1.43,.008,.054,.061,.277,0x171b22)
    kit.box(s*.136,1.232,-.12,.054,.427,.032,0x1a222b)
    kit.box(s*.136,1.276,-.142,.057,.044,.016,0xbcc2c7)
  }
  kit.build(pack)
  ped.add(pack)
  const lines=[],colors=[]
  for(let i=0;i<=cells;i++)for(const v of [.115,.81]){
    const s=i<=cells/2?-1:1
    const anchor=section(min(i,cells-1),i===cells?1:0,v,false)
    lines.push({s,v,anchor})
    const shade=new T.Color(i===0||i===cells?0xff9d48:0xf4f4e9)
    colors.push(...shade.toArray(),...shade.toArray())
  }
  const cords=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(lines.length*6),3).setUsage(T.DynamicDrawUsage)
  cords.setAttribute('position',points)
  cords.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const suspension=new T.LineSegments(cords,new T.LineBasicMaterial({vertexColors:true}))
  suspension.frustumCulled=false
  rig.add(canopy,suspension)
  const temp=new T.Vector3(),shoulder=new T.Vector3(),offset=new T.Vector3(),inverse=new T.Quaternion()
  function stretch(){
    canopy.updateMatrix()
    inverse.copy(rig.quaternion).invert()
    offset.subVectors(ped.position,rig.position)
    lines.forEach(({anchor,s,v},i)=>{
      temp.copy(anchor).applyMatrix4(canopy.matrix)
      shoulder.set(s*.136,1.445,v<.5?-.086:.09)
        .applyQuaternion(ped.quaternion).add(offset).applyQuaternion(inverse)
      points.setXYZ(i*2,shoulder.x,shoulder.y,shoulder.z)
      points.setXYZ(i*2+1,temp.x,temp.y,temp.z)
    })
    points.needsUpdate=true
  }
  rig.visible=pack.visible=false
  return {rig,pack,canopy,stretch}
}

export function makeSkydive(scene,drive,ped,data){
  const {p}=drive
  const {rig,pack,canopy,stretch}=equipment(ped)
  scene.add(rig)
  const limbs=[-1,1].map(s=>{
    const joint=key=>ped.getObjectByName(key+(s<0?'.L':'.R'))
    return {s,arm:joint('upperArm'),elbow:joint('elbow'),thigh:joint('thigh'),knee:joint('knee')}
  })
  const originalOrder=ped.rotation.order
  let active=false,deployed=false,opening=0,elapsed=0,vx=0,vz=0,bank=0
  const height=()=>max(0,p.y-drive.height(p.x,p.z))
  function start(){
    active=true
    deployed=false
    elapsed=opening=vx=vz=bank=0
    Object.assign(p,{mode:'walk',x:27,y:210,z:-64,yaw:PI,speed:0,vy:0,grounded:false,steer:0,gas:false,braking:false})
    pack.visible=true
    rig.visible=false
    ped.visible=true
  }
  function stop(){
    active=deployed=rig.visible=pack.visible=false
    ped.rotation.set(0,p.yaw,0,originalOrder)
    ped.userData.animate?.(0,0,true)
  }
  function step(h,forward,side,view,open){
    elapsed+=h
    const above=height()
    if(open||above<79)deployed=true
    if(deployed)opening=min(1,opening+h/1.38)
    const air=smoothstep(opening,0,1)
    // Quadratic drag, with a finite opening load and a final brake flare.
    const sink=lerp(.78,4.65,smoothstep(above,0,5))
    const drag=lerp(1/(54*54),1/(sink*sink),air*air)
    p.vy+=clamp(-9.81*(1+p.vy*Math.abs(p.vy)*drag),-9.81,32)*h

    // A guided approach gradually narrows the steering envelope to the
    // pedestrian plaza. Every swept step also checks the actual footprints.
    const reach=smoothstep(above,15,175)
    const sx=cos(view)*side-sin(view)*forward
    const sz=-sin(view)*side-cos(view)*forward
    const dx=27+(2.23+reach*19)*sx+reach*.72*sin(elapsed*.54)-p.x
    const dz=-59+(2.12+reach*15)*sz+reach*1.07*cos(elapsed*.49)-p.z
    const rate=min(1.02,(5.7+reach*3.9)/max(.01,hypot(dx,dz)))*smoothstep(above,0,2.7)
    vx=damp(vx,dx*rate,2.8,h)
    vz=damp(vz,dz*rate,2.8,h)
    const clearance=4.04
    if(!drive.building(p.x+vx*h,p.z,clearance))p.x+=vx*h
    else vx=0
    if(!drive.building(p.x,p.z+vz*h,clearance))p.z+=vz*h
    else vz=0
    p.speed=hypot(vx,vz)
    bank=damp(bank,clamp(-side*.25-vx*.016,-.36,.36),3.4,h)
    const heading=view+atan2(-side*.6,1+.26*forward)
    p.yaw+=atan2(sin(heading-p.yaw),cos(heading-p.yaw))*(1-Math.exp(-3*h))
    p.y+=p.vy*h
    if(height()<=.001){
      p.y=drive.height(p.x,p.z)
      p.grounded=true
      p.vy=p.speed=0
      stop()
      drive.syncLanding(p.x,p.z,p.yaw)
    }
  }
  function move(dt,keys,view=p.yaw){
    if(!active||!(dt>0))return
    const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
    const f=pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown')
    const s=pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft')
    const scale=1/max(1,hypot(f,s))
    const duration=min(dt,.15), steps=Math.ceil(duration*120)
    for(let i=0;i<steps&&active;i++)step(duration/steps,f*scale,s*scale,view,keys.has('Space'))
  }
  function draw(dt,time){
    if(!active)return
    const spread=smoothstep(opening,.04,.85)
    const airborne=smoothstep(height(),.12,2.4)
    const lean=airborne*lerp(-1.26+.04*sin(time*2),.096,spread)
    ped.rotation.set(lean,p.yaw,bank*.46*airborne,'YXZ')
    ped.position.set(p.x,p.y+.9*(1-cos(lean)),p.z)
    for(const {s,arm,elbow,thigh,knee} of limbs){
      if(arm)arm.rotation.set(.14+spread*.57,.06*s,s*lerp(1.28,2.39,spread)*airborne)
      if(elbow)elbow.rotation.set(.34+.23*spread,0,s*(.36+.15*spread))
      if(thigh)thigh.rotation.set(airborne*(.09+.19*spread),0,s*(.29-.16*spread))
      if(knee)knee.rotation.x=-airborne*(.71-.23*spread+.07*sin(time*3+s))
    }
    rig.visible=opening>.015
    if(!rig.visible)return
    rig.position.set(p.x,p.y,p.z)
    rig.rotation.y=p.yaw
    const inflate=smoothstep(opening,.06,1)
    const lift=smoothstep(opening,0,.65)
    const bob=sin(time*1.76)
    canopy.position.set(-bank*1.9,1.77+4.58*lift+.067*bob,.16+.38*(1-inflate))
    canopy.scale.set(.036+.964*inflate,.086+.914*inflate,.082+.918*inflate)
    canopy.rotation.set(-.076+.022*bob,0,bank*.67+.024*sin(time*1.44))
    stretch()
  }
  return {start,stop,move,draw,get active(){return active},get deployed(){return deployed},get height(){return active?height():0}}
}
