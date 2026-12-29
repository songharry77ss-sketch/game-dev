import * as T from 'three'
import {canvasTexture,rng} from './geometry.js'

// Surface colour, frame, spandrel, vision glass. Wall textures repeat after
// 16 bays and eight storeys. Their alpha channel encodes the glass mask.
const finishes=[
  ['#586a74','#152c32','#254746','#263e46'],
  ['#e7dcce','#35323a','#887f78','#253245'],
  ['#bbbcc1','#4b4d53','#6c7377','#29343c'],
  ['#283647','#081927','#1b2833','#142333'],
  ['#dfd8cd','#47423c','#978d81','#453c36'],
  ['#995342','#231d1b','#382d27','#282930'],
  ['#484c51','#191f28','#3d4149','#1c2833'],
  ['#d2d6d5','#606970','#678182','#294448'],
]

function curtainWall(style){
  const [wall,frame,sill,pane]=finishes[style],random=rng(313+style)
  const map=canvasTexture(1024,1024,c=>{
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    rect(0,0,1024,1024,wall)
    if(style===5){
      for(let j=0;j<171;j++)for(let i=-1;i<58;i++){
        rect(i*18+(j%2)*9,j*6,17,5,random()<.4?'#57291773':'#ffdcbc28')
      }
    }
    for(let j=0;j<8;j++)for(let i=0;i<16;i++){
      c.save()
      c.translate(i*64,j*128)
      const grouped=i%2===0
      const [x,y,w,h]=[
        [1,1,62,104],[grouped?13:2,11,grouped?49:51,83],
        [8,3,54,120],[1,2,62,123],
        [7,20,50,74],[grouped?9:2,12,grouped?53:54,96],
        [grouped?9:1,2,grouped?54:62,97],[3,2,58,110],
      ][style]
      if(style!==5){
        rect(0,0,64,1.4,'#090e1580')
        rect(0,0,1,128,'#181d245e')
        rect(0,127,64,1,'#ffffff8c')
        if(style===1||style===4){
          rect(0,109,64,1,'#25171644')
          rect(14,110,1,18,'#22160c25')
          for(let k=0;k<85;k++)rect(random()*64,random()*128,1.7,.8,'#2d221419')
        }
      }
      if([0,6,7].includes(style)){
        rect(0,h,64,127-h,sill)
        rect(0,h,64,6,'#030a136a')
        rect(0,126,64,1,'#ffffff44')
        if(style===6)for(let a=104;a<126;a+=4)rect(1,a,62,2,'#0a111c9f')
      }
      rect(x-2,y-2,w+4,h+4,frame)
      const g=c.createLinearGradient(0,y,0,y+h)
      g.addColorStop(0,'#111c26')
      g.addColorStop(.23,pane)
      g.addColorStop(1,'#151e23')
      rect(x,y,w,h,g)
      const lights=random()
      if(lights>.36){
        rect(x+3,y+12,w-9,1.6,'#f7f1d3ae')
        rect(x+7,y+22,w-18,1.1,'#fffde57d')
        rect(x+w*.75,y+18,3,h-18,'#0a161f9a')
      }
      // Recessed blinds, valances, desks and furniture silhouettes.
      const blind=random()
      if(blind<.45){
        const drop=Math.round(h*(.22+blind*1.45))
        rect(x,y,w,drop,random()<.6?'#e2d9c043':'#9ea29d70')
        for(let a=0;a<drop;a+=3)rect(x,y+a,w,1,'#060e1c44')
        rect(x,y+drop,w,2,'#13171988')
      }
      if(lights>.22)for(let n=0;n<4;n++){
        const size=random()*22+7
        rect(x+random()*(w-22),y+h-size,9+random()*12,size,'#0c121887')
      }
      rect(x,y,w,h,'rgba(6,11,14,'+random()*.42+')')
      c.globalCompositeOperation='destination-out'
      rect(x,y,w,h,blind<.2?'#0008':'#000b')
      c.globalCompositeOperation='source-over'
      rect(x,y,w,5,'#0c10176e')
      rect(x,y,2,h,'#04091678')
      rect(x-1,y,.9,h,'#eff6ff8c')
      rect(x-1,y+h+1,w+2,1,'#ffffff75')
      if(style===2||style===7)rect(1,0,1.7,127,'#f0f7ff94')
      if([1,2,4,6].includes(style)){
        rect(x,y+h*.7,w,1.8,frame)
        rect(x,y+h*.7+2,w,1,'#ffffff5c')
      }
      if(style===5){
        rect(x+w/2,y,2,h,frame)
        rect(x-3,y+h+2,w+6,4,'#c4bbaa')
        rect(x-3,y+h+6,w+6,4,'#2b140e70')
      }
      c.restore()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}

// Reuse the street probe in windows and storefronts. During capture leave
// the cube unbound, so we never sample a texture that is being rendered.
function streetProbe(mat,night){
  const cube={value:null},ready={value:0}
  mat.onBeforeRender=(renderer,scene)=>{
    const environment=scene.environment
    cube.value=environment?.isCubeTexture&&!renderer.getRenderTarget()?.isWebGLCubeRenderTarget?environment:null
    ready.value=cube.value?1:0
  }
  return {streetCapture:cube,hasCapture:ready,isNight:night}
}

// Four neighbouring bays share one room. Intersect a ray in room space
// with the side walls, ceiling, floor and back wall. The partitions stay
// behind the glass and the ceiling strips shift naturally as we walk past.
const rooms=`
  vec3 roomLight(vec2 pane,vec3 dir,float id,float power){
    vec3 origin=vec3(fract(pane*vec2(.25,1.)),0.);
    vec3 ray=dir*vec3(.154,.285,.192);
    vec3 signs=step(vec3(0.),ray);
    vec3 toWall=abs(signs-origin)/max(abs(ray),vec3(.00001));
    float depth=min(toWall.x,min(toWall.y,toWall.z));
    vec3 hit=clamp(origin+ray*depth,0.,1.);
    float ceiling=step(.999,hit.y);
    float back=step(.999,hit.z);
    float along=mix(hit.z,hit.x,back);
    vec2 tile=abs(fract(hit.xz*vec2(3.,2.)+vec2(id*.14,0.))-.5);
    vec2 aa=clamp(fwidth(hit.xz)*vec2(1.3,.95),.008,.19);
    vec2 panel=1.-smoothstep(vec2(.342,.075)-aa,vec2(.342,.075)+aa,tile);
    float lamp=panel.x*panel.y*ceiling;
    float mullion=smoothstep(.459,.498,abs(fract(5.*along)-.5));
    float ceilingEdge=1.-smoothstep(.79,.99,hit.y);
    float partitionShade=step(.20,hit.y)*ceilingEdge*(.6+.4*back);
    float wall=mix(.035,.19+.1*back,partitionShade)*(1.-.74*mullion);
    float falloff=1.-.66*hit.z;
    vec3 paint=mix(vec3(.78,.89,1.),vec3(1.,.77,.53),step(.64,id));
    float diffuse=mix(wall,.17+.17*falloff,ceiling);
    return paint*power*(diffuse*falloff+lamp*(.54+.51*id));
  }`

export function facadeMaterial(style,night){
  const mat=new T.MeshLambertMaterial({map:curtainWall(style),vertexColors:true})
  const uniforms=streetProbe(mat,night)
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='varying vec3 wallPos; varying vec3 wallNormal;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nwallPos=position; wallNormal=normal;')
    shader.fragmentShader=`
      uniform samplerCube streetCapture;
      uniform float hasCapture;
      uniform float isNight;
      varying vec3 wallPos;
      varying vec3 wallNormal;
      float paneHash(vec2 v){
        vec3 q=fract(vec3(v.xyx)*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      ${rooms}
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float glass=clamp((1.0-diffuseColor.a)*1.46,0.,1.);
      if(glass>.025){
        vec2 pane=vMapUv*vec2(16.,8.);
        vec2 cell=floor(pane), uvPane=fract(pane);
        vec3 n=normalize(wallNormal);
        vec2 building=vec2(floor(dot(wallPos,n)*.47+.119),floor(n.x*7.71+n.z*4.23));
        float _shade=paneHash(cell+building);
        vec3 tangentWall=vec3(n.z,0.,-n.x);
        vec3 incoming=normalize(wallPos-cameraPosition);
        vec3 r=reflect(incoming,n);
        vec2 bow=(uvPane-.5)*.008;
        r+=tangentWall*((_shade-.5)*.021+bow.x);
        r.y+=bow.y+(paneHash(cell.yx+13.4)-.5)*.019;
        vec3 offset=wallPos-vec3(19.5,3.,-57.);
        vec3 lookup=normalize(r+clamp(offset,vec3(-50.,0.,-55.),vec3(50.,52.,55.))
                            *(.005+.004*abs(dot(n,r))));
        vec3 sky=mix(vec3(.025,.045,.065),vec3(.45,.64,.82),smoothstep(.13,.76,r.y));
        vec3 image=mix(sky*(1.-isNight*.93),textureCube(streetCapture,lookup).rgb,hasCapture);
        float grazing=pow(1.-clamp(abs(dot(n,incoming)),0.,1.),3.);
        float amount=(.265+.48*grazing)*(.74+.38*_shade);
        outgoingLight=outgoingLight*(1.-.34*glass)+glass*image*amount*vec3(.68,.84,.965);
        float id=paneHash(floor(pane*vec2(.25,1.))+building);
        float occupied=step(mix(.29,.53,isNight),id);
        float nearRoom=1.-smoothstep(62.,125.,length(cameraPosition-wallPos));
        float strength=mix(.22,.83,isNight)*occupied*(1.-.83*grazing);
        vec3 farRoom=(diffuseColor.rgb*2.45+vec3(.073,.097,.129))*strength;
        if(nearRoom>0.){
          vec3 ray=vec3(dot(incoming,tangentWall),incoming.y,abs(dot(incoming,n)));
          vec3 room=roomLight(pane,ray,id,strength);
          farRoom=mix(farRoom,room*(.48+.52*glass),nearRoom);
        }
        outgoingLight+=glass*(farRoom+vec3(.004,.009,.016));
      }
      #include <opaque_fragment>`)
  }
  return mat
}

