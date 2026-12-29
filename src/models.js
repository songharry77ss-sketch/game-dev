import * as THREE from 'three'
import {skinAtlas,streetFace} from './faces.js'

// All panels, trim, lights and moving parts share one indexed mesh per model.
// The finish stores roughness, metallic fraction, lamp output and paint mask.
const paint = [0xffffff, 0.23, 0.33, 0, 1]
const satin = [0xa0a5ac, 0.34, 0.28, 0, 1]
const black = [0x101318, 0.46, 0.18]
const gloss = [0x0b1016, 0.17, 0.38]
const rubber = [0x202126, 0.88, 0]
const seam = [0x0b0c0e, 0.84, 0]
const glass = [0x16283a, 0.112, 0.49]
const chrome = [0xe6edf2, 0.18, 0.83]
const alloy = [0x959ca5, 0.28, 0.68]
const steel = [0x30333b, 0.32, 0.67]
const headlamp = [0xfff0dc, 0.2, 0.05, -2]
const brake = [0xff0914, 0.23, 0.14, -1]
const lens = [0x7d0512, 0.19, 0.3, -3]
const plate = [0xffffff, 0.46, 0, -4]
const stopLight = [0xf9131b, 0.2, 0.18, -5]
const decal = [0xffffff, 0.49, 0, 0.1]
const tau = 2 * Math.PI
const {sin, cos, sqrt, max, min, abs} = Math
const vec = a => new THREE.Vector3(...a)
const lerp = (a,b,t) => a + (b-a)*t
const mix = (a,b,t) => a.map((n,i)=>lerp(n,b[i],t))
const colors = new Map()
const still = [0,0,0,0]
const cache = new Map()

// Inset UVs stop neighboring labels from bleeding into plates at a distance.
const prints = {
  plate: [0,0,512,112], taxi: [0,120,512,112], lamp: [0,240,226,96],
  route: [0,408,700,102], bus: [706,408,198,49], cab: [706,461,198,49],
  vacant: [240,240,135,88], taxiSide: [940,240,80,32], fleet: [940,280,80,46],
  board: [910,410,108,40], exit: [910,460,108,40],
  busEmpty: [520,0,122,112], busPair: [646,0,122,112],
  busSolo: [772,0,122,112], busDriver: [898,0,122,112],
  windscreen: [520,116,218,108], busRear: [742,116,214,108], doors: [960,116,62,108],
  taxiDriver: [0,340,280,62], taxiPassenger: [286,340,280,62],
  taxiFront: [572,340,220,62], taxiRear: [798,340,222,62],
  badge: [536,240,400,88],
}
let atlas
function getAtlas() {
  if (atlas) return atlas
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,1024,512)
  function label(key, bg, color, text, size) {
    const [x,y,w,h] = prints[key]
    ctx.fillStyle = bg
    ctx.fillRect(x,y,w,h)
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold '+size+'px "Malgun Gothic", Arial, sans-serif'
    ctx.fillText(text,x+w/2,y+h*0.51,w-32)
  }
  label('plate','#f5f7f5','#0c1016','  128가  0724',82)
  ctx.fillStyle = '#184c9c'
  ctx.fillRect(0,0,33,112)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 12px Arial'
  ctx.fillText('KOR',16,87)
  label('taxi','#ffca27','#231c11','서울32바 5731',77)
  label('lamp','#fff1c6','#171a20','TAXI',81)
  label('vacant','#100e10','#ff3320','빈차',66)
  label('taxiSide','#101820','#fff4cd','택시',28)
  label('board','#ffd758','#111721','승차',26)
  label('exit','#e9f2f9','#131d2c','하차',26)
  label('bus','#f5f8fa','#192b44','420  강남역',36)
  label('fleet','#13293b','#f1f4ef','420',35)
  label('cab','#171f28','#fffbec','서울  TAXI',35)
  label('badge','#121419','#ecf2f6','S   E   O   U   L',48)
  transitGlass(ctx)
  atlas = new THREE.CanvasTexture(canvas)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

// Paint all cabins once into the vehicle atlas. The tinted glass supplies
// depth and silhouettes behind the live environment highlight, without
// transparent surfaces, additional draw calls or per-passenger geometry.
function transitGlass(ctx) {
  const rect=(x,y,w,h,tint)=>{ctx.fillStyle=tint;ctx.fillRect(x,y,w,h)}
  const oval=(x,y,w,h,tint)=>{
    ctx.fillStyle=tint;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,tau);ctx.fill()
  }
  const line=(x,y,a,b,width,tint)=>{
    ctx.strokeStyle=tint;ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()
  }
  function silhouette(x,y,scale,coat,front=false){
    // A single profile, facing the nose in side views. The face is kept
    // in shadow so the driver also reads through the distant glazing.
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale)
    rect(-4,6,9,11,'#725d52')
    oval(1,25,front?20:15,13,coat)
    rect(front?-19:-14,25,front?40:30,17,coat)
    oval(-1,0,8.5,10.8,'#927767')
    if(!front){
      oval(-9,2,2.3,2,'#927767')
      oval(3,-1,6.5,9.6,'#19232c')
      oval(1,2,1.9,2.5,'#806a5a')
    }
    oval(0,-5,9.5,7.4,'#18212b')
    line(-6,-9,1,-11,1.25,'#59616a')
    line(-4,12,0,19,1.6,'#8b979a')
    ctx.restore()
  }
  function seat(x,y,w,trim){
    rect(x+3,y+1,w-6,12,trim)
    oval(x+w/2,y+4,w/2-3,4,trim)
    rect(x,y+8,w,39,'#152a37')
    rect(x+2,y+8,w-4,3.5,trim)
    rect(x+w-4,y+12,2,30,'#425565')
  }
  function pane(key,seed,draw) {
    const [x,y,w,h]=prints[key]
    ctx.save()
    ctx.translate(x,y)
    rect(0,0,w,h,'#0b151f')
    ctx.beginPath()
    ctx.rect(3,3,w-6,h-6)
    ctx.clip()
    const tint=ctx.createLinearGradient(0,0,0,h)
    tint.addColorStop(0,'#132231')
    tint.addColorStop(.18,'#3b5d69')
    tint.addColorStop(.54,'#597480')
    tint.addColorStop(.82,'#223c4b')
    tint.addColorStop(1,'#132332')
    rect(0,0,w,h,tint)
    draw(w,h)
    // Interrupted verticals of shop windows and taller office façades.
    // Small shifts break up the repeating bays along the side of a bus.
    ctx.save()
    ctx.transform(1,-.037,-.17,1,-(seed*17%41),1)
    for(let i=-1;i<Math.ceil(w/48)+2;i++){
      const p=i*48
      rect(p,0,26,h*.85,'rgba(182,213,232,.115)')
      rect(p+1,0,2.5,h*.8,'rgba(206,231,242,.22)')
      rect(p+14,0,1,h*.66,'rgba(219,230,243,.2)')
      rect(p+30,0,16,h*.7,'rgba(20,35,51,.14)')
      for(let j=9;j<h*.63;j+=14)rect(p,j,26,2,'rgba(29,48,66,.23)')
    }
    ctx.restore()
    const sheen=ctx.createLinearGradient(0,0,w*.19,h)
    sheen.addColorStop(0,'rgba(173,203,216,.37)')
    sheen.addColorStop(.63,'rgba(139,169,192,.055)')
    sheen.addColorStop(1,'rgba(10,26,41,.37)')
    rect(0,0,w,h,sheen)
    rect(3,3,w-6,1,'#8b9ca5')
    rect(3,h-6,w-6,1,'#4c626f')
    ctx.restore()
  }
  const rail='#d69d46', dark='#12212e'
  for(const [i,key] of ['busEmpty','busPair','busSolo','busDriver'].entries()){
    pane(key,i,(w,h)=>{
      const post=i%2?87:31
      rect(0,6,w,8,'#213442')
      rect(9,9,w-18,3,'#f2daad')
      rect(0,31,w,5,'#2a434f')
      rect(post-7,28,7,66,'#243c4b')
      rect(0,82,w,5,dark)
      if(i===3){
        seat(78,51,32,'#546875')
        silhouette(65,46,1.08,'#243548')
        line(55,66,34,81,9,'#25394a')
        line(16,71,41,89,4,dark)
        rect(0,85,38,27,dark)
        rect(95,18,4,98,rail)
      }else{
        if(i===1){
          silhouette(32,58,.91,'#6c5048')
          silhouette(96,51,.99,'#1f3340')
        }else if(i===2) {
          silhouette(64,61,1.02,'#49536a')
          oval(70,65,6,13,'#1c2831')
        }
        seat(i===2?6:19,82,32,'#376987')
        seat(i===2?57:83,77,34,i===1?'#865f5b':'#3d728e')
        rect(post,14,3.5,98,rail)
        rect(post,14,1,98,'#f5d896')
        rect(0,18,w,2,rail)
        for(const x of i===2?[17,83]:[42,102]){
          rect(x-1,19,2.5,19,'#d9ccac')
          line(x,37,x-5,45,2,'#eedcc2')
          line(x,37,x+5,45,2,'#eedcc2')
          rect(x-5,44,10,2,'#eedcc2')
        }
      }
      rect(0,24,w,5,'#0c1721')
      rect(0,24,w,1,'#819099')
      rect(59,0,4,25,'#1a2c3b')
      rect(0,h-11,w,7,dark)
    })
  }
  for(const [i,key] of ['windscreen','busRear'].entries()){
    pane(key,2+i,(w,h)=>{
      rect(4,3,w-8,11,dark)
      rect(20,8,w-40,2,'#f3dfb6')
      for(const x of [49,120,178]){
        rect(x,14,3,70,rail)
        rect(x,14,1,70,'#ffe1a3')
      }
      for(const x of [24,75,132,175])seat(x,56,31,'#355469')
      if(!i){
        // Local -X is the driver's side, on the right in the front view.
        seat(142,42,44,'#2d3945')
        silhouette(160,42,1.16,'#243544',true)
        ctx.strokeStyle='#101b23';ctx.lineWidth=4
        ctx.beginPath();ctx.ellipse(161,75,19,11,0,0,tau);ctx.stroke()
        rect(0,80,w,26,dark)
        rect(99,10,22,7,'#192431')
        rect(77,52,12,18,'#354e58')
        rect(79,54,8,5,'#85beaf')
      }else{
        silhouette(127,54,.94,'#273946',true)
        for(const x of [8,48,91,136,176])seat(x,70,34,'#3e6177')
        for(let j=22;j<90;j+=7)rect(0,j,w,1,'rgba(23,41,45,.44)')
      }
    })
  }
  pane('doors',4,(w,h)=>{
    for(const x of [3,33]){
      rect(x,50,26,5,dark)
      rect(x,85,26,21,'#162836')
      rect(x+2,88,22,2,'#80959b')
      rect(x+9,17,2.5,68,rail)
    }
    rect(w/2-3,0,6,h,'#0b1118')
    rect(w/2-2,0,1,h,'#53646b')
    rect(4,100,w-8,2,'#d89e42')
  })
  for(const [i,key] of ['taxiDriver','taxiPassenger'].entries()){
    pane(key,i+3,(w,h)=>{
      rect(0,0,w,9,dark)
      rect(120,6,10,h,'#233441')
      rect(0,h-12,w,13,dark)
      seat(179,27,32,'#354354')
      seat(105,20,28,'#2d3e4c')
      silhouette(86,28,.98,i?'#394758':'#213247')
      line(78,47,49,49,7,'#283a4c')
      line(45,39,54,55,3,'#132230')
      if(i)seat(87,21,29,'#1e303f')
      line(226,0,196,62,3,'#405362')
    })
  }
  for(const [i,key] of ['taxiFront','taxiRear'].entries()){
    pane(key,i+5,(w,h)=>{
      rect(0,0,w,7,dark)
      for(const x of [31,143])seat(x,i?25:17,42,'#253747')
      if(!i){
        silhouette(161,26,1.07,'#233443',true)
        ctx.strokeStyle='#12202b';ctx.lineWidth=3.2
        ctx.beginPath();ctx.arc(161,57,15,0,tau);ctx.stroke()
        rect(w/2-13,9,26,7,'#132531')
      }else{
        seat(94,37,31,'#354858')
      }
      rect(0,h-10,w,10,'#132534')
    })
  }
  // Separate LED fields for the route number and Korean destination.
  const [x,y,w,h]=prints.route
  rect(x,y,w,h,'#090f14')
  ctx.font='bold 72px "Malgun Gothic", sans-serif'
  ctx.fillStyle='#ffbd46'
  ctx.fillText('420',x+83,y+53,146)
  ctx.fillStyle='#8bff9b'
  ctx.fillText('강남역  ▶  역삼역',x+423,y+53,520)
  for(let i=3;i<h;i+=4)rect(x,y+i,w,1,'rgba(2,7,14,.4)')
  for(let i=3;i<w;i+=4)rect(x+i,y,1,h,'rgba(2,7,14,.24)')
}

