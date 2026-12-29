import * as T from 'three';
import {makeCoast} from './coast.mjs';
import {makeWarrior} from './warrior.mjs';
import {Duel} from './duel.mjs';
import {BladeAudio} from './foley.mjs';

const $=id=>document.getElementById(id);
const canvas=$('view'),clamp=T.MathUtils.clamp,V=T.Vector3, DEG=Math.PI/180;
const viewport=()=>[innerWidth,innerHeight];
const angle=(x,z)=>Math.atan2(x,z)/DEG;
const diff=(a,b)=>((b-a)%360+540)%360-180;
const keys=new Set(), edge=new Set();
let mode='load',stage='duel',back='ready',paused=false,muted=false,lock=true,shake=true,monitor=false,tier=1,limited=1;
let time=0,last=0,freeze=0,kick=0,wound=0,finalTime=0,yaw=0,pitch=11,release=0,knocks=0,progress=0,saved=false,notice=0,step=0;
let padX=0,padY=0,padPrev=[],waiting=true,lockDelay=0,leftPressed=false,tip=0;
let engagement=0,impactScale=0,groupWidth=0,opening=0;
let frames=0,wall=0,qualityTimer=0;
const duel=new Duel(),audio=new BladeAudio();
const nx=new V(),dir=new V(),camPos=new V(),camLook=new V();
const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,innerWidth/innerHeight,.075,155);
const root=new T.Group();root.scale.z=-1;scene.add(root);
const fighters=[],sparks=[],messages=[$('e0'),$('e1')],lastAction=['','',''];
let veteran=false;
let renderer,coast,hero,damon,sky,keyLight,groundLight,fx;
const opt=['성능','균형 · 자동','고화질'];
const bars=[$('hp'),$('sp')];
const guide=items=>items.map(([k,v])=>'<span><kbd>'+k+'</kbd>'+v+'</span>').join('');
const lesson=guide([['WASD','이동'],['좌클릭','검격'],['Q','강공격'],['우클릭','방어'],['Space','회피'],['Tab','대상 고정']]);
function say(message,duration=2){
 $('message').textContent=message;notice=duration;
}
function quality(){
 if(!renderer)return;
 const cap=[1000,1580,2100][tier]/Math.max(innerWidth,innerHeight);
 const px=Math.min(devicePixelRatio,cap)*limited;
 renderer.setPixelRatio(px);renderer.setSize(innerWidth,innerHeight,false);
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 qualityTimer=3;
}
function controls(){
 $('quality').textContent='화질　'+opt[tier];
 $('lock').textContent='대상 고정　'+(lock?'켬':'끔');
 $('measure').textContent='성능 표시　'+(monitor?'켬':'끔');
 $('shake').textContent='카메라 진동　'+(shake?'켬':'끔');
 $('sound').textContent=muted?'소리 끔':'소리 켬';
 if(!monitor)$('performance').textContent='';
}
function cycle(){tier=(tier+1)%3;limited=1;quality();controls()}
function metrics(){monitor=!monitor;controls()}
function toggleLock(){lock=!lock;controls();if(mode==='play')say(lock?'대상 고정 켬':'자유 시점',.85)}
function toggleMute(){muted=!muted;audio.mute(muted);if(!muted)audio.unlock();controls()}
function setMode(next){
 mode=next;document.body.dataset.mode=mode;edge.clear();keys.clear();padX=padY=0;leftPressed=false;
 const modal=mode==='pause'||mode==='lost'||mode==='won'||mode==='load';
 document.querySelector('aside').inert=modal;
 $('touch').inert=mode!=='play';
 if(mode==='play'||(mode==='ready'&&document.activeElement?.closest('.veil')))document.activeElement?.blur();
 audio.ambience(mode==='play');
 if(mode!=='play'&&document.pointerLockElement===canvas)document.exitPointerLock();
 $('pad').firstChild.style.translate='0 0';
 $('context').style.display='none';
 if(mode==='pause'||mode==='lost'||mode==='won'){
   const menu=mode==='pause',win=mode==='won';
   $('overlay').textContent=menu?'일시 정지':win?'마지막 승선자':'해변에서 쓰러졌습니다';
   $('story').textContent=menu?'WASD 이동　·　Shift 달리기　·　마우스 시점\n좌클릭 또는 J로 3연격　·　Q 또는 K로 강공격\n우클릭 또는 L로 막기　·　Space로 회피\n적이 찌르기 직전 막으면 반격할 기회가 생깁니다.\nE로 구출　·　Tab으로 대상 고정 전환　·　M으로 소리 전환':
    win?'다몬이 맨 앞의 노를 잡았습니다.\n“선장님, 이제 집으로 갑시다.”\n\n두 전사를 물리치고 마지막 선원을 구했습니다.':
    '검을 맞대기 직전에 방패를 들어 보세요.\n상대가 비틀거릴 때 강공격으로 반격할 수 있습니다.';
   $('continue').textContent=menu?'돌아가기':win?'처음으로':'다시 싸우기';
   $('continue').focus({preventScroll:true});
 }
}
function reset(){
 duel.Veteran=veteran;duel.Reset(0,0,2);stage='duel';saved=false;waiting=true;knocks=0;
 setMode('ready');say('');lastAction.fill('');
 opening=groupWidth=engagement=time=finalTime=wound=kick=freeze=progress=step=lockDelay=release=tip=0;pitch=11;yaw=0;
 if(groundLight)groundLight.intensity=0;
 $('chapter').textContent='RETURN TO ITHACA';$('help').innerHTML=lesson;
 $('goal').textContent=veteran?'방패를 든 적에게 강공격':'해변의 적을 물리치세요';
 $('waypoint').style.display='none';$('touch').querySelector('.moves').style.visibility='visible';
 for(const el of messages)el.style.display='none';
 damon.root.position.set(1.5,0,14);damon.root.rotation.y=Math.PI;damon.pose('seated');
 for(const p of sparks)p.life=0;
 $('pain').style.opacity=0;
}
function start(){
 audio.unlock();
 if(mode==='lost')reset();
 if(mode==='won'){reset();return}
 if(mode==='pause'){setMode(back);return}
 if(mode!=='ready')return;
 setMode('play');$('chapter').textContent='트로이 해안';
 say(veteran?'Q로 방패를 무너뜨리거나 찌르기를 쳐낸 뒤 반격하세요.':'W로 전진하세요. 적의 칼이 닿기 직전에 방어하면 쳐낼 수 있어요.',6);
}
function pause(){
 if(mode==='pause')return setMode(back);
 if(mode!=='ready'&&mode!=='play')return;
 back=mode;setMode('pause');
}
function pressed(code){
 if(!keys.has(code))edge.add(code);
 keys.add(code);
}
const actionCode=['KeyJ','KeyQ','KeyK','KeyL','KeyE','Space','KeyW','KeyA','KeyS','KeyD','Tab','ShiftLeft','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'];
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.code==='ShiftRight'?'ShiftLeft':e.code;
 // Tab locks a target only while fighting. Keep keyboard focus inside the
 // overlay and let the browser activate focused menu buttons normally.
 if(mode!=='play'){
   if(k==='ShiftLeft')return;
   if(k==='Tab'){
     const area=mode==='ready'?document:document.querySelector('.veil');
     const buttons=[...area.querySelectorAll('button')].filter(b=>!b.disabled&&!b.closest('[inert]')&&b.getClientRects().length);
     if(!buttons.length)return;
     e.preventDefault();
     const i=buttons.indexOf(document.activeElement);
     const next=i<0?(e.shiftKey?buttons.length-1:0):(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length;
     buttons[next].focus({preventScroll:true});
     return;
   }
   if((k==='Space'||k==='Enter')&&e.target instanceof HTMLButtonElement&&e.target.getClientRects().length){
     if(e.repeat)e.preventDefault();
     return;
   }
 }
 if(actionCode.includes(k)||k==='Enter')e.preventDefault();
 if(e.repeat)return;
 if(k==='Escape'||k==='KeyP'){pause();return}
 if(k==='KeyM'){toggleMute();return}
 if(k==='F2'){e.preventDefault();cycle();return}
 if(k==='F3'){e.preventDefault();metrics();return}
 if(k==='KeyR'&&(mode==='pause'||mode==='lost')){reset();start();return}
 if(mode==='ready'&&k==='KeyV'){$('expert').click();return}
 if(k==='Enter'||(mode==='ready'&&k==='KeyB')){start();return}
 if(mode==='ready'&&actionCode.includes(k)){
   start();
   if(e.shiftKey)keys.add('ShiftLeft');
 }
 if(mode!=='play')return;
 if(k==='Tab')toggleLock();
 if(actionCode.includes(k))pressed(k);
});
window.addEventListener('keyup',e=>{
 if(e.code==='ShiftLeft'||e.code==='ShiftRight'){
   if(!e.shiftKey)keys.delete('ShiftLeft');
 }else keys.delete(e.code);
});
window.addEventListener('blur',()=>{keys.clear();if(mode==='play')pause()});
document.addEventListener('pointerlockchange',()=>{
 if(!document.pointerLockElement&&mode==='play')pause();
});
addEventListener('resize',quality);
$('enter').onclick=start;$('continue').onclick=start;$('restart').onclick=reset;$('pause').onclick=pause;
$('expert').onclick=()=>{
 veteran=!veteran;$('expert').setAttribute('aria-pressed',String(veteran));
 $('expert').textContent='난이도　'+(veteran?'숙련':'일반');reset();
};
$('quality').onclick=cycle;$('measure').onclick=metrics;$('lock').onclick=toggleLock;$('sound').onclick=toggleMute;
$('shake').onclick=()=>{shake=!shake;controls()};
$('screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}};
if(!document.fullscreenEnabled)$('screen').style.display='none';
const activeTouches=new Map();
function inputTouch(e){
 const rect=$('pad').getBoundingClientRect();
 padX=clamp((e.clientX-rect.left-rect.width/2)/38,-1,1);
 padY=clamp((rect.top+rect.height/2-e.clientY)/38,-1,1);
 $('pad').firstChild.style.translate=(padX*32)+'px '+(-padY*32)+'px';
}
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerdown',e=>{
 if(mode!=='play')return;
 let el=e.target,code=el.dataset.key;
 if(el===$('context'))code='KeyE';
 if(el.closest('#pad')){code='stick';inputTouch(e)}
 if(el===canvas){
   if(e.pointerType==='touch')code='look';
   else {
     if(document.pointerLockElement!==canvas)canvas.requestPointerLock?.()?.catch?.(()=>{});
     code=e.button===2?'KeyL':stage==='duel'?'KeyJ':'KeyE';
   }
 }
 if(!code)return;
 if(code!=='look'&&code!=='stick')pressed(code);
 if(e.pointerType==='touch'){el.setPointerCapture(e.pointerId);activeTouches.set(e.pointerId,code)}
});
function pointerUp(e){
 const code=activeTouches.get(e.pointerId)||e.target.dataset.key;
 if(code==='stick'){padX=padY=0;$('pad').firstChild.style.translate='0 0'}
 if(code)keys.delete(code);
 if(e.pointerType!=='touch'){keys.delete(e.button===2?'KeyL':'KeyJ');keys.delete('KeyE')}
 activeTouches.delete(e.pointerId);
}
window.addEventListener('pointerup',pointerUp);window.addEventListener('pointercancel',pointerUp);
window.addEventListener('pointermove',e=>{
 if(mode!=='play')return;
 if(activeTouches.get(e.pointerId)==='stick')return inputTouch(e);
 if(document.pointerLockElement===canvas||activeTouches.get(e.pointerId)==='look'||(e.target===canvas&&e.buttons)){
    if(Math.abs(e.movementX)+Math.abs(e.movementY)>150)return;
    yaw+=e.movementX*.14;pitch=clamp(pitch+e.movementY*.105,1,47);lockDelay=.66;
 }
});
function sizeInfo(dt){
 if(dt>.35||dt<=0)return;
 frames++;wall+=dt;qualityTimer-=dt;
 if(wall<.9)return;
 const fps=frames/wall;
 if(tier===1&&qualityTimer<0){
   const n=clamp(limited+(fps<28?-.12:fps>50?.06:0),.58,1);
   if(Math.abs(limited-n)>.01){limited=n;quality()}
 }
 if(monitor)$('performance').textContent=Math.round(fps)+' FPS   '+canvas.width+'×'+canvas.height+'\n'+opt[tier]+'    '+renderer.info.render.calls+' draws';
 frames=wall=0;
}
function readPad(dt){
 const p=navigator.getGamepads?.()?.[0];
 if(!p)return [0,0];
 const map=['KeyE','Space','KeyJ','KeyQ','KeyL','ShiftLeft'];
 for(let i=0;i<p.buttons.length;i++){
   const held=p.buttons[i].pressed;
   if(held&&!padPrev[i]){
     if(i===9)pause();
     else if(i===0&&mode!=='play')start();
     else if(i===11)toggleLock();
     else if(map[i])pressed(map[i]);
   }
   if(!held&&padPrev[i]&&map[i])keys.delete(map[i]);
   padPrev[i]=held;
 }
 if(mode!=='play')return [0,0];
 const stick=v=>Math.abs(v)>.18?v:0;
 if(stick(p.axes[2])||stick(p.axes[3])){yaw+=stick(p.axes[2])*dt*140;pitch=clamp(pitch+stick(p.axes[3])*dt*87,1,47);lockDelay=.8}
 return [stick(p.axes[0]),-stick(p.axes[1])];
}
function setup(){
 renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:true,alpha:false});
 renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 scene.fog=new T.Fog(0x455b70,17,116);
 scene.background=new T.Color(0x6c8497);
 const clouds=new T.Texture($('sky'));clouds.colorSpace=T.SRGBColorSpace;clouds.needsUpdate=true;
 clouds.mapping=T.EquirectangularReflectionMapping;scene.environment=clouds;scene.environmentIntensity=.57;
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:true,uniforms:{map:{value:clouds},ilion:{value:source('ilion')},clockTime:{value:0}},
 vertexShader:'varying vec3 ray;void main(){ ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D map,ilion;uniform float clockTime;varying vec3 ray;
 void main(){
 vec3 r=normalize(ray);
 float u=acos(clamp(dot(r.xz,normalize(vec2(-1.,-.53))),-.9999,.9999))*.31831;
 float v=clamp(r.y*1.68+.073,.001,.999);
 vec3 clouds=texture2D(map,vec2(u,v)).rgb;
 vec3 atm=mix(vec3(.082,.132,.194),clouds*1.12,smoothstep(-.018,.102,r.y));
 vec2 cityUV=vec2(.527+atan(r.x,-r.z)*.525+r.x*.008,r.y*1.65+.071);
 float side=smoothstep(.0,.14,cityUV.x)*(1.-smoothstep(.883,.999,cityUV.x));
 float mask=side*(1.-smoothstep(.73,.966,cityUV.y))*smoothstep(-.055,-.003,r.y);
 vec3 city=texture2D(ilion,clamp(cityUV,.002,.998)).rgb;
 float hot=clamp((city.r-city.b)*1.9,0.,1.);
 city*=1.04+hot*(.79+.09*sin(clockTime*9.1+cityUV.x*191.)+.06*sin(clockTime*4.3+cityUV.y*270.));
 gl_FragColor=vec4(mix(atm,city,mask),1.);
 #include <colorspace_fragment>
 }`});
 sky=new T.Mesh(new T.SphereGeometry(125,32,18),skyMat);
 sky.renderOrder=3;scene.add(sky);
 keyLight=new T.DirectionalLight(0xc6dfff,1.83);
 keyLight.position.set(-8,13,-15);keyLight.castShadow=true;
 keyLight.shadow.mapSize.set(1024,1024);
 Object.assign(keyLight.shadow.camera,{left:-10,right:10,top:11,bottom:-11,near:.5,far:54});
 keyLight.shadow.camera.updateProjectionMatrix();
 keyLight.shadow.normalBias=.025;keyLight.shadow.bias=-.00017;
 keyLight.shadow.radius=2.2;
 scene.add(keyLight,keyLight.target);
 scene.add(new T.HemisphereLight(0xaccfff,0x61534c,1.05));
 const fill=new T.DirectionalLight(0xff9962,.71);fill.position.set(8,3,-2);scene.add(fill);
 groundLight=new T.PointLight(0xff9951,0,1.8,1.6);
 root.add(groundLight);
 function source(id){
   const t=new T.Texture($(id));t.colorSpace=T.SRGBColorSpace;
   t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;return t;
 }
 coast=makeCoast(T,root,{cliff:source('cliff'),strand:source('strand')});
 // One front-facing plane per actor combines the broad occlusion under the
 // torso with two much narrower, ankle-driven contacts on the wet strand.
 const footprint=new T.PlaneGeometry(2.48,2.3);
 footprint.rotateX(-Math.PI/2);
 for(const role of ['hero','enemy','enemy','damon']){
   const w=makeWarrior(T,role);root.add(w.root);
   if(role==='hero')hero=w;
   if(role==='damon')damon=w;else fighters.push(w);
   const m=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
     uniforms:{heelL:{value:w.soles[0]},heelR:{value:w.soles[1]}},
     vertexShader:`varying vec2 coord;
       void main(){coord=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
     fragmentShader:`varying vec2 coord;
       uniform vec3 heelL,heelR;
       float pressure(vec3 foot){
         vec2 d=(coord-foot.xy)*vec2(6.25,3.58);
         float p=max(0.,1.-dot(d,d));
         return foot.z*p*p;
       }
       void main(){
         vec2 body=(coord-.17*(heelL.xy+heelR.xy))*vec2(.88,1.14);
         float ao=max(0.,1.-dot(body,body));
         float core=max(pressure(heelL),pressure(heelR));
         float shade=1.-(1.-.38*ao*ao*ao)*(1.-.66*core);
         gl_FragColor=vec4(.009,.013,.022,shade);
       }`});
   const contact=new T.Mesh(footprint,m);contact.position.y=.017;w.root.add(contact);
 }
 const vertices=new Float32Array(60*3);
 const streaks=new T.BufferGeometry();streaks.setAttribute('position',new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage));
 fx=new T.LineSegments(streaks,new T.LineBasicMaterial({color:0xffce7b,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
 fx.frustumCulled=false;root.add(fx);
 for(let i=0;i<30;i++)sparks.push({life:0,p:new V(),vel:new V()});
 controls();quality();reset();viewCamera(.1,true);
}
function flash(victim,event){
 if(event==='dodge')return;
 if(victim===duel.Hero&&event==='hit')wound=.67;
 const from=victim===duel.Hero?nearest():duel.Hero;
 const heavy=from&&(from.action==='heavy'||(from.action==='light'&&from.combo===3));
 const finish=victim.hp<=0;
 impactScale=event==='parry'?1.14:event==='blocked'?.56:finish?1.4:heavy?1.22:.79;
 kick=.23;
 freeze=event==='parry'?.115:event==='blocked'?.042:finish||heavy?.09:.052;
 if(event==='parry')opening=.32;
 const count=event==='hit'&&!heavy?14:30;
 const angle=(from?angleToPoint(from,victim):0);
 groundLight.position.set(victim.x-Math.sin(angle)*.51,1.19,victim.z-Math.cos(angle)*.51);
 for(let i=0;i<count;i++){
   const p=sparks[i];p.life=.09+Math.random()*.27;
   p.vel.set(Math.random()-.5,Math.random()*.87-.16,Math.random()-.5).multiplyScalar(3+Math.random()*5);
   p.p.set(victim.x-Math.sin(angle)*.28,1.14+(Math.random()-.5)*.12,victim.z-Math.cos(angle)*.28);
 }
}
function angleToPoint(a,b){return Math.atan2(b.x-a.x,b.z-a.z)}
function updateFX(dt){
 groundLight.intensity=impactScale*(Math.max(0,kick-.08)/.15)**2*.77;
 const pos=fx.geometry.attributes.position;
 for(let i=0;i<sparks.length;i++){
   const s=sparks[i];
   s.life-=dt;
   if(s.life<=0){pos.setXYZ(i*2,0,0,0);pos.setXYZ(i*2+1,0,0,0);continue}
   s.vel.y-=dt*13;
   s.p.addScaledVector(s.vel,dt);
   const {x,y,z}=s.p;
   pos.setXYZ(i*2,x,y,z);
   pos.setXYZ(i*2+1,x-s.vel.x*.025,y-s.vel.y*.025,z-s.vel.z*.025);
 }
 pos.needsUpdate=true;
 $('pain').style.opacity=Math.max(wound,duel.Hero.hp<24&&stage==='duel' ? .19:0);
}
function nearest(){
 const h=duel.Hero;
 let near=null,best=Infinity;
 for(const e of duel.Enemies){
   if(e.hp<=0)continue;
   const d=Math.hypot(e.x-h.x,e.z-h.z)*(e.action==='enemy' ? .64:1);
   if(d<best){near=e;best=d}
 }
 return near;
}
function viewCamera(dt,cut=false){
 const h=duel.Hero;
 if(mode==='ready'){
   const port=cam.aspect<1;
   cam.position.set(port?-.4:-1.82,port?1.52:1.38,port?3.8:2.64);
   cam.lookAt(port ? .1:-.51,port?1.02:1.35,-.31);
   cam.fov=port?44:41;cam.updateProjectionMatrix();
 }else{
   if(!waiting)engagement=Math.min(1,engagement+dt/.57);
   const close=stage==='duel'&&cam.aspect>1?1-engagement*engagement*(3-2*engagement):0;
   const finalMove=duel.Won&&shake&&stage==='duel'?Math.sin(Math.PI*clamp(finalTime/.97,0,1)):0;
   const a=(yaw+finalMove*6.5)*DEG,ar=cam.aspect;
   let room=0;
   if(!waiting&&stage==='duel'&&lock&&lockDelay<=0){
     for(const e of duel.Enemies){
       if(e.hp<=0)continue;
       const dx=e.x-h.x,dz=e.z-h.z;
       if(dx*dx+dz*dz>16)continue;
       const side=dx*Math.cos(a)-dz*Math.sin(a),front=dx*Math.sin(a)+dz*Math.cos(a);
       room=Math.max(room,clamp((Math.abs(side-.55)-front*.29-1.45)/1.65,0,1));
     }
   }
   groupWidth+=clamp(room-groupWidth,-.94*dt,2.2*dt);
   const b=(pitch-.7-6.1*close+groupWidth*3.2-finalMove*4)*DEG;
   const radius=(stage==='duel'?3.49-1.39*close+.62*groupWidth-.45*finalMove:3.68)*Math.max(1,Math.min(1.53,1.13/ar));
   const shoulder=stage==='duel'&&ar>1?.88-.24*close-.33*groupWidth:.46;
   camLook.set(h.x+shoulder*Math.cos(a),1.28+.09*close,-h.z+shoulder*Math.sin(a));
   dir.set(Math.sin(a)*Math.cos(b),-Math.sin(b),-Math.cos(a)*Math.cos(b));
   camPos.copy(camLook).addScaledVector(dir,-radius);
   if(camPos.x>4.17){camPos.y+=.76*(camPos.x-4.17);camPos.x=4.17}
   if(camPos.x< -5){camPos.y+=.7*(-5-camPos.x);camPos.x=-5}
   cam.position.lerp(camPos,cut?1:1-Math.exp(-dt*14));
   camLook.addScaledVector(dir,.5);
   const impulse=shake&&kick>0?impactScale*(kick/.23)**2:0;
   camLook.y+=impulse*.064*Math.cos((.23-kick)*64);
   camLook.x+=impulse*.039*Math.sin((.23-kick)*53);
   cam.lookAt(camLook);cam.fov=(ar<1?65:54-8*close)-impulse*1.55-(shake?3*T.MathUtils.smoothstep(opening,0,.32):0);
   cam.updateProjectionMatrix();
 }
 sky.material.uniforms.clockTime.value=time;
 sky.position.copy(cam.position);cam.updateMatrixWorld();
 keyLight.position.set(-8,13,-h.z-15);keyLight.target.position.set(0,0,-h.z);keyLight.target.updateMatrixWorld();
}
function project(el,x,y,z,offset,clipping=true){
 nx.set(x,y,-z).project(cam);
 const side=nx.z>1||nx.z< -1;
 if(clipping&&(side||Math.abs(nx.x)>1.12||Math.abs(nx.y)>1.05)){el.style.display='none';return}
 el.style.display='block';
 const xx=clamp(innerWidth*(.5+nx.x*.5),offset+5,innerWidth-offset-5)-offset;
 const yy=side?innerHeight*.76:clamp(innerHeight*(.5-nx.y*.5),50,innerHeight*.83);
 el.style.transform='translate('+xx.toFixed(1)+'px,'+yy.toFixed(1)+'px)';
}
function sync(dt){
 const actors=[duel.Hero,...duel.Enemies],near=nearest();
 actors.forEach((f,i)=>{
   const w=fighters[i];
   w.root.position.set(f.x,0,f.z);
   w.root.rotation.y=f.yaw*DEG;
   const clip=f.action==='light'&&f.combo>1?(f.combo===2?'returnCut':'finisher'):f.action;
   w.pose(clip,f.phase,f.speed,dt);
   const prev=lastAction[i];
   if(!prev||prev.a!==f.action||f.phase<prev.p){
     if(['light','heavy','enemy','dodge'].includes(f.action))audio.play(f.action,i ? .68:f.combo===3?1.25:1);
   }
   lastAction[i]={a:f.action,p:f.phase};
   if(!i)return;
   const el=messages[i-1];
   if(f.hp<=0||mode!=='play'){el.style.display='none';return}
   const warn=f.action==='enemy'&&f.phase<.54;
   project(el,f.x,2.095,f.z,46,!warn);
   if(warn&&nx.z>1){
     const side=diff(yaw,angle(f.x-duel.Hero.x,f.z-duel.Hero.z))>0;
     el.style.transform='translate('+(side?innerWidth-123:32)+'px,'+Math.round(innerHeight*.58)+'px)';
   }
   el.classList.toggle('warn',warn);
   el.lastElementChild.style.transform='scaleX('+(f.hp/f.maxHp)+')';
   const text=warn?(f.phase<.36?'!   찌르기':'지금 막기'):f.action==='block'?'방어 중':lock&&near===f?'◇':'';
   if(el.firstChild.textContent!==text)el.firstChild.textContent=text;
 });
 bars[0].style.transform='scaleX('+duel.Hero.hp/duel.Hero.maxHp+')';
 bars[1].style.transform='scaleX('+(duel.Hero.stamina/100)+')';
}
function rescuedMove(mX,mZ,dt){
 const h=duel.Hero,dp=damon.root.position;
 const max=keys.has('ShiftLeft')?5.4:3.55;
 const speed=Math.min(Math.hypot(mX,mZ),1)*max;
 const angleTo=angle(mX,mZ);
 if(speed>.05)h.yaw+=clamp(diff(h.yaw,angleTo),-600*dt,600*dt);
 h.speed=speed;
 h.x=clamp(h.x+Math.sin(angleTo*DEG)*dt*speed,-4,4);
 h.z=clamp(h.z+Math.cos(angleTo*DEG)*dt*speed,-1,26);
 const x=saved?-3:1.5,z=saved?25:14;
 if(saved){
   const fx=clamp(h.x+(h.x>2.6?-1.18:1.18),-3.93,3.93),fz=h.z-.7;
   const d=Math.hypot(dp.x-fx,dp.z-fz);
   const stride=Math.min(5.15,Math.max(0,d-.03)*5);
   if(stride>.04){
     dp.x+=(fx-dp.x)/d*stride*dt;dp.z+=(fz-dp.z)/d*stride*dt;
     damon.root.rotation.y=angle(fx-dp.x,fz-dp.z)*DEG;
   }
   damon.pose('walk',0,stride,dt);
 }
 const reachable=Math.hypot(x-h.x,z-h.z)<2.26;
 const btn=$('context');
 btn.style.display=reachable?'inline-flex':'none';
 if(!reachable){progress=0;return}
 if(notice>0)say('');
 if(knocks<2){
   if(edge.has('KeyE')){knocks++;audio.play('parry',.22)}
   btn.textContent='E　구조 신호에 답하기　'+knocks+' / 2';
 }else{
   btn.textContent=saved?'E　길게 눌러 승선':'E　길게 눌러 밧줄 자르기';
   progress=clamp(progress+dt*(keys.has('KeyE')?1:-2),0,1);
   btn.style.setProperty('--progress',(progress*100)+'%');
   if(progress>=1){
     progress=0;btn.style.display='none';btn.style.setProperty('--progress','0%');
     if(saved){setMode('won');return}
     saved=true;say('다몬　 “아직 제 자리가 남아 있습니까?”',3.1);
     $('goal').textContent='다몬과 함께 승선하세요';
   }
 }
}
function simulate(dt,axes){
 if(notice>0&&(notice-=dt)<=0)say('');
 const stopped=Math.min(freeze,dt),slow=Math.min(dt-stopped,opening);
 const simDelta=dt-stopped*.91-slow*.41;
 opening=Math.max(0,opening-slow);
 lockDelay-=dt;freeze=Math.max(0,freeze-dt);kick=Math.max(0,kick-dt);wound=Math.max(0,wound-dt*1.8);
 const h=duel.Hero,near=nearest();
 const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))+padX+axes[0];
 const z=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))+padY+axes[1];
 const a=yaw*DEG;
 const mx=Math.cos(a)*x+Math.sin(a)*z,mz=-Math.sin(a)*x+Math.cos(a)*z;
 if(stage==='duel'){
   const hit=duel.HitSerial;
   const light=edge.has('KeyJ'),heavy=edge.has('KeyQ')||edge.has('KeyK'),block=keys.has('KeyL'),dodge=edge.has('Space');
   const guardDown=edge.has('KeyL');
   if(waiting&&(x||z||light||heavy||block||guardDown||dodge)){waiting=false;say('')}
   if(lock&&near&&!waiting&&lockDelay<=0)yaw+=clamp(diff(yaw,angle(near.x-h.x,near.z-h.z)),-148*dt,148*dt);
   if(!waiting)duel.Step(simDelta,mx,mz,yaw,light,heavy,block,dodge,keys.has('ShiftLeft'),guardDown);
   if(hit!==duel.HitSerial){
     flash(duel.LastVictim,duel.LastEvent);
     if(duel.LastEvent!=='dodge')audio.play(duel.LastEvent,duel.LastEvent==='hit'&&impactScale>1?1.2:1);
     if(duel.LastEvent==='parry')say('쳐내기 성공　·　Q로 반격',1.02);
     if(duel.LastEvent==='blocked')say(duel.LastVictim===h?'방어 성공':'적이 막았습니다. Q로 방패를 깨세요.',.88);
     if(duel.LastEvent==='hit'&&duel.LastVictim===h&&tip++===0)say('우클릭으로 막거나 Space로 피하세요.',1.45);
   }
   if(duel.Won||duel.Lost){
     finalTime+=dt;
     if(finalTime>.98){
       if(duel.Lost){setMode('lost');return}
       stage='rescue';h.action='idle';h.speed=0;h.phase=0;
       say('다몬이 해변에서 구조 신호를 보내고 있습니다.',3);
       $('goal').textContent='다몬을 찾아 구하세요';$('help').innerHTML=guide([['WASD','이동'],['Shift','달리기'],['E','상호작용']]);
       $('touch').querySelector('.moves').style.visibility='hidden';
     }
   }
 }else{
   if(lock&&lockDelay<=0)yaw+=clamp(diff(yaw,0),-90*dt,90*dt);
   rescuedMove(mx,mz,dt);
 }
 if(h.speed>.3&&(h.action==='idle'||h.action==='sprint'||(h.action==='block'&&(x||z)))){
    step+=h.speed*simDelta;
    if(step>1.05){step=0;audio.play('step',.43)}
 }
 if(!saved)damon.pose('seated',0,0,dt);
 viewCamera(dt);updateFX(dt);sync(simDelta);
 if(stage!=='duel'){
   const wp=$('waypoint');wp.textContent=saved?'◇　승선':'◇　다몬';
   project(wp,saved?-3:1.5,saved?1.65:1.28,saved?25:14,40,false);
 }
 edge.clear();
}
function animate(now){
 const elapsed=(now-last)/1000;
 if(last&&elapsed<1/(tier===0?32:64)){requestAnimationFrame(animate);return}
 last=now;
 const dt=Math.min(.08,Math.max(0,elapsed)),axes=readPad(dt);
 if(mode==='play'||mode==='ready'){
   time+=dt;
   if(mode==='play')simulate(dt,axes);
   else {viewCamera(dt);sync(dt);damon.pose('seated',0,0,dt)}
   coast(time);renderer.render(scene,cam);sizeInfo(elapsed);
 }
 requestAnimationFrame(animate);
}
async function boot(){
 try{
   await Promise.all(['sky','cliff','strand','fabric','ilion'].map(id=>$(id).decode()));setup();requestAnimationFrame(animate);
 }catch(error){
   console.error(error);
   setMode('load');$('overlay').textContent='3D 화면을 열 수 없습니다';
   $('story').textContent='WebGL 2를 지원하는 Edge, Chrome 또는 Safari에서 열어 주세요.\n'+error.message;
 }
}
boot();
