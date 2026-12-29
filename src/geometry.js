import * as T from 'three'

export function canvasTexture(w,h,paint) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  paint(c.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
export function rng(seed=557) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
// Bake static objects into a small number of GPU buffers.
export class Surface {
  p=[]; uv=[]; rgb=[]; indices=[]
  vertex(x,y,z,u,v,color){
    this.p.push(x,y,z);this.uv.push(u,v);this.rgb.push(color.r,color.g,color.b)
  }
  quad(x1,z1,x2,z2,low,high,uv=[0,0,1,1],color=white,top=color){
    const [u,v,r,b]=uv,n=this.p.length/3
    this.vertex(x1,low,z1,u,v,color);this.vertex(x2,low,z2,r,v,color)
    this.vertex(x2,high,z2,r,b,top);this.vertex(x1,high,z1,u,b,top)
    this.indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  roof(rings,y,color,scale=4){
    const pts=rings.map(l=>{
      const out=[]
      for(let i=0;i<l.length;i+=2)out.push(new T.Vector2(l[i],l[i+1]))
      return out
    })
    const triangles=T.ShapeUtils.triangulateShape(pts[0],pts.slice(1))
    const n=this.p.length/3
    for(const ring of pts)for(const {x,y:z} of ring)this.vertex(x,y,z,x/scale,z/scale,color)
    for(const [a,b,c] of triangles)this.indices.push(n+a,n+c,n+b)
  }
  build(scene,material,cast=false,receive=true){
    if(!this.p.length)return
    const g=new T.BufferGeometry()
    for(const [k,v,size] of [['position',this.p,3],['uv',this.uv,2],['color',this.rgb,3]])
      g.setAttribute(k,new T.Float32BufferAttribute(v,size))
    g.setIndex(this.indices);g.computeVertexNormals()
    const m=new T.Mesh(g,material)
    m.castShadow=cast;m.receiveShadow=receive;scene.add(m)
    return m
  }
}
export class Cubes {
  items=[]
  box(x,y,z,w,h,d,color,yaw=0){
    this.items.push([x,y,z,w,h,d,color,yaw])
  }
  build(scene,cast=true,material=new T.MeshLambertMaterial()){
    if(!this.items.length)return
    const m=new T.InstancedMesh(new T.BoxGeometry(),material,this.items.length)
    const dummy=new T.Object3D()
    this.items.forEach(([x,y,z,w,h,d,c,angle],i)=>{
      dummy.position.set(x,y,z)
      dummy.scale.set(w,h,d)
      dummy.rotation.y=angle
      dummy.updateMatrix()
      m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,new T.Color(c))
    })
    m.castShadow=cast;m.receiveShadow=true
    scene.add(m)
    return m
  }
}
export const white=new T.Color(0xffffff)
export function edges(l,fn){
  for(let i=0;i<l.length;i+=2)fn(l[i],l[i+1],l[(i+2)%l.length],l[(i+3)%l.length])
}
