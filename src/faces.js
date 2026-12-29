import * as T from 'three'
import {textures} from './street-art.js'
import {auxiliaryDetail} from './auxiliary-detail.js'

// Local coordinates in millimetres, looking along +Z. The six original skin
// samples share one sRGB atlas. Only the centre of each is used for albedo.
// Centre x, eye y, nose base, lip seam, chin, pixels/mm, jaw and temple widths.
const features=[
  [263,187,303,361,474,2.16,1.055,1.01],
  [771,197,308,368,477,2.13,.97,.985],
  [1286,192,309,370,480,2.24,.965,.987],
  [265,706,820,883,994,2.22,1.07,1],
  [771,714,829,882,991,2.14,.944,.984],
  [1294,703,817,882,994,2.25,1.028,.987]
]
// Half distance between the irises in each original atlas portrait (mm).
// Keep the reflections, gaze and lid morph centred on the same sample.
const eyeCentre=[34.2,34.1,34,33.8,34,34]
const {sin,cos,PI,exp,abs,min,max}=Math
const {lerp,smoothstep}=T.MathUtils
const bell=x=>exp(-x*x)
const skull=[
  // y, lateral radius, sagittal radius, forward offset
  [3,3,4,61],[6,22,27,59],[9,31,39,54],[12,38,47,50],[20,50,59,42],[32,62,72,28],
  [48,71,83,18],[62,77,88,14],[84,84,94,8],[103,88,98,5],[125,90,99,3],
  [143,91,100,4],[155,92,102,4],[174,92,104,1],[192,91,103,-1],
  [214,83,98,-2],[234,70,80,-4],[249,44,52,-5],[258,1,1,-5]
]

function rowAt(y) {
  const i=skull.findIndex(r=>r[0]>=y)
  if(i<=0)return skull[i===0?0:skull.length-1]
  const a=skull[i-1],b=skull[i],u=(y-a[0])/(b[0]-a[0])
  // Cubic tangents keep a continuous silhouette as the camera passes the jaw.
  const l=skull[Math.max(0,i-2)],r=skull[Math.min(skull.length-1,i+1)]
  return a.map((v,k)=>{
    const da=(b[k]-l[k])/(b[0]-l[0]),db=(r[k]-a[k])/(r[0]-a[0])
    return lerp(v,b[k],u*u*(3-2*u))+u*(1-u)*(b[0]-a[0])*((1-u)*da-u*db)
  })
}

// Continuous cheeks, orbital cavities, eyelids, brow, nasal bridge and lips.
// Depth and shading follow the geometry under changing sun and street lights.
function relief(x,y,id) {
  const u=abs(x), eye=(u-34)/23
  const nose=bell(x/12)*bell((y-109)/26)*13 + bell(x/13)*bell((y-94)/10)*14
    +bell((u-14)/6)*bell((y-90)/6)*8
  const orbit=bell(eye)*(-6*bell((y-129)/15)+4*bell((y-127)/6)+5*bell((y-148)/9))
  const cheek=9*bell((u-48)/24)*bell((y-101)/22)
    - (id===0?4:2)*bell((u-24-.38*(83-y))/4)*bell((y-69)/18)
  const lips=bell(x/24)*(5*bell((y-61)/4)+6*bell((y-52)/5)-2*bell((y-42)/6))
  return nose+orbit+cheek+lips+2.6*bell(x/31)*bell((y-24)/13)
}

let atlas
export function skinAtlas() {
  if(!atlas){
    atlas=typeof document==='undefined'?new T.Texture():textures.load('/residents.png')
    atlas.colorSpace=T.SRGBColorSpace
    atlas.anisotropy=4
  }
  return atlas
}

function faceRow(id,y){
  const [cx,ey,ny,my,cy,px,jaw,temple]=features[id]
  const [,w,d,z0]=rowAt(y)
  const width=w*lerp(jaw,temple,smoothstep(y,24,115))
  const py=y<=57?lerp(cy,my,(y-6)/51):y<=84?lerp(my,ny,(y-57)/27):
    y<=128?lerp(ny,ey,(y-84)/44):ey-(y-128)*px
  const v=1-T.MathUtils.clamp(py,ey-170,cy+3)/1024
  return angle=>{
    const c=cos(angle),x=width*sin(angle),u=abs(x),front=smoothstep(c,.08,.65)
    const z=z0+d*c+front*relief(x,y,id)
    const temples=smoothstep(u,48,74)*smoothstep(y,143,166)
    const strength=smoothstep(c,.31,.67)*smoothstep(y,5,17)*(1-smoothstep(y,182,203))*(1-temples)
    const col=cx+px*x*(1-.19*smoothstep(u,48,95)-.078*(1-smoothstep(y,18,72)))
    return {x,z,front,strength,tex:[col/1536,v]}
  }
}

