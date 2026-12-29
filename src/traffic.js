import { makeCar, makePerson } from './models.js'

// Durations are in seconds. The last three seconds of each half-cycle
// let vehicles clear the crossing before the other direction starts.
const half = 28, cycle = half * 2
const mod = (n, d) => n - d * Math.floor(n / d)
const light = t => t < 22 ? 'green' : t < 25 ? 'amber' : 'red'
export function signalPhase(time) {
  return { ns: light(mod(time, cycle)), ew: light(mod(time - half, cycle)) }
}

// Indexed random values make a vehicle's appearance and schedule independent
// of frame rate, when a player joined, and which objects were in view.
function rand(i) {
  i = Math.imul(i ^ (i >>> 16), 0x7feb352d)
  i = Math.imul(i ^ (i >>> 15), 0x846ca68b)
  return ((i ^ (i >>> 16)) >>> 0) / 4294967296
}
const sample = (palette, i) => palette[Math.floor(rand(i) * palette.length)]
const paint = ['#f3f6f7', '#21232a', '#c8cfd4', '#ebebeb', '#49525a', '#1e2a39',
  '#815254', '#8d969e', '#15161a', '#b5bbc3', '#f8f7f4', '#263e60', '#393b40']
const coats = ['#152137', '#c59875', '#a13b39', '#2b3338', '#336498', '#695649',
  '#ddd9d3', '#464d65', '#545f51', '#5a354b', '#e3b53e', '#292833', '#b5d2d1']

// Direction vectors run along the road. Rotate them 90 degrees to get
// its right-hand lanes. Leave the two central driving lanes unobstructed.
const roads = [
  { dx: 0, dz: -1, yaw: 0, end: 810, start: -650 },
  { dx: 0, dz: 1, yaw: Math.PI, end: 650, start: -810 },
  { dx: 1, dz: 0, yaw: -Math.PI / 2, end: 820, start: -580 },
  { dx: -1, dz: 0, yaw: Math.PI / 2, end: 580, start: -820 },
]
// [distance from divider, cruise m/s, early queue, green pass times, late stops]
const lanesNS = [[1.95, 11.2, 1, [16]], [5.45, 13.8, 2, [11, 20]], [15.95, 12, 2, [14, 19]]]
// Stagger the southbound bus against the northbound taxis. The last drivers
// from Sinnonhyeon reach the tail just as the line starts to move. Stop
// times are relative to green, not to when the tracking camera starts.
const lanesSouth = [[1.95, 11.5, 1, [17.3]], [...lanesNS[1], [0]], [...lanesNS[2], [-4, 4]]]
const lanesEW = [[2, 13.4, 2, [16]], [5.5, 12.7, 2, [11, 19]], [12.5, 11.6, 1, [14]]]

// Integrate a linear velocity ramp, followed by motion at constant speed.
function travel(t, duration, cruise) {
  return t < duration ? cruise * t * t / (2 * duration) : cruise * (t - duration / 2)
}

function makeTimetable(road, turn, lane, laneIndex) {
  const [offset, cruise, early, through, late = []] = lane
  const queued = early + late.length
  const bus = offset === 1.95
  const length = bus ? 10.7 : 4.8
  const vehicles = []
  for (let i = 0; i < queued + through.length; i++) {
    // Append late arrivals to the ID space, preserving other drivers' timing.
    const slot = i < early ? i : i < queued ? i + through.length : i - late.length
    const id = (turn * 16 + laneIndex) * 8 + slot
    const taxi = rand(id + (road.dx ? 83 : 79)) < (offset > 11 ? 0.38 : 0.13)
    const kind = bus ? 'bus' : taxi ? 'taxi' : 'sedan'
    const color = bus ? (rand(id + 21) < 0.42 ? '#2b9d4b' : '#2264cb') :
      kind === 'taxi' ? '#ff8722' : sample(paint, id + 37)
    vehicles.push({
      id, kind, color, road, offset, cruise, length, width: bus ? 2.45 : 1.88,
      line: -29 - length / 2 - 0.6 - (i < queued ? 7.6 * i : 0),
      stop: i >= queued ? null : i < early ? -25 + i * 11 + rand(id + 17) * 7 :
        late[i - early] + (rand(id + 17) - .5) * .8,
      go: 0.4 + 1.55 * i + rand(id + 91) * 0.65,
      ramp: bus ? 6.8 : 5.1,
      pass: i < queued ? null : through[i - queued] + rand(id + 9) * 1.6 - 0.8,
    })
  }
  // Northbound at Exit 11, a curbside taxi catches up to each bus.
  // Adjust only the first green. The second pair uses the existing
  // through slots so replaying a walk never moves a car or a signal.
  if (turn === 0 && road.dz === -1) {
    if (bus) {
      vehicles[0].cruise = 11.5
      vehicles[1].pass = 10.55
    } else if (offset === 15.95) {
      const [, queuedTaxi, sedan, throughTaxi] = vehicles
      queuedTaxi.go = 2.38
      sedan.pass = throughTaxi.pass
      throughTaxi.pass = 12.65
    }
  }
  return vehicles
}

