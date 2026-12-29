import {plaza} from './plaza-layout.js'

// Paths around the ends of the Gangnam Square sign, in street coordinates.
// The western gate sits between the flower bed and the curved guardrail.
const south={x:38.65,z:-33.4},aisle={x:30.4,z:-37}
const west=[
  {x:27,z:-53.5},{x:22.2,z:-51.8},{x:22.1,z:-45.5},
  aisle,south
]
const east=[
  {x:30.3,z:-52.8},{x:36,z:-48.1},{x:45.2,z:-43.9},{x:45.2,z:-34.3},
  south,aisle
]
const canopies=[{x:45.2,z:-37.3},{x:52,z:-34.2},{x:55.3,z:-33.6}]
const slope=-Math.tan(plaza.yaw)

export function plazaRoute(player,target,canStroll){
  if(!(player.x>=18&&player.x<=64&&player.z>=-96&&player.z<=-23&&
       target.x>=28&&target.x<=61&&target.z>=-39&&target.z<=-26))return []
  if(!canStroll(player.x,player.z,true)||!canStroll(target.x,target.z))return []

  // Probe every fifth sample first to reject obstructed lines cheaply.
  // Complete all remaining samples before accepting any leg.
  let budget=1200
  function clear(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.hypot(dx,dz)/.18)
    for(let pass=0;pass<5;pass++){
      for(let i=n-pass;i>0;i-=5){
        if(--budget<0||!canStroll(a.x+dx*i/n,a.z+dz*i/n))return false
      }
    }
    return true
  }
  if(clear(player,target))return []

  function via(lane){
    // Cut off corners as the next gate comes into view. Prefer a consistent
    // side of the sign even when the person at the far end changes course.
    let i=lane.length-1
    while(i>=0&&!clear(player,lane[i]))i--
    if(i<0)return null
    const route=[]
    for(;i<lane.length;i++){
      const gate=lane[i]
      route.push({...gate})
      if(clear(gate,target))return route
      if(lane[i+1]&&!clear(gate,lane[i+1]))break
    }
    return null
  }
  // Beyond the east planter, use the passage under the last two canopies
  // without sending a walker back to the sign.
  if(player.x>=43.5&&target.x>=48)return via(canopies)??[]
  // Once past the lettering, keep the next bend ahead along the south aisle.
  if(player.z-plaza.z>(player.x-plaza.x)*slope)
    return (player.x<target.x?via(west):via(east))??[]

  function length(route){
    let from=player,total=0
    for(const next of route){
      total+=Math.hypot(next.x-from.x,next.z-from.z)
      from=next
    }
    return total+Math.hypot(target.x-from.x,target.z-from.z)
  }
  const left=via(west)
  // The normal Exit 11 approach needs just the west gate. No need to
  // sample the opposite end of the square during the whole approach.
  if(left?.length===1&&player.x<plaza.x&&target.x<=south.x)return left
  const right=via(east)
  if(!left||!right)return left??right??[]
  return length(left)<=length(right)?left:right
}
