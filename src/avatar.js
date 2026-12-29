import {attachFace} from './faces.js'
import * as T from 'three'
import {avatarMaterial,panelUV} from './avatar-textures.js'

const {sin,cos,abs,min,max,pow,PI,sqrt,acos,atan2}=Math
const {lerp,clamp,damp,smoothstep}=T.MathUtils
const tau=PI*2
const vec=p=>new T.Vector3(...p)
const between=(a,b,t)=>a.map((n,i)=>lerp(n,b[i],t))
const sides=[-1,1]
const skin=0xd49979, hair=0x211e20, charcoal=0x22252b
const shell=0xebe7dd, thread=0xb5ad9f, rib=0xd0cabc, denim=0x405c76
const dark=0x151820, steel=0x8f979f, orange=0xed5a2b, sole=0xe6e3da

// All garment, face and hair surfaces are bound to the same continuous rig.
// Each vertex blends between adjacent joints through the elbows and knees.
class Tailor {
  position=[]
  color=[]
  uv=[]
  edges=[]
  fabric=null
  skinIndex=[]
  skinWeight=[]
  index=[]
  colors=new Map()
  bone=0
  skin=null
  vertex(p,color,shade=1) {
    const n=this.position.length/3
    this.position.push(...p)
    if (!this.colors.has(color)) this.colors.set(color,new T.Color(color))
    const c=this.colors.get(color)
    this.color.push(c.r*shade,c.g*shade,c.b*shade)
    const [a,b=0,t=0]=this.skin?this.skin(p):[this.bone]
    this.skinIndex.push(a,b,0,0)
    this.skinWeight.push(1-t,t,0,0)
    return n
  }
  grid(rows,cols,color,at,closed=false) {
    const stride=cols+1
    const panel=this.fabric??(color===skin?'skin':color===steel?'metal':color===rib?'rib':'solid')
    for(let j=0;j<=rows;j++) for(let i=0;i<stride;i++) {
      // Extra rings at a compressed seam retain the swatch coordinates
      // of the surrounding cloth rather than stretching the weave.
      const [x,y,z,value,v=j/rows]=at(i/cols,j/rows,i,j)
      const k=this.vertex([x,y,z],color,value)
      this.uv.push(...panelUV(panel,i/cols,v))
      if(closed&&i===cols)this.edges.push([k-cols,k])
      if(j && i) {
        const l=k-1
        this.index.push(l-stride,k-stride,k,l-stride,k,l)
      }
    }
  }
  // Horizontal elliptical sections [height, radius X, radius Z, offset Z, offset X, occlusion].
  loft(cx,mat,sections,count=16,deform=null) {
    this.grid(sections.length-1,count,mat,(u,v,i,j)=>{
      const [y,w,d,z=0,x=0,ao=1]=sections[j],a=u*tau
      const p=[cx+x+sin(a)*w,y,z-cos(a)*d,ao]
      return deform?deform(p,a,j,v):p
    },true)
  }
  ellipsoid(c,size,mat,cols=10,rows=6,tilt=0) {
    this.grid(rows,cols,mat,(u,v)=>{
      const a=u*tau,b=(v-.5)*PI
      const x=sin(a)*cos(b)*size[0],y=sin(b)*size[1]
      return [c[0]+x*cos(tilt)-y*sin(tilt),c[1]+y*cos(tilt)+x*sin(tilt),c[2]-cos(a)*cos(b)*size[2]]
    },true)
  }
  // A path can specify a different radius at every sample.
  cord(points,radius,color,segments=5) {
    let axis=null
    const ring=points.map((p,i)=>{
      const dir=vec(points[min(i+1,points.length-1)]).sub(vec(points[max(0,i-1)])).normalize()
      if(!axis) axis=abs(dir.x)>.8?new T.Vector3(0,1,0):new T.Vector3(1,0,0)
      const normal=dir.clone().cross(axis).normalize()
      axis=normal.clone().cross(dir).normalize()
      return [vec(p),axis,normal,p[3]??radius]
    })
    this.grid(points.length-1,segments,color,(u,v,i,j)=>{
      const [p,a,b,r]=ring[j]
      return p.clone().addScaledVector(a,r*cos(u*tau)).addScaledVector(b,r*sin(u*tau)).toArray()
    },true)
  }
  stitches(points,radius,color,pitch=.009) {
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i]
      const n=Math.max(1,Math.round(vec(a).distanceTo(vec(b))/pitch))
      for(let j=0;j<n;j++) {
        this.cord([between(a,b,(j+.08)/n),between(a,b,(j+.74)/n)],radius,color,3)
      }
    }
  }
  build() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.skinIndex,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.skinWeight,4))
    g.setIndex(this.index)
    g.computeVertexNormals()
    // UV cuts need distinct texture coordinates but continuous surface normals.
    const n=g.attributes.normal, a=new T.Vector3(),b=new T.Vector3()
    for(const [i,j] of this.edges){
      a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,j)).normalize()
      n.setXYZ(i,a.x,a.y,a.z)
      n.setXYZ(j,a.x,a.y,a.z)
    }
    return g
  }
}

function skeleton() {
  const bones=[],origin=[]
  function joint(name,parent,x,y,z=0) {
    const bone=new T.Bone()
    bone.name=name
    const id=bones.length
    bone.position.set(x,y,z)
    origin.push(bone.position.clone())
    bones.push(bone)
    if(parent!==null) {
      bones[parent].add(bone)
      bone.position.sub(origin[parent])
    }
    return id
  }
  const pelvis=joint('hips',null,0,.949)
  const spine=joint('chest',pelvis,0,1.015)
  const neck=joint('head',spine,0,1.521,-.015)
  const bag=joint('sling',spine,.015,1.14,.208)
  const limbs=sides.map(s=>{
    const side=s<0?'L':'R'
    const thigh=joint('thigh.'+side,pelvis,s*.094,.949)
    const shin=joint('knee.'+side,thigh,s*.094,.51)
    const foot=joint('ankle.'+side,shin,s*.094,.094)
    const arm=joint('upperArm.'+side,spine,s*.217,1.407)
    const elbow=joint('elbow.'+side,arm,s*.217,1.105)
    const wrist=joint('hand.'+side,elbow,s*.217,.851)
    const fingers=joint('knuckles.'+side,wrist,s*.217,.751)
    const tips=joint('fingers.'+side,fingers,s*.217,.716)
    return {s,thigh,shin,foot,arm,elbow,wrist,fingers,tips}
  })
  return {bones,pelvis,spine,neck,bag,limbs}
}

