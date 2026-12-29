import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {canvasTexture,Cubes,Surface,rng} from './geometry.js'
import {plaza,planterOffset,seatOffset,seatZ,seatLength} from './plaza-layout.js'

// Sculptural I ♥ GANGNAM sign and flower beds on the square.
// The outlines are in cap-height units. All seven letters share one mesh.
function letter(ch) {
  const outline = new T.Shape()
  if (ch === 'G') {
    outline.moveTo(.916,.816)
    outline.bezierCurveTo(.68,1.135,.01,1.065,.01,.49)
    outline.bezierCurveTo(.01,-.04,.585,-.12,.932,.13)
    outline.lineTo(.932,.563)
    outline.lineTo(.515,.563)
    outline.lineTo(.515,.389)
    outline.lineTo(.727,.389)
    outline.lineTo(.727,.236)
    outline.bezierCurveTo(.49,.117,.234,.226,.234,.49)
    outline.bezierCurveTo(.234,.807,.567,.88,.771,.678)
    outline.closePath()
    return outline
  }
  const points = {
    A:[[0,0],[.378,1],[.638,1],[1.017,0],[.78,0],[.706,.218],[.303,.218],[.227,0]],
    N:[[.05,0],[.05,1],[.27,1],[.714,.368],[.714,1],[.929,1],[.929,0],[.72,0],[.265,.64],[.265,0]],
    M:[[.046,0],[.046,1],[.309,1],[.563,.389],[.817,1],[1.08,1],[1.08,0],[.866,0],[.866,.674],[.62,.092],[.5,.092],[.256,.674],[.256,0]]
  }[ch]
  points.forEach(([x,y],i)=> i ? outline.lineTo(x,y) : outline.moveTo(x,y))
  outline.closePath()
  if (ch === 'A') {
    const hole = new T.Path()
    hole.moveTo(.36,.394)
    hole.lineTo(.646,.394)
    hole.lineTo(.503,.798)
    hole.closePath()
    outline.holes.push(hole)
  }
  return outline
}

function lettering() {
  const pieces = []
  function extrude(shape,colour,x,y,a=0) {
    const g = new T.ExtrudeGeometry(shape,{depth:.24,bevelThickness:.009,bevelSize:.009,bevelSegments:2,curveSegments:10})
    const colors = [], normals = g.getAttribute('normal')
    for(let i=0;i<normals.count;i++){
      const k = .69 + .31 * Math.abs(normals.getZ(i))
      colors.push(colour.r*k,colour.g*k,colour.b*k)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.rotateZ(a)
    g.translate(x,y,-.12)
    pieces.push(g)
  }
  const palette = [0x22a9b7,0xf7b62c,0x7546bf,0x3490da,0x37b482,0xff6841,0x4978cc]
  for(const [i,ch] of [...'GANGNAM'].entries()) extrude(letter(ch),new T.Color(palette[i]),-2.9 + i*1.045,0)
  const bar=new T.Shape()
  bar.moveTo(-.115,0);bar.lineTo(.115,0);bar.lineTo(.115,1);bar.lineTo(-.115,1);bar.closePath()
  extrude(bar,new T.Color(0xeb334f),-4.54,0)
  const heart=new T.Shape()
  heart.moveTo(0,.04)
  heart.bezierCurveTo(-.16,.23,-.79,.59,-.46,.924)
  heart.bezierCurveTo(-.328,1.08,-.115,1.006,0,.861)
  heart.bezierCurveTo(.115,1.006,.33,1.08,.46,.924)
  heart.bezierCurveTo(.79,.59,.15,.225,0,.04)
  extrude(heart,new T.Color(0xfb294c),-3.62,-.006)
  const geometry = mergeGeometries(pieces)
  geometry.scale(1.79,1.96,1.79)
  const acrylic = new T.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.11})
  // Tinted internal illumination keeps the acrylic readable in the tower's shadow.
  acrylic.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.43;')
  }
  const mesh = new T.Mesh(geometry,acrylic)
  mesh.position.set(.14,.495,0)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

