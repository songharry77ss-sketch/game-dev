// The parent applies the Z reflection once. THREE reverses its culling rule on negative determinants.
import encoded from './coast-data.mjs';

const names=['Wet strand','Shells','Basalt','Limestone','Scorched timber','Oak','Pitch','Rigging',
  'Beaten bronze','Canvas','Madder','Marram','Aegean','Shingle','Smoke','Sparks'];
const colors=[0x655d58,0x555157,0x252e36,0x3c464e,0x382f2b,0x564233,0x211e1b,0x927659,
  0xa77442,0x6b6153,0x502927,0x594f34,0x162a3a,0x38383a];
const types=[0,1,1,1,2,2,2,4,3,4,4,4,0,1];
const scales=[.77,1.60,.34,.42,.53,.68,.72,1.78,1.27,1.14,1.21,1.58,.2,1.27];
const finishes=[.76,.56,.70,.77,.71,.61,.55,.77,.29,.79,.75,.78,.18,.45];

function unpack(T) {
  const raw=atob(encoded), bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  const view=new DataView(bytes.buffer);
  let offset=0;
  function u32(){const v=view.getUint32(offset,true);offset+=4;return v;}
  function f32(){const v=view.getFloat32(offset,true);offset+=4;return v;}
  const pieces=names.map((name,id)=>{
    const count=u32(),tri=u32(),lo=[f32(),f32(),f32()],step=[f32(),f32(),f32()];
    const positions=new Float32Array(count*3);
    for(let j=0;j<positions.length;j++,offset+=2){
      const c=j%3;
      positions[j]=lo[c]+step[c]*view.getUint16(offset,true);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(positions,3));
    if(tri){
      const ix=new Uint16Array(tri);
      for(let j=0;j<tri;j++,offset+=2) ix[j]=view.getUint16(offset,true);
      g.setIndex(new T.BufferAttribute(ix,1));
    }
    if(id>=14){
      const cards=new Float32Array(count*4);
      for(let j=0;j<cards.length;j++) cards[j]=f32();
      g.setAttribute('card',new T.BufferAttribute(cards,4));
    } else if(id!==12) g.computeVertexNormals();
    return g;
  });
  if(bytes.length-offset!==256*256*4) throw Error('Corrupt coast field');
  const field=new T.DataTexture(bytes.slice(offset),256,256,T.RGBAFormat);
  field.name='Coast | micro relief';field.wrapS=field.wrapT=T.RepeatWrapping;
  field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter;
  field.anisotropy=2;field.generateMipmaps=true;field.needsUpdate=true;
  return {pieces,field};
}