function pants(g,rig) {
  g.bone=rig.pelvis
  g.loft(0,denim,[[.785,.11,.057,.006,0,.6],[.83,.165,.118,.013],[.909,.178,.129,.013],
    [.993,.168,.112],[1,.03,.023]],22)
  for(const {s,thigh,shin,foot} of rig.limbs) {
    g.skin=([,y])=>y>.833?[thigh,rig.pelvis,smoothstep(y,.833,.97)]:
      y>.395?[shin,thigh,smoothstep(y,.411,.603)]:[foot,shin,smoothstep(y,.091,.182)]
    const x=.094*s
    const denimProfile=[
      [.113,.075,.073,.004,0,.64],[.137,.075,.076,0,0,.94],[.147,.066,.07,0,0,.83],
      [.179,.078,.077,.007],[.19,.074,.073,.008,0,.7],[.223,.08,.079,.004],
      [.308,.072,.079,.009],[.402,.082,.092,.011],[.446,.079,.092,.004],
      [.472,.085,.092,-.003,0,.92],[.495,.08,.086,-.008,0,.88],[.524,.082,.098,-.004],
      [.552,.088,.094,.003],[.571,.086,.09,.002,0,.85],[.618,.089,.096,.005],
      [.741,.093,.107,.008],[.807,.093,.114,.009],[.871,.091,.107,.009],[.924,.08,.089,.01]]
    const wrinkles=(p,a,j)=>{
      const intensity=(j>1&&j<6)||(j>=8&&j<=13)?1:.22
      p[1]+=.019*sin(a*2+s+j*.72)*intensity
      p[0]+=sin(a*3+j*.86)*.0045*intensity
      p[2]+=.0045*cos(a*3+j*1.77)*intensity
      const crease=sin(j*2.4+cos(a*2)*1.27+s*.85)*intensity
      p[3]*=.91+.09*sin(a*4)*cos(j*.7)+.19*crease
      return p
    }
    g.fabric='denim'
    g.loft(x,denim,denimProfile,24,wrinkles)
    g.fabric=null
    g.cord(denimProfile.map(([y,w,,z],j)=>wrinkles([x+s*w,y,z,1],s*PI/2,j).slice(0,3)),.0025,0x516578)
    g.loft(x,0x42566a,[[.11,.076,.077,.004],[.115,.077,.078,.004],[.134,.077,.079,.002],[.137,.076,.077,.002]],16)
    // A fitted patch pocket sits over the curved seat, with two rows of
    // saddle stitching, copper rivets and a small woven selvage tab.
    function pocket(u,v) {
      const a=u*2-1
      const px=x+a*(.047+.006*v),py=.751+.102*v+.021*abs(a)*(1-v)
      const leg=.01+(.109+.009*sin(v*PI))*sqrt(1-((px-x)/.093)**2)
      const seat=.011+.122*sqrt(max(0,1-(px/.173)**2))*smoothstep(py,.761,.841)
      return [px,py,max(leg,seat)+.008+.003*sin(u*PI)]
    }
    g.fabric='bag'
    g.grid(4,8,0x334b65,pocket)
    g.fabric=null
    for(const t of [0,.052]) {
      const seam=[[t,1],[t,t],[.25,.013+t],[.5,t],[.75,.013+t],[1-t,t],[1-t,1]].map(([u,v])=>pocket(u,v))
      if(!t) g.cord(seam,.0026,0x1d3045)
      g.stitches(seam.map(([x,y,z])=>[x,y,z+.002]),.00123,0xb19468)
    }
    const mouth=Array.from({length:9},(_,i)=>pocket(i/8,.985))
    g.cord(mouth,.004,0x273d53)
    for (const u of [.051,.949]) g.ellipsoid(pocket(u,.938),[.0038,.0038,.0031],0xbb8151,6,4)
    if(s>0) g.cord([pocket(.99,.7),pocket(.995,.888)],.0042,0xcf4a24)
    g.skin=null
    g.bone=foot
    sneaker(g,x,s)
  }
}

