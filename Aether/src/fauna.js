// Orthographic ground plane, 43° down. Animal coordinates are forward, side,
// height. All movement is derived from the supplied clock, including footfalls.
const { sin, cos, min, max, floor, hypot, atan2, sqrt, abs, PI } = Math
const S = sin(43 * PI / 180), C = cos(43 * PI / 180), tau = PI * 2
const clip = n => min(1, max(0, n))
function ease(t) { t = clip(t); return t * t * (3 - 2 * t) }
function turn(from, to, t) {
  return from + atan2(sin(to - from), cos(to - from)) * ease(t)
}
function pose(angle) {
  const x = cos(angle), y = sin(angle)
  const p = (u, v, z = 0) => [x*u - y*v, S*(y*u + x*v) - C*z]
  p.x = x; p.y = y; p.near = x > 0 ? 1 : -1
  return p
}
function oval(c, [x,y], a, b, paint, angle = 0) {
  c.fillStyle = paint
  c.beginPath(); c.ellipse(x,y,a,b,angle,0,tau); c.fill()
}
function line(c, a, b, width, paint) {
  c.strokeStyle = paint; c.lineWidth = width
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke()
}
function taper(c, a, b, d, e, paint) {
  const x = b[0]-a[0], y = b[1]-a[1], len = hypot(x,y) || 1
  const u = -y/len, v = x/len
  c.fillStyle = paint
  c.beginPath()
  c.moveTo(a[0]+d*u,a[1]+d*v); c.lineTo(b[0]+e*u,b[1]+e*v)
  c.lineTo(b[0]-e*u,b[1]-e*v); c.lineTo(a[0]-d*u,a[1]-d*v)
  c.closePath(); c.fill()
}