class Model {
  position = []
  color = []
  uv = []
  finish = []
  joint = []
  indices = []
  pivot = still
  vertex(p,m,uv) {
    const i = this.position.length/3
    this.position.push(...p)
    if (!colors.has(m[0])) colors.set(m[0],new THREE.Color(m[0]).toArray())
    this.color.push(...colors.get(m[0]))
    this.finish.push(m[1],m[2],m[3]||0,m[4]||0)
    this.joint.push(...this.pivot)
    this.uv.push(...(uv||[0.41,0.44]))
    return i
  }
  quad(a,b,c,d,m,key) {
    let uv = []
    if (key) {
      const [x,y,w,h] = prints[key]
      const l=(x+2)/1024, r=(x+w-2)/1024, top=1-(y+2)/512, bottom=1-(y+h-2)/512
      uv = [[l,top],[r,top],[r,bottom],[l,bottom]]
    }
    const i = this.vertex(a,m,uv[0])
    this.vertex(b,m,uv[1]); this.vertex(c,m,uv[2]); this.vertex(d,m,uv[3])
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Rectangular parametric grid, with vertex normals shared across curved faces.
  grid(rows,m) {
    const w=rows[0].length
    for (let r=0;r<rows.length;r++) for(let c=0;c<w;c++) {
      const i=this.vertex(rows[r][c],m)
      if (c&&r) this.indices.push(i-w-1,i-w,i, i-w-1,i,i-1)
    }
  }
  box(x,y,z,w,h,d,m) {
    const p = (a,b,c) => [x+a*w/2,y+b*h/2,z+c*d/2]
    for (const s of [-1,1]) {
      this.quad(p(-1,1,s),p(1,1,s),p(1,-1,s),p(-1,-1,s),m)
      this.quad(p(s,1,-1),p(s,1,1),p(s,-1,1),p(s,-1,-1),m)
      this.quad(p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),m)
    }
  }
  bar(a,b,thickness,m) {
    const p=vec(a), q=vec(b), dir=q.clone().sub(p).normalize()
    const up=abs(dir.y)>0.98 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0)
    const l=dir.clone().cross(up).setLength(thickness/2)
    const v=dir.clone().cross(l).setLength(thickness/2)
    const corners = t => [-1,1].flatMap(i=>[i,-i].map(j=>t.clone().addScaledVector(l,i).addScaledVector(v,j).toArray()))
    const c=corners(p), d=corners(q)
    for (let i=0;i<4;i++) this.quad(c[i],c[(i+1)%4],d[(i+1)%4],d[i],m)
  }
  line(pts,w,m) {
    for(let i=1;i<pts.length;i++) this.bar(pts[i-1],pts[i],w,m)
  }
  endLabel(x,y,z,w,h,m,key) {
    const a = Math.sign(z)*w/2
    this.quad([x-a,y+h/2,z],[x+a,y+h/2,z],[x+a,y-h/2,z],[x-a,y-h/2,z],m,key)
  }
  sideLabel(x,y,z,w,h,m,key) {
    const a = Math.sign(x)*w/2
    this.quad([x,y+h/2,z+a],[x,y+h/2,z-a],[x,y-h/2,z-a],[x,y-h/2,z+a],m,key)
  }
  build() {
    const geo=new THREE.BufferGeometry()
    for (const [name,size] of [['position',3],['color',3],['uv',2],['finish',4],['joint',4]]) {
      geo.setAttribute(name,new THREE.Float32BufferAttribute(this[name],size))
    }
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

// The same transform drives the color and shadow passes. A walker supplies
// thigh, knee, ankle and arm angles once per frame for each side.
const articulation = /* glsl */ `
  attribute vec4 joint;
  uniform vec4 motion;
  uniform vec4 gaitLeft;
  uniform vec4 gaitRight;
  mat2 turnPart(float t) {
    float c=cos(t), s=sin(t);
    return mat2(c,s,-s,c);
  }
  void animatePart(inout vec3 p, inout vec3 n) {
    if (joint.w == 0.0) return;
    p -= joint.xyz;
    float angle = motion.x;
    if (joint.w >= 3.0) {
      vec4 pose = joint.x < 0.0 ? gaitLeft : gaitRight;
      if (joint.w == 3.0) {
        float h = p.y + joint.y;
        angle = pose.x * (1.0-smoothstep(0.805,0.942,h));
        if (h < 0.189) {
          mat2 ankle = turnPart(pose.z*(1.0-smoothstep(0.145,0.189,h)));
          p.y += 0.804;
          p.yz = ankle*p.yz;
          p.y -= 0.804;
          n.yz = ankle*n.yz;
        }
        if (h < 0.54) {
          mat2 bend = turnPart(pose.y*(1.0-smoothstep(0.421,0.54,h)));
          p.y += 0.414;
          p.yz = bend*p.yz;
          p.y -= 0.414;
          n.yz = bend*n.yz;
        }
      } else {
        // Rotate elbows about the forearm crease and feather the caps of
        // both sleeves into the shoulder before applying the torso twist.
        if (joint.w < 7.0) {
          bool bag = joint.w == 5.0;
          bool phone = joint.w == 6.0;
          float upper = bag ? pose.w*0.29-0.097 : (phone ? 0.224+0.116*motion.w+pose.w*0.09 : pose.w-0.163);
          float shoulder = 1.0-smoothstep(-0.093,0.042,p.y);
          // Measure along the unbent sleeve. In a raised arm, world height
          // would mistake the wrist for the elbow and splay the fingers.
          float reach = phone ? smoothstep(0.289,0.577,-p.y) : smoothstep(0.237,0.604,-p.y);
          if (p.y < -0.245) {
            float lower = phone ? 1.46+0.052*motion.w : (bag ? 0.135 : 0.318+0.077*motion.y+0.445*pose.w);
            mat2 elbow = turnPart(lower*(1.0-smoothstep(-0.344,-0.245,p.y)));
            p.y += 0.294;
            p.yz = elbow*p.yz;
            p.y -= 0.294;
            n.yz = elbow*n.yz;
          }
          mat2 swing = turnPart(upper*shoulder);
          p.yz = swing*p.yz;
          n.yz = swing*n.yz;
          // Let the elbow clear the ribs, bringing the hand back in on
          // the forward swing. Keep carried bags outside the thigh.
          float inward = phone ? 0.113 : (bag ? -0.004 : 0.018+0.106*pose.w);
          p.x += sign(joint.x) * (0.012*shoulder - reach*inward);
        } else if (joint.w >= 8.0) {
          bool reading = joint.w == 9.0;
          mat2 nod = turnPart(motion.x);
          mat2 glance = turnPart(reading ? 0.212*motion.w-0.58*motion.z : motion.w-motion.z);
          p.yz = nod*p.yz;
          n.yz = nod*n.yz;
          p.xz = glance*p.xz;
          n.xz = glance*n.xz;
        }
        p += joint.xyz;
        // A coat drapes over the advancing thigh. Flex the hem with the
        // stride, tapering the motion to zero at the hips. Also used by
        // the depth pass, so the silhouette and shadow stay together.
        if (joint.w == 7.0 && p.y < 0.895) {
          float stepAngle = mix(gaitLeft.x, gaitRight.x, smoothstep(-0.073,0.073,p.x));
          float slope = stepAngle * 1.1;
          p.z -= (0.895-p.y) * slope;
          n.y += slope * n.z;
        }
        float weight = joint.w==7.0 ? smoothstep(0.876,1.265,p.y) : 1.0;
        mat2 lean = turnPart(-0.052*motion.y*weight);
        p.y -= 0.895;
        p.yz = lean*p.yz;
        n.yz = lean*n.yz;
        // The leading shoulder dips just before the weight transfer.
        // At this small angle (< 1.3 degrees) use a first-order rotation.
        float bank = 0.025*(gaitLeft.w-gaitRight.w)*weight;
        p.xy += bank*vec2(-p.y,p.x);
        n.xy += bank*vec2(-n.y,n.x);
        p.y += 0.895;
        mat2 twist = turnPart(motion.z*weight);
        p.xz = twist*p.xz;
        n.xz = twist*n.xz;
        return;
      }
    }
    mat2 spin = turnPart(angle);
    p.yz = spin*p.yz;
    n.yz = spin*n.yz;
    if (joint.w == 1.0) {
      mat2 steer = turnPart(-motion.y);
      p.xz = steer*p.xz;
      n.xz = steer*n.xz;
    }
    p += joint.xyz;
  }
`
function configureShader(shader, motion, depthOnly=false) {
  shader.uniforms.motion = {value: motion}
  shader.uniforms.gaitLeft = {value:motion.left||motion}
  shader.uniforms.gaitRight = {value:motion.right||motion}
  // The joint transform produces the position and normal together. The
  // standard shader can reuse that position; the depth pass has no normal
  // stage without displacement mapping, so it poses just the position here.
  shader.vertexShader = articulation + (depthOnly
    ? shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vec3 partNormal = normal; animatePart(transformed,partNormal);')
    : shader.vertexShader.replace('#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\n vec3 partPosition = position; animatePart(partPosition,objectNormal);')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed = partPosition;'))
}

function bodyMesh(key,create,color,motion) {
  if (!cache.has(key)) cache.set(key,create())
  const material = new THREE.MeshStandardMaterial({
    map:key==='walker'?skinAtlas():getAtlas(),vertexColors:true,side:THREE.DoubleSide
  })
  material.userData.paintColor=new THREE.Color(color)
  material.customProgramCacheKey=()=>key==='walker'?'street-person':'traffic'
  material.onBeforeCompile = shader => {
    configureShader(shader,motion)
    shader.uniforms.paintColor={value:material.userData.paintColor}
    shader.vertexShader = `
      attribute vec4 finish;
      varying vec3 surfaceFinish;
      uniform vec3 paintColor;
    ` + shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vColor.rgb *= mix(vec3(1.0),paintColor,finish.w);
      surfaceFinish = finish.xyz;
      if (finish.z == -1.0) {
        surfaceFinish.z=0.66+motion.w*1.25+motion.z*4.1;
        vColor.rgb+=vec3(0.,.016,.005)*motion.z;
      }
      if (finish.z == -2.0) surfaceFinish.z=0.91+motion.w*5.62;
      if (finish.z == -3.0) surfaceFinish.z=0.11+motion.w*1.46+motion.z*2.45;
      if (finish.z == -4.0) surfaceFinish.z=0.19+motion.w*0.53;
      if (finish.z == -5.0) {
        surfaceFinish.z=motion.z*5.4;
        vColor.rgb*=.066+.934*motion.z;
      }
    `)
    shader.fragmentShader = 'varying vec3 surfaceFinish;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = surfaceFinish.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = surfaceFinish.y;')
      .replace('#include <emissivemap_fragment>',key==='walker'?'':'totalEmissiveRadiance += diffuseColor.rgb*surfaceFinish.z;')
    if(key==='walker'){
      // Bind the weave to the rest pose so the fibres follow the wearer.
      shader.vertexShader='varying vec3 garment;\n'+shader.vertexShader
        .replace('#include <uv_vertex>',`
          #include <uv_vertex>
          garment=vec3(vec2(position.x+position.z*.78,position.y)*328.,0.);
          if(uv.x<0.){
            garment=vec3(uv,1.);
            vMapUv=vec2(.41,.44);
          }
        `)
      shader.fragmentShader='varying vec3 garment;\n'+shader.fragmentShader
        .replace('#include <map_fragment>','')
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 face=texture2D(map,vMapUv).rgb*vec3(.92,.86,.84);
          // Preserve the colour of the temples and the shade below the
          // fringe as the atlas takes over from the untextured skin.
          vec3 complexion=vec3(.655)+diffuseColor.rgb*vec3(.51,.88,1.19);
          diffuseColor.rgb=mix(diffuseColor.rgb,face*complexion,surfaceFinish.z);
          // Untextured hair reuses the weave and its distance filter. The
          // two frequencies follow each lock's existing surface coordinates.
          vec2 pattern = garment.xy;
          float closeUp = 1.0-smoothstep(.35,2.55,length(fwidth(pattern)));
          float fabric = smoothstep(.74,.82,surfaceFinish.x);
          float thread = cos((pattern.x+pattern.y*.42)*3.14);
          float crossThread = cos(pattern.y*3.14);
          diffuseColor.rgb *= 1.0+thread*mix(.084*fabric*crossThread,.24+.16*crossThread,garment.z)*closeUp;
        `)
    }
  }
  const mesh = new THREE.Mesh(cache.get(key),material)
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, side:THREE.DoubleSide})
  mesh.customDepthMaterial.onBeforeCompile = shader => configureShader(shader,motion,true)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

let shadowMaterial
const shadowPlane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
function contactShadow(w,d) {
  if (!shadowMaterial) {
    const width=64
    const pixels=new Uint8Array(width*width*4)
    for(let i=0;i<width*width;i++) {
      const x=abs((i%width+0.5)*2/width-1)
      const z=abs((Math.floor(i/width)+0.5)*2/width-1)
      const r=(x**4+z**4)**0.25
      pixels[i*4+3]=Math.round(175*(1-THREE.MathUtils.smoothstep(r,0.40,1)))
    }
    const map = new THREE.DataTexture(pixels,width,width)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true
    shadowMaterial = new THREE.MeshBasicMaterial({
      map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
    })
  }
  const plane=new THREE.Mesh(shadowPlane,shadowMaterial)
  plane.scale.set(w,1,d)
  plane.position.y=0.021
  return plane
}

function wheel(g,x,z,r,half,front,detail) {
  const s=Math.sign(x), count=detail?32:16
  g.pivot=[x,r,z,front?1:2]
  const pt=(f,rad,t)=>[x+s*half*f,r+r*rad*cos(t),z+r*rad*sin(t)]
  function lathe(profile,m) {
    g.grid(profile.map(([f,rad])=>Array.from({length:count+1},(_,i)=>pt(f,rad,i*tau/count))),m)
  }
  lathe([[-1,.66],[-1,.9],[-.77,1],[.77,1],[1,.9],[1,.73]],rubber)
  lathe([[.98,.74],[1.02,.70],[1.02,.64],[.93,.625]],alloy)
  lathe([[.93,.626],[.5,.626],[.5,.001]],steel)
  if (detail) {
    lathe([[.71,.53],[.71,.15]],alloy)
    lathe([[1.001,.855],[1.001,.842]],black)
    for (const a of [-.51,0,.55]) lathe([[a-.055,1.001],[a+.055,1.001]],seam)
    for (let i=0;i<32;i++) {
      const t=tau*i/32
      g.quad(pt(.8,1.002,t),pt(-.8,1.002,t+.07),pt(-.8,1.002,t+.095),pt(.8,1.002,t+.025),black)
    }
    g.box(x+s*half*.78,r,z+(front?1:-1)*r*.37,.018,r*.44,r*.13,[0xd72017,.32,.18])
  }
  const spokes = detail ? 5 : 7
  for(let i=0;i<spokes;i++) {
    const t=tau*i/spokes
    for(const k of (detail?[-1,1]:[1])) {
      const a=pt(.995,.11,t-.17), b=pt(.995,.11,t+.17)
      const c=pt(1,.644,t+.2*k+.065), d=pt(1,.644,t+.2*k-.065)
      g.quad(a,b,c,d,detail?steel:alloy)
      if(detail) g.quad(a,mix(a,b,.62),mix(d,c,.5),d,chrome)
    }
  }
  lathe([[1.04,.145],[1.05,.001]],alloy)
  g.pivot=still
}

function frame(g,tx,ty,tz,sz,key) {
  g.box(tx,ty,tz,.55*sz,.132*sz,.035,black)
  g.endLabel(tx,ty,tz+Math.sign(tz)*.019,.52*sz,.112*sz,plate,key)
}

