import * as T from 'three'
import {textures} from './street-art.js'
import {Surface,canvasTexture,edges,white} from './geometry.js'
import {addStreetProps} from './streetProps.js'
import {moistureGLSL} from './pavement.js'

function granite(noise){
  function tile(src){
    const t=textures.load(src)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=8
    return t
  }
  const color=tile('/pave-diff.jpg')
  color.colorSpace=T.SRGBColorSpace
  const packed=tile('/pave-arm.jpg')
  const material=new T.MeshStandardMaterial({
    map:color,normalMap:tile('/pave-nor_gl.jpg'),normalScale:new T.Vector2(.68,.68),
    roughnessMap:packed,aoMap:packed,roughness:.94,side:T.DoubleSide
  })
  const daylight={value:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.tRoad={value:noise}
    shader.uniforms.daylight=daylight
    shader.fragmentShader=moistureGLSL+'\nuniform float daylight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 dampStone=stoneMoisture(vMapUv*4.2);
      float specks=clamp(2.8*(dampStone.y-.136),-.21,.29);
      diffuseColor.rgb*=1.045+specks-dampStone.x*mix(.16,.60,daylight);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float dryStone=roughnessFactor+.093+.43*specks;
      float wetStone=.274+.18*roughnessFactor+.22*specks+.072*daylight;
      roughnessFactor=clamp(mix(dryStone,wetStone,dampStone.x),.26,.84);
    `).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Break up broad sun glare on the porous stone. Preserve pinprick
      // highlights on the wet ridges and leave the reflected shop lights alone.
      float beads=smoothstep(.05,.68,dampStone.x+.95*specks);
      reflectedLight.directSpecular*=mix(1.,.45+.32*beads,daylight);
    `)
  }
  material.userData.night=enabled=>{
    daylight.value=+!enabled
    material.roughness=enabled?.66:.83
    material.color.set(enabled?0xb2b6c2:0x999a9c)
  }
  return material
}
const arrow=()=>canvasTexture(1024,512,(c,w,h)=>{
  c.fillStyle='#fff';c.strokeStyle='#fff';c.lineWidth=22
  c.textAlign='center';c.textBaseline='middle'
  c.font='900 145px Malgun Gothic, sans-serif'
  c.fillText('버',128,135);c.fillText('스',128,374)
  c.font='bold 152px Arial'
  c.fillText('50',384,256)
  c.beginPath();c.ellipse(384,256,112,162,0,0,Math.PI*2);c.stroke()
  for(let x of [640,896]){
    c.fillRect(x-18,139,36,334)
    c.beginPath();c.moveTo(x,20);c.lineTo(x-87,198);c.lineTo(x,151);c.lineTo(x+87,198);c.closePath();c.fill()
  }
  c.fillRect(802,308,95,29);c.beginPath();c.moveTo(775,322);c.lineTo(844,248);c.lineTo(828,322);c.lineTo(844,396);c.fill()
})
export function addRoads(scene,data,solids){
  const asphalt=textures.load('/road.jpg')
  asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.colorSpace=T.SRGBColorSpace
  asphalt.anisotropy=8;asphalt.repeat.set(352,352)
  const base=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshLambertMaterial({map:asphalt,color:0x9cabb9}))
  base.rotation.x=-Math.PI/2;base.receiveShadow=true;scene.add(base)
  const paving=granite(asphalt)
  const slabs=new Surface(),curbs=new Surface(),marks=new Surface(),words=new Surface(),strips=new Surface()
  const curbColor=new T.Color(0x8d8780)
  const segments=[]
  for(const rings of data.blocks){
    slabs.roof(rings,.15,white,4.2)
    for(const l of rings)edges(l,(a,b,c,d)=>{
      curbs.quad(a,b,c,d,-.05,.15,undefined,curbColor)
      if(Math.abs(d-b)>22 && Math.abs(Math.abs(a)-18)<.1 && Math.abs(c-a)<.1)
        segments.push({x1:a,z1:b,x2:c,z2:d,nx:Math.sign(a),nz:0})
      if(Math.abs(c-a)>22 && Math.abs(Math.abs(b)-14.5)<.1 && Math.abs(d-b)<.1)
        segments.push({x1:a,z1:b,x2:c,z2:d,nx:0,nz:Math.sign(b)})
    })
  }
  const footway=slabs.build(scene,paving)
  footway.userData.night=paving.userData.night
  footway.name='Sidewalk stone'
  curbs.build(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  addStreetProps(scene,segments,data.exits,solids)
  // Road paint is one surface, with markings projected along each traffic direction.
  const yellow=new T.Color(0xffb724),chalk=new T.Color(0xe9e9df),blue=new T.Color(0x008fe6)
  const paint=(s,north,u,v,w,h,color=chalk,kind=-1,y=.022)=>{
    const part=kind<0?(color===red?strips:marks):words,i=part.p.length/3
    for(const [xi,zi] of [[0,0],[1,0],[1,1],[0,1]]){
      const x=s*(u+(xi-.5)*w),z=s*(v+(.5-zi)*h)
      part.vertex(north?x:-z,y,north?z:x,(kind+xi)/4,zi,color)
    }
    part.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  const red=new T.Color(0x963e39)
  for(const north of [true,false])for(const s of [-1,1]){
    const lane=(...args)=>paint(s,north,...args)
    const end=north?(s===1?574:758):s===1?510:679
    const width=north?18:14.5
    const outbound=north?(s===1?758:574):s===1?679:510
    // Keep right-hand traffic markings oriented in the direction of travel
    // on both approaches and departures, including the far side of the junction.
    for(const dir of [1,-1]){
      const to=dir===1?end:outbound,len=to-27,mid=dir*(to-len/2)
      if(north){
        if(s*dir===1){
          lane(1.97,mid,3.38,len,red,-1,.008)
          lane(3.73,mid,.17,len,blue)
        }else for(let v=32;v<to;v+=12)lane(3.73,v*dir,.17,6,blue)
        for(let v=39;v<to;v+=72)lane(1.95,v*dir,2.45,6,chalk,0)
      }
      lane(.14,mid,.14,len,yellow)
      lane(width-.33,mid,.14,len,yellow)
      for(let u=north?7.2:3.7;u<width-1;u+=3.5){
        lane(u,39.4*dir,.14,21)
        for(let v=55;v<to;v+=9)lane(u,v*dir,.14,3.4)
      }
      for(let u=north?5.45:1.95;u<width;u+=3.5){
        for(let v=36;v<to;v+=104)lane(u,v*dir,2.1,6.35,chalk,dir===1&&u<6?3:2)
        for(let v=86;v<to;v+=208)lane(u,v*dir,2.23,5.1,chalk,1)
      }
    }
    for(let u=.65;u<width-.1;u+=1.02)lane(u,24,.53,6)
    for(let u=-.65;u> -width+.1;u-=1.02)lane(u,24,.53,6)
    lane(width/2,29,width-.7,.46)
    for(let u=north?7.2:3.7;u<width-1;u+=3.5){
      for(let v=-18;v<20;v+=4)lane(u,v,.12,1.05)
    }
    for(let v=142;v<end-34;v+=158){
      for(let u=-width+.75;u<width;u+=1.2)lane(u,v,.55,4.6)
      lane(width/2,v+4,width-.74,.32)
      lane(-width/2,v-4,width-.74,.32)
    }
  }
  marks.build(scene,new T.MeshLambertMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1}))
  strips.build(scene,new T.MeshLambertMaterial({vertexColors:true}))
  words.build(scene,new T.MeshLambertMaterial({map:arrow(),alphaTest:.4,polygonOffset:true,polygonOffsetFactor:-2}))
  return base
}