function sneaker(g,x,s) {
  // Construct the last heel-to-toe, giving the sole a raised toe and bevel.
  const widths=[[-.211,.0001,.018,.066],[-.204,.044,.014,.076],[-.188,.06,.007,.087],
    [-.145,.068,.002,.098],[-.098,.066,.002,.124],[-.046,.059,.002,.163],
    [.006,.061,.002,.151],[.066,.059,.002,.139],[.09,.048,.005,.128],[.097,.0001,.008,.123]]
  for(const [mat,base] of [[0x29292b,0],[sole,.011],[0xd3d0c8,.04]]) {
    const shoe=base>.02
    g.fabric=shoe?'bag':null
    const edge=shoe?[[1,0],[.93,.3],[.77,.76],[.5,.96],[0,1],[-.5,.96],[-.77,.76],[-.93,.3],[-1,0]]:
      [[0,0],[.94,0],[1,.18],[1,.89],[.95,1],[-.95,1],[-1,.89],[-1,.18],[-.94,0]]
    g.grid(widths.length-1,edge.length-1,mat,(u,v,i,j)=>{
      const [z,w,y,top]=widths[j],[r,h]=edge[i]
      // The moulded sidewall picks up less light next to the outsole.
      // Shade the quarter under the trouser hem and the inset at the heel.
      const occlusion=1-.38*smoothstep(z,-.11,.009)*h
      const light=shoe?(.73+.32*smoothstep(h,0,.79))*occlusion*(j===2?.86:1):
        (.66+.34*smoothstep(h,0,.88))*(1-.13*smoothstep(z,.055,.085))
      return [x+r*w*(shoe?.94:1),base+y+h*(shoe?top-.04-y:base?.029:.011),z,light]
    })
  }
  g.fabric=null
  g.loft(x,0xf5f5ed,[[.106,.049,.054,.004],[.18,.046,.055,.003]],12)
  for (const dir of sides) {
    g.cord([[x+dir*.054,.083,.064],[x+dir*.059,.092,.019],[x+dir*.058,.07,-.042],
      [x+dir*.064,.058,-.106]],.0058,0x3a4047)
    g.cord([[x+dir*.05,.119,.069],[x+dir*.044,.126,.092],[x,.127,.099]],.009,orange)
    g.cord([[x+dir*.055,.054,.069],[x+dir*.045,.05,.091],[x,.047,.099]],.0029,0xb2afa8)
    g.cord([[x+dir*.051,.075,.068],[x+dir*.044,.09,.092],[x+dir*.015,.104,.099]],.0034,0xe9e5dd)
  }
  // Sample the two uppermost facets of the last. The old flat lace path
  // disappeared into the rising toe box when seen from the front.
  function vamp(z,r,lift=0){
    const j=widths.findIndex(row=>row[0]>=z)
    const a=widths[j-1],b=widths[j]
    const [,w,y,top]=between(a,b,(z-a[0])/(b[0]-a[0]))
    const h=abs(r)<=.5?1-.08*abs(r):.96-(abs(r)-.5)*(.2/.27)
    return [x+w*.94*r,.04+y+h*(top-.04-y)+lift,z]
  }
  const toe=Array.from({length:9},(_,i)=>{
    const r=(i-4)*.19
    return vamp(-.165+.039*r*r,r,.001)
  })
  g.cord(toe,.00185,0xb3ada1,4)
  g.fabric='rib'
  g.grid(5,2,0xb6b3aa,(u,v)=>[...vamp(-.144+.104*v,(u-.5)*.91,.002),.84-.33*v])
  g.fabric=null
  const laceRow=i=>-.133+i*.019
  for(const dir of sides) {
    g.grid(8,2,0xbebcb5,(u,v,i,j)=>[
      ...vamp(lerp(laceRow(0),laceRow(4),v),dir*(.36+.28*u),.0027),
      i===1?(j%2?.96:.38):.83
    ])
    for(let j=0;j<4;j++){
      const z=laceRow(j)
      g.cord([vamp(z,dir*.5,.004),vamp(z+.0095,0,dir===1?.011:.0065),
        vamp(laceRow(j+1),-dir*.5,.004)],.0037,0xf3eee3,4)
    }
  }
  g.cord([vamp(-.133,-.5,.004),vamp(-.133,0,.006),vamp(-.133,.5,.004)],.0034,0xeee9dd,4)
  g.cord([[x-.026,.084,.096],[x,.084,.102],[x+.026,.084,.096]],.006,0x5a5c5e)
}

// The main cut still sets the silhouette. A few interpolated cross
// sections on either side of the stitching control the loft of the fill.
function sectionAt(profile,j) {
  const i=Math.floor(j)
  return i===j?profile[j]:between(profile[i],profile[i+1],j-i)
}