// The ground-floor posters and transoms lie in front of the glazing.
// Keep lettering sharp, darken the recessed edges and brighten practical
// lights in the shop windows when the boulevard switches to night.
export function shopMaterial(map,night,printed=false){
  const mat=new T.MeshBasicMaterial({map})
  const uniforms=streetProbe(mat,night)
  mat.customProgramCacheKey=()=>printed?'street-signage':'display-window'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='varying vec3 shopPos, shopNormal;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nshopPos=position;shopNormal=normal;')
    shader.fragmentShader=`
      uniform samplerCube streetCapture;
      uniform float hasCapture,isNight;
      varying vec3 shopPos,shopNormal;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 cell=fract(vMapUv*vec2(${printed?'4.,8.':'2.,2.'}));
      float u=cell.x;
      float edge=min(u,1.-u);
      float h=shopPos.y;
      float board=${printed?'step(.729,cell.y)':'step(.431,cell.y)*(1.-step(.613,cell.y))+step(.882,cell.y)'};
      float shadow=.61+.39*smoothstep(.009,.087,edge);
      vec3 rgb=outgoingLight;
      if(board<.5){
        vec3 n=normalize(shopNormal);
        vec3 incoming=normalize(shopPos-cameraPosition);
        float facing=abs(dot(n,incoming));
        vec3 r=reflect(incoming,n);
        vec3 offset=shopPos-vec3(19.5,3.,-57.);
        r+=clamp(offset,vec3(-40.,-3.,-35.),vec3(40.,8.,35.))*.009;
        r+=vec3(n.z,0.,-n.x)*(fract(u*7.)-.5)*.012;
        float grazing=pow(max(0.,1.-facing),3.);
        vec3 reflection=textureCube(streetCapture,r).rgb*hasCapture;
        float glass=smoothstep(.037,.083,edge)*smoothstep(.18,.49,h);
        float lintel=smoothstep(3.1,3.67,h)*(1.-step(5.1,h));
        float intensity=max(rgb.r,max(rgb.g,rgb.b));
        float glow=smoothstep(.49,.96,intensity);
        vec3 indoors=rgb*(.69+.26*intensity+isNight*(.03+1.42*glow));
        indoors*=vec3(1.,.985,.953)*(1.-.33*lintel);
        float fresnel=glass*(.18+.66*grazing);
        rgb=mix(indoors,reflection*vec3(.81,.91,1.07),fresnel);
        rgb+=vec3(.005,.012,.019)*glass;
        rgb*=.61+.39*smoothstep(.15,.65,h);
      }else{
        float sheen=1.-smoothstep(.1,1.,abs(cell.x-.5)*1.9);
        rgb*=.79+.17*sheen+.17*isNight;
      }
      outgoingLight=rgb*shadow;
      #include <opaque_fragment>`)
  }
  return mat
}