// Stations along the rear perimeter, from the license plate to the wheel
// arch. Lights and trim follow the same curve as the sheet metal.
function fastbackTail(g,profile) {
  const z0=1.97, [width,height]=profile(z0)
  const perimeter=[
    [0,2.332],[.176,2.331],[.325,2.324],[.465,2.312],[.586,2.296],[.699,2.271],
    [.789,2.239],[.858,2.199],[.907,2.154],[.94,2.099],[.957,2.035],[width,z0]
  ]
  const graphite=[0x424750,.26,.63], bright=[0xff4850,.2,.1,-1]
  const cross=[[0,height+.036],[width*.58,height+.009],[width*.69,height-.004],
    [width*.83,height+.015],[width*.956,height-.004],[width-.007,height-.048],[width,height-.09]]
  for(const side of [-1,1]) {
    function pt(t,y,d=0) {
      const i=Math.min(10,Math.floor(t))
      const [x,z]=mix(perimeter[i],perimeter[i+1],t-i)
      const k=THREE.MathUtils.smoothstep(t,5,11)
      const waist=THREE.MathUtils.smoothstep(.89-y,0,.58)
      const lip=THREE.MathUtils.smoothstep(.55-y,.06,.29)
      const tuck=THREE.MathUtils.smoothstep(.55-y,0,.22)*THREE.MathUtils.smoothstep(t,4.1,8.9)
      return [side*(x-.022*k*waist-.032*lip*Math.min(t/4,1)+d*k*(1-k)-.085*tuck),
        y+.085*tuck,z+d*(1-k)-.033*tuck*(1-k)]
    }
    const row=(y,d)=>perimeter.map((_,t)=>pt(t,y,d))
    const front=perimeter.map(([x],i)=>{
      if (i===10) return [side*(width-.007),height-.048,z0]
      if (i===11) return [side*width,height-.09,z0]
      const j=cross.findIndex(([w])=>w>=x)
      if(!j) return [0,cross[0][1],z0]
      const [w0,h0]=cross[j-1], [w1,h1]=cross[j]
      return [side*x,lerp(h0,h1,(x-w0)/(w1-w0)),z0]
    })
    // Roll the rear deck into the light shelf. A second convex contour
    // wraps around the air intakes below the recessed number plate.
    const deck=[front]
    for(const [v,y] of [[.37,1.036],[.68,1.047],[.835,1.04],[.94,1.017],[1,.98]]) {
      deck.push(front.map((p,i)=>{
        const q=mix(p,pt(i,.965,.013),v)
        q[1]=lerp(y-.039*(i/11)**1.4,p[1],THREE.MathUtils.smoothstep(i,7,11))
        return q
      }))
    }
    deck.push(row(.943,.021),row(.919,.021),row(.899,.014),row(.774,.002),
      row(.748,-.004),row(.703,-.024),row(.615,-.041),row(.583,-.038),
      row(.55,-.027),row(.526,-.002),row(.498,.026),row(.469,.046),row(.444,.047),
      row(.4,.032),row(.365,.001),perimeter.map((_,i)=>pt(i,.306+.034*THREE.MathUtils.smoothstep(i,4,11),-.078)))
    g.grid(deck,paint)
    const bottom=deck.at(-1)
    g.grid([bottom,bottom.map(([x,y,z])=>[x*.76,y-.039,z-.204])],black)
    // Narrow piano-black spoiler integrated into the raised trunk lid.
    const blade=[[0,1.069,2.289],[.32,1.062,2.28],[.578,1.056,2.247],
      [.728,1.057,2.205],[.793,1.05,2.171],[.835,1.031,2.122]]
    g.grid([[-.047,-.015],[-.015,.008],[0,0],[-.013,-.073],[-.057,-.116]]
      .map(([dy,dz])=>blade.map(([x,y,z])=>[side*x,y+dy,z+dz])),gloss)
    // Parametric strips keep the LED lenses flush around both corners.
    function strip(outline,finish) {
      g.grid([1,-1].map(sign=>outline.map(([t,y,w,d])=>pt(t,y+sign*w/2,d))),finish)
    }
    strip([[0,.833,.159,.028],[2,.834,.162,.028],[4,.843,.162,.028],
      [5,.855,.165,.028],[6,.869,.155,.028],[7,.877,.129,.028],
      [8,.875,.098,.028],[9,.86,.057,.036],[9.7,.857,.003,.048]],gloss)
    const light=[[0,.866,.021,.041],[2,.87,.024,.041],[4,.881,.028,.041],
      [5,.891,.031,.041],[6,.901,.032,.041],[7,.91,.028,.042],
      [8,.898,.023,.043],[9,.869,.017,.049],[9.55,.858,.002,.058]]
    strip(light.map(([t,y,w,d])=>[t,y,w*1.76,d-.007]),lens)
    strip(light,brake)
    strip(light.map(([t,y,w,d])=>[t,y+.003,w*.25,d+.003]),bright)
    const lower=[[2.32,.789,.002,.038],[3.01,.797,.024,.039],[4,.805,.028,.039],
      [5,.818,.028,.039],[5.52,.831,.027,.04],[6.5,.897,.018,.042]]
    strip(lower.map(([t,y,w,d])=>[t,y,w*1.8,d-.005]),lens)
    strip(lower,brake)
    for(let i=0;i<5;i++) {
      const t=6.02+i*.32
      strip([[t,.842,.031,.046],[t+.18,.85,.034,.046]],lens)
    }
    g.line([pt(0,.558,-.026),pt(2,.563,-.022),pt(3,.578,-.026),pt(4,.602,-.023),
      pt(4.5,.657,-.014),pt(5,.766,.016)],.008,seam)
    strip([[4.98,.684,.006,-.003],[5.34,.63,.024,-.008],
      [5.84,.586,.054,-.02],[6.58,.567,.078,-.005],[7.25,.599,.146,-.001],
      [7.45,.635,.156,.001],[7.6,.658,.095,.001]],gloss)
    // Reflector blades set into the bumper shoulders.
    strip([[4.8,.469,.012,.061],[5.1,.473,.047,.061],[6,.483,.047,.061],
      [7,.502,.039,.061],[7.6,.519,.001,.061]],black)
    strip([[5.07,.475,.015,.066],[6,.486,.019,.066],[7.35,.511,.004,.066]],lens)
    const lipEdge=[[0,.427],[2,.427],[3.12,.416],[4.7,.433],[5.86,.446],[6.54,.427],[7.7,.368]]
    const valance=lipEdge.map(([t,y])=>pt(t,y,.055))
    const sill=[[0,.219,2.284],[.32,.214,2.273],[.475,.228,2.265],
      [.587,.246,2.249],[.678,.258,2.221],[.742,.326,2.188],[.787,.431,2.106]]
      .map(([x,y,z])=>[x*side,y,z])
    g.grid([valance,valance.map((v,i)=>mix(v,sill[i],.63)),sill],gloss)
    g.line(valance,.015,graphite)
    g.grid([sill,sill.map(([x,y,z])=>[x*.99,y-.031,z-.005]),
      sill.map(([x,y,z])=>[x*.97,y-.048,z-.174])],graphite)
    for(let i=0;i<3;i++) {
      const x=side*(.077+.139*i)
      g.grid([-.011,.011].map(dx=>[[x+dx,.399,2.393],[x+dx,.255,2.368],
        [x+dx,.156,2.325],[x+dx,.198,2.071],[x+dx,.306,2.142]]),graphite)
    }
    // Two pairs of rolled exhaust tips with recessed dark bores.
    for(const cx of [.488,.648]) {
      const z0=cx>.6?2.319:2.364
      const ring=(r,d)=>Array.from({length:21},(_,i)=>{
        const a=tau*i/20
        return [side*(cx+.073*r*cos(a)),.331+.065*r*sin(a),z0+d-.015*r*cos(a)]
      })
      g.grid([ring(.95,-.094),ring(1,.008),ring(.95,.021),ring(.8,.022),ring(.76,.018)],chrome)
      g.grid([ring(.76,.018),ring(.725,-.009),ring(.001,-.011)],seam)
    }
  }
  g.endLabel(0,.81,2.37,.36,.068,decal,'badge')
  frame(g,0,.65,2.319,1,'plate')
  g.box(0,.731,2.335,.564,.014,.028,gloss)
  for(const s of [-1,1]) g.box(s*.19,.722,2.345,.048,.004,.009,plate)
}

// Use the canopy's actual vertices. From the front, local -X appears at
// the right of the glass. From either side the driver sits at negative Z.
// Project by height instead of stretching a seat into each sloped pillar.
function taxiPanel(g,rows,key,end=0){
  const [x,y,w,h]=prints[key]
  const start=rows[0][0][2],length=rows.at(-1)[0][2]-start
  let index=g.uv.length
  g.grid(rows,[0xe1ecf5,.143,.32,.092])
  for(const row of rows)for(const [px,py,pz] of row){
    const along=(pz-start)/length
    const u=end?.5+.5*end*px/abs(row[0][0]):along
    const v=end?(end<0?1-along:along):min(1,max(0,(1.449-py)/.553))
    g.uv[index++]=(x+2+(w-4)*u)/1024
    g.uv[index++]=1-(y+2+(h-4)*v)/512
  }
}

function carBody(sport,taxi) {
  const g=new Model()
  const r=sport?.362:.347, axle=1.403
  const scale=sport?1:.968
  const outline=[
    [-2.34,.762,.676],[-2.315,.815,.706],[-2.22,.882,.749],[-1.87,.947,.809],
    [-1.46,.965,.877],[-.96,.922,.888],[-.41,.913,.891],[.65,.92,.918],
    [1.31,.976,.976],[1.64,.978,1.004],[2.06,.957,1.015],[2.23,.91,1.022],
    [2.292,.846,1.012],[2.31,.803,1.002]
  ]
  const profile = z => {
    const i=max(1,outline.findIndex(row=>row[0]>=z))
    const [z0,w0,h0]=outline[i-1], [z1,w1,h1]=outline[i]
    const t=(z-z0)/(z1-z0)
    return [lerp(w0,w1,t)*scale, lerp(h0,h1,t)+(sport?0:.03)]
  }
  const zValues=outline.map(row=>row[0])
  const cut=r+.041
  for(const dir of [-1,1]) for(let i=0;i<=12;i++) zValues.push(dir*axle+cut*cos(i*Math.PI/12))
  if (sport) zValues.push(1.872,1.97)
  zValues.sort((a,b)=>a-b)
  for(const s of [-1,1]) {
    const sides=[], lip=[], upper=[], inner=[]
    for(const z of zValues) {
      if(sport && z>1.97) continue
      const [w,h]=profile(z)
      const near=abs(abs(z)-axle)
      const inside=near<cut+.0001
      const tail=sport && z>axle+cut
      const rearCut=THREE.MathUtils.smoothstep(z,1.806,1.97)
      const base=inside?r+sqrt(max(0,cut**2-near**2)):tail?.362+.063*rearCut:.147
      const edge=inside?w+.004:tail?w-.126*rearCut:w-.046
      sides.push([[s*edge,base,z],[s*(w-.016),lerp(base,h,.44),z],[s*w,h-.09,z]])
      lip.push([[s*edge,base,z],[s*(edge-.235),base,z]])
      upper.push([[s*w,h-.09,z],[s*(w-.007),h-.048,z],[s*w*.956,h-.004,z],
        [s*w*.83,h+.015,z],[s*w*.69,h-.004,z],[s*w*.58,h+.009,z],[0,h+.036,z]])
      inner.push([[s*(edge-.235),base,z],[s*(edge-.235),tail?.337:.15,z]])
    }
    g.grid(sides,paint); g.grid(lip,black); g.grid(inner,seam); g.grid(upper,paint)
    for(const dir of [-1,1]) {
      const arc=[]
      for(let i=0;i<=12;i++) {
        const a=i*Math.PI/12, z=dir*axle+cut*cos(a)
        const [w]=profile(z)
        arc.push([s*(w+.004),r+cut*sin(a),z])
      }
      g.line(arc,.014,black)
      wheel(g,s*(sport?(dir>0?.826:.822):.787),dir*axle,r,sport?(dir>0?.141:.122):.113,dir<0,sport)
    }
    const offset=(z,h,dx=0)=>[s*(profile(z)[0]+dx),h,z]
    g.line([offset(-.98,.149,-.033),offset(-.77,.126),offset(.79,.126),offset(.99,.165,-.023)],.058,gloss)
    g.line([offset(-.96,.184,-.022),offset(.61,.188),offset(.94,.223)],.02,alloy)
    for(const z of [-.915,.216,.955]) {
      const top=profile(z)[1]
      g.line([offset(z,.18,-.036),offset(z,.43,-.011),offset(z,top-.104,.002),offset(z-.02,top-.017,-.022)],.008,seam)
    }
    for(const z of [.065,.802]) {
      const y=profile(z)[1]-.13
      g.box(s*(profile(z)[0]-.002),y,z,.016,.036,.163,black)
      g.box(s*(profile(z)[0]+.008),y+.008,z,.015,.017,.135,sport?paint:chrome)
    }
    if(taxi) {
      // Fit the door print to the actual shoulder crease on each side.
      const panel=(z,y)=>{
        const [w,h]=profile(z),k=.147+.44*(h-.147)
        const inset=y<k?lerp(.046,.016,(y-.147)/(k-.147)):lerp(.016,0,(y-k)/(h-.09-k))
        return [s*(w-inset+.005),y,z]
      }
      const a=-.338+s*.295,b=-.338-s*.295
      g.quad(panel(a,.65),panel(b,.65),panel(b,.509),panel(a,.509),decal,'cab')
      for(const [left,right] of [[-.855,.194],[.232,.884]]){
        g.quad(panel(left,.313),panel(right,.335),panel(right-.035,.302),
          panel(left,.281),[0x96431e,.32,.24])
        g.quad(panel(left+.025,.338),panel(right,.360),panel(right,.345),
          panel(left+.025,.323),[0xffdb99,.31,.24])
      }
    }
    if(sport) {
      g.line([offset(-.92,.69,.003),offset(-.81,.643,.002),offset(-.64,.68,.002)],.034,gloss)
      g.line([offset(-.91,.699,.014),offset(-.815,.656,.011)],.009,chrome)
    }
  }
  g.box(0,.171,sport?-.31:0,1.23,.078,sport?3.78:4.38,black)

  // A trapezoidal glass canopy with a separate sloping liftback and roof.
  const high=sport?1.397:1.49
  const cage=[
    [-1.104,.777,.891],[-.99,.774,.971],[-.516,.715,high-.146],
    [-.27,.678,high-.04],[-.115,.669,high-.011],[.161,.661,high],
    [.526,.67,high-.011],[.703,.68,high-.041],
    [1.005,.718,sport?1.27:1.343],[1.44,.768,sport?1.115:1.137],[1.675,.775,1.018]
  ]
  const cap=(row,f)=>[row[1]*f,row[2]-.046*f*f,row[0]]
  const belt=(row,s)=>[s*(profile(row[0])[0]*.876),profile(row[0])[1]+.002,row[0]]
  const top=(row,s)=>cap(row,s)
  for (const [a,b,finish] of [[0,3,glass],[3,7,paint],[7,10,glass]]) {
    const rows=cage.slice(a,b+1).map(row=>[-1,-.84,-.48,0,.48,.84,1].map(f=>cap(row,f)))
    if(taxi&&finish===glass)taxiPanel(g,rows,a?'taxiRear':'taxiFront',a?1:-1)
    else g.grid(rows,finish)
  }
  for(const s of [-1,1]) {
    const windows=cage.map(row=>[top(row,s),belt(row,s)])
    if(taxi)taxiPanel(g,windows,s<0?'taxiDriver':'taxiPassenger')
    else g.grid(windows,glass)
    const edge=cage.map(row=>top(row,s))
    g.line(edge.slice(0,4),.051,paint)
    g.line(edge.slice(3),.049,paint)
    g.line(cage.map(row=>belt(row,s)),.024,gloss)
    g.line(cage.slice(1,9).map(row=>{const a=belt(row,s); a[0]+=s*.009; return a}),.009,chrome)
    const sidePoint=(i,f)=>mix(top(cage[i],s),belt(cage[i],s),f)
    g.grid(cage.slice(7,11).map((row,j)=>[top(row,s),sidePoint(j+7,[.02,.17,.92,1][j])]),paint)
    g.bar(sidePoint(5,0),sidePoint(5,1),.055,black)
    g.bar(sidePoint(8,.12),sidePoint(8,1),.026,black)
    g.bar(sidePoint(2,.78),[s*.92,1.008,-.711],.042,gloss)
    g.box(s*.979,1.027,-.708,.203,.069,.128,gloss)
    g.box(s*.982,1.061,-.709,.178,.038,.116,paint)
    g.box(s*.98,1.03,-.64,.139,.047,.006,alloy)
    g.box(s*1.081,1.027,-.722,.007,.013,.063,headlamp)
    // Close the hood and trunk where their curved panels meet the flat bumpers.
    for(const z of (sport?[-2.34]:[-2.34,2.31])) {
      const [w,h]=profile(z)
      const edge=[[s*w,h-.09,z],[s*(w-.007),h-.048,z],[s*w*.956,h-.004,z],
        [s*w*.83,h+.015,z],[s*w*.69,h-.004,z],[s*w*.58,h+.009,z],[0,h+.036,z]]
      g.grid([edge,edge.map(([x])=>[x,z>0?.91:.58,z])],paint)
    }
  }
  for(const z of [-1.026,1.65]) {
    g.line([[-.78,profile(z)[1]+.005,z],[0,profile(z)[1]+.04,z],[.78,profile(z)[1]+.005,z]],.011,black)
  }
  if (sport) {
    g.grid(cage.slice(4,7).map(row=>[-.85,-.42,0,.42,.85].map(f=>{
      const p=cap(row,f); p[1]+=.004; return p
    })),gloss)
    g.bar([0,high-.024,.545],[0,high+.052,.71],.033,paint)
    for(let i=0;i<4;i++) {
      const row=mix(cage[8],cage[9],i*.27)
      g.line([-.88,-.43,0,.43,.88].map(f=>{const p=cap(row,f); p[1]+=.004; return p}),.0025,steel)
    }
    g.line([[-.228,high-.05,.754],[0,high-.046,.754],[.228,high-.05,.754]],.019,stopLight)
  }
  if(taxi) {
    // Tapered roof light on a low mounting shoe. The smaller end lenses
    // remain readable from the pavement as the taxi passes broadside.
    g.box(0,high+.007,0,.464,.032,.223,gloss)
    const lower=(x,z)=>[x*.213,high+.023,z*.102]
    const upper=(x,z)=>[x*.17,high+.1305,z*.073]
    for(const s of [-1,1]){
      g.quad(upper(-s,s),upper(s,s),lower(s,s),lower(-s,s),headlamp,'lamp')
      g.quad(upper(s,s),upper(s,-s),lower(s,-s),lower(s,s),headlamp,'taxiSide')
    }
    g.quad(upper(-1,-1),upper(1,-1),upper(1,1),upper(-1,1),[0xfff2ce,.37,.08,.19])
    // The passenger side is +X and traffic moves down local -Z.
    const windshield=(x,t)=>{
      const [z,w,y]=mix(cage[1],cage[2],t)
      return [x*w,y-.046*x*x+.006,z-.008]
    }
    g.quad(windshield(.76,.45),windshield(.391,.45),windshield(.391,.192),
      windshield(.76,.192),[0xffffff,.23,.12,1.85],'vacant')
    const rear=(row,f)=>{const p=cap(row,f);p[1]+=.003;return p}
    const light=mix(cage[7],cage[8],.16)
    g.bar(rear(light,-.29),rear(light,.29),.013,stopLight)
    for(const t of [.18,.38,.58,.78]){
      g.grid([t,t+.007].map(k=>[-.84,-.48,0,.48,.84].map(f=>rear(mix(cage[8],cage[9],k),f))),steel)
    }
  }

  if(sport) fastbackTail(g,profile)
  else sedanTail(g,taxi)

  // Nose, layered air intakes and twin daytime running lights.
  g.box(0,.404,-2.321,1.539,.521,.043,paint)
  g.box(0,.355,-2.344,1.011,.315,.035,gloss)
  g.box(0,.147,-2.342,1.54,.048,.058,black)
  for(let i=0;i<5;i++) g.box(0,.236+.052*i,-2.366,1.016,.011,.012,steel)
  frame(g,0,.385,-2.369,.95,taxi?'taxi':'plate')
  for(const s of [-1,1]) {
    g.box(s*.652,.326,-2.345,.172,.22,.036,black)
    g.grid([
      [[s*.367,.626,-2.366],[s*.744,.653,-2.366],[s*.812,.665,-2.318],[s*.895,.692,-2.193]],
      [[s*.414,.503,-2.366],[s*.744,.539,-2.366],[s*.812,.551,-2.318],[s*.895,.665,-2.193]]
    ],gloss)
    for (let i=0;i<2;i++) {
      const y=.546+.05*i
      g.line([[s*.411,y,-2.373],[s*.742,y+.03,-2.373],[s*.821,y+.046,-2.321],[s*.891,y+.104,-2.203]],.015,headlamp)
    }
    g.line([[0,.634,-2.355],[s*.054,.654,-2.354]],.012,chrome)
  }
  return g.build()
}

