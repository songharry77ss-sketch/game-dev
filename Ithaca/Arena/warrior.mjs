import { forgings } from './warriorData.mjs';

// One draw call per warrior. All instances share bind geometry and PBR maps,
// while bones and blending clocks remain independent.
const forgeLibraries = new WeakMap();
function stream(encoded) {
  const raw=atob(encoded), bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  const view=new DataView(bytes.buffer);
  let p=0;
  return {
    byte:()=>bytes[p++], parent:()=>view.getInt8(p++),
    u16:()=>view.getUint16((p+=2)-2,true),
    i16:()=>view.getInt16((p+=2)-2,true),
    count:()=>view.getUint32((p+=4)-4,true),
    check(){ if(p!==bytes.length) throw new Error('Incomplete warrior asset'); }
  };
}

function library(T) {
  if(forgeLibraries.has(T))return forgeLibraries.get(T);
  const src=stream(forgings.maps), length=512*256*4;
  const pigment=new Uint8Array(length), finish=new Uint8Array(length);
  for(let i=0;i<512*192*4;i+=4){
    pigment[i]=src.byte(); pigment[i+1]=src.byte(); pigment[i+2]=src.byte();
    pigment[i+3]=255; finish[i+2]=src.byte(); finish[i+1]=src.byte(); finish[i+3]=255;
  }
  src.check();
  function image(bytes,color){
    const texture=new T.DataTexture(bytes,512,256,T.RGBAFormat);
    if(color) texture.colorSpace=T.SRGBColorSpace;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;
    texture.anisotropy=4;
    texture.needsUpdate=true;
    return texture;
  }
  const mask=image(finish,false);
  const template=new T.MeshStandardMaterial({
    name:'Hammered bronze, wool and hide', map:image(pigment,true),
    metalnessMap:mask, metalness:.9, roughnessMap:mask, roughness:1,
    envMapIntensity:1.1
  });
  const rig=stream(forgings.joints);
  const hierarchy=Array.from({length:rig.byte()},()=>[
    rig.parent(), rig.i16()*.0001, rig.i16()*.0001, rig.i16()*.0001
  ]);
  rig.check();
  // Unrotated bind frame. The blade is a leaf-shaped diamond, with the
  // polished edges on +/-Y and the point .95m along the grip's local Z.
  const gripOrigin=new T.Vector2();
  for(let i=14;i>=0;i=hierarchy[i][0]){
    gripOrigin.x+=hierarchy[i][2];gripOrigin.y+=hierarchy[i][3];
  }
  const fabric=typeof document!=='undefined'&&document.getElementById('fabric');
  const detail=fabric?new T.Texture(fabric):null;
  if(detail){
    detail.colorSpace=T.SRGBColorSpace;detail.anisotropy=4;detail.needsUpdate=true;
  }
  function finishFor(edgeFlash){
    // One material per actor for the per-swing uniform. Texture bindings,
    // shader program and geometry stay shared; no transparent trail pass.
    const material=template.clone();
    if(!detail)return material;
    material.onBeforeCompile=s=>{
      s.uniforms.weave={value:detail};
      s.uniforms.gripOrigin={value:gripOrigin};
      s.uniforms.edgeFlash={value:edgeFlash};
      s.vertexShader='uniform vec2 gripOrigin; varying vec2 bladeCoord;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        bladeCoord=skinIndex.x==14. ? position.yz-gripOrigin : vec2(0.);`);
      s.fragmentShader='uniform sampler2D weave; uniform vec3 edgeFlash; varying vec2 bladeCoord;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 tile=vMapUv*vec2(8.,4.);
        float id=floor(tile.x)+8.*floor(tile.y),metal=step(15.5,id),skin=1.-step(1.5,id);
        float hair=step(1.5,id)-step(4.5,id);
        float cloth=step(8.5,id)-metal+step(4.5,id)-step(5.5,id);
        vec2 patchUV=(vec2(1.-cloth-skin,cloth+metal)+.019+.962*fract(tile))*.5;
        vec3 grain=texture2D(weave,patchUV).rgb;
        float avg=.092*metal+.026*cloth+.206*skin+.025*(1.-metal-cloth-skin);
        float relief=clamp(.43*dot(grain,vec3(.48,.39,.13))/max(.01,avg),0.,1.);
        diffuseColor.rgb*=mix(.64+relief*.8,.83,hair);
        diffuseColor.rgb=mix(diffuseColor.rgb,grain*.91,.21*skin);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.92,.95),metal*clamp((grain.g-grain.r)*4.,0.,1.));`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
        vec3 a1=cross(ty,normal),b1=cross(normal,tx);
        float det1=dot(tx,a1);
        vec3 bumpSlope=sign(det1)*(dFdx(relief)*a1+dFdy(relief)*b1)/max(abs(det1),1e-7);
        normal=normalize(normal-clamp(mix(.00074,.00145,metal)*mix(1.,.38,hair)*bumpSlope,-.13,.13));`)
      .replace('#include <opaque_fragment>',`
        // Anchor the cool sky break and the pyres to the coast, even when
        // the player turns the camera. The bronze picks up a tighter horizon.
        vec3 worldN=normal*mat3(viewMatrix);
        vec3 toEye=normalize(vViewPosition);
        float grazing=1.-clamp(dot(normal,toEye),0.,1.);
        float rim=grazing*grazing;
        float skyFacing=clamp(.49+.51*worldN.y,0.,1.);
        float cold=max(0.,dot(worldN,vec3(-.77,.51,-.38)));
        float warm=max(0.,dot(worldN,vec3(.94,.19,-.28)));
        vec3 skylight=vec3(.39,.60,.93);
        vec3 ember=vec3(1.,.36,.105);
        vec3 fabricTint=mix(vec3(1.),vec3(.93,.66,.52),skin);
        outgoingLight+=diffuseColor.rgb*skylight*(.15+.30*skyFacing+.18*cold)*(1.-metal*.69);
        outgoingLight+=fabricTint*skylight*(.008+.02*hair)*skyFacing;
        vec3 rimTint=skylight*cold+ember*warm;
        outgoingLight+=rimTint*rim*(.235+.085*cloth+.135*hair+.13*skin+.43*metal);
        float reflY=(reflect(-toEye,normal)*mat3(viewMatrix)).y;
        float horizon=smoothstep(-.13,.09,reflY)*(1.-smoothstep(.09,.57,reflY));
        outgoingLight+=metal*(.22+relief*.33)*(.66+rim)*(
          skylight*(.074*skyFacing+.25*horizon)+ember*.29*warm*warm);
        // Only the moving, leading silver bevel catches this reflection.
        // Taper its ends along the actual metal, respecting depth and occlusion.
        if(edgeFlash.x>0. && abs(id-22.)<.5 && bladeCoord.x*edgeFlash.y>0.){
          float spot=max(0.,1.-abs(bladeCoord.y-edgeFlash.z)*6.5);
          outgoingLight+=vec3(1.38,1.69,1.9)*edgeFlash.x*spot*spot;
        }
        #include <opaque_fragment>`);
    };
    return material;
  }
  const data={finishFor,hierarchy,shapes:new Map(),clips:new Map()};
  forgeLibraries.set(T,data);
  return data;
}

