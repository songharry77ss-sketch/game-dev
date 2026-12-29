// Walk around the hearth in the same flattened coordinates as its stones.
// Only the private route is edited. The island's shared nodes remain intact.
export function skirtFire(from,stops,fire){
  if(!fire||!stops.length)return
  const [x,y,s]=fire,rx=77*s,ry=45*s
  const output=[]
  let a=(from.x-x)/rx,b=(from.y-y)/ry
  for(let i=0;i<stops.length;i++){
    const stop=stops[i]
    let c=(stop.x-x)/rx,d=(stop.y-y)/ry
    const r=Math.hypot(c,d)
    if(r<1.06){
      if(i!==stops.length-1)continue
      if(r<.001){c=0;d=1.08}
      else{c=c*1.08/r;d=d*1.08/r}
      stop.x=x+c*rx;stop.y=y+d*ry
    }
    const dx=c-a,dy=d-b
    const t=Math.max(0,Math.min(1,-(a*dx+b*dy)/(dx*dx+dy*dy||1)))
    if(t>0&&t<1&&Math.hypot(a+dx*t,b+dy*t)<1.025){
      const start=Math.atan2(b,a)
      const arc=Math.atan2(a*d-b*c,a*c+b*d)
      const steps=Math.ceil(Math.abs(arc)/.48)
      // Each short chord between the outer points clears the fire ring.
      for(let j=0;j<=steps;j++){
        const angle=start+arc*j/steps
        output.push({x:x+Math.cos(angle)*rx*1.10,y:y+Math.sin(angle)*ry*1.10})
      }
    }
    output.push(stop);a=c;b=d
  }
  stops.splice(0,stops.length,...output)
}
