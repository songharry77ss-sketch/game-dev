import * as T from 'three'
import {addLeafLitter} from './walkway.js'
import {makeSkydive} from './skydive.js'
import {filmPipeline} from './film.js'
import {districtVisibility} from './visibility.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import {streetArt,streetReady} from './street-art.js'
import {addRoads} from './roads.js'
import {addBuildings} from './buildings.js'
import {makeCar} from './models.js'
import {makeAvatar} from './avatar.js'
import {makeEncounters} from './encounters.js'
import {boulevard} from './boulevard.js'
import {makeTraffic} from './traffic.js'
import {nightEffects} from './night.js'
import {makeSightline} from './sightline.js'
import {pairView} from './pair-view.js'
import {addSquare} from './square.js'
import {addSignals} from './signals.js'
const {sin,cos,abs,PI,max,min}=Math
const {damp,clamp}=T.MathUtils
export function makeWorld(canvas,data,drive){
  const {p}=drive
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.09,1150)
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  scene.background=new T.Color(0x98c9ed)
  const artwork=streetReady()
  new HDRLoader(streetArt).load('/sky.hdr',tex=>{
    tex.mapping=T.EquirectangularReflectionMapping
    scene.background=tex
    scene.backgroundRotation.y=1.51
  },undefined,()=>{})
  scene.fog=new T.FogExp2(0xb8cfdd,.00265)
  const hemi=new T.HemisphereLight(0xe0edff,0xc6b6b1,1.05)
  scene.add(hemi)
  const sun=new T.DirectionalLight(0xffe4c5,4.04)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(2048)
  Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:1,far:410})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.000019;sun.shadow.normalBias=.009;sun.shadow.radius=1.6
  scene.add(sun,sun.target)
  function light(){
    const x=Math.round(p.x/3)*3,z=Math.round(p.z/3)*3
    // Low sun along the station axis, with a narrower texel footprint near
    // pedestrians. In the car reserve enough shadow coverage for braking.
    const shadow=sun.shadow.camera
    const span=p.mode==='walk'&&p.y<8?21:46
    if(shadow.right!==span){
      Object.assign(shadow,{left:-span,right:span,top:span,bottom:-span})
      shadow.updateProjectionMatrix()
    }
    sun.position.set(x-45,91,z-214);sun.target.position.set(x,0,z)
  }
  light()
  let quality='auto',scale=1
  function resize(){
    const w=innerWidth,h=innerHeight
    camera.aspect=w/h;camera.updateProjectionMatrix()
    renderer.setPixelRatio(min(devicePixelRatio,quality==='high'?1.75:quality==='low'?.74:min(1.3,1350/Math.sqrt(w*h))*scale))
    renderer.setSize(w,h,false)
  }
  function setQuality(value){
    quality=value;scale=1
    renderer.shadowMap.enabled=quality!=='low';night.wet.visible=quality!=='low';resize()
  }
  addEventListener('resize',resize)
  resize()
  // Share one instant across all views, including the photo editor, pavement
  // reflections and shadow maps. A paused game also pauses the autumn wind.
  scene.userData.breeze={value:0}
  const solids=[],asphalt=addRoads(scene,data,solids),dark={value:0}
  const composite=filmPipeline(renderer,camera,sun,dark)
  const updateStreet=boulevard(scene,solids,dark)
  const scatterLeaves=addLeafLitter(scene)
  drive.setProps(solids)
  const sightline=makeSightline(camera)
  const front=pairView(drive.cameraBlocked)
  const encounters=makeEncounters(scene,undefined,sightline.add,camera.position,drive.canStroll)
  addBuildings(scene,data,dark)
  addSquare(scene)
  const signals=addSignals(scene), traffic=makeTraffic(scene,data.exits,dark,sightline.add)
  const car=makeCar(p.color),ped=makeAvatar()
  const skydive=makeSkydive(scene,drive,ped,data)
  const goal=new T.Group()
  const tint=new T.MeshBasicMaterial({color:0x39f0f8,transparent:true,opacity:.74,depthWrite:false,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(5.78,6.1,80),tint)
  ring.rotation.x=-PI/2;ring.position.y=.23
  const beam=new T.Mesh(new T.CylinderGeometry(6,6,2.4,48,1,true),tint.clone())
  beam.material.opacity=.15;beam.position.y=1.36
  const point=new T.Mesh(new T.ConeGeometry(.92,1.35,4),tint);point.rotation.x=PI
  goal.add(ring,beam,point);goal.visible=false
  scene.add(car,ped,goal)
  const night=nightEffects(scene,sun,hemi,car,asphalt,dark)
  night.wet.getReflectionCamera(camera).userData.roadReflection=true
  const restoreDistrict=districtVisibility(scene,camera,sun,night.wet)
  const bounce=new T.PointLight(0xffead8,0,7.8,2)
  scene.add(bounce)
  let cameraMode=0,heading=p.yaw,orbit=0,pitch=0,grabbing=false,delay=0,boom=Infinity,stepY=p.y,portrait=0,look=0
  const delta=a=>Math.atan2(sin(a),cos(a))
  let travel=p.yaw
  canvas.addEventListener('pointerdown',e=>{
    if(grabbing!==false)return
    grabbing=e.pointerId;canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e=>{
    if(grabbing!==e.pointerId)return
    if(p.mode==='walk'&&cameraMode!==3)heading-=e.movementX*.005
    else orbit-=e.movementX*.006
    pitch=clamp(pitch+e.movementY*.004,-.46,.78)
    delay=1.25
  })
  const release=e=>{if(grabbing===e.pointerId)grabbing=false}
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release)
  function cancelDrag(){
    const id=grabbing
    grabbing=false
    if(id!==false&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  }
  addEventListener('blur',cancelDrag)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDrag()})
  function resetView(standard=false){
    if(standard)cameraMode=0
    front.reset()
    pair=0;panPair=.35
    heading=travel=p.yaw;pitch=orbit=delay=0;boom=Infinity;stepY=p.y;portrait=0
  }
  let openBlend=0,pair=0,panPair=.35,firstPairView=false
  let focusDepth=1.95
  function cameraMove(dt,speaker,walkShot,subject,still=false){
    if(cameraMode===3&&(!encounters.companion||p.mode!=='walk'||skydive.active)){
      cameraMode=0;orbit=pitch=0;front.reset()
    }
    focusDepth=1.95
    bounce.intensity=0
    portrait=0
    if(walkShot!==null){
      // Eye-level tracking while the same three actors walk towards the
      // square. All positions are live world coordinates, including the feet.
      const a=encounters.actors[3], wide=camera.aspect>1.18
      // Travel to the shop side of the pavement as the station clears the
      // group. A narrow phone screen needs a more head-on composition.
      const sweep=T.MathUtils.smoothstep(camera.aspect,1.15,1.62)
      const arc=1-T.MathUtils.smoothstep(walkShot,1.65,6.15)
      const z=p.z+.31*sweep
      const dz=max(2.6,z-a.z)
      const reveal=1-T.MathUtils.smoothstep(walkShot,1,8.5)
      const drift=.18*T.MathUtils.smoothstep(walkShot,5.9,8.45)
      const x=p.x+T.MathUtils.lerp(.48*(.62+.38*reveal),1.12+arc*1.07+drift,sweep)+.04*sin(walkShot*1.32)
      const d=Math.hypot(x-a.x,dz)
      const [flute,,,,caster]=encounters.actors
      const call=encounters.greetingWeight()
      const left=Math.atan2(x-flute.x+.37+.37*call,z-flute.z-.25*call)
      const right=Math.atan2(x-caster.x-.39,z-caster.z)
      const mid=(left+right)*.5
      const pan=mid+sweep*clamp(Math.atan2(x-a.x,dz)-.02-mid,0,.063)
      const height=1.43+.068*sweep+.009*cos(walkShot*7.46)
      camera.position.set(x,height,z)
      camera.rotation.set(-Math.atan2(height-1.06,d),pan,.0018*sin(walkShot*3.73),'YXZ')
      const fit=(wide?1.04:1.13)*Math.tan(max(left-pan,pan-right))/camera.aspect
      // Keep the edge actors' hands in frame, including during the greeting.
      // On widescreens, let the centre walker fill more of the frame.
      camera.fov=2*Math.atan(max((1.074+.013*sweep)/d,fit))*180/PI
      camera.updateProjectionMatrix()
      bounce.position.set(a.x+(night.enabled()?-.98+.6*call:-2.24+1.65*call),height+1.74,a.z+2.74)
      bounce.intensity=night.enabled()?21+4*call:21+1.7*call
      focusDepth=max(5,d+1.7)
      ped.visible=false
      car.children[0].visible=true
      portrait=wide?.27:.21
      if(subject){
        // Long-lens reverse angle. Keep the moving pedestrian and hand-held
        // props in focus without changing the player's position or route.
        const side=subject===flute?1:subject===caster?-1:0
        const camX=subject.x+.68*side+.33*sin(.68*walkShot)
        const camY=subject.eyeY+.025+.013*cos(walkShot*4.12)
        const radius=Math.hypot(camX-subject.x,p.z-subject.z)
        let angle=Math.atan2(camX-subject.x,p.z-subject.z)
        // Orbit the still camera toward each person's actual eyeline. Their
        // head, wrists and stride stay exactly as they were at shutter time.
        if(still&&call>0)angle+=call*(side?.79:.53)*clamp(delta(encounters.portraitYaw(subject)-angle),-.57,.57)
        const down=wide?.32:.388
        const frame=max(.529,(.44+.111*call)/camera.aspect)
        camera.position.set(subject.x+radius*sin(angle),camY,subject.z+radius*cos(angle))
        camera.rotation.set(-Math.atan2(down,radius),angle-side*.024+call*.044,.0014*sin(walkShot*3.73),'YXZ')
        camera.fov=2*Math.atan(frame/radius)*180/PI
        camera.updateProjectionMatrix()
        focusDepth=radius+.46
        portrait=.94
      }
      return
    }
    if(skydive.active){
      const pov=cameraMode===2
      openBlend=damp(openBlend,skydive.deployed?1:0,3,dt)
      const tilt=clamp((pov?.89:.78)-openBlend*(pov?.37:.386)+pitch,.08,1.44)
      let depth=pov?-.26:(cameraMode===1?11:6.75)+5.2*openBlend
      const dx=sin(heading),dz=cos(heading)
      if(!pov&&p.y<95){
        for(let i=.5;i<=depth;i+=.4){
          if(drive.building(p.x+dx*i,p.z+dz*i,.32)){depth=max(.65,i-.42);break}
        }
      }
      const y=p.y+(pov?1.58:1+1.69*openBlend)
      camera.position.set(p.x+dx*depth,y+depth*Math.tan(min(tilt,1.11)),p.z+dz*depth)
      camera.rotation.set(-tilt,heading,0,'YXZ')
      camera.fov=damp(camera.fov,(camera.aspect<1?85:67)+4*(1-openBlend),6,dt)
      camera.updateProjectionMatrix()
      car.children[0].visible=true
      ped.visible=!pov
      return
    }
    openBlend=0
    const carMode=p.mode==='car'
    if(carMode){
      heading+=delta(p.yaw-heading)*(1-Math.exp(-dt*6.1))
      delay-=dt
      if(grabbing===false&&delay<0){
        orbit=damp(orbit,0,5,dt);pitch=damp(pitch,0,5,dt)
      }
    }
    const speed=abs(p.speed),first=cameraMode===2
    const listening=!carMode&&speaker&&p.grounded&&speed<.25&&grabbing===false&&cameraMode===0
    if(!carMode)delay-=dt
    const focus=listening&&delay<0
    if(focus){
      const dx=speaker.x-p.x,dz=speaker.z-p.z
      look=Math.atan2(-dx,-dz)
      // Reverse angle for an idle conversation. Do not steer the walking
      // controls, so leaving a conversation restores the player's view.
      const view=look+.19, h=speaker.eyeY, narrow=camera.aspect<1
      const d=narrow?1.48:1.34, offset=narrow?0:.097
      const x=speaker.x+d*sin(view)-offset*cos(view)
      const z=speaker.z+d*cos(view)+offset*sin(view)
      if(!drive.cameraBlocked(x,h,z)){
        portrait=1
        camera.position.set(x,h+.025,z)
        camera.rotation.set(narrow?-.238:-.125,view,0,'YXZ')
        camera.fov=narrow?58:34
        camera.updateProjectionMatrix()
        bounce.position.set(x-.58*cos(view),h+.53,z+.58*sin(view))
        bounce.intensity=night.enabled()?2.15:1.42
        ped.visible=false
        car.children[0].visible=true
        return
      }
    }
    const a=heading+orbit
    const partner=encounters.companion
    const along=partner&&!carMode&&!first
    if(along&&cameraMode===3){
      const distance=front.place(camera,p,partner,dt,pitch,orbit)
      if(distance){
        focusDepth=distance+.66
        portrait=.34
        look=travel
        bounce.position.set(camera.position.x,3.27,camera.position.z)
        bounce.intensity=night.enabled()?19.3:11.5
        ped.visible=car.children[0].visible=true
        return
      }
    }
    const shoulder=along?clamp(((partner.x-p.x)*cos(a)-(partner.z-p.z)*sin(a))*.49,-.85,.85):.35
    panPair=damp(panPair,shoulder,4.3,dt)
    pair=damp(pair,along?1:0,4.3,dt)
    const extra=first?0:pair*(camera.aspect<.86?1.03:.35)
    const lens=cameraMode===3?0:cameraMode
    const dist=carMode?[7.45,9.8,-1.55][lens]:[3.24,4.92,-.13][lens]+extra
    const high=carMode?[2.49,3.85,1.28][lens]:[1.56,2.18,1.66][lens]
    stepY=p.grounded?damp(stepY,p.y,16,dt):p.y
    const up=carMode?0:stepY
    const eye=d=>high+up+max(-high+.4,d*sin(pitch))
    const lateral=d=>carMode||first?0:panPair*min(1,d/1.2)
    const x=d=>p.x+sin(a)*d*cos(pitch)+cos(a)*lateral(d)
    const z=d=>p.z+cos(a)*d*cos(pitch)-sin(a)*lateral(d)
    let depth=dist
    if(!first){
      for(let i=.24;i<dist+.22;i+=.22){
        if(drive.cameraBlocked(x(i),eye(i),z(i))){depth=max(.01,i-.25);break}
      }
      boom=depth>boom?damp(boom,depth,9,dt):depth
      depth=boom
    }
    camera.position.set(x(depth),eye(depth),z(depth))
    const down=first?.035:carMode?(cameraMode===0?.099:.156):.121
    camera.rotation.set(-down-pitch,a,carMode?-.017*p.steer*min(speed/14,1):0,'YXZ')
    const fov=(camera.aspect<1?75:57)+(carMode?min(10,speed*.23):0)
    camera.fov=carMode?damp(camera.fov,fov,4,dt):fov
    camera.updateProjectionMatrix()
    car.children[0].visible=!(first&&carMode)
    ped.visible=!carMode&&!first&&depth>.59
  }
  function lighting(enabled){
    night.set(enabled,quality)
    if(scene.background.isColor)scene.background.set(enabled?0x0a1127:0x98c9ed)
    if(scene.environment===rt.texture)reflect()
  }
  const marker=new T.Vector3()
  function projectActor(actor){
    return projectPoint(actor.x,actor.eyeY+.37,actor.z)
  }
  function projectPoint(x,y,z){
    marker.set(x,y,z).project(camera)
    return marker.z<1&&marker.z>-1&&abs(marker.x)<.96&&abs(marker.y)<.86?marker:null
  }
  const rt=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,type:T.HalfFloatType})
  const cube=new T.CubeCamera(.3,490,rt)
  // Both probes resolve to the same PMREM face size. Black provides no
  // indirect light while capturing the street and never samples the target
  // being written. Keep the two headlight slots too, with their power off.
  const black=new T.DataTexture(new Uint8Array(4*2*4),4,2)
  black.mapping=T.EquirectangularReflectionMapping
  black.needsUpdate=true
  const [shell,shadow]=car.children
  function reflect(){
    const before=[shell.visible,shadow.visible,ped.visible,goal.visible,night.wet.visible]
    restoreDistrict()
    sightline.update(null)
    night.wet.visible=false
    shell.visible=shadow.visible=ped.visible=goal.visible=false
    night.ignition(false)
    cube.position.set(19.5,3,-57)
    // All six faces share the same light, scene and frame. One shadow map
    // is sufficient for the complete environment capture.
    const shadows=renderer.shadowMap,auto=shadows.autoUpdate
    shadows.autoUpdate=false
    shadows.needsUpdate=shadows.enabled
    scene.environment=black
    try{cube.update(renderer,scene)}
    finally{
      shadows.autoUpdate=auto
      ;[shell.visible,shadow.visible,ped.visible,goal.visible,night.wet.visible]=before
      night.ignition(p.mode==='car')
    }
    scene.environment=rt.texture
    car.children[0].material.envMap=rt.texture
    car.children[0].material.envMapIntensity=night.enabled()?1.35:.73
    car.children[0].material.needsUpdate=true
  }
  async function prepare(time,walkShot,progress){
    encounters.update(0,time,p,walkShot!==null)
    traffic(0,time,p,encounters.actors,walkShot)
    signals(time)
    light()
    updateStreet(time)
    scene.userData.breeze.value=time*1.16
    scene.environment=black
    // Compile the linear scene pass in parallel with image loading. The
    // default framebuffer would compile a separate sRGB variant instead.
    renderer.setRenderTarget(rt)
    let shaders
    try{shaders=renderer.compileAsync(scene,camera)}
    finally{renderer.setRenderTarget(null)}
    await Promise.all([artwork,shaders])
    await progress()
    reflect()
    // Warm walking, close-up and the other side of the boulevard without
    // advancing traffic, dialogue, the player's position or the game clock.
    draw(0,time,null,null)
    camera.rotation.y+=PI
    present()
    cameraMove(0,null,0,encounters.actors[3])
    present()
    resetView(true)
    draw(0,time,null,null,walkShot)
    const gl=renderer.getContext()
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(!fence)return
    gl.flush()
    const until=performance.now()+4000
    while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED&&performance.now()<until)
      await new Promise(resolve=>setTimeout(resolve,12))
    gl.deleteSync(fence)
  }
  let lastChange=0,frames=0
  function present(){
    if(composite&&quality!=='low')composite(scene,quality,portrait,focusDepth)
    else renderer.render(scene,camera)
  }
  // Render directly from the paused world. Keep all four lenses on the same
  // 16:9 sensor even if the player turns their phone after taking the photo.
  function shootStrip(walkShot,subject,darkShot,consume){
    const size=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio()
    const aspect=camera.aspect,restoreLight=night.enabled()
    const width=quality==='low'?1088:1440
    const shadows=renderer.shadowMap,auto=shadows.autoUpdate
    try{
      if(darkShot!==restoreLight)lighting(darkShot)
      renderer.setDrawingBufferSize(width,width*9/16,1)
      camera.aspect=16/9
      // The cast and sun do not move while the four lenses are exposed.
      shadows.autoUpdate=false
      shadows.needsUpdate=shadows.enabled
      const {actors}=encounters
      for(const [index,person] of [null,actors[0],actors[3],actors[4]].entries()){
        cameraMove(0,null,walkShot,person,true)
        present()
        consume(index,canvas)
      }
    }finally{
      shadows.autoUpdate=auto
      shadows.needsUpdate=shadows.enabled
      renderer.setDrawingBufferSize(size.x,size.y,ratio)
      camera.aspect=aspect
      if(darkShot!==restoreLight)lighting(restoreLight)
      cameraMove(0,null,walkShot,subject)
      present()
    }
  }
  function draw(dt,time,dest,speaker,walkShot=null,subject=null,listening=null){
    scene.userData.breeze.value=time*1.16
    updateStreet(time);light();cameraMove(dt,speaker,walkShot,subject)
    night.wet.visible=quality!=='low'&&p.y<22
    night.ignition(p.mode==='car')
    car.position.set(p.carX,0,p.carZ);car.rotation.y=p.carYaw
    const body=car.children[0],rolling=p.mode==='car'&&abs(p.speed)>1
    body.rotation.z=damp(body.rotation.z,rolling?-p.steer*.025*min(1,abs(p.speed)/13):0,6,dt)
    body.rotation.x=damp(body.rotation.x,rolling?(p.braking?-.012:p.gas?.004:0):0,8,dt)
    car.userData.animate(dt,p.mode==='car'?p.speed:0,p.steer,p.braking)
    const turnWeight=p.mode==='walk'&&!skydive.active?T.MathUtils.smoothstep(p.speed,.28,2.55)*.93:0
    const facing=p.yaw+turnWeight*delta((p.travelYaw??p.yaw)-p.yaw)
    const turn=delta(facing-travel)*(1-Math.exp(-dt*18))
    travel+=turn
    ped.position.set(p.x,p.y,p.z);ped.rotation.y=travel+portrait*delta(look-travel)
    const lift=p.grounded?0:skydive.active?1:max(0,p.y-drive.height(p.x,p.z))
    const partner=encounters.companion
    const bearing=partner&&Math.hypot(p.x-partner.x,p.z-partner.z)<2.45?
      delta(Math.atan2(p.x-partner.x,p.z-partner.z)-ped.rotation.y):null
    ped.userData.animate(dt,p.mode==='walk'?p.speed:0,p.grounded,dt>0?turn/dt:0,lift,bearing,listening)
    scatterLeaves(dt,p.mode==='walk'&&p.grounded&&walkShot===null?ped.userData.soles:null,encounters.soles)
    if(skydive.active)skydive.draw(dt,time)
    sightline.update(ped.visible&&!skydive.active&&walkShot===null?ped.position:null,
      cameraMode===3?encounters.companion:null)
    goal.visible=!!dest&&!skydive.active
    if(dest){
      goal.position.set(dest.x,0,dest.z)
      point.position.y=4.6+sin(time*3)*.35;point.rotation.y=time
    }
    present()
    if(quality==='auto'&&time>4&&dt>0){
      if(!lastChange)lastChange=performance.now()
      const duration=performance.now()-lastChange
      frames++
      if(duration>2600){
        const fps=frames*1000/duration
        const next=clamp(scale+(fps<31?-.12:fps>56?.05:0),.63,1)
        if(next!==scale){scale=next;resize()}
        lastChange=performance.now();frames=0
      }
    }
  }
  return {draw,prepare,encounters,shootStrip,skydive,lighting,setQuality,resetView,cancelDrag,traffic,signals,projectActor,projectPoint,setColor:hex=>car.userData.setColor(hex),view:()=>heading,
    offerFrontView(){firstPairView=true},
    cycle(){
      // A change of lens during a sidestep must not steer the next step.
      const direction=heading,body=travel
      const takePair=(firstPairView||cameraMode===0)&&encounters.companion&&p.mode==='walk'
      cameraMode=takePair?3:cameraMode===3?1:(cameraMode+1)%3
      firstPairView=false
      resetView()
      if(p.mode==='walk'&&encounters.companion){heading=direction;travel=body}
      return ['추적 시점','넓은 시점',p.mode==='car'?'보닛 시점':'1인칭 시점','동행 정면 · 걸어오는 두 사람'][cameraMode]
    }}
}
