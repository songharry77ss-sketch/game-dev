// A chance meeting can turn into a short walk. Follow the player's actual
// footsteps around corners. Keep a separate route home for each companion
// so saying goodbye never teleports a character back through the scenery.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const point=p=>({x:p.x,z:p.z})
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const {sin,cos,atan2}=Math
const turn=a=>atan2(sin(a),cos(a))
const offsets=[0,.42,-.42,.82,-.82,1.22,-1.22,1.61,-1.61]

export function makeCompanions(actors,stand){
  const walks=new Map()
  let active=null
  function clear(a,b,endsAtPlayer=false){
    const steps=Math.ceil(distance(a,b)/.18)
    for(let i=steps;i>0;--i){
      const f=i/steps
      if(!stand(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,endsAtPlayer&&i===steps))return false
    }
    return true
  }
  const available=(actor,player)=>actor&&actors.includes(actor)&&player.mode==='walk'&&
    player.y<.45&&distance(player,actor)<3.65&&stand(actor.x,actor.z)&&clear(actor,player,true)

  function start(actor,player){
    if(!available(actor,player))return false
    if(active===actor)return true
    const angle=player.travelYaw??player.yaw??0
    const side=(actor.x-player.x)*cos(angle)-(actor.z-player.z)*sin(angle)
    const w=walks.get(actor)??{home:[point(actor)],record:point(actor)}
    Object.assign(w,{side:side<0?-1:1,angle,trail:[point(player)],stale:0,invalid:0,
      speed:actor.speed,heading:actor.yaw+Math.PI,goal:point(player),refresh:0,detour:1})
    walks.set(actor,w)
    active=actor
    return true
  }
  function leave(){active=null}
  function reset(){leave();walks.clear()}
  function occupied(x,z,actor){
    return actors.some(a=>a!==actor&&(a.x-x)**2+(a.z-z)**2<.89**2)
  }
  // Check the preferred shoulder first. On a narrow strip of paving fall
  // in behind the player instead of swapping sides every frame.
  function target(actor,player,w){
    const sx=cos(w.angle),sz=-sin(w.angle)
    for(const [side,gap] of [[w.side*1.12,.24],[w.side*.81,.71],[0,1.23],[-w.side*.91,.53]]){
      const v={x:player.x+side*sx-gap*sz,z:player.z+side*sz+gap*sx}
      if(!occupied(v.x,v.z,actor)&&clear(player,v)&&clear(actor,v))return v
    }
    for(let i=w.trail.length-1;i>=0;--i){
      if(clear(actor,w.trail[i]))return w.trail[i]
    }
    return actor
  }
  function record(w,actor){
    if(distance(w.record,actor)<.33)return
    const path=w.home
    if(path.length>1&&distance(path.at(-2),actor)<6&&clear(path.at(-2),actor))path.pop()
    path.push(point(actor))
    w.record=path.at(-1)
  }
  function returnTarget(actor,player,w){
    const path=w.home
    while(path.length>1){
      const via=path.at(-1),next=path.at(-2)
      if(distance(via,actor)<.16){path.pop();continue}
      // A pedestrian may have stopped on an earlier footprint while we
      // were away. Only cut a corner if the whole shortcut is walkable.
      const taken=occupied(via.x,via.z,actor)||player.mode==='walk'&&distance(via,player)<.91
      if(!taken||!clear(actor,next))break
      path.pop()
    }
    return path.at(-1)
  }
  function step(actor,player,dt,speaking){
    const w=walks.get(actor)
    if(!w)return null
    const range=distance(actor,player)
    if(active===actor){
      const ok=stand(player.x,player.z,true)
      w.invalid=ok?0:w.invalid+dt
      if(player.mode!=='walk'||player.y>2.8||range>8||distance(player,w.home[0])>52||
        w.invalid>1.15||w.stale>3.2)leave()
      else if(ok){
        if(player.speed>.38)w.angle+=turn((player.travelYaw??player.yaw??0)-w.angle)*(1-Math.exp(-7*dt))
        if(distance(w.trail.at(-1),player)>.32){
          w.trail.push(point(player))
          if(w.trail.length>34)w.trail.shift()
        }
        w.refresh-=dt
        if(w.refresh<=0){
          w.goal=target(actor,player,w)
          w.refresh=.095
        }
      }
    }
    const joining=active===actor
    if(!joining){
      if(distance(actor,w.home[0])<.024){
        Object.assign(actor,w.home[0],{speed:0})
        walks.delete(actor)
        return null
      }
      w.goal=returnTarget(actor,player,w)
    }
    const d=distance(w.goal,actor)
    const follow=joining&&player.speed>.38
    const desired=speaking||d<(joining?.12:.012)?0:joining?
      clamp(2.35*d+(follow?Math.min(1.6,player.speed)*.66:0),.35,2.48):1.76
    w.speed+=(desired-w.speed)*(1-Math.exp(-dt*(desired>w.speed?5.2:9.8)))
    const heading=atan2(w.goal.x-actor.x,w.goal.z-actor.z)
    let moved=0
    const length=Math.min(w.speed*dt,d)
    const waiting=!joining&&d<1.14&&(occupied(w.goal.x,w.goal.z,actor)||
      player.mode==='walk'&&distance(player,w.goal)<.9)
    if(length>.0001&&!speaking&&!waiting&&(!joining||d>.06)){
      const near=player.mode==='walk'&&range<1.2
      for(const offset of offsets){
        const angle=heading+offset*w.detour,x=actor.x+sin(angle)*length,z=actor.z+cos(angle)*length
        if(near&&Math.hypot(player.x-x,player.z-z)<Math.min(.9,range-.00001))continue
        if(occupied(x,z,actor)||!stand(x,z))continue
        if(offset<0)w.detour*=-1
        actor.x=x;actor.z=z;actor.yaw=angle+Math.PI
        w.heading=angle
        moved=length
        break
      }
    }
    actor.speed=dt>0?moved/dt:0
    if(joining){
      record(w,actor)
      w.stale=range>3.1&&actor.speed<.18&&!speaking?w.stale+dt:0
    }
    const watching=speaking||joining&&!follow&&range<3&&actor.speed<.42
    const look=watching?atan2(player.x-actor.x,player.z-actor.z):w.heading
    return {moved,look,watching,joining}
  }
  return {start,leave,step,reset,available,get active(){return active}}
}