function createWalks(exits) {
  const walks = []
  for (const road of roads) {
    for (const side of [-1, 1]) {
      const seed = 500 + walks.length * 256
      const length = road.end - 90
      const radius = 0.51
      const lap = (length + Math.PI * radius) * 2
      const count = Math.round(length / 16)
      const walkers = []
      for (let i = 0; i < count; i++) {
        const id = seed + i
        walkers.push({
          id: 'p' + id, color: sample(coats, id), height: 0.91 + 0.14 * rand(id + 86),
          start: (i + rand(id + 39) * 0.9) * lap / count, phase: 6.28 * rand(id + 114),
        })
      }
      const stairs = exits
        .filter(e => e.nz * road.dx - e.nx * road.dz === side)
        .map(e => e.x * road.dx + e.z * road.dz)
        .filter(position => position > 0)
      walks.push({ road, length, radius, lap, walkers, stairs, side,
        offset: side * (road.dx ? 18 : 21.4), speed: 1.12 + rand(seed + 11) * 0.47 })
    }
  }
  return walks
}

// Three short pedestrian circuits between the glass exit wall and the shops.
// A signed pace chooses the initial direction. Small groups, opposing
// commuters and the larger spaces between them are intentional. Everybody
// keeps following the same route when the tracking camera hands off to play.
function stationCommuters(){
  const groups=[
    // Initial distance north of the intersection, m/s, coat, height scale.
    [[83.55,1.36,0,.985],[84.8,-1.28,6,.94],[89.1,1.53,9,.93],
      [96.9,-1.31,5,1.02],[112.2,1.27,4,.97]],
    [[82.72,-1.22,3,.99],[86.4,1.33,1,.96],[92.8,-1.47,7,1.04],
      [96.2,1.5,11,.98],[119,1.19,12,.92]],
    [[82.7,1.31,5,1.02],[82.31,-1.38,8,.97],[87.6,-1.48,11,.95],
      [90.3,1.55,12,1.01],[105.4,-1.44,8,.93]],
  ]
  const commuters=[]
  for(const [lane,group] of groups.entries()){
    const north=142+lane*2,south=71.65+lane*.57,radius=.47
    const length=north-south,leg=length+Math.PI*radius
    for(const [z,pace,tint,height] of group){
      const i=commuters.length
      commuters.push({
        id:'exit11-'+i,station:true,color:coats[tint],height,laneX:23.17+lane*2,
        start:pace>0 ? north-z : leg+z-south,phase:rand(780+i)*Math.PI*2,
        pace:Math.abs(pace),north,south,length,leg,radius,
      })
    }
  }
  return commuters
}

function stationWalk(w,clock,frame){
  const {phase,leg,length,radius}=w
  const rhythm=clock*.65+phase
  const s=mod(w.start+clock*w.pace+.115*(Math.sin(rhythm)-Math.sin(phase)),2*leg)
  const sign=s<leg?1:-1,u=mod(s,leg)
  const angle=Math.max(0,u-length)/radius
  const z=(sign===1 ? -w.north : -w.south)+sign*(Math.min(u,length)+radius*Math.sin(angle))
  // The paired streams curve gently across the open pavement. Offset each
  // gait independently so walkers are not marching along parallel rails.
  const sway=.13*Math.sin(z*.29+phase)+.18*Math.sin(z*.32)
  const x=w.laneX-sign*radius*Math.cos(angle)+sway
  const dz=sign*Math.cos(angle)
  const dx=sign*Math.sin(angle)+dz*(.0377*Math.cos(z*.29+phase)+.0576*Math.cos(z*.32))
  waypoint(w,x,z,Math.atan2(-dx,-dz),w.pace+.07475*Math.cos(rhythm),frame)
}

const clamp01 = n => Math.max(0, Math.min(1, n))