// Chrysanthemums and broad, folded leaves rooted inside the existing beds.
// Batch both planters into a single opaque mesh, including their shadows.
function flowerBeds(){
  const random=rng(1706),positions=[],colors=[],indices=[]
  const {sin,cos,PI}=Math
  function vertex(x,y,z,tint,light){
    positions.push(x,y,z)
    colors.push(tint.r*light,tint.g*light,tint.b*light)
  }
  const petals=[0xffd867,0xf59537,0xffefc8,0xc9432d].map(c=>new T.Color(c))
  const foliage=[0x345732,0x5b7731,0x738a30,0x526f35].map(c=>new T.Color(c))
  const core=new T.Color(0xe6a127)
  function rosette(x,z){
    const size=.85+.3*random(),phase=random()*2*PI
    for(let i=0;i<12;i++){
      const angle=phase+i*2.399,dx=sin(angle),dz=cos(angle)
      const spread=(.17-i*.01+random()*.045)*size
      const h=(.16+.012*i+random()*.05)*size,w=.056*size
      const tint=foliage[Math.floor(random()*4)]
      const n=positions.length/3,y=.488
      vertex(x,y,z,tint,.32)
      vertex(x+dx*spread*.55-dz*w,y+h*.79,z+dz*spread*.55+dx*w,tint,.89)
      vertex(x+dx*spread*.56,y+h*.89,z+dz*spread*.56,tint,1.16)
      vertex(x+dx*spread*.55+dz*w,y+h*.73,z+dz*spread*.55-dx*w,tint,.82)
      vertex(x+dx*spread,y+h,z+dz*spread,tint,1.23)
      indices.push(n,n+1,n+2,n,n+2,n+3,n+2,n+1,n+4,n+3,n+2,n+4)
    }
  }
  function flower(x,z,tint){
    const y=.79+random()*.114,rad=.047+random()*.029
    const u=random()-.5,v=random()-.5
    const base=positions.length/3
    for(const s of [-1,1]){
      vertex(x+s*.005,.55,z,foliage[0],.6)
      vertex(x+s*.005,y,z,foliage[1],.8)
    }
    indices.push(base,base+1,base+2,base+1,base+3,base+2)
    const center=positions.length/3
    vertex(x,y+.014,z,core,1.15)
    for(let j=0;j<12;j++){
      const a=2*PI*j/12,b=a+PI/6
      const n=positions.length/3
      for(const [angle,rise,reach,shade] of [[a,.004,.19,.72],[a,.014,.85,.94],
        [(a+b)*.5,.024,1,1.02],[b,.014,.85,.89],[b,.004,.19,.71]]){
        const dx=sin(angle)*rad*reach,dz=cos(angle)*rad*reach
        vertex(x+dx,y+rise+u*dx+v*dz,z+dz,tint,shade)
      }
      indices.push(center,n,n+4,n,n+1,n+2,n,n+2,n+4,n+4,n+2,n+3)
    }
  }
  for(const side of [-1,1])for(let j=0;j<19;j++)for(let k=0;k<4;k++){
    const x=side*planterOffset+(k-1.5)*.255+(random()-.5)*.068
    const z=-.8+(j-9)*.239+(random()-.5)*.065
    rosette(x,z)
    if(random()<.69)flower(x,z,petals[(Math.floor(j/4)+k%2)%4])
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const beds=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  beds.name='Square flower beds'
  beds.castShadow=beds.receiveShadow=true
  return beds
}

export function addSquare(scene) {
  const square = new T.Group()
  square.name = '강남스퀘어'
  square.position.set(plaza.x,.15,plaza.z)
  square.rotation.y = plaza.yaw
  const sign=lettering()
  sign.rotation.y=Math.PI
  square.add(sign)
  const stone = new Cubes()
  stone.box(0,.065,0,plaza.width,.13,plaza.depth,0x858a89)
  stone.box(0,.287,0,16.6,.318,1.18,0x26374a)
  stone.box(0,.462,0,16.66,.043,1.22,0xc3c7c6)
  const plaque = canvasTexture(1024,80,c=>{
    c.fillStyle='#26374a';c.fillRect(0,0,1024,80)
    c.textAlign='center';c.textBaseline='middle'
    c.fillStyle='#fcfcf8'
    c.font='700 56px "Malgun Gothic", sans-serif'
    c.fillText('I ♥ GANGNAM style     ·     강남스퀘어',512,43,996)
  })
  const label = new Surface()
  label.quad(1.84,-.6,-1.84,-.6,.145,.427)
  label.build(square,new T.MeshBasicMaterial({map:plaque}),false,false)
  for(const side of [-1,1]){
    const x=side*planterOffset
    stone.box(x,.195,-.8,1.29,.39,4.9,0x848480)
    stone.box(x,.425,-.8,1.36,.08,4.98,0xbdbab2)
    stone.box(x,.474,-.8,1.14,.023,4.74,0x4f493d)
    for(const dz of [-.94,.94])stone.box(x-side*.96,.215,seatZ+dz,.49,.43,.153,0x30353b)
    for(let j=-2;j<=2;j++)stone.box(x-side*(seatOffset+j*.112),.459,seatZ,.101,.058,seatLength,0x9d6a4d)
  }
  square.add(flowerBeds())
  stone.build(square)
  scene.add(square)
  return square
}
