// Persist map coordinates alongside a save, never the circular waypoint graph.
// A preview borrows the residents' IDs but cannot replace a real map.
const attached=new WeakMap(),restored=new WeakMap()
const point=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=-80&&x<=1666&&y>=-80&&y<=1072
export function registerWalkers(w,people){attached.set(w,people)}
export const liveWalkers=w=>attached.get(w)
export function footprints(w){
  const walkers=attached.get(w)
  if(!walkers)return restored.get(w)?.data
  const rows=[]
  for(const a of walkers.values()){
    const t=a.trip
    if(!point(a.x,a.y))continue
    const row=[a.id,a.x,a.y,a.shiftX||0,a.shiftY||0,a.phase??0,a.heading??0]
    if(t?.goal&&t.start===a.p.activityStart&&point(t.goal.x,t.goal.y)){
      const g=t.goal
      row.push(t.code,t.start,g.x,g.y,!!g.roadside)
      row.push(g.meet?.x??null,g.meet?.y??null)
      // The nearest road can be behind someone on a private approach.
      // Keep only the unwalked waypoints so reloading never sends them back.
      if(t.left>0&&t.stops.length-t.index<=96)
        row.push(t.stops.slice(t.index,-1).map(n=>[n.x,n.y]))
    }
    rows.push(row)
  }
  return [w.era,w.time,rows]
}
export function readFootprints(w,data){
  if(!Array.isArray(data)||data[0]!==w.era||data[1]!==w.time||!Array.isArray(data[2])||data[2].length>100)return
  const rows=new Map()
  for(const row of data[2]){
    if(!Array.isArray(row)||row.length>15||row.length<7)continue
    const [id,x,y,sx,sy,phase,heading,code,start,gx,gy,roadside,mx,my,via]=row
    if(!Number.isInteger(id)||!point(x,y)||![sx,sy,phase,heading].every(Number.isFinite)||
      Math.hypot(sx,sy)>120||phase<0||phase>1||Math.abs(heading)>1e6)continue
    const item={x,y,shiftX:sx,shiftY:sy,phase,heading,restored:true,seen:true}
    if(point(gx,gy)&&Number.isFinite(start)&&typeof code==='string'&&code.length<24){
      item.resumeGoal={code,start,x:gx,y:gy,roadside:roadside===true,meet:point(mx,my)?{x:mx,y:my}:null}
      if(Array.isArray(via)&&via.length<=96&&via.every(q=>Array.isArray(q)&&q.length===2&&point(q[0],q[1])))
        item.resumeGoal.via=via.map(([x,y])=>({x,y}))
    }
    rows.set(id,item)
  }
  restored.set(w,{data,rows})
}
export function lastPosition(w,id){
  const saved=restored.get(w)
  if(!saved||saved.data[0]!==w.era)return
  // The route follower itself checks the activity and departure time.
  // A fraction of a second of offline progress must not erase the route.
  return saved.rows.get(id)
}