// Softly lit surface maps. The wool is made of clumps at two scales with
// smaller crimped fibres. Generating these once avoids hundreds of gradients
// per frame, while the shoulders, legs, neck and head articulate separately.
const colors = {
  wool: [0x554c3b,0xb2a68b,0xfff6d6],
  pale: [0x615646,0xd2c6ac,0xfffbe8],
  cream: [0x624f38,0xba9f75,0xfff1ca],
  black: [0x100e0a,0x392e23,0x8c795e],
  rust: [0x3d2117,0x935629,0xedb866],
  brown: [0x301d12,0x6a452c,0xc7945e],
  stag: [0x3e2318,0x88502b,0xd69b60],
  doe: [0x522c16,0xab6437,0xe6b076],
  slate: [0x191d1a,0x474a43,0x918a76],
  ash: [0x443e36,0x978d79,0xf5ebcc],
  green: [0x08100b,0x103025,0x568473],
  red: [0x501508,0xaa2d10,0xfc7534],
  gold: [0x763e0b,0xdb871d,0xffda68]
}
const materials = new Map()
function surface(id) {
  if (materials.has(id)) return materials.get(id)
  const fleece = id === 'wool' || id === 'pale'
  const n = fleece ? 120 : 56
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(n,n) : document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(n,n)
  let seed = 53 + colors[id][1]
  function jitter() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - .5
  }
  const grid = Float32Array.from({length:4096}, jitter)
  function noise(x,y) {
    const i = floor(x), j = floor(y), u = ease(x-i), v = ease(y-j)
    const k = i + j*64
    return (grid[k]*(1-u)+grid[k+1]*u)*(1-v) + (grid[k+64]*(1-u)+grid[k+65]*u)*v
  }
  for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
    const a = (i+.5)/n, b = (j+.5)/n, x = 2.16*a-1.08, y = 2.16*b-1.08
    const tuft = noise(18*a,14*b)
    const micro = jitter()
    const d = 1-x*x-y*y + (fleece ? .155*tuft+.066*micro : .03*micro)
    if (d < 0) continue
    const broad = noise(a*6,b*5)
    const bump = fleece ? .26*(tuft-noise(18*a+.45,14*b+.4))+.15*micro : .08*micro
    const value = clip(.33 - .31*x - .41*y + .26*sqrt(d) + .16*broad + bump)
    const at = 4*(i+j*n), side = value > .5 ? 1 : 0, f = value*2-side
    const p = colors[id][side], q = colors[id][side+1]
    for (let k=0; k<3; k++) {
      const shift = (2-k)*8
      image.data[at+k] = ((p >> shift)&255)*(1-f) + ((q >> shift)&255)*f
    }
    image.data[at+3] = 255*clip(d*n*.30)
  }
  ctx.putImageData(image,0,0)
  materials.set(id,canvas)
  return canvas
}
function body(c,p,at,length,width,height,material) {
  // The square root of the projected ellipsoid's covariance maps a unit
  // disk onto the visible silhouette without rotating the light source.
  const a = length*length, b = width*width, u = p.x, v = p.y
  const xx = a*u*u + b*v*v
  const xy = S*(a-b)*u*v
  const yy = S*S*(a*v*v+b*u*u) + C*C*height*height
  const d = sqrt(max(0,xx*yy-xy*xy)), f = 1.08/sqrt(xx+yy+2*d)
  c.save()
  c.transform((xx+d)*f,xy*f,xy*f,(yy+d)*f,at[0],at[1])
  c.drawImage(surface(material),-1,-1,2,2)
  c.restore()
}
function shade(c,p,rx,ry,z) {
  const angle=atan2(S*p.y,p.x)
  const a=rx*hypot(p.x,S*p.y)
  // Contact occlusion beneath the animal and a longer sun shadow to the SE.
  function penumbra(x,y,w,h,r,alpha) {
    c.save();c.translate(x,y);c.rotate(r);c.scale(w,h)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'rgba(31,23,14,'+alpha+')')
    g.addColorStop(.57,'rgba(32,24,12,'+alpha*.75+')')
    g.addColorStop(1,'rgba(35,23,16,0)')
    c.fillStyle=g;c.fillRect(-1,-1,2,2)
    c.restore()
  }
  penumbra(.73*z,.32*z,a*1.53,ry*1.62,angle,.48)
  penumbra(.24*z,.12*z,a*1.5,ry*1.07,angle,.31)
  penumbra(0,0,a*1.17,ry,angle,.49)
}
function eye(c,at,r) {
  oval(c,at,r,r*.88,'#19150fc9')
  oval(c,[at[0]-.24*r,at[1]-.28*r],r*.29,r*.26,'#ffecbf')
}

// Short, independent grazing circuits keep each animal in its own corner of
// the field. The turns finish during the pause, before the next stride.
const flock = [[.10,.21],[.53,.07],[.88,.4],[.30,.79],[.65,.82]]
const coop = [[.09,.55],[.56,.23],[.89,.9]]
function wander(rect,i,t,chicken) {
  const [left,top,w,h] = rect, [u,v] = (chicken?coop:flock)[i]
  const mx = min(w*.3,chicken?13:29), my = min(h*.36,chicken?6:15)
  const cx = left+mx + u*(w-2*mx), cy = top+my + v*(h-2*my)
  const ax = min(mx*.67,w*.1), ay = min(my*.75,h*.14)
  const period = (chicken?4.3:10.7)+sin(i*5.7)
  const time = t + 6.9*i + (chicken?1:4)
  const cycle = floor(time/period), elapsed = time-cycle*period
  const arc = k => 1.67*k + i*2.38 + (chicken?1.3:.68)
  const a=arc(cycle), b=arc(cycle+1), d=arc(cycle+2)
  const dx = (cos(b)-cos(a))*ax, dy = (sin(b)-sin(a))*ay
  const distance = hypot(dx,dy/S)
  const progress = clip(elapsed/max(.6,distance/(chicken?16:8.5)))
  const r = ease(progress), speed = 4*progress*(1-progress)
  const dir = atan2(dy/S,dx), next = atan2((sin(d)-sin(b))*ay/S,(cos(d)-cos(b))*ax)
  return {x:cx+ax*cos(a)+r*dx,y:cy+ay*sin(a)+r*dy,
    angle:turn(dir,next,1-(period-elapsed)/(chicken?.55:1.05)),speed,
    stride:distance*r*tau/(chicken?4.6:8.8)}
}

