import * as T from 'three'
import {rng} from './geometry.js'

// A few leaves collect against the granite and the grates on the station walk.
// Bake the curled lobes and midribs in one mesh so they still catch low sun.
export function addLeafLitter(scene){
  const rand=rng(27431)
  const shades=[0xe3aa42,0xa7631f,0xb26a35,0x91552c,0xba7930,0x8e782d,0x724021,0xeeaf49]
  const edge=[[0,-.47],[.23,-.59],[.31,-.43],[.64,-.39],[.49,-.19],[.84,.165],
    [.63,.15],[.66,.35],[.33,.253],[.28,.12],[.25,.64],[.147,.55],[0,1.03]]
  const outline=edge.concat(edge.slice(1,-1).reverse().map(([x,y])=>[-x,y]))
  const positions=[],colors=[],indices=[],leaves=[]
  for(let i=0;i<1160;i++){
    const z=i<870?-52-rand()*97:-64-rand()*17.5
    let x=18.33+rand()*9.19
    if(i%3===0)x=18.28+rand()**2*1.78
    if(i%5===0)x=26.85-rand()**2*1.64
    if(i>=870&&i%4===0)x=20.31+rand()**2*3.85
    if(z>-92&&z<-81&&x<22.13)continue
    if(Math.abs(x-23.56)<.174)continue
    const size=(.032+.061*rand()),angle=rand()*2*Math.PI,c=Math.cos(angle),s=Math.sin(angle)
    const color=new T.Color(shades[i%shades.length])
    const vertex=(a,b,h,v)=>{
      positions.push(x+(a*c+b*s)*size,.154+h*size,z+(b*c-a*s)*size)
      colors.push(color.r*v,color.g*v,color.b*v)
    }
    const center=positions.length/3
    leaves.push({x,z,y:.154,center,size,spin:i%2?1:-1,air:null,rest:0})
    vertex(0,-.14,.014,.48)
    for(let j=0;j<outline.length;j++){
      const [a,b]=outline[j]
      vertex(a,b,Math.abs(a)*.089+rand()*.065,.68+.56*rand())
      indices.push(center,center+1+j,center+1+(j+1)%outline.length)
    }
    const start=positions.length/3
    vertex(-.019,-1.06,.035,.52)
    vertex(.026,-1.06,.035,.54)
    vertex(.007,.52,.064,1.52)
    indices.push(start,start+1,start+2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  geo.boundingSphere.radius+=2
  const layer=new T.Mesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  layer.receiveShadow=layer.castShadow=true
  layer.name='Fallen leaves'
  scene.add(layer)
  return shoeContact(geo,leaves,outline.length+4)
}

// Sweep each shoe tip between frames, including at low frame rates. Ignore
// teleports, parked feet and shoes raised above the loose leaves.
function shoeContact(geometry,leaves,count){
  const pos=geometry.attributes.position,norm=geometry.attributes.normal
  const base=pos.array.slice(),normal=norm.array.slice()
  for(const attr of [pos,norm])attr.setUsage(T.DynamicDrawUsage)
  const tracks=new WeakMap(),moving=new Set()
  const turn=new T.Matrix4(),tilt=new T.Matrix4(),v=new T.Vector3()
  let time=0,previousPlayer=null
  function kick(tip,dt){
    const prev=tracks.get(tip)
    if(!prev){tracks.set(tip,tip.clone());return}
    const x=prev.x,z=prev.z,low=Math.min(prev.y,tip.y)
    prev.copy(tip)
    if(low>.266||low<.094||x<17.8||x>28||z> -51||z< -150)return
    const dx=tip.x-x,dz=tip.z-z,len2=dx*dx+dz*dz
    if(len2<.35*dt*dt||len2>Math.min(.81,225*dt*dt))return
    const length=Math.sqrt(len2),nx=dx/length,nz=dz/length
    const strength=Math.min(1,.19*length/dt)
    for(const leaf of leaves){
      if(leaf.air||leaf.rest>time||Math.abs(leaf.z-z)>length+.2)continue
      const ax=leaf.x-x,az=leaf.z-z
      const t=T.MathUtils.clamp((ax*dx+az*dz)/len2,0,1)
      const reach=.087+leaf.size
      if((ax-dx*t)**2+(az-dz*t)**2>reach*reach)continue
      const sign=ax*nz-az*nx<0?-1:1
      const lateral=sign*(.30+.52*strength)
      const speed=.47+1.65*strength
      leaf.air={vx:speed*nx+lateral*nz,vz:speed*nz-lateral*nx,
        vy:.81+1.18*strength,h:0,age:0,x:leaf.x,z:leaf.z}
      moving.add(leaf)
    }
  }
  function rise(leaf,dt){
    const a=leaf.air
    a.age+=dt
    const drag=Math.exp(-3.3*dt)
    a.x+=a.vx*(1-drag)/3.3
    a.z+=a.vz*(1-drag)/3.3
    a.vx*=drag;a.vz*=drag
    a.h+=a.vy*dt-4.905*dt*dt
    a.vy-=9.81*dt
    // Settle flat. Rotate both normals and vertices so the curled edges
    // change brightness under the sun and in the reflected scene.
    const flat=a.h<=0
    const bank=Math.min(1,Math.max(0,a.h)/leaf.size)*Math.sin(a.age*16)*leaf.spin
    turn.makeRotationY(a.age*leaf.spin*6).multiply(tilt.makeRotationX(bank))
    const floor=Math.abs(a.x-23.56)<.188?.161:.154
    const y=floor+Math.max(0,a.h)
    for(let j=leaf.center;j<leaf.center+count;j++){
      v.fromArray(base,j*3)
      v.x-=leaf.x;v.y-=leaf.y;v.z-=leaf.z
      v.applyMatrix4(turn)
      pos.setXYZ(j,v.x+a.x,v.y+y,v.z+a.z)
      v.fromArray(normal,j*3).applyMatrix4(turn)
      norm.setXYZ(j,v.x,v.y,v.z)
    }
    for(const attr of [pos,norm]){
      attr.addUpdateRange(leaf.center*3,count*3)
      attr.needsUpdate=true
    }
    if(flat){
      const start=leaf.center*3,end=start+count*3
      base.set(pos.array.subarray(start,end),start)
      normal.set(norm.array.subarray(start,end),start)
      leaf.x=a.x;leaf.y=y;leaf.z=a.z;leaf.rest=time+.24;leaf.air=null
      moving.delete(leaf)
    }
  }
  return (dt,player,others)=>{
    if(dt<=0)return
    time+=dt
    if(previousPlayer&&player!==previousPlayer)for(const tip of previousPlayer)tracks.delete(tip)
    previousPlayer=player
    if(player)for(const tip of player)kick(tip,dt)
    for(const tip of others)kick(tip,dt)
    for(const leaf of moving)rise(leaf,dt)
  }
}