// Modulate Three's physical BRDF before it evaluates the actual scene lights and shadow maps.
const relief=`
  vec3 cp=vCoast;
  vec2 cuv=(cp.xz+cp.y*vec2(.57,-.83))*coastScale;
  vec4 cm=texture2D(coastTile,cuv*.14);
  vec4 cf=texture2D(coastTile,cuv);
  vec4 cg=texture2D(coastTile,cuv*3.6+.281);
  float ch=.003*(cf.r+.25*cg.a);
  float cwet=0.0;
  if(coastKind<.5){
    float tide=max(-cp.x-2.4,cp.z-25.7)+(cm.r-.5)*2.;
    cwet=clamp(.61+.092*tide+.55*cm.g-.24*cf.g,0.,1.);
    vec4 runnel=texture2D(coastTile,cp.xz*vec2(.128,.403)+.109*cm.gr);
    float pool=smoothstep(.588,.76,cm.g*.46+runnel.r*.39+cf.r*.15+cwet*.126);
    float stones=clamp(cm.r*1.4+.32*cf.g-.39,0.,1.);
    float grains=mix(cg.a,cg.b,stones);
    ch=(.011*cf.r+.012*cf.b*stones+.003*grains+.0008*cg.a)*(1.-pool*.96);
    vec3 shale=mix(vec3(.041,.038,.04),vec3(.25,.213,.167),cf.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,shale,stones*.75)*(.51+.72*grains+.32*cf.b);
    diffuseColor.rgb*=mix(1.,.56,cwet)*(1.-.26*pool)*mix(.7,1.,smoothstep(.02,.45,cf.b));
    roughnessFactor=mix(mix(.71,.50,cwet),.37,pool);
    cwet=max(cwet,pool);
    vec2 sandUV=cp.xz*.267+(cm.rg-.5)*.052;
    vec2 altUV=mat2(.79,-.61,.61,.79)*sandUV*.69+.38;
    vec3 sand=mix(texture2D(coastPhoto,sandUV).rgb,texture2D(coastPhoto,altUV).rgb,smoothstep(.34,.74,cm.r));
    float grain=sqrt(max(.0001,dot(sand,vec3(.23,.68,.09))));
    float contact=1.-.43*smoothstep(3.6,5.7,abs(cp.x)+cm.g*.6);
    ch=mix(ch,.0087*grain+.0026*cf.r+.00012*cg.a,coastDetail)*(1.-.8*pool);
    diffuseColor.rgb=mix(diffuseColor.rgb*.65,sand*vec3(.84,.86,.91)*(.78-.39*cwet-.16*pool),coastDetail);
    diffuseColor.rgb*=contact*(.71+.48*cm.g);
    // Broken reflections of the city and the cold opening in the clouds.
    vec3 eye=normalize(vViewPosition)*mat3(viewMatrix);
    float streak=-eye.x/max(.13,eye.z)+.076*(cf.g-.5)+.084*(cg.r-.5);
    float horizon=smoothstep(.32,.94,eye.z);
    float darkLanes=smoothstep(.21,.73,cf.r*.49+cm.r*.28+cg.g*.23);
    float reflection=(.057*cwet+.67*pool)*(.25+.75*darkLanes)*horizon;
    float amber=exp2(-82.*(streak-.404)*(streak-.404));
    float spire=exp2(-860.*(streak-.317)*(streak-.317))+.65*exp2(-910.*(streak-.482)*(streak-.482));
    vec3 firePath=vec3(.49,.109,.021)*(.44*amber+.68*spire);
    vec3 cloudPath=vec3(.089,.154,.238)*(.36+.64*exp2(-19.*(streak+.284)*(streak+.284)));
    totalEmissiveRadiance+=(firePath+cloudPath)*reflection;
  } else if(coastKind<1.5){
    float vein=sin(17.*(cp.y+.18*cp.z)+cm.g*5.+cf.g*3.);
    float fiss=smoothstep(.035,.2,cm.b+.05*cg.a);
    cwet=1.-smoothstep(-.18,.42,cp.y+.21*(cf.r-.5));
    ch=.023*cf.r+.011*cg.r+.017*fiss+.002*vein;
    diffuseColor.rgb*=(.42+.47*cm.g+.60*cf.r+.07*vein+.2*cg.a)*(1.-.37*cwet)*mix(.30,1.,fiss);
    roughnessFactor=mix(roughnessFactor,.46,cwet);
    vec3 axis=vCliffNormal*vCliffNormal;
    axis*=axis;
    axis/=max(.001,axis.x+axis.y+axis.z);
    vec3 rp=cp*.266+vec3(.04*cm.g,.043*cm.r,.032*cm.r);
    vec3 cliff=texture2D(coastPhoto,rp.zy).rgb*axis.x
              +texture2D(coastPhoto,rp.xz).rgb*axis.y
              +texture2D(coastPhoto,rp.xy).rgb*axis.z;
    float rockHeight=sqrt(max(.0001,dot(cliff,vec3(.23,.68,.09))));
    float rockShade=.54+.39*clamp(.5+.5*vCliffNormal.y,0.,1.)+.16*cm.r;
    diffuseColor.rgb=mix(diffuseColor.rgb,cliff*vec3(.72,.79,.87)*rockShade*(1.-.39*cwet),coastDetail);
    diffuseColor.rgb*=(.48+.52*fiss)*(.65+.51*cm.g)*(.61+.39*smoothstep(-.12,.64,cp.y));
    ch=mix(ch,.035*rockHeight+.006*cf.r+.003*fiss,coastDetail);
  } else if(coastKind<2.5){
    vec2 oak=vec2((cp.x+.42*cp.z)*.15,cp.z*1.89+.085*cm.r);
    if(abs(vCliffNormal.y)<.5) oak=vec2((cp.x+cp.z)*.17,cp.y*2.74)+.058*cf.r;
    vec4 rings=texture2D(coastTile,oak);
    float grainLine=smoothstep(.48,.62,rings.r+.11*(rings.g-.5));
    diffuseColor.rgb*=(.18+.87*rings.r+.17*cg.a+.29*grainLine)*(.53+.74*cm.g);
    diffuseColor.rgb*=.69+.31*smoothstep(-.03,.55,cp.y);
    ch=.005*rings.r+.002*grainLine+.002*cf.r+.0006*cg.a;
  } else if(coastKind<3.5){
    float pits=smoothstep(.53,.73,cg.r*.35+cf.g*.65);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.031,.109,.096),pits*.76);
    roughnessFactor+=pits*.25;
    ch=.001*cg.a+.002*cf.r;
  } else {
    float thread=texture2D(coastTile,cuv*vec2(.31,2.7)).r;
    float stain=smoothstep(.23,.64,.62*cm.g+.38*cf.r);
    diffuseColor.rgb*=(.39+.71*cf.r+.24*cg.a+.24*thread)*(.36+.72*stain);
    ch=.00074*cg.a+.002*thread;
  }
  ch*=1.-smoothstep(13.,48.,length(vViewPosition));
  vec3 cdx=-dFdx(vViewPosition),cdy=-dFdy(vViewPosition);
  vec3 cu=cross(cdy,normal),cv=cross(normal,cdx);
  float cdet=dot(cdx,cu);
  normal=normalize(normal-(cu*dFdx(ch)+cv*dFdy(ch))*sign(cdet)/max(abs(cdet),.000001));
  vec3 sx=dFdx(normal),sy=dFdy(normal);
  roughnessFactor=min(.96,roughnessFactor+min(.21,.37*(dot(sx,sx)+dot(sy,sy))));
  float grazing=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
  totalEmissiveRadiance+=vec3(.16,.22,.29)*(.025+grazing*.30)*(cwet+metalnessFactor);
  vec3 lamp=cp.x < -1.?vec3(-4.52,1.08,23.98):
    (cp.z<8.2?vec3(5.29,.54,4.77):cp.z<14.5?vec3(5.43,.65,11.63):
    cp.z<20.?vec3(6.63,1.21,17.25):vec3(6.23,.52,22.72));
  float heat=dot(lamp-cp,lamp-cp);
  float pulse=1.+.068*sin(coastTime*11.7+lamp.z)+.05*sin(coastTime*17.31);
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.207,.031)*
    (1.96*pulse)*max(0.,1.-heat/21.)/(1.+heat);
  if(coastKind>1.5 && coastKind<2.5)
    totalEmissiveRadiance+=vec3(1.28,.105,.011)*smoothstep(.55,.75,cf.r+.21*cg.a)*pulse*max(0.,1.-heat*1.91);
`;