// Arc-length sampling of the smooth, open trail. Walkers stop and turn about
// at the ends instead of snapping direction or teleporting to the first point.
const trails = new WeakMap()
function trail(points) {
  if (trails.has(points)) return trails.get(points)
  const [x,y] = points[0]
  const route = [{x,y,s:0}]
  for (let i=1;i<points.length;i++) {
    const a = points[i-2] || points[i-1], b = points[i-1], c = points[i], d = points[i+1] || c
    for (let j=1;j<=20;j++) {
      const f = j/20, v = f*f, k = f*v
      const spline = n => b[n]+.5*(c[n]-a[n])*(k-2*v+f)
        +(c[n]-b[n])*(3*v-2*k)+.5*(d[n]-b[n])*(k-v)
      const last = route[route.length-1], x = spline(0), y = spline(1)
      const ds = hypot(x-last.x,(y-last.y)/S)
      if (ds > .001) route.push({x,y,s:last.s+ds})
    }
  }
  trails.set(points,route)
  return route
}
function travel(points,t,rate,offset=0) {
  const route = trail(points), last = route.length-1, span = route[last].s
  if (!last) return {x:route[0].x,y:route[0].y,angle:.36,speed:0,stride:0}
  const turnTime = .83, ramp = min(.48,span/rate*.3), rush=span/rate+ramp, period = rush+turnTime
  const leg = floor(t/period), step = t-leg*period
  const facing = leg%2===0 ? 1 : -1
  const elapsed=max(0,step-turnTime), remaining=rush-elapsed
  const along = elapsed<ramp ? rate*elapsed*elapsed/(2*ramp)
    : remaining<ramp ? span-rate*remaining*remaining/(2*ramp) : rate*(elapsed-ramp*.5)
  const dist = facing>0 ? along : span-along
  let i=1
  while (i<last && route[i].s<dist) i++
  const a=route[i-1], b=route[i]
  const f=clip((dist-a.s)/(b.s-a.s))
  const dx=b.x-a.x, dy=b.y-a.y
  const prev=route[max(0,i-2)], next=route[min(last,i+1)]
  const angle=atan2(((b.y-prev.y)*(1-f)+(next.y-a.y)*f)/S,(b.x-prev.x)*(1-f)+(next.x-a.x)*f)
  const heading = angle+(facing>0?0:PI) - PI*(1-ease(step/turnTime))
  return {x:a.x+dx*f-offset*sin(angle),y:a.y+dy*f+S*offset*cos(angle),angle:heading,
    speed:clip(elapsed/ramp)*clip(remaining/ramp),stride:along*tau/15.8}
}

function legs(c,p,walk,dog) {
  const {speed,stride} = walk
  const reach=dog?3.75:2.2
  for (const side of [-p.near,p.near]) for (const front of [-1,1]) {
    const x=front*(dog?4.4:5.2), y=side*(dog?1.65:2.52)
    const tick = stride + (side===front?PI:0) + (dog?0:.9*front)
    const swing = sin(tick)*speed, lift = max(0,cos(tick))*speed
    const far = side!==p.near
    const h = front<0 ? -1.05 : .36
    const hip=p(x,y,8.5), knee=p(x+h+swing*reach*.4,y,3.6+lift)
    const footX=x + swing*reach + (side<0?.59:-.5)
    const foot=p(footX,y,.38+lift*(dog?2.3:1.5))
    oval(c,p(footX,y),1.45,.61,'#24180551')
    line(c,p(footX,y),[foot[0]+2.7,foot[1]+1.22],1.23,'#261a0d59')
    line(c,knee,foot,dog?1.1:1.26,far?'#3d3224':dog?'#92532a':'#584532')
    taper(c,hip,knee,dog?1.35:1.8,.68,far?'#574630':dog?'#a16232':'#a28a66')
    if (!far) line(c,hip,knee,.58,dog?'#daa062':'#cfb78c')
    body(c,p,knee,dog?.71:.82,.71,.88,far?'black':dog?'rust':'brown')
    body(c,p,foot,dog?1.1:.86,.72,.6,dog?'cream':'black')
  }
}

