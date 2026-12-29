function locate(x,y){
  const c=Math.cos(view.a),s=Math.sin(view.a),dx=x-view.x,dy=y-view.y;
  const u=(dx*c+dy*s)/view.w+.5,v=(dy*c-dx*s)/view.h+.5;
  const hit=rig.inside(u,v);
  const palm=rig.current==='atrest'&&u>.195&&u<.417&&v>.126&&v<.254;
  let spot=palm?'hand':v<.145?'head':v<.27?'face':'body';
  return {hit,spot,u:u-.5,v:v-.5};
}
function aim(x,y){
  life.observePointer(x,y);
  pointer.x=x;pointer.y=y;
}
addEventListener('desktopgaze',e=>aim(e.detail.x,e.detail.y));
addEventListener('pointermove',e=>aim(e.clientX,e.clientY),{passive:true});
surface.addEventListener('pointerdown',e=>{
  if(!ready||drag||e.button!==0)return;
  const x=e.clientX,y=e.clientY;
  aim(x,y);
  const hit=locate(x,y);
  // Retain a knock pattern even if her hand arrives under the next tap.
  if(reach&&t-lastKnock<.76&&Math.hypot(reach.x-x,reach.y-y)<28)hit.hit=false;
  drag={...hit,id:e.pointerId,x,y,x0:x,y0:y,at:performance.now(),active:false,steps:[[e.timeStamp,x,y]],distance:0};
  surface.setPointerCapture(e.pointerId);
  surface.style.cursor=hit.hit?'grabbing':'default';
});
surface.addEventListener('pointermove',e=>{
  if(!ready)return;
  if(!drag){
    if(e.pointerType!=='touch')surface.style.cursor=locate(e.clientX,e.clientY).hit?'grab':'default';
    return;
  }
  if(drag.id!==e.pointerId)return;
  const d=drag,x=e.clientX,y=e.clientY;
  d.distance+=Math.hypot(x-d.x,y-d.y);d.x=x;d.y=y;
  d.steps.push([e.timeStamp,x,y]);
  while(d.steps.length>2&&d.steps[0][0]<e.timeStamp-92)d.steps.shift();
  const dist=Math.hypot(d.x-d.x0,d.y-d.y0);
  const canPet=d.spot==='head'||d.spot==='face';
  if(d.hit&&!d.active&&dist>(canPet?clamp(view.h*.097,31,68):10)){
    d.active=true;shakeAt=-5;launchUntil=0;flying=false;saveLanding=false;
    if(life.walk)homeX=body.x;
    life.abort();
    sound.play('grab',.85,pan());vibrate(16);speak(mind.act('grab'));
  }
});
function release(e){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag,x=e.clientX,y=e.clientY;
  drag=null;
  surface.style.cursor='default';
  if(e.type!=='pointerup'){body.vx=body.vy=0;if(d.active)letGo();return}
  if(d.paired&&!d.active)return;
  const [time,sx,sy]=d.steps[0];
  let elapsed=Math.max(23,e.timeStamp-time);
  const vx=(x-sx)/elapsed*1000,vy=(y-sy)/elapsed*1000;
  const held=performance.now()-d.at,dist=Math.hypot(d.x0-x,d.y0-y);
  if(!d.hit){
    if(dist>85&&held<600){shake();return}
    fx.ring(x,y,.88);sound.play('tap',.83,clamp(x/W*2-1,-1,1));
    knock(x,y);return;
  }
  if(d.active||dist>Math.max(view.h*.1,55)){
    if(Math.hypot(vx,vy)>Math.max(275,.38*baseH)&&e.timeStamp-d.steps.at(-1)[0]<110){
      fling(vx*1.14,vy*1.14);
    }else{
      letGo();
    }
  }else if((d.spot==='head'||d.spot==='face')&&(held>480||d.distance>24)){
    act('pet');
  }else if(d.spot==='hand'&&t-lastTap>.38){
    fx.ring(x,y,.79);fx.burst(x,y,'love',4);sound.play('tap',.6,pan());
    speak(mind.act('tap','hand'));lastTap=t;
  }else poke(x,y,d.spot);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(type,release);
const actionButtons=[...document.querySelectorAll('[data-act]')];
for(const el of actionButtons)el.onclick=()=>{if(ready)act(el.dataset.act)};
// Keep the software keyboard up through the click. Otherwise blur changes
// the height of the dock between touchend and the synthesized mouse click.
form.querySelector('button').addEventListener('mousedown',e=>{
  if(document.activeElement===field)e.preventDefault();
});
form.onsubmit=e=>{
  e.preventDefault();if(!ready)return;
  const line=field.value.trim();
  if(!line){field.focus();return}
  sound.unlock();sound.play('send',.78);
  me(line);field.value='';speak(mind.act('say',line));
  if(matchMedia('(pointer:coarse)').matches)field.blur();
};
field.onfocus=()=>{
  document.body.classList.add('typing');
  if(matchMedia('(pointer:coarse)').matches)arrange();
};
field.onblur=()=>{
  document.body.classList.remove('typing');
  if(matchMedia('(pointer:coarse)').matches)arrange();
};
function volume(){
  const muted=config.muted||!config.volume;
  $('mute').querySelector('use').setAttribute('href',muted?'#soundOff':'#soundOn');
  $('mute').title=muted?'소리 켜기 (M)':'소리 끄기 (M)';
  $('mute').setAttribute('aria-label',muted?'소리 켜기':'소리 끄기');
  sound.setVolume(config.volume/100);sound.setMuted(muted);$('volume').value=muted?0:config.volume;
}
$('mute').onclick=()=>{
  if(config.volume===0){config.volume=60;config.muted=false}else config.muted=!config.muted;
  volume();saveConfig();if(!config.muted)sound.play('tap',.65);
};
$('volume').oninput=e=>{config.muted=false;config.volume=+e.target.value;volume();saveConfig()};
$('volume').onchange=()=>sound.play('tap',.55);
$('size').value=config.size;$('size').oninput=e=>{config.size=+e.target.value;saveConfig();arrange()};
for(const k of ['calm','buzz','roam']){
  $(k).checked=config[k];$(k).onchange=()=>{config[k]=$(k).checked;saveConfig();if(k==='calm')fx.dust.clearRect(0,0,W,H);else if(k==='buzz')vibrate(24);else if(life.walk&&!config.roam)life.abort()};
}
if(!navigator.vibrate)$('buzz').parentElement.style.display='none';
let motionLast=0,lastAccel=null,accelTime=0;
function detectShake(e){
  if(!ready||options.open||document.hidden||!$('motion').checked)return;
  const a=e.accelerationIncludingGravity||e.acceleration;
  if(!a||a.x==null)return;
  accelTime=performance.now();$('sensorNote').textContent='';
  if(lastAccel){
    const change=Math.hypot(a.x-lastAccel.x,a.y-lastAccel.y,a.z-lastAccel.z);
    if(change>17&&accelTime-motionLast>970){motionLast=accelTime;shake()}
  }
  lastAccel={x:a.x,y:a.y,z:a.z};
}
$('motion').onchange=async e=>{
  const toggle=e.target,note=$('sensorNote');note.textContent='';
  if(!toggle.checked){window.removeEventListener('devicemotion',detectShake);lastAccel=null;return}
  try{
    if(!window.DeviceMotionEvent||!isSecureContext)throw Error();
    if(DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error();
    window.addEventListener('devicemotion',detectShake);
    const start=performance.now();
    note.textContent='설정을 닫고 기기를 가볍게 흔들어 보세요.';
    setTimeout(()=>{if(toggle.checked&&!options.open&&accelTime<start)note.textContent='기기 신호가 없어요. 흔들기 버튼도 쓸 수 있어요.'},7500);
  }catch{
    toggle.checked=false;note.textContent='센서 권한과 보안 연결이 필요해요. 흔들기 버튼으로도 같은 동작을 할 수 있어요.';
  }
};
if(!matchMedia('(pointer:coarse)').matches&&!navigator.maxTouchPoints)$('motion').parentElement.style.display='none';
$('settings').onclick=()=>{
  options.showModal();sound.setStress(0);$('reset').textContent='기억 초기화';
};
$('close').onclick=()=>options.close();
options.onclose=()=>{sound.setStress(mind.gauge);prev=performance.now()};
options.onclick=e=>{if(e.target!==options)return;
  const r=options.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)options.close();
};
let armed=0;
$('reset').onclick=()=>{
  if(performance.now()>armed){
    $('reset').textContent='정말 지우기';armed=performance.now()+3000;
    setTimeout(()=>{if(performance.now()>=armed)$('reset').textContent='기억 초기화'},3050);return;
  }
  armed=0;fx.cracks=[];fx.list=[];state='normal';stun=force=0;launchUntil=0;shakeAt=-4;
  speak(mind.reset());$('center').click();
};
$('center').onclick=()=>{
  homeX=W*.5;homeY=desktop?H*.5:homeY;
  delete config.x;delete config.y;saveConfig();arrange(true);
  homeX=W*.5;body.x=homeX;
  if(desktop){config.x=.5;saveConfig()}
  options.close();
};
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notify('이 기기에서는 홈 화면에 추가해 전체 화면으로 열어 주세요.')}
};
document.onfullscreenchange=()=>{
  $('full').querySelector('use').setAttribute('href',document.fullscreenElement?'#shrink':'#expand');
  $('full').setAttribute('aria-label',document.fullscreenElement?'전체 화면 종료':'전체 화면');
};
$('quit').onclick=()=>{mind.save();if(window.chrome?.webview)chrome.webview.postMessage('close');else window.close()};
$('minimize').onclick=()=>{
  mini=!mini;document.documentElement.classList.toggle('mini',mini);
  $('minimize').title=mini?'조작 버튼 펼치기':'조작 버튼 접기';
  $('minimize').setAttribute('aria-label',$('minimize').title);arrange();
};
addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat||options.open||e.ctrlKey||e.metaKey||e.altKey)return;
  sound.unlock();
  if(e.target===field){if(e.key==='Escape'){e.preventDefault();field.blur()}return}
  if(e.target.tagName==='BUTTON'&&['Enter',' '].includes(e.key)&&e.target.matches(':focus-visible'))return;
  if(e.key==='Enter'&&!mini){e.preventDefault();field.focus();return}
  if(!mind.episode&&ready&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();state='normal';until=0;life.action(({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',ArrowDown:'sit'})[e.key],true);return;
  }
  if(e.code==='KeyM')$('mute').click();
  if(e.code==='KeyF'&&!desktop)$('full').click();
  if(e.key===' '){e.preventDefault();act('shake');return}
  const button=actionButtons[Number(e.key)-1];
  if(button){button.click();button.classList.add('hit');setTimeout(()=>button.classList.remove('hit'),125)}
});
addEventListener('pointerdown',()=>sound.unlock(),{capture:true,passive:true});
addEventListener('pagehide',()=>mind.save());
document.addEventListener('visibilitychange',()=>{
  if(drag?.active)letGo();drag=null;
  if(document.hidden){mind.save();wasHiddenAt=Date.now()}
  else{
    prev=performance.now();const elapsed=(Date.now()-wasHiddenAt)/1000;
    if(ready&&elapsed>8&&!mind.episode&&wasHiddenAt)speak(mind.act('return',elapsed));
  }
});
let resizeHandle=0;
function resized(){
  cancelAnimationFrame(resizeHandle);resizeHandle=requestAnimationFrame(()=>{
    arrange();const l=$('line');if(revealText){
      talk.style.width='';l.textContent=revealText;spoken=revealText.length;
      speechWidth=talk.offsetWidth;speechHeight=talk.offsetHeight;
    }
  });
}
addEventListener('resize',resized);window.visualViewport?.addEventListener('resize',resized);
(async()=>{
  volume();arrange(true);
  await Promise.all([rig.load('normal'),rig.load('atrest'),document.fonts.ready]);
  ready=true;speak(mind.act('start'));
  requestAnimationFrame(loop);
  await Promise.all(Object.keys(landmarks).filter(n=>!rig.poses[n]).map(n=>rig.load(n)));
})();
