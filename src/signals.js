import * as THREE from 'three'
import { canvasTexture, Cubes, Surface } from './geometry.js'
import { signalPhase } from './traffic.js'

const PI = Math.PI
// View from each incoming carriageway, in the order left, ahead, right.
const destinations = [
  ['교대역', 'Gyodae Stn.', '신논현역', 'Sinnonhyeon Stn.', '한남대교', 'Hannamdaegyo Br.', '역삼역', 'Yeoksam Stn.'],
  ['역삼역', 'Yeoksam Stn.', '양재역', 'Yangjae Stn.', '성남', 'Seongnam', '교대역', 'Gyodae Stn.'],
  ['신논현역', 'Sinnonhyeon Stn.', '역삼역', 'Yeoksam Stn.', '삼성역', 'Samseong Stn.', '양재역', 'Yangjae Stn.'],
  ['양재역', 'Yangjae Stn.', '교대역', 'Gyodae Stn.', '서초역', 'Seocho Stn.', '신논현역', 'Sinnonhyeon Stn.']
]

// One shared atlas for all four approaches and the changing light displays.
function makeSigns() {
  const uv = {}
  const size = 2048
  const texture = canvasTexture(size, size, c => {
    function tile(name, x, y, w, h, draw) {
      uv[name] = [(x + 1) / size, 1 - (y + h - 1) / size, (x + w - 1) / size, 1 - (y + 1) / size]
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      draw()
      c.restore()
    }
    function text(s, x, y, px, max, weight = 700, color = 'white') {
      c.font = weight + ' ' + px + 'px "Malgun Gothic","Apple SD Gothic Neo",Arial,sans-serif'
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(s, x, y, max)
    }
    function circle(x, y, r, color) {
      c.beginPath()
      c.arc(x, y, r, 0, 2 * PI)
      c.fillStyle = color
      c.fill()
    }
    function arrow(x, y, direction, scale) {
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      c.fillStyle = '#fff'
      c.beginPath()
      if (direction === 0) {
        c.moveTo(0, -102)
        for (const [a, b] of [[63,-25],[63,4],[18,-29],[18,104],[-18,104],[-18,-29],[-63,4],[-63,-25]]) c.lineTo(a, b)
      } else {
        c.scale(direction, 1)
        c.moveTo(103, -24)
        for (const [a, b] of [[30,-81],[1,-81],[34,-42],[-70,-42],[-70,76],[-34,76],[-34,-6],[34,-6],[1,33],[30,33]]) c.lineTo(a, b)
      }
      c.fill()
      c.restore()
    }
    destinations.forEach((d, i) => tile('route' + i, 0, i * 448, 1664, 440, () => {
      const blue = c.createLinearGradient(0, 0, 0, 440)
      blue.addColorStop(0, '#147e77')
      blue.addColorStop(1, '#055854')
      c.fillStyle = blue
      c.fillRect(0, 0, 1664, 440)
      c.strokeStyle = '#f7fcff'
      c.lineWidth = 10
      c.beginPath()
      c.roundRect(14, 14, 1636, 412, 17)
      c.stroke()
      for (const x of [499, 1165]) {
        c.fillStyle = '#b2d4e9'
        c.fillRect(x, 40, 4, 360)
      }
      for (const [x, direction, k] of [[255,-1,0], [1408,1,6]]) {
        text(d[k], x, 110, 110, 406)
        text(d[k+1], x, 204, 47, 392, 600)
        arrow(x, 329, direction, 0.88)
      }
      arrow(610, 216, 0, 1.25)
      text(d[4], 917, 90, 89, 412)
      text(d[5], 917, 169, 43, 412, 600)
      text(d[2], 917, 273, 97, 414)
      text(d[3], 917, 360, 44, 416, 600)
    }))
    tile('speed', 1670, 0, 370, 370, () => {
      circle(185, 185, 182, '#eeeef0')
      circle(185, 185, 177, '#ce2028')
      circle(185, 185, 143, 'white')
      text('50', 185, 199, 196, 237, 900, '#141516')
    })
    for (const [i, [key, color]] of [
      ['red','#ff3029'], ['amber','#ffc12e'], ['green','#14ef9a'], ['off','#172626']
    ].entries()) {
      tile(key, i * 252, 1792, 248, 248, () => {
        const g = c.createRadialGradient(124,124,48,124,124,123)
        g.addColorStop(0, color + 'bf')
        g.addColorStop(0.2, color + '4d')
        g.addColorStop(1, color + '00')
        if (key !== 'off') circle(124, 124, 123, g)
        circle(124, 124, 51, color)
        if (key !== 'off') circle(117, 115, 32, '#ffffff30')
      })
    }
    for (const [i, on] of [false, true].entries()) {
      tile(on ? 'walk' : 'wait', 1024 + 252 * i, 1792, 248, 248, () => {
        const color = on ? '#34f4b4' : '#ff3935'
        circle(124, 124, 121, '#0d1819')
        circle(124, 46, 21, color)
        c.lineWidth = 22
        c.lineCap = c.lineJoin = 'round'
        c.strokeStyle = color
        c.beginPath()
        c.moveTo(124, 88)
        c.lineTo(on ? 113 : 124, 144)
        c.lineTo(on ? 79 : 106, 202)
        c.moveTo(on ? 113 : 124, 143)
        c.lineTo(on ? 168 : 142, 202)
        c.moveTo(77, on ? 127 : 149)
        c.lineTo(96, 89)
        c.lineTo(139, 89)
        c.lineTo(161, on ? 118 : 149)
        if (on) c.lineTo(187, 115)
        c.stroke()
      })
    }
  })
  return { texture, uv }
}