function sheep(c,p,walk,time,i) {
  const fleece = i%3===1 ? 'wool':'pale'
  const face = i===2 ? 'cream':i===4?'brown':'black'
  const t=time+i*9.73
  const z = 9.45+.15*sin(t*2.8)+.29*walk.speed*sin(walk.stride*2)
  shade(c,p,8.7,4.25,z)
  legs(c,p,walk,false)
  const lifted = max(walk.speed,ease((sin(.62*t+1.4)-.55)/.43))
  const down = 1-lifted
  const nibble = down*sin(8.4*t+sin(t*4.1))
  function head() {
    const x=10.4+1.17*down, y=1.32*sin(1.42*t), h=z+4.05-10.18*down+.33*nibble
    const neck=p(5.6,0,z+.3), chin=p(x,y,h)
    taper(c,neck,chin,3.98,2.03,'#82705a')
    body(c,p,p((5.6+x)*.5,y*.45,(z+h)*.5),3.7,3.1,3.58,fleece)
    c.save();c.globalAlpha*=.38
    body(c,p,p(6.75,y*.37,z+(h-z)*.33+.49),3.27,3.02,3.38,fleece)
    c.restore()
    for (const side of [-1,1]) {
      const ear=p(x-.45,y+side*3.4,h+1+side*.48*sin(t*9)*max(0,sin(t*1.13)))
      line(c,p(x,y,h+1),ear,1.52,'#493525')
      line(c,p(x,y+side*1.75,h+1.28),ear,.58,'#a77e5b')
    }
    body(c,p,chin,2.7,2.22,2.46,face)
    const muzzle=p(x+2.17-.6*down,y,h-1.26-.65*down)
    if (p.y>-.36) body(c,p,muzzle,1.55,1.58,1.24,face)
    body(c,p,p(x-.83,y,h+1.73),1.97,2.26,1.18,fleece)
    for (const side of [-1,1]) {
      if (p.x*side + .3*p.y > -.2) eye(c,p(x+1.1,y+side*1.7,h+.66),.39)
    }
    if(p.y>-.36) oval(c,p(x+3.21-.95*down,y,h-1.35-1.01*down),.81,.55,'#231c16')
  }
  if (p.y < -.42) head()
  body(c,p,p(.07,0,z),8.96,5.21,5.32,fleece)
  if (p.y < .35) {
    const twitch = sin(10*t)*max(0,sin(t*2.1))
    body(c,p,p(-8.32,twitch*.92,z-.64),1.68,1.24,2.28,fleece)
  }
  if (p.y >= -.42) head()
}
function deer(c,p,walk,time,i) {
  const buck=i===0, coat=buck?'stag':'doe'
  const t=time+i*5.3, stride=walk.stride*.36, speed=walk.speed
  const z=22+.19*sin(t*2.6)+.68*speed*sin(2*stride-.2)
  const alert=ease((cos(t*(buck?.67:.83))-.18)*2.3)
  const graze=(1-alert)*(1-ease(speed*1.65))
  shade(c,p,17,6.7,z)
  function limbs(side) {
    const near=side===p.near
    for(const front of [-1,1]) {
      const tick=stride+(side>0?PI:0)+(front>0?1.54:0)
      const swing=sin(tick)*speed, lift=max(0,cos(tick))*speed
      const u=front*10.8, v=3.1*side
      const step=u+5.1*swing+side*(.8+(front>0?2*graze:0))
      const hip=p(u,v,z), joint=p(u-front*1.4+2.9*swing,v,15+lift)
      const knee=p(u+(front>0?.75:-2.5)+lift*2+3.5*swing,v,8.5+2*lift)
      const hoof=p(step,v,.85+lift*3.3)
      oval(c,p(step,v),2,.8,'#22160677')
      line(c,p(step,v),[knee[0]+9,knee[1]+10],1.2,'#2e1b1059')
      taper(c,hip,joint,front<0?4.3:3.1,1.71,near?buck?'#754529':'#a55c30':'#4d301e')
      taper(c,joint,knee,1.77,1.05,near?'#ab6a3c':'#59351e')
      line(c,knee,hoof,1.63,near?'#754729':'#42281a')
      if(near)line(c,joint,knee,.63,'#d9a46b')
      body(c,p,knee,1.1,.83,1.35,'brown')
      body(c,p,hoof,1.63,.88,.89,'black')
    }
  }
  function head() {
    const chew=graze*sin(7.9*t+sin(t*4))
    const pitch=.98-1.93*graze+.04*chew
    const x=10.4+17.1*cos(pitch),y=2.7*sin(t*.91)+.4*sin(t*4.4)
    const h=z+17.1*sin(pitch)+.33*cos(2*stride)+chew*.43
    const a=p(10,0,z),b=p(x,y,h)
    const dx=b[0]-a[0],dy=b[1]-a[1],len=hypot(dx,dy)||1
    const nx=dy/len*5,ny=-dx/len*5
    const neck=c.createLinearGradient(a[0]-nx,a[1]-ny,a[0]+nx,a[1]+ny)
    neck.addColorStop(0,buck?'#532f1d':'#6c3f24')
    neck.addColorStop(.56,buck?'#89532e':'#af693a')
    neck.addColorStop(1,buck?'#b17b49':'#cd9159')
    taper(c,a,b,buck?5.85:5.2,3.35,neck)
    c.save();c.globalAlpha*=.36
    body(c,p,p(x*.56+4.6,y*.55,h*.56+.44*z),4.9,4.4,5.6,coat)
    c.restore()
    const tilt=graze*.85
    const yaw=.34*cos(t*.98)+.13*sin(t*2.43)
    const skull=(u,v,w)=>{
      const reach=u*cos(tilt)+w*sin(tilt)
      return p(x+reach*cos(yaw)-v*sin(yaw),y+reach*sin(yaw)+v*cos(yaw),h+w*cos(tilt)-u*sin(tilt))
    }
    for(const side of [-1,1]){
      const twitch=sin(t*13+side)*max(0,sin(t*1.5+side))**5
      const root=skull(-1.5,side*1.9,2.5)
      const ear=skull(-3.9+1.9*twitch,side*(7.8-twitch),7+1.4*twitch)
      const mid=skull(-2.58,side*4.9,4.7)
      taper(c,root,mid,1.17,1.76,'#674127')
      taper(c,mid,ear,1.76,.16,'#503220')
      taper(c,mid,ear,1.07,.05,'#dbb68c')
    }
    body(c,p,b,4.86,3.67,4.45,coat)
    if(p.y>-.7){
      const nose=skull(7.2,0,-2.66)
      taper(c,skull(1.3,0,-.28),nose,3.32,1.46,'#a66c3f')
      body(c,p,skull(5.8,0,-2.73+chew*.37),2.62,2.18,1.78,'cream')
      body(c,p,nose,1.27,1.62,1.25,'black')
    }
    for(const side of [-1,1]){
      if(side*p.x+p.y*.31>-.19)eye(c,skull(2.3,side*2.89,.8),.9)
      if(!buck)continue
      // The forked beams tilt with the skull as the buck reaches down.
      const root=skull(-.22,side*1.9,3),bend=skull(-2.6,side*5.1,8)
      const crown=skull(-3.8,side*9.3,12.3)
      function beam(a,b,r1,r2) {
        taper(c,a,b,r1,r2,'#482e1b')
        taper(c,[a[0]-.24,a[1]-.24],[b[0]-.24,b[1]-.24],r1*.61,r2*.51,'#e1bf86')
      }
      beam(root,bend,1.34,1.07)
      beam(bend,crown,1.08,.82)
      beam(crown,skull(.4,side*10.9,17.2),.87,.1)
      beam(bend,skull(2.82,side*5.77,12.4),.81,.12)
      beam(crown,skull(-6.42,side*8.7,18.4),.78,.1)
    }
  }
  limbs(-p.near)
  if(p.y<-.42&&graze>.7)head()
  body(c,p,p(0,0,z-2.5),13.6,5.3,5.6,'cream')
  body(c,p,p(0,0,z+.67),16.8,6.22,7.09,coat)
  limbs(p.near)
  body(c,p,p(-10.9,0,z+.6),6.94,6.1,7.64,coat)
  body(c,p,p(10.2,0,z+.26),6.5,6.24,7.88,coat)
  if(p.y<.66){
    const flick=sin(t*11)*max(0,sin(2.4*t))**6
    body(c,p,p(-16.3,0,z+.4),2.49,4.21,4.7,'cream')
    taper(c,p(-15.8,0,z+5),p(-19,flick*2,z+.6+flick),1.86,.45,'#81502c')
  }
  if(!(p.y<-.42&&graze>.7))head()
}
function dog(c,p,walk,t) {
  const {speed,stride}=walk
  const z = 8.1+.73*speed*sin(stride*2-1.22)
  shade(c,p,8.8,3.1,z)
  legs(c,p,walk,true)
  const tail = () => {
    const wag = 2.65*sin(8.3*t)
    const rump=p(-5.4,0,z+.52), bend=p(-9.1,wag*.58,z+1.6), tip=p(-12.4,wag,z+4+sin(5*t))
    line(c,rump,bend,2.33,'#633517')
    taper(c,bend,tip,1.39,.61,'#a56937')
    line(c,rump,tip,.58,'#9b6f40')
    body(c,p,bend,1.55,1.02,1.21,'rust')
    body(c,p,tip,1.26,.87,.89,'cream')
  }
  const head = () => {
    const y=sin(t*3.1)*.47
    const h=z+4.05+.21*sin(stride*2+.2)
    const nose = p(11.7,y,h-.97)
    taper(c,p(4,0,z),p(8.3,y,h),2.98,2.36,'#794425')
    body(c,p,p(5.96,y,z+1.46),2.53,2.64,3.6,'rust')
    body(c,p,p(8.35,y,h),2.74,2.45,2.52,'rust')
    if (p.y>-.43) {
      body(c,p,p(10.16,y,h-1.17),2.18,1.47,1.21,'black')
      oval(c,nose,.86,.7,'#18140f')
    }
    for (const side of [-1,1]) {
      const ear = p(6.86,y+side*2.52,h+3.4+sin(stride*2)*.3)
      taper(c,p(7.86,y+side*1.41,h+1.19),ear,1.28,.13,'#301e16')
      if (p.x*side+.3*p.y>-.2) eye(c,p(9.61,y+side*1.71,h+.39),.48)
    }
  }
  if (p.y > 0) tail()
  if (p.y < -.47) head()
  body(c,p,p(-1.37,0,z),5.64,2.86,3.2,'rust')
  body(c,p,p(3.76,0,z),3.9,3.2,4.04,'rust')
  c.save();c.globalAlpha*=.50
  body(c,p,p(-.15,.10,z+1.63),6.18,2.85,1.86,'black')
  body(c,p,p(.06,.16,z+2.23),5.59,2.28,1.44,'black')
  c.restore()
  if (p.y <= 0) tail()
  if (p.y >= -.47) head()
}
function chicken(c,p,walk,time,i) {
  const t=time+6*i
  const z=3.86+.21*walk.speed*cos(2*walk.stride)
  const color=['rust','pale','brown'][i]
  const peck = (1-walk.speed)*ease((sin(t*9.2+2*sin(t*1.6))+.32)*1.16)*ease(2*sin(t*2.15)+1)
  shade(c,p,4.05,2.17,z)
  for (const side of [-1,1]) {
    const x=walk.speed*1.36*sin(walk.stride)*side
    const lift=walk.speed*max(0,cos(walk.stride)*side)
    line(c,p(0,side,z),p(x,side,lift),.62,'#9c5816')
    for (const d of [-.45,.46]) line(c,p(x,side,lift),p(x+1.03,side+d,lift),.32,'#bd782c')
  }
  const head=()=>{
    const x=2.55+peck*1.91+walk.speed*.46*cos(walk.stride*2)
    const h=7.44-5.92*peck+.23*sin(7*t)
    const y=.38*sin(t*3.6)
    taper(c,p(1.3,0,z+.41),p(x,y,h),1.71,.91,i===1?'#e6d2ae':'#ac6a2c')
    body(c,p,p(x,y,h-1.22),1.06,.71,.94,'red')
    body(c,p,p(x,y,h),1.52,1.33,1.49,i===1?'cream':'rust')
    body(c,p,p(x-.16,y,h+1.21),1.29,.56,.8,'red')
    taper(c,p(x+.8,y,h),p(x+2.62,y,h-.85-peck*.28),.67,.05,'#ecae3c')
    eye(c,p(x+.59,y+1.01*p.near,h+.42),.29)
  }
  if (p.y < -.5) head()
  for (let j=0;j<4;j++) {
    const offs=(j-1.5)*.54
    const tip=p(-6.12+.35*j,offs*1.46,z+4.54-.56*j+.46*peck)
    taper(c,p(-1,offs,z+.25),tip,1.27,.27,i===1?'#988674':j%2?'#14241f':'#393831')
  }
  body(c,p,p(-.36,0,z),3.92,2.57,2.68,color)
  body(c,p,p(-.66,1.68*p.near,z+.18),2.55,1.06,1.61,i===2?'rust':color)
  if (p.y>=-.5) head()
}

