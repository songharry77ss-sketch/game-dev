// Front tracking camera. Its azimuth is independent of the heading used
// for steering, so cutting to the reverse angle never reverses a step.
const {sin,cos,abs,min,max,atan2,hypot,PI}=Math
const clamp=(x,lo,hi)=>min(hi,max(lo,x))
const angle=a=>atan2(sin(a),cos(a))

export function pairView(blocked){
  let yaw,reach=Infinity,frame=0,wait=0,lean
  function reset(){yaw=lean=undefined;reach=Infinity;frame=wait=0}
  function place(camera,player,actor,dt,tilt=0,orbit=0){
    wait=max(0,wait-dt)
    if(wait>0)return false
    const dx=actor.x-player.x,dz=actor.z-player.z
    if(hypot(dx,dz)>4.8)return false
    const x=player.x+.5*dx,z=player.z+.5*dz
    const moving=player.speed>.29
    const facing=moving?player.travelYaw:player.yaw
    const target=facing+PI
    if(yaw===undefined)yaw=target
    else if(moving)yaw+=clamp(angle(target-yaw)*(1-Math.exp(-5*dt)),-dt*2.83,dt*2.83)
    const across=dx*cos(yaw)-dz*sin(yaw)
    const behind=dx*sin(yaw)+dz*cos(yaw)
    // Slide to one side of the path if a companion is directly behind
    // the player. Keep faces separate without rotating either character.
    const skew=clamp(-behind*across*.38,-.23,.23)
    const side=Math.sign(behind||1)*.58*max(0,1-abs(across)/.86)
    if(lean===undefined)lean=skew+side
    else lean+=(skew+side-lean)*(1-Math.exp(-5*dt))
    const a=yaw+lean+orbit
    const sx=sin(a),sz=cos(a)
    const halfWidth=.5*abs(dx*sz-dz*sx)
    const halfDepth=.5*abs(dx*sx+dz*sz)
    const wanted=3.83+halfDepth+.23*halfWidth
    const high=1.51+clamp(tilt,-.31,.54)*1.87
    const lift=max(0,player.y-.15)
    const center=1.09+.48*lift
    const nearest=1.48+halfDepth
    let clear=wanted
    for(let d=.22;d<=wanted+.21;d+=.21){
      const at=min(wanted,d)
      if(blocked(x+sx*at,high,z+sz*at)){clear=at-.23;break}
    }
    if(clear<nearest){
      wait=.34
      return false
    }
    reach=clear<reach?clear:reach+(clear-reach)*(1-Math.exp(-6.7*dt))
    const fit=max(1.15+.52*lift,(halfWidth+.46)/camera.aspect)
    const tangent=fit/max(.6,reach-halfDepth-.12)
    frame=tangent>frame?tangent:frame+(tangent-frame)*(1-Math.exp(-5.4*dt))
    camera.position.set(x+sx*reach,high,z+sz*reach)
    camera.rotation.set(-atan2(high-center,reach),a,0,'YXZ')
    camera.fov=360/PI*Math.atan(frame)
    camera.updateProjectionMatrix()
    return reach+halfDepth
  }
  return {reset,place}
}