export function addSignals(scene) {
  const group = new THREE.Group()
  group.name = '강남역 사거리'
  const boxes = new Cubes()
  const { texture, uv } = makeSigns()
  const fixed = new Surface()
  const panels = { ns: {}, ew: {} }
  const colors = ['red','amber','green']
  // Poles, pressed steel covers and lamp hoods share one static draw.
  // Open tube ends stop inside the fittings, so no hidden end caps are needed.
  const metal = new Surface()
  const dark = 0x202930, steel = 0x83929c, silver = 0xb6c1c5
  for (const direction of ['ns','ew']) for (const color of colors) {
    panels[direction][color] = new Surface()
  }

  // Local X points to the right, +Z toward the approaching driver.
  for (let i = 0; i < 4; i++) {
    const ns = i < 2, direction = ns ? 'ns' : 'ew'
    const yaw = [0, PI, -PI/2, PI/2][i]
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const forward = ns ? 19.7 : 20.05
    const pole = ns ? 19.08 : 15.55
    const x0 = ns ? 8.95 : 7.23, width = ns ? 11.65 : 10.3, height = width / 3.78
    const pos = (x,y,z) => new THREE.Vector3(c*x+s*(z-forward), y, -s*x+c*(z-forward))
    function box(x,y,z,w,h,d,color) {
      const p = pos(x,y,z)
      boxes.box(p.x,p.y,p.z,w,h,d,color,yaw)
    }
    function vertex(point,color) {
      const p = pos(...point)
      metal.vertex(p.x,p.y,p.z,0,0,color)
    }
    function strip(a,b,tint) {
      const color = new THREE.Color(tint)
      for (let j=0; j<a.length; j++) {
        vertex(a[j],color)
        vertex(b[j],color)
        const k = metal.p.length/3-4
        if (j) metal.indices.push(k,k+1,k+3,k,k+3,k+2)
      }
    }
    function tube(x,y,z,a,b,d,r,color) {
      const axis = new THREE.Vector3(a-x,b-y,d-z).normalize()
      const across = new THREE.Vector3(0,0,1).cross(axis).setLength(r)
      const up = axis.clone().cross(across)
      const sides = r < .1 ? 6 : 8
      const ring = (ox,oy,oz)=>Array.from({length:sides+1},(_,j)=>{
        const t = 2*PI*j/sides
        return new THREE.Vector3(ox,oy,oz).addScaledVector(across,Math.cos(t))
          .addScaledVector(up,Math.sin(t)).toArray()
      })
      strip(ring(x,y,z),ring(a,b,d),color)
    }
    function rim(x,y,z,r,count) {
      return Array.from({length:count+1},(_,j)=>{
        const a=2*PI*j/count
        return [x+Math.sin(a)*r,y+Math.cos(a)*r,z]
      })
    }
    function housing(x,y) {
      // Rounded service covers face the opposite carriageway. Two depths
      // separate the pressed edges from the darker access panels.
      const lid = rim(x,y,-.266,.169,8)
      strip(rim(x,y,-.137,.243,8),lid,0x45515a)
      const center=metal.p.length/3, tone=new THREE.Color(0x26323b)
      vertex([x,y,-.266],tone)
      lid.forEach((point,j)=>{
        vertex(point,tone)
        if(j)metal.indices.push(center,center+j,center+j+1)
      })
      // A deep curved shade above the lens tapers to short side cheeks.
      // Keep clear of the illuminated circle in the existing atlas.
      const arc=(r,edge)=>Array.from({length:7},(_,j)=>{
        const t=(j-3)*PI/6
        return [x+r*Math.sin(t),y+r*Math.cos(t),edge?.232+.198*Math.cos(t):.139]
      })
      const edge=arc(.236,true)
      strip(arc(.236,false),edge,0x10191e)
      strip(edge,arc(.216,true),0x39454a)
    }
    function decal(surface,key,x,y,z,w,h,angle = 0) {
      const p = pos(x,y,z)
      const dx = Math.cos(yaw + angle)*w*0.5, dz = -Math.sin(yaw + angle)*w*0.5
      surface.quad(p.x-dx,p.z-dz,p.x+dx,p.z+dz, y-h*0.5, y+h*0.5, uv[key])
    }

    box(pole,0.29,0,0.69,0.3,0.69,0x9b9d96)
    tube(pole,0.42,0,pole,10.7,0,0.171,steel)
    tube(pole,0.38,0,pole,1.14,0,0.228,dark)
    for (const y of [0.51,1.15,1.28,6.3,7.3,9.72,10.68]) tube(pole,y,0,pole,y+0.081,0,0.202,silver)
    tube(pole,6.35,0,1.11,6.35,0,0.117,steel)
    box(1.11,6.35,0,.062,.25,.25,dark)
    box(pole,10.76,0,.35,.054,.35,steel)
    tube(pole,9.5,0,5,6.35,0,0.034,dark)
    tube(pole,7.12,0,pole-2.04,6.35,0,0.069,steel)
    // Folded edges, two projecting channels and a diagonal wind brace on
    // the back of each guide sign. Its printed face remains at z = .24.
    const signY = 7.06 + height/2
    const bottom=7.32, top=7.06+height-.3, post=x0+width*.46
    const frame=0x445564
    box(x0,signY,.19,width+.044,height+.04,.089,0x8495a0)
    for(const side of [-1,1]){
      box(x0,signY+side*height/2,.094,width+.101,.066,.198,silver)
      box(x0+side*width/2,signY,.086,.078,height,.211,steel)
    }
    box(x0,signY,.114,width,.075,.077,frame)
    for (const t of [-.46,-.23,0,.23,.46]){
      const x=x0+t*width
      box(x,signY,.066,.173,height-.08,.169,frame)
      box(x,signY,-.025,.091,height-.11,.048,silver)
    }
    for (const y of [bottom,top]) {
      box((pole+x0-width*.47)/2,y,-.117,pole-x0+width*.47,.131,.161,steel)
      box(pole,y,-.035,.43,.29,.413,frame)
      for(const x of [x0-width*.46,x0,post]){
        box(x,y,-.162,.243,.269,.112,frame)
        box(x,y,-.222,.142,.189,.042,silver)
      }
    }
    tube(pole-.147,bottom,-.12,post,top,-.12,.074,steel)
    tube(pole,10.69,0,post,bottom,-.12,.036,dark)
    decal(fixed,'route'+i,x0,signY,0.24,width,height)

    for (const x of [3.28,ns ? 13.63 : 10.89]) {
      const y = 5.788
      for(const side of [-1,1]){
        const hook=x+side*.553
        box(hook,6.15,-.02,.092,.434,.143,frame)
        box(hook,6.35,0,.159,.29,.29,silver)
      }
      box(x,y,0,1.69,0.586,0.281,0x161d20)
      box(x,y+.284,.013,1.757,.064,.368,0x34434d)
      box(x,y-.28,-.032,1.713,.041,.332,dark)
      for (let k = 0; k < 3; k++) {
        const lx = x + (k-1)*0.535
        housing(lx,y)
        decal(fixed,'off',lx,y,0.153,0.994,0.994)
        decal(panels[direction][colors[k]],colors[k],lx,y,0.165,0.972,0.972)
      }
    }
    tube(pole-1.27,6.34,0,pole-1.27,5.76,0,0.067,dark)
    strip(rim(pole-1.27,5.73,-.119,.503,20),rim(pole-1.27,5.73,.119,.503,20),steel)
    decal(fixed,'speed',pole-1.27,5.73,0.121,1.036,1.036)
    decal(fixed,'speed',pole-1.27,5.73,-0.121,1.036,1.036,PI)
    // Crosswalk displays are aligned with the road that has the right of way.
    box(pole,2.9,-0.55,0.216,0.096,1.08,steel)
    box(pole,2.9,-1.1,0.244,0.91,0.48,dark)
    for (const color of colors) {
      const walk = color === 'green'
      decal(panels[ns ? 'ew' : 'ns'][color], walk ? 'walk' : 'wait',
        pole-0.133,walk ? 2.69 : 3.11,-1.1,0.4,0.4,-PI/2)
    }
  }
  boxes.build(group)
  metal.build(group,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),true)
  fixed.build(group,new THREE.MeshBasicMaterial({ map:texture, alphaTest:0.55 }),false,false)
  const lit = new THREE.MeshBasicMaterial({map:texture, transparent:true, depthWrite:false})
  for (const states of Object.values(panels)) {
    for (const key of colors) {
      states[key] = states[key].build(group,lit,false,false)
      states[key].renderOrder = 2
    }
  }
  scene.add(group)
  function update(unixTimeSeconds) {
    const active = signalPhase(unixTimeSeconds)
    for (const direction of ['ns','ew']) for (const color of colors) {
      panels[direction][color].visible = active[direction] === color
    }
  }
  update(Date.now()/1000)
  return update
}
