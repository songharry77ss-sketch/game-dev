import {attachFace} from './faces.js'
import {planLine,sampleLine,replySeconds} from './articulation.js'
import {makeEncounterProgress} from './encounter-progress.js'
import {makeCompanions} from './companions.js'
import {stories,startStory} from './walk-stories.js'
import * as T from 'three'
import {auxiliaryDetail,reducedGrid} from './auxiliary-detail.js'

const {sin,cos,PI,abs,min,max,hypot,atan2} = Math
const {damp,clamp,lerp,smoothstep} = T.MathUtils
const ink = 0x1d2028, cream = 0xf5f1e7, gold = 0xe3b353, denim = 0x263346
const roles = [
  {
    id:'manbok', name:'단소 연주자 만복', x:23.07, z:-56, yaw:PI, size:1.019,
    jacket:0xb26038, trim:denim, pants:0x343737, skin:0xc98d6c, hair:0x474342,
    lines:[
      '어이, 잠깐! 거기 누구십니까! 아까부터 자꾸 눈이 마주치잖아요!',
      '…목소리가 너무 컸죠? 이거 단소예요. 손에 들면 이상하게 목부터 풀게 돼서.',
      '저기 강남 글자 앞에서 첫 공연을 하거든요. 사람들 앞에만 서면 손이 요렇게 떨려요.',
      '첫 관객이 생겼으니 이제 됐어. 자, 다시 해 봅시다. 안녕하십니까, 여러분!'
    ]
  },
  {
    id:'fortune', name:'오늘의 도사', x:36, z:-36, yaw:-.94, size:.942,
    jacket:0x644552, trim:0xbc906c, pants:0x302a33, skin:0xe3ac8d, hair:0x30262c,
    lines:[
      '잠깐만요. 딱 보니까 오늘 신호가 자꾸 눈앞에서 빨간불로 바뀌시죠?',
      '세 장 중에 한 장을 마음으로 고르세요. 골랐죠? 제가 먼저 맞혀 볼게요.',
      '가운데! …아니라고요? 그게 바로 운명이 바뀌었다는 증거예요.',
      '복채는 됐어요. 대신 저기 단소 든 분한테 박수 한 번만 쳐 줘요. 아까부터 연습만 하시더라고.'
    ]
  },
  {
    id:'streamer', name:'골목 라이버', x:24.8, z:-99, yaw:-.75, size:.987,
    jacket:0x858864, trim:0x282f33, pants:0x343d49, skin:0xdeaa8a, hair:0x262029,
    lines:[
      '여러분! 지금 여기가 바로… 아, 잠깐. 지나가셔도 돼요. 카메라는 저만 찍어요.',
      '혹시 뒤에 강남역 출구 번호 보여요? 화면이 좌우 반전인데 하필 11번이라 모르겠어요.',
      '와, 방금 시청자 두 배 됐어! 어머니가 태블릿까지 켜셨네.',
      '오늘 방송은 여기까지! …종료 버튼 어디 갔지? 잠깐만요, 아직 보고 계세요?'
    ]
  },
  {
    id:'yeoul', name:'래퍼 여울', x:31.5, z:-60, yaw:-1.2, size:1.025,
    jacket:0x396068, trim:0x303948, pants:0x29292d, skin:0xb97e5b, hair:0x2b201f,
    lines:[
      '잠깐, 발소리 좀 내 봐요. 저 횡단보도 신호음이랑 박자가 딱 맞네.',
      '오늘 첫 공연이에요. 첫 마디는 아직 비밀인데, 끝인사는 벌써 서른 번 연습했어요.',
      '왼쪽에 있는 분, 오른쪽에 있는 분! …어, 두 분 다 같은 버스 타러 뛰어가셨네.',
      '저쪽 단소 선생님이랑 합주해 볼까 봐요. 제 박자를 안 따라오시면 제가 따라가죠!'
    ]
  },
  {
    id:'danbi', name:'캐스터 단비', x:37.25, z:-52.5, yaw:-1.4, size:.958,
    jacket:0x813341, trim:0xd7ccb4, pants:0x425367, skin:0xd29371, hair:0x201f29,
    lines:[
      '이곳은 강남스퀘어! 방금 도착한 선수가 빠르게 왼쪽 길을 살핍니다.',
      '화면 왼쪽, 신호등이 바뀝니다. 버스는 멈추고, 보행자 팀이 한꺼번에 전진합니다!',
      '오늘 중계의 승부처는 저 벤치예요. 한 자리 남았습니다. 앉을 수 있을까요?',
      '아, 쇼핑백이 먼저 앉았네요. 이상 현장에서 캐스터 단비였습니다.'
    ]
  }
]

// Bake each articulated figure and all its accessories into one skinned mesh.
// The curved profiles use metre units local to the associated bone.
const ball = new T.SphereGeometry(1,18,12)
const smallBall=Array.from(new T.SphereGeometry(1,9,6).index.array,i=>38*Math.floor(i/10)+2*(i%10))
const cube = new T.BoxGeometry()
const tube = new T.CylinderGeometry(1,1,1,10)
const up = new T.Vector3(0,1,0)
const both = [-1,1]
// The same 18 cm swatch is shared across the whole cast. Pack heather, weft,
// bias twill and cuff ribbing together so even fine yarns filter with distance.
let swatch
function weaveSample(){
  if(swatch)return swatch
  const size=256,texels=new Uint8Array(size*size*4)
  let seed=31277
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296-.5
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const n=(j*size+i)*4,x=i*2*PI/size,y=j*2*PI/size
    const slub=sin(y*17+sin(x*3)+.63*cos(x*11+y))*.24+sin(x*9+y*7)*.16
    const twist=cos(5*y+7*x)*.18+sin(19*x+8*y)*.11
    const fleck=random()
    texels[n]=128+74*slub+103*fleck+42*random()
    // Longer yarns remain visible when the fine weave drops a mip level.
    const loops=cos(23*x+twist)*sin(29*y+.82*cos(23*x))
    texels[n+1]=128+63*sin(x*71)*cos(y*65+twist)+69*fleck+26*loops
    texels[n+2]=128+62*sin(x*44-y*37+twist)+63*random()+29*sin(17*x-14*y+2*twist)
    texels[n+3]=128+83*cos(x*39+twist)+32*sin(x*78)+20*random()
  }
  swatch=new T.DataTexture(texels,size,size)
  swatch.wrapS=swatch.wrapT=T.RepeatWrapping
  swatch.generateMipmaps=true
  swatch.minFilter=T.LinearMipmapLinearFilter
  swatch.magFilter=T.LinearFilter
  swatch.needsUpdate=true
  return swatch
}