function sedanTail(g,taxi) {
  g.box(0,.583,2.291,1.622,.85,.039,paint)
  g.box(0,.834,2.316,1.593,.145,.024,gloss)
  g.box(0,.635,2.315,.638,.183,.018,satin)
  g.box(0,.297,2.317,1.596,.256,.032,gloss)
  g.box(0,.156,2.32,1.592,.048,.078,black)
  g.box(0,.865,2.337,1.632,.034,.012,lens)
  g.box(0,.871,2.345,1.623,.014,.008,brake)
  g.endLabel(0,.804,2.339,.33,.066,decal,'badge')
  frame(g,0,.63,2.341,1,taxi?'taxi':'plate')
  for(const s of [-1,1]) {
    g.line([[s*.458,.802,2.342],[s*.738,.802,2.342],[s*.811,.871,2.342]],.03,brake)
    g.grid([
      [[s*.796,.897,2.33],[s*.868,.892,2.295],[s*.928,.887,2.227],[s*.968,.837,2.053]],
      [[s*.796,.78,2.33],[s*.868,.799,2.295],[s*.928,.807,2.227],[s*.968,.833,2.053]]
    ],lens)
    g.line([[s*.807,.87,2.344],[s*.876,.865,2.303],[s*.934,.85,2.229],[s*.97,.836,2.058]],.016,brake)
    g.line([[s*.722,.755,2.315],[s*.635,.568,2.313],[s*.52,.511,2.313],[0,.506,2.313]],.009,seam)
    g.box(s*.675,.394,2.338,.179,.024,.012,lens)
    g.box(s*.647,.264,2.345,.225,.089,.061,alloy)
    g.box(s*.647,.266,2.381,.196,.064,.019,seam)
  }
}

// Texture U increases from the nose to the rear on either side. Keep the
// seated figures facing the direction of travel while the signs read out.
const busBays=['busDriver','busEmpty','busSolo','busPair','busEmpty','busSolo','busEmpty','busPair']
const busGlass=[0xf5faff,.17,.21,.23]
const destination=[0xffffff,.3,0,1.28]
function cityBus() {
  const g = new Model()
  const white = [0xf0f4f9,.33,.16]
  const amber = [0xff8c28,.27,.12,.49]
  const marker = [0xfedc9b,.25,.06,.64]
  g.box(0,1.71,0,2.421,2.485,10.58,paint)
  g.box(0,2.933,0,2.318,.164,10.366,white)
  g.box(0,3.063,1.473,1.68,.177,4.73,alloy)
  g.box(0,1.94,0,2.448,1.363,10.601,gloss)
  g.box(0,.615,0,2.008,.858,10.596,black)
  g.box(0,1.012,0,2.435,.169,10.619,white)
  for(const s of [-1,1]) {
    for(let i=0;i<8;i++) {
      const z=1.3*i-4.55
      if(s>0 && (i===0||i===4)) {
        // Right-side boarding door at the nose, exit behind the front axle.
        g.box(1.221,1.37,z,.03,2.206,1.28,gloss)
        g.sideLabel(1.244,1.37,z,1.258,2.189,busGlass,'doors')
        g.sideLabel(1.25,1.409,z,.534,.154,decal,i===0?'board':'exit')
        g.sideLabel(1.246,.284,z,1.218,.077,rubber)
        g.sideLabel(1.25,.308,z,1.18,.018,amber)
      }else{
        g.sideLabel(1.231*s,1.914,z,-s*1.254,1.147,busGlass,busBays[i])
      }
    }
    g.sideLabel(1.227*s,1.012,-1.13,1.332,.346,decal,'bus')
    g.sideLabel(1.238*s,2.42,-2.6,2.54,.363,black)
    g.sideLabel(1.244*s,2.42,-2.6,2.427,.324,destination,'route')
    // The white belt widens behind the last wheel into a route panel.
    // Keep the numerals below the sill and above the ventilation slots.
    const xSide=1.216*s
    g.quad([xSide,1.219,3.973],[xSide,1.219,5.212],
      [xSide,1.094,5.212],[xSide,1.094,3.492],white)
    g.sideLabel(1.225*s,1.061,4.449,.715,.253,decal,'fleet')
    g.sideLabel(1.228*s,2.699,4.994,.144,.058,lens)
    g.sideLabel(1.228*s,2.699,-4.994,.144,.058,amber)
    g.sideLabel(1.222*s,2.674,0,10.41,.036,satin)
    g.box(s*1.192,.421,0,.079,.406,5.024,paint)
    g.box(s*1.192,.45,4.446,.079,.382,1.663,paint)
    g.box(s*1.192,.45,-4.364,.079,.382,1.83,paint)
    // Service hatch joints and waist rails are on the shell, behind the
    // door leaves. Low amber marker lamps repeat along the chassis.
    for(const z of [-4.94,-3.66,-2.32,-.32,.995,2.32,3.73,5.02]){
      g.sideLabel(s*1.236,.45,z,.013,.386,seam)
      g.sideLabel(s*1.216,.77,z,.013,.254,seam)
    }
    for(const z of [-3.744,-2.105,1.916,4.829]){
      g.sideLabel(s*1.237,.486,z,.177,.074,gloss)
      g.sideLabel(s*1.242,.486,z,.136,.044,amber)
    }
    for(const [z,w] of [[-4.381,1.756],[0,4.966],[4.455,1.593]]){
      g.sideLabel(s*1.236,.265,z,w,.061,rubber)
      g.sideLabel(s*1.235,.642,z,w,.023,satin)
    }
    for(let j=0;j<6;j++)g.sideLabel(s*1.222,.717+j*.034,4.423,1.095,.021,black)
    for (const z of [-3,3.046]) {
      // Arch trim and a recessed dark well follow the tyre circumference.
      const arch=[],well=[]
      for(let j=0;j<=10;j++){
        const a=j*Math.PI/10
        const p=(w,r)=>[s*w,.479+r*sin(a),z+r*cos(a)]
        arch.push([p(1.232,.518),p(1.226,.49)])
        well.push([p(1.222,.508),[s*1.222,.226,z+.508*cos(a)]])
      }
      g.grid(arch,rubber)
      g.grid(well,seam)
      wheel(g,s*1.074,z,.479,.167,z<0,false)
    }
    g.endLabel(0,1.864,s*5.308,2.304,1.165,busGlass,s<0?'windscreen':'busRear')
    g.box(0,2.617,s*5.322,2.27,.381,.025,black)
    g.endLabel(0,2.62,s*5.337,2.085,.324,destination,'route')
    g.box(0,.563,s*5.313,2.395,.479,.034,paint)
    frame(g,0,.581,s*5.351,1,'taxi')
    g.endLabel(0,.333,s*5.335,2.346,.062,black)
    g.endLabel(s*1.024,2.864,-5.303,.128,.041,marker)
    g.endLabel(s*1.024,2.864,5.303,.128,.041,lens)
    g.endLabel(s*.958,.637,-5.337,.413,.237,gloss)
    g.endLabel(s*.932,.658,-5.344,.288,.092,headlamp)
    g.endLabel(s*1.116,.658,-5.344,.059,.093,amber)
    g.endLabel(s*.957,.558,-5.345,.346,.016,chrome)
    g.endLabel(s*1.027,.772,5.339,.196,.596,gloss)
    g.endLabel(s*1.027,.95,5.345,.147,.171,brake)
    g.endLabel(s*1.027,.777,5.345,.147,.124,amber)
    g.endLabel(s*1.027,.665,5.345,.147,.065,white)
    g.endLabel(s*1.027,.561,5.345,.147,.082,lens)
    g.bar([s*1.082,2.765,-5.219],[s*1.39,2.428,-5.393],.057,gloss)
    g.box(s*1.391,2.237,-5.39,.128,.374,.147,black)
    g.endLabel(s*1.391,2.237,-5.314,.101,.32,alloy)
    // Parallel parked windscreen wipers with separate hinge and blade.
    const x=s*.528
    g.quad([x-.245,1.259,-5.329],[x-.214,1.259,-5.329],
      [x+.069,1.562,-5.329],[x+.04,1.562,-5.329],black)
    g.quad([x-.375,1.492,-5.334],[x+.461,1.663,-5.334],
      [x+.461,1.631,-5.334],[x-.375,1.46,-5.334],rubber)
  }
  g.endLabel(0,1.192,-5.322,2.278,.068,gloss)
  g.endLabel(0,1.217,-5.33,2.27,.013,alloy)
  g.endLabel(0,2.853,5.301,.736,.045,stopLight)
  g.endLabel(0,.989,5.335,1.448,.47,satin)
  for(let j=0;j<7;j++)g.endLabel(0,.805+j*.057,5.34,1.389,.033,black)
  return g.build()
}

// A stable wardrobe per tint keeps the same identity when traffic is pooled.
const outfits=new Map([
  [0x152137,2],[0xc59875,5],[0xa13b39,3],[0x2b3338,1],[0x336498,4],
  [0x695649,5],[0xddd9d3,3],[0x464d65,2],[0x545f51,0],[0x5a354b,1],
  [0xe3b53e,4],[0x292833,0],[0xb5d2d1,3]
])
// Both mesh resolutions use the same outfit, including colours at the
// neckline and shoes. All twelve combinations share the walker material.
const alternateTints=new Set([0x695649,0x464d65,0x5a354b,0x292833,0xb5d2d1,0xe3b53e])
const hasCarryBag=(style,alternate)=>style===2 ? !alternate : style===1&&alternate
const shoulders=[[1,.892,1.036,.904,.972,.924],[.94,.957,.97,1.01,1.055,.981]]
const wardrobes=[
  // Haircut, hair, trousers or tights, upper, sole, shoe detailing, trouser width
  ['fringe',0x231c1e,0x37465d,0x433d37,0xbca98c,0x9e856d,1.15],
  ['waves',0x51382c,0x777065,0x232938,0xc1c3c1,0x708092,1.06],
  ['bob',0x362529,0x796f64,0x432d28,0x262322,0x6e5350,1.13],
  ['pony',0x221c21,0x353139,0x292023,0x201e20,0x684b42,.81],
  ['part',0x18171b,0x212c41,0x211e1c,0x171719,0x45342a,.95],
  ['brushed',0x635852,0x363637,0x5c3c2d,0x28201d,0x866653,1.04],
  ['loose',0x4a3128,0x506883,0xdfd9cb,0xccc5b3,0x8f4646,1.14],
  ['lob',0x292029,0x393f50,0x5b6674,0xd2cebf,0xebe2ce,1.23],
  ['cap',0x242020,0x555545,0x282b30,0x393938,0x8e9b9b,1.11],
  ['knit',0x493e39,0x334355,0x7d5b41,0x323031,0x282220,1.01],
  ['knot',0x211b1e,0x383033,0x2a2325,0x201f21,0x705445,.88],
  ['layers',0x412922,0x6b7276,0x644334,0x3f2f26,0x89695a,1.1]
]

