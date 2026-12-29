import * as T from 'three'
import {canvasTexture,rng} from './geometry.js'

const {sin,cos,PI,floor,max,min}=Math
const V=T.Vector3
const tau=PI*2
// Map the stem at (256,420) in a 512px tile to its 3D branch tip.
const tileRadius=.497
const stemOffset=(420/512-.5)/tileRadius

// A five-lobed blade in local coordinates. Each leaf has a raised central
// vein and slightly asymmetric lobes instead of an elliptical silhouette.
const lobes=[[.13,.19],[.31,.21],[.28,.28],[.43,.32],[.3,.42],[.45,.53],
  [.396,.547],[.47,.71],[.268,.63],[.172,.53],[.2,.752],[.111,.72],[.12,.83],[.066,.81],[0,1]]
function leaf(c,x,y,a,length,width,light,shade,vein='#ffe1a655'){
  const u=cos(a)*length,v=sin(a)*length
  for(const sign of [1,-1]){
    c.beginPath();c.moveTo(x,y)
    for(const [h,d] of lobes){
      const k=h*width*sign*(sign===1?1:.88)
      c.lineTo(x+u*d-v*k,y+v*d+u*k)
    }
    c.fillStyle=sign===1?light:shade
    c.closePath();c.fill()
  }
  c.beginPath();c.moveTo(x,y);c.lineTo(x+u*.93,y+v*.93)
  for(const sign of [1,-1]){
    c.moveTo(x+u*.17,y+v*.17)
    c.lineTo(x+u*.63-v*sign*.39*width,y+v*.63+u*sign*.39*width)
  }
  c.strokeStyle=vein
  c.lineWidth=length*.022
  c.stroke()
}

// Four sprays of twigs, with clear gutters so their silhouettes stay
// separate as the GPU downsamples the texture.
function leafAtlas(){
  const r=rng(8821)
  return canvasTexture(1024,1024,c=>{
    function stroke(x,y,X,Y,w,ink){
      c.beginPath();c.moveTo(x,y);c.lineTo(X,Y)
      c.strokeStyle=ink;c.lineWidth=w;c.stroke()
    }
    for(let k=0;k<4;k++){
      c.save()
      c.translate((k%2)*512,Math.floor(k/2)*512)
      c.beginPath();c.rect(7,7,498,498);c.clip()
      // Branchlets share woody forks at the base. Group the colours by
      // shoot and leave narrow gaps so light can pass through each spray.
      const x0=255+r()*2,y0=419+r()*2
      const stems=[11,9,10,10][k], blades=[6,6,7,5][k]
      const forks=Array.from({length:4},(_,i)=>{
        const x=x0+(i-1.5)*(42+r()*31),y=y0-83-r()*68
        stroke(x0,y0,x,y,4.6,'#473425')
        return {x,y,heat:r()}
      })
      for(let i=0;i<stems;i++){
        const fan=(i+r()*.8)/stems
        const angle=-PI/2+(fan-.5)*2.47
        const x=256+cos(angle)*(163+r()*46),y=372+sin(angle)*(214+r()*118)
        const {x:sx,y:sy,heat}=forks[floor(fan*4)]
        const mx=(x+sx)*.5+r()*27-13,my=(y+sy)*.5+r()*21-10
        stroke(sx,sy,mx,my,3.1,'#59432c');stroke(mx,my,x,y,2,'#76553a')
        const flush=.78+.18*heat+.115*r()
        for(let j=0;j<5;j++){
          const t=j*.39+.44
          const bx=t<1?sx+(mx-sx)*t:mx+(x-mx)*(t-1)
          const by=t<1?sy+(my-sy)*t:my+(y-my)*(t-1)
          const a=angle+(j%2?1:-1)*(.55+r()*.62)
          const u=cos(a)*(52+r()*35),v=sin(a)*(52+r()*35)
          const px=T.MathUtils.clamp(bx+u,44,468), py=T.MathUtils.clamp(by+v,42,469)
          stroke(bx,by,px,py,1.55,'#745734')
          const sun=.78+.34*r()+j*.022, russet=r()<.13
          for(let l=0;l<blades;l++){
            const f=.04+.96*l/(blades-1)
            const qx=bx+(px-bx)*f, qy=by+(py-by)*f
            const tip=1-qy/512
            const gold=flush+.125*tip+(russet?.22:0)+r()*.079
            const green=(83+r()*62+tip*39+f*16)*sun*(russet?.79:1)
            const blue=.325+r()*.11+.064*tip
            const rgb=v=>'rgb('+Math.round(v*gold)+','+Math.round(v)+','+Math.round(v*blue)+')'
            const light=rgb(green),shade=rgb(green*(.65+.21*r()))
            leaf(c,qx,qy,a+(l%2?1:-1)*(.48+r()*1.12),23+r()*21,.6+r()*.48,
              l%2?light:shade,l%2?shade:light)
          }
        }
      }
      c.restore()
    }
  })
}

