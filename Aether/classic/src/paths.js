// The waypoints follow the hand-painted roads. Intermediate points also make
// plausible spawning and landing locations for people dropped by the player.
const roads = [
  [[799,496],[730,517],[693,499],[593,482],[568,426],[588,355],[543,340],[482,346],[412,321],[400,362],[368,403],[360,473],[347,535],[286,562]],
  [[593,482],[555,497],[492,499],[415,484],[360,473]],
  [[588,355],[635,335],[657,288]],
  [[730,517],[702,555],[713,584],[755,610],[819,607],[864,583],[870,545],[850,515],[799,496]],
  [[755,610],[723,653],[652,655],[635,635]],
  [[652,655],[580,672],[534,711],[491,751],[415,776],[362,801]],
  [[819,607],[854,654],[914,697],[971,673],[1030,680],[1073,649]],
  [[850,515],[919,498],[946,464],[986,415],[951,363],[978,342],[1021,371],[1101,383],[1135,357]],
  [[919,498],[963,514],[1034,530],[1137,536],[1180,511],[1239,486],[1270,456],[1323,456],[1368,484],[1413,475]],
  [[978,342],[942,312],[925,284]],
  [[635,335],[584,284],[590,200],[657,185],[714,195],[767,225]],
  [[652,655],[572,643],[485,587],[448,561],[415,484]],
  [[412,321],[382,286],[324,281],[280,275]],
  [[799,496],[797,460]],
]
export const nodes=[]
const links=[]
for(const road of roads) {
  let prev
  for(const [x,y] of road) {
    let node = nodes.find(n=>n.x===x && n.y===y)
    if(!node){ node={x,y,adj:[]};nodes.push(node) }
    if(prev){
      prev.adj.push(node);node.adj.push(prev);links.push([prev,node])
    }
    prev=node
  }
}
const byX = (x) => nodes.find(n=>n.x===x)
const goals = {
  farmer: [400,368,347,286,555,415,324,492,360,713],
  woodcutter: [485,1073,1135,1413,590,448,280,534,1180,714],
  scholar: [797,652,1034,755,978,850,1270,588,864],
  priest: [797,730,819,713,870,635,925,1239,593,854],
  healer: [543,635,971,1021,1034,415,864,491,588,555],
}
const sq=(x,y)=>x*x+y*y
const pick=items=>items[Math.floor(Math.random()*items.length)]
const jitter=()=>Math.random()*20-10
const starts=[492,588,730,946,652,1021,819,368,1137,713,723,593,1034,797,1270,543,854,850,534,360,1073,555,415,971,919,412]
const spawnPoints=[...starts.map(byX),...nodes.filter(n=>!starts.includes(n.x))]
export function closest(x,y) {
  let best=Infinity, candidate
  for(const [a,b] of links) {
    const dx=b.x-a.x,dy=b.y-a.y
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/sq(dx,dy)))
    const u=a.x+t*dx, v=a.y+t*dy
    const d=sq(u-x,v-y)
    if(d<best){best=d;candidate={x:u,y:v,node:t<.5?a:b,d:Math.sqrt(d)}}
  }
  return candidate
}
// Shortest paths with Euclidean edge weights, cached per destination.
const paths=new Map()
function nextStop(src,dest){
  if(!paths.has(dest)){
    const dist=new Map([[dest,0]]), next=new Map(), remaining=new Set(nodes)
    while(remaining.size){
      let cur, min=Infinity
      for(const n of remaining){ if(dist.get(n)<min){cur=n;min=dist.get(n)} }
      if(!cur)break
      remaining.delete(cur)
      for(const n of cur.adj){
        const d=min+Math.hypot(cur.x-n.x,cur.y-n.y)
        if(d<(dist.get(n)??Infinity)){dist.set(n,d);next.set(n,cur)}
      }
    }
    paths.set(dest,next)
  }
  return paths.get(dest).get(src)
}
export function newWalker(p,i,point){
  const n=point?closest(point.x,point.y).node:spawnPoints[i%spawnPoints.length]
  return {id:p.id,p,x:point?.x??n.x+jitter(),y:point?.y??n.y+jitter(),node:n,
    to:null,action:'idle',dir:'down',wait:0.4+Math.random()*2.5,frame:Math.random()*6,scared:0}
}
// Keep shoulders separate on busy paths without pushing a walker off its
// route. The temporary offsets are removed before the next navigation step.
export function separate(list,h,dt){
  const gap=h*.74
  for(const a of list){
    a.laneX=a.x;a.laneY=a.y
    a.x+=(a.shiftX||0)*Math.exp(-dt*4)
    a.y+=(a.shiftY||0)*Math.exp(-dt*4)
  }
  for(let i=0;i<list.length;i++){
    const a=list[i]
    for(let j=i+1;j<list.length;j++){
      const b=list[j]
      let dx=a.x-b.x,dy=a.y-b.y
      if(Math.abs(dx)>=gap||Math.abs(dy)>=gap)continue
      if(!dx&&!dy)dx=1
      const d=Math.sqrt(dx*dx+dy*dy),push=(gap-d)/d*.46
      if(push<=0)continue
      a.x+=dx*push;a.y+=dy*push
      b.x-=dx*push;b.y-=dy*push
    }
  }
  for(const a of list){
    a.shiftX=a.x-a.laneX;a.shiftY=a.y-a.laneY
  }
}
export function step(a,dt){
  if(dt<=0)return false
  a.frame+=dt
  a.scared-=dt
  if(!a.to){
    a.wait-=dt
    if(a.wait>0) return false
    a.dest=Math.random()<.68?byX(pick(goals[a.p.job]||goals.farmer)):pick(nodes)
    a.to=nextStop(a.node,a.dest)||pick(a.node.adj)
    a.dx=jitter();a.dy=jitter()*.76
  }
  const x=a.to.x+a.dx-a.x, y=a.to.y+a.dy-a.y
  const l=Math.hypot(x,y),dist=dt*(22+(a.id%7)*2.8)*(a.scared>0?2.1:1)
  a.action='walk'
  a.dir=Math.abs(y)>Math.abs(x)*1.45?(y>0?'down':'up'):(x>0?'right':'left')
  if(l>dist){a.x+=x*dist/l;a.y+=y*dist/l;return false}
  a.x+=x;a.y+=y
  a.node=a.to;a.to=nextStop(a.node,a.dest)
  if(!a.to) {
    a.wait=2+Math.random()*6
    a.action=a.p.age>=16?'work':'idle'
    a.dir=Math.random()<.6?'down':(Math.random()<.5?'left':'right')
    return a.action==='work'
  }
  return false
}