function torso(g,rig) {
  g.bone=rig.spine
  g.skin=([,y])=>[rig.pelvis,rig.spine,smoothstep(y,.874,1.08)]
  g.loft(0,skin,[[1.357,.091,.082,.009,0,.64],[1.493,.061,.062,.004,0,.72],
    [1.54,.06,.064,-.006,0,.91],[1.565,.062,.064,-.009,0,.72],[1.619,.069,.065,-.018,0,.42]],18,
    (p,a,j)=>{p[3]*=.95+.092*cos(3*a+j*.4);return p})
  g.loft(0,0xf0ece4,[[.866,.185,.148],[.889,.187,.145],[.905,.179,.136]],20)
  g.loft(0,charcoal,[[.887,.183,.141],[.948,.18,.142],[1.077,.166,.134],
    [1.309,.19,.144,-.008],[1.378,.201,.137,-.004],[1.45,.156,.109],[1.482,.081,.08]],24)
  g.loft(0,0x303238,[[.893,.183,.143],[.904,.185,.145],[.948,.186,.143]],24)
  const coat=[
    [.926,.189,.149,0,.69],[.941,.197,.153,0,.9],[.973,.195,.154,0,.92],[.987,.204,.154,0,.84],
    [1.018,.209,.161,0,1],[1.056,.197,.156,0,.91],[1.081,.194,.156,.003,.82],[1.13,.191,.158,.004,.98],
    [1.236,.198,.156,0,1],[1.301,.21,.164,-.007,1],[1.35,.226,.16,-.003,.99],[1.411,.236,.142,.003,.95],
    [1.448,.202,.123,.007,.94],[1.465,.114,.106,.001,.76],[1.485,.077,.078,.002,.74]]
  const rows=[2,3,4,5,5.74,6,6.14,7,7.47,7.936,8,8.106,9,9.86,10,10.11,11,12,13,14]
  function panel(i,t,s) {
    const [y,w,d,z,ao]=sectionAt(coat,i)
    const a=t*PI+(1-t)*(.188+.14*smoothstep(y,1.212,1.471)+.135*smoothstep(1.015-y,0,.112))
    const center=smoothstep(t,.85,1)
    const side=s*(1-center)
    const hem=.24+.76*smoothstep(i,3,4)*(1-smoothstep(i,7,8))
    const ripple=(.0048*sin(6*a+i+side*.6)+.0026*cos(a*11+i*.7))*(i===0?.25:1)
    const fill=smoothstep(t,0,.068)*smoothstep(y,.978,1.024)*(1-smoothstep(y,1.35,1.414))
    const seam=min(abs(y-1.081),abs(y-1.236),abs(y-1.35))
    const pinch=1-smoothstep(seam,.001,.0064)
    const loft=smoothstep(seam,.002,.055)
    const dh=hem*(.011*sin(4*a+i+side)+.008*cos(a*2+i))-.012*t*t
      +fill*(.009*sin(a*2.9-.82)+.0032*cos(a*6+i*.82))
    // Strap tension compresses the diagonal across the chest. The fabric
    // relaxes either side of the band and tucks into the zipper tape.
    const px=s*w*sin(a)
    const strap=(1-smoothstep(t,.318,.5))*(1-smoothstep(abs(y+dh-1.195+.861*px-.75*px*px),.022,.057))
    const underarm=(1-smoothstep(abs(t-.45),.03,.18))*smoothstep(y,1.03,1.27)
    const zip=1-smoothstep(t,.009,.064)
    const rise=fill*(.0045*loft-.0046*pinch)-.0047*strap
    const chest=.0038*(1-smoothstep(t,.096,.242))*(1-smoothstep(abs(y-1.24),.04,.115))
    const x=s*(w+ripple+rise)*sin(a)
    const back=smoothstep(t,.51,.78)
    const bagShadow=1-smoothstep(abs(y-1.142+.385*x),.071,.149)
    const collarShadow=smoothstep(y,1.25,1.4)
    const aoBack=1-back*(.39*bagShadow+.32*collarShadow)
    const shadow=(1-.25*strap-.23*underarm-.18*zip)*(1-fill*(.27*pinch+.082*(1-loft)))
    const surface=.984+.086*sin(a*5+side*.7+i*.8)-.145*hem*cos(a*3+i*1.62)
    return [x,y+dh,z-(d+ripple+rise+chest)*cos(a),ao*aoBack*shadow*surface,i/(coat.length-1)]
  }
  for(const s of sides) {
    g.fabric='rib'
    g.grid(2,28,0xe2ddcf,(u,v,i,j)=>panel(j,u,s).slice(0,4))
    g.fabric='jacket'
    g.grid(rows.length-1,28,shell,(u,v,i,j)=>panel(rows[j],u,s))
    g.fabric=null
    for (const j of [1,2,10]) {
      const seam=Array.from({length:29},(_,i)=>panel(j,i/28,s).slice(0,3))
      g.cord(seam,j===10?.0027:.0019,thread,j===10?4:3)
      if(j!==1) g.stitches(seam.map(([x,y,z],i)=>{
        const a=.24+(PI-.24)*i/28,d=j===10?.005:.002
        return [x+s*d*sin(a),y+.0043,z-d*cos(a)]
      }),.00128,0xf4ecda,.012)
    }
    const yoke=[[13,.68],[12,.647],[11,.617],[10,.588],[9,.563],[8,.546]].map(([i,t])=>panel(i,t,s).slice(0,3))
    g.cord(yoke,.0024,0xa59e92,4)
    g.stitches(yoke.map(([x,y,z])=>[x-.004*s,y,z+.0025]),.00125,0xe3decb)
    const zip=coat.map((_,i)=>panel(i,0,s).slice(0,3))
    g.cord(zip,.005,0x928d84,4)
    g.cord(zip.map(([x,y,z])=>[x+s*.004,y,z-.003]),.002,0xe2e0db,4)
    g.cord(zip.map(([x,y,z])=>[x,y,z+.022]),.018,0xc3bbad)
    if(s>0){
      const [x,y,z]=zip[4]
      g.cord([[x,y+.004,z],[x,y-.002,z-.009]],.0058,steel,5)
      g.cord([[x,y,z-.009],[x-.004,y-.006,z-.011],[x+.001,y-.029,z-.013],
        [x+.009,y-.027,z-.013],[x+.005,y-.006,z-.011],[x,y,z-.009]],.0021,steel,4)
    }
    // Fold the pocket welt over the same curved panel, including the
    // stitched channel that passes partway through the opening.
    const welt=[[4.39,.124],[5,.141],[5.74,.164],[6,.17],[6.14,.179],[6.6,.204],[7.1,.262]]
    function pocket(j,i){
      const [row,mid]=welt[j],t=mid+(i-2)*.011
      const [x,y,z,shade]=panel(row,t,s),a=.188+(PI-.188)*t
      const d=[.0017,.0065,.004,.005,.0017][i]
      return [x+s*d*sin(a),y,z-d*cos(a),shade*[.76,1.03,.62,1,.81][i]]
    }
    g.grid(welt.length-1,4,shell,(u,v,i,j)=>pocket(j,i))
    g.cord(welt.map((_,j)=>pocket(j,2).slice(0,3)),.0025,0x847f76)
    g.cord([[s*.057,1.45,-.096],[s*.052,1.392,-.154],[s*.043,1.293,-.168],
      [s*.044,1.226+s*.021,-.161]],.0031,0xb9b8ac)
    g.cord([[s*.044,1.243+s*.021,-.161],[s*.044,1.223+s*.021,-.161]],.0034,steel)
  }
  // Hood folds gather behind the collar. Its edge is a rolled, doubled seam.
  g.fabric='hood'
  g.loft(0,0x1e2126,[[1.426,.128,.125,.009],[1.464,.14,.134,.016],
    [1.487,.129,.122,.01],[1.501,.09,.086,.004],[1.476,.06,.059]],24)
  g.loft(0,0x33373d,[[1.236,.02,.018,.163,0,.61],[1.257,.082,.047,.15,0,.83],
    [1.315,.14,.065,.136],[1.371,.15,.058,.138],[1.409,.173,.064,.118,0,.78],
    [1.451,.176,.069,.111],[1.485,.154,.052,.094],[1.506,.094,.038,.082],[1.482,.055,.038,.046]],22,
    (p,a,i)=>{p[1]+=.012*cos(3*a+i*.4);p[2]+=.008*sin(a*6+i);p[3]*=.9+.19*cos(4*a+i*.3);return p})
  g.cord([[-.152,1.466,.117],[-.123,1.43,.173],[-.055,1.395,.195],
    [.011,1.389,.202],[.078,1.41,.188],[.136,1.443,.162],[.151,1.463,.13]],.006,0x373941)
  g.cord([[.006,1.394,.201],[.009,1.34,.203],[.003,1.29,.196],[0,1.248,.189]],.0019,0x42444c)
  g.skin=null
  g.fabric=null
  sling(g,rig)
}

