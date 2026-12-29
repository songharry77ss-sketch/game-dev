import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {canvasTexture} from './geometry.js'
import {moistureGLSL} from './pavement.js'

// A mirrored camera supplies the actual storefronts, moving lights and traffic.
// Break up the reflected image with two scales of road texture and vertical blur.
function wetRoad(noise,stone,night){
  const shader={
    ...Reflector.ReflectorShader,
    vertexShader:Reflector.ReflectorShader.vertexShader
      .replace('uniform mat4 textureMatrix;', 'uniform mat4 textureMatrix; varying vec2 metres;')
      .replace('vUv =','metres = position.xy; vUv ='),
    fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform sampler2D tRoad;
    uniform float dusk;
    varying vec4 vUv;
    varying vec2 metres;
    void main(){
      vec2 away=cameraPosition.xz-vec2(metres.x,-metres.y);
      float r2=dot(away,away);
      if(r2>=260.*260.){gl_FragColor=vec4(0.);return;}
      vec2 uv=vUv.xy/vUv.w;
      vec3 grain=texture2D(tRoad,metres*.119).rgb;
      float ripple=texture2D(tRoad,metres*vec2(.058,.48)).g-.126;
      float dx=(grain.r-.128)*.056;
      float dy=(grain.b-.128)*.69+ripple*.31;
      uv+=vec2(dx,dy);
      vec3 incoming=vec3(0.);
      // The reflection has a single level. Avoid implicit derivatives
      // after the per-pixel distance cutoff, including in the blur taps.
      for(int i=-3;i<=3;i++)incoming+=textureLod(tDiffuse,uv+vec2(0.,float(i)*.014),0.).rgb;
      float mask=clamp(1.2-grain.g*3.,.15,1.);
      float fade=1.-smoothstep(80.,260.,sqrt(r2));
      gl_FragColor=vec4(incoming*(.82/7.), mask*fade*mix(.105,.61,dusk));
      #include <colorspace_fragment>
    }`
  }
  const mesh=new Reflector(new T.PlaneGeometry(2400,2400),{textureWidth:960,textureHeight:540,multisample:0,clipBias:.001,shader})
  mesh.material.uniforms.tRoad={value:noise}
  mesh.material.uniforms.dusk=night
  mesh.material.transparent=true;mesh.material.depthWrite=false
  mesh.material.blending=T.AdditiveBlending
  // Anchor the reflected camera at shoe contact height, with a 13 cm
  // offset for the traffic lanes. Both surfaces share one mirrored render.
  mesh.rotation.x=-Math.PI/2;mesh.position.y=.15
  mesh.geometry.translate(0,0,-.133)
  mesh.renderOrder=-4
  const surface=new T.ShaderMaterial({
    uniforms:{...mesh.material.uniforms,tStone:{value:stone.material.normalMap},tArm:{value:stone.material.roughnessMap}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:shader.vertexShader,
    fragmentShader:`
      varying vec4 vUv;
      varying vec2 metres;
      uniform sampler2D tDiffuse, tStone, tArm;
      ${moistureGLSL}
      uniform float dusk;
      void main(){
        vec2 world=vec2(metres.x,-metres.y);
        vec2 away=cameraPosition.xz-world;
        float r2=dot(away,away);
        if(r2>=88.*88.){gl_FragColor=vec4(0.);return;}
        vec2 uv=world/4.2;
        vec3 n=texture2D(tStone,uv).rgb*2.-1.;
        vec3 info=texture2D(tArm,uv).rgb;
        float dist=sqrt(r2);
        // Damp patches stay fixed in the street's coordinates as the camera
        // moves. Grooves between stones break up long window reflections.
        vec2 wetness=stoneMoisture(world);
        float rain=wetness.x,pores=wetness.y;
        float cosV=normalize(cameraPosition-vec3(world.x,.15,world.y)).y;
        float fresnel=pow(clamp(1.-cosV,0.,1.),3.);
        float grout=smoothstep(.61,.99,info.r)*smoothstep(.48,.96,n.z);
        float film=mix(.055,.77,rain)*(.29+fresnel)*(.08+.92*grout);
        float alpha=clamp(film,.016,.61)*(1.-smoothstep(35.,88.,dist));
        vec2 screen=vUv.xy/vUv.w;
        vec2 spread=vec2(.022,.068)*mix(1.42,.185,rain);
        screen+=spread*(n.xy+vec2(.13,.37)*(pores-.12));
        vec3 col=textureLod(tDiffuse,screen,0.).rgb*.32;
        for(int k=1;k<=3;k++){
          vec2 offset=vec2(.17*sin(float(k)*3.8),float(k)*.19)*spread;
          col+=(textureLod(tDiffuse,screen+offset,0.).rgb+textureLod(tDiffuse,screen-offset,0.).rgb)*.11333;
        }
        gl_FragColor=vec4(min(col,vec3(4.))*mix(.79,1.46,dusk),alpha);
        #include <colorspace_fragment>
      }`
  })
  const mirror=new T.Mesh(stone.geometry.clone().translate(0,-.148,0).rotateX(Math.PI/2),surface)
  mirror.renderOrder=-3
  mesh.add(mirror)
  // Stone is double sided. At grazing incidence the oblique clip plane
  // otherwise captures the underside of the pavement instead of the street.
  const reflect=mesh.onBeforeRender
  mesh.onBeforeRender=function(...args){
    const scene=args[1],wasVisible=stone.visible,auto=scene.matrixWorldAutoUpdate
    stone.visible=false
    // The outer render has already updated the entire scene graph. Only
    // the reflected camera needs a new transform in the nested render.
    scene.matrixWorldAutoUpdate=false
    try{reflect.apply(this,args)}
    finally{stone.visible=wasVisible;scene.matrixWorldAutoUpdate=auto}
  }
  return mesh
}
function lampGlows(scene){
  const bulbs=scene.getObjectByName('Street boxes')
  const coords=[],m=new T.Matrix4(),c=new T.Color(),color=new T.Color(0xfaf4dc)
  if(bulbs)for(let i=0;i<bulbs.count;i++){
    bulbs.getColorAt(i,c)
    if(Math.abs(c.g-color.g)>.001 || Math.abs(c.b-color.b)>.001)continue
    bulbs.getMatrixAt(i,m)
    const v=new T.Vector3().setFromMatrixPosition(m)
    if(v.y>8)coords.push(v.x,v.y-.05,v.z)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  const tex=canvasTexture(128,128,c=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64)
    for(const [r,a] of [[0,1],[.09,1],[.17,.54],[.4,.15],[1,0]])grad.addColorStop(r,'rgba(255,224,174,'+a+')')
    c.fillStyle=grad;c.fillRect(0,0,128,128)
  })
  const glow=new T.Points(geo,new T.PointsMaterial({map:tex,size:7,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  scene.add(glow)
  const pools=new T.InstancedMesh(new T.PlaneGeometry(25,25),new T.MeshBasicMaterial({map:tex,transparent:true,blending:T.AdditiveBlending,opacity:.21,depthWrite:false}),coords.length/3)
  for(let i=0;i<coords.length;i+=3)pools.setMatrixAt(i/3,m.makeRotationX(-Math.PI/2).setPosition(coords[i],.04,coords[i+2]))
  scene.add(pools)
  return [glow,pools]
}
export function nightEffects(scene,sun,hemi,car,road,night){
  const wet=wetRoad(road.material.map,scene.getObjectByName('Sidewalk stone'),night)
  scene.add(wet)
  const haze=new T.Mesh(new T.SphereGeometry(940,24,16),new T.ShaderMaterial({
    side:T.BackSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`varying float altitude;
    void main(){
      altitude=normalize(position).y;
      gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
    }`,
    fragmentShader:`varying float altitude;
    void main(){
      float h=max(0.,altitude);
      vec3 haze=mix(vec3(.075,.15,.34),vec3(.51,.24,.36),exp(-h*5.));
      gl_FragColor=vec4(haze, .8*exp(-h*1.9));
    }`
  }))
  haze.frustumCulled=false;scene.add(haze)
  const halos=[...lampGlows(scene),haze]
  const lamps=[]
  // Indirect light from the blue clock and the canopy by the square.
  const blue=new T.PointLight(0x72baff,46,15,2),warm=new T.PointLight(0xffd79e,69,19,2)
  blue.position.set(19.85,4.1,-54.5)
  warm.position.set(28.9,5.3,-58.2)
  const entrance=new T.PointLight(0xffe5be,11.5,9,2)
  entrance.position.set(21.16,2.83,-84.35)
  scene.add(blue,warm,entrance)
  lamps.push(blue,warm,entrance)
  const watts=lamps.map(light=>light.intensity)
  // Headlights belong to the running car. A parked car beside the exit
  // used to wash the canopy, rail and even the far-side sidewalk in white.
  const beams=[]
  for(const side of [-1,1]){
    const beam=new T.SpotLight(0xe5f1ff,103,40,.302,.76,1.32)
    beam.position.set(side*.78,.68,-2.35);beam.target.position.set(side*1.13,-.18,-13.9)
    car.add(beam,beam.target);beams.push(beam)
  }
  let enabled=false,driving=false
  function ignition(inCar){
    driving=inCar
    const on=enabled&&driving
    for(const beam of beams)beam.intensity=on?103:0
    car.userData.night(on)
  }
  function set(value,quality){
    enabled=value;night.value=+value
    hemi.color.set(value?0x7b9bff:0xc9e1ff)
    hemi.groundColor.set(value?0x90546c:0xf5d4b9)
    hemi.intensity=value?.84:1.36
    sun.color.set(value?0xa6caff:0xffdfb5)
    sun.intensity=value?.66:4.34
    scene.fog.color.set(value?0x251b40:0xd6d7d9)
    scene.fog.density=value?.0045:.0026
    scene.backgroundIntensity=value?.012:1.25
    scene.environmentIntensity=value?.36:.42
    wet.visible=quality!=='low'
    // Keep the same light slots on the GPU. Changing the number of
    // visible lights recompiles the entire set of street materials.
    for(const mesh of halos)mesh.visible=value
    lamps.forEach((lamp,i)=>lamp.intensity=value?watts[i]:0)
    scene.traverse(o=>o.userData.night?.(value))
    ignition(driving)
    road.material.color.set(value?0x68758b:0x73828d)
    document.body.classList.toggle('night',value)
  }
  set(false,'auto')
  return {set,wet,ignition,enabled:()=>enabled}
}
