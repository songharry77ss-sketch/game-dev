import {MathUtils} from 'three'

// Distance to the segment from the player's centre to the chase camera.
// Only a body in front of the player can obstruct the view. Interpolate
// over the width of a shoulder instead of popping models out of existence.
export function coverage(eye,target,person){
  const dx=eye.x-target.x,dz=eye.z-target.z
  const px=person.x-target.x,pz=person.z-target.z
  const len2=dx*dx+dz*dz
  if(len2<.04||px*px+pz*pz>len2+4)return 0
  const t=(px*dx+pz*dz)/len2
  if(t<=0||t>1+.35/Math.sqrt(len2))return 0
  const y=target.y+.96+t*(eye.y-target.y-.96)-person.y
  if(y>2.1||y<-.1)return 0
  const side=Math.hypot(px-t*dx,pz-t*dz)
  return (1-MathUtils.smoothstep(side,.32,.61))*
    MathUtils.smoothstep(t*Math.sqrt(len2),.12,.54)*
    (1-MathUtils.smoothstep(y,1.67,2.1))
}

export function makeSightline(camera){
  const occupants=[]
  function add(group){
    const amount={value:0}
    occupants.push({group,amount})
    group.traverse(object=>{
      const m=object.material
      if(!m?.isMeshStandardMaterial)return
      const original=m.onBeforeCompile,key=m.customProgramCacheKey()
      m.customProgramCacheKey=()=>key+'-chase'
      m.onBeforeCompile=function(shader,renderer){
        original.call(this,shader,renderer)
        shader.uniforms.cover=amount
        // The shadow material is independent. The virtual reflection camera
        // sits below the wet pavement and still shows the whole figure.
        shader.fragmentShader='uniform float cover;\n'+shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          if(cover>0. && cameraPosition.y>.14){
            float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
            if(threshold<cover) discard;
          }`)
      }
    })
  }
  const second={x:0,y:.15,z:0}
  function update(target,partner){
    const eye=camera.position
    if(partner){second.x=partner.x;second.z=partner.z}
    for(const {group,amount} of occupants){
      if(!target||!group.visible){amount.value=0;continue}
      const point=group.position
      if(partner&&point.x===partner.x&&point.z===partner.z){amount.value=0;continue}
      const first=coverage(eye,target,point)
      amount.value=partner?Math.max(first,coverage(eye,second,point)):first
    }
  }
  return {add,update}
}