// Atlas sample, skin tone, cheek and jaw widths, bridge and lip offsets
// (mm). These variations share the existing head joint and texture.
const facesByCut={
  fringe:  [0,0xd7a184,1.014,.987, .45, .25],
  waves:   [4,0xc59275,1.025,1.08,-.62,1.2],
  bob:     [1,0xe0ad8d,.965, .98,  .62,-.15],
  pony:    [3,0xe3b79a,.992, .91, -.42, .65],
  part:    [2,0xcb9878,1.01,1.032,1.12,-.27],
  brushed: [0,0xc89373,.968,1.045, .93,-.86],
  loose:   [3,0xe3b69c,.964, .979, .42,-.73],
  lob:     [1,0xd3a082,1.018,.939,-.59,1.63],
  cap:     [4,0xc38e70,.98,  .951,-.4,1.05],
  knit:    [2,0xd6a489,1.023,1.078,-.17,.72],
  knot:    [5,0xd79e7e,1.006,.91, 1.24,-.61],
  layers:  [3,0xd5a383,1.024,1.02,-.53,-1.2]
}

function wardrobe(style,alternate){
  const [cut,hair,pants,shoe,sole,accent,width]=wardrobes[style*2+Number(alternate)]
  const skirt=cut==='pony'
  const boot=skirt||cut==='knot'||cut==='knit'
  const sleeve=cut==='lob'?0xe2dccc:cut==='knit'?0x25262a:cut==='cap'?0xdedbd2:null
  return {cut,hair,pants,shoe,sole,accent,width,skirt,boot,sleeve}
}

function streetHead(g,style,hair,cut){
  const [sample,tone,cheek,jaw,bridge,lip]=facesByCut[cut]
  const start=g.position.length
  const {smoothstep}=THREE.MathUtils
  streetFace(g,sample,tone)
  const end=g.position.length
  for(let i=start;i<end;i+=3){
    const x=abs(g.position[i]),y=g.position[i+1],z=g.position[i+2]
    const front=smoothstep(-z,.046,.092)
    const low=1-smoothstep(y,1.534,1.618)
    const nose=front*(1-smoothstep(x,.003,.021))*(1-smoothstep(abs(y-1.61),.006,.043))
    g.position[i]*=lerp(cheek,jaw,low)
    g.position[i+2]-=nose*bridge*.001
    const eye=front*(1-smoothstep(abs(x-.032),.006,.025))*(1-smoothstep(abs(y-1.632),.001,.014))
    // Feather the side of the portrait into the ear and jaw. The warm
    // cheek plane follows the cheekbone rather than the atlas rectangle.
    const brow=front*smoothstep(y,1.649,cut==='fringe'||cut==='lob'?1.66:1.691)
    const temple=smoothstep(x,.052,.083)*smoothstep(y,1.586,1.658)
    const chin=1-smoothstep(y,1.516,1.55)
    const blush=front*(1-smoothstep(abs(x-.045),.005,.028))*(1-smoothstep(abs(y-1.606),.003,.025))
    const nostril=front*(1-smoothstep(abs(x-.01),.002,.012))*(1-smoothstep(abs(y-1.592),.001,.009))
    const lowerLip=front*(1-smoothstep(x,.006,.023))*(1-smoothstep(abs(y-1.554),0,.008))
    const shade=1-.51*chin-.19*eye-.34*brow-.32*temple-.23*nostril-.14*lowerLip
    g.color[i]*=shade*(1+.09*blush)
    g.color[i+1]*=shade*(1-.13*blush-.07*temple)
    g.color[i+2]*=shade*(1-.07*blush-.09*temple)
    g.finish[i/3*4]=.695-.275*eye-.11*nose-.047*blush
  }
  // Fit hair while each ring is level, before changing the lip corners.
  streetHair(g,start,style,hair,cut)
  for(let i=start;i<end;i+=3){
    const x=g.position[i],y=g.position[i+1]
    if(g.position[i+2]>-.082||abs(y-1.566)>.021)continue
    const corner=(1-smoothstep(abs(abs(x)-.022),.002,.018))*(1-smoothstep(abs(y-1.566),0,.021))
    g.position[i+1]+=corner*lip*.001*(x>0?1:.79)
  }
}

function streetEar(g,s,skin){
  // A turned outer rim, shaded bowl and lobe, tucked behind the temple.
  const base=g.position.length/3
  const rim=[[.074,.76,.89],[.089,1,1],[.094,.81,.82],[.088,.55,.57]]
  for(const [row,[x,h,w]] of rim.entries()){
    for(let i=0;i<8;i++){
      const a=tau*i/8,up=cos(a)
      const point=g.vertex([s*(x+.003*up),1.611+h*.03*up,
        -.005+.008*up+w*(.015+.003*up)*sin(a)],skin)
      const shade=[.56,.89,1,.48][row]*(1-.19*max(0,up))
      g.color[point*3]*=shade
      g.color[point*3+1]*=shade*.86
      g.color[point*3+2]*=shade*.85
      if(row){
        const j=base+row*8+(i+1)%8
        g.indices.push(point-8,point,j,j,j-8,point-8)
      }
    }
  }
  const center=g.vertex([s*.086,1.606,-.009],[0x995b46,.79,0])
  for(let i=0;i<8;i++)g.indices.push(base+24+i,center,base+24+(i+1)%8)
}

// Keep both frequencies aligned with the growth direction. Negative U
// separates these coordinates from the portrait UVs in the same mesh.
function strandUV(g,index,u,t){
  const bend=.37*sin(u*tau*5+t*5.4)
  g.uv[index*2]=-2-76*u+bend
  g.uv[index*2+1]=24*u+.57*t-bend
}

// Fit the roots to the actual generated head, including its temples and
// occipital curve. The tapered tips follow the direction of the parting.
function streetHair(g,start,style,hair,cut) {
  const bands=[]
  for(let i=start;i<g.position.length;i+=3) {
    const x=g.position[i],y=g.position[i+1],z=g.position[i+2]
    if(bands.at(-1)?.y!==y)bands.push({y,w:0,front:z,back:z})
    const b=bands.at(-1)
    b.w=max(b.w,abs(x))
    b.front=min(b.front,z)
    b.back=max(b.back,z)
  }
  const {smoothstep,clamp}=THREE.MathUtils
  const hem={bob:1.487,loose:1.372,lob:1.438,layers:1.401}[cut]
  const long=!!hem, hat=cut==='cap'||cut==='knit'
  const swept=cut==='brushed'||cut==='part'||cut==='knot'||cut==='pony'
  const waveSize=cut==='waves'||cut==='loose'?1.72:cut==='bob'||swept?.52:1
  const fringe=cut==='fringe'||cut==='lob'
  const part=({part:-.48,layers:-.41,waves:.43,loose:.21,bob:-.28,pony:.29,knot:-.18,brushed:.57})[cut]||0
  const crown=bands.at(-1).y
  const volume=hat?.005:cut==='waves'?.026:cut==='part'?.018:swept?.012:.018
  const tied=cut==='pony'||cut==='knot'
  function strand(a,t,outer=0) {
    const c=cos(a)
    const forehead=smoothstep(c,.22,.85)
    const temple=smoothstep(c,-.77,.09)
    const sideburn=1-smoothstep(abs(c-.26),0,.185)
    const split=part?(tied?.007:.016)*(1-smoothstep(abs(sin(a)-part),0,.32)):0
    const brow=fringe?.041:tied?.061:swept?.065:.055
    const edge=1.556+.061*temple+(brow+split)*forehead+.004*sin(a*5+style)
      +.004*sin(a*3+style*.8)-(tied?.005:.012)*sideburn+.015*(1-smoothstep(abs(c),.06,.23))
      +.0025*sin(12*a+style)+.006*(tied?1:0)*(1-temple)
    const end=(hem||edge)+(cut==='layers'?.034*sin(a*3+.3):cut==='bob'?-.025*c:.012*sin(a*4))
    const base=long?lerp(end,edge,smoothstep(c,.08,.74)):edge
    const y=lerp(base,crown,sin(t*Math.PI*.5))
    const sample=min(crown,long?max(y,1.646):y)
    const j=max(1,bands.findIndex(r=>r.y>=sample))
    const lo=bands[j-1],hi=bands[j]
    const f=clamp((sample-lo.y)/(hi.y-lo.y),0,1)
    const w=lerp(lo.w,hi.w,f)
    const front=lerp(lo.front,hi.front,f), back=lerp(lo.back,hi.back,f)
    const fall=long?1-smoothstep(y,1.48,1.66):0
    const wave=waveSize*(sin(a*7+t*3.2+style)*.0038+cos(a*11-t*2.7)*.0024)
    const root=smoothstep(t,-.015,.17)
    const fullness=cut==='bob'?.02:cut==='loose'?.026:.013
    const side=sin(a)-part
    const sweepUp=split*root*(1-smoothstep(t,.23,.71))
    const lift=(.001+root*(volume+wave)+outer+fullness*fall-.42*sweepUp)*(1-smoothstep(t,.59,1))
    const flow=tied?.21*sin(a):.09-.51*part-.13*side*forehead
    const angle=a+flow*sin(4*t)*root+.039*fall*sin(a*8)
    return [(w+lift)*sin(angle)-(.005+.021*part)*t,
      y+volume*t+.006*fall*sin(a*6+style)+.009*root*forehead*sin(Math.PI*t),
      (front+back)*.5-((back-front)*.5+lift)*cos(angle)+(cut==='loose'?.059:.038)*fall]
  }
  const steps=hat?20:28
  const sweep=[0,.055,.135,.24,.38,.55,.72,.86]
  // Follow the fall of each lock with dark roots, softly lit ridges and
  // a broad specular band. The colours live in the shared vertex buffer.
  function shade(index,amount,rough){
    for(let k=0;k<3;k++)g.color[index*3+k]*=amount
    g.finish[index*4]=rough
  }
  let startRow=g.position.length/3
  g.grid(sweep.map(t=>Array.from({length:steps+1},(_,i)=>strand(i*tau/steps,t))),hair)
  for(const t of sweep){
    for(let j=0;j<=steps;j++){
      const a=tau*j/steps
      const ridge=.5+.5*sin(a*9+style+.7*t)
      const shine=sin(t*Math.PI)
      const glint=1-smoothstep(abs(t-.53-.093*sin(3*a+style)),0,.21)
      strandUV(g,startRow+j,j/steps,t)
      shade(startRow+j,.45+.36*ridge+.49*shine+.46*glint,.77-.076*shine-.073*glint)
    }
    startRow+=steps+1
  }
  // Close the crown at the actual parting rather than leaving an open ring.
  const cap=g.vertex([-.005-.021*part,crown+volume,bands.at(-1).back-.003],hair)
  strandUV(g,cap,.5,1)
  const top=startRow-steps-1
  for(let j=0;j<steps;j++)g.indices.push(top+j,cap,top+j+1)
  const locks=hat?9:swept?14:18
  for(let i=0;i<locks;i++) {
    const variance=.5+.5*sin(i*21.913+style*2.13)
    const a=(i+(variance-.5)*.46)*tau/locks
    const front=cos(a)>.51
    if(hat&&front)continue
    const length=(front?(tied?.004:fringe?.012:.016):long?.021:tied?.005:.009)*(.53+variance)
    const drift=tied?.56*sin(a):.21*sin(a+style)+.09-part*.54
    const rows=[.73,.51,.29,.13,0].map(t=>{
      const center=a+drift*t+(.012+.029*variance)*sin(6*t+i)
      const width=(.065+.124*variance)*smoothstep(t,-.024,.18)
      return [-1,0,1].map(k=>{
        const p=strand(center+width*k,t,k===0?.0026+variance*(tied?.003:.006):.0002)
        p[1]-=length*(1-smoothstep(t,0,.21))*(1+.23*k)
        return p
      })
    })
    const first=g.position.length/3
    g.grid(rows,hair)
    for(let j=0;j<rows.length;j++)for(let k=0;k<3;k++){
      const highlight=(k===1?1:.38)*(.43+.57*variance)*sin(.38+j*.67)
      const n=first+j*3+k
      strandUV(g,n,(i+k*.32)/locks,1-j/4)
      shade(n,.59+1.51*highlight,.735-.159*highlight)
    }
  }
}

function streetShoes(g,x,s,slim,dress,outfit) {
  const sole=[outfit.sole,.86,0],upper=[outfit.shoe,dress?.52:.77,0],accent=[outfit.accent,.66,0]
  const scale=slim?.936:1
  const last=[[-.189,.004,.014,.058],[-.179,.039,.006,.069],[-.153,.057,.001,.081],
    [-.104,.06,.001,.096],[-.068,.056,.004,.118],[-.022,.052,.006,.136],
    [.044,.052,.001,.124],[.073,.045,.001,.116],[.086,.026,.003,.111],[.089,.001,.005,.091]]
  const welt=outfit.boot?.032:dress?.024:.037
  if(outfit.boot){
    last[5][3]=.178
    last[6][3]=.204
    last[7][3]=.19
    for(let j=5;j<=7;j++)last[j][1]+=.011
  }
  const section=(z,w,y,h,r)=>[x+w*scale*r,y+h,z]
  g.grid(last.map(([z,w,y])=>[[-.96,0],[-1,.22],[-.98,1],[.98,1],[1,.22],[.96,0],[-.96,0]]
    .map(([r,h])=>section(z,w,y,welt*h,r))),sole)
  g.grid(last.map(([z,w,y,top])=>[[-.96,0],[-.83,.68],[-.45,.95],[0,1],[.45,.95],[.83,.68],[.96,0]]
    .map(([r,h])=>section(z,w,y,lerp(welt-.002,top-y,h),r))),upper)
  if(outfit.boot){
    const outer=x+s*.061*scale
    g.grid([.074,.14,.17].map(y=>[[outer,y,-.021],[outer+s*.004,y,.007],[outer,y,.038]]),accent)
    g.bar([x,.117,.081],[x,.181,.072],.01,accent)
  }else if(!dress) {
    g.line([[x+s*.058*scale,.052,-.104],[x+s*.052*scale,.076,-.048],[x+s*.048*scale,.066,.039]],.0067,accent)
    g.line([[x-.043*scale,.098,.069],[x,.097,.089],[x+.043*scale,.098,.069]],.008,accent)
    for(let k=0;k<3;k++){
      const y=.099+.009*k,z=-.097+.016*k
      g.line([[x-.026,y-.009,z],[x,y,z-.004],[x+.026,y-.009,z]],.004,sole)
    }
  } else {
    g.line([[x-.047*scale,.056,-.126],[x,.091,-.123],[x+.047*scale,.056,-.126]],.0026,accent)
  }
}