// Preserve progress around the route when a walker slows down. The route
// controls the tangent, while the signed lateral offset controls passing.
function walkTime(person, time, dt) {
  if (person.last == null || Math.abs(time - person.last - dt) > .25) {
    person.delay = 0
    person.rate = 1
    person.lane = 0
    person.x = null
  }
  person.last = time
  person.delay += dt * (1 - person.rate)
  return time - person.delay
}

function waypoint(w, x, z, yaw, speed, frame) {
  w.tx = x
  w.tz = z
  w.fx = -Math.sin(yaw)
  w.fz = -Math.cos(yaw)
  w.cruise = speed
  if (w.x == null || w.seen !== frame-1) {
    w.x = x
    w.z = z
    w.yaw = yaw
    w.speed = speed
    w.rate = 1
    w.lane = 0
  }
  w.seen = frame
  w.prevX = w.x
  w.prevZ = w.z
}

// Funnel both streams out around the ends of the glass stair enclosure.
// A rectangular clamp here would move a whole shoulder's width in one frame
// when a walker in the outside lane first reached the end of the railing.
const railX = 22.36
const stationEdge = z => railX - .62 * Math.max(0, Math.abs(z + 86.5) - 5.5)
const shopEdge = z => 27.96 - .59 * clamp01((-z - 114) / 5)