function figure(T,lib,role){
  if(lib.shapes.has(role))return lib.shapes.get(role);
  const r=stream(forgings[role]), count=r.count(), total=r.count();
  const pos=new Float32Array(3*count), tex=new Uint16Array(2*count);
  const weights=new Uint8Array(4*count), joints=new Uint16Array(4*count);
  for(let i=0;i<count;i++){
    for(let j=0;j<3;j++) pos[3*i+j]=r.i16()*.0001;
    tex[2*i]=r.u16(); tex[2*i+1]=r.u16();
    joints[4*i]=r.byte(); joints[4*i+1]=r.byte();
    weights[4*i+1]=r.byte(); weights[4*i]=255-weights[4*i+1];
  }
  const triangles=new Uint16Array(total);
  for(let i=0;i<total;i++) triangles[i]=r.u16();
  r.check();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(tex,2,true));
  g.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
  // The outer stage mirrors Z. Three tracks a negative world determinant
  // when setting front-face winding, so preserve the original normals here.
  g.setIndex(new T.BufferAttribute(triangles,1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  lib.shapes.set(role,g);
  return g;
}

function motion(lib,name){
  if(lib.clips.has(name))return lib.clips.get(name);
  const r=stream(forgings[name]), frames=r.u16(), size=3+lib.hierarchy.length*4;
  const values=new Float32Array(frames*size);
  for(let i=0;i<values.length;i++)
    values[i]=r.i16()/(i%size<3 ? 10000 : 32767);
  r.check();
  const track={values,frames,size};
  lib.clips.set(name,track);
  return track;
}

export function makeWarrior(THREE,role='hero'){
  const T=THREE, lib=library(T);
  if(role!=='damon' && role!=='enemy')role='hero';
  const root=new T.Group();
  root.name=role;
  const edgeFlash=new T.Vector3();
  const model=new T.SkinnedMesh(figure(T,lib,role),lib.finishFor(edgeFlash));
  model.name=role+' armor';
  model.castShadow=true; model.receiveShadow=true;
  model.boundingSphere=new T.Sphere(new T.Vector3(0,.93,0),2.85);
  root.add(model);
  const bones=[];
  for(const [parent,x,y,z] of lib.hierarchy){
    const joint=new T.Bone();
    joint.position.set(x,y,z);
    joint.name='Joint '+bones.length;
    (parent<0?model:bones[parent]).add(joint);
    bones.push(joint);
  }
  bones[11].name='Shield grip';
  bones[14].name='Sword grip';
  bones[2].name='Head';
  model.updateMatrixWorld(true);
  model.bind(new T.Skeleton(bones));
  const a=new T.Quaternion(), b=new T.Quaternion(), target=new T.Vector3();
  const soles=[new T.Vector3(),new T.Vector3()];
  const inverse=new T.Matrix4(), local=new T.Matrix4();
  const tip=new T.Vector3(), lastTip=new T.Vector3(), velocity=new T.Vector3();
  function accents(action,phase,dt,continuous){
    // Resolve just the foot chains. Keep both contacts in actor space even
    // when the parent stage mirrors Z. Raised toes lose their dark core.
    root.updateWorldMatrix(true,false);
    inverse.copy(root.matrixWorld).invert();
    for(let i=0;i<2;i++){
      const foot=bones[5+3*i];
      foot.updateWorldMatrix(true,false);
      local.multiplyMatrices(inverse,foot.matrixWorld);
      const e=local.elements;
      const soleHeight=e[13]-.087*e[5]+e[9]*(e[9]<0?.21:-.089);
      soles[i].set(e[12]+.062*e[8],e[14]+.062*e[10],
        1-T.MathUtils.smoothstep(soleHeight,.009,.182));
    }
    edgeFlash.x=0;
    if(role==='damon'||!(action==='light'||action==='returnCut'||action==='finisher'||
        action==='heavy'||action==='enemy'))return;
    const grip=bones[14];
    grip.updateWorldMatrix(true,false);
    tip.set(0,0,.87).applyMatrix4(grip.matrixWorld);
    if(continuous&&dt>0&&phase>.32&&phase<.714){
      velocity.subVectors(tip,lastTip).multiplyScalar(1/dt);
      const e=grip.matrixWorld.elements;
      const across=velocity.x*e[4]+velocity.y*e[5]+velocity.z*e[6];
      const envelope=T.MathUtils.smoothstep(phase,.32,.48)*(1-T.MathUtils.smoothstep(phase,.56,.714));
      const energy=T.MathUtils.smoothstep(velocity.lengthSq(),36,420);
      edgeFlash.set(energy*envelope,across<0?-1:1,.45+.37*T.MathUtils.smoothstep(phase,.35,.68));
    }
    lastTip.copy(tip);
  }
  let gait=0, idle=0, previous='', transition=0;
  function pose(action='idle',phase=0,speed=0,dt=0){
    const pace=Math.abs(speed);
    idle=(idle+dt*2.55/(2*Math.PI))%1;
    gait=(gait+dt*Math.min(13.8,Math.max(5.4,pace*3.5))/(2*Math.PI))%1;
    if(action==='idle' && pace>.18)action='walk';
    if(role==='damon' && action==='sprint')action='walk';
    let name=role==='damon' && forgings['damon_'+action]?'damon_'+action:'motion_'+action;
    if(!forgings[name])name='motion_idle';
    const {values,frames,size}=motion(lib,name);
    const t=action==='walk'||action==='sprint'?gait:
        action==='idle'?idle:Math.max(0,Math.min(1,phase));
    const sample=t*(frames-1), start=Math.floor(sample), u=sample-start;
    let j=start*size, k=Math.min(frames-1,start+1)*size;
    const continuous=previous===name;
    if(!continuous)transition=previous && dt>0?.078:0;
    previous=name;
    const mix=dt>0 && transition>0?Math.min(1,dt/transition):1;
    transition=Math.max(0,transition-dt);
    target.set(values[j]*(1-u)+values[k]*u,values[j+1]*(1-u)+values[k+1]*u,
               values[j+2]*(1-u)+values[k+2]*u);
    bones[0].position.lerp(target,mix);
    j+=3; k+=3;
    for(let i=0;i<bones.length;i++,j+=4,k+=4){
      a.fromArray(values,j).normalize();
      b.fromArray(values,k).normalize();
      bones[i].quaternion.slerp(a.slerp(b,u),mix);
    }
    accents(action,phase,dt,continuous);
  }
  pose();
  return {root,pose,soles};
}