function weathered(T,id,uniforms,photos) {
  const mat=new T.MeshStandardMaterial({color:colors[id],roughness:finishes[id],
    metalness:id===8 ? .74 : 0});
  mat.onBeforeCompile=shader=>{
    const photo=id===0?photos.strand:photos.cliff;
    Object.assign(shader.uniforms,uniforms,{coastScale:{value:scales[id]},coastKind:{value:types[id]},
      coastPhoto:{value:photo||uniforms.coastTile.value},coastDetail:{value:photo?1:0}});
    const pre='varying vec3 vCoast,vCliffNormal; uniform float coastTime,coastKind;\n';
    shader.vertexShader=pre+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCoast=position;
      vCliffNormal=normal;
      if(coastKind>1.5 && coastKind<4.5 && (position.x < -6. || (position.z>34. && position.x<4.)))
        transformed.y+=.062*sin(.51*position.x+.24*position.z-1.34*coastTime);
      if(coastKind>3.5 && coastKind<4.5)
        transformed.z+=.036*sin(position.x*4.+position.y*3.-coastTime*3.2);
    `);
    shader.fragmentShader=pre+'uniform sampler2D coastTile,coastPhoto;uniform float coastScale,coastDetail;\n'+
      shader.fragmentShader
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+relief);
  };
  mat.customProgramCacheKey=()=> 'Ithaca.shore.06';
  return mat;
}
function tide(T,uniforms) {
  return new T.ShaderMaterial({uniforms,
    vertexShader:`
      uniform float coastTime;
      varying vec3 wp,toEye,beach;
      varying vec2 slope;
      void main(){
        vec3 p=position;
        float t=coastTime;
        float shore=max(-(p.x+5.52+.26*sin(.54*p.z)+.125*sin(1.11*p.z)-.215*sin(.71*p.z)-.104*sin(1.36*p.z)),p.z-28.92-.22*sin(1.4*p.x));
        float deep=smoothstep(.5,13.,shore);
        vec3 phase=vec3(p.x*.87+p.z*.24-t*1.65,p.x*.39-p.z*.95-t*1.37,p.x*1.3+p.z*1.67-t*2.28);
        vec3 w=vec3(.126,.098,.051)*(.17+.83*deep);
        vec3 a=sin(phase)*w,b=cos(phase)*w;
        float runup=sin(shore*3.6+t*2.+.6*sin(p.z*.54+t*.43));
        p.y+=a.x+a.y+a.z+(.066*runup+.034)*(1.-deep);
        slope=vec2(dot(b,vec3(.87,.39,1.30)),dot(b,vec3(.24,-.95,1.67)));
        beach=vec3(shore,deep,runup);
        wp=p;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        toEye=-mv.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float coastTime;
      uniform sampler2D coastTile;
      varying vec3 wp,toEye,beach;
      varying vec2 slope;
      void main(){
        float t=coastTime;
        vec2 st=wp.xz;
        vec4 a=texture2D(coastTile,st*.111+vec2(-.062,.027)*t);
        vec4 b=texture2D(coastTile,st.yx*vec2(.32,.11)+vec2(.026,-.04)*t);
        vec4 c=texture2D(coastTile,st*vec2(.52,.76)-vec2(.078,.024)*t);
        vec4 d=texture2D(coastTile,st*vec2(1.12,2.2)+.12*b.rg-vec2(.097,.16)*t);
        // Capillary ripples break up sky reflections well before the geometric swell.
        vec4 chop=texture2D(coastTile,st*vec2(.195,.68)+a.gr*.147+vec2(.046,-.114)*t);
        vec2 ripple=(a.rg-.5)*.21+(b.gr-.5)*.22+(c.rg-.5)*.24+(d.rg-.5)*.115;
        ripple+=vec2(chop.r-.5,chop.g-.5)*vec2(.28,.46);
        vec3 n=normalize(vec3(-slope.x+ripple.x,1.,-slope.y+ripple.y));
        vec3 v=normalize(toEye);
        float fresnel=pow(1.-clamp(dot(v,n),0.,1.),4.);
        vec3 reflected=reflect(-v,n);
        float glancing=1.-smoothstep(.012,.42,abs(reflected.y));
        vec3 sky=mix(vec3(.006,.012,.026),vec3(.052,.089,.145),glancing);
        vec3 col=mix(vec3(.008,.048,.059),vec3(.003,.012,.023),beach.y);
        col=mix(col,sky,.24+.61*fresnel);
        col*=.63+.53*b.r+.37*(chop.g-.42);
        float key=max(dot(reflected,normalize(vec3(-.29,.41,1.))),0.);
        col+=vec3(.21,.34,.49)*pow(key,112.)*(.32+.72*c.r);
        float az=reflected.x-.395*reflected.z;
        float firePath=exp2(-88.*az*az)*smoothstep(.74,.97,reflected.z);
        col+=vec3(.32,.074,.014)*firePath*(.13+.71*chop.g)*(.31+.63*fresnel);
        float x=st.x+5.3+1.92*ripple.x;
        col+=vec3(.89,.23,.051)*(.68*clamp(.56-a.r+b.r,0.,1.)*max(0.,1.-abs(st.y-24.)*.19)/(1.+14.*x*x));

        // White water: a thin swash line, a broad broken roller and a disintegrating wake.
        float front=beach.x+1.27*(a.g-.5)+.38*(c.r-.5)+.25*beach.z;
        float wafer=1.-smoothstep(.06,.365,abs(front-.12));
        float band=1.-smoothstep(.21,1.66,abs(front-.43));
        float cells=1.-smoothstep(.065,.32,chop.b+.31*(c.r-.5));
        float lace=clamp(.34*cells+.39*d.g+1.19*b.r+.6*chop.r-.61,0.,1.);
        float swell=sin(2.72*front+2.12*t+3.4*b.g+1.32*chop.r);
        float breaker=smoothstep(.57,.98,swell+.38*(c.g-.5))*(1.-smoothstep(.64,4.72,abs(front)));
        float cap=smoothstep(.46,.67,wp.y+.24+.42*chop.r+.1*(b.r-.5));
        float foam=clamp(.49*wafer+(.91*band+.92*breaker)*lace+cap*.51*lace,0.,1.);
        vec2 skew=st+1.28*ripple;
        vec2 vessel=skew-vec2(-7.39,25.44);
        vec2 boat=vec2(dot(vessel,vec2(.914,-.407)),dot(vessel,vec2(.407,.914))*.238);
        vec2 farShip=skew-vec2(-24.9,43.82);
        vec2 ship=vec2(dot(farShip,vec2(.358,.934))*.83,dot(farShip,vec2(-.934,.358))*.199);
        float hull=min(dot(boat,boat),dot(ship,ship));
        col*=.32+.68*smoothstep(.36,4.1,hull);
        foam=clamp(foam+(.78-d.b)*.46*(1.-smoothstep(.05,.38,abs(hull-.73))),0.,1.);
        col=mix(col,vec3(.351,.464,.573)*(.41+.29*c.g+.39*d.r+.11*chop.b),foam);
        // Match the dark water baked into the skyline instead of fading to pale sky fog.
        float horizon=1.-smoothstep(.030,.073,abs(v.y));
        vec3 offshore=vec3(.023,.043,.069)*(.77+.46*a.r);
        col=mix(col,offshore,horizon*.97);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function cinders(T,uniforms) {
  const fire=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      uniform float coastTime;
      attribute vec4 card;
      varying vec4 ash;
      varying float vis;
      void main(){
        float seed=fract(card.w),type=floor(card.w);
        float s=card.z,t=coastTime+seed*6.;
        vec3 p=position;
        vec2 offset=vec2(0.);
        if(type<.5){
          offset=vec2((card.x-.5)*s*2.85,s*(card.y*2.75-.46));
        }else if(type<1.5){
          offset=vec2((card.x-.5)*s*6.,s*card.y*6.4);
          p.x+=s*card.y*(1.28+card.y*1.4+.3*sin(t*.52));
        }else{
          float age=fract(seed*28.+coastTime*(.35+.23*seed));
          p.y+=s*(.14+4.11*age);
          p.x+=s*(1.19*age+(.26+age*.32)*sin(seed*372.+3.*age));
          p.z+=s*cos(seed*71.)*.37;
          offset=vec2((card.x-.5)*.018*s,s*card.y*.067);
          seed=age;
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=offset;
        vis=1.-smoothstep(17.,116.,-mv.z);
        ash=vec4(card.xy,seed,type);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float coastTime;
      uniform sampler2D coastTile;
      varying vec4 ash;
      varying float vis;
      void main(){
        vec2 st=ash.xy;
        float t=coastTime+ash.z*6.,x=st.x-.5,y=st.y;
        float alpha=0.;
        vec3 color=vec3(0.);
        if(ash.w>1.5){
          float trail=abs(x+.14*(y-.5));
          alpha=(1.-ash.z*ash.z)*smoothstep(0.,.09,ash.z)*(1.-smoothstep(.03,.49,trail))*(1.-abs(2.*y-1.));
          color=vec3(6.7,1.48,.12)*(1.14-.53*ash.z);
        }else if(ash.w>.5){
          // The slower, broad field carries hotter, smaller eddies into the crosswind.
          vec4 a=texture2D(coastTile,st*.72+vec2(.021,-.087)*t);
          vec4 b=texture2D(coastTile,st*1.63-vec2(.044,.163)*t+.24*a.gr);
          vec4 c=texture2D(coastTile,st*3.1+.22*b.gr-vec2(.047,.29)*t);
          float center=x+.23*(a.g-.5)+.094*(b.r-.5);
          float envelope=1.-smoothstep(.008,.042+.44*sqrt(y),abs(center));
          float plume=smoothstep(.043,.216,y)*(1.-smoothstep(.52,1.,y))*(1.-smoothstep(.36,.5,abs(x)));
          float density=smoothstep(.14,.91,.42*a.g+.29*b.r+.29*c.r+.37*envelope-.16);
          alpha=density*envelope*plume*.85;
          color=mix(vec3(.076,.091,.108),vec3(.006,.009,.014),density);
          color+=vec3(.53,.086,.013)*max(0.,1.05-y*3.3)*b.g;
        }else{
          // Wind-sheared sheets. Two cooler tongues separate from the bright centre.
          float h=max(0.,(y-.145)*1.33);
          vec4 a=texture2D(coastTile,st*vec2(.74,.43)-vec2(.028,.295)*t);
          vec4 b=texture2D(coastTile,st*vec2(1.66,.87)+.17*a.gr-vec2(.027,.53)*t);
          vec4 c=texture2D(coastTile,st*vec2(3.1,1.26)+.14*b.gr-vec2(.02,.76)*t);
          float bend=x+.174*(a.g-.5)+.089*(b.g-.5)+.056*(c.g-.5)-.143*h*h;
          float taper=1.-h*1.25;
          float heat=taper-abs(bend)*(7.2+4.*h);
          heat=max(heat,.73-1.51*h-abs(bend+.113-.06*h)*11.);
          heat=max(heat,.63-1.18*h-abs(bend-.14+.13*h)*13.);
          heat+=(a.r-.52)*1.07+(b.r-.49)*.74+(c.r-.53)*.78;
          float edge=smoothstep(.118,.201,y)*(1.-smoothstep(.79,.981,y))*(1.-smoothstep(.31,.5,abs(x)));
          float body=smoothstep(.01,.16,heat)*edge;
          float glow=exp2(-26.*(x*x+(y-.31)*(y-.31)))*edge;
          color=mix(vec3(1.83,.057,.003),vec3(5.64,1.12,.049),smoothstep(.09,.8,heat));
          color+=vec3(1.8,1.82,.63)*smoothstep(.64,1.15,heat);
          color=color*body+glow*vec3(.71,.079,.005)*(.51+.81*a.g);
          alpha=clamp(.92*body+.35*glow,0.,1.);
        }
        gl_FragColor=vec4(color,alpha*vis);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  fire.forceSinglePass=true;
  return fire;
}

export function makeCoast(THREE,root,textures={}) {
  const {pieces,field}=unpack(THREE);
  const uniforms={coastTime:{value:0},coastTile:{value:field}};
  const fire=cinders(THREE,uniforms);
  pieces.forEach((geo,i)=>{
    const mat=i===12?tide(THREE,uniforms):i>=14?fire:weathered(THREE,i,uniforms,textures);
    const obj=new THREE.Mesh(geo,mat);
    obj.name='Coast | '+names[i];
    obj.castShadow=i>=1&&i<11;
    obj.receiveShadow=i<12||i===13;
    if(i>=14){obj.frustumCulled=false;obj.renderOrder=i-10;}
    root.add(obj);
  });
  const wreck=new THREE.PointLight(0xff823b,12,6.7,2);
  const pyre=new THREE.PointLight(0xff8943,11,6.9,2);
  wreck.position.set(4.91,1.26,11.63);
  pyre.position.set(4.79,1.06,4.77);
  root.add(wreck,pyre);
  return timeInSeconds=>{
    const t=Number.isFinite(timeInSeconds)?timeInSeconds:0;
    uniforms.coastTime.value=t;
    wreck.intensity=12+.78*Math.sin(t*11.6)+1.12*Math.sin(t*19.4);
    pyre.intensity=11+.84*Math.sin(t*13.5)+.97*Math.sin(t*22.1);
  };
}
