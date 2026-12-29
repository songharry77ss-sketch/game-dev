import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

// Linear HDR scene, depth-derived ambient contact, highlight scatter, then display transfer.
// Only the on-screen camera uses this pipeline. Mirrors and cube probes stay linear.
const vertexShader=`
varying vec2 tc;
void main(){
 tc=uv;
 gl_Position=vec4(position.xy,0.,1.);
}`
const common=`
varying vec2 tc;
uniform vec2 pixel, proj;
uniform sampler2D beauty, distances;
uniform float nightMode;
const vec3 luma=vec3(.2126,.7152,.0722);
float zAt(vec2 uv){
  // Single-level render targets. Depth discontinuities can send adjacent
  // fragments down different branches, making implicit gradients undefined.
  float d=textureLod(distances,uv,0.).x;
  return 103.5/(1150.-d*1149.91);
}
vec3 posAt(vec2 uv){
  float z=zAt(uv);
  return vec3((2.*uv-1.)*proj,-1.)*z;
}
`
const contact=common+`
// Nearest of the forward and backward differences avoids a false normal at the silhouette.
vec3 normalAt(vec2 uv,vec3 p){
  vec3 a=posAt(uv+vec2(pixel.x,0.))-p,b=p-posAt(uv-vec2(pixel.x,0.));
  vec3 c=posAt(uv+vec2(0.,pixel.y))-p,d=p-posAt(uv-vec2(0.,pixel.y));
  return normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
}
void main(){
 vec2 uv=(floor(tc/pixel)+.5)*pixel;
 vec3 p=posAt(uv);
 float z=-p.z;
 vec3 glow=texture2D(beauty,tc).rgb;
 float lum=dot(glow,luma);
 glow*=smoothstep(mix(.65,.22,nightMode),mix(1.8,.75,nightMode),lum);
 float occlusion=0.;
 if(z<74.){
   vec3 n=normalAt(uv,p);
   float angle=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.28318;
   vec2 arm=vec2(cos(angle),sin(angle));
   float radius=clamp(.162*z,.29,1.48);
   vec2 scale=.5*radius/(proj*z);
   for(int i=0;i<12;i++){
     float f=(float(i)+.72)/12.;
     vec2 u=uv+arm*scale*(.13+.87*f)*f;
     vec3 v=posAt(u)-p;
     float distance2=dot(v,v);
     float slope=dot(n,v)*inversesqrt(distance2+.00005);
     float term=max(0.,slope-.105)*max(0.,1.-distance2/(radius*radius));
     occlusion+=term;
     arm=mat2(-.73737,.67549,-.67549,-.73737)*arm;
   }
   occlusion*=1.-smoothstep(30.,74.,z);
 }
 gl_FragColor=vec4(min(glow,vec3(5.)),1.-min(.68,occlusion*.19));
}`
const blur=common+`
uniform sampler2D small;
uniform vec2 axis;
void main(){
 vec3 c=texture2D(small,tc).rgb*.2;
 for(int i=1;i<5;i++){
   vec2 offset=float(i)*axis;
   c+=.04*(5.-float(i))*(texture2D(small,tc+offset).rgb+texture2D(small,tc-offset).rgb);
 }
 gl_FragColor=vec4(c,1.);
}`
// Store the out-of-focus layer as premultiplied radiance and coverage.
// Reject *individual* foreground pixels before filtering. This prevents
// a dark halo around the speaker's hair, the mic and the tip of the flute.
const separate=common+`
uniform float subjectDepth;
uniform sampler2D aoTex;
vec4 background(vec2 at){
 float w=smoothstep(subjectDepth,subjectDepth+.34,zAt(at));
 return vec4(texture2D(beauty,at).rgb*w,w);
}
void main(){
 vec2 uv=(2.*floor(gl_FragCoord.xy)+1.)*pixel;
 vec2 d=.5*pixel;
 vec4 field=.25*(background(uv-d)+background(uv+d)
      +background(uv+vec2(d.x,-d.y))+background(uv+vec2(-d.x,d.y)));
 float a=texture2D(aoTex,tc).a;
 gl_FragColor=vec4(field.rgb*a*a,field.a);
}`
// A disk at half resolution resolves fine lettering and road markings
// without the multiple copies produced by sparse full-resolution taps.
const aperture=common+`
uniform float subjectDepth,focus;
uniform sampler2D fieldTex;
void main(){
 vec4 center=texture2D(fieldTex,tc);
 if(center.a<.001){gl_FragColor=vec4(0.);return;}
 float z=zAt(tc);
 float coc=smoothstep(.0,.89,1.-subjectDepth/z);
 float radius=clamp(.00435/min(pixel.x,pixel.y),3.8,8.);
 vec2 stepUV=pixel*radius*mix(.4,1.,coc)*focus;
 vec4 sum=center;
 vec2 direction=vec2(1.,0.);
 for(int i=0;i<6;i++){
   sum+=textureLod(fieldTex,tc+stepUV*.438*direction,0.);
   direction=mat2(.5,.8660254,-.8660254,.5)*direction;
 }
 direction=vec2(.9659258,.258819);
 for(int i=0;i<12;i++){
   sum+=.81*textureLod(fieldTex,tc+stepUV*.844*direction,0.);
   direction=mat2(.8660254,.5,-.5,.8660254)*direction;
 }
 gl_FragColor=sum/16.72;
}`
const finish=common+`
uniform sampler2D aoTex, wide;
uniform sampler2D outOfFocus;
uniform vec3 solar;
uniform float focus;
uniform float subjectDepth;
uniform float facing;
float detailAO(){
 vec2 t=2.*pixel;
 return texture2D(aoTex,tc).a*.32+.17*(
  texture2D(aoTex,tc+t).a+texture2D(aoTex,tc-t).a+
  texture2D(aoTex,tc+vec2(t.x,-t.y)).a+texture2D(aoTex,tc+vec2(-t.x,t.y)).a);
}
vec3 lens(vec3 center,float z,vec3 shade){
 if(focus<.035||z<subjectDepth)return center*shade;
 if(focus>.5){
   vec4 layer=texture2D(outOfFocus,tc);
   float fade=smoothstep(.01,.41,1.-subjectDepth/z)*smoothstep(.001,.13,layer.a);
   return mix(center*shade,layer.rgb/max(.001,layer.a),fade);
 }
 // A much smaller circle for the wide shot needs no separate layers.
 vec2 size=pixel*(5.4*focus*smoothstep(subjectDepth,subjectDepth+9.,z));
 vec3 b=2.*center;
 vec2 d=vec2(1.,0.);
 for(int j=0;j<6;j++){
   b+=textureLod(beauty,tc+d*size,0.).rgb;
   d=mat2(.5,.8660254,-.8660254,.5)*d;
 }
 return b*.125*shade;
}
vec3 film(vec3 x){
 // A soft shoulder retains the texture of white paint in direct sun.
 x=max(vec3(0.),x);
 vec3 c=x*(2.1*x+.195)/(x*(2.20*x+.71)+.172);
 return clamp(c,0.,1.);
}
void main(){
 vec3 c=texture2D(beauty,tc).rgb;
 float z=zAt(tc);
 vec3 glow=texture2D(wide,tc).rgb;
 float ao=detailAO();
 c=lens(c,z,vec3(ao*ao,ao*ao,mix(ao*ao,ao,.20)));
 c+=glow*mix(.125,.54,nightMode);
 if(nightMode<1.&&facing>0.){
   vec3 ray=normalize(vec3((2.*tc-1.)*proj,-1.));
   float facingSun=max(0.,dot(ray,solar));
   float h=pow(facingSun,10.)*.034+pow(facingSun,54.)*.26;
   c+=vec3(1.,.666,.37)*h*facing*(1.-nightMode)*(.22+.78*smoothstep(18.,95.,z));
 }
 vec3 warm=vec3(1.042,1.005,.975);
 vec3 cool=vec3(.90,1.015,1.104);
 float brightness=dot(c,luma);
 c*=mix(cool,warm,smoothstep(.038,.61,brightness));
 c=mix(vec3(dot(c,luma)),c,1.015);
 // Daylight on glass and fabric. Deep shadows stay neutral while warm
 // highlights roll off before the display transfer.
 float contrast=mix(.864,1.082,smoothstep(.009,.24,brightness));
 c=film(c*mix(.966*contrast,1.28,nightMode));
 vec2 corner=2.*tc-1.;
 c*=1.-.125*dot(corner,corner);
 c+=mix(vec3(.0015,.0019,.0027),vec3(.003,.004,.006),nightMode);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`