function duck(c,p,walk,time,i) {
  const t=time+i*3.7, drake=i===0
  const z=1.58+.21*sin(t*3.86)
  const dive=ease((cos(t*.69)-.91)*11)
  const h=5.65-.3*sin(t*3.86)-4.35*dive
  const y=.72*sin(t*2.2)
  // Broken, widening crests in the wake, plus a faint reflected breast.
  for (let j=0;j<4;j++) {
    const f=(time*.91+j*.25)%1
    c.strokeStyle='rgba(210,244,238,'+(.58*(1-f))+')'
    c.lineWidth=.88-.45*f
    c.beginPath()
    c.ellipse(...p(-2.1-12.4*f,0),6.43+3.7*f,2.51+3.2*f,atan2(p.y*S,p.x),-1.94,1.94)
    c.stroke()
  }
  oval(c,[1,1.06],5.48,2.56,'#081a1c64',atan2(p.y*S,p.x))
  oval(c,p(3.9,0,-1.9),2.15,1.72,drake?'#3721155c':'#8b775642')
  const head=()=>{
    body(c,p,p(3.24,0,z+.4),2.54,2.32,2.37,drake?'brown':'cream')
    if (drake) body(c,p,p(4.12,y*.61,h-1.65),1.45,1.57,.78,'pale')
    body(c,p,p(4.54,y,h),2.21,1.81,2.12,drake?'green':'cream')
    body(c,p,p(6.53,y,h-.64-dive*.56),1.72,.98,.54,drake?'gold':'brown')
    if (!drake) line(c,p(3.62,y+1.26*p.near,h+.22),p(5.37,y+1.26*p.near,h+.32),.63,'#573c24')
    eye(c,p(5.21,y+1.38*p.near,h+.42),.36)
  }
  if(p.y<-.55) head()
  taper(c,p(-2.42,0,z+.36),p(-6.83,0,z+2.09+dive),2.16,.64,'#202320')
  body(c,p,p(-.22,0,z),5.3,2.89,2.5,drake?'ash':'brown')
  body(c,p,p(-1.37,0,z+1.33),3.79,2.3,1.41,drake?'slate':'cream')
  for (const side of [-1,1]) {
    for(let n=0;n<3;n++){
      const x=-2.18+n*.96
      line(c,p(x,side*1.87,z+1.12),p(x+.94,side*.98,z+2.42),.38,'#3f311f94')
    }
    line(c,p(-3.43,side*1.68,z+1.61),p(-1.69,side*2.09,z+1.56),.68,'#c5ba99')
    line(c,p(-3.15,side*1.68,z+2.08),p(-1.62,side*2.09,z+2.1),.83,'#143557')
  }
  if(p.y>=-.55) head()
}

