// Landmarks follow the source illustration's pixel coordinates.
const landmarks = {
  normal:[473,327,600,284,563,380,1], hurt:[473,322,599,284,558,389,.7],
  fling:[488,357,586,365,532,431,1], joy:[471,320,598,258,567,347,0],
  scream:[505,275,615,242,592,349,-1], fixate:[516,419,735,354,667,534,-2], cling:[472,317,598,275,559,381,1],
  atrest:[465,250,561,219,533,295,1],hair:[267,192,324,167,309,212,1],
  stretch:[230,215,292,197,274,241,0],peek:[209,268,266,229,262,284,1],
  pocket:[296,140,344,116,350,162,1],trace:[305,178,381,165,354,216,0],
  sit:[358,256,450,222,425,300,1],sleep:[368,351,468,285,447,360,0],
  bend:[313,206,395,186,369,248,1],crouch:[309,227,397,205,368,269,1],
  stride:[456,258,552,234,533,312,1]
};
// Atlas rectangles, baseline offsets, and relative body heights.
const sheets={
  hair:['fidget',0,0,512,1024,.998,1011],stretch:['fidget',512,0,512,1024,1.096,1011],
  peek:['fidget',1024,0,512,1024,1.007,1011],
  pocket:['routine',0,0,627,1254,1,1239],trace:['routine',627,0,627,1254,1,1239],
  sit:['lounge',0,0,755,1024,.656,1010],sleep:['lounge',755,0,781,1024,.656,1010],
  bend:['lower',0,0,648,1254,.902,1248],crouch:['lower',604,300,650,954,.685,948]
};
const motionOrder=Object.keys(landmarks);
const vertex = `
precision highp float;
attribute vec2 point;
varying vec2 uv;
uniform vec4 joints, dynamics, gaze;
uniform vec3 life;
uniform vec2 dim;
uniform float type;
uniform vec4 stance, area;
uniform mat3 upper, lower;
uniform vec3 joint;
uniform vec4 eyes;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec2 hinge(vec2 p,vec2 center,float r){return (turn(r)*(p-center)+center)-p;}
void main(){
  uv=point;
  vec2 p=point*dim;
  float t=life.x,breath=life.y;
  if(type==17.){
    vec2 pixel=area.xy+point*area.zw;
    uv=pixel/dim;
    if(area.x<1.){
      float strands=(1.-smoothstep(125.,305.,pixel.x))*smoothstep(90.,705.,pixel.y);
      pixel.x+=strands*(joints.y*125.+sin(t*3.5-pixel.y*.007)*18.-stance.x*18.);
      pixel.y+=strands*(sin(t*2.6+pixel.y*.01)*10.+stance.y*13.);
      pixel+=hinge(pixel,vec2(469.,385.),joints.x*.56-stance.y*.036)*(1.-smoothstep(334.,477.,pixel.y));
      pixel.x+=smoothstep(742.,1003.,pixel.y)*stance.y*11.;
    }
    float weight=joint.y>0.?smoothstep(joint.x-joint.y,joint.x+joint.y,pixel.y):0.;
    vec2 world=mix((upper*vec3(pixel,1.)).xy,(lower*vec3(pixel,1.)).xy,weight);
    gl_Position=vec4((world-vec2(550.,905.))*vec2(2.,-2.)/vec2(1260.6,2027.2),0.,1.);
    return;
  }
  float x=point.x,y=point.y;
  if(type>=7.){
    // The two heels stay planted. Thorax, pelvis, shoulder and neck rotate
    // independently, with smaller impulses transferred to the two ribbons.
    vec2 face=(eyes.xy+eyes.zw)*.5/dim;
    float side=smoothstep(.39,.62,x);
    float seated=type==13.||type==14.||type==16.?1.:0.;
    float upperBody=1.-smoothstep(.45,.83,y);
    float head=1.-smoothstep(face.y+.025,face.y+.15,y);
    float hair=smoothstep(.20,.40,abs(x-face.x))*(1.-smoothstep(.39,.63,y));
    float stillness=type==14.?.4:1.;
    vec2 d=hinge(p,vec2(.5,.54)*dim,joints.x*.28+stance.w*.035)*upperBody;
    d+=hinge(p,(face+vec2(0.,.083))*dim,joints.x+stance.w*.035)*head;
    d+=hinge(p,vec2(mix(.31,.69,side),.103)*dim,mix(joints.y,joints.z,side))*hair;
    d.x+=hair*(.006*sin(t*2.6-y*8.))*dim.x;
    d+=vec2(gaze.x*.012*dim.x,(gaze.y*.004-breath*.005)*dim.y)*head*stillness;
    d.y+=(-breath*.004+stance.z*.033)*dim.y*upperBody;
    d.x+=sin(t*.93)*dim.x*.013*upperBody*(1.-seated);
    d.x+=stance.w*.023*dim.x*(1.-smoothstep(.48,.88,y))*(1.-seated);
    d.x+=stance.z*(side-.5)*.042*dim.x*(1.-smoothstep(.03,.21,abs(y-.68)));
    d.y+=dynamics.w*(1.-smoothstep(.29,.93,y))*.044*dim.y;
    if(type==7.||type==8.||type==12.){
      vec2 elbow=vec2(type==8.?.238:.304,type==8.?.366:.345)*dim;
      float hand=(1.-smoothstep(.369,.468,x))*smoothstep(.06,.15,y)*(1.-smoothstep(.3,.43,y));
      d+=hinge(p,elbow,stance.x)*hand;
      d.y+=stance.y*dim.y*hand;
    }
    if(type==9.)d.x+=sin(life.x*2.25)*.032*dim.x*(1.-smoothstep(.03,.36,y));
    d.y+=seated*(.007*dim.y)*sin(t*1.8)*(1.-smoothstep(.26,.76,y));
    vec2 screen=((p+d)/dim-.5)*2./vec2(1.16,1.12);
    gl_Position=vec4(screen.x,-screen.y,0.,1.);return;
  }
  float side=smoothstep(.33,.63,x);
  float fly=type==2.?1.:0.;
  float frenzy=type==4.?1.:0.;
  float near=type==5.?1.:0.;
  vec2 neck=mix(vec2(545.,444.+fly*45.),vec2(645.,670.),near);
  float head=1.-smoothstep(neck.y-40.,neck.y+122.,p.y);
  float hair=smoothstep(.15,.37,abs(x-.53))*(1.-smoothstep(.42,.57,y))*(1.-near);
  float torso=(1.-smoothstep(.34,.62,y))*(1.-head);
  float coat=(1.-smoothstep(.44,.66,y))*smoothstep(.12,.32,abs(x-.52))*(1.-hair);
  float heel=smoothstep(.54,.71,y)*(1.-near);
  vec2 d=vec2(0.);
  // Head and clavicle, tilting toward the point of interest.
  d+=hinge(p,neck,joints.x)*(head+.26*torso+.42*hair)*mix(1.,.4,near);
  d+=vec2(gaze.x*7.5,gaze.y*5.-breath*6.)*(head+.65*torso);
  d+=vec2(p.x-510.,p.y-643.)*.018*breath*torso;
  // L/R tails anchored to the ribbons, with delayed angular velocity.
  float taper=smoothstep(.035,.44,abs(y-.08));
  d+=hair*hinge(p,vec2(mix(337.,665.,side),106.),mix(joints.y,joints.z,side))*(.55+.45*taper);
  d.x+=hair*taper*sin(t*2.35-y*12.+side*1.7)*12.;
  d.y+=hair*taper*cos(t*2.1-y*8.)*9.;
  // Coats, arms, loose drawcords.
  d+=hinge(p,vec2(mix(369.,695.,side),439.),joints.w*(.45+fly)+.024*sin(t*2.9+side*3.))*coat;
  if(fly>0.){
    float struggle=stance.z;
    float raised=(1.-smoothstep(.03,.17,abs(x-.16)))*(1.-smoothstep(.19,.46,y));
    d+=hinge(p,vec2(273.,433.),.102*struggle)*raised;
    d+=hinge(p,vec2(764.,805.),-.136*struggle)*smoothstep(.65,.86,x)*smoothstep(.34,.51,y);
    d+=hinge(p,vec2(mix(306.,496.,side),946.),(side-.5)*.31*struggle)*heel;
  }
  d+=frenzy*coat*(side-.5)*vec2(sin(t*18.)*54.,cos(t*21.)*32.)*life.z;
  d.x+=sin(t*3.1+x*5.)*3.*smoothstep(.21,.4,y)*(1.-smoothstep(.51,.60,y));
  // Knees and boots lag behind the pelvis.
  d+=heel*hinge(p,vec2(mix(375.,510.,side),980.),mix(dynamics.x,dynamics.y,side));
  d+=hinge(p,vec2(492.,697.),dynamics.z)*smoothstep(.42,.75,y);
  d+=vec2(dynamics.w*dim.x*(x-.5),-dynamics.w*dim.y*(y-.5))*.45;
  vec2 screen=((p+d)/dim-.5)*2./vec2(1.16,1.12);
  gl_Position=vec4(screen.x,-screen.y,0.,1.);
}`;
const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform vec4 eyes, gaze;
uniform vec3 mouth;
uniform vec2 dim;
uniform float type;
uniform vec3 joint;
vec2 eye(vec2 p, vec2 center, mat2 axis, float z){
  vec2 q=axis*(p-center)/z;
  float iris=(1.-smoothstep(.31,1.,length(q/vec2(37.,18.))));
  vec2 off=vec2(-gaze.x*7.,-gaze.y*3.5)*iris;
  float lid=1.-smoothstep(24.,49.,abs(q.x));
  float blink=gaze.z*lid;
  float gap=18.*(1.-blink*.95);
  // Close from both lids, retaining a fine lash line.
  float a=abs(q.y);
  float stretch=a<gap ? a*18./gap : 18.+(a-gap)*(39.-18.)/(39.-gap);
  off.y+=(stretch-a)*sign(q.y)*(1.-smoothstep(30.,39.,a));
  return vec2(dot(axis[0],off),dot(axis[1],off))*z;
}
void main(){
  vec2 p=uv*dim;
  vec2 line=normalize(eyes.zw-eyes.xy);
  mat2 axis=mat2(line.x,-line.y,line.y,line.x);
  if(uv.y<.45 && mouth.z!=0.){
    float z=type==5.?1.86:(type>=7.?length(eyes.zw-eyes.xy)/117.:1.);
    p+=eye(p,eyes.xy,axis,z)+eye(p,eyes.zw,axis,z);
  }
  vec2 m=p-mouth.xy;
  vec2 r=axis*m;
  float mag=type==5.?2.6:(type==4.?1.72:(type>=7.?length(eyes.zw-eyes.xy)/124.:1.));
  float lip=1.-smoothstep(.12,1.,length(r/vec2(39.,24.)/mag));
  p-=vec2(-line.y,line.x)*r.y*lip*gaze.w*.45;
  vec4 pixel=texture2D(art,p/dim);
  if(type==17.)pixel.rgb*=joint.z;
  if(pixel.a<.025)discard;
  if(type==5.){
    vec2 k=smoothstep(vec2(0.),vec2(.115,.076),min(uv,1.-uv));
    pixel*=k.x*k.y;
  }
  gl_FragColor=pixel;
}`;
class MiraRig{
  constructor(canvas){
    this.canvas=canvas; this.poses={};this.current='';this.nextBlink=2.4;this.atlases={};
    this.bones=Array.from({length:7},()=>({a:0,v:0}));
    this.gl=canvas.getContext('webgl',{premultipliedAlpha:true,alpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
    if(this.gl){
      this.setup();
      canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
      canvas.addEventListener('webglcontextrestored',()=>{this.setup();for(const entry of Object.values(this.poses))this.texture(entry)});
    }else this.ctx=canvas.getContext('2d');
  }
  setup(){
    const g=this.gl;
    const prog=g.createProgram();
    for(const [kind,code] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){
      const sh=g.createShader(kind);g.shaderSource(sh,code);g.compileShader(sh);
      if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));
      g.attachShader(prog,sh);
    }
    g.linkProgram(prog);g.useProgram(prog);
    if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog));
    const v=[],tri=[],cols=70,rows=104;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      v.push(i/cols,j/rows);
      let p=(cols+1)*j+i;
      if(i<cols&&j<rows)tri.push(p,p+1,p+cols+1,p+1,p+cols+2,p+cols+1);
    }
    this.count=tri.length;
    g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array(v),g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(tri),g.STATIC_DRAW);
    let a=g.getAttribLocation(prog,'point');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
    this.u={};for(const n of ['dim','eyes','mouth','gaze','type','joints','life','dynamics','area','upper','lower','joint','stance'])this.u[n]=g.getUniformLocation(prog,n);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
  }
  texture(entry){
    const g=this.gl;
    entry.tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,entry.tex);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,entry.img);
  }
  async load(name){
    const box=sheets[name],id=box?box[0]:name;
    if(!this.atlases[id]){
      const im=new Image();im.src=window.SPRITES[id];
      this.atlases[id]=im.decode().then(()=>im);
    }
    let img=await this.atlases[id];
    if(box){
      const [,x,y,w,h]=box;
      const cut=document.createElement('canvas');cut.width=w;cut.height=h;
      const p=cut.getContext('2d');
      if(id==='lower'){
        const left=name==='bend';
        p.beginPath();p.moveTo(left?0:w,0);
        for(const [ax,ay] of [[650,0],[650,462],[631,552],[601,634],[575,766],[550,1254]])p.lineTo(ax-x,ay-y);
        p.lineTo(left?0:w,h);p.closePath();p.clip();
      }
      p.drawImage(img,x,y,w,h,0,0,w,h);img=cut;
    }
    const mask=document.createElement('canvas');
    mask.width=name==='stride'?512:128;mask.height=name==='stride'?342:208;
    const c=mask.getContext('2d');c.drawImage(img,0,0,mask.width,mask.height);
    const entry={img,mask:c.getImageData(0,0,mask.width,mask.height).data};
    if(this.gl)this.texture(entry);
    this.poses[name]=entry;
  }
  inside(x,y){
    if(this.current==='stride')return walkerHit(this.walk,x,y);
    if(x<0||x>=1||y<0||y>=1||!this.current)return false;
    const a=this.poses[this.current].mask;
    for(const off of [0,-3,3,-384,384])if(a[4*((x*128|0)+128*(y*208|0)+off)+3]>64)return true;
    return false;
  }
  resize(h){
    const height=Math.round(Math.min(1670,h*Math.min(2.4,Math.max(devicePixelRatio,1.65))*1.12));
    this.canvas.height=height;this.canvas.width=Math.round(height*.622);
    if(this.gl)this.gl.viewport(0,0,this.canvas.width,height);
  }
  render(name,t,dt,motion){
    if(!this.poses[name])name='normal';
    this.current=name;
    const {img,tex}=this.poses[name],g=this.gl;
    const walk=this.walk=name==='stride'?motion.walk:null;
    if(walk)walk.mask=this.poses.stride.mask;
    const pieces=walk?assembleWalk(walk):null;
    if(!g){
      const c=this.ctx,w=c.canvas.width,h=c.canvas.height;
      c.clearRect(0,0,w,h);
      if(!pieces)c.drawImage(img,w*.08/1.16,h*.06/1.12,w/1.16,h/1.12);
      else for(const [part,a,b,split] of pieces){
        const [x,y,d,e]=walkCuts[part];
        for(const [m,sy,ey] of split?[[a,y,split+12],[b,split-12,y+e]]:[[a,y,y+e]]){
          c.save();c.translate(w/2,h/2);c.scale(w/1260.6,h/2027.2);c.translate(-550,-905);
          c.transform(m[0],m[1],m[3],m[4],m[6],m[7]);c.drawImage(img,x,sy,d,ey-sy,x,sy,d,ey-sy);c.restore();
        }
      }
      return;
    }
    if(g.isContextLost())return;
    if(t>this.nextBlink+.23)this.nextBlink=t+2+Math.random()*3.7;
    const {lookX:x,lookY:y,talk,pain,stress:s,vx,vy,spin,tilt,still}=motion;
    const blink=name==='scream'||name==='fixate'?0:Math.max(motion.blink||0,pain*.85,Math.max(0,1-Math.abs(t-this.nextBlink-.09)*10));
    const inertia=clamp(vx*.12+spin*.1,-.55,.55);
    const tremor=s*s*s*(still?.14:1), wind=still?.42:1;
    const sin=Math.sin;
    const target=[
      x*.061+sin(t*1.64)*.025+sin(t*22)*.02*tremor-tilt*.13,
      inertia*.58+sin(t*1.93)*.047-vy*.055, inertia*.56+sin(t*2.15+.33)*.049+vy*.051,
      inertia*.55+sin(t*1.3)*.035,
      inertia*.56+sin(t*1.53)*.057+vy*.09, inertia*.71+sin(1+t*1.73)*.053-vy*.08,
      inertia*.43-tilt*.07+sin(t*1.4)*.025];
    const angles=this.bones.map((b,i)=>{
      const k=[135,68,73,100,59,67,110][i];
      b.v+=((clamp(target[i],-.44,.44)*wind-b.a)*k-b.v*Math.sqrt(k)*1.22)*dt;
      b.a+=dt*b.v;return b.a;
    });
    const u=this.u, l=landmarks[name];
    g.bindTexture(g.TEXTURE_2D,tex);g.uniform2f(u.dim,img.width,img.height);
    g.uniform4f(u.eyes,l[0],l[1],l[2],l[3]);g.uniform3f(u.mouth,l[4],l[5],l[6]);
    g.uniform1f(u.type,motionOrder.indexOf(name));
    if(walk)g.uniform4f(u.stance,walk.pace,Math.sin(walk.phase),0,0);
    else g.uniform4fv(u.stance,motion.stance||[0,0,0,0]);
    g.uniform4f(u.gaze,x,y,blink,talk);
    g.uniform4f(u.joints,angles[0],angles[1],angles[2],angles[3]);
    g.uniform4f(u.dynamics,angles[4],angles[5],angles[6],pain*.16);
    g.uniform3f(u.life,t,Math.sin(t*(name==='sleep'?1.41:2.58))+.22*Math.sin(t*1.13)+tremor*.8*Math.sin(t*10.),wind);
    g.clear(g.COLOR_BUFFER_BIT);
    if(!pieces)g.drawElements(g.TRIANGLES,this.count,g.UNSIGNED_SHORT,0);
    else for(const [part,a,b,y0,r,shade] of pieces){
      g.uniform4fv(u.area,walkCuts[part]);g.uniformMatrix3fv(u.upper,false,a);g.uniformMatrix3fv(u.lower,false,b);
      g.uniform3f(u.joint,y0,r,shade);g.drawElements(g.TRIANGLES,this.count,g.UNSIGNED_SHORT,0);
    }
  }
}