function barkMap(){
  const r=rng(552),w=384,h=768
  // Tileable value noise. The thresholded layers represent different
  // ages of flaking plane-tree bark, from cream to olive and brown.
  const lattice=Float32Array.from({length:65536},()=>r()-.5)
  function noise(x,y,m,n){
    x*=m;y*=n
    const i=floor(x),j=floor(y)
    let u=x-i,v=y-j
    u=u*u*(3-2*u);v=v*v*(3-2*v)
    const a=(i+m)%m,b=(a+1)%m,k=((j+n)%n)*256,l=((j+n+1)%n)*256
    return (lattice[k+a]*(1-u)+lattice[k+b]*u)*(1-v)+(lattice[l+a]*(1-u)+lattice[l+b]*u)*v
  }
  const palette=[[219,204,173],[185,171,146],[148,137,112],[121,107,89],[94,78,64],[72,60,49]]
  const lines=[-.29,-.15,.02,.14,.32]
  const height=new Uint8Array(w*h)
  const map=canvasTexture(w,h,c=>{
    const img=c.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,u=x/w,v=y/h
      const warp=noise(u,v,9,14)*.057+noise(u,v,22,31)*.024
      const grain=noise(u+warp*.1,v,110,51)
      const fine=noise(u,v,83,132)
      const t=noise(u+warp,v,6,10)*.82+noise(u+warp*.75,v,15,24)*.45+
        noise(u,v,32,51)*.22+fine*.112+grain*.069
      let color=0,edge=0
      for(const line of lines){
        if(t>line)color++
        if(Math.abs(t-line)<.012)edge=t<line?12:-21
      }
      const grit=(r()-.5)*18+grain*23+fine*15
      const crack=grain<-.32&&color>2?-32:0
      const shade=edge+grit+crack
      const rgb=palette[color]
      for(let j=0;j<3;j++)img.data[i*4+j]=rgb[j]+shade
      img.data[i*4+3]=255
      height[i]=T.MathUtils.clamp(61+25*color+grit+crack+edge*.65,0,255)
    }
    c.putImageData(img,0,0)
  })
  const bumpMap=new T.DataTexture(height,w,h,T.RedFormat)
  bumpMap.flipY=true
  bumpMap.generateMipmaps=true
  bumpMap.minFilter=T.LinearMipmapLinearFilter
  bumpMap.magFilter=T.LinearFilter
  bumpMap.needsUpdate=true
  map.wrapS=map.wrapT=bumpMap.wrapS=bumpMap.wrapT=T.RepeatWrapping
  return {map,bumpMap,bumpScale:.009}
}