// Hand, phone and display share a local frame at the wrist. Tilt the
// glass back towards the eyes after accounting for elbow flexion. Curl
// fingertips behind the case, keeping the thumb on the lit face.
function streetPhone(g,arm,skin) {
  const c=cos(-.94),s=sin(-.94)
  const point=(x,h,n)=>[arm+.004+x,.735+s*h+c*n,-.109-c*h+s*n]
  const start=g.position.length
  g.box(0,0,0,.072,.011,.144,gloss)
  g.box(0,.006,0,.065,.002,.132,[0x88a9bf,.33,.09])
  for(let i=start;i<g.position.length;i+=3){
    const p=point(g.position[i],g.position[i+2],g.position[i+1])
    g.position[i]=p[0];g.position[i+1]=p[1];g.position[i+2]=p[2]
  }
  function finger(rows,sides) {
    const first=g.position.length/3
    g.grid(rows.map(([x,h,n,r])=>Array.from({length:sides+1},(_,i)=>{
      const a=i*tau/sides
      return point(x,h+r*sin(a),n+r*cos(a))
    })),skin)
    // A contact shadow where the pads meet the glass, and softer, warm
    // highlights along the exposed knuckles. No second skin material.
    const shades=[.82,1,.91,.95]
    for(let j=0;j<rows.length;j++)for(let i=0;i<=sides;i++){
      const offset=3*(first+j*(sides+1)+i)
      const inward=-Math.sign(rows[j][2])*cos(i*tau/sides)
      const light=shades[j]*(.93-.12*inward)
      g.color[offset]*=light*1.055
      g.color[offset+1]*=light*.94
      g.color[offset+2]*=light*.91
    }
  }
  for(let i=0;i<4;i++) {
    const h=-.006-i*.0175
    const tip=[-.014,-.019,-.013,.001][i]
    const tilt=.012-i*.002
    const pad=i===3?.0071:.0082
    finger([[.043,h,-.023,.01],[.03,h+.003,-.016,pad+.0007],
      [tip+.01,h+tilt,-.014,pad],[tip,h+tilt+.002,-.011,.0032]],5)
  }
  finger([[.047,-.057,.001,.014],[.038,-.043,.016,.012],
    [.012,-.022,.019,.01],[.003,-.019,.016,.004]],6)
}

function personBody(style=0,alternate=false) {
  const g=new Model()
  const outfit=wardrobe(style,alternate)
  const {cut,skirt}=outfit
  const jacket=[0xf9faff,.89,0,0,1]
  const cuff=[0xbbbdc9,.84,0,0,1]
  const slim=style%2===1, work=style===2||style===1, trench=style===5
  const phone=style===3&&!alternate, cap=style===4, bag=work||trench
  const briefcase=hasCarryBag(style,alternate),tie=style===2&&!alternate
  const scarf=(trench&&!alternate)||(style===1&&alternate)
  const shape=shoulders[+alternate][style]
  const waist=(alternate?[.155,.16,.154,.178,.183,.169]:[.176,.143,.171,.15,.158,.153])[style]
  const jeans=[outfit.pants,.88,0]
  const tee=[0xf5f4ef,.92,0]
  const skin=[facesByCut[cut][1],.69,0]
  const hair=[outfit.hair,.73,0]
  const ink=[0x251e20,.87,0]
  const leather=[style===2?0x231e1c:0x673f30,.48,.13]
  const trim=[0xb99c69,.27,.45]
  const torso=[0,.895,0,7],head=[0,1.513,0,phone?9:8]
  // Each clothing row can specify contact shading and the amplitude of
  // folds. Keep the creases in bind space so they deform with the joint.
  function loft(x,m,rings,steps=10,section='') {
    const stride=steps+1
    const sleeve=section==='sleeve',side=Math.sign(x)
    const {smoothstep}=THREE.MathUtils
    for(let j=0;j<rings.length;j++) {
      const [y,w,d,z=0,shift=0,shade=1,fold=0]=rings[j]
      for(let i=0;i<=steps;i++){
        // Move the join of the cloth to the inside of the arm. Shear
        // neighbouring rows together so the elbow folds wrap diagonally.
        const a=i*tau/steps-(sleeve?side*tau*.25:0)
        const ripple=sin(4*a+j*.91+style+x*12)
        let f=fold*(.52*ripple+.48*cos(3*a-j*1.4+x*25))
        let height=y+fold*(1.28*sin(a*2+j*.92)+.43*ripple)
        let light=shade*(1+f*16)
        if(sleeve){
          const inside=.5-.5*side*sin(a)
          const elbow=1-smoothstep(abs(y-1.092),.065,.227)
          const seam=side*sin(a)+.43*cos(2*a+style*.7)
          const bunch=sin(2*a+side*1.82*j+style*.7)
          f=fold*(.48*ripple+.59*bunch-.26*inside)
          height=y+.017*elbow*seam+fold*(.84*ripple+.56*bunch)
          light=shade*(1+f*28)*(1-inside*inside*(.13+.36*smoothstep(y,1,1.27)))
        }else if(m===jacket&&!x&&y<1.46){
          const underarm=(sin(a)**4)*(1-smoothstep(abs(y-1.27),.045,.19))
          light=shade*(1+f*25)*(1-.31*underarm)
        }else if(m===skin){
          if(!x){
            // The pair of neck muscles runs from the ear toward the
            // collarbone. Keep the underside of the chin in soft shadow.
            const rise=smoothstep(y,1.455,1.55)
            const tendon=1-smoothstep(abs(cos(a)-(.84-.72*rise)),.03,.44)
            f=.0032*tendon-.0012*sin(a)**2
            light*=1+.11*tendon-(.13+.33*max(0,cos(a)))*rise
          }else light*=.91+.09*side*sin(a)
        }
        const p=[x+shift+(w+f)*sin(a),height,z-(d+f)*cos(a)]
        const n=g.vertex(p,m)
        if(m===hair){
          strandUV(g,n,i/steps*.4,j/(rings.length-1))
          light*=.91+.17*sin(a*4+j*.41)-.15*cos(a*3-j*.54)
        }else if(m===skin&&x){
          // The dorsal knuckles and finger pads have a warmer hue than
          // the wrist. Darken the webs between the fingers at their roots.
          const warmth=1-smoothstep(y,.743,.793)
          g.color[n*3]*=1+.067*warmth
          g.color[n*3+1]*=1-.093*warmth
          g.color[n*3+2]*=1-.082*warmth
          if(w<.016)light*=1-.23*abs(cos(a))*(.31+.69*smoothstep(y,.706,.737))
        }
        for(let k=0;k<3;k++)g.color[n*3+k]*=light
        if(i&&j)g.indices.push(n-stride-1,n-stride,n,n-stride-1,n,n-1)
      }
    }
  }
  if(!skirt)loft(0,jeans,[[.772,.101,.055,.017,0,.54],[.806,.141,.089,.015,0,.7],
    [.864,.168,.12,.015],[.943,.162,.115,.006],[.984,.141,.096]])
  g.pivot=torso
  if(skirt){
    // Reuse the coat hem's two-thigh blend. The flared lining conceals
    // the tights even when the two sides of the skirt swing apart.
    const wool=[0x39333e,.93,0]
    loft(0,wool,[[.586,.209,.179,.001,0,.58,.002],[.59,.223,.187,.001,0,.78,.003],
      [.604,.223,.186,.001,0,.98,.003],[.705,.207,.164,.002,0,.94,.004],
      [.786,.19,.145,.004,0,.83,.002],[.872,.179,.134,.006,0,.54]],20)
  }
  if(!bag) {
    loft(0,tee,[[.876,.173,.134,.006,0,.8,.003],[.916,.169,.131,.005]])
    loft(0,cuff,[[.894,.177,.134,.005,0,.85,.003],[.935,.178,.136,.005]])
  }
  loft(0,jacket,[[.927,.177,.131,.004,0,.79,.002],[.948,.187,.137,.004,0,.96,.004],
    [.975,.181,.134,.004,0,.87,.006],[1.007,.182,.133,.006,0,1,.007],
    [1.053,waist+.005,.127,.006,0,.85,.005],[1.092,waist,.122,.003,0,.92,.006],
    [1.161,waist+.006,.125,.003,0,.94,.005],[1.237,.183*shape,.139,-.003,0,1,.005],
    [1.31,.197*shape,.14,-.004,0,.98,.003],[1.365,.214*shape,.132,0,0,.96,.003],
    [1.401,.216*shape,.117,.003,0,.96,.002],[1.43,.185*shape,.103,.006,0,1,.001],
    [1.453,.126*shape,.092,.006,0,.87],[1.478,.072,.072,.007,0,.67]],18)
  if(!phone&&!bag)g.line([[0,.95,-.137],[0,1.105,-.126],[0,1.241,-.146],[0,1.31,-.149],
    [0,1.372,-.133],[0,1.466,-.084]],.005,ink)
  loft(0,skin,[[1.412,.067,.067,.004,0,.56],[1.483,.058*shape,.058,.007,0,.72],
    [1.519,.052*shape,.055,.002,0,.83],[1.576,.058,.061,-.009,0,.52]],14)
  if(cut==='fringe'){
    loft(0,cuff,[[1.265,.03,.012,.133],[1.367,.142,.069,.103],[1.434,.154,.069,.106],[1.472,.096,.042,.111]])
    // Sloping hand openings and the bottom welt of a kangaroo pocket.
    g.grid([[.972,.137,.143],[1.02,.142,.14],[1.118,.088,.136],[1.142,.086,.131]]
      .map(([y,w,d])=>[-1,-.5,0,.5,1].map(r=>[w*r,y,-d+.051*r*r])),jacket)
    for(const s of [-1,1])g.line([[s*.14,1.019,-.092],[s*.119,1.07,-.094],
      [s*.09,1.121,-.089]],.01,cuff)
  }
  if(!bag)loft(0,phone?tee:jacket,[[1.393,.127,.11],[1.455,.104,.096],[1.48,.088,.085],[1.457,.057,.057]],12)
  if(cut==='waves'||cut==='lob'){
    const binding=[cut==='waves'?0x8d7865:0x26384a,.9,0]
    loft(0,binding,[[.896,.182,.139],[.932,.181,.137]],14)
    loft(0,tee,[[.905,.183,.14],[.912,.183,.14]],14)
    for(const s of [-1,1]){
      g.line([[s*.078,1.459,-.066],[s*.051,1.411,-.12],[s*.006,1.365,-.14]],.012,binding)
      g.line([[s*.005,1.362,-.141],[s*.005,1.244,-.144],[s*.005,1.11,-.127],
        [s*.005,.937,-.136]],.006,binding)
    }
    if(cut==='lob'){
      g.grid([1.29,1.337].map(y=>[[.063,y,-.145],[.093,y,-.139],[.119,y,-.126]]),binding)
      g.bar([.069,1.314,-.146],[.111,1.314,-.136],.007,tee)
    }
  }
  if(work||trench){
    loft(0,jacket,[[trench?.738:.832,.214,trench?.181:.162,.005,0,.82,.004],
      [trench?.752:.844,.216,trench?.181:.163,.005,0,.96,.004],
      [.864,.205,.162,.005,0,.97,.003],
      [.918,.193,.15,.002,0,.95,.003],[.958,.189,.143,.003],[1.044,waist+.013,.134,0,0,.9,.003]],20)
    // Roll the lapels over the shirt and into a notch at the shoulder.
    // A sliver of shadow along the fold keeps dark fabrics legible.
    const shirt=[tie?0xc1ccda:style===2?0x273442:trench?0x352e30:0xb5a99c,.91,0]
    const lapel=[0xd7d4ce,.65,0,0,1],seam=[0x787781,.95,0,0,1]
    loft(0,shirt,[[1.401,.106,.102],[1.443,.096,.091],[1.469,.074,.078],
      [tie?1.481:1.49,.069,.073,0,0,.9],[1.479,.054,.059]],14)
    const close=trench?1.239:1.19
    for(const s of [-1,1]) {
      const panel=(rows,cloth)=>g.grid(rows.map(([y,x,z,w,d])=>[
        [s*x,y,-z],[s*(x+w)*.5,y,-(z+d)*.5-.006],[s*w,y,-d]]),cloth)
      panel([[1.461,0,.082,.072,.075],[1.415,0,.115,.076,.109],
        [1.366,0,.139,.069,.132],[1.311,0,.151,.056,.146],
        [1.257,0,.152,.033,.149],[close,0,.145,.005,.144]],shirt)
      panel([[1.445,.069,.089,.085,.081],[1.41,.06,.12,.127,.099],
        [1.378,.055,.137,.113,.117],[1.369,.049,.143,.081,.132]],lapel)
      panel([[1.385,.055,.136,.137,.11],[1.345,.046,.149,.108,.134],
        [1.299,.036,.155,.081,.146],[1.244,.018,.155,.051,.154],
        [close-.04,0,.14,.009,.139]],lapel)
      g.line([[s*.137,1.385,-.109],[s*.107,1.344,-.133],[s*.082,1.299,-.145],
        [s*.051,1.244,-.153],[s*.009,close-.04,-.138]],.005,seam)
      if(tie)panel([[1.478,.006,.077,.056,.064],[1.447,.017,.103,.066,.091],
        [1.406,.034,.129,.044,.128]],tee)
      panel([[1.043,.065,.132,.152,.078],[1.021,.067,.135,.153,.081]],cuff)
      if(trench)g.line([[s*.083,.752,.174],[s*.057,.855,.163],[s*.045,.934,.148]],.0037,cuff)
    }
    if(tie){
      const silk=[0x773643,.53,0]
      loft(0,silk,[[1.412,.011,.007,-.124],[1.439,.022,.01,-.111],[1.457,.014,.009,-.103]],8)
      g.grid([[1.418,.009,.128],[1.367,.013,.144],[1.31,.016,.156],[1.259,.017,.156],
        [1.214,.009,.152]].map(([y,w,d])=>[[-w,y,-d],[0,y,-d-.004],[w,y,-d]]),silk)
      g.line([[.088,1.282,-.142],[.143,1.294,-.111]],.01,cuff)
    }
    if(scarf){
      const wool=[trench?0x53454a:0xbaa28c,.95,0],band=[trench?0x866c62:0x866354,.91,0]
      loft(0,wool,[[1.341,.068,.054,-.082,-.023,.83],[1.38,.131,.123,-.032,0,.86,.007],
        [1.414,.139,.148,-.022,.006,1,.004],[1.43,.129,.137,-.021,0,.78,.006],
        [1.459,.137,.129,-.004,0,1,.005],[1.485,.101,.105,0,0,.95,.005],[1.47,.06,.072]],16)
      const end=(y,z,x)=>[[x-.042,y,z+.01],[x-.017,y-.006,z-.009],
        [x+.012,y,z+.001],[x+.042,y+.008,z-.005]]
      const first=g.position.length/3
      g.grid([end(1.411,-.164,.018),end(1.338,-.166,-.026),end(1.242,-.158,-.06),
        end(1.159,-.146,-.064),end(1.087,-.14,-.079)],wool)
      g.grid([end(1.129,-.147,-.071),end(1.116,-.146,-.074)],band)
      const shadows=[.54,.81,.99,.91,.95,.92,.94]
      const folds=[.71,1,.73,.95]
      for(let row=0;row<shadows.length;row++)for(let j=0;j<4;j++){
        const offset=(first+row*4+j)*3
        for(let k=0;k<3;k++)g.color[offset+k]*=shadows[row]*folds[j]
      }
    }
    g.line([[.007,close-.04,-.139],[.009,1.095,-.129],[.013,1.018,-.137],
      [.021,.945,-.143],[.034,trench?.75:.843,trench?-.177:-.158]],.005,seam)
    if(trench&&!alternate){
      loft(0,cuff,[[1.021,.18,.139],[1.062,.17,.135]],16)
      g.box(.018,1.042,-.14,.052,.036,.008,trim)
      g.box(.018,1.042,-.145,.04,.024,.005,cuff)
      for(const s of [-1,1])for(const [y,z] of [[1.136,-.126],[.945,-.143],[.853,-.158]])
        g.box(s*.057,y,z,.018,.018,.009,ink)
    }
    else for(let i=0;i<3;i++)g.box(.012,1.126-i*.077,-.137,.013,.013,.012,ink)
  }else if(!phone&&!alternate){
    // Daypack with front pocket, zipper line and shoulder straps.
    loft(0,ink,[[.937,.12,.04,.155],[.976,.164,.078,.173],[1.281,.154,.089,.154],
      [1.362,.096,.053,.146],[1.368,.018,.011,.14]],12)
    const nylon=[style===4?0x3d463e:0x383e48,.82,0]
    loft(0,nylon,[[.974,.081,.019,.227],[.994,.123,.043,.231],[1.067,.122,.049,.229],
      [1.098,.101,.031,.236],[1.116,.07,.018,.221]],12)
    g.line([[-.099,1.081,.255],[-.047,1.089,.269],[.052,1.089,.269],[.103,1.081,.254]],.007,ink)
    g.bar([-.081,1.088,.267],[-.092,1.058,.27],.007,steel)
    g.box(0,1.228,.245,.06,.035,.005,leather)
    for(const s of [-1,1])g.line([[s*.09,1.328,.155],[s*.153,1.424,.081],[s*.15,1.423,-.068],
      [s*.128,1.274,-.117],[s*.168,1.096,-.038],[s*.143,1.033,.138]],.031,ink)
  }else if(cap){
    // Rounded quilted gilet with a darker knit undershirt.
    for(let row=0;row<5;row++){
      const y=.934+row*.086,w=[.185,.182,.185,.197,.212][row]
      loft(0,jacket,[[y,w,.145,0,0,.69],[y+.028,w+.009,.158,0,0,.97,.003],
        [y+.067,w+.01,.157,0,0,1,.003],[y+.086,w,.143,0,0,.82]],14)
    }
    g.line([[0,.94,-.164],[0,1.364,-.164],[0,1.46,-.093]],.009,ink)
  }
  if(phone) {
    g.line([[-.133,1.443,-.074],[.017,1.263,-.146],[.156,1.083,-.083],[.18,.982,0]],.022,leather)
    g.line([[-.133,1.443,-.074],[-.135,1.438,.065],[-.096,1.391,.12],[-.041,1.321,.145],
      [.024,1.234,.144],[.116,1.112,.106],[.168,1.041,.065],[.18,.982,0]],.024,leather)
    loft(.157,leather,[[.86,.024,.061,.078],[.875,.049,.099,.078],
      [.99,.049,.103,.078],[1.029,.025,.088,.078]],10)
    g.bar([.206,.987,.015],[.206,.986,.141],.009,trim)
  }
  g.pivot=head
  streetHead(g,style,hair,cut)
  if(cut==='cap'){
    loft(0,jacket,[[1.671,.098,.114,-.009],[1.688,.1,.114,-.009],[1.726,.09,.102,-.009],
      [1.76,.055,.061,-.009],[1.772,.005,.005]],16)
    g.grid([0,1].map(t=>Array.from({length:11},(_,i)=>{
      const a=(i-5)/5
      return [a*.089,1.687-.019*t-.012*a*a,-.126-.061*t+.053*a*a]
    })),cuff)
    g.box(0,1.709,-.119,.031,.021,.006,tee)
  }
  if(cut==='knit'){
    const wool=[0x353841,.95,0],rib=[0x252933,.89,0]
    loft(0,wool,[[1.651,.103,.119,-.008],[1.698,.104,.121,-.007],
      [1.748,.093,.104,.006],[1.781,.069,.08,.019,-.011],
      [1.795,.031,.044,.027,-.022],[1.79,.003,.003,.027,-.03]],16)
    loft(0,rib,[[1.653,.106,.12,-.008],[1.664,.111,.123,-.008],[1.694,.108,.124,-.007]],16)
    g.box(.044,1.675,-.118,.026,.021,.005,[0x986649,.82,0])
  }
  if(cut==='pony'){
    loft(0,hair,[[1.371,.018,.015,.167,-.009],[1.418,.035,.038,.156,-.014],
      [1.51,.039,.04,.127,-.009],[1.594,.024,.027,.105],
      [1.63,.037,.038,.087],[1.655,.023,.021,.077]],10)
    loft(0,ink,[[1.581,.027,.03,.107],[1.598,.029,.029,.103]],10)
  }
  if(trench&&!alternate) loft(0,hair,[[1.65,.028,.034,.086],[1.69,.056,.057,.101],[1.73,.041,.049,.099],[1.746,.005,.005,.097]],10)
  for(const s of [-1,1]) {
    // The previous arm's pivot must never carry over to facial features.
    g.pivot=head
    streetEar(g,s,skin)
    if(slim)loft(s*.091,trim,[[1.58,.001,.001,-.012],[1.585,.004,.004,-.012],[1.59,.002,.002,-.012]],6)
    if(tie||phone){
      const rim=Array.from({length:13},(_,i)=>[s*(.033+.028*cos(i*tau/12)),1.632+.019*sin(i*tau/12),-.118+.008*cos(i*tau/12)])
      g.line(rim,.0037,ink)
      g.bar([s*.061,1.635,-.109],[s*.086,1.626,-.003],.0033,ink)
      g.bar([0,1.637,-.126],[s*.009,1.637,-.124],.0037,ink)
    }
    g.pivot=torso
    if(style&&!bag)g.line([[s*.112,.986,-.103],[s*.154,1.066,-.071]],.012,cuff)
    if(cut==='fringe')g.bar([s*.061,1.435,-.109],[s*.052,1.281,-.141],.007,tee)
    const leg=s*(slim?.082:.088)
    const fit=outfit.width
    g.pivot=[leg,.895,0,3]
    loft(leg,jeans,[[.115,.055*fit,.064,.004,0,.72,.001],[.13,.057*fit,.067,.004],
      [.146,.054*fit,.063,.008,0,.85,.003],[.177,.063*fit,.071,.008,0,1,.005],
      [.217,.06*fit,.07,.007,0,.93,.003],[.333,.066*fit,.074,.011],
      [.396,.063,.07,.003,0,.95,.004],[.448,.067,.071,-.002,0,.83,.006],
      [.478,.067,.078,-.008,0,1,.003],[.504,.066,.078,-.009,0,.9,.004],
      [.55,.071,.082,-.003,0,.99,.005],[.608,.077,.088,.003],
      [.727,.084,.098,.008],[.802,.087,.107,.009,0,.85,.004],
      [.887,.087,.102,.009,0,.73,.002],[.923,.078,.093,.006,0,.65]]
      .map(([y,w,d,...rest])=>[y,w*shape*(skirt&&y>.35?.78:1),
        d*(skirt?.75:slim?.949:1),...rest]),skirt?10:12)
    if(!bag) {
      g.line([[leg-s*.046,.875,.115],[leg-s*.042,.791,.111],[leg,.778,.111],
        [leg+s*.04,.793,.106],[leg+s*.05,.867,.11]],.0028,[0x777674,.87,0])
    }
    streetShoes(g,leg,s,slim,bag,outfit)
    const arm=s*.205*shape
    const carrying=s<0&&briefcase,looking=s>0&&phone
    g.pivot=[arm,1.395,0,carrying?5:looking?6:4]
    // A continuous sleeve overlaps the shoulder cap and narrows through
    // the elbow and wrist. Avoid a visible hinge when holding a phone.
    const fullness=(!style||cap?1.05:work?.96:1)*shape
    const ease=work?.72:trench?.88:1.08
    // The relaxed elbow sits slightly behind the arm. The reader already
    // bends at the elbow joint, so leave the phone's resting plane intact.
    const elbow=looking?.008:carrying?.014:.022
    loft(arm,outfit.sleeve?[outfit.sleeve,.87,0]:jacket,[
      [.829,.043,.049,-.025,.033,.63,.0005],
      [.842,.046,.052,-.024,.034,.96,.0015],[.877,.052,.058,-.02,.035,1,.004],
      [.901,.048,.053,-.015,.038,.81,.006],[.963,.053,.059,-.008,.042,.98,.004],
      [1.025,.059,.063,.002,.043,1,.005],[1.065,.052,.057,elbow*.66,.041,.77,.006],
      [1.097,.059,.066,elbow,.038,1,.006],[1.132,.053,.06,elbow,.035,.82,.006],
      [1.181,.06,.069,elbow*.74,.028,.98,.005],[1.269,.064,.073,.004,.017,.95,.004],
      [1.338,.065,.078,.001,.007,.89,.003],[1.378,.065,.079,.002,-.004,.99,.002],
      [1.407,.058,.074,.005,-.016,1,.002],[1.427,.048,.059,.006,-.038,.98,.001],
      [1.442,.018,.028,.008,-.093*shape,.92,0]
    ].map(([y,w,d,z,offset,shade,fold])=>[y,w*fullness,d*fullness,z,s*offset,shade,fold*ease]),12,'sleeve')
    // Recess the shirt under the sleeve. The upper cuff used to pierce
    // the jacket when the two polygon rings met at different angles.
    loft(arm+s*.033,work?tee:cuff,[[.808,.032*shape,.036*shape,-.027,0,.77],
      [.814,.036*shape,.041*shape,-.026,0,.96],[.842,.035*fullness,.041*fullness,-.025,0,.51]],10)
    const hand=arm+s*.033
    if(looking){
      loft(hand,skin,[[.718,.014,.025,-.073,.011,.72],[.734,.021,.027,-.067,.008,.96],
        [.767,.022,.034,-.046,.005],[.799,.021,.03,-.03,0,.95],[.834,.023,.031,-.025,0,.57]],9)
      streetPhone(g,arm,skin)
    }else{
      const palm=carrying?.732:.719
      loft(hand,skin,[[palm,.011,.029,-.04,0,.79],[palm+.016,.019,.04,-.038,.002*s,.99],
        [.772,.023,.04,-.034,-.001*s],[.797,.021,.03,-.03,0,.96],[.834,.024,.032,-.025,0,.57]]
        .map(([y,w,d,...rest])=>[y,w*shape,d*shape,...rest]),9)
      for(let i=0;i<4;i++) {
        const z=-.039+(i-1.5)*.0185*shape
        // The fourth and fifth fingers fold in first. A bag handle sits
        // inside the curl instead of hanging against the knuckles.
        const end=.649+[.01,0,.007,.026][i]+(1-shape)*.079
        const curl=.018+i*.006+.002*sin(style)
        const r=(i===3?.0075:.0086)*shape
        const spread=(i-1.5)*.003
        loft(hand,skin,carrying?[
          [.728,.003,.003,z,-s*.036,.82],
          [.705,r,r,z,-s*.031,.93],
          [.711,r*1.08,r,z,-s*.004,.92],
          [.746,r*1.15,r,z,s*.003,.99]
        ]:[
          [end,.003,.003,z+spread,-s*curl,.89],
          [end+.012,r*.88,r*.86,z+spread,-s*curl*.77,.97],
          [lerp(end,palm,.64),r,r,z+.5*spread,-s*curl*.17,.91],
          [palm+.017,r*1.21,r*1.02,z,s*(.005-.002*i),1]
        ],5)
      }
      const thumb=carrying?.726:.701+(1-shape)*.044
      loft(hand,skin,[[thumb,.004,.004,-.077,-s*.03,.85],
        [thumb+.012,.009,.009,-.079,-s*.026,1],[.756,.013,.012,-.068,-s*.015,.94],
        [.78,.014,.014,-.055,-s*.006,.89]],6)
    }
    if(!slim&&s<0)loft(hand,ink,[[.796,.029,.036,-.031],[.81,.03,.037,-.029]],8)
    if(carrying) {
      const x=arm-.069,d=tie?.179:.132,bottom=tie?.388:.447
      const round=v=>Math.sign(v)*abs(v)**(tie?.32:.61)
      const shell=(y,w,l)=>Array.from({length:17},(_,i)=>{
        const a=i*tau/16
        return [x+w*round(sin(a)),y,-.043+l*round(cos(a))]
      })
      g.grid([shell(bottom,.016,.041),shell(bottom+.006,.042,d-.018),
        shell(bottom+.018,.055,d),shell(.579,.053,d-.006),shell(.612,.045,d-.016),
        shell(.626,.036,d-.024),shell(.63,.003,d-.037)],leather)
      g.grid([shell(.592,.054,d-.007),shell(.605,.05,d-.011)],tie?ink:trim)
      for(const side of [-1,1]){
        const h=x+side*.03
        g.line([[h,.601,-.13],[h,.672,-.112],[arm-.014,.725,-.068],
          [arm-.014,.726,-.017],[h,.673,.027],[h,.601,.043]],.011,leather)
        for(const z of [-.13,.043])g.box(h,.622,z,.018,.019,.017,trim)
      }
      if(tie){
        g.line([[x-.055,.526,-.181],[x-.059,.526,-.051],[x-.055,.526,.098]],.006,ink)
        g.box(x-.062,.513,-.159,.009,.029,.014,trim)
      }
    }
  }
  return g.build()
}