function sling(g,rig) {
  // Both halves of the strap wrap around the shoulder and meet at the hip.
  const straps=[
    [[-.173,1.462,-.044],[-.196,1.422,-.093],[-.172,1.371,-.128],[-.118,1.301,-.157],
      [-.047,1.236,-.173],[.063,1.157,-.17],[.124,1.105,-.138],[.185,1.059,-.087],[.208,1.051,-.024]],
    [[-.173,1.462,-.044],[-.178,1.467,.02],[-.182,1.441,.108],[-.173,1.396,.145],
      [-.15,1.341,.182],[-.108,1.279,.194],[-.066,1.235,.211]],
    [[.208,1.051,-.024],[.207,1.044,.017],[.189,1.036,.093],[.162,1.04,.147],[.113,1.059,.179]]]
  for(const [section,points] of straps.entries()) {
    // Keep the strap seated at the shoulder while its other end follows
    // the inertia of the pack. The chest-side belt remains snug.
    g.skin=([x,y,z])=>[rig.spine,rig.bag,section===0?0:
      section===1?1-smoothstep(y,1.247,1.39):smoothstep(z,.036,.177)]
    const path=points.map((p,i)=>{
      const tangent=vec(points[min(points.length-1,i+1)]).sub(vec(points[max(i-1,0)])).normalize()
      const outward=vec([p[0]*.66,max(0,p[1]-1.39)*3,p[2]*1.8]).normalize()
      const left=tangent.clone().cross(outward).normalize()
      return d=>vec(p).addScaledVector(left,d).toArray()
    })
    g.fabric='rib'
    g.grid(path.length-1,1,0x2d333d,(u,v,i,j)=>path[j]((u-.5)*.049))
    g.fabric=null
    for(const s of sides) {
      g.cord(path.map(f=>f(.023*s)),.0033,0x13161c)
      g.cord(path.map(f=>f(.017*s)),.0019,0x3e424a)
    }
  }
  g.skin=null
  g.bone=rig.bag
  const local=(x,y,z)=>[.015+x*.931+y*.365,1.14+y*.931-x*.365,.208+z-1.55*x*x]
  function shellBody(w,h,d,dy,mat) {
    // Rounded leather gusset, with a subtly bowed lid.
    const profile=[[.85,-.91],[.98,-.68],[1,.35],[.95,.78],[.88,.96],[.65,1.04],[.001,1.07]]
    g.grid(profile.length-1,32,mat,(u,v,i,j)=>{
      const f=a=>Math.sign(a)*pow(abs(a),.36)
      const [r,z]=profile[j]
      return local(w*f(sin(u*tau))*r,dy+h*f(cos(u*tau))*r,d*z)
    },true)
  }
  g.fabric='bag'
  shellBody(.164,.089,.055,.003,0x1b202a)
  shellBody(.149,.064,.062,-.009,0x343b46)
  g.fabric=null
  const path=(pts,r,mat)=>g.cord(pts.map(q=>local(...q)),r,mat)
  const zip=[[-.14,.049,.047],[-.105,.058,.056],[0,.063,.062],[.108,.058,.059],[.14,.048,.047]]
  path(zip,.0052,0x111319)
  g.stitches(zip.map(([x,y,z])=>local(x,y,z+.0047)),.00185,steel,.006)
  const border=[[-.137,.018,.058],[-.14,-.027,.057],[-.127,-.049,.058],[-.097,-.061,.061],
    [0,-.066,.062],[.101,-.06,.061],[.13,-.049,.053],[.14,-.019,.054],[.137,.016,.055]]
  path(border,.0025,0x191f29)
  g.stitches(border.map(([x,y,z])=>local(x,y,z+.0028)),.0013,0x77808a)
  path([[.095,.065,.057],[.111,.046,.075],[.104,.01,.078]],.004,steel)
  path([[.104,.035,.078],[.098,-.002,.079]],.006,0x16181c)
  path([[-.13,.024,.058],[-.05,.019,.068],[.045,.02,.068],[.115,.03,.059]],.002,0x65707f)
  path([[.121,-.054,.056],[.127,-.012,.061]],.0075,orange)
  // Brushed gunmetal webbing adjuster and rolled zipper pull.
  g.bone=rig.spine
  g.cord([[-.183,1.373,.167],[-.143,1.391,.174],[-.123,1.352,.195],
    [-.164,1.331,.189],[-.183,1.373,.167]],.004,steel,6)
  g.cord([[-.172,1.35,.185],[-.134,1.37,.189]],.0047,0x272729,6)
  g.bone=rig.bag
  path([[.102,.041,.078],[.111,.022,.081],[.105,.006,.082],[.098,.023,.08],[.102,.041,.078]],.0026,steel)
  // Embroidered angular monogram.
  for(let i=0;i<2;i++) {
    const x=-.109+i*.019
    path([[x,-.03,.064],[x+.014,-.009,.065],[x+.023,-.009,.065]],.0039,0xe1e1d9)
  }
  path([[-.137,-.04,.045],[-.111,-.065,.053],[0,-.076,.049],[.098,-.071,.047]],.0022,0x3b4046)
}