export function filmPipeline(renderer,camera,sun,dark){
 if(!renderer.extensions.has('EXT_color_buffer_float'))return null
 const uniforms={pixel:{value:new T.Vector2()},proj:{value:new T.Vector2()},solar:{value:new T.Vector3()},
   beauty:{value:null},distances:{value:null},aoTex:{value:null},wide:{value:null},small:{value:null},
   fieldTex:{value:null},outOfFocus:{value:null},
   focus:{value:0},subjectDepth:{value:1.95},facing:{value:1},axis:{value:new T.Vector2()},nightMode:dark}
 const pass=fragmentShader=>new FullScreenQuad(new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false}))
 const occlude=pass(contact),scatter=pass(blur),out=pass(finish)
 const split=pass(separate),defocus=pass(aperture)
 const target=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const ao=target(),soft=target(),halo=target()
 const field=target(),lens=target()
 uniforms.fieldTex.value=field.texture
 uniforms.beauty.value=hdr.texture
 uniforms.distances.value=hdr.depthTexture
 uniforms.aoTex.value=ao.texture
 uniforms.wide.value=halo.texture
 const sunDir=uniforms.solar.value
 let lastW=0,lastH=0,previous
 function draw(scene,quality,focus,subjectDepth=1.95){
   const {width:w,height:h}=renderer.domElement
   if(w!==lastW||h!==lastH||previous!==quality){
     hdr.dispose()
     hdr.samples=quality==='high'?2:0
     hdr.setSize(w,h)
     ao.setSize(Math.ceil(w/2),Math.ceil(h/2))
     soft.setSize(Math.ceil(w/4),Math.ceil(h/4))
     halo.setSize(soft.width,soft.height)
     uniforms.pixel.value.set(1/w,1/h)
     lastW=w;lastH=h;previous=quality
   }
   renderer.setRenderTarget(hdr)
   renderer.render(scene,camera)
   const projection=camera.projectionMatrix.elements
   uniforms.proj.value.set(1/projection[0],1/projection[5])
   sunDir.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse)
   uniforms.facing.value=Math.max(0,-sunDir.z)
   uniforms.focus.value=focus
   uniforms.subjectDepth.value=subjectDepth
   renderer.setRenderTarget(ao);occlude.render(renderer)
   if(focus>.5){
     field.setSize(ao.width,ao.height)
     lens.setSize(ao.width,ao.height)
     renderer.setRenderTarget(field);split.render(renderer)
     renderer.setRenderTarget(lens);defocus.render(renderer)
     uniforms.outOfFocus.value=lens.texture
   }else uniforms.outOfFocus.value=ao.texture
   uniforms.small.value=ao.texture;uniforms.axis.value.set(5/w,0)
   renderer.setRenderTarget(soft);scatter.render(renderer)
   uniforms.small.value=soft.texture;uniforms.axis.value.set(0,5/h)
   renderer.setRenderTarget(halo);scatter.render(renderer)
   renderer.setRenderTarget(null);out.render(renderer)
 }
 return draw
}