function passingBirds(c,t) {
  const flight=floor((t+56)/67), local=t+56-flight*67
  if (local>19) return
  const direction=flight%2 ? 1 : -1
  const p=pose(direction>0?.31:PI-.27)
  const pale=flight%3===0
  const wing=pale?'#d8d1bd':'#342f29', tips=pale?'#655f56':'#201e1b'
  for (let i=0;i<2+flight%2;i++) {
    const age=local-.87*i, a=age/16
    if (a<0 || a>1) continue
    const x=direction>0?1726*a-70:1656-1726*a
    const y=390+166*sin(5.42*flight)+182*a+31*i+49*sin(a*7-.44*i)
    const flap=sin(19*age)*ease(sin(2.67*age)+.42)
    c.save();c.translate(x,y)
    oval(c,[81,36],8,4,'#281e1827',.45)
    for (const side of [-1,1]) {
      const elbow=p(1.3,side*6.28,flap*3.7+1)
      const tip=p(-2.89,side*(12.74-2.61*abs(flap)),flap*9.5+.35)
      taper(c,p(0,0),elbow,2.82,1.91,wing)
      taper(c,elbow,tip,1.97,.14,tips)
      line(c,p(2,0),elbow,.81,pale?'#fff7dc':'#6e6756')
    }
    taper(c,p(-1,0),p(-6.1,0),1.04,1.58,tips)
    body(c,p,p(.51,0),4.48,1.66,1.47,pale?'pale':'slate')
    taper(c,p(3.7,0),p(6,0),.68,.11,tips)
    c.restore()
  }
}