function sleeves(g,rig) {
  for(const {s,arm,elbow,wrist,fingers,tips} of rig.limbs) {
    g.skin=([,y,z])=>{
      if(y>1.373)return [arm,rig.spine,smoothstep(y,1.373,1.47)*.68]
      if(y<.944)return [wrist,elbow,smoothstep(y,.843,.90)]
      // Spread the bend across more cloth on the inside of the elbow.
      // A tight hinge would collapse the padding during a running stride.
      const ease=.08*smoothstep(-z,.008,.074)
      return [elbow,arm,smoothstep(y,1.028-ease,1.199+ease)]
    }
    const x=.217*s
    g.loft(x,rib,[[.832,.036,.044,0,0,.68],[.838,.041,.048,0,0,.97],
      [.882,.046,.053,0,0,.77],[.894,.043,.054,0,0,.46]],14)
    const sleeve=[
      [.871,.044,.053,0,0,.72],[.887,.062,.066],[.908,.067,.069],[.925,.059,.067,0,0,.82],
      [.947,.069,.074],[.993,.072,.079,.001],[1.044,.075,.081,.005],
      [1.087,.07,.082,.003,0,.87],[1.108,.077,.089,.007],[1.135,.075,.086,.007,0,.94],
      [1.165,.068,.08,.005],[1.198,.078,.082],[1.293,.081,.085],[1.363,.083,.09],
      [1.404,.077,.088,0,-s*.012],[1.43,.068,.077,0,-s*.024],
      [1.453,.048,.051,0,-s*.039],[1.461,.007,.009,0,-s*.066]]
      .map(([y,w,d,z=0,dx=0,ao=1])=>[y,w,d,z,dx,ao])
    const rows=[0,1,2,3,4,4.84,5,5.14,6,7,8,9,9.77,10,10.22,11,12,12.33,12.43,12.53,13,14,15,16,17]
    function crease(j,a){
      const [y,w,d,z,dx,ao]=sectionAt(sleeve,j)
      const inside=.5-.5*s*sin(a)
      const elbow=1-smoothstep(abs(y-1.102),.038,.132)
      const slack=1-smoothstep(y,1.205,1.352)
      const seam=min(abs(y-.993),abs(y-1.165),abs(y-1.3231))
      const pinch=1-smoothstep(seam,.001,.0068)
      const loft=smoothstep(seam,.003,.05)
      const fold=cos(3*a+j*1.2+s*.74),rake=sin(a*2+s+j*.96)
      const bunch=elbow*(.6+.4*cos(a))*sin(j*2.51+cos(a-s*.5))
      const height=y+(.003*(1-smoothstep(j,15,17))+.0095*slack)*rake+.015*elbow*s*sin(a)
      const rise=slack*(.0024*loft+.005*bunch+.0017*fold)-.0037*pinch
      const shade=ao*(1-.34*inside*inside*smoothstep(y,1,1.288))
        *(1-(j>12?.12:.245)*pinch-.07*(1-loft))
      const surface=.952+.111*sin(a*4+j*.8)+.091*fold+.16*bunch
      return [x+dx+sin(a)*(w+rise),height,z-cos(a)*(d+rise)+.005*slack*fold,
        shade*surface,j/(sleeve.length-1)]
    }
    // Keep the UV cut on the inside so the existing woven folds carry
    // across the leading edge of the forearm as it swings forward.
    g.fabric='sleeve'
    g.grid(rows.length-1,24,shell,(u,v,i,j)=>crease(rows[j],u*tau-s*PI/3),true)
    g.fabric=null
    g.cord(rows.map(j=>crease(j,s*2.012).slice(0,3)),.0019,thread,4)
    for(let i=0;i<11;i++){
      const a=i*tau/11
      g.cord([[x+.041*sin(a),.84,.047*cos(a)],[x+.045*sin(a),.879,.052*cos(a)]],.0012,0xaaa596,4)
    }
    if(s<0) {
      // The sleeve tab follows the curved outside face of the upper arm.
      const tab=(u,v)=>{
        const a=1.973+u*.65
        return [x-.087*sin(a),1.24+.053*v,-.092*cos(a)]
      }
      g.grid(2,5,0x363b40,tab)
      g.cord([tab(.114,.67),tab(.449,.67),tab(.858,.67)],.003,0xd9d8d2)
      g.cord([tab(.14,.32),tab(.324,.32)],.0038,orange)
      g.loft(x,dark,[[.811,.039,.046],[.831,.04,.046]],14)
      g.ellipsoid([x-.037,.819,.003],[.009,.022,.023],steel,14)
      g.ellipsoid([x-.041,.819,.003],[.008,.019,.019],dark,14)
    }
    g.skin=null
    g.bone=wrist
    g.loft(x,skin,[[.737,.012,.034,.003],[.759,.024,.045],[.791,.029,.044],
      [.817,.028,.035],[.87,.032,.038]],12)
    g.skin=([,y])=>y>.737?[fingers,wrist,smoothstep(y,.737,.762)]:
      [tips,fingers,smoothstep(y,.704,.734)]
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.020, end=[.684,.677,.686,.699][i]
      g.cord([[x,.762,z,.012],[x+s*.002,.738,z,.0112],[x-s*.001,.725,z,.0101],[x-s*.004,end+.022,z+.002,.0098],
        [x-s*.017,end+.005,z+.006,.009],[x-s*.022,end,z+.009,.002]],.009,skin,7)
    }
    g.skin=null
    g.cord([[x,.802,-.028,.018],[x-.016*s,.778,-.042,.016],
      [x-.026*s,.748,-.047,.013],[x-.029*s,.733,-.043,.003]],.014,skin,8)
  }
}

function head(g,rig) {
  g.bone=rig.neck
  const skull=new T.Group()
  skull.rotation.y=PI
  skull.position.set(0,.012,.002)
  skull.scale.set(.93,.91,1)
  rig.bones[rig.neck].add(skull)
  rig.expression=attachFace(skull,5,skin)
  for(const s of sides){
    g.ellipsoid([s*.082,1.624,-.004],[.015,.033,.019],skin,10,9,-s*.16)
    g.ellipsoid([s*.091,1.626,-.008],[.007,.02,.012],0xa76b58)
    g.cord([[s*.092,1.607,-.014,.003],[s*.097,1.627,-.006,.004],[s*.09,1.643,-.009,.002]],.004,skin)
  }
  // A cropped nape, longer crown, and fine tapered locks swept to each side.
  function cap(a,t) {
    const hairline=1.573+.134*smoothstep(cos(a),-.78,.94)+.018*cos(4*a)*smoothstep(cos(a),-.7,.9)+.006*cos(3*a)
    const y=lerp(hairline,1.798,sin(t*PI/2)),h=(y-1.681)/.117
    const width=sqrt(max(.0001,1-h*h*.99))*(1+.028*sin(a*3+t*1.6)+.013*cos(8*a+t))
    const x=.099*sin(a)*width-.008*t
    const z=-.01-.121*cos(a)*width+.007*t
    return [x,y,z]
  }
  g.fabric='hair'
  g.grid(13,38,hair,(u,v)=>cap(u*tau,v),true)
  for(let i=0;i<73;i++) {
    const a=i*tau/73+.023*sin(6.48*i)
    const col=[0x302627,0x211c1d,0x3e312f,0x151317][i%4]
    const path=[]
    for(let j=0;j<=6;j++){
      const t=(.99-j*.158)*(.89+.1*sin(i*3.46))
      const [x,y,z]=cap(a+.89*t+.115*sin(t*5+i*.81),t)
      const r=(.0048+.0074*abs(sin(4.72*i)))*sin(PI*(.065+.84*t))
      path.push([x,y+(t>.5?.003:0),z,r])
    }
    const [x,y,z]=cap(a,0)
    path.push([x-.003*sin(a),y-.006-.011*abs(sin(i*6.8)),z,.0007])
    g.cord(path,.005,col,5)
    if(i%2===0) {
      const sweep=path.slice(1,7).map(([x,y,z,r],j)=>[x+sin(a)*r*.92,y+.002,z-cos(a)*r*.92,
        .0003+.00095*sin(PI*j/5)])
      g.cord(sweep,.001,i%4===0?0x4d3b36:0x372e2b,3)
    }
  }
  for(let i=0;i<22;i++) {
    const a=i*1.91+.02
    const t=.305+.12*sin(7*i)
    const tuft=[]
    for(let j=0;j<6;j++){
      const f=j/5, u=a+.72*(1-f), v=t+(1-t)*(1-f)
      const [x,y,z]=cap(u,v)
      const r=.015*sin(f*PI)
      tuft.push([x+.009*sin(u),y+.003,z-.007*cos(u),r+.0005])
    }
    g.cord(tuft,.01,i%3?0x292123:0x221e1f,6)
  }
  for(const s of sides) {
    for(let i=0;i<9;i++) {
      const a=i/9
      g.cord([[-.022,1.773-.027*a,-.068,.008],[s*(.024+a*.029)-.012,1.768-.016*a,-.108,.016],
        [s*(.055+a*.025),1.736-.02*a,-.122+.039*a,.013],
        [s*(.063+a*.028),1.693-.011*a,-.112+.055*a,.009],
        [s*(.054+a*.029),1.658+.015*a,-.103+.058*a,.0005]],.007,i%3===0?0x312628:hair,7)
    }
  }
}