// At long range each car is only a few dozen pixels wide. Maintain its
// silhouette, paint, windows and brake lights without the near-field trim.
function distant(key,style=0,alternate=false) {
  const g=new Model()
  if(key==='walker') {
    // One shared mesh per outfit. Keep the neckline, silhouette and limb
    // articulation as people cross the detail boundary, omitting the trim.
    const outfit=wardrobe(style,alternate)
    const coat=[0xf9faff,.89,0,0,1],skin=[facesByCut[outfit.cut][1],.69,0],dark=[0x231c1e,.98,0]
    const pants=[outfit.pants,.9,0]
    const slim=style%2===1,work=style===1||style===2||style===5
    const phone=style===3&&!alternate,carrying=hasCarryBag(style,alternate)
    const shape=shoulders[+alternate][style],hem=style===5?.738:work?.832:.89
    function ring(x,[y,w,d,z=0,shift=0],sides=6) {
      return Array.from({length:sides+1},(_,i)=>{
        const angle=tau*i/sides
        return [x+shift+w*sin(angle),y,z+d*cos(angle)]
      })
    }
    function taper(x,material,rows,sides=6) {
      g.grid(rows.map(row=>ring(x,row,sides)),material)
    }
    g.pivot=[0,.895,0,7]
    taper(0,coat,[[hem,.216,.179,.005],[.945,.19,.15],[1.09,.176*shape,.13],
      [1.345,.21*shape,.143],[1.414,.222*shape,.119],[1.475,.069,.072]],8)
    if(outfit.skirt)taper(0,[0x39333e,.93,0],[[.586,.225,.187],[.881,.178,.133]],8)
    if(!work&&!phone&&!alternate)taper(0,dark,[[.966,.133,.04,.147],[1.024,.178,.077,.173],
      [1.296,.173,.078,.156],[1.368,.103,.032,.135]])
    taper(0,skin,[[1.455,.061,.063],[1.57,.057,.062]])
    if(style===5&&!alternate||style===1&&alternate)
      taper(0,[style===5?0x53454a:0xbaa28c,.95,0],[[1.345,.065,.068,-.078],
        [1.418,.145,.149,-.022],[1.486,.091,.092]])
    if(style===2&&!alternate)g.grid([[[-.064,1.441,-.101],[.064,1.441,-.101]],
      [[-.044,1.31,-.152],[.044,1.31,-.152]],[[-.005,1.214,-.157],[.005,1.214,-.157]]],[0x9ca9ba,.92,0])
    g.pivot=[0,1.513,0,phone?9:8]
    taper(0,skin,[[1.507,.048,.054,-.041],[1.564,.098,.101,-.019],[1.683,.103,.104,-.014]])
    const hat=outfit.cut==='knit',long=['bob','loose','lob','layers'].includes(outfit.cut)
    taper(0,hat?[0x353841,.95,0]:[outfit.hair,.72,0],[[long?1.433:1.569,.094,.06,.044],
      [1.674,.116,.129,-.009],[1.735,.098,.105],[hat?1.797:1.781,.004,.004]])
    for(const s of [-1,1]) {
      const leg=s*(slim?.082:.088),arm=s*.205*shape
      g.pivot=[leg,.895,0,3]
      const legs=[[.101,.06*outfit.width,.074],[.327,.068*outfit.width,.082],[.435,.069,.073],
        [.488,.075,.078,-.009],[.56,.079,.084],[.783,.091,.104,.007],[.936,.087,.106]]
      if(outfit.skirt)for(const row of legs){
        if(row[0]>.35)row[1]*=.78
        row[2]*=.75
      }
      taper(leg,pants,legs,outfit.skirt?5:6)
      // Match the high-detail shoe's heel and toe roll with the same
      // six corners used for the distant footprint.
      const sole=[[0,.003,.086],[.052,.001,.051],[.056,.001,-.153],[0,.008,-.183],
        [-.056,.001,-.153],[-.052,.001,.051],[0,.003,.086]]
      g.grid([sole.map(([dx,y,z])=>[leg+dx,y,z]),ring(leg,[.073,.075,.141,-.049]),
        ring(leg,[outfit.boot?.183:.134,.06,.072])],[outfit.shoe,.81,0])
      g.pivot=[arm,1.395,0,s<0&&carrying?5:s>0&&phone?6:4]
      taper(arm,outfit.sleeve?[outfit.sleeve,.87,0]:coat,[[.817,.047,.053,-.027,s*.033],[1.047,.066,.065,0,s*.04],
        [1.129,.062,.07,.008,s*.035],[1.351,.083,.086,.004,s*.008],
        [1.406,.074,.073,.005,-s*.01],[1.445,.03,.046,.009,-s*.04]])
      taper(arm+s*.033,skin,[[.675,.018,.029,-.039],[.763,.032,.044,-.033],[.828,.031,.038,-.025]],5)
      if(s<0&&carrying)g.box(arm-.068,.536,-.046,.102,.259,.247,[0x53382a,.61,.08])
    }
    return g.build()
  }
  const bus=key==='bus', taxi=key==='taxi'
  if(bus) {
    g.box(0,1.614,0,2.43,2.776,10.588,paint)
    g.box(0,1.916,0,2.453,1.31,10.623,glass)
    g.box(0,1.018,0,2.449,.179,10.625,decal)
    g.box(0,3,1.48,1.645,.318,4.73,alloy)
    for (const s of [-1,1]) {
      g.box(s*.954,.63,-5.34,.337,.109,.024,headlamp)
      g.box(s*1.012,.72,5.34,.14,.498,.024,brake)
      // The gaps in the textured panes replace the individual mullion
      // boxes at long range, retaining the same interior across the switch.
      for(let i=0;i<busBays.length;i++){
        const z=1.3*i-4.55
        if(s>0&&(i===0||i===4))g.sideLabel(1.236,1.37,z,1.258,2.189,busGlass,'doors')
        else g.sideLabel(s*1.233,1.914,z,-s*1.254,1.147,busGlass,busBays[i])
      }
      g.endLabel(0,1.864,s*5.323,2.304,1.165,busGlass,s<0?'windscreen':'busRear')
      g.endLabel(0,2.62,s*5.337,2.085,.324,destination,'route')
      g.sideLabel(s*1.244,2.42,-2.6,2.427,.324,destination,'route')
    }
  } else {
    const rows=[[-2.34,.787,.676],[-1.41,.938,.861],[-1,.894,.9],[.531,.897,.935],[1.44,.941,1.021],[2.31,.825,1.023]]
    g.grid(rows.map(([z,w,h])=>[[-w,.16,z],[-w,h-.085,z],[-w*.9,h,z],[w*.9,h,z],[w,h-.085,z],[w,.16,z]]),paint)
    for (const [z,w,h] of [rows[0],rows.at(-1)]) {
      g.quad([-w,h-.035,z],[w,h-.035,z],[w,.16,z],[-w,.16,z],paint)
    }
    const canopy=[[-1.06,.796,.912],[-.24,.681,1.436],[.584,.68,1.46],[1.67,.779,1.029]]
    for(const side of [-1,1]) {
      const windows=canopy.map(([z,w,h])=>[[side*w,h,z],[side*.812,.826,z]])
      if(taxi)taxiPanel(g,windows,side<0?'taxiDriver':'taxiPassenger')
      else g.grid(windows,glass)
      g.bar([side*.68,1.44,side*.37+.135],[side*.794,.89,side*1.3+.246],.06,paint)
    }
    for(let i=0;i<3;i++) {
      const panels=canopy.slice(i,i+2).map(([z,w,h])=>[[-w,h,z],[w,h,z]])
      if(taxi&&i!==1)taxiPanel(g,panels,i?'taxiRear':'taxiFront',i?1:-1)
      else g.grid(panels,i===1?paint:glass)
    }
    g.box(0,.347,-2.348,1.17,.321,.029,gloss)
    g.box(0,.587,-2.35,1.51,.058,.037,headlamp)
    g.box(0,.875,2.327,1.576,.077,.037,brake)
    g.box(0,.289,2.324,1.594,.242,.036,gloss)
    g.endLabel(0,.64,2.34,.498,.113,decal,taxi?'taxi':'plate')
    if(taxi) g.box(0,1.53,0,.411,.14,.21,headlamp)
  }
  for(const s of [-1,1]) for(const axle of [-1,1]) {
    const x=s*(bus?1.243:.939), z=axle*(bus?3.02:1.401), r=bus?.475:.347
    g.box(x-s*.103,r,z,.219,r*1.96,r*1.87,rubber)
    g.sideLabel(x+s*.011,r,z,r*1.16,r*1.16,alloy)
  }
  return g.build()
}