// Bind-pose coordinates keep the yarn anchored through elbow and knee bends.
// 1 cotton, 2 hair, 3 jewellery, 4 shell, 5 denim, 6 rib, 7 fleece, 8 twill.
function costumeMaterial(){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.73})
  const sample=weaveSample()
  m.onBeforeCompile=shader=>{
    shader.uniforms.weaveMap={value:sample}
    const varying='varying vec3 patternPoint; varying float cloth;\n'
    shader.vertexShader=varying+'attribute float fabric;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n patternPoint=position; cloth=fabric;')
    shader.fragmentShader=varying+'uniform sampler2D weaveMap;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=patternPoint;
      bool textile=(cloth>.5 && cloth<1.5)||cloth>3.5;
      bool fleece=cloth>6.5 && cloth<7.5;
      bool twill=cloth>7.5;
      bool hardware=cloth>2.5 && cloth<3.5;
      bool hair=cloth>1.5 && cloth<2.5;
      // On the swept crop the fractional part of the hair finish is a
      // continuous coordinate across the strands. It bends with the head.
      bool swept=hair && cloth>2.05;
      float across=(cloth-2.125)*4.;
      float strandLight=0.;
      float shineBand=0.;
      vec2 yarn=vec2(q.x+.69*q.z,q.y+.12*q.z)*5.56;
      if(swept){
        yarn=vec2(5.*across+.012*sin(79.*across+q.y*53.), q.y*1.89+q.z*.97);
      }
      vec4 w=texture2D(weaveMap,yarn)-.5;
      vec4 coarse=texture2D(weaveMap,yarn*.37+q.zy*.72)-.5;
      float speck=coarse.r;
      float pile=cloth>5.5 ? w.a : (cloth>4.5 ? w.b : w.g);
      if(textile){
        if(fleece)pile=.7*w.g+.3*coarse.g;
        if(twill)pile=.76*w.b+.24*coarse.b;
        float loft=cloth>5.5?.46:(cloth>4.5?.34:.24);
        float heather=(fleece||twill)?(.43*w.r+.47*speck):(.27*w.r+.29*speck);
        diffuseColor.rgb*=1.+pile*loft+heather;
      }else if(swept){
        // The rib and slub channels become long, mip-filtered fibres. The
        // screen-space contour of "across" gives the tangent of each lock.
        float detail=1.-smoothstep(.0012,.0048,length(fwidth(q)));
        strandLight=detail*clamp(.78*w.a+.66*w.r+.32*coarse.a+.27*speck,-.57,.62);
        diffuseColor.rgb*=1.+strandLight*vec3(1.08,.98,.87);
        vec3 tangent=dFdx(vViewPosition)*dFdy(across)-dFdy(vViewPosition)*dFdx(across);
        tangent*=inversesqrt(max(dot(tangent,tangent),1.0e-18));
        vec3 beam=normalize(vViewPosition);
        #if NUM_DIR_LIGHTS > 0
          beam=normalize(beam+.72*directionalLights[0].direction);
        #endif
        float tilt=dot(beam,tangent);
        shineBand=detail*exp2(-19.*tilt*tilt);
      }else if(hair){
        float detail=1.-smoothstep(.0009,.0038,length(fwidth(q)));
        float fiber=(q.x+.73*q.z)*1960.+5.*sin(q.y*83.+q.x*50.);
        float sheen=.23*sin(fiber)+.16*sin(1.71*fiber+2.85)+.34*w.r;
        diffuseColor.rgb*=1.+detail*sheen+.15*speck;
      }else if(cloth<.5){
        diffuseColor.rgb*=1.+.075*w.r+.10*speck;
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(textile){
        float finish=twill?.76:(fleece?.94:(cloth>3.5 && cloth<4.5?.68:.88));
        roughnessFactor=clamp(finish+w.r*.13+speck*.08,.54,1.);
      }
      else if(swept) roughnessFactor=clamp(.65-.085*shineBand-.128*strandLight,.48,.74);
      else if(cloth>1.5) roughnessFactor=hardware?.34:.67+.09*speck+.05*w.r;
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      if(hardware)metalnessFactor=.60;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      float relief=(fleece||twill?.18:.12)*pile+.08*w.r+.065*speck;
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      if(textile)normal=normalize(normal-vec3(slope,0.));
    `).replace('#include <opaque_fragment>',`
      if(textile){
        float grazing=1.-saturate(dot(normal,normalize(vViewPosition)));
        // The raised nap scatters a soft rim. Suppress the broad white
        // reflection across the centre of a dark fabric panel.
        float matte=fleece?.52:(twill?.36:.13);
        outgoingLight-=totalSpecular*matte*(1.-.55*grazing);
        outgoingLight+=totalDiffuse*grazing*grazing*(fleece?.42:(cloth>4.5?.29:.19));
      }else if(hair){
        // Light across the fibres is broader than along them. Modulate
        // existing illumination so the shine respects shade and night.
        vec3 spec=max(totalSpecular,vec3(0.));
        float glow=1.+.44*shineBand+.43*strandLight;
        outgoingLight+=spec*vec3(1.03,.94,.87)*glow/(1.+spec*8.)-spec;
        outgoingLight+=totalDiffuse*vec3(.55,.46,.41)*shineBand;
      }
      #include <opaque_fragment>
    `)
  }
  return m
}
class Figure {
  bones=[]; positions=[]; normals=[]; colors=[]; joints=[]; triangles=[]
  fabrics=[]; blends=[]; lightTriangles=[]
  constructor(style){this.style=style}
  bone(parent,x,y,z) {
    const bone=new T.Bone()
    bone.position.set(x,y,z)
    bone.offset=bone.position.clone()
    if(parent){parent.add(bone);bone.offset.add(parent.offset)}
    bone.index=this.bones.push(bone)-1
    return bone
  }
  part(bone,geo,tint,pos,scale,rot=new T.Quaternion()){
    const index=this.positions.length/3
    const matrix=new T.Matrix4().compose(pos.add(bone.offset),rot,scale)
    const normal=new T.Matrix3().getNormalMatrix(matrix)
    const color=new T.Color(tint)
    const fabric=tint===this.style.hair?2:tint===gold?3:[this.style.jacket,this.style.trim,this.style.pants,denim,0x263547].includes(tint)?1:0
    const v=new T.Vector3(), attrs=geo.attributes
    for(let i=0;i<attrs.position.count;i++){
      v.fromBufferAttribute(attrs.position,i).applyMatrix4(matrix)
      this.positions.push(v.x,v.y,v.z)
      v.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normal)
      this.normals.push(v.x,v.y,v.z)
      this.colors.push(color.r,color.g,color.b)
      this.fabrics.push(fabric)
      this.joints.push(bone.index,0,0,0)
    }
    for(const id of geo.index.array)this.triangles.push(index+id)
    for(const id of (geo===ball?smallBall:geo.index.array))this.lightTriangles.push(index+id)
  }
  shape(bone,geo,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    this.part(bone,geo,color,new T.Vector3(x,y,z),new T.Vector3(w,h,d),
      new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)))
  }
  oval(bone,color,...args){this.shape(bone,ball,color,...args)}
  box(bone,color,...args){this.shape(bone,cube,color,...args)}
  bar(bone,color,a,b,r){
    const p=new T.Vector3(...a), q=new T.Vector3(...b), diff=q.clone().sub(p)
    this.part(bone,tube,color,p.lerp(q,.5),new T.Vector3(r,diff.length(),r),new T.Quaternion().setFromUnitVectors(up,diff.normalize()))
  }
  // Parametric pattern pieces. The last two sample fields optionally bind the
  // same fabric to a second bone across a shoulder, elbow, hip or knee.
  patch(bone,color,cols,rows,sample,fabric=1){
    const start=this.positions.length/3,tone=new T.Color(color)
    const verts=[],ids=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [x,y,z,shade=1,second,weight=0]=sample(i/cols,j/rows)
      const n=verts.length/3
      verts.push(x,y,z)
      this.colors.push(tone.r*shade,tone.g*shade,tone.b*shade)
      this.fabrics.push(fabric)
      this.joints.push(bone.index,second?.index||0,0,0)
      if(second)this.blends.push([start+n,clamp(weight,0,1)])
      if(i&&j){
        const a=n-cols-2
        ids.push(a,a+1,n,a,n,n-1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setIndex(ids)
    g.computeVertexNormals()
    const normals=g.attributes.normal.array
    for(let i=0;i<verts.length;i+=3){
      this.positions.push(verts[i]+bone.offset.x,verts[i+1]+bone.offset.y,verts[i+2]+bone.offset.z)
      this.normals.push(normals[i],normals[i+1],normals[i+2])
    }
    for(const i of ids)this.triangles.push(start+i)
    reducedGrid(this.lightTriangles,start,cols,rows)
  }
  cord(bone,color,points,radius,taper=1,sides=7){
    const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
    path.arcLengthDivisions=points.length*6
    const n=points.length*3,frames=path.computeFrenetFrames(n,false)
    const centers=path.getSpacedPoints(n)
    this.patch(bone,color,sides,n,(u,v)=>{
      const i=Math.round(v*n),r=radius*lerp(1,taper,v),a=u*2*PI
      const p=centers[i].clone().addScaledVector(frames.normals[i],r*cos(a)).addScaledVector(frames.binormals[i],r*sin(a))
      return [p.x,p.y,p.z,.94+.06*cos(a)]
    },color===gold?3:color===this.style.hair?2:0)
  }
  profile(bone,color,rings,n=24){
    const verts=[],ids=[],shades=[]
    const fabric=this.style.jacket===color||this.style.pants===color
    const cloth= fabric&&rings.length>3
    const tone=new T.Color(color)
    const profile=[]
    for(let k=0;k<rings.length;k++){
      const a=rings[k],b=rings[k+1]
      profile.push(a)
      if(!cloth||!b)continue
      const size=Math.max(2,Math.ceil((b[0]-a[0])*88))
      for(let t=1;t<size;t++)profile.push([0,1,2,3].map(i=>(a[i]||0)+((b[i]||0)-(a[i]||0))*t/size))
    }
    for(const [y,w,d,z=0] of profile){
      for(let j=0;j<n;j++){
        const a=j*PI*2/n, i=verts.length/3, k=j===n-1?i-n+1:i+1
        if(i>=n)ids.push(i-n,k-n,k,i-n,k,i)
        const ripple=sin(87*y+1.2*cos(a*2)+.8*sin(a*4+29*y))*.45+
          sin(124*y+cos(a*3)*2.4+.55*cos(a*6))*.2+sin(a*7+sin(23*y))*.35
        const strength=cloth?(w<.1?.0052:.007):0
        const r=strength*ripple
        const fade=cloth?(.91+.12*ripple-.08*(w>.1&&y>.45?1:0)):1
        shades.push(tone.r*fade,tone.g*fade,tone.b*fade)
        verts.push((w+r)*sin(a),y,z+(d+r)*cos(a))
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setIndex(ids)
    g.computeVertexNormals()
    this.part(bone,g,color,new T.Vector3(),new T.Vector3(1,1,1))
    this.colors.splice(this.colors.length-shades.length,shades.length,...shades)
  }
  finish(){
    const geometry=new T.BufferGeometry()
    const weights=new Float32Array(this.joints.length)
    for(let k=0;k<weights.length;k+=4)weights[k]=1
    for(const [i,w] of this.blends){weights[i*4]=1-w;weights[i*4+1]=w}
    for(const [name,data] of [['position',this.positions],['normal',this.normals],['color',this.colors]]){
      geometry.setAttribute(name,new T.Float32BufferAttribute(data,3))
    }
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joints,4))
    geometry.setAttribute('fabric',new T.Float32BufferAttribute(this.fabrics,1))
    geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
    const model=new T.SkinnedMesh(geometry,costumeMaterial())
    auxiliaryDetail(model,this.triangles,this.lightTriangles)
    model.add(this.bones[0])
    model.bind(new T.Skeleton(this.bones))
    model.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.55)
    model.castShadow=model.receiveShadow=true
    return model
  }
}

// Yeoul's short, swept cut. A continuous underlayer seats the roots at the
// forehead and behind the ears. Only the tips stand free of that surface.
function sweptCrop(g,head,hair){
  const scalp=[
    [.06,.078,.088,.014],[.084,.084,.094,.008],[.103,.088,.098,.005],
    [.125,.09,.099,.003],[.143,.091,.100,.004],[.155,.092,.102,.004],
    [.174,.092,.104,.001],[.192,.091,.103,-.001],[.214,.083,.098,-.002],
    [.234,.070,.080,-.004],[.249,.044,.052,-.005]
  ]
  // Share the existing hair material and skin attributes. Preserve a turn
  // around the head per vertex, unwrapped across the seam at the nape.
  function patch(tint,cols,rows,sample){
    const first=g.fabrics.length,turns=[]
    g.patch(head,tint,cols,rows,(i,v)=>{
      const point=sample(i,v)
      turns.push(point.pop())
      return point
    },2)
    for(let i=0;i<turns.length;i++)g.fabrics[first+i]=2.125+.25*turns[i]
  }
  const bell=x=>Math.exp(-x*x)
  function surface(turn,v,offset=0,fall=0){
    const a=(turn-.5)*2*PI,side=sin(a),front=max(0,cos(a))
    const part=.005*bell((side-.16)/.17)-.0045*bell((side+.31)/.26)
    const edge=.062+.056*side**2+.142*front**1.27+front*part
      -.012*bell((abs(a)-1.36)/.135)+.0023*cos(6*a-.38)+.0013*sin(13*a+.21)
    const elevation=lerp(Math.asin((edge-.147)/.139),PI/2,v)
    const arc=sin(PI*v)
    const angle=a+(.19+.23*front)*v+.048*sin(3*a+5*v)*arc
    const ridge=.55*sin(11*a+sin(4*a)+v)+.32*sin(24*a+v*2)+.13*sin(42*a-v)
    // A broad wave lifts the crown off the round head. Fade its relief
    // towards the part so that no locks converge to an exposed point.
    const crown=smoothstep(sin(elevation),.38,.82)*arc*arc
    const y=.147+.139*sin(elevation)+arc*(.004*front+.0022*ridge)-fall+
      crown*(.0105+.0033*sin(5*a-3*v)+.002*ridge)
    const seat=smoothstep(v,0,.205-.05*front)
    const [w,d,z]=section(scalp,y)
    const radial=cos(elevation)
    const inset=.0007-.0018*front*smoothstep(v,0,.033)
    const breadth=lerp(w-inset,(.102+.004*front+.0019*ridge+.004*crown)*radial,seat)
    const depth=lerp(d-inset,(.121+.003*front+.0024*ridge)*radial,seat)
    const shade=.66+.28*seat+.14*ridge+.05*arc
    return [
      (breadth+offset*radial)*sin(angle)+.008*v*v,
      y+offset*sin(elevation),
      (depth+offset*radial)*cos(angle)+lerp(z,-.005,seat)+.007*v*v,
      shade,turn
    ]
  }
  const start=g.normals.length,cols=156,rows=20
  patch(hair,cols,rows,surface)
  // Close the seam at the back. All the vertices in the last row occupy
  // the same pole, including one that only belongs to a zero-area triangle.
  const normal=new T.Vector3()
  for(let j=0;j<rows;j++){
    const l=start+3*j*(cols+1),r=l+3*cols
    normal.set(g.normals[l]+g.normals[r],g.normals[l+1]+g.normals[r+1],g.normals[l+2]+g.normals[r+2]).normalize()
    normal.toArray(g.normals,l)
    normal.toArray(g.normals,r)
  }
  normal.set(0,1,0)
  for(let i=0;i<=cols;i++)normal.toArray(g.normals,start+3*(rows*(cols+1)+i))
  let seed=38036
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const tint=()=>new T.Color(hair).lerp(new T.Color(rand()<.56?0x3b2b24:0x201d20),rand()*.78)
  // Long low ridges share a sweep from the crown. Sink both ends into
  // the cap, leaving a softly offset crest instead of a ring of spikes.
  for(let k=0;k<74;k++){
    const root=(k+.5+.32*(rand()-.5))/74, start=.015+.19*rand()
    const end=.69+.29*rand(),wide=.017+.017*rand(),bend=(rand()-.6)*.037
    const lift=.003+.006*rand()**2,phase=rand()*2*PI
    patch(tint(),4,12,(i,t)=>{
      const across=root+(i-.5)*wide,arc=sin(PI*t),crest=sin(PI*i)
      const turn=root+(across-root)*(.23+.77*arc)+arc*(bend+.004*sin(phase+5*t))
      const height=lift*arc*(crest+.13*arc)-.0013
      const point=surface(turn,lerp(start,end,t),height)
      point[3]*=.73+.43*crest+.078*sin(phase+6*t)
      point[4]=across
      return point
    })
  }
  // Layers of different widths follow the same forehead contour. Fan the
  // last few millimetres sideways, thinning the tips towards the temples.
  const skin=new T.Color(g.style.skin)
  function fringe(k,count,fine){
    const base=.24+.52*(k+.5+rand()*.74)/count
    const front=max(0,cos((base-.5)*2*PI))
    const wave=.5+.5*sin(84*base+.9*cos(29*base))
    const length=(fine?.0035:.001)+(.002+.0075*front)*(.46*wave+.65*rand())
    const width=fine?.0014+.002*rand():.009+.012*rand()
    const start=(fine?.08:.21)+rand()*(fine?.19:.25)
    const drift=(rand()-.53)*.015-.006*front
    const lean=.0009+.002*rand()+front*.002
    const arch=fine?.0012:.0031+.0011*rand()
    const first=g.colors.length,cols=fine?2:4
    patch(tint(),cols,fine?6:8,(i,t)=>{
      const tip=(1-t)**2,arc=sin(t*PI),crest=sin(PI*i)
      const across=base+(i-.5)*width
      const turn=base+drift*tip+(across-base)*(.115+.885*sin(PI*t*.8))
      const offset=lean*tip+arch*arc*crest-.0013*t**4
      const point=surface(turn,start*t,offset,length*tip)
      point[3]*=.84+.34*crest-.13*tip
      point[4]=across
      return point
    })
    // Approximate the forehead seen between sparse fibres at the tips.
    // Use distance along the lock so the fade stays short on longer locks.
    // Leave the silhouette at the temples opaque and dark.
    const feather=(fine?.27:.135)*smoothstep(front,.08,.62)*(.76+.24*wave)
    const {positions:p,colors:c}=g
    for(let i=0;i<=cols;i++){
      const tip=first+3*i,edge=.64+.36*abs(2*i/cols-1)
      for(let j=0;j<3;j++){
        const n=tip+3*(cols+1)*j
        const distance=hypot(p[n]-p[tip],p[n+1]-p[tip+1],p[n+2]-p[tip+2])
        const fade=feather*edge*(1-smoothstep(distance,0,fine?.0087:.0065))
        c[n]=lerp(c[n],skin.r,fade)
        c[n+1]=lerp(c[n+1],skin.g,fade)
        c[n+2]=lerp(c[n+2],skin.b,fade)
      }
    }
  }
  for(let k=0;k<88;k++)fringe(k,88,false)
  for(let k=0;k<146;k++)fringe(k,146,true)
  // Thin arcs break the outline at oblique angles, rooted at both ends.
  for(let k=0;k<43;k++){
    const root=(k+rand())/43,begin=.19+.24*rand(),end=.72+.21*rand()
    const width=.0018+.0028*rand(),drift=(rand()-.43)*.061,lift=.005+.004*rand()
    patch(tint(),2,8,(i,t)=>{
      const arc=sin(PI*t),across=root+(i-.5)*width
      const point=surface(across+arc*drift,lerp(begin,end,t),lift*arc-.001)
      point[4]=across
      return point
    })
  }
}

function hairstyle(g,head,id,hair){
  if(id===3)return sweptCrop(g,head,hair)
  // A single hairline follows the temples, the part and the nape. Swept
  // ridges and tapered wisps break up the silhouette without round hair tufts.
  function lock(u,v,extra=0){
    const start=u*2*PI
    const side=sin(start),front=max(0,cos(start))
    const edge=.066+.035*side**2+.094*front**.9+.008*sin(start*6+.3)+.003*sin(start*17)
      +(id===4?.011*cos(start*5)+.014*front:id===2?.008*sin(start*4):id===0?.026*front:0)
    const t=lerp(Math.asin(clamp((edge-.141)/.14,-1,1)),PI/2,v)
    const a=start+v*(id===4?-.36:.47)+.042*sin(3*start+v*8)*sin(PI*v)
    const flow=sin(start*41+v*4.1)+.66*sin(start*59+v*7)+.32*sin(start*97-v*3)
    const wave=sin(start*9.0+v*6)+.45*cos(start*17-v*11)
    const lift=.0019*wave
    const trim=id===0?.005:0
    // Maintain a few mm over the forehead even in the valleys of the
    // swept strands. Keep the temples clear of the headphone cushions.
    const crown=id===0?0:smoothstep(sin(t),.21,.51)
    const w=(.104+.0011*flow+lift+extra-trim+.003*crown)*cos(t)
    const d=(.122+.0014*flow+lift+extra-trim+.006*crown*max(0,cos(a)))*cos(t)
    const y=.141+(.14+lift*sin(t)*cos(t)+extra)*sin(t)
    return [sin(a)*w,y,cos(a)*d-.007, (.72+.23*v)*(.97+.099*flow+.08*wave)]
  }
  g.patch(head,hair,136,19,lock,2)
  // Fine, overlapping tufts swept down from the part. A strand narrows
  // toward the temple and turns back into the skull at the hairline.
  if(id===0||id===4)for(const s of both){
    const silver=id===0
    const count=38
    for(let k=0;k<count;k++){
      const f=(k+.43*sin(k*21.7)+.21*cos(k*5.31))/count
      const u=s*(.018+f*.233)
      const tint=silver?(k%3?0x504b46:0x766d64):(k%4?hair:0x3f3130)
      g.patch(head,tint,3,7,(i,v)=>{
        const t=.34*(1-v),r=.00064+.009*(1-v**3.5)
        const a=u+s*(.042*t+.0034*sin(k*1.44+v*6)*v)
        const [x,y,z,shade]=lock(a,t,.00085+.0028*sin(k*2.47)**2)
        const tip=v**3.1,offset=(.5-i)*r
        const fall=.0005+.006*sin(k*5.11)**4+.004*f
        const sweep=.003*tip
        return [x+offset*cos(a*2*PI)-s*sweep,y-fall*tip,
          z-offset*sin(a*2*PI)+(.001-.004*f)*tip+.00092*sin(PI*i),shade*(.68+.45*sin(PI*i)+.11*sin(k))]
      },2)
    }
  }
  for(let i=0;i<42;i++){
    const u=i/42+.013*sin(i*3.4)
    const path=[.46,.32,.18,.088,.018].map(v=>lock(u,v,.0016).slice(0,3))
    const [x,y,z]=path[4]
    path.push([x+.006*cos(i*2.81),y-.006-.01*sin(i*2.1)**2,z-.002])
    const tint=id===0?(i%3===0?0x84776a:hair):id===2&&u>.82&&u<.95?0xae7d51:hair
    g.cord(head,tint,path,i%3===0?.00165:.00104,.08,4)
  }
  if(id===1){
    g.patch(head,hair,52,16,(u,v)=>{
      const a=u*PI*2+v*.81,t=(v-.5)*PI
      const r=(.075+.003*sin(u*94.25))*cos(t)
      return [r*sin(a),.249+.066*sin(t),-.093+r*cos(a),.85+.18*sin(u*201)]
    },2)
    g.bar(head,gold,[-.103,.214,-.107],[.109,.279,-.101],.0037)
    g.oval(head,gold,.109,.279,-.101,.009,.009,.009)
  }
  if(id===4||id===1){
    for(const s of both)for(let i=0;i<12;i++){
      const k=i/11
      g.cord(head,hair,[[s*(.006+.018*k),.258,.078],[s*(.056+.019*k),.224,.09-.035*k],
        [s*(.084+.013*k),.179,.06-.025*k],[s*(.086+.01*k),.144,.047-.021*k],
        [s*(.097+.006*k),.102-.019*k,.035-.013*k]],.0038,.12,5)
    }
  }
}

// Danbi's headset. Each section runs along the ear axis, with the padding
// compressed against the temple and a hard lip where it meets the shell.
function broadcastCup(g,head,s){
  function shell(tint,rows,fabric=0){
    g.patch(head,tint,22,rows.length-1,(u,v)=>{
      const [x,r,shade=1]=rows[Math.round(v*(rows.length-1))]
      const a=-s*2*PI*u
      const fold=fabric===4?sin(a*9+.7)*.009+cos(a*13)*.005:0
      const y=.052*r*sin(a)*(1+fold),z=.044*r*cos(a)*(1+fold)
      return [s*x,.112+.993*y+.118*z,.001+.993*z-.118*y,shade*(1+.12*sin(a)+fold*4)]
    },fabric)
  }
  shell(0x313340,[[.084,.54,.32],[.086,.77,.54],[.093,.94],[.102,1.01],
    [.111,1,.87],[.114,.967,.36],[.116,.979,.95],[.121,.91,.64],[.123,.78,.24]],4)
  shell(0xd8d5cd,[[.118,.82,.4],[.122,.926,.74],[.126,.943],[.134,.914],
    [.139,.843],[.141,.775,.56],[.14,.73,.24],[.14,.001,.24]])
  shell(0x68717e,[[.14,.753,.54],[.142,.757,1.45],[.143,.688,.73],[.142,.67,.46]],3)
  shell(0x303640,[[.141,.684,.34],[.143,.655],[.146,.51],[.147,.001,.88]])
  // Telescoping rails, fork and a small pivot cap on the outside.
  g.box(head,0x9ea5ac,s*.126,.17,-.007,.01,.032,.019)
  g.box(head,ink,s*.129,.154,-.005,.017,.019,.025)
  for(const fork of both)g.cord(head,0xaeb5bd,[[s*.132,.156,-.005],
    [s*.138,.144,fork*.017],[s*.142,.123,fork*.021],[s*.146,.112,0]],.0032,1,5)
  g.bar(head,ink,[s*.145,.112,0],[s*.149,.112,0],.011)
  g.bar(head,gold,[s*.149,.112,0],[s*.15,.112,0],.006)
}

function headgear(g,head,id){
  const color=id===2?0xce6884:0xbdbbb2
  // Open padded band, with hinges and separate outer cups.
  g.shape(head,new T.TorusGeometry(.122,.012,8,44,PI),ink,0,.132,-.009,1,1.32,1.5)
  g.shape(head,new T.TorusGeometry(.131,.004,6,44,PI),color,0,.132,-.009,1,1.32,3.6)
  for(const s of both){
    if(id===4){
      broadcastCup(g,head,s)
      continue
    }
    g.oval(head,ink,s*.112,.112,.001,.022,.052,.045)
    g.oval(head,color,s*.13,.112,.001,.015,.049,.043)
    g.shape(head,new T.TorusGeometry(.031,.0025,6,30),0x444750,s*.141,.112,.001,1,1.14,1,0,s*PI/2)
    g.box(head,0x747780,s*.127,.157,-.003,.009,.034,.019)
  }
  if(id===4){
    // Swivel mount, slim gooseneck and a foam windscreen just off the lip.
    g.bar(head,ink,[-.126,.097,.034],[-.144,.097,.034],.01)
    g.bar(head,0x8c929a,[-.144,.097,.034],[-.145,.097,.034],.0056)
    g.bar(head,0x3c414e,[-.137,.097,.035],[-.131,.089,.057],.006)
    g.cord(head,0x242937,[[-.132,.09,.055],[-.115,.077,.087],[-.091,.066,.117],
      [-.066,.062,.129],[-.048,.061,.13]],.0035,.73,6)
    g.bar(head,gold,[-.069,.062,.128],[-.065,.062,.13],.005)
    const cover=[[-.067,.004,.36],[-.065,.008,.61],[-.059,.011],[-.045,.011],
      [-.04,.009],[-.037,.005,.92],[-.036,.0001,.76]]
    g.patch(head,0x373a44,12,cover.length-1,(u,v)=>{
      const [x,r,tone=1]=cover[Math.round(v*(cover.length-1))],a=-2*PI*u
      return [x,.061+r*sin(a),.13+r*cos(a),tone*(.84+.16*sin(a))]
    },6)
  }
}

function face(g,torso,id,style){
  const {skin,hair,trim}=style
  const head=g.bone(torso,0,.625,.018)
  // The recessed underside meets a continuous neck on the upper spine.
  g.profile(head,new T.Color(skin).multiplyScalar(.51),[[-.012,.034,.031,-.012],[.034,.047,.045,-.008],[.075,.061,.054]])
  const expression=attachFace(head,id,skin)
  hairstyle(g,head,id,hair)
  const ridge=(color,points,r)=>{for(let i=1;i<points.length;i++)g.bar(head,color,points[i-1],points[i],r)}
  for(const s of both){
    const warm=new T.Color(skin).multiplyScalar(.74)
    g.oval(head,skin,s*.092,.105,-.002,.014,.028,.015)
    g.oval(head,warm,s*.096,.106,.009,.008,.016,.006)
    g.cord(head,skin,[[s*.089,.119,.011],[s*.097,.126,.01],[s*.104,.118,.008],
      [s*.104,.103,.007],[s*.098,.088,.009],[s*.094,.083,.009]],.0036,.49,6)
    g.cord(head,skin,[[s*.094,.092,.014],[s*.099,.104,.013],[s*.095,.115,.014]],.0022,.45,5)
    if(id===0){
      const frame=0x39291f
      g.shape(head,new T.TorusGeometry(.030,.00143,7,48),frame,s*.036,.126,.113,1,.81,1,0,s*.11)
      g.cord(head,frame,[[s*.065,.129,.11],[s*.077,.131,.106],
        [s*.096,.128,.038],[s*.099,.126,.003],[s*.096,.116,-.017]],.00185,.7)
      g.box(head,0x7b6c50,s*.069,.129,.11,.008,.004,.003,0,s*.13)
      g.oval(head,0xad9279,s*.013,.116,.111,.002,.005,.0025)
    }
  }
  if(id===0){
    g.cord(head,0x39291f,[[-.007,.129,.116],[0,.132,.119],[.007,.129,.116]],.00155)
    // A pair of curved optical surfaces, merged into one draw. The
    // environmental reflection moves across the lenses as he turns.
    const glassPositions=[],glassIndices=[]
    for(const s of both){
      const start=glassPositions.length/3
      glassPositions.push(s*.036,.126,.1159)
      for(let j=1;j<=5;j++)for(let i=0;i<36;i++){
        const a=i*PI/18,f=j*.2
        const dx=.0297*cos(a)*f
        glassPositions.push(s*.036+dx,.126+.0239*sin(a)*f,.113-s*.11*dx+.0029*(1-f*f))
        const k=start+1+(j-1)*36+i,n=start+1+(j-1)*36+(i+1)%36
        if(j===1)glassIndices.push(start,k,n)
        else glassIndices.push(k-36,k,n,k-36,n,n-36)
      }
    }
    const glassGeometry=new T.BufferGeometry()
    glassGeometry.setAttribute('position',new T.Float32BufferAttribute(glassPositions,3))
    glassGeometry.setIndex(glassIndices)
    glassGeometry.computeVertexNormals()
    const lenses=new T.Mesh(glassGeometry,new T.MeshStandardMaterial({
      color:0xa6c4da,roughness:.15,metalness:.92,envMapIntensity:1.9,
      transparent:true,opacity:.15,depthWrite:false
    }))
    lenses.name='eyeglass-lenses'
    head.add(lenses)
    const panels=[[.182,.101,.111,-.005],[.19,.106,.118,-.005],[.209,.106,.12,-.005],
      [.235,.102,.113,-.006],[.252,.093,.104,-.006],[.27,.077,.085,-.006],[.283,.052,.059,-.006],[.292,.017,.019,-.006],[.292,.001,.002,-.006]]
    g.profile(head,trim,panels,48)
    for(const side of both)g.patch(head,trim,42,6,(u,v)=>{
      const x=u*2-1,f=side>0?1-v:v
      return [x*.103,.194-.013*x*x-.009*f+side*.0029,.034+(.178-.069*x*x)*f,.87+.12*f]
    })
    for(const offset of [0,.007,.014])g.cord(head,offset?0x555f70:denim,
      Array.from({length:15},(_,i)=>{
        const x=i/7-1
        return [x*.103,.185-.013*x*x+(offset?.003:0),.212-.069*x*x-offset]
      }),offset?.00058:.0029)
    g.oval(head,0x52627b,0,.294,-.006,.012,.005,.012)
    g.box(head,0x8c4c32,0,.231,.111,.05,.022,.003,.2)
    g.box(head,0xe8b677,0,.231,.113,.035,.006,.002,.2)
    for(let k=0;k<6;k++){
      // Follow the curved panel edges with two parallel rows of topstitching.
      const a=(k+.5)*PI/3
      const seam=panels.slice(0,-1).map(([y,w,d,z])=>[sin(a)*(w+.00065),y,cos(a)*(d+.00065)+z])
      ridge(0x171d29,seam,.00137)
      for(const side of both){
        const row=seam.map(([x,y,z])=>[x+side*.0024*cos(a),y,z-side*.0024*sin(a)])
        ridge(0x475368,row,.00053)
      }
    }
  }else if(id===1){
    for(const s of both){
      g.bar(head,gold,[s*.099,.086,.013],[s*.103,.059,.014],.0016)
      g.oval(head,gold,s*.103,.063,.014,.008,.015,.008)
    }
  }else{
    if(id===3){
      g.shape(head,new T.TorusGeometry(.011,.0021,7,22),gold,.104,.079,.009,1,1,1)
      g.oval(head,gold,-.103,.086,.011,.0036,.0036,.0036)
      return {head,expression}
    }
    headgear(g,head,id)
  }
  return {head,expression}
}

function tacticsBoard(g,board){
  // All coordinates below are relative to the centre spot. The lower
  // right touchline stays clear for the fingertips wrapped around the rim.
  const cy=.065,base=.0115,line=.0121,white=0xe2efda
  const edge=[[-.009,-.004,.46],[-.008,-.001,.78],[-.006,0],[.007,0],
    [.01,-.002,1.2],[.012,-.005,.94],[.011,-.009,.46]]
  g.box(board,ink,0,cy,0,.201,.281,.018)
  g.patch(board,0x303847,16,edge.length-1,(u,v)=>{
    const [z,bevel,shade=1]=edge[Math.round(v*(edge.length-1))]
    const i=Math.round(u*16)%16,corner=Math.floor(i/4)
    const a=(corner+(i%4)/3)*PI/2,r=.011+bevel
    return [(corner===0||corner===3?.094:-.094)+r*cos(a),
      cy+(corner<2?.134:-.134)+r*sin(a),z,shade]
  },0)
  g.box(board,0x19755c,0,cy,.01,.194,.274,.003)
  function stripe(x,y,w,h,tint=white,z=line){
    g.patch(board,tint,1,1,(u,v)=>[x+w*(u-.5),cy+y+h*(v-.5),z],0)
  }
  function arc(x,y,r,start,end,n){
    g.patch(board,white,n,1,(u,v)=>{
      const a=lerp(start,end,u),radius=r+.0016*(.5-v)
      return [x+radius*cos(a),cy+y+radius*sin(a),line+.00008]
    },0)
  }
  for(let i=-5;i<5;i+=2)stripe(0,(i+.5)*.0234,.176,.0234,0x228264,base+.0002)
  stripe(0,0,.177,.002)
  arc(0,0,.0202,0,PI*2,26)
  stripe(0,0,.004,.004)
  for(const s of both){
    stripe(s*.088,0,.0019,.236)
    stripe(0,s*.117,.178,.0019)
    // Six-yard and penalty boxes, the penalty spot and the D.
    for(const [w,d] of [[.051,.036],[.023,.012]]){
      stripe(0,s*(.117-d),2*w,.0018)
      for(const side of both)stripe(side*w,s*(.117-d/2),.0018,d)
    }
    stripe(0,s*.092,.003,.003)
    const middle=-s*PI/2
    arc(0,s*.092,.02,middle-.99,middle+.99,10)
    // The low flange and bevel shade the raised faces of the counters.
    const disc=[[.01225,.0082,.19],[.013,.0078,.34],[.0171,.0078,.64],
      [.0184,.0065,1.18],[.0186,.0001,1]]
    for(const [x,y] of [[0,.104],[-.032,.065],[.043,.052],[-.058,.029],[.014,.018]]){
      g.patch(board,s>0?0xffcd39:0xf34d59,12,disc.length-1,(u,v)=>{
        const a=2*PI*u,[z,r,shade]=disc[Math.round(v*(disc.length-1))]
        return [s*x+r*cos(a),cy+s*y+r*sin(a),z,shade]
      },0)
    }
  }
  // Spring clip above the goal line, capped marker on the free edge.
  const steel=0xbac1c8
  g.box(board,ink,0,.198,.014,.072,.022,.005)
  g.box(board,steel,0,.199,.017,.066,.016,.004,.17)
  g.bar(board,0x686e78,[-.035,.204,.02],[.035,.204,.02],.003)
  for(const s of both){
    g.box(board,ink,s*.028,.192,.019,.009,.008,.004)
    g.box(board,ink,-.106,.077+s*.034,.001,.018,.012,.013)
  }
  g.bar(board,cream,[-.11,.009,.004],[-.11,.131,.004],.0058)
  g.bar(board,0x354567,[-.11,.106,.004],[-.11,.144,.004],.0071)
  g.bar(board,ink,[-.11,.006,.004],[-.11,.015,.004],.006)
}

function prop(g,wrist,id){
  const grip=g.bone(wrist,0,-.071,.013)
  if(id===0){
    // Bamboo tube with bound ends, finger holes and a dark open mouth.
    const bamboo=0xe7a844
    g.bar(grip,bamboo,[0,-.119,0],[0,.343,0],.018)
    for(const h of [-.114,-.092,.109,.265,.314,.325]){
      g.bar(grip,0x5c2c1c,[0,h,0],[0,h+.008,0],.0195)
    }
    for(const h of [.056,.089,.133,.168]){
      g.oval(grip,0x472419,0,h,.0174,.0059,.007,.0025)
    }
    g.bar(grip,ink,[0,.343,0],[0,.344,0],.012)
  }else if(id===1){
    for(const i of [-1,0,1]){
      const card=g.bone(grip,0,0,-i*.006)
      g.box(card,gold,0,.068,0,.09,.142,.005)
      g.box(card,0x291941,0,.068,.003,.08,.132,.002)
      g.box(card,gold,0,.084,.006,.042,.042,.002,0,0,.785)
      g.oval(card,0x8c457b,0,.084,.008,.014,.014,.003)
      card.fan=i
    }
  }else{
    if(id===3){
      // Bevels and shell share the same axis and edge radii. The trim sits
      // between the two grille halves rather than intersecting a sphere.
      const wires=112
      const turn=(tone,rows,metal=0,segments=48)=>{
        g.patch(grip,tone,segments,rows.length-1,(u,v)=>{
          const [y,r,value=1]=rows[Math.round(v*(rows.length-1))]
          const a=2*PI*u
          const sheen=.72+.19*cos(2*a+.53)+.09*sin(5*a)+.24*max(0,cos(a+.71))**32
          return [r*sin(a),y,r*cos(a),value*sheen]
        },metal)
      }
      turn(0x363942,[[-.078,.0002,.32],[-.078,.0148,.34],[-.077,.016,.71],
        [-.074,.0164],[-.068,.0165],[-.067,.0162,.42],[-.066,.0166],
        [-.043,.0173],[-.032,.0176,.54],[.028,.0185,.54],[.046,.01875],
        [.083,.0194],[.084,.0195,.39],[.085,.0195,.61],[.104,.0197],
        [.108,.0205],[.112,.021,.52],[.115,.0218,.57],[.117,.022,.43]])
      turn(gold,[[.085,.0194,.4],[.0856,.0203,1.16],[.0863,.0205,1.36],
        [.092,.0205,.92],[.093,.0202,.65],[.0935,.0195,.37]],3)
      turn(0xacb2b5,[[.096,.01965,.44],[.0967,.0201,1.2],[.0977,.0201],[.098,.0197,.47]],3)
      turn(0x696c71,[[.112,.0207,.34],[.113,.0223,.83],[.1165,.0227],[.117,.0227,.4]],3,wires)
      // Diagonal woven wire with shallow displacement and baked recesses.
      // Keep the fine weave on the actor's skinned surface in one draw.
      const grille=(lo,hi,r0,r1,rows)=>{
        g.patch(grip,0x73767b,wires,rows,(u,v)=>{
          const a=2*PI*u,b=lerp(lo,hi,v)
          const crossing=cos(28*a)*cos(PI*rows*v*.5)
          const depth=max(0,-crossing)
          const edge=sin(v*PI)**.34
          const radius=.0352*cos(b)+edge*.00032*crossing
          const r=v===0?r0:v===1?r1:radius
          const shade=(.59+.35*crossing-.16*depth)*(.54+.46*edge)*(.83+.18*sin(b))
          return [r*sin(a),.154+.047*sin(b),r*cos(a),shade]
        },3)
      }
      const lower=Math.asin(-.037/.047),rim=Math.asin(.0038/.047)
      grille(lower,-rim,.0227,.0352,22)
      grille(rim,PI*.5,.0352,.00001,36)
      turn(0xa4aaaf,[[.1502,.0352,.24],[.1506,.0358,.55],[.1513,.03645,1.16],
        [.152,.0366,.83],[.1556,.0366,.69],[.1567,.03645,1.31],
        [.1574,.0358,.7],[.1578,.0352,.24]],3,wires)
      return grip
    }
    if(id===4){
      // Grip the touchline with the thumb behind the tactics board.
      const board=g.bone(grip,-.095,.011,0)
      tacticsBoard(g,board)
      return grip
    }
    g.bar(grip,ink,[0,-.081,0],[0,.127,0],.013)
    g.bar(grip,0xabadb3,[0,.115,0],[0,.37,0],.008)
    g.shape(grip,new T.TorusGeometry(.124,.011,7,40),ink,0,.413,0,1,1,1)
    g.shape(grip,new T.TorusGeometry(.124,.01,7,40),new T.Color(2.5,2.45,2.39),0,.413,-.008,1,1,1)
    g.box(grip,0x935062,0,.409,.009,.088,.172,.019)
    g.box(grip,ink,0,.409,-.003,.08,.162,.008)
    g.box(grip,0x36658a,0,.407,-.008,.076,.148,.003)
    g.box(grip,0xef3042,0,.467,-.012,.044,.015,.002)
    for(const y of [.446,.475]){
      g.oval(grip,ink,.024,y,.021,.012,.012,.005)
      g.oval(grip,0x456a81,.024,y,.026,.006,.006,.001)
    }
  }
  return grip
}

function section(rows,y){
  let i=1
  while(i<rows.length-1&&rows[i][0]<y)i++
  const a=rows[i-1],b=rows[i],f=clamp((y-a[0])/(b[0]-a[0]),0,1)
  return [lerp(a[1],b[1],f),lerp(a[2],b[2],f),lerp(a[3]||0,b[3]||0,f)]
}

// A soft ridge and the occluded valley next to it. Distances are normalised
// by the half-width of the fold, independently of garment size.
function crease(d){
  return Math.exp(-d*d)-.86*Math.exp(-1.47*(d-1.44)**2)
}

// Yeoul's washed twill loses indigo first on the high folds. The softer
// fleece has a much finer heather. Bake both into the existing colour buffer
// in bind space so the fibres bend with the arm in every render pass.
function dyeAt(i,j){
  let n=Math.imul(i,73856093)^Math.imul(j,19349663)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function dyeField(x,y){
  const i=Math.floor(x),j=Math.floor(y)
  const u=smoothstep(x-i,0,1),v=smoothstep(y-j,0,1)
  return lerp(lerp(dyeAt(i,j),dyeAt(i+1,j),u),lerp(dyeAt(i,j+1),dyeAt(i+1,j+1),u),v)
}
function clothPanel(g,bone,color,cols,rows,sample,kind){
  const first=g.colors.length
  g.patch(bone,color,cols,rows,sample,kind)
  if(g.style.id!=='yeoul'||color===g.style.pants)return
  const twill=kind===8,base=new T.Color(color)
  const cool=new T.Color(twill?0x617b93:0x619794),warm=new T.Color(twill?0x938778:0x96917c)
  const {positions,colors,normals}=g
  for(let k=first;k<colors.length;k+=3){
    const x=positions[k],y=positions[k+1],z=positions[k+2]
    const wash=dyeField(13*x+9*z-4*y,16*y-7*z+5*x)
    const fleck=dyeField(31*x-17*z+19*y,46*y+11*z-13*x)
    const grain=dyeField(48*x+33*z-23*y,68*y+19*z+25*x)
    const light=colors[k+2]/base.b
    const ridge=smoothstep(light,.71,1.28)
    const wear=smoothstep(.58*wash+.42*fleck,.32,.77)
    const nap=max(0,normals[k+1])*ridge
    const fade=twill?.008+.15*wear*wear+(.062+.23*wear)*ridge+.062*nap
      :.015+.098*wear+.084*ridge+.051*nap
    const warmth=.64*smoothstep(.57*fleck+.43*grain,.39,.83)
    const dye=.92+.16*grain-fade
    colors[k]=colors[k]*dye+light*fade*lerp(cool.r,warm.r,warmth)
    colors[k+1]=colors[k+1]*dye+light*fade*lerp(cool.g,warm.g,warmth)
    colors[k+2]=colors[k+2]*dye+light*fade*lerp(cool.b,warm.b,warmth)
  }
}

function outerwear(g,torso,id,width,head){
  const {jacket,skin,trim}=g.style
  const full=id===0||id===3
  const shell=id===0||id===2
  // Angle from the centre of the pullover to the open zipper. Use it for
  // both the twill facing and the contact shadow it casts on the fleece.
  function edge(s,v){
    return s*(.58+.064*sin(4*v+.57*s)+.029*cos(12*v+1.7*s)+.17*smoothstep(v,.79,1))
  }
  const shirt=[
    [-.073,.196,.139],[-.054,.197,.141],[-.035,.196,.14],[-.015,.205,.147],
    [.014,.207,.148],[.067,.197,.138],[.151,full?.186:.174,full?.134:.121],
    [.237,full?.189:.178,.13],[.301,.193,.142],[.373,.202,.147],
    [.418,.207,.14],[.46,.213,.124],[.488,.215,.112],[.509,.199,.101],
    [.534,.15,.087],[.561,.103,.072],[.574,.059,.056]
  ]
  // Compute seams, appliqués and clothing from the same surface. This keeps
  // the details sewn onto the curved panel even in a close conversation.
  function surface(a,y){
    const [w,d]=section(shirt,y),side=sin(a),face=cos(a)
    const ease=id===1?0:.34*(1-smoothstep(y,-.04,.13))*side**2
    const tension=abs(side)**1.5
    // The waist bunches against the rib knit. Two folds fan up from the
    // side of the belt, while the upper panel pulls towards the armhole.
    const lateral=abs(side),reach=smoothstep(lateral,.14,.85)
    const waist=.009*crease((y-.017+.024*sin(3*a+.8))/.014)
      +.007*crease((y-.086-.078*side+.026*sin(4*a))/.018)
      +.006*crease((y-.176+.116*lateral-.028*side-.015*face)/.015)*reach
    const dart=.16*tension+.022*side
    const shoulder=reach*(.008*crease((y-.244-dart)/.018)
      +.005*crease((y-.335-.57*dart+.021*face)/.014)
      +.004*crease((y-.511+.108*tension-.014*side)/.014))
    // Suppress large ripples along the centre fastening and under the
    // webbing. All appliqués, including the pocket, follow this indentation.
    const placket=(id===0||id===1||id===2)?max(0,face)**36:0
    const strap=face>0?clamp(.213-.79*y,-.145,.155):clamp(.378-1.17*y,-.145,.198)
    const pressure=id===0?Math.exp(-(((side*w*width-strap)/.035)**2))*smoothstep(y,.095,.171):0
    const pull=.0025*sin(10*a+6*y)+.0018*cos(17*a+sin(15*y)-3*y)
    const easeOut=smoothstep(y,-.053,.005)*(1-smoothstep(y,.475,.558))
    const give=id===1?.53:id===2?.61:1
    let folds=pull+waist+shoulder,contact=1
    if(id===3){
      // A hanging crease either side of the chest, breaking into deeper
      // oblique folds where the hand pocket holds up the sweatshirt.
      const chest=smoothstep(face,.52,.89),x=side*w*width
      const drop=.006*crease((x+.064-.12*(y-.35))/.022)
        +.0045*crease((.043-x+.23*(y-.36))/.024)
      const pullUp=.008*crease((y-.148-.109*side-.087*tension)/.019)
        +.007*crease((y-.052+.122*side-.029*sin(4*a))/.014)
      folds=folds*(1-.48*chest)+chest*(pullUp+drop*smoothstep(y,.153,.357)
        +.006*crease((y-.435-.064*tension+.033*side)/.014)
        +.005*crease((y-.266+.112*side-.093*tension)/.021))
      const opening=cos(edge(side<0?-1:1,clamp((y+.042)/.583,0,1)))
      const cord=(abs(x)-.06)/.008
      const pendant=(x/.022)**2+((y-.326)/.022)**2
      const chain=(abs(x)-.83*(y-.343))/.013
      contact=(.45+.55*smoothstep(face,opening-.004,opening+.121))
        *(1-.34*smoothstep(y,.444,.503))*(1-.17*Math.exp(-cord*cord)*smoothstep(y,.294,.382))
        *(1-.31*Math.exp(-pendant)-.17*Math.exp(-chain*chain))
    }else if(id===0){
      // The canvas is taut across the zip and buckles in two short fans
      // at the lower pocket welts. Keep the crossbody strap pressed flat.
      const x=side*w*width,flank=smoothstep(lateral,.19,.66)
      const welt=.008*crease((y-.199-.093*(lateral-.69)+.019*side)/.012)
        +.006*crease((y-.086+.112*(lateral-.47)+.012*side)/.014)
      folds=.72*folds+flank*(welt+.005*crease((y-.384-.06*side+.059*tension)/.014))
      const yoke=(y-.415-.025*side*side)/.011
      const pocket=smoothstep(x,.031,.053)*(1-smoothstep(x,.15,.17))
      const border=(abs(x)-.026)/.008
      contact=(1-.34*Math.exp(-yoke*yoke))*(1-.24*max(face,0)*Math.exp(-border*border))
        *(1-.43*pocket*max(face,0)*Math.exp(-(((y-.287+.042*x)/.011)**2)))
    }else if(id===4){
      // Soft jersey stretches up toward the raised arm, then hangs loose
      // between the two piped side panels. Let the hem sag in the middle.
      const sag=.091*tension+.035*side
      const flank=smoothstep(lateral,.32,.71)
      folds=.54*folds+.009*crease((y-.067-sag)/.023)
        +.006*crease((y-.159+.115*side-.039*tension)/.019)
        +.008*crease((y-.267-.143*side+.031*face)/.021)*flank
        +.004*crease((lateral-.572-.29*(y-.22)+.035*side)/.134)
      const piping=(lateral-.805)/.073
      contact=(1-.32*Math.exp(-piping*piping))*(1-.26*smoothstep(y,.42,.525))
    }
    const wave=(folds*give*(1-.53*placket)*(1-.7*pressure)-.0045*pressure)*easeOut
    const hem=id===1?0:(1-smoothstep(y,-.073,.033))*(.006*cos(3*a)+.004*sin(5*a-.43))
    const underarm=smoothstep(y,.16,.38)*(1-smoothstep(y,.39,.488))*tension*tension
    const neck=smoothstep(y,.461,.578)
    const binding=1-.19*Math.exp(-(((y+.033)/.009)**2))
    const relief=id===0?38:id===3?35:id===4?31:23
    let shade=max(.4,.92+wave*relief)*binding*(1-.46*underarm)*(1-.42*neck)*(1-.1*placket)*contact
    if(id===0){
      shade*=1-.28*pressure
      shade*=1-.37*smoothstep(side,0,.37)*Math.exp(-(((y-.102)/.098)**2))*max(face,0)
      const raglan=(abs(side)*w*width-.135+.58*(y-.486))/.009
      shade*=1-.39*Math.exp(-raglan*raglan)*smoothstep(y,.404,.472)
    }
    if(id===3){
      shade*=1-.24*smoothstep(y,.41,.5)*smoothstep(lateral,.16,.53)
    }
    if(id===2){
      const line=Math.sin(PI*(y+.037)/.085+.18*side)
      shade*=.68+.32*smoothstep(abs(line),.03,.51)
    }
    // Loft between the sewn channels, with narrow contact shadows in
    // each dimple. Keep X fixed for the strips sampled by front().
    const quilt=id===2?.011*abs(sin(PI*(y+.037)/.085+.18*side))**.7*(1-.65*placket):0
    return [side*w*width,y+hem,face*(d+wave+quilt)*(1+ease),shade]
  }
  function front(x,y,offset=.004){
    const w=section(shirt,y)[0]*width
    return surface(Math.asin(clamp(x/w,-.998,.998)),y)[2]+offset
  }
  function strip(points,w,color,lift=.004,emboss=.00075){
    const path=new T.CatmullRomCurve3(points.map(([x,y,z=0])=>new T.Vector3(x,y,z)))
    const n=max(6,Math.ceil(path.getLength()*119)),samples=path.getPoints(n)
    g.patch(torso,color,6,n,(u,v)=>{
      const i=Math.round(v*n),a=samples[max(0,i-1)],b=samples[min(n,i+1)],p=samples[i]
      const f=(u-.5)*w/max(.00001,hypot(b.x-a.x,b.y-a.y))
      const x=p.x+(b.y-a.y)*f,y=p.y-(b.x-a.x)*f
      const angle=Math.asin(clamp(x/(section(shirt,y)[0]*width),-.998,.998))
      const [,h,z,shade]=surface(angle,y)
      return [x,h,z+lift+emboss*sin(u*PI)+p.z,(.68+.32*sin(u*PI))*(.58+.48*shade)]
    },color===gold?3:id===0&&w>.02?4:1)
  }
  clothPanel(g,torso,jacket,64,88,(u,v)=>surface((u*2-1)*PI,lerp(-.073,.574,v)),id===3||id===4?7:shell?4:1)
  const tail=id===3||id===4
  if(tail){
    g.patch(torso,id===3?0xc9c3b2:0x353038,56,6,(u,v)=>{
      const a=(2*u-1)*PI,[x,y,z,shade]=surface(a,-.073)
      const pleat=.018*cos(12*a+v)+.012*sin(7*a-.5*v)
      const fall=(id===3?.039:.022)+.009*sin(4*a)+.007*cos(3*a)+.12*pleat
      const r=1+pleat*(1-.8*v)
      return [x*(.984-.024*v)*r,y-fall+v*(fall+.018),z*(.97-.022*v)*r,
        (.85-.54*v)*shade*(1+6*pleat-.18*crease((v-.3)/.16))]
    })
  }
  // The throat narrows under the jaw. Skin follows the turn of the head
  // progressively, leaving its attachment at the clavicles in place.
  const build=[1.03,.91,.95,1.09,.92][id]
  g.patch(torso,skin,52,25,(u,v)=>{
    const a=2*PI*u,y=lerp(.512,.697,v),c=cos(a),s=sin(a)
    const tendon=Math.exp(-(((abs(s)-.21-.84*v)/.146)**2))*max(c,0)
    const throat=Math.exp(-(((v-.525)/.089)**2))*max(c,0)**10
    const shape=.0034*tendon+.0025*throat
    const lateral=.0475*build+.047*(1-v)**3+.024*v**4+shape
    const depth=.052*build+.064*(v-.49)**2+shape
    const shade=(.35+.56*Math.exp(-(((v-.41)/.25)**2))+.11*tendon)
      *(1-.39*max(c,0)**2*smoothstep(v,.43,.65))
    return [s*lateral,y,c*depth+.014*v,shade,head,.86*smoothstep(v,.31,1)]
  },0)
  // A shallow oval stand with a turned-in edge. The front falls below
  // the throat and the rear rises above the nape.
  const neck=id===0?denim:id===3?jacket:id===1?0xe6d6b9:trim
  const tall=id===0||id===3,high=tall?.615:id===4?.603:.586
  function collar(u,v){
    const a=u*PI*2,face=max(0,cos(a)),fall=(tall?.042:id===4?.023:.017)*face**4
    const tuck=id===3?face**3*crease((v-.36-.45*sin(a))/.145):0
    const pleat=.002*sin(7*a+v*8)+.0016*cos(13*a+v*3)+.005*tuck
    const turn=smoothstep(v,.74,1)
    const w=lerp(tall?.121:.094,id===4?.069:.084,v)+pleat-.028*turn
    const d=lerp(tall?.132:.11,id===4?.074:.085,v)+pleat-.028*turn
    const dip=id===3?face**5*(.009+.01*sin(3*a+.62))*v:0
    const y=lerp(.531,high,min(1,v/.79))-fall-.009*turn+.003*sin(3*a+1)-dip
    return [w*sin(a),y,d*cos(a)+.006,.87+pleat*26-.43*turn+.13*tuck]
  }
  clothPanel(g,torso,neck,56,16,collar,id===3?7:6)
  g.patch(torso,neck,56,3,(u,v)=>{
    const [x,y,z]=collar(u,0)
    const r=.7+.3*v
    return [x*r,y+.003*(1-v),z*r,.45+.25*v]
  })
  g.patch(torso,id===0?0x445068:id===4?jacket:neck,56,2,(u,v)=>{
    const [x,y,z]=collar(u,.677+v*.036)
    return [x*1.014,y,z*1.015,1.08]
  })
  if(id!==1){
    // Fold the bottom of the ribbing back under the sweatshirt.
    g.patch(torso,jacket,60,3,(u,v)=>{
      const [x,y,z]=surface(u*2*PI,-.073)
      const r=lerp(.72,1.017,v)
      return [x*r,y+.006*(1-v),z*r,.35+.32*v]
    })
    g.patch(torso,id===0?0x4e3932:jacket,60,6,(u,v)=>{
      const [x,y,z]=surface(u*2*PI,-.073+.037*v)
      const roll=id===2?0:crease((v-.67)/.226)
      return [x*(1.017+.006*roll),y,z*(1.018+.009*roll),.65+.15*v-.12*max(0,cos(v*PI*4))+.17*roll]
    },6)
    if(id===2)for(const s of both)strip([[s*.102,.527],[s*.149,.472],[s*.175,.413]],.0036,ink,.002)
  }
  if(id===0){
    // Waxed shoulder yoke and a storm flap with a second line of stitching.
    g.patch(torso,0x874531,60,14,(u,v)=>{
      const a=(2*u-1)*PI
      const [x,y,z,shade]=surface(a,lerp(.421+.025*sin(a)**2,.532,v))
      const welt=crease((v-.075)/.081)
      return [x*(1.022+.004*welt),y,z*(1.034+.005*welt),shade*(.56+.45*smoothstep(v,0,.2)+.31*welt)]
    },4)
    for(const s of both){
      strip([[s*.01,.427],[s*.097,.433],[s*.154,.446]],.0018,0xc2805f,.007)
      strip([[s*.019,-.048],[s*.019,.516]],.017,0x8c4a2c,.006,.0017)
    }
    strip([[0,-.061],[0,.505]],.023,0x79391e,.007)
    strip([[0,-.062],[0,.505]],.011,0x2a2928,.0085)
    for(const s of both){
      strip([[s*.014,-.03],[s*.014,.49]],.0015,0xd2966b,.008)
      strip([[s*.142,.205],[s*.098,.084]],.022,0x803c22)
      strip([[s*.142,.205],[s*.098,.084]],.007,0x352c29,.006)
      strip([[s*.145,.206],[s*.101,.085]],.002,0xce8961,.009)
    }
    strip([[.048,.342],[.151,.337]],.104,0x8b4729,.004)
    strip([[.05,.345],[.148,.34]],.096,0xb5663d,.006,.003)
    strip([[.046,.384],[.155,.379]],.039,0x743c28,.011)
    strip([[.046,.391],[.155,.386]],.034,0xa55a35,.013,.002)
    strip([[.047,.378],[.154,.373]],.0016,0xe3a67e,.017)
    g.oval(torso,0x5b4b3c,.106,.386,front(.106,.386,.018),.006,.006,.003)
    for(let i=0;i<71;i++){
      const y=-.045+i*.0076
      g.box(torso,0xb5aca1,(i%2-.5)*.002,y,front(0,y,.01),.005,.003,.0018)
    }
    g.box(torso,0xa9afb5,0,.454,front(0,.454,.015),.013,.019,.01,.28)
    g.box(torso,0x393b40,0,.434,front(0,.434,.018),.008,.023,.004,.16)
    // One continuous webbing loop, from the front tab over the shoulder,
    // across the back and under the opposite arm to the side of the pouch.
    const strap=new T.CatmullRomCurve3([
      [.079,.152,.162],[.056,.193,.16],[.019,.242,.155],[-.027,.301,.156],
      [-.075,.361,.149],[-.118,.422,.129],[-.142,.476,.105],[-.149,.508,.081],
      [-.147,.533,.057],[-.146,.543,.031],[-.146,.546,0],[-.146,.543,-.031],
      [-.147,.533,-.057],[-.148,.508,-.081],[-.141,.47,-.107],[-.116,.43,-.129],
      [-.064,.376,-.148],[.001,.318,-.154],[.072,.257,-.137],[.133,.205,-.109],
      [.179,.174,-.072],[.202,.152,-.031],[.205,.142,.016],[.196,.137,.058],
      [.181,.134,.101],[.177,.132,.13]
    ].map(p=>new T.Vector3(...p)))
    const span=strap.getLength(),steps=Math.ceil(span/.01)
    const path=strap.getSpacedPoints(steps)
    const frames=path.map((p,i)=>{
      const tangent=path[min(i+1,steps)].clone().sub(path[max(i-1,0)]).normalize()
      const shoulder=smoothstep(p.y,.36,.449)*(1-smoothstep(p.y,.51,.54))
      const out=new T.Vector3(p.x*(3.6-shoulder),smoothstep(p.y,.443,.548),p.z*7.3)
      const across=tangent.clone().cross(out).normalize()
      const normal=across.clone().cross(tangent)
      return (x,z)=>p.clone().addScaledVector(across,x).addScaledVector(normal,z).toArray()
    })
    // Closed section with a rolled selvedge and two woven stitch lines.
    const web=[[-.023,-.001,.45],[-.022,.001,.74],[-.02,.002,.96],[-.018,.001,.62],
      [-.017,.0015,1.78],[-.016,.001,.87],[0,.002,.97],[.016,.001,.87],
      [.017,.0015,1.78],[.018,.001,.62],[.02,.002,.96],[.022,.001,.74],
      [.023,-.001,.45],[.021,-.003,.36],[-.021,-.003,.36],[-.023,-.001,.45]]
    g.patch(torso,0x292f38,web.length-1,steps,(u,v)=>{
      const [x,z,shade]=web[Math.round(u*(web.length-1))]
      return [...frames[Math.round(v*steps)](x,z),shade]
    })
    // Sewn return tab, captive ring and a double-bar length adjuster.
    const band=(color,start,end,w,z)=>{
      const first=Math.round(start*steps/span),count=max(1,Math.round((end-start)*steps/span))
      g.patch(torso,color,6,count*2,(u,v)=>{
        const f=first+v*count,i=Math.floor(f)
        const x=(2*u-1)*w,h=z+.0015*sin(u*PI)
        const a=frames[i](x,h),b=frames[i+1](x,h)
        return [...a.map((p,k)=>lerp(p,b[k],f-i)),.68+.32*sin(PI*u)]
      })
    }
    band(0x694333,.013,.064,.024,.004)
    band(0x181d23,.22,.253,.026,.003)
    const latch=(distance,wide)=>{
      const p=frames[Math.round(distance*steps/span)]
      const metal=wide?0x747777:0x9b8260
      const h=wide?.016:.008
      const before=frames[Math.round((distance-h)*steps/span)]
      const after=frames[Math.round((distance+h)*steps/span)]
      for(const s of both){
        const x=s*.025
        g.cord(torso,metal,[before(x,.005),p(x,.007),after(x,.005)],.0026)
      }
      for(const row of wide?[before,p,after]:[before,after]){
        g.cord(torso,metal,[row(-.025,.005),row(0,.009),row(.025,.005)],.0025)
      }
    }
    latch(.065,false)
    latch(.236,true)

    // The dome, outer pocket and both zips share the same rounded last.
    // Place the zip tape and sliders directly on it rather than on a plane.
    const bag=(x,y,z)=>[.107+x+.22*z,.107+y+.064*x,.147+z-.23*x]
    const radius=(a,b)=>max(0,1-abs(a)**5-abs(b)**5)**.2
    const dent=(x,y)=>.0017*sin(71*x+32*y)*cos(66*y)-.0012*cos(x*128-y*45)
    const faceAt=(x,y,lift=0)=>bag(x,y,.044*radius(x/.102,y/.079)+dent(x,y)+lift)
    const topAt=(x,z,lift=0)=>bag(x,.079*radius(x/.102,z/.044)+lift,z)
    g.patch(torso,0x252e37,40,20,(u,v)=>{
      const a=2*PI*(u-.5),h=PI*(v-.5)
      const soft=t=>Math.sign(t)*abs(t)**.4
      const x=.102*soft(sin(a))*soft(cos(h)),y=.079*soft(sin(h))
      const z=.044*soft(cos(a))*soft(cos(h))+dent(x,y)*max(0,cos(a))
      return [...bag(x,y,z),.82+.13*sin(6*a+3*h)+.11*sin(8*h-2*a)]
    },4)
    // Folded gusset and contrasting welts around the slip pocket.
    const pocket=(u,v,lift=0)=>{
      const x=(u*2-1)*(.081+.008*sin(v*PI))
      const y=lerp(-.061,.019,v)+.004*cos(2*PI*u)
      const puff=sin(u*PI)*sin(v*PI)
      return faceAt(x,y,.0015+.008*puff+lift)
    }
    g.patch(torso,0x303b46,24,14,(u,v)=>[
      ...pocket(u,v),.61+.35*sin(PI*u)*sin(PI*v)+.09*cos(15*u+6*v)
    ],4)
    for(const s of [0,1]){
      g.cord(torso,0x191e25,Array.from({length:7},(_,i)=>pocket(s,i/6,.0009)),.0019,1,6)
    }
    g.cord(torso,0x191e25,Array.from({length:9},(_,i)=>pocket(i/8,0,.001)),.0019,1,6)
    const zipAt=(u,top,offset,lift)=>{
      const x=(u*2-1)*.087
      return top?topAt(x,.006-offset,lift):faceAt(x,.026+.004*cos(PI*2*u)+offset,lift)
    }
    for(const top of [true,false]){
      g.patch(torso,0x14191e,40,4,(u,v)=>[
        ...zipAt(u,top,(v-.5)*.013,.002),.67+.28*abs(v*2-1)
      ],4)
      g.patch(torso,0x89867c,90,3,(u,v)=>[
        ...zipAt(u,top,(v-.5)*.0036,.0034),Math.round(u*90)%2?.27:1
      ],3)
      const u=top?.24:.87
      const p=zipAt(u,top,0,.005)
      g.box(torso,0x807869,...p,.012,top?.005:.009,top?.009:.005,0,.22,.064)
      const tab=top?[-.019,-.005,.025]:[.002,-.023,.004]
      const pull=t=>p.map((v,k)=>v+t*tab[k]+(k===2?.006*sin(t*PI):0))
      g.cord(torso,0xb59a72,[p,pull(.23),pull(.52)],.0017)
      g.box(torso,0x88583b,...pull(.81),.009,.021,.004,top?-.99:0,.22,top?-.62:.06)
    }
    g.patch(torso,0x906044,12,5,(u,v)=>[...pocket(.36+.28*u,.38+.25*v,.0014),.78+.18*sin(PI*v)])
    for(const u of [.383,.617])g.oval(torso,0xbda375,...pocket(u,.5,.002),.0015,.0015,.0012)
  }else if(id===1){
    g.patch(torso,0x4b333e,52,28,(u,v)=>{
      const a=(2*u-1)*PI,wave=.009*cos(8*a-2*v)+.004*sin(13*a+5*v)
      const w=lerp(.23,.18,v)+wave*(1-v),d=lerp(.177,.13,v)+wave*(1-v)
      return [sin(a)*w,lerp(-.191+.007*cos(5*a),.088,v),cos(a)*d,.89+wave*17]
    })
    strip([[0,.542],[0,.418]],.066,0xeee3c8)
    for(const s of both){
      const lapel=[[s*.076,.54],[s*.06,.48],[s*.038,.412],[0,.32]]
      strip(lapel,.051,0x885966,.008,.004)
      strip(lapel,.0026,trim,.013)
      strip([[s*.145,.146],[s*.082,.133]],.015,0x442038)
      strip([[s*.048,.517],[s*.029,.467],[0,.428]],.002,gold,.017)
    }
    g.oval(torso,gold,0,.419,front(0,.419,.02),.011,.015,.004)
    g.oval(torso,0x32786b,0,.419,front(0,.419,.023),.007,.011,.003)
    for(const y of [.315,.24,.165,.09])g.oval(torso,gold,0,y,front(0,y,.014),.01,.01,.005)
  }else if(id===3){
    // Cropped unzipped flight jacket. The front edges curl over a dark
    // facing. Both sides follow the underlying sweater's folded surface.
    function facing(a,v,lift=0){
      const y=lerp(-.042+.012*sin(4*a+.26*sin(a))+.01*sin(a),.541,v)
      const [x,h,z]=surface(a,y)
      const side=sin(a),arm=side*side,front=cos(a)
      // The zipper tape holds a relatively stiff roll. Away from the
      // opening the much looser shell collapses into the elastic waistband.
      const gap=Math.acos(clamp(front,-1,1))-abs(edge(side<0?-1:1,v))
      const roll=crease((gap-.117)/.082)
      const tension=.008*crease((y-.182-.145*arm+.021*sin(2*a))/.014)
        +.006*crease((y-.408+.096*arm-.021*side)/.015)
      // The slanted pocket pulls a long dart into the loose front panel.
      // Keep the cloth taut directly beneath the embroidered crest.
      const dart=.0067*crease((gap-.269-.79*(y-.26)+.041*side)/.114)
        *smoothstep(y,.093,.177)*(1-smoothstep(y,.251,.355))
      const pinch=.0046*sin(16*a+14*y+sin(7*a))+.0031*cos(23*a-27*y)
      const stack=.012*crease((y-.041+.032*sin(3*a)+.017*side)/.017)
        +.009*crease((y-.115-.084*sin(a*2))/.015)
        +pinch*(1-smoothstep(v,.117,.29))
      const fold=(stack+tension*arm+.0024*sin(11*a+10*y)+.0018*sin(19*a+16*y+.6*cos(12*y)))
        *(.33+.67*smoothstep(gap,.02,.31))+.0047*roll+dart
      const gather=smoothstep(v,.04,.115)*(1-smoothstep(v,.83,1))
      const depth=max(.014,.018+gather*(.009+.005*arm+fold))*(1-.31*smoothstep(v,.88,1))+lift
      const yoke=(v-.775+.055*arm-.008*sin(4*a))/.019
      const shade=max(.39,.98+fold*37+.1*roll)*(.67+.33*gather)*(1-.39*arm**3)
        *(1-.29*Math.exp(-yoke*yoke))*(1-.31*smoothstep(v,.811,.965))
      return [x+depth*side*.7,h,z+depth*front,shade]
    }
    clothPanel(g,torso,trim,72,76,(u,v)=>{
      const a=lerp(edge(1,v),2*PI+edge(-1,v),u)
      return facing(a,v)
    },8)
    // A turned shoulder yoke, with its two lines of thread carried over
    // the back. Sample the same folds as the shell to avoid a rigid band.
    g.patch(torso,0x627889,68,4,(u,v)=>{
      const a=lerp(edge(1,.78)+.125,2*PI+edge(-1,.78)-.125,u)
      const t=.795-.055*sin(a)**2+.008*sin(4*a)+.014*(v-.5)
      const p=facing(a,t,.0031+.0013*sin(v*PI))
      p[3]*=[.26,.98,.42,1.29,.34][Math.round(v*4)]
      return p
    },8)
    // Seven unequal strokes echo the rhythm Yeoul hears at the crossing.
    // The second crest uses warm thread to pick up the pendant's colour.
    const beats=[[-.009,.008],[-.014,.024],[-.013,.04],[-.029,.011],
      [-.039,.022],[-.013,.029],[-.008,.009]]
    beats.forEach(([lo,hi],i)=>{
      g.patch(torso,i===4?0xe4ba77:0xa8c7c5,4,7,(u,v)=>{
        const t=.659+lerp(lo,hi,v)
        const a=edge(1,t)+.153+.038*i+.026*(u-.5)+.28*(t-.659)
        const p=facing(a,t,.0047+.0011*sin(u*PI))
        const stitch=Math.round(v*7)%2?.91:1.09
        p[3]=(.47+.62*sin(u*PI))*stitch*(.81+.19*p[3])
        return p
      },6)
    })
    // Keep the exposed binding, tape and metal teeth in separate ridges.
    for(const s of both){
      const tape=(c,lo,hi,rise,bulk,rows,kind=1)=>g.patch(torso,c,4,rows,(u,v)=>{
        const t=s===1?u:1-u
        const a=edge(s,v)+s*lerp(lo,hi,t)
        // Turn the lining up as it meets the shallower shoulder panel.
        const lift=rise+bulk*(lo<-.02?t:sin(PI*t))+(lo<-.02?.0034*(1-t)*smoothstep(v,.88,1):0)
        const [x,y,z,b]=facing(a,v,lift)
        const stitch=kind===3?.42:kind===8?.58:1
        return [x,y,z,b*(.68+.32*sin(PI*u))*(Math.round(v*rows)%2?stitch:1)]
      },kind)
      tape(0x171d23,-.102,.008,-.014,.018,76)
      tape(0x242935,0,.119,.003,.002,76)
      tape(0x92918a,.015,.037,.006,.0015,142,3)
      tape(0x748694,.079,.101,.0054,.0006,76,8)
      g.patch(torso,0x232934,24,5,(u,v)=>{
        const b=.058*v,a=lerp(edge(s,b),PI*s,s===1?u:1-u)
        const p=facing(a,b,.003+.0014*sin(PI*v))
        p[3]*=[.67,1.24,.9,1.07,.99,.54][Math.round(v*5)]
        return p
      },6)
      // Turn the welt over the slit. Both ends are reinforced by a short
      // cross stitch, with a narrow hollow running under the raised lip.
      const pocket=(c,w,rise,welt=false)=>g.patch(torso,c,6,21,(u,v)=>{
        const a=s*(.81+.29*v)+(u-.5)*w
        const lip=welt?sin(2*PI*u)*s:0
        const tack=welt&&min(v,1-v)<.05
        const [x,y,z,shade]=facing(a,.176+.207*v,rise+.002*sin(PI*u)+.0009*lip)
        return [x,y,z,shade*(tack?1.69:.6+.4*sin(PI*u)+.38*lip)]
      })
      pocket(0x1a222d,.16,.003)
      pocket(0x53697b,.098,.0058,true)
      const [px,py,pz]=facing(edge(s,.118),.118,.009)
      g.box(torso,0xa59b80,px,py,pz,.014,.026,.008,0,s*.48)
      g.box(torso,0x20242e,px,py-.019,pz+.004,.011,.027,.005,0,s*.48)
    }
    // A single gathered hood sweeps from the clavicles around the back,
    // with a folded rim, a shadowed lining and two independent drawcords.
    function hood(u,v){
      const a=(.18+1.64*u)*PI,c=cos(a),s=sin(a),back=(1-c)*.5
      const drape=sin(PI*v)
      const pull=1-smoothstep(min(u,1-u),0,.12)
      // The cord pinches the opening at the eyelets. The weight of the
      // doubled cloth settles in two diagonal folds over the shoulders.
      const pinch=pull*Math.exp(-(((v-.44)/.146)**2))
      const fold=.0091*crease((v-.242-.136*sin(2*a)-.092*s)/.101)
        +.0077*crease((v-.67+.113*sin(3*a+v))/.084)
      const F=.006*sin(7*a+v*2)+.0036*cos(11*a+5*v)+fold-.01*pinch
      const w=lerp(.117,.105,v)+(.053+F+.005*s)*drape
      const d=lerp(.146,.111,v)+(.048+F)*drape
      const low=.494-.111*back**3+.009*cos(3*a)-.01*s
      const high=.558+.085*back+.011*sin(a*3)-.008*s
      const shade=max(.28,.73+.28*v+F*24)*(.57+.43*drape)*(1-.24*pinch)
      return [s*w,lerp(low,high,v)+.003*drape*cos(2*a+5*v),c*d+.023-.03*back,shade]
    }
    clothPanel(g,torso,jacket,60,24,hood,7)
    g.patch(torso,0x233b42,60,5,(u,v)=>{
      const [x,y,z]=hood(u,1)
      return [x*(1-v*.4),y-.071*v,z*(1-v*.36),.84-.51*v]
    },7)
    for(const r of [.876,.947])g.patch(torso,r>.9?0x608687:0x27474c,60,4,(u,v)=>{
      const [x,y,z,shade]=hood(u,r+v*.042),turn=1.015+.007*sin(v*PI)
      return [x*turn,y,z*turn,shade*(.61+.44*sin(v*PI))]
    },6)
    // Give the pouch a separate face. Its centre can stand off the fleece,
    // but the top, the side openings and the hem are pressed nearly flat.
    const pouch=[[-.025,.116,.002],[.022,.118,.009],[.071,.111,.01],
      [.101,.077,.007],[.167,.05,.001]]
    clothPanel(g,torso,0x395e65,18,21,(u,v)=>{
      const y=lerp(-.025,.167,v),f=2*u-1
      const [w,loft]=section(pouch,y)
      const a=Math.asin(w*f/(section(shirt,y)[0]*width))
      const p=surface(a,y)
      const lip=crease((v-.909)/.068)
      p[2]+=.0038+loft*(1-f*f)+.002*lip
      p[3]*=(.87+.17*sin(PI*v)+.21*lip)*(1-.31*f**4)
      return p
    },7)
    for(const s of both){
      const rim=s===1?0:1
      g.cord(torso,0x365962,Array.from({length:10},(_,i)=>hood(rim,i/9).slice(0,3)),.0065)
      const [cx,cy,cz]=hood(rim,.44)
      g.shape(torso,new T.TorusGeometry(.007,.002,5,18),0x98958b,cx,cy,cz+.003,1,1,1)
      const h=.286+.028*s,end=s*.062+.004
      g.cord(torso,0x202c31,[[cx,cy,cz+.008],[s*.066,.464,.161],[s*.058,.368,.165],[end,h,.151]],.0039)
      g.bar(torso,0xb5ae99,[end,h,.151],[end+.001,h-.022,.15],.0038)
      strip([[s*.093,.526],[s*.079,.467],[s*.055,.405],[0,.345]],.0052,gold,.014,.002)
      strip([[s*.05,.167],[s*.077,.101],[s*.111,.071]],.013,0x29494f,.0083)
      strip([[s*.05,.167],[s*.077,.101],[s*.111,.071]],.002,0x608285,.0104)
    }
    strip([[-.05,.167],[.05,.167]],.006,0x32555b,.007)
    g.oval(torso,gold,0,.336,front(0,.336,.021),.018,.018,.004)
    g.oval(torso,0x88652d,0,.336,front(0,.336,.025),.012,.012,.002)
  }else if(id===4){
    // Contrasting side panels, double piping and a stitched collegiate number.
    for(const s of both){
      g.patch(torso,0x532a35,15,55,(u,v)=>{
        const a=1.55*s+(u-.5)*1.28
        const [x,y,z,b]=surface(a,lerp(-.035,.414,v))
        return [x*1.016,y,z*1.028,b]
      })
      strip([[s*.075,.538],[s*.04,.496],[0,.46]],.029,0x4d2532,.005)
      strip([[s*.075,.538],[s*.04,.496],[0,.46]],.012,trim,.007)
      strip([[s*.101,.545],[s*.137,.524],[s*.17,.489]],.018,0x532a35)
      strip([[s*.101,.545],[s*.137,.524],[s*.17,.489]],.006,trim,.008)
      const seam=[[s*.143,.39],[s*.127,.227],[s*.139,.097],[s*.148,-.018]]
      strip(seam,.006,0xb3716b,.006)
      strip(seam,.002,0xcc9284,.007)
    }
    // A shield patch sits on the chest, following the panel's curvature.
    // Both its piping and the embroidered star deform with the shoulder.
    for(const [r,color,h] of [[1,0x401e2d,.004],[.92,trim,.005],[.8,0x492638,.006]]){
      g.patch(torso,color,14,10,(u,v)=>{
        const f=u*2-1,x=.089+r*.029*f*(1-.22*(1-v)**4)
        const y=.427+r*(.026*(v*2-1)-.01*(1-f*f)*(1-v)**2+.002*f*f*v)
        return [x,y,front(x,y,h),.92+.13*cos(f*PI)]
      },6)
    }
    g.patch(torso,0xe8ba69,10,3,(u,v)=>{
      const a=PI*.5-u*PI*2,r=(Math.round(10*u)%2?.007:.017)*(.01+.99*v)
      const x=.089+r*cos(a),y=.428+r*sin(a)
      return [x,y,front(x,y,.008),1-.27*v]
    },6)
    for(const [color,w,h] of [[0x522030,.025,.004],[trim,.017,.007]]){
      strip([[-.038,.382],[.036,.382]],w,color,h)
      strip([[.03,.385],[-.02,.258]],w*1.22,color,h)
    }
    g.patch(torso,0x462636,56,3,(u,v)=>{
      const [x,y,z]=surface(u*PI*2,lerp(-.063,-.055,v))
      return [x*1.028,y,z*1.026]
    },6)
    for(const s of both){
      strip([[s*.084,.172],[s*.135,.225]],.008,0x672735,.006)
      strip([[s*.084,.172],[s*.135,.225]],.002,0x401e26,.007)
    }
  }else{
    g.oval(torso,trim,0,.325,-.147,.17,.235,.098)
    strip([[0,-.062],[0,.523]],.016,ink)
    for(const s of both){
      strip([[s*.129,.534],[s*.115,.433],[s*.134,.257],[s*.161,.143]],.037,trim,.008,.004)
      strip([[s*.129,.534],[s*.115,.433],[s*.134,.257],[s*.161,.143]],.004,0x566573,.013)
      strip([[s*.108,.184],[s*.08,.063]],.009,0x253549)
    }
    strip([[.029,.404],[.081,.396]],.014,ink)
    strip([[.034,.404],[.052,.401]],.007,0xf9979c,.006)
  }
}

// Insert narrow columns directly into the garment grid along its outer seam.
// Both edges bend with exactly the same triangles; no floating trim on folds.
function stitchedPanel(g,bone,color,side,rows,sample,kind){
  // The two-piece bomber sleeve curves around the outside of the elbow.
  // Reuse the five seam columns for two rows of thread and the hollow fold
  // between them. Keep the full panel width on both sides of that curve.
  const bomber=g.style.id==='yeoul'&&kind===8
  const seam=bomber?[-.106,-.056,0,.053,.105]:[-.092,-.045,.006,.037,.091]
  const shade=bomber?[.79,1.57,.46,1.3,.86]:[1,.62,.7,1.23,1]
  const height=bomber?[0,.0012,-.0016,.001,0]:[0,-.0012,-.0009,.0008,0]
  clothPanel(g,bone,color,32,rows,(u,v)=>{
    const col=Math.round(32*(side===1?u:1-u)),i=col-(bomber?17:20)
    const atSeam=i>=0&&i<5
    let angle=atSeam?3*PI/7+seam[i]+.042*cos(v*5):(col-(i>4?4:0))*PI/14-PI
    let strength=1
    if(bomber){
      const centre=3*PI/14
      if(atSeam)angle=centre+seam[i]
      const curve=.31*Math.exp(-(((v-.436)/.14)**2))-.24*Math.exp(-(((v-.706)/.102)**2))
        -.19*Math.exp(-(((v-.173)/.124)**2))
      angle+=curve*(1-smoothstep(abs(angle-centre),.11,1.27))
      strength=smoothstep(v,.074,.126)*(1-smoothstep(v,.846,.916))
    }
    const p=sample(angle*side,v,atSeam?height[i]*strength:0)
    if(atSeam){
      const thread=bomber&&(i===1||i===3)?1+.128*cos(PI*v*rows):1
      p[3]*=lerp(1,shade[i]*thread,strength)
    }else if(bomber&&i>4)p[3]*=1-.14*strength*(1-smoothstep(angle,1.61,2.68))
    return p
  },kind)
}

function trousers(g,thigh,shin,torso,id){
  const fit=[1,.9,.96,1.06,.96][id],s=Math.sign(thigh.position.x)
  const joggers=id===3,jeans=id===4
  const bottom=joggers?-.748:-.773
  const cut=[[bottom,joggers?.055:.075,joggers?.064:.089],[-.724,joggers?.057:.074,joggers?.066:.087],
    [-.703,.078,.087],[-.679,.079,.089],[-.625,.071,.082,-.008],
    [-.539,.076,.086,-.008],[-.456,.077,.089,.007],[-.414,.077,.091,.006],
    [-.357,.081,.093],[-.191,.087,.106],[-.109,.084,.101],
    [-.074,.081,.094],[-.044,.077,.084],[0,.065,.071]]
  function leg(a,y,extra=0){
    const [w,d,off]=section(cut,y)
    const side=sin(a)*s,front=cos(a)
    // The cloth spanning the patella is taut. Excess cloth sits in a
    // pair of crossing folds behind it, tapering away at the side seam.
    const rise=sin(a*3+s)*.01
    const back=max(0,-front),cap=max(0,front)**2*Math.exp(-(((y+.425)/.057)**2))
    const knee=.005*crease((y+.352-.055*side+rise)/.021)
      +.008*crease((y+.406+.044*side+.013*s*front)/.016)
      +.007*crease((y+.464-.041*side+.01*sin(3*a))/.017)
      -.004*back*crease((y+.431+.011*side)/.013)
    const stack=.009*crease((y+.684+.012*sin(3*a)+.021*side)/.014)
      +.007*crease((y+.647-.027*side+rise)/.017)
      +.004*crease((y+.584+.045*side+.028*front)/.021)
    const free=smoothstep(y,bottom+.015,bottom+.063)*(1-smoothstep(y,-.255,-.104))
    const outside=max(0,side)**5
    const bias=.005*crease((y+.243+.056*side)/.022)
      +.004*crease((y+.185-.055*side+.009*s)/.013)*max(front,0)
    const seam=outside*.0018*sin(76*y+2*s)*cos(a*3+1.3*s)
    const ripple=(knee*(.8+.4*back-.45*max(0,front))+.83*stack+bias+seam
      +.0025*cos(6*a+8*y)+.0018*sin(11*a+11*y))*free
    // Lock the waistband to the shirt. Gradually hand the fabric back to
    // the thigh below the hem, even at full stride.
    const hip=y>-.34
    // Keep the shin's influence at zero before ownership transfers to the
    // pelvis. A flatter centre distributes compression behind the joint.
    const halfBend=.081+.016*back
    const bend=clamp(.5-(y+.425+.012*back)/(2*halfBend),0,1)
    const weight=smoothstep(bend,0,1)+3.1*back*(bend*(1-bend))**2*(1-2*bend)
    const k=hip?smoothstep(y,id===1?-.34:-.315,id===1?-.194:-.108):weight
    const occlusion=(1-.48*max(0,-side)**2*smoothstep(y,-.57,-.11))*(1-.48*smoothstep(y,-.18,-.078))
    const wash=jeans?.19*max(0,front)*smoothstep(y,-.62,-.42)+.13*cap+.054*outside:0
    // Use the existing folds to place wear: pale whiskers on denim, a
    // pressed front on work trousers, soft stacking above the jogger cuff.
    let wear=0
    if(jeans){
      wear=(27*bias*max(front,0)+.073*outside+7*knee)*free
    }else if(id===0){
      wear=.135*crease((side+.063*sin(8*y+s))/.213)*max(front,0)*(1-.78*cap)*free
    }else if(joggers){
      wear=(11*stack+.095*outside)*free-.26*Math.exp(-(((y+.698)/.014)**2))
    }
    const shade=max(.25,.88+wash+ripple*28-.16*back*Math.exp(-(((y+.43)/.043)**2))+wear)
    return [(w*fit+ripple+extra)*sin(a),y,(d*fit+ripple+extra)*front+off+.006*cap,
      shade*occlusion,hip?torso:shin,k]
  }
  stitchedPanel(g,thigh,g.style.pants,s,86,(a,v,lift)=>leg(a,lerp(bottom,0,v),lift),jeans?5:joggers?7:id===0?8:1)
  const trim=(color,y,h,offset,kind)=>g.patch(thigh,color,28,4,(u,v)=>leg((u*2-1)*PI,y+h*v,offset),kind)
  trim(joggers?0x242429:g.style.pants,bottom,joggers?.041:.024,.0019,joggers?6:1)
  trim(jeans?0x796550:0x212126,bottom+.016,.002,.0028,1)
}

function sleeve(g,upper,fore,torso,s,id){
  const fit=[1,.84,.94,1.075,.92][id],color=id===2||id===3?g.style.trim:g.style.jacket
  const shell=id===0||id===3
  const tailored=shell||id===4
  const cuff=[0x393431,0x442c37,g.style.trim,0x222935,0x552934][id]
  const cut=[[-.561,.039,.041],[-.549,.042,.043],[-.512,.043,.046],[-.496,.054,.055],
    [-.468,.063,.067],[-.404,.066,.072],[-.358,.071,.075],[-.302,.076,.078],
    [-.248,.071,.077],[-.131,.077,.081],[-.064,.078,.085],[-.023,.075,.084],
    [.001,.068,.077],[.018,.06,.069],[.032,.05,.057],[.047,.034,.039],[.059,.016,.023],[.066,.001,.002]]
  function surface(u,y,offset){
    const a=(u*2-1)*PI,[w,d]=section(cut,y)
    const cap=smoothstep(y,-.042,.069)
    const side=sin(a)*s,face=cos(a)
    // Carrying arm: a compressed crook, a rounded outside elbow and
    // ridges meeting the seam on the forearm. Keep the cuff close-fitting.
    const inside=max(0,face),outside=max(0,-face)
    const fold=Math.exp(-(((y+.298)/.061)**2))
    const slack=smoothstep(y,-.512,-.472)*(1-smoothstep(y,-.049,.022))
    const crook=inside*(s>0?1:.59)
    const elbow=.008*crease((y+.31+.048*side+.011*sin(3*a))/.015)
      +.007*crease((y+.256-.041*side+.01*s*face)/.015)
      +.007*crease((y+.359-.034*side-.012*face)/.015)
    const gathers=.008*crease((y+.475+.017*side+.011*cos(a*3))/.013)
      +.006*crease((y+.416-.039*side+.011*sin(a*3))/.017)
      +.005*crease((y+.159+.057*side+.024*cos(a*2))/.018)
    const shoulder=(.006*crease((y+.099+.071*side+.01*s*face)/.014)
      +.004*crease((y+.07-.045*face+.031*side)/.013))*(1-.7*max(0,side))
    const seam=y+.026+.012*face-.018*side
    const welt=.0022*crease(seam/.008)
    let ripples=.0021*cos(8*a+16*y)+.78*(elbow*(.8+.47*crook-.48*outside)+gathers+shoulder)
    let contour=0,contact=1
    if(tailored){
      // The top sleeve is cut flatter than the underside. The seam stays
      // taut while fullness rolls forward over the biceps and inner elbow.
      const wrist=1-smoothstep(y,-.477,-.372)
      const twist=8*a+14*y+.67*s*sin(4*a+5*y)
      const flutes=(.0053*cos(twist)+.0027*sin(5*a-18*y))*(.29+.71*wrist)
      const cutIn=(.003+.0031*face**2+.0015*side)*(1-.67*fold)
      contour=slack*(.002*cos(3*a-.8*s)-cutIn*(shell?1:.71))
      const yoke=crease((y+.078+.044*side+.034*face+.014*s)/.013)
      const fan=crease((y+.17-.071*side+.024*s*face)/.014)
      const turn=crease((y+.393-.058*side+.017*s*face)/.012)
      // Pulls end on the seam; the carried prop compresses the front of
      // the sleeve more than the swinging arm. Keep the lining off the bend.
      const free=.44+.56*inside+.2*side
      const flex=elbow*(.65+.58*crook-.4*outside)
      if(id===3){
        // The hand holding the microphone takes up slack at a different
        // angle from the loose arm. Break the folds at the inside elbow.
        const pull=.0062*crease((y+.208+.082*side+.017*s*face)/.014)*(1-.58*inside)
        const bunch=.0057*crease((y+.45+.031*side-.019*s*face)/.012)*(.32+.68*inside)
        ripples=flutes+.69*gathers+.78*shoulder+flex+free*(.0083*fan+.007*turn+.006*yoke)+pull+bunch
      }else if(id===0){
        ripples=.71*flutes+.71*gathers+.77*shoulder+.92*flex+free*(.008*fan+.0047*turn)
          +.0048*crease((y+.236+.088*side-.02*s*face)/.012)*max(0,side)
      }else{
        // Jersey stretches under the sewn stripes and pools lower down.
        const band=Math.exp(-(((y+.131)/.023)**2))
        ripples=(.78*flutes+.71*gathers+.5*shoulder+.78*flex
          +.0064*crease((y+.425+.079*side-.012*face)/.022)*free)*(1-.57*band)
        contact*=1-.17*band
      }
      if(shell&&s<0){
        const patch=smoothstep(side,.43,.73)*inside**.4*Math.exp(-(((y+.112)/.042)**4))
        ripples*=1-.72*patch
        contact*=1-.19*patch
      }
      contact*=(1-.29*Math.exp(-(((y+.499-.006*side)/.011)**2)))
        *(1-.17*Math.exp(-(((seam+.012)/.01)**2)))
    }
    const r=slack*ripples+welt
    const pad=fold*(s>0?.009:.005)
    const x=s*(.024*smoothstep(y,-.55,-.42)-.058*cap)+sin(a)*(w*fit+r+contour+offset+.44*pad)
    const z=face*(d*fit+r+contour+offset+pad*(outside-1.55*inside))
    const bi=y<-.16?fore:torso
    // Broaden the flexor side of the bend to avoid the inner faces
    // rolling over one another when a prop is raised to the mouth.
    const halfBend=.083+.054*inside
    const bend=clamp(.5-(y+.298)/(2*halfBend),0,1)
    const blend=y<-.16?smoothstep(bend,0,1)+3.5*inside*(bend*(1-bend))**2*(1-2*bend)
      :smoothstep(y,-.105,.032)*(.91-.09*side)
    const relief=shell?39:id===4?32:27
    const shade=max(.24,.91+relief*r)*(1-.46*fold*crook)*(1-.44*max(0,-side))*contact
      *(1-.25*Math.exp(-(((seam-.009)/.007)**2)))*(1-.19*Math.exp(-(((y+.506)/.008)**2)))
    return [x,y,z,shade,bi,blend]
  }
  const panel=(color,start,end,offset,rows,kind=1)=>g.patch(upper,color,28,rows,(u,v)=>surface(u,lerp(start,end,v),offset),kind)
  stitchedPanel(g,upper,color,s,84,(a,v,lift)=>surface(.5+a/(2*PI),lerp(-.561,.066,v),lift),id===3?8:shell?4:id===4?7:1)
  // The ribbing pinches just behind the wrist and turns into the sleeve.
  // Use the sleeve's weights on both lips, including the recessed lining.
  const ribs=[[-.561,.0017,.69],[-.559,.0028,1.06],[-.556,.0024,.93],
    [-.554,.0013,.66],[-.551,.0018,1],[-.54,.0012,.96],[-.514,.0016,.88],[-.509,.0017,.69]]
  g.patch(upper,cuff,28,7,(u,v)=>{
    const [y,lift,shade]=ribs[Math.round(v*7)]
    const p=surface(u,y,lift)
    p[3]*=shade
    return p
  },6)
  g.patch(upper,cuff,28,3,(u,v)=>{
    const p=surface(u,-.561+(1-v)**2*.012,lerp(-.026,.0017,v))
    p[3]*=.27+.42*v
    return p
  },6)
  if(id===3){
    g.patch(upper,0x586c7d,28,2,(u,v)=>{
      const p=surface(u,-.518+.006*v,.0023+.0008*sin(PI*v))
      p[3]*=(.43+.6*sin(PI*v))*(1+.18*cos(28*PI*u))
      return p
    },6)
  }else panel(color,-.516,-.512,.0021,2)
  if(id===4){
    for(let i=0;i<2;i++){
      panel(g.style.trim,-.144+.016*i,-.135+.016*i,.0027,3)
      panel(g.style.trim,-.553+.01*i,-.548+.01*i,.0024,2)
    }
  }
  if(shell){
    if(s===-1){
      const label=(c,base,h,w,z)=>g.patch(upper,c,9,7,(u,v)=>{
        const a=-1.01+(u-.5)*w
        const p=surface(.5+a/(2*PI),base+h*v,z)
        if(id===3)p[3]*=.73+.42*sin(u*PI)*sin(v*PI)
        return p
      },id===3?8:1)
      label(0x232a2d,-.142,.058,.85,.004)
      label(id===0?0xdda66d:0x9aa5a6,-.119,.009,.56,.0058)
      label(0x7c8284,-.129,.003,.43,.0058)
      if(id===3)label(0xc9a26b,-.104,.004,.21,.0058)
    }
  }
}

// Knuckle flexion, first joint flexion and lateral closure in radians.
// The little finger curls more than the index. The thumb opposes them.
const restingDigits=[
  [.355,.565,-.164],[.31,.54,-.054],[.255,.485,.024],[.19,.405,.137],[.115,.065,.258]
]
function makeHand(g,wrist,s,id){
  const {skin}=g.style
  const held=s===1?prop(g,wrist,id):null
  const fingers=held?null:[]
  const nail=new T.Color(skin).lerp(new T.Color(0xe3a296),.41)
  const small=id===1||id===4
  const fit=small?.932:id===3?1.018:1
  const bell=x=>Math.exp(-x*x)
  // With the right palm facing +Z and its fingers pointing down, the
  // thumb belongs on -X. Reverse U as well to preserve outward normals.
  function handPatch(bone,color,cols,rows,sample){
    g.patch(bone,color,cols,rows,held?sample:(u,v)=>{
      const p=sample(1-u,v)
      p[0]=-p[0]
      return p
    },0)
  }
  // Each path has six intervals. Pin the knuckles to rings 8 and 16
  // rather than spacing the folds evenly along a smoothed cylinder.
  const radii=[1.16,1.13,1.07,1.04,1,.99,1.02,1.05,1.11,1.05,.994,.953,
    .937,.919,.922,.956,1.003,.928,.893,.904,.906,.869,.756,.551,.018]
  function finger(bone,points,size,axis,thumb=false){
    // The free hand opens for a greeting. The same rings flex at the
    // knuckle and first joint while walking, with the nail riding the tip.
    // Leave all vertices wrapped around props bound to their original grip.
    const curve=points.map(p=>new T.Vector3(...p))
    let proximal=bone,middle
    if(!held){
      const root=points[0],hinge=points[2]
      proximal=g.bone(wrist,-root[0],root[1],root[2])
      middle=g.bone(proximal,root[0]-hinge[0],hinge[1]-root[1],hinge[2]-root[2])
      const [bend,fold,close]=restingDigits[fingers.length]
      fingers.push({proximal,middle,bend,fold,close})
      for(const p of curve){p.x-=root[0];p.y-=root[1];p.z-=root[2]}
    }
    const path=new T.CatmullRomCurve3(curve)
    const guide=new T.Vector3(...axis)
    const frames=path.getPoints(24).map((point,i)=>{
      const tangent=path.getTangent(i/24)
      const back=guide.clone().cross(tangent).normalize()
      const side=tangent.clone().cross(back)
      return {point,tangent,back,side}
    })
    function sample(i,a,nailLift=0){
      const {point,tangent,back,side}=frames[i]
      const c=cos(a),l=sin(a),dorsal=max(c,0),pad=max(-c,0)
      const joint=(thumb?.38:1)*bell((i-8)/1.42)+.72*bell((i-16)/1.29)
      const groove=((i===7||i===9)&&!thumb?1:i===15||i===17?.77:0)
      const fold=groove*(.44+.56*c*c)
      // The fleshy side broadens at the fingertip. The nail bed is
      // flatter, with a small raised ridge at each flexion crease.
      const tip=smoothstep(i,16,21),r=size*radii[i]
      const thick=c>0?.86+.11*joint-.072*tip:.79+.12*tip-.12*joint
      const x=l*(r*(1-.023*fold)+nailLift)
      const z=c*(r*thick*(1+.17*l*l)-.00039*fold+nailLift)
      const t=.0007*joint*(l*l-.36)+.00055*dorsal*tip
      const shade=(.68+.31*dorsal+.135*pad+.047*joint-.18*fold-.06*pad*groove)
        *(.69+.31*smoothstep(i,0,5))*(1-.105*l*l)
      const p=[point.x+x*side.x+z*back.x+t*tangent.x,
        point.y+x*side.y+z*back.y+t*tangent.y,
        point.z+x*side.z+z*back.z+t*tangent.z,shade]
      if(!held){
        if(i<5)p.push(wrist,1-smoothstep(i,0,5))
        else p.push(middle,smoothstep(i,6,11))
      }
      return p
    }
    handPatch(proximal,skin,12,24,(u,v)=>sample(Math.round(v*24),(2*u-1)*PI))
    handPatch(proximal,nail,8,6,(u,v)=>{
      const j=Math.round(v*6),edge=2*u-1
      const width=[.39,.601,.675,.694,.69,.64,.43][j]
      const p=sample(17+j,width*edge,.00044+.00036*sin(v*PI)*(1-edge**2))
      p[3]=.94+.082*sin(PI*v)-.19*edge**2+(j===0?-.14:j===6?.22:0)
      return p
    })
  }
  // The radius and ulna narrow just outside the cuff. Sculpt the thumb
  // pad and the little-finger edge into the palm, keeping +Z palmar.
  const palm=held?[[-.104,.008,.006,-.017],[-.096,.024,.013,-.016],[-.076,.034,.017,-.016],
    [-.057,.035,.019,-.014],[-.038,.034,.021,-.009],[-.022,.031,.022,-.003],
    [-.01,.029,.021],[.003,.029,.022],[.026,.031,.024]]
    :[[-.085,.007,.004],[-.081,.026,.011],[-.074,.036,.015],[-.062,.039,.016],
      [-.047,.037,.017],[-.031,.034,.019],[-.016,.03,.021],[-.006,.029,.02],
      [.005,.03,.022],[.026,.032,.024]]
  handPatch(wrist,skin,32,30,(u,v)=>{
    const y=lerp(palm[0][0],.026,v),a=u*2*PI,l=sin(a),c=cos(a)
    const [w,d,z]=section(palm,y)
    const bend=held?1-smoothstep(y,-.061,-.01):0
    const knuckle=bell((y+.072)/.013),base=bell((y+.044)/.024)
    const x=l*w+.007*bend+(held?0:.006*max(l,0)**3*base)
    const front=max(c,0),back=max(-c,0)
    const thenar=.0075*bell((x-.019)/.016)*bell((y+.041-.45*x)/.024)
    const edge=.0042*bell((x+.023)/.012)*base
    const hollow=.0037*bell((x+.003)/.013)*bell((y+.054)/.018)
    const fold=front*(bell((y+.064+.17*x-3*x*x)/.0027)
      +.83*bell((y+.051-.28*x-5*x*x)/.0025)+.72*bell((y+.017+.09*x)/.002))
    const tendon=back*back*cos(347*x+PI+4*y)*(.55*base+knuckle)
    const arch=held?0:.007*max(-l,0)**2*(1-smoothstep(y,-.076,-.044))
    const depth=z+d*c*(1+.28*l*l)+front*(thenar+edge-hollow)
      -.0009*fold-.0011*tendon-.0013*knuckle*back
    const shade=(.93+.05*base-.19*fold+.061*tendon-.19*front*bend-.1*front*hollow/.0037)
      *(.65+.35*(1-smoothstep(y,-.023,.001)))
    return [x*fit,y+arch,depth*fit,shade,held,bend]
  })
  if(held){
    const board=id===4,cards=id===1
    const depth=id===2?.02095:cards?.0196:board?.0218:id===3?.0262:.026
    // The metacarpal heads and finger roots roll with the prop. Blend
    // the back of the fist into the wrist even when the mic tips up.
    g.patch(held,skin,20,13,(u,v)=>{
      const a=2*PI*u,c=cos(a),l=sin(a),arc=sin(PI*v)**.43
      const h=lerp(-.041,.042,v),bone=cos(8*PI*(v-.146))
      const x=.007+.03*fit*l*arc
      const z=-depth-.001+arc*(.014*c+.009*max(0,l)**2-.0012*bone*max(-c,0))
      return [x,h,z,(.84+.09*arc-.22*max(c,0)+.046*bone)*(.78+.22*arc)]
    },0)
    for(let k=0;k<4;k++){
      const h=[.0277,.0079,-.0108,-.02865][k]
      const r=[.00933,.00966,.00904,.00812][k]*fit
      const span=[.98,1.09,.957,.799][k]
      const rise=[.0043,.0018,-.0004,-.0017][k]
      const fall=[.0039,.0022,.0007,-.0019][k]
      const d=depth-[0,-.00015,.00048,.00178][k]
      if(board||cards){
        const reach=(board?.044:.028)*span,side=board?.02:.023
        finger(held,[[.01,h-rise,-.025],[side-.002,h,-.012],
          [side,h+rise,.007],[side*.55,h+rise,d-.001],
          [-reach*.28,h,d],[-reach*.79,h-fall*.7,d-.0003],
          [-reach,h-fall,d-.0019]],r,[0,1,0])
      }else{
        // Bend the proximal joint around the barrel. Each fingertip
        // reaches a different distance around its far side.
        const grip=d*span
        finger(held,[[.013,h-rise,-d-.003],[d+.001,h,-d*.55],
          [d+.0015,h+rise,d*.55],[d*.58,h+.76*rise,d*.917],
          [d*(.64-.864*span),h+.16*rise,d],
          [-grip*.705,h-.61*fall,d*(1.55-.88*span)],
          [-grip*.965,h-fall,d*(1.66-1.345*span)]],r,[0,1,0])
      }
    }
    if(board){
      finger(held,[[-.006,0,-.03],[-.019,.01,-.027],[-.032,.018,-.02],
        [-.039,.026,-.019],[-.046,.035,-.018],[-.055,.041,-.018],
        [-.063,.044,-.017]],.0115,[0,-1,0],true)
    }else if(cards){
      finger(held,[[-.012,-.006,-.031],[-.021,.006,-.027],[-.021,.021,-.021],
        [-.016,.03,-.019],[-.01,.039,-.018],[-.003,.046,-.018],
        [.004,.051,-.017]],.0115,[0,1,0],true)
    }else{
      // The thumb crosses the side of the index finger at an angle.
      // Leave a visible web and keep its nail facing away from the shaft.
      const r=depth+.00155
      finger(held,[[-.011,-.008,-depth-.006],[-r*.78,.001,-depth+.005],
        [-r,.011,-.003],[-r*.995,.023,depth*.66],
        [-r*.616,.0288,depth+.009],[-.006,.027,depth+.0153],
        [.005,.0227,depth+.016]],.0114,[0,-1,0],true)
    }
  }else{
    // Bind the open fan from little finger to index, then the thumb.
    for(let k=0;k<4;k++){
      const x=(k-1.5)*.018,spread=[-.013,-.005,.002,.013][k]
      const base=[-.066,-.071,-.073,-.07][k]
      const length=[.058,.073,.079,.07][k]*fit
      const curl=[.022,.017,.012,.008][k]
      const path=[[0,0],[.23,.035],[.458,.128],[.601,.29],[.733,.477],[.885,.75],[1,1]]
      finger(wrist,path.map(([v,bend])=>[
        (x+spread*v*(1.17-.17*v))*fit,base-length*v,
        .001+curl*bend+.002*abs(k-1.7)*(1-v)
      ]),[.00787,.00862,.0092,.00896][k]*fit,[1,0,0])
    }
    finger(wrist,[[.016,-.026,.005],[.03,-.038,.01],[.042,-.049,.014],
      [.051,-.058,.017],[.059,-.069,.021],[.063,-.08,.025],
      [.064,-.09,.028]].map(p=>p.map(a=>a*fit)),.01165*fit,[.4,.67,.7],true)
    if(id===0||id===2||id===4){
      g.profile(wrist,ink,[[-.013,.034,.027],[.007,.034,.028]],20)
      g.box(wrist,0x3b424a,0,-.004,-.028,.034,.032,.008)
      g.box(wrist,0x0a181e,0,-.004,-.033,.03,.027,.002)
    }
  }
  return {held,fingers}
}

function sneakers(g,foot,id){
  const upper=[0x564c46,0x462433,0x48545d,0x717782,0xc2bab0][id]
  const toe=[0x37312e,0x321e26,0x27323e,0x444b59,0x847c72][id]
  const accent=[0xa97850,0x794338,0xc16772,0x233650,0x9b3342][id]
  const lace=[0xbfa588,0x815755,0xb3b4ac,0xe2dccc,0xf3ebd7][id]
  const sole=id===1?0x2c2125:id===4?0x976748:0x292932
  const mid=[0xad9b85,0x4a3632,0xb6b7b1,0xded9cf,0xede0c9][id]
  // Rows 0–2 are the contact surface sampled by soleHeight. Sculpt the
  // arch, flared heel, raised toe guard and padded collar above that hull.
  const rows=[[-.102,.002,.004,.043],[-.101,.059,.133,.043],
    [-.096,.066,.141,.043],[-.09,.067,.143,.043],[-.087,.068,.144,.043],
    [-.069,.068,.144,.043],[-.063,.066,.142,.043],[-.061,.063,.139,.043],
    [-.048,.063,.135,.043],[-.035,.062,.128,.042],[-.029,.061,.118,.038],
    [-.019,.06,.107,.032],[-.003,.06,.095,.022],[.015,.059,.084,.012],
    [.033,.058,.075,0],[.046,.057,.066,-.004],[.051,.053,.059,-.005],[.037,.043,.05,-.005]]
  function last(a,i){
    const [y,w,d,center]=rows[i]
    const f=cos(a),front=max(f,0),heel=max(-f,0)
    const arch=max(0,1-9*(f+.08)**2)
    const shape=i<=2?0:i<5?.007*arch+.004*heel**3:
      i<=7?.004*arch+.011*heel**3+.005*front**4:
      i<11?.009*heel**3-(i===8?.002:.009)*front**4:i>13?.008*heel**4-.009*sin(a)**2:0
    const waist=i<=2?0:arch*(i<=6?.004:.007)
    return [(w-waist)*sin(a)*(1+.104*f+.22*f*f),y+front**5*.012+shape,center+d*f]
  }
  function panel(color,lo,hi,fabric=0){
    g.patch(foot,color,32,hi-lo,(u,v)=>{
      const i=Math.round(lerp(lo,hi,v)),a=u*PI*2
      const tread=i===2||i===3?.18*cos(16*a):0
      const shade=(i===17?.36:i===16?1.06:.73+.27*v)+tread
      return [...last(a,i),shade]
    },fabric)
  }
  panel(sole,0,3)
  panel(mid,3,6)
  panel(sole,6,7)
  panel(toe,7,9)
  panel(upper,9,15,id===1?0:1)
  panel(accent,15,17,6)

  // A shared coordinate system keeps the tabs and lacing seated against
  // the curved vamp as the shoe rolls. Height is in metres above the upper.
  function vamp(a,row,height){
    const i=Math.floor(row),f=row-i
    const p=last(a,i),q=last(a,i+1)
    return [lerp(p[0],q[0],f)+height*sin(a)*.62,
      lerp(p[1],q[1],f)+height*.79,lerp(p[2],q[2],f)+height*cos(a)*.61]
  }
  if(id===1){
    // The dress shoes have a leather saddle in place of laces.
    g.patch(foot,toe,12,4,(u,v)=>{
      const a=1.8*(u-.5)
      return [...vamp(a,11.8+.95*v+.45*cos(3*a),.002+.003*sin(PI*v)),.69+.3*sin(PI*v)]
    },0)
    return
  }
  // Padded heel counter and contrasting quarter panels.
  g.patch(foot,toe,12,5,(u,v)=>{
    const a=PI+(u-.5)*(2.55-.9*v)
    const [x,y,z]=last(a,8+Math.round(v*5))
    return [x+.003*sin(a),y,z+.004*cos(a),.67+.28*v]
  },0)
  // The heel wrap sinks into the midsole toward the arch. A woven pull
  // tab runs from the rear stiffener up to the rolled edge of the collar.
  g.patch(foot,sole,10,3,(u,v)=>{
    const a=PI+(u-.5)*2.62
    const p=last(a,4),q=last(a,5),h=.13+v*(.17+.57*sin(PI*u))
    return [lerp(p[0],q[0],h)+.0027*sin(a),lerp(p[1],q[1],h),
      lerp(p[2],q[2],h)+.0027*cos(a),.51+.49*sin(PI*v)]
  },0)
  g.patch(foot,accent,3,4,(u,v)=>{
    const a=PI+.38*(u-.5)
    const [x,y,z]=last(a,12+Math.round(v*4))
    return [x,y,z-.005-.003*sin(PI*v),.74+.26*sin(PI*u)]
  },6)
  for(const s of both){
    g.patch(foot,accent,3,6,(u,v)=>{
      const a=s*(1.03+.92*v+.27*(s===1?u:1-u)+.19*sin(PI*v))
      const [x,y,z]=last(a,8+Math.round(v*6))
      return [x+.0035*sin(a),y,z+.0035*cos(a),.63+.35*sin(u*PI)]
    },4)
  }

  g.patch(foot,toe,6,7,(u,v)=>{
    const bulge=sin(u*PI)
    return [...vamp((u-.5)*.88,10.14+5.2*v,.002+.003*bulge),.64+.36*bulge]
  },6)
  g.patch(foot,accent,4,2,(u,v)=>[...vamp((u-.5)*.56,14.27+.59*v,.006),.82+.18*v],4)
  for(const s of both){
    g.patch(foot,upper,4,5,(u,v)=>{
      const a=s*(.34+.35*(s===1?u:1-u))
      return [...vamp(a,10.29+4.12*v,.003+.002*sin(u*PI)),.53+.54*sin(u*PI)]
    },4)
    for(let k=0;k<4;k++){
      g.patch(foot,id===0?0xbb986c:0xa5a8aa,8,2,(u,v)=>{
        const a=2*PI*u,r=1-.65*v
        const p=vamp(s*.505+.092*r*cos(a),10.75+k+.216*r*sin(a),.005+.0015*sin(v*PI))
        return [...p,v===1?.13:v===0?.48:1.14]
      },3)
    }
  }
  // Six flattened ribbons pass over and under one another. Use just three
  // vertices across each strap to give the weave a rounded, lit centre.
  for(let k=0;k<3;k++)for(const s of both){
    g.patch(foot,lace,2,6,(u,v)=>{
      const edge=2*u-1,arc=sin(v*PI)
      const a=s*.505*(1-2*v)+.02*edge
      const row=10.75+k+v+s*.122*edge
      const over=s===(k%2?1:-1)
      const h=.0054+arc*(over?.007:.0033)-.0013*abs(edge)
      return [...vamp(a,row,h),(.62+.42*arc)*(1-.19*abs(edge))*(over?1:.81)]
    },1)
  }
}

function buildFigure(id){
  const style=roles[id]
  const {pants}=style
  const g=new Figure(style)
  const root=g.bone(null,0,.892,0), torso=g.bone(root,0,0,0)
  const features=face(g,torso,id,style)
  const arms=[],legs=[]
  const width=[1.05,.915,.972,1.032,.913][id]
  g.oval(torso,pants,0,-.054,0,.148,.074,.095)
  outerwear(g,torso,id,width,features.head)
  for(const s of both){
    const thigh=g.bone(root,s*.094,0,0)
    const shin=g.bone(thigh,0,-.425,0)
    const foot=g.bone(shin,0,-.366,0)
    trousers(g,thigh,shin,torso,id)
    sneakers(g,foot,id)
    legs.push({s,thigh,shin,foot})
    const upper=g.bone(torso,s*.178*width,.472,-.001)
    const fore=g.bone(upper,0,-.298,0)
    const wrist=g.bone(fore,0,-.256,0)
    sleeve(g,upper,fore,torso,s,id)
    arms.push({s,upper,fore,wrist,...makeHand(g,wrist,s,id)})
  }
  const mesh=g.finish()
  const group=new T.Group()
  group.name=style.name
  group.scale.setScalar(style.size)
  group.add(mesh)
  // Soft contact at the shoe soles, including on the shadow-free preset.
  const shade=new T.CircleGeometry(.49,24)
  const rgba=[]
  for(let i=0;i<shade.attributes.position.count;i++)rgba.push(.008,.012,.018,i?0:.54)
  shade.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  const shadow=new T.Mesh(shade,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
  shadow.rotation.x=-PI/2
  shadow.position.y=.008
  shadow.scale.x=.78
  group.add(shadow)
  return {group,arms,legs,root,torso,...features}
}

// Closed walks on Gangnam Square and the boulevard. The first performer
// stays within speaking distance of his original spot beside the tactile strip.
const walks=[
  {pace:.79, points:[[22.51,-56.56],[22.66,-57.33],[23.45,-57.76],[24.06,-57.32],[24.02,-56.53]]},
  // Plaza side of the guardrail, then along the open space south of the seats.
  {pace:1.05, points:[[32.6,-37.7],[30.1,-37.8],[29.35,-36.1],[31.8,-33.55],[36.6,-30.55],
    [42,-28.7],[49,-27.7],[55.8,-28.3],[59,-29.87],[59.35,-31.6],[56.8,-32.55],
    [51.1,-32.72],[45.65,-32.2],[40.85,-33]]},
  // Past exit 11, with room to turn between the railings and shopfronts.
  {pace:1.31, points:[[24.65,-110],[24.15,-122],[24.4,-129],[25.7,-130.3],[26.86,-128.6],
    [26.64,-117],[27.1,-103],[26.74,-87],[26.38,-79],[25.35,-77.9],[24.16,-79.45],[24.35,-91]]},
  // Beside the media tower, then around the rear of the plaza.
  {pace:1.21, points:[[30.12,-56.4],[30.24,-53.45],[31.61,-52.47],[32.42,-53.96],[32.97,-57.79],
    [35.22,-59.94],[38.71,-60.98],[43.65,-60.16],[46.3,-61.55],[45.14,-63.26],[37.38,-63.5],
    [33.66,-66.78],[30.74,-68.1],[29.63,-65.8]]},
  // Through the open aisle north of the benches and around the last canopy.
  {pace:1.16, points:[[40.33,-50.6],[45.62,-50.14],[50.93,-48.33],[54.28,-44.51],
    [58.6,-41.34],[61.7,-39.37],[62.52,-36.88],[60.85,-34.71],[57.82,-34.49],
    [55.43,-34.78],[53.75,-37.54],[53.27,-42.57],[50.27,-45.57],[45.21,-45.27],[40.5,-44.17],
    [36.81,-45.96],[35.55,-49.21]]}
]

// Sample once in arc-length order. Progress is measured in metres, independent
// of how many control points are used to fit a particular corner.
function makeRoute(role,id){
  const {points,pace}=walks[id]
  const path=new T.CatmullRomCurve3([[role.x,role.z],...points].map(([x,z])=>new T.Vector3(x,0,z)),true)
  // Keep the length lookup finer than a footfall even where a short turn
  // joins a long straight. Coarse lookup here causes a one-frame speed spike.
  path.arcLengthDivisions=points.length*384
  const length=path.getLength(), count=Math.ceil(length/.08)
  const samples=path.getSpacedPoints(count)
  function sample(distance,out){
    const position=(distance%length)*count/length
    const i=min(count-1,Math.floor(position))
    return out.lerpVectors(samples[i],samples[i+1],position-i)
  }
  return {pace,length,sample}
}

// Local metres per full cycle. The shorter, quicker steps and broad, slow
// ones keep their rhythm even when the group walks together.
const gait=[
  {stride:1.31,phase:.22,entry:.045,width:.084,toe:.14,sway:.033,lean:.096},
  {stride:1.35,phase:.57,width:.065,toe:.09,sway:.028,lean:.033},
  {stride:1.42,phase:.72,width:.068,toe:.065,sway:.026,lean:.067},
  {stride:1.46,phase:.49,entry:.865,width:.08,toe:.104,sway:.031,lean:.075},
  {stride:1.39,phase:.84,entry:.603,width:.065,toe:.065,sway:.022,lean:.053}
]

// Shoulder, elbow, inward turn, prop pitch and tilt at the two ends of
// each gesture. The board and recording rig need a steadier arm.
const carryPose=[
  {rest:[.025,-.45,.12,-.03,-.28],raised:[-.44,-1.32,-.29,.048,.18],swing:.235,clearance:.154},
  {rest:[-.18,-.98,-.22,-.15,-.1],raised:[-.48,-1.41,-.34,-.025,-.17],swing:.13,clearance:.114},
  {rest:[-.56,-.68,.37,-.075,-.056],raised:[-.66,-.91,.29,-.02,.13],swing:.061,clearance:.21},
  // Angle the resting mic past the rolled cuff as the forearm swings back.
  {rest:[-.018,-.74,-.06,.565,-.23],raised:[-.83,-1.82,-.49,-.31,.41],swing:.25,clearance:.187},
  {rest:[-.411,-1.34,-.142,.043,.14],raised:[-.68,-1.5,-.206,.31,-.06],swing:.083,clearance:.114}
]

// Support height for the flared heel and curved toe in sneakers(). Sample
// the actual outsole profile just once, including the toe spring.
const outsole=Array.from({length:17},(_,i)=>{
  const f=cos(i*PI/16),rise=.012*max(f,0)**5
  return [.101-rise,.043+.133*f,.096-rise,.043+.141*f]
})
function soleHeight(c,s){
  let h=.102*c+.043*s+.004*abs(s)
  for(const row of outsole)h=max(h,row[0]*c+row[1]*s,row[2]*c+row[3]*s)
  return h
}

function stridePose(legs,hips,state,style,t){
  const {step,walk,stride}=state,cycle=step/(2*PI)
  const shift=sin(step-.27),rest=sin(t*1.17+.56)
  hips.position.x=lerp(.028*rest,style.sway*shift,walk)
  hips.position.y=lerp(.878+.003*rest,.862-.023*cos(2*step+.12),walk)
  hips.rotation.set(0,lerp(.083*rest,-.094*cos(step-.09),walk),lerp(.022*rest,.038*shift,walk),'YXZ')
  // Compute both ankle paths first. Limit the pelvis height to what both
  // legs can reach, so that the planted shoe never leaves the pavement.
  let ceiling=Infinity
  for(const leg of legs){
    const {s,thigh,shin,foot,target,offset}=leg
    const phase=(cycle+(s<0?.5:0))%1
    const swing=max(0,(phase-.6)/.4),arc=sin(PI*swing)
    const angle=walk*(-.2*(1-smoothstep(phase,0,.116))+.93*smoothstep(phase,.363,.653)
      -1.13*smoothstep(phase,.653,.953))
    const c=cos(angle),b=sin(angle)
    // During stance z cancels forward travel. The point of support rolls
    // from heel to toe before the foot swings through to the next stride.
    const roll=(angle>0?.176:-.09)*(1-c)+.095*b
    const z=stride*(.244-phase+smoothstep(swing,0,1))
    const lift=.067*arc*arc*(1+.45*cos(PI*swing))
    // Roll along the turned-out shoe, keeping the contact point in place.
    leg.toe=s*(style.toe+.092*(1-walk))
    target.set(s*lerp(.131,style.width+.019*arc*arc,walk)+roll*sin(leg.toe),soleHeight(c,b)+lift*walk,
      lerp(s*(style.phase>.5?-.076:.076),z,walk)+roll*cos(leg.toe))
    offset.copy(thigh.position).applyQuaternion(hips.quaternion)
    const reach=-shin.position.y-foot.position.y-.002
    const x=target.x-hips.position.x-offset.x, dz=target.z-offset.z
    ceiling=min(ceiling,target.y-offset.y+Math.sqrt(max(0,reach*reach-x*x-dz*dz)))
    leg.pitch=angle
  }
  // Ease into the reach limit over the last 18 mm before heel strike.
  const ease=.018,margin=max(0,ease-abs(ceiling-hips.position.y))
  hips.position.y=min(hips.position.y,ceiling)-margin*margin/(4*ease)
  // Solve in the pelvis frame, then undo the leg rotations at the ankle.
  // This leaves the sole level under the changing hip roll and turn.
  for(const {thigh,shin,foot,target,pitch,toe,inverse} of legs){
    inverse.copy(hips.quaternion).invert()
    const {x,y,z}=target.sub(hips.position).applyQuaternion(inverse).sub(thigh.position)
    const a=-shin.position.y,b=-foot.position.y
    const knee=Math.acos(clamp((x*x+y*y+z*z-a*a-b*b)/(2*a*b),-1,1))
    const hip=atan2(-z,hypot(x,y))-atan2(b*sin(knee),a+b*cos(knee))
    thigh.rotation.set(hip,0,atan2(x,-y),'ZXY')
    shin.rotation.x=knee
    inverse.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert()
    foot.rotation.set(pitch,toe,0,'YXZ')
    foot.quaternion.premultiply(inverse)
  }
}

function beat(t,start,end,ease=.36){
  return smoothstep(t,start,start+ease)*(1-smoothstep(t,end-ease,end))
}

function bearing(actor,other,yaw,limit=.66){
  const x=other.x-actor.x,z=other.z-actor.z
  const delta=atan2(x,z)-yaw
  return clamp(atan2(sin(delta),cos(delta)),-limit,limit)*(1-smoothstep(hypot(x,z),2.8,4))
}

// Manbok and Yeoul are already exchanging a look as they leave the stairs.
// Danbi looks up from the board to catch Yeoul's eye a moment later. Sample
// this same movement at three offsets for the eyes, head and shoulder line.
function arrivalLook(id,t,friend,danbi){
  if(id===0){
    return friend*(.85*beat(t,-.8,1.49,.55)+.94*beat(t,3.21,5.52,.56))
      -.42*beat(t,1.61,2.89,.45)-.51*beat(t,5.88,7.36,.5)
  }
  if(id===3){
    return friend*(.94*beat(t,-.74,1.63,.58)+.91*beat(t,3.68,5.66,.54))
      +danbi*(.96*beat(t,1.77,3.46,.54)+.86*beat(t,5.94,7.86,.54))
  }
  return friend*(.96*beat(t,1.04,3.24,.56)+.76*beat(t,4.51,5.56,.45)+.94*beat(t,6.1,8.07,.59))
    +.24*beat(t,5.52,6.18,.29)
}

// During the walk the performer can acknowledge the camera without changing
// the route. The elbow leads the palm. Keep the elbow outside the jacket,
// even on the inward part of the wave. The prop hand never lets go.
const waveEuler=new T.Euler(),waveTarget=new T.Quaternion(),waveParent=new T.Quaternion()
function salute(upper,fore,wrist,id,age,blend){
  const shy=id===0,fast=id===4
  const roll=sin((age-.32)*(fast?10.5:shy?6.8:8.2))
  waveParent.setFromEuler(waveEuler.set(shy?-.57:fast?-.87:-.79,-.22,shy?-.54:-.87,'ZYX'))
  upper.quaternion.slerp(waveParent,blend)
  // Aim the forearm in torso space, then express that orientation relative
  // to the upper arm. Bias the rotation toward the palm's natural pronation.
  waveTarget.setFromEuler(waveEuler.set(shy?-2.66:-2.96,-.72,.09+.16*roll,'ZYX'))
  waveParent.invert().multiply(waveTarget)
  fore.quaternion.slerp(waveParent,blend)
  // Use the target parent, not the partially blended one. The latter can
  // flip the shortest arc and make the hand spin during the transition.
  waveParent.copy(waveTarget).invert()
  const wristPhase=sin((age-.39)*(fast?10.5:shy?6.8:8.2))
  waveTarget.setFromEuler(waveEuler.set(.09,-.17,PI+(shy?.15:.36)*wristPhase,'ZYX'))
  waveParent.multiply(waveTarget)
  wrist.quaternion.slerp(waveParent,blend)
}

// A relaxed hand closes first on the little-finger side. When a performer
// speaks, let the index lead as the fingers unfurl. The wave fully opens it.
function relaxHand(fingers,step,walk,explain,hello,breath){
  const ease=(1-hello)*clamp(.94+.035*breath+.071*walk*sin(step-.88)-.61*explain,0,1.08)
  for(let k=0;k<fingers.length;k++){
    const {proximal,middle,bend,fold,close}=fingers[k]
    const curl=ease*(1+(.06-.04*k)*explain)
    proximal.rotation.set(-bend*curl,0,close*ease,'ZXY')
    middle.rotation.x=-fold*curl
  }
}

function pose(rig,state,id,t,actors,lens){
  const {arms,legs,root,torso,head,expression}=rig
  const {walk,step,attention,reply,gesture,time}=state
  const wave=sin(t*2.5),talk=beat(reply,0,replySeconds,.18)
  const speech=sampleLine(state.script,replySeconds-reply,state.speech)
  const accent=talk*speech.accent
  const emphasis=sin(gesture*PI),style=gait[id]
  const swing=walk*cos(step-.17),sway=walk*sin(step-.44)
  const breath=sin(1.83*t+.35*sin(t))
  stridePose(legs,root,state,style,t)

  // Passing looks and prop checks alternate with watching the path ahead.
  // The opening walk has a shared clock, with the reply following the cue.
  // A visitor always wins their attention, even mid-gesture.
  const cycle=(time+id*2.39)%(10.5+id*.37)
  let gaze=.44*beat(cycle,.85,2.48)-.39*beat(cycle,6.85,8.1)
  let check=beat(cycle,3.31,5.19),nod=0,show=0,explain=0
  let arrival=0,eyes=0,shoulders=0,tip=0,smile=0
  if(state.arrival&&time<10&&!state.escort){
    const blend=1-smoothstep(time,8.6,10)
    const yaw=rig.group.rotation.y
    const friend=bearing(actors[id],actors[id===3?0:3],yaw,.965)
    const danbi=id===3?bearing(actors[3],actors[4],yaw,.965):0
    const look=arrivalLook(id,time,friend,danbi)
    gaze=lerp(gaze,look,blend)
    eyes=arrivalLook(id,time+.127,friend,danbi)-look
    shoulders=.365*arrivalLook(id,time-.116,friend,danbi)-.29*look
    arrival=blend*walk*(1-attention)
    if(id===0){
      smile=.77*beat(time,-.7,1.38,.44)+.96*beat(time,4.18,5.84,.49)
      tip=-.073*beat(time,-.66,1.25,.54)-.065*beat(time,3.49,4.59,.41)
      nod=.123*beat(time,.19,.81,.28)+.088*beat(time,1.75,2.47,.32)
        +.109*beat(time,4.58,5.24,.29)-.057*beat(time,5.24,5.97,.32)
      show=.67*beat(time,2.1,3.54,.46)+.38*beat(time,5.98,7.45)
      check=lerp(check,beat(time,7.76,9.12),blend)
    }else if(id===3){
      smile=.97*beat(time,-.42,1.65,.52)+.69*beat(time,2.31,3.44,.43)
        +.81*beat(time,4.04,5.72,.47)+.84*beat(time,6.7,7.95,.45)
      tip=.082*beat(time,-.6,1.14,.48)-.068*beat(time,2.09,3.28,.39)+.054*beat(time,4.24,5.48,.47)
      explain=.68*beat(time,.24,1.55)+.79*beat(time,4.06,5.38)+.38*beat(time,7.12,8.13)
      show=.51*beat(time,1.65,3.28)+.29*beat(time,3.97,5.24)+.74*beat(time,5.22,6.81)
      nod=-.091*beat(time,-.54,.56,.33)+.112*beat(time,.68,1.32,.3)
        +.106*beat(time,2.57,3.21,.27)-.105*beat(time,4.27,5.32)+.096*beat(time,6.49,7.13,.29)
      check*=1-blend
    }else{
      smile=.88*beat(time,1.65,3.48,.54)+.5*beat(time,4.87,5.74,.36)+.96*beat(time,6.32,8.19,.51)
      tip=.085*beat(time,1.42,2.43,.43)-.057*beat(time,3.48,4.55,.47)+.068*beat(time,6.35,7.85,.46)
      check=lerp(check,beat(time,-.55,1.23,.51)+beat(time,3.27,4.8,.52)+beat(time,8.04,9.84,.51),blend)
      nod=-.085*beat(time,1.18,2.08,.4)+.09*beat(time,2.09,2.71,.29)
        -.076*beat(time,6.13,6.93,.37)+.096*beat(time,7.07,7.72,.3)
      explain=.46*beat(time,2.21,3.14)
    }
    nod*=arrival
  }
  if(state.escort){
    // Look briefly toward the other walker while keeping the feet on
    // course. Let the eyes and shoulders settle before the next glance.
    const beatTime=state.escort%(5.9+.27*id)
    const passing=max(beat(beatTime,1.64,3.28,.52),.78*talk)*walk
    gaze=lerp(gaze*.46,state.glance,passing)
    check*=1-passing
    nod+=.079*beat(beatTime,2.22,2.83,.24)*passing
    explain+=.23*passing
  }
  check*=1-attention
  show=clamp(show*(1-attention)+.47*check+attention*(.62+.38*talk)+.25*emphasis,0,1)
  explain=clamp(explain*(1-attention)+.87*emphasis+.37*talk*(.5+.5*sin(t*4.42)),0,1)
  gaze=(gaze+.05*breath+.024*wave)*(1-attention)+.83*state.turn
  gaze+=check*(id===2?.49:id===4?.073:.29)
  const age=time-state.callAt
  const hello=beat(age,0,2.14,.49)*(1-smoothstep(time-state.releaseAt,0,.37))
  let inclination=0
  if(hello){
    const dx=lens.x-actors[id].x,dz=lens.z-actors[id].z
    const aim=atan2(dx,dz)-rig.group.rotation.y
    const toward=clamp(atan2(sin(aim),cos(aim)),-.79,.79)
    const tilt=atan2(actors[id].eyeY-(lens.y??1.45),hypot(dx,dz))
    state.aim=damp(state.aim,toward,12,state.dt)
    state.tilt=damp(state.tilt,clamp(tilt,-.18,.22),12,state.dt)
    gaze=lerp(gaze,state.aim,hello)
    inclination=hello*state.tilt
    check*=1-hello
    explain*=1-hello
    show=lerp(show,id===0?.77:id===3?.67:.42,hello)
    nod=lerp(nod,(id===0?.24:.083)*beat(age,.24,.89,.27)-.047*beat(age,.92,1.61,.31),hello)
  }
  // Let the shoulder girdle follow a fraction of the glance. The shoulder
  // counter-rotation is relative to the hips, but the gaze stays in space.
  // Ease the torso into the supporting leg, lift slightly on a smile and
  // follow the nod with a small forward shift. The feet stay on their IK.
  arrival*=1-hello
  const weight=arrival*(.012*sin(step-.8)+.025*gaze)
  const settle=arrival*(.013*cos(2*step-.75)+.32*nod+.024*abs(gaze)-.028*smile)
  const shrug=arrival*(.006*smile-.036*nod)
  const chest=.104*swing+.29*gaze+.021*wave+arrival*shoulders
  const lean=style.lean*walk+.024+.007*breath+.029*emphasis+.044*check+.018*accent+settle
  const roll=-.051*sway+.02*breath-.031*explain+.016*accent*cos(t*2.7)-weight
  torso.position.y=.004*breath+.004*walk*cos(2*step-.4)
  torso.rotation.set(lean,chest-root.rotation.y,roll-root.rotation.z,'YXZ')
  const down=check*(id===4?.49:id===2?.074:.34)
  head.rotation.set(-lean+.034+.022*wave+.016*sway+down+nod+.032*talk*sin(6.9*t)+.058*accent-.098*emphasis+inclination,
    gaze-chest+.017*swing,-roll*.66-.109*gaze+.026*breath+(id===1?.069:0)+hello*(id===4?.115:-.054)+arrival*tip,'YXZ')
  // Let the eyes and cheeks answer before the head finishes turning. Keep
  // the jaw and lip shapes exclusively under dialogue and greeting control.
  const reaction=explain+(1-explain)*smile*arrival
  state.blink=expression(t,talk,gaze+arrival*eyes,check,reaction,speech,hello)
  for(const {upper,fore,wrist,held,fingers} of arms){
    if(held){
      const grip=carryPose[id],{rest,raised}=grip
      const shake=sin(17*t)*talk*(id===0&&state.line===2?.072:.008)
      const lift=id===4?max(show,check):show
      const carry=swing*(1-.84*lift)
      const shoulder=lerp(rest[0],raised[0],lift)+grip.swing*carry-.042*talk*sin(t*5.6)-.031*accent
      const elbow=lerp(rest[1],raised[1],lift)
      const turn=lerp(rest[2],raised[2],lift)
      const clearance=grip.clearance-(id===3?.073*lift:0)
      upper.position.y=upper.offset.y-torso.offset.y+shrug+.004*arrival*sway
      upper.rotation.set(shoulder,turn+.028*wave,clearance+.03*sway+.052*emphasis,'ZYX')
      fore.rotation.x=elbow+.068*carry-.068*emphasis+.035*breath
      const pitch=lerp(rest[3],raised[3],lift)+shake+.125*carry+.038*breath
      const tilt=lerp(rest[4],raised[4],lift)
      // Split the orientation between wrist and grip so the fingers keep
      // contact even when the mic rises or the tactics board tips up.
      const bend=pitch-shoulder-fore.rotation.x
      wrist.rotation.x=clamp(.35*bend,-.19,.52)+.023*wave
      held.rotation.set(bend-wrist.rotation.x,0,tilt+.039*wave+shake)
      if(id===1)for(const card of held.children)card.rotation.z=card.fan*(.21+attention*.38+.16*emphasis)
    }else{
      // Let the unladen shoulder slide on the jacket. The elbow and the
      // wrist trail it, with a brief lift on one side between glances.
      const loose=walk*(1-explain)*(1-hello)
      const pickup=loose*(1-attention)*beat(cycle,8.63,9.53,.34)
      const answer=walk*explain*sin(6.1*t+.44*wave)
      const lead=loose*cos(step-.065),follow=loose*cos(step-.49)
      // When turning to listen the palm sweeps inward. Clear the outside
      // thigh seam, particularly on the narrower-shouldered figures.
      const room=(1-explain)*(id===2||id===4?.011+.018*attention:.004+.007*attention)
      upper.position.y=upper.offset.y-torso.offset.y+loose*(.005*cos(2*step-.19)-.006*sway-.004)
        +.013*pickup+.008*answer+.58*shrug
      upper.position.z=upper.offset.z-torso.offset.z+.013*lead+.009*pickup
      upper.rotation.set(.138-(id===3?.401:.35)*lead-.078*attention-.438*explain-.048*pickup+.027*answer,
        .16+.18*attention+.063*wave,(id===1?-.192:-.152)-.033*sway-.141*explain-.032*pickup-room,'ZYX')
      // Spread pronation across the forearm and wrist. A modest inward
      // cant keeps the palm turned to the thigh between gestures.
      const twist=.237*(1-explain)+.047*follow
      fore.rotation.set(-.25-.089*walk-.135*follow-.103*attention-1.134*explain-.134*pickup-.092*answer,twist,0)
      wrist.rotation.set(.062-.087*sway-.082*explain+.055*answer,
        1.36-1.44*explain*explain-.078*follow-.101*pickup-twist,
        .041+.064*follow+.101*explain*sin(t*5.7)-.054*pickup)
      relaxHand(fingers,step,walk,explain,hello,breath)
      if(hello)salute(upper,fore,wrist,id,age,hello)
    }
  }
}

// Follow the actual bone pose with two separate contact patches. Shadows
// soften as the heel lifts, even on shaded sections without direct sunlight.
function contactPatches(rig,soles){
  const g=new T.CircleGeometry(1,22), rgba=[]
  for(let i=0;i<g.attributes.position.count;i++)rgba.push(.004,.004,.007,i?0:.94)
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  g.rotateX(-PI/2)
  const point=new T.Vector3()
  const feet=rig.legs.map(leg=>{
    const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
    m.renderOrder=2
    rig.group.add(m)
    const toe=new T.Vector3()
    soles.push(toe)
    return {m,leg,toe}
  })
  return ()=>{
    for(const {m,leg,toe} of feet){
      const roll=clamp(leg.pitch/(leg.pitch<0?.2:.9),-1,1)
      point.set(0,-.096,.042+.102*roll)
      leg.foot.localToWorld(point)
      toe.set(0,-.096,.145).applyMatrix4(leg.foot.matrixWorld)
      rig.group.worldToLocal(point)
      const lift=clamp(point.y*9,0,1)
      m.position.set(point.x,.012,point.z)
      m.rotation.y=leg.toe
      m.scale.set(.171+.087*lift,1,.267+.084*lift-.074*abs(roll))
      m.material.opacity=.91-.76*lift
    }
  }
}

export function makeEncounters(scene,storage,register,viewpoint,canStroll=()=>true){
  const progress=makeEncounterProgress(roles,storage)
  let speaker=null,captionTime=0
  const actors=roles.map(({id,name,x,z,size})=>({id,name,x,z,radius:.36,speed:0,yaw:0,eyeY:.151+1.645*size}))
  const company=makeCompanions(actors,canStroll)
  let story=null
  const soles=[]
  const rigs=roles.map((role,id)=>{
    const rig=buildFigure(id)
    for(const leg of rig.legs){
      leg.target=new T.Vector3()
      leg.offset=new T.Vector3()
      leg.inverse=new T.Quaternion()
    }
    rig.groundShadow=contactPatches(rig,soles)
    rig.group.position.set(role.x,.151,role.z)
    rig.group.rotation.y=role.yaw
    scene.add(rig.group)
    register?.(rig.group)
    return rig
  })
  const states=roles.map((role,id)=>({
    route:makeRoute(role,id),distance:0,step:gait[id].phase*2*PI,walk:0,stride:gait[id].stride,
    time:0,turn:0,attention:0,gesture:0,reply:0,line:-1,noticed:false,speech:{},script:null,
    callAt:Infinity,releaseAt:Infinity,aim:0,tilt:0,dt:0
  }))
  // Walk in from Exit 11, then join each person's normal plaza route.
  // Distances use the same metres and foot cycle as the rest of the simulation.
  const arrivals=[
    {pace:1.51,path:[[22.53,-80.61],[22.59,-77],[22.38,-70.5],[22.83,-62.3],[23.42,-58.9]]},
    null,null,
    {pace:1.55,path:[[24.15,-80],[24.25,-76.32],[24.38,-67.5],[24.59,-62.42],[27.3,-59.35],[29.65,-58.6]]},
    {pace:1.57,path:[[25.78,-80.97],[25.65,-76.5],[25.87,-69.6],[26.43,-62.1],[28.28,-56.7],[33.12,-54.28]]}
  ].map((walk,i)=>{
    if(!walk)return null
    const {x,z}=roles[i]
    const curve=new T.CatmullRomCurve3([...walk.path,[x,z]].map(([a,b])=>new T.Vector3(a,0,b)))
    curve.arcLengthDivisions=walk.path.length*160
    const length=curve.getLength()
    return {pace:walk.pace,length,sample:(s,out)=>curve.getPointAt(min(1,s/length),out)}
  })
  function resetRoutes(arriving=false,lead=0){
    speaker=null;captionTime=0
    company.reset()
    for(const [i,actor] of actors.entries()){
      const route=arriving?arrivals[i]:null
      const rig=rigs[i],state=states[i],role=roles[i]
      const distance=route?clamp(lead,0,route.length):0
      const point=route?route.sample(distance,new T.Vector3()):role
      // Offset the first heel strikes in the reverse tracking shot only.
      const phase=(route&&gait[i].entry)??gait[i].phase
      Object.assign(state,{arrival:route,walk:route?1:0,step:phase*2*PI,distance,
        stride:gait[i].stride,time:0,turn:0,gesture:0,reply:0,noticed:false,attention:0,callAt:Infinity,
        releaseAt:Infinity,aim:0,tilt:0,escort:0,glance:0})
      Object.assign(actor,{x:point.x,z:point.z,speed:route?.pace||0})
      rig.group.position.set(actor.x,.151,actor.z)
      rig.group.rotation.y=route?0:role.yaw
    }
  }
  const ahead=new T.Vector3(),next=new T.Vector3()
  function nearest(player){
    if(player.mode==='car'||player.y>2)return null
    if(speaker&&hypot(speaker.x-player.x,speaker.z-player.z)<3.6)return speaker
    let result=null, distance=3.6
    for(const a of actors){
      const d=hypot(a.x-player.x,a.z-player.z)
      if(a!==company.active&&d<distance){result=a;distance=d}
    }
    const partner=company.active
    if(!result&&partner&&hypot(partner.x-player.x,partner.z-player.z)<3.6)return partner
    return result
  }
  function canInvite(actor,player){
    return !!actor&&progress.met.has(actor.name)&&company.available(actor,player)
  }
  function invite(actor,player){
    if(!canInvite(actor,player)||!company.start(actor,player))return false
    story=startStory(player)
    speaker=null;captionTime=0
    const state=states[actors.indexOf(actor)]
    state.reply=state.gesture=state.escort=state.glance=0
    state.noticed=false
    return true
  }
  function shareStory(player,dt,ready){
    const partner=company.active
    if(!partner||!story?.step(player,partner,dt,ready&&!speaker))return null
    const index=actors.indexOf(partner),role=roles[index]
    if(!progress.completeWalk(role)){
      company.leave()
      return null
    }
    // Do not set speaker. The two walkers keep moving in their current shot.
    const state=states[index],text=stories[role.id]
    state.script=planLine(text)
    state.reply=replySeconds
    state.gesture=1
    return {name:role.name,text}
  }
  function memory(actor){
    const id=roles[actors.indexOf(actor)]?.id
    return progress.walked.has(id)?stories[id]:null
  }
  function interact(player){
    const actor=nearest(player)
    if(!actor)return null
    const id=actors.indexOf(actor), state=states[id], lines=roles[id].lines
    state.line=progress.advance(roles[id])
    state.script=planLine(lines[state.line])
    state.reply=replySeconds
    state.gesture=1
    // A passing companion must not interrupt the speaker before the
    // subtitle disappears. Leaving the conversation releases the lock.
    speaker=actor;captionTime=4.1
    return {name:actor.name,text:lines[state.line],index:state.line,total:lines.length,duration:captionTime}
  }
  function lastLine(actor){
    const role=roles[actors.indexOf(actor)]
    return role ? progress.lastLine(role) : null
  }
  function resetProgress(){
    speaker=null;captionTime=0
    company.leave()
    for(const state of states){
      state.line=-1
      state.reply=0
      state.gesture=0
    }
    return progress.reset()
  }
  function update(dt,sim,player,tracking=false){
    dt=clamp(dt,0,.1)
    if(speaker)captionTime-=dt
    if(speaker&&(captionTime<=0||tracking||player.mode==='car'||player.y>2||
      hypot(speaker.x-player.x,speaker.z-player.z)>=3.6))speaker=null
    for(let id=0;id<actors.length;id++){
      const actor=actors[id], rig=rigs[id], state=states[id],route=state.arrival||state.route
      state.time+=dt
      const dx=player.x-actor.x, dz=player.z-actor.z
      const distance=hypot(dx,dz)
      rig.group.visible=distance<95
      const side=company.step(actor,player,dt,speaker===actor)
      if(side?.joining){
        state.escort+=dt
        const azimuth=bearing(actor,player,rig.group.rotation.y)
        state.glance=damp(state.glance,clamp(azimuth,-.85,.85)*(1-smoothstep(distance,1.65,3)),6.6,dt)
      }else state.escort=0
      const range=state.arrival?(actor===speaker?3.75:state.noticed?1.78:1.18):(state.noticed?5.3:4.3)
      const notice=side?side.watching:!tracking&&player.mode!=='car'&&!(player.y>2)&&distance<range
      if(notice&&!state.noticed&&!side)state.gesture=1
      state.noticed=notice
      state.attention=damp(state.attention,notice?1:0,4.9,dt)
      state.gesture=max(0,state.gesture-dt*1.1)
      state.reply=max(0,state.reply-dt)
      // Lead the turn with the shoulders, then accelerate back into the walk.
      // Keep the logical route running even when the model is out of view.
      route.sample(state.distance+.36,ahead)
      const look=side?side.look:notice?atan2(dx,dz):atan2(ahead.x-actor.x,ahead.z-actor.z)
      const rot=look-rig.group.rotation.y
      const turn=atan2(sin(rot),cos(rot))
      state.turn=damp(state.turn,clamp(turn,-.72,.72),10,dt)
      rig.group.rotation.y+=clamp(turn*(1-Math.exp(-dt*9)),-dt*3.9,dt*3.9)
      const pace=route.pace*(1+.045*sin(state.distance*.57+id))*max(0,cos(turn))
      const speed=side?actor.speed:notice||state.reply>0?0:damp(actor.speed,pace,4.8,dt)
      const travel=side?side.moved:state.arrival?min(route.length-state.distance,speed*dt):speed*dt
      if(!side){
        route.sample(state.distance+travel,next)
        const blocked=actors.some(other=>other!==actor&&(next.x-other.x)**2+(next.z-other.z)**2<.96**2)
        actor.speed=blocked?0:speed
        if(travel>0&&!blocked){
          actor.yaw=atan2(actor.x-next.x,actor.z-next.z)
          actor.x=next.x
          actor.z=next.z
          state.distance+=travel
          if(state.distance>=route.length-1e-6){
            state.distance=0
            state.arrival=null
          }
        }
      }
      if(travel>0&&actor.speed>0){
        const speedLocal=speed/roles[id].size
        state.stride=gait[id].stride*clamp(.59+.276*speedLocal,.68,1)
        state.step=(state.step+travel*2*PI/(state.stride*roles[id].size))%(2*PI)
      }
      state.walk=damp(state.walk,smoothstep(actor.speed,0,.8),12,dt)
      rig.group.position.set(actor.x,.151,actor.z)
      if(rig.group.visible){
        if(!tracking&&state.callAt<Infinity&&state.releaseAt===Infinity)state.releaseAt=state.time
        state.dt=dt
        pose(rig,state,id,sim+id*5.3,actors,viewpoint||player)
        if(distance<22)rig.groundShadow()
      }
    }
    return nearest(player)
  }
  const blinking=actor=>states[actors.indexOf(actor)]?.blink>.16
  function greet(){
    for(const i of [0,3,4]){
      const state=states[i]
      state.callAt=state.time+(i===4?.03:i===3?.13:.24)
      state.releaseAt=Infinity
      state.aim=state.tilt=0
    }
  }
  const greetingWeight=()=>beat(states[3].time-states[3].callAt,-.12,2.25,.45)
  function portraitYaw(actor){
    const index=actors.indexOf(actor)
    return rigs[index].group.rotation.y+states[index].aim
  }
  return {actors,soles,update,interact,lastLine,blinking,greet,greetingWeight,portraitYaw,resetRoutes,resetProgress,
    canInvite,invite,shareStory,memory,leave:company.leave,get companion(){return company.active},
    get walked(){return progress.walked.size},get walkMeters(){return company.active?story?.meters??0:0},
    refreshProgress:progress.refresh,met:progress.met,get saved(){return progress.saved}}
}