function steerWalkers(walkers, dt, player, actors) {
  const obstacles = []
  for (const a of actors) {
    const near = player.mode === 'walk' && Math.hypot(a.x-player.x, a.z-player.z) < 3.8
    obstacles.push({x:a.x, z:a.z, radius: (a.radius || .36) + .54, margin:near ? 1.79 : 1.29})
    if (!near) continue
    // The sight line steers traffic but has no physical mass. Its tip can
    // sweep across several people in one frame as the player turns around.
    const dx = player.x-a.x, dz = player.z-a.z
    const length = Math.max(.1, Math.hypot(dx,dz))
    for (let s=.75; s<length+2.05; s+=.72) {
      obstacles.push({x:a.x+dx*s/length, z:a.z+dz*s/length, radius:0, margin:1.28})
    }
  }
  if (player.mode === 'walk') {
    obstacles.push({x:player.x, z:player.z, radius:.86, margin:1.25})
    // Anticipate the player's next couple of strides instead of waiting for contact.
    const lead = Math.min(1.9, (player.speed || 0)*.56)
    const heading = player.yaw ?? player.travelYaw
    if (lead > .24 && Number.isFinite(heading)) obstacles.push({
      x:player.x-Math.sin(heading)*lead, z:player.z-Math.cos(heading)*lead,
      radius:0, margin:1.12,
    })
  }
  for (const w of walkers) {
    let rate = 1, left = 0, right = 0, pressure = 0
    let railBlocked=false, shopBlocked=false
    for (const o of obstacles) {
      const dx=o.x-w.tx, dz=o.z-w.tz
      if (dx*dx+dz*dz>50) continue
      const ahead = dx*w.fx+dz*w.fz
      const side = -dx*w.fz+dz*w.fx
      if (ahead < -2.1 || ahead > 5 || Math.abs(side) > 5) continue
      // Route around the entire occupied corridor rather than weaving
      // between a talking pair or getting trapped between avoidance discs.
      left=Math.min(left,side-o.margin)
      right=Math.max(right,side+o.margin)
      if(o.radius&&o.x>18&&o.x<29&&o.z<-70&&o.z>-120){
        if(o.x-o.radius<stationEdge(o.z))railBlocked=true
        if(w.station&&o.x+o.radius>shopEdge(o.z))shopBlocked=true
      }
      if (Math.abs(side) >= o.margin) continue
      pressure=Math.max(pressure,clamp01((5-ahead)/3.5)*clamp01((ahead+2.1)/1.46))
      if (ahead>0 && ahead<2.25 && Math.abs(side-w.lane)<o.margin) {
        rate=Math.min(rate,.42+.58*clamp01((ahead-.65)/1.6))
      }
    }
    const bias=Math.max(-.5,Math.min(.5,w.lane))
    let passRight=right-bias<=-left+bias
    // Pass on the open side of the group. Following the shortest offset
    // into a wall can leave too little room as the group draws level.
    if(railBlocked!==shopBlocked&&Math.abs(w.fz)>.7)passRight=w.fz<0?railBlocked:shopBlocked
    let lane=(passRight ? right : left)*pressure
    for (const other of walkers) {
      if (w===other) continue
      const dx=other.prevX-w.prevX,dz=other.prevZ-w.prevZ
      if (dx*dx+dz*dz>8) continue
      const ahead=dx*w.fx+dz*w.fz,side=-dx*w.fz+dz*w.fx
      if (ahead<=0 || Math.abs(side)>.83) continue
      if (w.fx*other.fx+w.fz*other.fz>.55) {
        // Match a slower person in front and leave about one stride of room.
        rate=Math.min(rate,clamp01((ahead-.74)/1.08))
      } else {
        const shift=clamp01((2.7-ahead)/1.7)*(.86-Math.abs(side))*.62
        if (shift>Math.abs(lane)) lane=side>.09 ? -shift : shift
        if (ahead<1.4) rate=Math.min(rate,.66)
      }
    }
    w.rate+=(rate-w.rate)*(1-Math.exp(-dt*(rate<w.rate?7:2.5)))
    const change=(lane-w.lane)*(1-Math.exp(-dt*4.5))
    w.lane+=Math.max(-1.24*dt,Math.min(1.24*dt,change))
    const tx=w.tx-w.fz*w.lane,tz=w.tz+w.fx*w.lane
    const dx=(tx>18&&tx<railX?Math.max(tx,stationEdge(tz)):tx)-w.x,dz=tz-w.z
    const step=Math.min(1,dt*(w.cruise+.52)/Math.max(.0001,Math.hypot(dx,dz)))
    w.x+=dx*step
    w.z+=dz*step
  }
  // Resolve residual contacts simultaneously, so e.g. a player can run
  // across a pair of oncoming walkers without either passing through them.
  for(let iteration=0;iteration<4;iteration++){
    let touched=false
    for(let i=0;i<walkers.length;i++){
      const w=walkers[i]
      for(let j=i+1;j<walkers.length;j++){
        const b=walkers[j]
        let dx=w.x-b.x,dz=w.z-b.z
        if(dx*dx+dz*dz>=.745**2)continue
        if(!dx&&!dz)dx=.001
        const scale=.5*(.745/Math.hypot(dx,dz)-1)
        w.x+=dx*scale;w.z+=dz*scale
        b.x-=dx*scale;b.z-=dz*scale
        touched=true
      }
      for(const o of obstacles){
        if(!o.radius)continue
        let dx=w.x-o.x,dz=w.z-o.z
        if(dx*dx+dz*dz>=o.radius**2)continue
        if(!dx&&!dz)dx=.001
        const scale=o.radius/Math.hypot(dx,dz)
        w.x=o.x+dx*scale;w.z=o.z+dz*scale
        touched=true
      }
      // Keep collision avoidance from pushing a passerby into the glass
      // side of Exit 11 as a group comes down the sidewalk.
      if(w.x>18&&w.x<railX&&w.x<stationEdge(w.z)){
        w.x=stationEdge(w.z)
        touched=true
      }
      if(w.station)w.x=Math.min(shopEdge(w.z),w.x)
    }
    if(!touched)break
  }
  for(const w of walkers){
    const dx=w.x-w.prevX,dz=w.z-w.prevZ
    const speed=Math.min(2.2,Math.hypot(dx,dz)/Math.max(dt,.001))
    if(speed>.05){
      const turn=Math.atan2(-dx,-dz)-w.yaw
      w.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*10))
    }
    w.speed+=(speed-w.speed)*(1-Math.exp(-dt*10))
  }
}