function contact() {
  const data=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++) {
    const x=(i%64-31.5)/32, y=((i>>6)-31.5)/32
    data[i*4+3]=Math.round(194*(1-smoothstep(Math.hypot(x,y),.16,1)))
  }
  const map=new T.DataTexture(data,64,64)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  // One draw for the broad shadow and the heel and toe of each shoe.
  // The shadow stays on the pavement when the player leaves the ground.
  const geometry=new T.BufferGeometry(),indices=[],uv=[]
  const pos=new T.BufferAttribute(new Float32Array(5*4*3),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(5*4*4).fill(1),4).setUsage(T.DynamicDrawUsage)
  for(let i=0;i<20;i+=4){
    indices.push(i,i+2,i+1,i+2,i+3,i+1)
    uv.push(0,0,1,0,0,1,1,1)
  }
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',color)
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  function patch(i,x,z,w,d,opacity){
    const k=i*4
    pos.setXYZ(k,x-w,0,z-d);pos.setXYZ(k+1,x+w,0,z-d)
    pos.setXYZ(k+2,x-w,0,z+d);pos.setXYZ(k+3,x+w,0,z+d)
    for(let j=k;j<k+4;j++)color.setW(j,opacity)
  }
  const plane=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map,transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
  }))
  plane.userData.soles=[new T.Vector3(),new T.Vector3()]
  plane.frustumCulled=false
  plane.renderOrder=2
  const point=new T.Vector3(),local=new T.Matrix4(),inverse=new T.Matrix4()
  plane.userData.project=(rig,above)=>{
    plane.visible=above<1
    if(!plane.visible)return
    plane.position.y=.017-above
    plane.parent.updateWorldMatrix(true,false)
    inverse.copy(plane.parent.matrixWorld).invert()
    patch(0,0,0,.46+above*.3,.38+above*.3,.69*(1-above))
    let index=1
    for(const {foot} of rig.limbs){
      const ankle=rig.bones[foot]
      ankle.updateWorldMatrix(true,false)
      plane.userData.soles[(index-1)/2].set(0,-.092,-.139).applyMatrix4(ankle.matrixWorld)
      local.multiplyMatrices(inverse,ankle.matrixWorld)
      for(const z of [.054,-.139]){
        point.set(0,-.092,z).applyMatrix4(local)
        const lift=clamp((point.y+above)*6,0,1)
        patch(index++,point.x,point.z,.145+.07*lift,.195+.06*lift,.91*(1-lift)**2)
      }
    }
    pos.needsUpdate=color.needsUpdate=true
  }
  return plane
}

// In stance, the ankle travels backward at ground speed. During swing,
// interpolate forward, lift the heel and clear the toes before contact.
function step(phase,run,pace) {
  const duty=lerp(.59,.317,run)
  const reach=pace*duty
  const start=-min(.336,reach*.38)
  const end=start+reach
  const u=clamp(phase/duty,0,1)
  const v=clamp((phase-duty)/(1-duty),0,1)
  const roll=lerp(.90,1.08,run)
  const strike=lerp(.19,.041,run)
  let z=lerp(start,end,u)
  let pitch=strike*(1-smoothstep(u,0,.24))-roll*smoothstep(u,.63,1)
  if(v>0) {
    z=lerp(end,start,smoothstep(v,0,1))+.092*sin(tau*v)
    pitch=lerp(-roll,strike,smoothstep(v,.02,.8))
  }
  // Rotate about the toe or heel while the other end of the shoe lifts.
  const heel=max(0,-pitch), toe=max(0,pitch)
  z+=.194*(cos(heel)-1)-.087*sin(heel)-.087*(cos(toe)-1)+.09*sin(toe)
  const y=.094*cos(pitch)+.194*sin(heel)+.088*sin(toe)
    +lerp(.069,.367,run)*sin(PI*v)*(1+.53*cos(PI*v))
  return {z,y,pitch}
}