// Lower resolution surface for passing pedestrians. Bake it into the existing
// head joint and use the third finish channel for skin coverage.
export function streetFace(g,style,tone){
  const id=[2,1,5,4,3,1][style]
  const levels=[5,11,19,32,44,52,57,62,74,84,88,94,101,112,121,128,137,148,161,178,200,220,240,257]
  const sides=32
  for(let j=0;j<levels.length;j++){
    const y=levels[j],sample=faceRow(id,y)
    for(let k=0;k<=sides;k++){
      const t=k*2*PI/sides-PI
      const {x,z,strength,tex}=sample(t-.56*sin(t))
      const i=g.vertex([-x*.000925,1.513+y*.00093,-.012-z*.000958],[tone,.71,0,strength],tex)
      if(j&&k)g.indices.push(i-sides-2,i-sides-1,i,i-sides-2,i,i-1)
    }
  }
}

function skinMaterial(skin,look,id) {
  const m=new T.MeshStandardMaterial({color:skin,map:skinAtlas(),roughness:.615,vertexColors:true})
  const density=features[id][5]
  const eyeFit={value:new T.Vector3(eyeCentre[id],1536/density,1024/density)}
  // R feathers the temples into the skin. G carries occlusion outside the
  // lips and the distance to the lower lip inside the recessed mouth.
  m.onBeforeCompile=shader=>{
    shader.uniforms.glance=look
    shader.uniforms.eyeFit=eyeFit
    shader.vertexShader='varying vec3 bindFace;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n bindFace=position;')
    shader.fragmentShader='varying vec3 bindFace; uniform vec4 glance; uniform vec3 eyeFit;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      float frontSkin=smoothstep(53.,70.,bindFace.z);
      vec2 orbit=vec2(abs(bindFace.x)-eyeFit.x,bindFace.y-128.);
      // Follow the sloping lids. Keep the canthi fixed as the irises
      // turn, and move the reflection by the very same sampled offset.
      float eyeBand=(1.-smoothstep(8.,17.,abs(orbit.x)))*frontSkin;
      float slant=orbit.y-.086*orbit.x;
      float curve=.012*orbit.x*orbit.x;
      float cornea=(1.-smoothstep(3.08,5.45,abs(slant)+curve))*eyeBand;
      vec2 shift=glance.xy*cornea;
      vec2 uv=vMapUv-shift;
      vec3 sampleSkin=texture2D(map,uv).rgb;
      vec3 albedo=sampleSkin*vec3(.97,.924,.901);
      vec2 iris=vec2(sign(bindFace.x)*orbit.x,orbit.y)-shift*eyeFit.yz;
      float radiusSq=dot(iris,iris);
      float darkIris=(1.-smoothstep(.074,.21,sampleSkin.g))*cornea;
      float irisEdge=smoothstep(12.,26.,radiusSq)*(1.-smoothstep(26.,43.,radiusSq));
      float lowerIris=smoothstep(.4,3.7,-iris.y)*(1.-smoothstep(17.,30.,radiusSq));
      albedo*=1.-.2*darkIris*irisEdge;
      albedo+=vec3(.017,.0085,.003)*darkIris*lowerIris;
      float lid=1.-smoothstep(.24,2.14,abs(slant+curve-4.22));
      albedo*=1.-.155*eyeBand*lid;

      vec2 mouth=bindFace.xy-vec2(0.,57.);
      vec2 lipUV=mouth/vec2(28.,11.);
      float lip=(1.-smoothstep(.22,.94,dot(lipUV,lipUV)))*frontSkin*(1.-vColor.b);
      float lowerLip=lip*smoothstep(.65,4.5,-mouth.y);
      vec2 noseUV=(bindFace.xy-vec2(0.,111.))/vec2(19.,42.);
      vec2 cheekUV=(orbit-vec2(12.,-25.))/vec2(29.,23.);
      float bridge=(1.-smoothstep(0.,.62,dot(noseUV,noseUV)))*frontSkin;
      float cheek=(1.-smoothstep(0.,.68,dot(cheekUV,cheekUV)))*frontSkin;
      float pores=sampleSkin.r-texture2D(map,uv,1.5).r;
      float skinDetail=vColor.r*(1.-cornea)*(1.-vColor.b);
      albedo*=1.+clamp(pores*.96,-.087,.087)*skinDetail;
      albedo*=mix(vec3(1.),vec3(1.068,.981,.96),cheek);
      albedo*=mix(vec3(1.),vec3(.953,.917,.926),lip-lowerLip);
      diffuseColor.rgb = mix(diffuseColor.rgb,albedo,vColor.r)*vColor.g;
      float centre=1.-smoothstep(13.,24.,abs(bindFace.x));
      float groove=smoothstep(.34,.50,abs(fract(bindFace.x/7.1)-.5));
      // The upper lip shades the incisors on small syllables. Without
      // this, even a nearly closed mouth exposes a bright white seam.
      float edge=.52+.076*groove+(1.-centre)*.23;
      float enamel=smoothstep(edge-.04,edge+.045,vColor.g)*centre*glance.w;
      float depthShade=(1.-smoothstep(.68,1.,vColor.g)*.54)*(.72+.28*centre);
      float tongue=(1.-smoothstep(.08,.37,vColor.g))*centre;
      vec3 cavity=mix(vec3(.027,.004,.005)+vec3(.078,.017,.016)*tongue,
        vec3(.404,.337,.28)*(.99-.22*groove)*depthShade,enamel);
      diffuseColor.rgb = mix(diffuseColor.rgb,cavity,vColor.b);
    `).replace('#include <color_fragment>','').replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float skinRoughness=roughnessFactor-.055*lip-.112*lowerLip-.109*bridge-.024*cheek;
      roughnessFactor=mix(skinRoughness-clamp(pores*.82,-.064,.053)*skinDetail,.36,cornea*glance.z);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Use only the fine residual in the skin sample. Fade it out before
      // it can shimmer, and keep it off the cornea and the mouth interior.
      vec2 faceStep=fwidth(orbit);
      float pixelSpan=max(.38,.5*(faceStep.x+faceStep.y));
      float reliefWeight=skinDetail*(1.-smoothstep(.85,2.3,pixelSpan));
      vec2 poreSlope=clamp(vec2(dFdx(pores),dFdy(pores)),vec2(-.06),vec2(.06));
      normal=normalize(normal-vec3(poreSlope*(.45*reliefWeight),0.));
    `).replace('#include <opaque_fragment>',`
      // Warmth at grazing angles, particularly at the edge of the cheeks.
      float wrap=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight+=diffuseColor.rgb*vec3(.172,.088,.066)*wrap*wrap*smoothstep(4.,30.,bindFace.y)*(1.-vColor.b);
      // Spread a small reflection over its projected pixel footprint and
      // attenuate it as the face recedes. The tear line curves upwards at
      // both corners. The lid control extinguishes both during each blink.
      vec2 glint=iris-vec2(-.94,1.72)-.86*normal.xy;
      float shine=1.-smoothstep(.11,1.03+.53*pixelSpan,length(glint*vec2(1.,1.24)));
      shine/=1.+.24*pixelSpan*pixelSpan;
      float tearY=slant-curve+4.06;
      float tear=(1.-smoothstep(.08,.45+pixelSpan*.26,abs(tearY)))*eyeBand;
      float visible=glance.z*(1.-smoothstep(3.2,6.3,pixelSpan))*smoothstep(.12,.54,1.-wrap);
      // Adapt the reflection to the local sky and shop lighting.
      vec3 weights=vec3(.28,.56,.16);
      float sky=dot(reflectedLight.indirectDiffuse,weights)/max(.009,dot(diffuseColor.rgb,weights));
      vec3 reflection=mix(vec3(.126,.162,.21),vec3(.63,.66,.69),clamp(2.08*sky,0.,1.));
      outgoingLight+=reflection*visible*(shine*cornea+.045*tear);
      #include <opaque_fragment>
    `)
  }
  return m
}