export function drawFauna(c,t,habitats={}) {
  const {pasture,yard,dogs,water} = habitats
  const view=c.getTransform()
  const margin=32*hypot(view.a,view.b,view.c,view.d)
  c.save()
  c.imageSmoothingEnabled=true
  c.imageSmoothingQuality='medium'
  c.lineCap='round'
  function show(fn,where,i,size) {
    // Most grazing areas are offscreen on portrait phones or at high zoom.
    const x=view.a*where.x+view.c*where.y+view.e, y=view.b*where.x+view.d*where.y+view.f
    if(x < -margin || y < -margin || x > c.canvas.width+margin || y > c.canvas.height+margin) return
    c.save();c.translate(where.x,where.y);c.scale(size,size)
    fn(c,pose(where.angle),where,t,i)
    c.restore()
  }
  if (pasture && pasture[2]>0 && pasture[3]>0) {
    for(let i=0;i<flock.length;i++) show(sheep,wander(pasture,i,t,false),i,[1,.94,1.06,.79,1.01][i])
  }
  if (habitats.deer) {
    const [x,y,w,h]=habitats.deer, meadow=[x+w*.11,y,w*.8,h]
    show(deer,wander(meadow,0,t,false),0,1.16)
    show(deer,wander(meadow,4,t+11.3,false),1,1.04)
  }
  if (yard && yard[2]>0 && yard[3]>0) {
    for(let i=0;i<coop.length;i++) show(chicken,wander(yard,i,t,true),i,[1,.9,.94][i])
  }
  if (dogs?.length) show(dog,travel(dogs,t+6,38),0,1.09)
  if (water?.length) {
    const group = water.length<2 ? 1 : 3
    for(let i=0;i<group;i++) show(duck,travel(water,t+10-2.33*i,11,[0,8,-7][i]),i,[1,.91,.86][i])
  }
  passingBirds(c,t)
  c.restore()
}
