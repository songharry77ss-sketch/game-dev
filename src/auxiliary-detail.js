// The same animated vertices serve the street camera, the shadow map and
// the wet pavement. An extra range in the index buffer skips interior samples
// of curved cloth and hair in the lower-resolution passes only.
export function reducedGrid(indices,start,cols,rows){
  const dx=cols>=56?3:cols>=12||cols===4?2:1
  const dy=rows>=42?3:rows>=6?2:1
  for(let y=0;y<rows;y+=dy){
    const top=start+y*(cols+1),bottom=start+Math.min(rows,y+dy)*(cols+1)
    for(let x=0;x<cols;x+=dx){
      const right=Math.min(cols,x+dx)
      indices.push(top+x,top+right,bottom+right,top+x,bottom+right,bottom+x)
    }
  }
}

export function auxiliaryDetail(mesh,full,light){
  const geo=mesh.geometry,split=full.length,size=light.length
  geo.setIndex(full.concat(light))
  const original=()=>geo.setDrawRange(0,split)
  const reduced=()=>geo.setDrawRange(split,size)
  original()
  mesh.onBeforeShadow=reduced
  mesh.onAfterShadow=original
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    if(camera.userData.roadReflection)reduced()
    else original()
  }
  mesh.onAfterRender=original
}