function actor(key,geometry,color,w,d,motion) {
  const group=new THREE.Group()
  const body=bodyMesh(key,geometry,color,motion)
  group.add(body,contactShadow(w,d))
  group.userData.setColor = value => body.material.userData.paintColor.set(value)
  const near=body.geometry
  let current=near
  if (key==='walker') {
    const tint=body.material.userData.paintColor
    let hex
    // The route retains each walker's stature when their mesh is pooled.
    // Use it to vary familiar coats without allocating any more outfits.
    group.userData.fitWalker=()=>{
      const distantNow=body.geometry!==current
      const scale=group.scale.y
      const seed=Math.imul(Math.round(scale*1000),0x9e3779b1)
      const vary=scale!==1&&outfits.has(hex)
      const style=outfits.get(hex)??(hex%6)
      const alternate=alternateTints.has(hex)!==(vary&&(seed>>>24)<75)
      tint.setHex(hex)
      if(vary){
        const gain=.81+.00136*((seed>>>8)&255),warmth=.00051*((seed&255)-127)
        tint.r*=gain+warmth
        tint.g*=gain
        tint.b*=gain-warmth
      }
      group.userData.style=style
      group.userData.alternate=alternate
      const name=alternate?'walker-alt-'+style:style?'walker-'+style:key
      if(!cache.has(name)) cache.set(name,personBody(style,alternate))
      current=cache.get(name)
      body.geometry=current
      if(distantNow)group.userData.setDistanceSq(Infinity)
    }
    group.userData.setColor=value=>{
      hex=tint.set(value).getHex()
      group.userData.fitWalker()
    }
    group.userData.setColor(color)
  }
  const switchAt=(key==='walker'?38:key==='bus'?110:82)**2
  group.userData.setDistanceSq=distanceSq=>{
    if(distanceSq<=switchAt){
      if(body.geometry!==current)body.geometry=current
    }else if(body.geometry===current){
      const style=group.userData.style??0
      const alternate=group.userData.alternate
      const far=key+'-far-'+style+(alternate?'-alt':'')
      if (!cache.has(far)) cache.set(far,distant(key,style,alternate))
      body.geometry=cache.get(far)
    }
  }
  group.userData.dispose = () => {
    body.material.dispose()
    body.customDepthMaterial.dispose()
  }
  return group
}

export function makeCar(colorHex='#ff3216',variant='sport') {
  const motion=new THREE.Vector4(0,0,0,0)
  const bus=variant==='bus', sport=variant==='sport'
  const group=actor(variant,bus?cityBus:()=>carBody(sport,variant==='taxi'),colorHex,bus?3.27:2.75,bus?13.3:5.96,motion)
  const radius=bus?.479:sport?.362:.347
  group.userData.night = enabled => { motion.w = enabled ? 1 : 0 }
  group.userData.animate = (dt,speed,steer=0,braking=false) => {
    motion.x=(motion.x-speed*dt/radius)%tau
    motion.y=THREE.MathUtils.clamp(steer,-1,1)*.41
    motion.z=braking?1:0
  }
  return group
}

// Analytic two-link IK. Plant the heel, roll over the toe and clear the
// ground during swing. Computing this once per foot keeps the shader cheap.
function footPose(out,t,stride,amount,hipY,arm) {
  const {smoothstep,clamp}=THREE.MathUtils
  const stance=min(1,t/.6),swing=max(0,(t-.6)/.4)
  // Lower the forefoot on contact. Lift the heel gently before pushing
  // off, keeping most of the knee flexion for the swing past the other leg.
  const pitch=amount*(.162*max(0,1-t/.153)**2-.264*smoothstep(t,.366,.551)
    -.616*smoothstep(t,.47,.631)+1.042*smoothstep(swing,.08,.82))
  const c=cos(pitch),s=sin(pitch)
  // Support points from streetShoes relative to the 91 mm ankle pivot.
  // A single flat-foot height left a gap as the sole rolled onto its toe.
  const support=pitch<0?max(.09*c-.153*s,.085*c-.179*s,.077*c-.189*s)
    :max(.09*c+.073*s,.088*c+.086*s)
  const pivot=pitch<0?.179*(c-1)+.085*s:.073*(1-c)+.09*s
  // Match the stance velocity at both ends of the swing. Advance the
  // passing foot a little earlier, then ease into the next heel strike.
  const arc=swing*(1-swing),bias=1-2*swing
  const reach=smoothstep(swing,0,1)-(2/3)*arc*bias+1.55*arc*arc*(1+1.56*bias)
  const z=stride*(stance-.388-reach)+pivot
  const ankle=support+arc*(.109+.083*swing+.282*arc*(1+bias))*amount
  const down=hipY-ankle
  const a=.414,b=.39
  const length=clamp(Math.hypot(z,down),.18,a+b-.0001)
  const knee=-Math.acos(clamp((length*length-a*a-b*b)/(2*a*b),-1,1))
  const thigh=Math.atan2(-z,down)+Math.acos(clamp((a*a+length*length-b*b)/(2*a*length),-1,1))
  out.set(thigh,knee,pitch-thigh-knee,arm)
}

export function makePerson(colorHex='#1e72c3') {
  const motion=new THREE.Vector4(0,0,0,0)
  motion.left=new THREE.Vector4()
  motion.right=new THREE.Vector4()
  const group=actor('walker',personBody,colorHex,.84,.72,motion)
  const person=group.children[0]
  const swing=.91+.17*sin(person.id*2.72),lookRate=.58+.16*cos(person.id*1.39)
  const rhythm=.033*sin(person.id*1.57),lag=.28+.088*cos(person.id*.81)
  const posture=sin(person.id*1.18),dominance=.085*cos(person.id*2.33)
  const chin=-.012+.068*cos(person.id*1.71),curiosity=.273+.091*posture
  let phase=(person.id*.61803399)%1, time=phase*41
  let pending=false,stride=0,fittedHeight=group.scale.y
  // The gait clock and bounding transform always advance, even out of view.
  // Solve the two legs only when a camera (including a shadow camera) draws
  // this person, then share that pose with all passes until the next step.
  function preparePose(){
    if(!pending)return
    pending=false
    const reading=group.userData.style===3&&!group.userData.alternate
    const carrying=hasCarryBag(group.userData.style,group.userData.alternate)
    // In the walker shader motion holds chin pitch, forward lean, chest
    // rotation and gaze. Compute them once per visible person, including
    // the small lift of the chin as the foot takes the body's weight.
    const beat=phase*tau,amount=min(1,stride/.765)
    const glance=sin(time*lookRate),turn=glance*glance
    const roll=person.rotation.z
    motion.w=reading ? 1-THREE.MathUtils.smoothstep(glance,.77,.992)
      : glance*(.081+curiosity*turn*turn)+roll
    motion.x=reading ? -.064-.464*motion.w
      : chin+.043*(turn-.5)+.016*amount*sin(2*beat)
    motion.y=amount*(1+.31*posture)+(reading?.2*motion.w:0)
    // Let the shoulders follow a glance slightly. A loaded arm limits
    // the turn, and the free hand trails the chest by a fraction of a step.
    const twist=reading?.057:carrying?.079:.108
    motion.z=-twist*amount*cos(beat-.06)+.012*sin(time*1.8)+(reading?0:.14*motion.w)
    const hip=.895+person.position.y-.052*abs(roll)
    const arm=.309*cos(beat-lag)*amount
    const follow=.022*amount*sin(2*beat-.42)
    // Ease toe-off as the walker starts shuffling. Near a straight leg
    // a linear ankle lift would abruptly snap the knee into flexion.
    const lift=amount*amount
    footPose(motion.left,phase,stride,lift,hip-.086*roll,follow-arm*(swing+dominance))
    footPose(motion.right,(phase+.5)%1,stride,lift,hip+.086*roll,follow+arm*(swing-dominance))
  }
  person.onBeforeRender=person.onBeforeShadow=preparePose
  group.userData.animate = (dt,speed=0) => {
    if(fittedHeight!==group.scale.y){
      fittedHeight=group.scale.y
      group.userData.fitWalker()
    }
    const pace=abs(speed)/max(.7,group.scale.y)
    // Stance is 60% of the cycle. Speed = stance travel * hz / .60.
    // Short steps slow the clock too, while a fast walker increases the
    // cadence once the leg reaches its maximum comfortable extension.
    const cruise=(.671+.219*pace+rhythm)*sqrt(min(1,pace/.71))
    const hz=max(cruise,pace*.60/.896)
    time+=dt
    stride=THREE.MathUtils.damp(stride,hz>0?pace*.60/hz:0,19,dt)
    const amount=min(1,stride/.765)
    phase=(phase+dt*hz)%1
    const beat=phase*tau
    pending=true
    // As the feet separate, lower the pelvis by the lost vertical reach
    // of the legs. A small shuffle should not get a full-stride bounce.
    const span=stride*stride
    const drop=max(0,span*(.058+.024*span)-.003*amount)
    const load=.5+.5*cos(2*beat+.028)
    const offset=-.002-.006*amount-drop*load*(.754+.246*load)
    // Transfer weight above the planted sole. Keep the lateral motion
    // of the shoulders while reducing the sideways drift at ground level.
    const transfer=sin(beat)*amount
    const roll=.018*transfer
    person.position.set(-.004*transfer,offset,0)
    person.rotation.z=roll
  }
  group.userData.animate(0,0)
  return group
}