function grateMap(){
  const r=rng(184)
  return canvasTexture(512,512,c=>{
    c.fillStyle='#46392d';c.fillRect(0,0,512,512)
    for(let i=0;i<3400;i++){
      c.fillStyle=r()>.5?'#766854':'#251f16'
      c.fillRect(r()*512,r()*512,1+r()*5,1+r()*4)
    }
    c.translate(256,256)
    function line(x,y,X,Y){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
    for(let pass=0;pass<2;pass++){
      c.strokeStyle=pass?'#51585a':'#242b2c'
      c.lineWidth=pass?5:9
      for(let i=0;i<64;i++){
        const a=tau*i/64,x=cos(a),y=sin(a),d=256/max(Math.abs(x),Math.abs(y))
        line(x*108,y*108,x*d,y*d)
      }
      for(let j=108;j<=355;j+=19){
        c.beginPath();c.arc(0,0,j,0,tau);c.stroke()
      }
      c.strokeRect(-252,-252,504,504)
    }
    const shade=c.createRadialGradient(0,0,42,0,0,176)
    shade.addColorStop(0,'#100e0ad6');shade.addColorStop(1,'#100e0a00')
    c.fillStyle=shade;c.fillRect(-191,-191,382,382)
    // Wind catches loose leaves in the inner ring and along two edges.
    const litter=[['#cf9c48','#996127'],['#b16938','#804029'],
      ['#e1bc63','#a37a36'],['#9a7c40','#66442d']]
    for(let i=0;i<23;i++){
      const a=r()*tau,d=93+r()*60
      const x=i<13?cos(a)*d:(i<19?1:-1)*(172+r()*53)
      const y=i<13?sin(a)*d:(r()-.5)*428
      const rotation=r()*tau,size=23+r()*23,width=.75+r()*.4
      leaf(c,x+1.6,y+2.9,rotation,size,width,'#140f09a0','#140f09ae','#140f0940')
      leaf(c,x,y,rotation,size,width,...litter[floor(r()*4)])
      c.beginPath();c.moveTo(x,y)
      c.lineTo(x-cos(rotation)*size*.29,y-sin(rotation)*size*.29)
      c.lineWidth=1.19;c.strokeStyle='#7e532e';c.stroke()
    }
  })
}

class Surface {
  position=[];normal=[];color=[];uv=[];index=[]
  vertex(p,n,u,v,k){
    this.position.push(p.x,p.y,p.z)
    this.normal.push(n.x,n.y,n.z)
    this.uv.push(u,v)
    if(typeof k==='number')this.color.push(k,k,k)
    else this.color.push(...k)
  }
  geo(){
    const g=new T.BufferGeometry()
    for(const key of ['position','normal','color','uv']){
      g.setAttribute(key,new T.Float32BufferAttribute(this[key],key==='uv'?2:3))
    }
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

function sapling(seed,width,reach){
  const r=rng(seed),bark=new Surface(),foliage=new Surface()
  const detail=rng(714+seed)
  const farBark=[],farFoliage=[]
  const vec=(a,len,up)=>new V(cos(a)*len*width,up*reach,sin(a)*len*width)
  function limb(a,b,base,tip,sides=5,bend=0){
    const axis=b.clone().sub(a).normalize()
    const u=new V(1,0,0).cross(axis).normalize(),v=axis.clone().cross(u)
    const from=a.clone().addScaledVector(axis,-base*.33),to=b.clone().addScaledVector(axis,tip*.45)
    const h=from.distanceTo(to),start=bark.position.length/3
    // Spend the saved twig faces on a curved first fork. The far mesh
    // connects its end rings directly, using the same vertex buffer.
    const middle=bend?from.clone().lerp(to,.49).addScaledVector(u,bend).addScaledVector(v,bend*.62):null
    const step=bend?3:2
    for(let i=0;i<=sides;i++){
      const angle=i/sides*tau
      const norm=u.clone().multiplyScalar(cos(angle)).addScaledVector(v,sin(angle))
      const rough=1+.05*cos(3*angle)+.035*sin(5*angle)
      const tone=.54+.42*Math.min(1,base/.11)
      bark.vertex(from.clone().addScaledVector(norm,base*rough),norm,i/sides,.04,tone*.79)
      bark.vertex(to.clone().addScaledVector(norm,tip*rough),norm,i/sides,.04+h/2.55,tone)
      if(middle)bark.vertex(middle.clone().addScaledVector(norm,(base+tip)*.506*rough),
        norm,i/sides,.04+h*.49/2.55,tone*.96)
      if(i===sides)continue
      const p=start+i*step,q=p+step
      if(base>.064)farBark.push(p,q,p+1,p+1,q,q+1)
      if(middle)bark.index.push(p,q,p+2,p+2,q,q+2, p+2,q+2,p+1,p+1,q+2,q+1)
      else bark.index.push(p,q,p+1,p+1,q,q+1)
    }
  }
  // Each trunk is a continuous irregular sweep. The first few rings flare
  // into shallow roots, then taper and swell slightly near the main fork.
  function trunk(fork){
    const sides=18,skew=detail()*tau
    const rings=[[.012,.243,.36],[.105,.233,.58],[.24,.21,.78],[.45,.195,.93],
      [.89,.183,1],[1.48,.173,1.06],[2.06,.16,1.07],[fork.y-.19,.151,.97],
      [fork.y-.04,.168,.94],[fork.y+.092,.114,.87]]
    for(const [j,[y,rad,tone]] of rings.entries()){
      const t=y/fork.y,root=max(0,1-2*y)
      const center=new V(fork.x*t+.029*sin(5.3*t),y,fork.z*t+.032*sin(7*t))
      const start=bark.position.length/3
      for(let i=0;i<=sides;i++){
        const theta=tau*i/sides,a=theta+skew+.22*t
        const ripple=1+.036*cos(a*3)+.025*sin(a*5)+.017*cos(a*7)+root*.128*sin(a*6)
        const p=center.clone().add(new V(sin(theta)*ripple*rad,0,cos(theta)*ripple*rad))
        const angle=theta+.092*sin(a*3)-.071*cos(a*5)-root*.25*cos(a*6)
        const n=new V(sin(angle),.047+root*.21,cos(angle)).normalize()
        const k=tone*(.94+.065*cos(a*6)+.055*sin(a*3))*(.99+detail()*.02)
        bark.vertex(p,n,i/sides,y/2.8,[k*1.09,k*.97,k*.9])
        if(j>0&&i<sides){
          const m=start+i-sides-1
          bark.index.push(m,m+1,start+i,start+i,m+1,start+i+1)
        }
      }
    }
    const last=(rings.length-1)*(sides+1)
    for(let i=1;i<sides-1;i++)bark.index.push(last,last+i,last+i+1)
    for(const [lo,hi] of [[0,3],[3,6],[6,9]]){
      for(let i=0;i<sides;i+=2){
        const a=lo*(sides+1)+i,b=hi*(sides+1)+i
        farBark.push(a,a+2,b,b,a+2,b+2)
      }
    }
  }
  // Attribute normals follow the surrounding branch volume. Individual
  // two-sided leaf sprays do not behave like flat mirrors as the view moves.
  function spray(tip,angle,size,shade){
    const tilt=(r()-.5)*1.91,roll=(r()-.5)*1.89
    const q=new T.Quaternion().setFromEuler(new T.Euler(tilt,angle,roll,'YXZ'))
    const u=new V(size*.5,0,0).applyQuaternion(q)
    const v=new V(0,size*(.41+r()*.15),0).applyQuaternion(q)
    const id=Math.floor(r()*4), start=foliage.position.length/3
    const edge=min(1,Math.hypot(tip.x,tip.z)*.34+max(0,tip.y-5)*.12)
    const warm=.88+.22*detail()+.042*(tip.y-4.2)
    const curl=new V(0,0,size*(.065+.05*detail())).applyQuaternion(q)
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]){
      const p=tip.clone().addScaledVector(u,x).addScaledVector(v,y+stemOffset)
      // Counteract the centre vertex's interpolated curl at the stem.
      p.addScaledVector(curl,stemOffset-((x||y)?1:0))
      const n=new V(p.x*.36+(p.x-tip.x)*.58,.56+(p.y-tip.y)*.62,p.z*.36+(p.z-tip.z)*.58).normalize()
      const k=shade*(.64+.37*edge+.22*y)
      // Keep both ends inside their atlas tile. Its local V coordinate
      // doubles as the wind weight from woody stem to free outer tips.
      foliage.vertex(p,n,(id%2+.5+x*tileRadius)*.5,(floor(id/2)+.5+y*tileRadius)*.5,
        [k*(warm+.082*y),k,k*(1.12-.12*y)])
    }
    for(let j=0;j<4;j++)foliage.index.push(start+j,start+(j+1)%4,start+4)
    return start
  }
  function crown(at,size,shade,count){
    const phase=r()*tau
    for(let i=0;i<count;i++){
      const a=phase+i*2.4+(r()-.5)*.24
      const m=spray(at,a,size*(.84+r()*.075+r()*.255),shade*(.81+r()*.38))
      if(i===0||i===2)farFoliage.push(m,m+1,m+2,m,m+2,m+3)
    }
  }
  const fork=new V(r()*.29-.145,2.56+r()*.33,r()*.24-.12)
  trunk(fork)
  const phase=r()*tau
  const spine=[fork]
  for(let k=0;k<3;k++){
    const next=spine[k].clone().add(vec(phase+k*2.39,.23+r()*.27,1.16+r()*.22))
    limb(spine[k],next,.138-k*.034,.105-k*.033,10-k)
    spine.push(next)
  }
  // Uneven forks with separate lower, outer and upright shoots leave
  // patches of sky between the branches. There is no solid inner sphere.
  for(let i=0;i<7;i++){
    const k=Math.floor(i/3)
    const a=phase+i*2.39996+(r()-.5)*.53
    const joint=spine[k].clone().lerp(spine[k+1],(i%3)*.26)
    const elbow=joint.clone().add(vec(a,.56+r()*.33,.65+r()*.38))
    const end=elbow.clone().add(vec(a+r()*.79-.4,.56+r()*.52,.51+r()*.66))
    limb(joint,elbow,.099-.013*k,.074-.012*k,6,i%2?.083:-.098)
    limb(elbow,end,.075-.012*k,.042-.006*k,6)
    const inner=elbow.clone().add(vec(a+1.28,.46,.92+r()*.33))
    limb(elbow,inner,.036,.012,4)
    crown(inner,1.67,.63+k*.096,2)
    for(const sign of [-1,1]){
      const side=a+sign*(.62+r()*.76)
      const tip=end.clone().add(vec(side,.46+r()*.43,.27+r()*.65))
      const twig=tip.clone().add(vec(side-.5*sign,.36+r()*.31,-.06+r()*.51))
      limb(end,tip,.035,.018,4);limb(tip,twig,.019,.005,3)
      crown(tip,1.86,.93+k*.063,3)
      crown(twig,1.29,1.12+k*.05,2)
    }
    crown(end,1.78,.84+k*.056,2)
  }
  for(let i=0;i<4;i++){
    const top=spine[3].clone().add(vec(i*1.56+phase,.46+r()*.51,.65+r()*.65))
    limb(spine[3],top,.034,.009)
    crown(top,1.69,1.17,4)
  }
  return {branches:bark.geo(),sprays:foliage.geo(),farBark,farFoliage}
}

// The two detail levels share all vertex buffers. Split the instance lists
// only when the camera has moved a few metres, before shadow rendering.
class TreeLOD extends T.LOD {
  constructor(variant,wood,leaves,leafDepth){
    super()
    this.items=variant.items
    this.eye=new V(1e6,0,1e6)
    this.name='Street trees'
    // Both detail levels are subsets of this geometry. Pad the enclosing
    // sphere for the full excursion of the wind shader, including gusts.
    variant.branches.computeBoundingSphere()
    variant.sprays.computeBoundingSphere()
    const bounds=variant.branches.boundingSphere.clone().union(variant.sprays.boundingSphere)
    bounds.radius+=.15
    for(const tree of this.items)tree.bounds=bounds.clone().applyMatrix4(tree.matrix)
    for(const far of [false,true]){
      for(const [source,material,index] of [[variant.branches,wood,variant.farBark],[variant.sprays,leaves,variant.farFoliage]]){
        const geo=far?new T.BufferGeometry():source
        if(far){
          for(const [key,attr] of Object.entries(source.attributes))geo.setAttribute(key,attr)
          geo.setIndex(index)
        }
        const mesh=new T.InstancedMesh(geo,material,this.items.length)
        mesh.name=material===wood?'Street tree branches':'Street tree leaves'
        mesh.castShadow=!far
        if(!far&&material===leaves){
          mesh.customDepthMaterial=leafDepth
        }
        mesh.receiveShadow=true
        // This district-wide batch covers different trees as the camera moves.
        mesh.frustumCulled=false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.add(mesh)
      }
    }
    this.update({matrixWorld:new T.Matrix4()})
  }
  filterDistrict(view,mirror,shadow){
    for(const tree of this.items){
      const sphere=tree.bounds
      const hidden=!!view&&!view.intersectsSphere(sphere)&&
        !mirror?.intersectsSphere(sphere)&&!shadow?.intersectsSphere(sphere)
      if(hidden!==tree.hidden){
        this.dirty=true
        tree.hidden=hidden
      }
    }
  }
  update(camera){
    const p=camera.matrixWorld.elements,x=p[12],z=p[14]
    const moved=(x-this.eye.x)**2+(z-this.eye.z)**2>=9
    if(!moved&&!this.dirty)return
    this.dirty=false
    if(moved)this.eye.set(x,0,z)
    for(const m of this.children)m.count=0
    for(const {matrix,tint,hidden} of this.items){
      if(hidden)continue
      const d=(matrix.elements[12]-this.eye.x)**2+(matrix.elements[14]-this.eye.z)**2
      if(d>650*650)continue
      const k=d>119*119?2:0
      const bark=this.children[k],leaves=this.children[k+1]
      bark.setMatrixAt(bark.count++,matrix)
      leaves.setColorAt(leaves.count,tint)
      leaves.setMatrixAt(leaves.count++,matrix)
    }
    for(const m of this.children){
      m.visible=m.count>0
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
  }
}

export function plantTrees(group,locations,time={value:0}){
  if(!locations.length)return
  const foliage=leafAtlas()
  const wood=new T.MeshLambertMaterial({...barkMap(),vertexColors:true})
  const leaves=new T.MeshLambertMaterial({
    map:foliage,alphaTest:.29,side:T.DoubleSide,shadowSide:T.DoubleSide,vertexColors:true
  })
  const depth=new T.MeshDepthMaterial({map:foliage,alphaTest:leaves.alphaTest,side:T.DoubleSide})
  const night={value:0}
  // Exactly the same vertex motion in the colour and depth passes keeps
  // dappled shadows attached to the moving canopy.
  function wind(shader){
    shader.uniforms.uBreeze=time
    shader.vertexShader='uniform float uBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float wave = uBreeze + instanceMatrix[3].x*0.117 + instanceMatrix[3].z*0.143;
      float flex = max(0.,1.28*fract(uv.y*2.)-.28);
      float heightGain = clamp(position.y*.21-.51, .16, 1.)*flex;
      float gust = sin(wave*.72 + position.y*.47);
      float flutter = sin(wave*2.35 + position.z*2.31 + position.y*.87);
      transformed.x += heightGain*(.072*gust + .029*flutter);
      transformed.z += heightGain*.043*sin(wave*1.54 + position.x*1.77);
      transformed.y += .013*flutter*flex;
    `)
  }
  depth.onBeforeCompile=wind
  leaves.onBeforeCompile=shader=>{
    wind(shader)
    // Warm shopfront spill reaches the undersides of the nearest boughs.
    // Keep the top of the crown in the cool skylight after dark.
    shader.uniforms.uTreeNight=night
    shader.vertexShader='uniform float uTreeNight;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float lampFill = uTreeNight*clamp((8.65-position.y)*.211,0.,1.);
      vColor.rgb *= vec3(1.) + lampFill*vec3(1.13,.62,.14);
    `)
    // Transparent texels darken fine leaves as their mip levels blend.
    // Restore some edge colour after the discard without another sample.
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      diffuseColor.rgb *= 1.0 + .84*(1.0-diffuseColor.a);
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `).replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        float lightThrough = max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.);
        vec3 scatter = diffuseColor.rgb*vec3(1.09,.99,.71)*directionalLights[0].color;
        float facing = lightThrough*lightThrough;
        outgoingLight += scatter*(.011+.102*facing*facing);
      #endif
      #include <opaque_fragment>
    `)
  }
  const r=rng(7390),season=rng(9314),dummy=new T.Object3D()
  const variants=[[142,.81,1.03],[338,.98,.92],[957,.92,1.08]].map(([seed,w,h])=>({
    ...sapling(seed,w,h),items:[]
  }))
  const grates=new T.InstancedMesh(new T.PlaneGeometry(1.32,1.32),new T.MeshLambertMaterial({map:grateMap()}),locations.length)
  grates.name='Tree grates'
  grates.receiveShadow=true
  locations.forEach(({x,z,yaw},i)=>{
    // The inset soil box ends at .199 m, below the .212 m steel border.
    // The grate needs to sit just above the soil to show the trapped leaves.
    dummy.position.set(x,.202,z)
    dummy.rotation.set(-PI/2,yaw+(i%4)*PI/2,0,'YXZ')
    dummy.updateMatrix()
    grates.setMatrixAt(i,dummy.matrix)
    const variant=variants[Math.floor(r()*variants.length)]
    const verge=x>18&&x<20&&z>-80&&z<-64
    const size=(.85+r()*.23)*(verge?1.21:1)
    dummy.position.set(x,.15,z)
    dummy.rotation.set(0,r()*tau,0)
    dummy.scale.set(size,.88+r()*.24,size)
    dummy.updateMatrix()
    const station=x>18&&x<20&&z>-120&&z<-80
    const autumn=verge?.93:station?.63+season()*.37:season()**1.19
    const tint=new T.Color(.86+autumn*1.18+r()*.14,1.015-autumn*.085+r()*.1,.88+r()*.17)
    variant.items.push({matrix:dummy.matrix.clone(),tint})
    dummy.scale.setScalar(1)
  })
  group.add(grates)
  for(const variant of variants){
    if(!variant.items.length)continue
    const trees=new TreeLOD(variant,wood,leaves,depth)
    trees.userData.night=enabled=>{night.value=enabled?1:0}
    group.add(trees)
  }
}