export function makeTraffic(scene, exits = [], dark={value:0},register) {
  const active = new Map()
  const pool = { bus: [], sedan: [], taxi: [], person: [] }
  const walks = createWalks(exits)
  const station=stationCommuters()
  const nearby = []
  const walkersInView = []
  // Two streams enter the square from the station and leave on Teheran-ro.
  // Corners follow circular fillets to keep shoulders and feet facing the tangent.
  const route=[[27,-78],[27.7,-56],[27.7,-53],[31,-51],[43.75,-45.7],[45.4,-43.7],[45.4,-33.6],[47.4,-31.2],[62,-30],[67,-27],[68,-24],[68,-20],[70,-18.35],[81,-18.35]]
  const line=[]
  let length=0
  for(let i=1;i<route.length;i++){
    const [ax,az]=route[i-1],[bx,bz]=route[i]
    const len=Math.hypot(bx-ax,bz-az)
    line.push({x:ax,z:az,dx:(bx-ax)/len,dz:(bz-az)/len,start:length,end:length+len})
    length+=len
  }
  const sampleWalk=s=>{
    const b=line.find(a=>s<a.end)||line.at(-1)
    return [b.x+b.dx*(s-b.start),b.z+b.dz*(s-b.start)]
  }
  const crowdSize=22
  const crowd=Array.from({length:crowdSize},(_,i)=>({
    id:'square'+i,base:(i+rand(823+i)*.66)*length*2/crowdSize,color:sample(coats,822+i),
    height:.89+.15*rand(711+i),v:1.14+.29*rand(55+i)
  }))
  let frame = 0, turn = null, timetable = [],walkOrigin=0,previousTime=0

  // Reuse the articulated bodies and their materials as they leave the area.
  function body(id, kind, color, distanceSq) {
    let item = active.get(id)
    if (!item) {
      item = pool[kind].pop()
      if (!item) {
        const model = kind === 'person' ? makePerson(color) : makeCar(color, kind)
        if(kind==='person')register?.(model)
        item = { model, kind, shadow: model.children.filter(child => child.castShadow) }
        model.userData.night?.(!!dark.value)
        scene.add(model)
      } else {
        item.model.visible = true
        item.model.userData.setColor(color)
      }
      active.set(id, item)
    }
    item.frame = frame
    const casts=distanceSq<65**2
    if(item.casts!==casts){
      item.casts=casts
      for(const mesh of item.shadow)mesh.castShadow=casts
    }
    item.model.userData.setDistanceSq?.(distanceSq)
    return item.model
  }

  return function update(dt, time, player, actors = [], walkShot = null) {
    frame++
    nearby.length = 0
    walkersInView.length = 0
    const current = Math.floor(time / cycle)
    if (turn !== current) {
      turn = current
      timetable = []
      // Include cars approaching from the far ends of both roads, even
      // when the east-west lights lag the north-south lights by half a cycle.
      for (let k = current - 2; k <= current + 2; k++) {
        roads.forEach((road, index) => {
          const lanes = road.dx ? lanesEW : road.dz > 0 ? lanesSouth : lanesNS
          const green = k * cycle + (road.dx ? half : 0)
          const cars = lanes.flatMap((lane, j) => makeTimetable(road, k, lane, index * 3 + j))
          timetable.push({ green, cars })
        })
      }
    }

    for (const group of timetable) {
      const t = time - group.green
      for (const car of group.cars) {
        const { road, cruise, ramp } = car
        let s = car.line, speed = cruise, brake = false
        if (car.pass !== null) {
          s += cruise * (t - car.pass)
        } else if (t < car.stop) {
          const untilStop = car.stop - t
          s -= travel(untilStop, ramp, cruise)
          speed *= Math.min(1, untilStop / ramp)
          brake = untilStop < ramp
        } else if (t < car.go) {
          speed = 0
          brake = true
        } else {
          s += travel(t - car.go, ramp, cruise)
          speed *= Math.min(1, (t - car.go) / ramp)
        }
        if (s < road.start || s > road.end) continue
        let offset=car.offset
        let heading=road.yaw
        // Occupying a stopped car does not clear the curb lane.
        if(player.mode==='walk'||(car.offset>10&&Math.abs(player.speed)<cruise)){
          const carOffset=player.carZ*road.dx-player.carX*road.dz
          const gap=player.carX*road.dx+player.carZ*road.dz-s
          if(Math.abs(carOffset-offset)<2.35 && Math.abs(gap)<35){
            const f=Math.max(0,Math.min(1,(35-Math.abs(gap))/25))
            const shift=(car.offset>7?-1:1)*3.55
            offset+=shift*f*f*(3-2*f)
            heading-=Math.atan(shift*6*f*(1-f)*Math.sign(gap)/25)
          }
        }
        const x = road.dx * s - road.dz * offset
        const z = road.dz * s + road.dx * offset
        const d2 = (x - player.x) ** 2 + (z - player.z) ** 2
        if (d2 > 204 ** 2) continue
        const model = body(car.id, car.kind, car.color, d2)
        model.position.set(x, 0, z)
        model.rotation.y = heading
        model.userData.animate(dt, speed, 0, brake)
        if (d2 <= 24 ** 2) {
          nearby.push({ x, z, yaw: heading, speed, length: car.length, width: car.width })
        }
      }
    }

    // Replay the foot traffic with the opening shot without rewinding cars,
    // signals, or street time. Preserve its phase on the first playable frame.
    if(walkShot!==null)walkOrigin=time-walkShot-1.9
    else if(time<previousTime)walkOrigin=0
    previousTime=time
    const walkClock=time-walkOrigin

    // Each sidewalk has an outbound and return stream connected by gentle
    // semicircular turns at the corners. No walkers teleport through traffic.
    for (const { road, length, radius, lap, walkers, stairs, side, offset, speed } of walks) {
      const arc = Math.PI * radius
      for (const person of walkers) {
        const clock=walkTime(person,walkClock,dt)
        const stride = clock * speed
        const phase = clock * 0.43 + person.phase
        const p = mod(stride + person.start + 0.4 * Math.sin(phase), lap)
        const sign = p < lap / 2 ? 1 : -1
        const u = sign === 1 ? p : p - lap / 2
        const angle = Math.max(0, u - length) * Math.PI / arc
        const along = Math.min(u, length) + radius * Math.sin(angle)
        const s = (road.dx ? 71 : 53) + (sign === 1 ? along : length - along)
        if (Math.abs(s - player.x * road.dx - player.z * road.dz) > 175) continue
        let lateral = offset + sign * radius * Math.cos(angle)
        let heading = road.yaw + (sign === 1 ? 0 : Math.PI) + angle
        // Shift around the roof and railings of each station entrance.
        for (const stair of stairs) {
          const distance = Math.abs(s - stair)
          if (distance >= 14) continue
          const blend = Math.min(1, (14 - distance) / 7)
          const shift = side * 1.48 - sign * 0.14
          lateral += shift * blend * blend * (3 - 2 * blend)
          heading += Math.atan(shift * Math.sign(s - stair) * 6 * blend * (1 - blend) / 7)
        }
        const x = road.dx * s - road.dz * lateral
        const z = road.dz * s + road.dx * lateral
        const d2 = (x - player.x) ** 2 + (z - player.z) ** 2
        if (d2 > 144 ** 2) continue
        waypoint(person,x,z,heading,speed+.172*Math.cos(phase),frame)
        walkersInView.push(person)
      }
    }

    if(Math.hypot(player.x-51,player.z+45)<138){
      const radius=.61,turn=Math.PI*radius,half=length+turn
      for(let i=0;i<crowd.length;i++){
        const {v,base}=crowd[i],m=mod(base+walkTime(crowd[i],walkClock,dt)*v,half*2)
        const sign=m<half?1:-1,phase=mod(m,half),turnAngle=Math.max(0,phase-length)/radius
        const u=sign>0?Math.min(phase,length):Math.max(length-phase,0)
        const [a,b]=sampleWalk(u-.85),[c,d]=sampleWalk(u+.85),[cx,cz]=sampleWalk(u)
        const direction=Math.atan2(c-a,d-b)
        const dir=direction+turnAngle+(sign===1?0:Math.PI)
        const side=-sign*radius*Math.cos(turnAngle),ahead=sign*radius*Math.sin(turnAngle)
        const x=cx+side*Math.cos(direction)+ahead*Math.sin(direction)
        const z=cz-side*Math.sin(direction)+ahead*Math.cos(direction)
        const d2=(x-player.x)**2+(z-player.z)**2
        if(d2>98**2)continue
        waypoint(crowd[i],x,z,dir+Math.PI,v,frame)
        walkersInView.push(crowd[i])
      }
    }
    if(Math.abs(player.x-25)<92&&Math.abs(player.z+109)<125){
      for(const w of station){
        stationWalk(w,walkTime(w,walkClock-1.9,dt),frame)
        if((w.tx-player.x)**2+(w.tz-player.z)**2<86**2)walkersInView.push(w)
        else w.seen=0
      }
    }
    steerWalkers(walkersInView,dt,player,actors)
    for(const w of walkersInView){
      const {x,z,yaw,speed}=w,d2=(x-player.x)**2+(z-player.z)**2
      // Switch the denser station crowd to the lightweight walker at 24 m.
      const model=body(w.id,'person',w.color,w.station ? d2*2.5 : d2)
      model.position.set(x,.15,z)
      model.scale.setScalar(w.height)
      model.rotation.y=yaw
      model.userData.animate(dt,speed)
      if(d2<81&&player.mode==='walk')nearby.push({x,z,radius:.25,yaw,speed})
    }
    for (const [id, item] of active) {
      if (item.frame === frame) continue
      item.model.visible = false
      pool[item.kind].push(item)
      active.delete(id)
    }
    return nearby
  }
}