function controller(rig,shadow) {
  const {bones,pelvis,spine,neck,limbs}=rig
  const hips=bones[pelvis], torso=bones[spine], head=bones[neck]
  const pouch=bones[rig.bag],anchor=pouch.position.clone()
  let time=0,cycle=.22,strength=0,run=0,air=0,land=0,wasGrounded=true
  let bank=0,glance=0,along=0
  return (dt,speed=0,grounded=true,turnRate=0,above=grounded?0:1,friend=null,listening=null)=>{
    dt=clamp(dt,0,.1)
    time+=dt
    const velocity=min(5.8,abs(speed))
    const running=smoothstep(velocity,1.57,3.45)
    const cadence=lerp(.79+min(1.7,velocity)*.123,1.38+.062*velocity,running)
    strength=damp(strength,smoothstep(velocity,0,.75),15,dt)
    run=damp(run,running,10,dt)
    if (grounded && !wasGrounded) land=air
    wasGrounded=grounded
    air=damp(air,grounded?0:1,grounded?18:11,dt)
    land=damp(land,0,10,dt)
    if(velocity>.02) cycle=(cycle+1+Math.sign(speed)*cadence*dt*(1-air))%1
    const phase=cycle*tau,go=strength*(1-air),rest=(1-strength)*(1-air)
    const sprint=go*run
    bank=damp(bank,clamp(turnRate*velocity*.038,-.22,.22)*go,10,dt)
    const sway=sin(phase)*go
    const walkY=.899-.029*cos(2*phase)
    const runY=.881-.072*cos(2*phase-1.91)
    const hipY=.946+go*(lerp(walkY,runY,run)-.946)-.054*air-.111*land
    hips.position.set(.023*sway+.008*rest*sin(time*1.44),hipY,0)
    hips.rotation.set(0,.099*go*cos(phase),-.031*sway+.012*rest*sin(time*1.44))
    torso.rotation.set(-.034-.046*go-.142*go*run-.099*air-.083*land+.006*sin(time*2.51),
      -(.20+.058*run)*go*cos(phase+.23)+.018*rest*sin(time*1.36),.049*sway+bank*.79)
    // Answer a companion's glance a beat later. While moving the eyes
    // return to the pavement. At rest, the upper body can turn further.
    along=friend===null?0:along+dt
    const since=along%6.76
    const exchange=smoothstep(since,1.95,2.45)*(1-smoothstep(since,3.24,3.87))
    const answer=friend===null||listening===null?0:
      smoothstep(listening,.13,.58)*(1-smoothstep(listening,1.77,2.49))
    const nod=answer*smoothstep(listening,1.01,1.24)*(1-smoothstep(listening,1.24,1.61))
    const attention=friend===null?0:(rest+.81*go*max(exchange,answer))*(1-smoothstep(abs(friend),2.33,3.03))
    glance=damp(glance,clamp(friend??0,-1.06,1.06)*attention,6.3,dt)
    torso.rotation.y+=.30*glance
    rig.expression(time,0,.59*glance,0,.36*abs(glance)+.22*answer)
    head.rotation.set(-torso.rotation.x*.77+.013*sin(time*2.77)+.104*nod,
      -.53*torso.rotation.y+.133*rest*sin(time*.82)+bank*1.07+.83*glance,-.02*sway-.36*bank-.04*glance)
    const drag=go*(.38+.62*run),bounce=sin(phase*2-.85-.9*run)
    pouch.position.copy(anchor)
    pouch.position.x+=drag*.012*cos(phase+.3)+.023*bank
    pouch.position.y+=drag*(.003+.012*bounce)-.021*land
    pouch.position.z+=.004*drag*(1+bounce)+.013*air
    pouch.rotation.set(.043*drag*bounce,.04*drag*cos(phase+.3),.047*drag*sin(phase)-.27*bank)
    for(const {s,thigh,shin,foot,arm,elbow,wrist,fingers,tips} of limbs) {
      const stride=(cycle+(s<0?.5:0))%1
      const {y,z,pitch}=step(stride,run,velocity/cadence)
      const highKnee=s>0
      const ankleZ=lerp(s*.021,z,strength)*(1-air)+air*(highKnee?-.16:.316)
      const ankleY=lerp(.094,y,strength)*(1-air)+air*(highKnee?.399:.271)
      const dz=ankleZ+s*.094*sin(hips.rotation.y)
      const dy=hipY-ankleY+s*.094*sin(hips.rotation.z)
      const a=.439,b=.416
      const length=clamp(Math.hypot(dz,dy),.1,a+b-.0003)
      const knee=-acos(clamp((length*length-a*a-b*b)/(2*a*b),-1,1))
      const hip=atan2(-dz,dy)+acos(clamp((a*a+length*length-b*b)/(2*a*length),-1,1))
      bones[thigh].rotation.set(hip,-hips.rotation.y,-hips.rotation.z-.023*sway+s*.037*rest,'ZYX')
      bones[shin].rotation.x=knee
      bones[foot].rotation.set(lerp(pitch*strength,highKnee?-.18:-.57,air)-hip-knee,-s*(.064+.075*rest),0)
      // Shoulder drive leads heel strike. Compensating for the chest lean
      // avoids pulling the trailing elbow up and pinning the hand to the hip.
      const swing=-s*cos(phase+.08+.33*run)*go
      const flex=-s*cos(phase-.13+.19*run)*go
      const reach=smoothstep(swing,-.28,.92)
      const lift=-.194-.048*go-.18*sprint+swing*lerp(.37,.735,run)
      bones[arm].rotation.set(lift-torso.rotation.x*.93+
        air*(highKnee?-.726:.615)+.023*rest*sin(time*1.28+s),
        s*(.073+.18*sprint*reach),s*(.163-.062*sprint+.035*go+.315*air+.012*sin(time*2.15)))
      bones[elbow].rotation.set(.351+.102*go+1.03*sprint+.622*air+(.13+.159*run)*flex,
        0,-s*(.125+.2*sprint*reach-.094*sprint))
      bones[wrist].rotation.set(-.045+.054*flex,-s*(.16+.14*sprint),s*(.04-.13*sprint))
      bones[fingers].rotation.z=-s*(.103+.48*sprint+.15*air)
      bones[tips].rotation.z=-s*(.225+.72*sprint+.19*air)
    }
    shadow.userData.project(rig,above)
  }
}

export function makeAvatar() {
  const rig=skeleton(),g=new Tailor()
  pants(g,rig)
  torso(g,rig)
  sleeves(g,rig)
  head(g,rig)
  const mesh=new T.SkinnedMesh(g.build(),avatarMaterial())
  mesh.add(rig.bones[0])
  mesh.bind(new T.Skeleton(rig.bones))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.947,0),1.36)
  const actor=new T.Group(),shadow=contact()
  actor.add(mesh,shadow)
  actor.userData.animate=controller(rig,shadow)
  actor.userData.soles=shadow.userData.soles
  actor.userData.animate(0,0,true)
  return actor
}
