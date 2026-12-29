import {strideLength} from './stride.js'

const {min,max,abs,hypot,sin,cos,sqrt,atan2}=Math
const depth=Math.sin(43*Math.PI/180)
export const heightAt=(era,y)=>(era<2?55:era<=5?50:46)*max(.86,min(1.16,.80+y*.00042))
const ease=x=>x*x*(3-2*x)
const clamp=x=>min(1,max(0,x))

// A stride is a left/right pair. The world clock can run very fast, but a
// person's walk and arm swing should still be legible at 2x and 5x.
export function motionTime(sim,elapsed){
  if(sim<=0||elapsed<=0)return 0
  return min(sim,elapsed*(1+.28*Math.log2(max(1,min(5,sim/elapsed)))))
}
export function pace(p,era,y,code){
  const age=Math.floor(p.age)
  const cadence=age<16?1.06-(age-3)*.014:.765+((p.id*17)%11)*.012
  const condition=age>=65?.78:age>=55?.88:p.energy<22?.88:1
  const purpose=code==='treat'?1.31:code==='visit'||code==='tendBaby'?1.11:code==='rest'?.9:1
  return max(5,strideLength(p,heightAt(era,y))*cadence*condition*purpose)
}

// Travel is a distance budget, independent of appointments. An arbitrarily
// late assignment can never consume more road than the feet can cover.
export function travelStep(a,trip,w,dt,clock){
  if(!(dt>0&&clock>0&&trip.left>0))return 0
  const speed=trip.speed
  const v=min(speed,max(0,a.velocity||0))
  const target=min(speed,sqrt(2*speed/.32*trip.left))
  a.velocity=min(target,v+speed*clock/.34)
  const distance=min(trip.left,clock*(clock>.34?a.velocity:(v+a.velocity)*.5))
  trip.left-=distance
  return distance
}

const bearings={down:0,up:Math.PI,left:-Math.PI/2,right:Math.PI/2}
const angle=dir=>typeof dir==='object'?atan2(dir.x,dir.y/depth):bearings[dir]??0
const turnToward=(from,to,limit)=>{
  const gap=atan2(sin(to-from),cos(to-from))
  return from+min(abs(gap),limit)*Math.sign(gap)
}
// Keep the exact task and its facing for interactions. In the picture the
// last short step turns the body before a tool is swung or a seat is taken.
function settle(a,clock){
  const target=angle(a.dir)
  if((a.walking||a.pivot)&&a.action!=='hospital'&&a.action!=='cradle'&&a.action!=='scared'){
    const next=turnToward(a.heading,target,clock*7)
    const gap=abs(atan2(sin(target-next),cos(target-next)))
    if(gap>.055){
      a.heading=next
      a.phase=(a.phase+clock*.92)%1
      a.pivot={x:sin(next),y:cos(next)*depth,walkCycle:a.phase,walkWeight:min(.30,.12+gap*.23)}
      return
    }
  }
  a.pivot=null
  a.heading=target
}

// Only actual travel advances the feet. Re-indexing a bed, switching ages,
// dragging a person and shoulder separation must not consume steps.
export function feet(a,oldX,oldY,era,clock){
  if(a.action!=='walk'||typeof a.dir!=='object'){
    settle(a,clock)
    a.velocity=0
    a.walking=false
    return
  }
  const dx=a.x-oldX,dy=(a.y-oldY)/depth
  a.pivot=null
  const stride=strideLength(a.p,heightAt(era,a.y))
  const distance=hypot(dx,dy)
  if(!a.walking)a.phase=(a.id%2)*.5
  if(!clock&&a.walking){
    a.dir=a.lastWalk
    return
  }
  const walkingSpeed=a.trip?.speed||pace(a.p,era,a.y)
  const weight=clamp(a.trip?(a.velocity||0)/walkingSpeed:1)
  if(clock>0&&stride>0){
    a.phase=(a.phase+min(distance/(stride*max(.24,weight)),clock*1.38))%1
  }
  const target=angle(a.dir)
  const prev=Number.isFinite(a.heading)?a.heading:target
  a.heading=turnToward(prev,target,clock*8.5)
  a.lastWalk=a.dir={x:sin(a.heading),y:cos(a.heading)*depth,walkCycle:a.phase,walkWeight:weight}
  a.walking=true
}