export function attachFace(parent,id,skin) {
  const level=[3,6,9,12,16,20,24,28,32,36,39,42,45,48,50,52,54,56,57,57,57,57,
    58,60,62,64,66,68,71,74,77,80,82,84,86,88,90,92,94,96,98,101,104,107,
    110,113,116,118,120,122,124,126,128,130,132,134,136,138,140,143,146,149,
    152,155,158,162,166,170,174,178,182,187,192,198,204,210,214,220,226,232,238,244,249,254,258]
  const start=level.indexOf(57)
  const pos=[],uv=[],shade=[],open=[],smile=[],brow=[],blinkShape=[],purse=[],seal=[],tri=[]
  const around=112
  for(const [j,y] of level.entries()){
    const sample=faceRow(id,y)
    const inside=j===start+1||j===start+2
    for(let k=0;k<around;k++){
      // Extra samples near the eyes, nose and lips.
      const t=2*PI*k/around
      const {x,z,front,strength,tex}=sample(t-.53*sin(t)),u=abs(x)
      const corner=(id===4?4:1.4)*smoothstep(u,0,31)*bell((y-57)/12)*front
      const jawline=front*(1-smoothstep(u,16,79))*(1-smoothstep(y,25,57))
      const opening=(j<=start+1?1:0)*front*(1-smoothstep(u,9,28))*bell((y-57)/24)
      const drop=.9*jawline+opening*(1-.77*jawline)
      const chin=1-smoothstep(y,8,55)
      const eyeX=u-eyeCentre[id],q=y-128
      const width=front*(1-smoothstep(abs(eyeX),8,19))
      const height=q>0?7:5.8
      const cover=width*(1-smoothstep(abs(q),height,18))
      const aperture=(id===0?.075:.048)*q*cover
      const dome=.51*bell(eyeX/7.6)*bell(q/4.7)*front
      // Bake the rolled rims and a shallow hollow below the lower lid
      // into the existing two-millimetre rows. Keep the crease outside
      // the moving iris and let it flatten as the eye closes.
      let lidDepth=0,lidShade=1
      if(abs(q)<23&&abs(eyeX)<30&&front>0){
        const slant=q-.086*eyeX,curve=.012*eyeX*eyeX
        const upper=slant+curve-4.6,lower=slant-curve+4.4
        const crease=width*bell((upper-3.1)/1.75)
        const trough=front*bell((eyeX-2)/17)*bell((lower+5.1)/3.1)
        const canthus=front*bell((abs(eyeX)-14)/3.4)*bell(slant/2.6)
        const rim=width*(.43*bell(upper/1.52)+.53*bell(lower/1.79))
        lidDepth=rim-.36*crease-(id===0?.58:.27)*trough-.52*canthus
        lidShade+=.048*rim-.074*crease-(id===0?.075:.052)*trough-.12*canthus
      }
      // A shallow philtrum and two peaks on the upper lip blend back into
      // the cheek. The same relief is shared by all four mouth seam rows.
      let lipDepth=0,lipShade=1
      if(y>=30&&y<=94&&front>0){
        const philtrum=bell((y-71)/7.6)*(.76*bell((u-5.8)/3)-.51*bell(u/3.6))
        const bow=bell((y-63)/3.5)*bell((u-6.3)/4.9)
        const corners=bell((u-24)/4.8)*bell((y-57)/3.6)
        const crease=bell(u/17.5)*bell((y-43)/4.1)
        const seam=bell((y-57)/1.51)*(1-smoothstep(u,19,28))
        const nostril=bell((y-85)/3.5)*bell((u-9)/8)
        const wing=bell((y-89)/5.9)*bell((u-18)/3.6)
        lipDepth=front*(philtrum+.72*bow-.86*corners-.48*crease-.48*nostril-.38*wing)
        lipShade-=front*(.15*corners+.164*crease+.116*seam+.143*nostril+.061*wing)
      }
      pos.push(x,y+corner+chin*smoothstep(u,24,69)*3.8+aperture,z+dome+lipDepth+lidDepth)
      open.push(0,-12.3*drop,-3.7*drop)
      const contour=front*bell((y-57)/15)*(1-smoothstep(u,16,40))
      purse.push(-x*.22*contour,(y-57)*.07*contour,5.1*contour)
      seal.push(-.046*x*contour,-.27*(y-57)*contour,1.62*contour)
      const side=Math.sign(x)
      const lift=front*bell((u-27)/15)*bell((y-57)/14)
      // A smile lifts the cheek into the outer eye and deepens the
      // fold beside the mouth. Move the two lid margins
      // together so that smiling through a blink cannot invert them.
      const cheek=front*bell((u-46)/23)*bell((y-96)/21)
      const cheekLift=lerp(2*cheek,.55*front*bell((u-42)/19),cover)
      const fold=front*bell((u-25-.32*(77-y))/4.8)*bell((y-72)/14)
      const bias=side*(id===3?-.32:id===4?.22:.16)
      smile.push(side*3.4*lift,(5.4+bias)*lift+cheekLift,2.9*cheek-2.1*lift-.64*fold)
      const arch=front*bell((u-34)/26)*bell((y-148)/10)
      brow.push(-side*.35*arch,arch*(x>0?4.2:2.75)+.23*cover,arch*.55)
      // Close the palpebral opening within the face itself. The upper
      // lid travels farther, leaving the crease just below the eye centre.
      // Keep the rows ordered so the lids can't invert at full closure.
      const shift=-.95*q-1.7+.87*(eyeX/16)**2+.052*eyeX
      const point=relief(x,126.3,id)-relief(x,y,id)
      blinkShape.push(0,shift*cover-aperture,(point+.6-lidDepth)*cover-dome)
      const eyeSocket=bell(eyeX/24)*bell((y-130)/10)*front
      const hairline=front*smoothstep(y,145,180)
      const occlusion=(.43+.57*smoothstep(y,4,25))*(1-.052*eyeSocket-.29*hairline)*lipShade*lidShade
      // Carry some of the original pores and colour around the jaw. Fade
      // before the ears and avoid pulling any hair into the temples.
      const edge=.51*smoothstep(y,13,35)*(1-smoothstep(y,115,149))
      const portrait=lerp(strength,max(strength,front),edge)
      shade.push(portrait,inside?(j===start+1?0:1):occlusion,inside?1:0)
      uv.push(...tex)
      if(j>0){
        const i=j*around+k,l=j*around+(k+1)%around
        tri.push(i-around,l-around,i,l-around,l,i)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(shade,3))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  // The inside of the mouth starts completely closed. Its two rows have
  // zero area until the jaw opens, so supply their outward normals directly.
  const normals=geo.attributes.normal
  for(let k=0;k<around;k++){
    for(const row of [start+1,start+2]){
      const i=row*around+k
      normals.setXYZ(i,normals.getX(i+2*around),normals.getY(i+2*around),normals.getZ(i+2*around))
    }
  }
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[open,smile,brow,blinkShape,purse,seal].map(data=>new T.Float32BufferAttribute(data,3))
  // XY is the gaze offset. Z and W are the exposed fractions of the
  // eye reflection and upper teeth, computed once per expression.
  const look={value:new T.Vector4(0,0,1,0)}
  const skullMesh=new T.Mesh(geo,skinMaterial(skin,look,id))
  // Preserve the lip seam and wrap around the back of the skull. All
  // blend shapes stay live in the reflection, with fewer intermediate rows.
  const coarse=[]
  for(let row=0;row<level.length-1;){
    const next=Math.min(row+(row>=start&&row<start+3?1:2),level.length-1,row<start?start:Infinity)
    for(let k=0;k<around;k+=2){
      const h=(k+2)%around,a=row*around,b=next*around
      coarse.push(a+k,a+h,b+k,a+h,b+h,b+k)
    }
    row=next
  }
  auxiliaryDetail(skullMesh,tri,coarse)
  skullMesh.scale.setScalar(.001)
  skullMesh.name='facial-surface'
  skullMesh.castShadow=skullMesh.receiveShadow=true
  parent.add(skullMesh)
  return (time,talk=0,gaze=0,down=0,gesture=0,speech=null,greeting=0)=>{
    const phase=time*1.56+id*2.4+.33*sin(time*.57)
    const blink=smoothstep(sin(phase),cos(phase)>0?.985:.974,.9987)*(1-greeting)
    const active=speech?.accent||0,round=speech?.round||0
    const dart=Math.tanh(5*sin(time*1.97+.5*sin(time*1.27)))
    const laugh=(id===0?.19:id===3?.53:.35)+.067*sin(10*time+.33*id)
    const jaw=lerp((speech?.open||0)*talk,laugh,greeting)
    skullMesh.morphTargetInfluences[0]=jaw
    const grin=min(1,.16+.14*sin(time*1.55)+.36*abs(gaze)+.16*talk+.43*gesture+.79*greeting)*(1-.55*round)
    skullMesh.morphTargetInfluences[1]=grin
    skullMesh.morphTargetInfluences[2]=min(1,.04+.55*gesture+.25*abs(gaze)+.49*active*talk+.48*greeting)
    const closure=max(blink,.23*down+.12*grin+.067*greeting)
    skullMesh.morphTargetInfluences[3]=closure
    look.value.set((.0042*gaze+.00067*dart)*(1-.93*greeting)+.00028*talk*active,
      .00034*sin(time*3.5)-.0024*down,1-smoothstep(closure,.32,.82),smoothstep(jaw,.085,.385))
    skullMesh.morphTargetInfluences[4]=round*talk
    skullMesh.morphTargetInfluences[5]=(speech?.seal||0)*talk
    return blink
  }
}
