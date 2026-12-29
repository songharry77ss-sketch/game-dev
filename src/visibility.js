import * as T from 'three'

// A district-wide InstancedMesh intersects every view. Keep the original
// geometry and draw count, but pack only the blocks needed by this frame.
// Bounds include the actual extent of every rotated pole, beam or building.
function districtBatch(mesh){
  const cells=new Map(),runs=[]
  const matrix=new T.Matrix4(),bounds=new T.Box3()
  const transforms=mesh.instanceMatrix,tints=mesh.instanceColor
  const source=transforms.array.slice(),colors=tints?.array.slice()
  const casts=mesh.castShadow
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
  // Three uses this sphere for sorting and coarse culling. It must cover
  // the original district even if the first view contains only one block.
  if(!mesh.boundingSphere)mesh.computeBoundingSphere()
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    matrix.premultiply(mesh.matrixWorld)
    const key=Math.floor(matrix.elements[12]/28)+','+Math.floor(matrix.elements[14]/28)
    let cell=cells.get(key)
    if(!cell){
      cell={box:new T.Box3(),pass:1}
      cells.set(key,cell)
    }
    cell.box.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix))
    const previous=runs.at(-1)
    if(previous?.cell===cell)previous.end++
    else runs.push({cell,start:i,end:i+1})
  }
  for(const run of runs){
    run.matrix=source.subarray(run.start*16,run.end*16)
    run.tint=colors?.subarray(run.start*3,run.end*3)
    run.slot=run.start
    run.packed=0
  }
  transforms.setUsage(T.DynamicDrawUsage)
  tints?.setUsage(T.DynamicDrawUsage)
  let count=mesh.count,shadowCount=count,packed=0
  if(casts){
    // Casters form a prefix. No second matrix buffer or extra draw is
    // needed, and off-screen objects still cast their full shadows.
    mesh.onBeforeShadow=()=>{mesh.count=shadowCount}
    mesh.onAfterShadow=()=>{mesh.count=count}
  }
  function upload(attribute,first,end){
    // A culled mesh can still have an outstanding update from a previous
    // view. In that case refresh the entire active prefix in one transfer.
    if(attribute.updateRanges.length){first=0;end=count}
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(first*attribute.itemSize,(end-first)*attribute.itemSize)
    attribute.needsUpdate=true
  }
  return function update(view,mirror,shadow,sameShadow){
    let changed=!view&&shadowCount!==count
    for(const cell of cells.values()){
      const box=cell.box
      const caster=casts&&(sameShadow?cell.pass===2:shadow?.intersectsBox(box))
      const pass=caster?2:!view||view.intersectsBox(box)||mirror?.intersectsBox(box)?1:0
      if(cell.pass!==pass){changed=true;cell.pass=pass}
    }
    if(!changed)return
    let first=transforms.count,end=0
    count=0
    for(let pass=2;pass>=1;pass--){
      for(const run of runs){
        if(run.cell.pass!==pass)continue
        // Only immutable runs from the immediately previous packing are
        // reusable. A newly visible run's old slot may have been overwritten.
        const next=count+run.end-run.start
        if(run.packed!==packed||run.slot!==count){
          transforms.array.set(run.matrix,count*16)
          if(tints)tints.array.set(run.tint,count*3)
          first=Math.min(first,count)
          end=next
          run.slot=count
        }
        run.packed=packed+1
        count=next
      }
      if(pass===2)shadowCount=count
    }
    packed++
    // Environment probes need all six directions, including all casters.
    if(!view)shadowCount=count
    mesh.castShadow=casts&&shadowCount>0
    mesh.count=count
    mesh.visible=count>0
    if(end){
      upload(transforms,first,end)
      if(tints)upload(tints,first,end)
    }
  }
}

export function districtVisibility(scene,camera,sun,wet){
  const batches=[]
  scene.updateMatrixWorld()
  scene.traverse(mesh=>{
    if(mesh.filterDistrict)batches.push(mesh.filterDistrict.bind(mesh))
    if(mesh.isInstancedMesh&&mesh.count>=256&&!mesh.material.transparent&&
       mesh.instanceMatrix.usage===T.StaticDrawUsage)batches.push(districtBatch(mesh))
  })
  const view=new T.Frustum(),mirror=new T.Frustum()
  const lastShadow=new T.Frustum()
  let hadShadow=false
  const vp=new T.Matrix4(),reflect=new T.Matrix4().makeScale(1,-1,1)
  const previous=new T.Matrix4(),sunPosition=new T.Vector3()
  let lastSpan=0,mirrored=false
  scene.onBeforeRender=(renderer,scene,eye)=>{
    // The planar mirror nests a render in the main pass. Keep the same
    // instance list for both views, including objects only in the reflection.
    if(eye!==camera)return
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const span=renderer.shadowMap.enabled?sun.shadow.camera.right:0
    if(previous.equals(vp)&&mirrored===wet.visible&&lastSpan===span&&sunPosition.equals(sun.position))return
    view.setFromProjectionMatrix(vp)
    previous.copy(vp)
    mirrored=wet.visible
    if(mirrored){
      reflect.elements[13]=2*wet.position.y
      mirror.setFromProjectionMatrix(vp.multiply(reflect))
      // The reflector changes its depth planes for oblique clipping.
      // Only its four side planes are shared with the reflected view.
      for(let i=4;i<6;i++)mirror.planes[i].constant=Infinity
    }
    if(span&&(lastSpan!==span||!sunPosition.equals(sun.position)))sun.shadow.updateMatrices(sun)
    lastSpan=span
    sunPosition.copy(sun.position)
    // The sun follows the walker in three-metre increments. Most camera
    // changes leave the exact shadow frustum and caster membership intact.
    const shadow=span?sun.shadow.getFrustum():null
    const sameShadow=!!shadow&&hadShadow&&shadow.planes.every((p,i)=>p.equals(lastShadow.planes[i]))
    if(shadow&&!sameShadow)lastShadow.copy(shadow)
    hadShadow=!!shadow
    for(const batch of batches)batch(view,mirrored?mirror:null,shadow,sameShadow)
  }
  return function restore(){
    previous.identity()
    hadShadow=false
    for(const batch of batches)batch(null,null,null)
  }
}
