'use strict';
const $=id=>document.getElementById(id);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)), lerp=(a,b,t)=>a+(b-a)*t;
const rng=(low,high)=>lerp(low,high,Math.random());
const follow=(a,b,dt,k=9)=>lerp(a,b,1-Math.exp(-dt*k));
const rig=new MiraRig($('model')),fx=new Glass(),mind=new MiraMind(),sound=new MiraAudio();
const optKey='glassroom.settings.'+(desktop?'desktop':'room');
const config={muted:false,volume:68,size:100,roam:true,buzz:!!navigator.vibrate,calm:matchMedia('(prefers-reduced-motion:reduce)').matches};
try{Object.assign(config,JSON.parse(localStorage.getItem(optKey)))}catch{}
const saveConfig=()=>{try{localStorage.setItem(optKey,JSON.stringify(config))}catch{}};
let W,H,homeX,homeY,baseH,narrow,sideDock,ready=false,drag=null;
let t=0,prev=0,lookX=0,lookY=0,pointer={x:-1,y:-1},state='normal',until=0,phase='',talkAt=0;
let stun=0,force=0,shakeAt=-5,lastWall=-1,launchUntil=0,dockTop=0,wasHiddenAt=0;
let mini=false,toastTimer,userTimer,shownGauge=-1,lastTap=-1;
let echo=[], reach=null, lastKnock=-5, knockCount=0;
const body={x:0,y:0,vx:0,vy:0,a:0,va:0,zoom:1};
const life=new MiraLife();
let floorY=0,flying=false,deskStart=0,fallStarted=0,saveLanding=false;
const shadow=$('contact');
function floorLimits(){
  const pad=Math.min(W*.42,baseH*.254);
  return [Math.min(W*.5,deskStart+pad),Math.max(W*.5,W-pad)];
}
const view={x:0,y:0,h:0,w:0,a:0};
const dx=$('character'), surface=$('surface'), talk=$('talk'), dock=$('dock'), room=$('room'), form=$('message'), field=$('words'), options=$('options');
const pan=()=>clamp(body.x/W*2-1,-1,1);
function notify(text){
  $('notice').textContent=text;$('notice').classList.add('visible');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').classList.remove('visible'),2200);
}
function me(text){
  $('playerline').textContent=text;$('playerline').classList.add('visible');
  clearTimeout(userTimer);userTimer=setTimeout(()=>$('playerline').classList.remove('visible'),1600);
}
function vibrate(ms){
  if(config.buzz&&navigator.vibrate&&navigator.userActivation?.hasBeenActive)try{navigator.vibrate(ms)}catch{}
}
function arrange(first=false){
  const oldW=W,oldH=H;
  W=Math.round(window.visualViewport?.width||innerWidth);H=Math.round(window.visualViewport?.height||innerHeight);
  $('screen').style.height=H+'px';$('screen').style.width=W+'px';
  narrow=W<620||W/H<.95;
  sideDock=!desktop&&H<=590&&W>H&&!document.body.classList.contains('typing');
  dockTop=mini?H:dock.getBoundingClientRect().top;
  const bottom=desktop||sideDock?H:dockTop;
  const top=desktop?0:narrow?Math.min(H*.19,177):H*.047;
  const avail=Math.max(130,bottom-top);
  baseH=Math.min(W*(desktop?.65:narrow?1.38:.97),H*(desktop?.44:.82),avail*(desktop?.63:.955));
  baseH=Math.min(H*.94,baseH*config.size/100*(desktop?.84:.87));
  deskStart=desktop&&!mini?Math.min(W*.38,$('minimize').getBoundingClientRect().right+7):0;
  floorY=bottom-(desktop?9:sideDock?10:clamp(H*.027,10,28));
  $('ledge').style.top=(floorY-8)+'px';
  if(baseH>floorY-15)baseH=Math.max(110,floorY-15);
  homeX=W*(desktop?.78:sideDock?.43:.494);
  homeY=floorY-baseH*.5;
  if(desktop&&config.x!=null)homeX=config.x*W;
  if(!first&&oldW)homeX=body.x*W/oldW;
  homeX=clamp(homeX,...floorLimits());
  body.x=homeX;body.y=homeY;body.a=body.vx=body.vy=body.va=0;body.zoom=1;
  flying=false;life.abort(3.6);life.trace=[];
  fx.resize(W,H);rig.resize(baseH);drag=null;
}
function updateGauge(){
  const g=Math.round(mind.gauge);
  if(g===shownGauge)return;
  shownGauge=g;$('amount').textContent=g;$('level').textContent=mind.label;
  $('track').setAttribute('aria-valuenow',g);$('fill').style.width=g+'%';
  document.body.dataset.stage=mind.stage;sound.setStress(g);
}
let revealText='',spoken=0,speechWidth=0,speechHeight=0;
function speak(beat){
  if(!beat)return;
  const {text,kind,mood}=beat;
  if(beat.behavior&&!mind.episode){
    if(flying){homeX=clamp(body.x,...floorLimits());flying=false;body.vx=body.vy=0}
    shakeAt=-5;launchUntil=0;life.action(beat.behavior,true);
  }else if(!['idle','start'].includes(kind)&&!(kind==='tap'&&life.activity==='trace')){
    if(life.walk)homeX=body.x;
    life.abort(kind==='recover'?5.9:kind==='tap'?3.3:4.1);
  }
  if(kind!=='tap' && kind!=='idle'){echo=[];reach=null;knockCount=0}
  updateGauge();
  phase=kind;
  if(['break','tear','scream','panic','plead','recover'].includes(kind)){
    sound.play(kind,1,pan());
    if(kind==='break'){
      drag=null;shakeAt=-5;launchUntil=0;force=1;body.vx=body.vy=0;flying=false;
      $('playerline').classList.remove('visible');
      fx.fracture(body.x-baseH*.21,body.y-baseH*.04,1.28,9);vibrate([70,65,100]);
    }else if(kind==='tear'){
      force=.8;fx.burst(body.x,body.y-.2*baseH,'cloth',27,1.46);
    }else if(kind==='scream'){
      force=1.5;vibrate([80,90,100]);
      for(const f of [-1,1]){
        const px=body.x+f*Math.min(baseH*.24,W*.33),py=body.y-baseH*.14;
        fx.fracture(px,py,1.75,5.7);fx.burst(px,py,'glass',19,1.18);
      }
    }else if(kind==='panic'){
      body.vx=(body.x<W*.5?1:-1)*W*1.45;body.vy=-H*.86;body.va=4;
    }else if(kind==='recover'){stun=.08;force=0}
  }
  const isLoud=mind.episode&&['scream','panic','break'].includes(kind);
  state=beat.behavior||kind==='idle'?'normal':({happy:'joy',sad:'hurt',angry:'hurt',scared:'fling',crazy:'normal',normal:'normal'}[mood]||'normal');
  until=t+(kind==='tap'?1.3:kind==='poke'?.61:kind==='grab'?.7:kind==='recover'?5.4:state==='joy'?3:2.65);
  if(kind==='say'&&!beat.behavior&&beat.delta<=-4){fx.burst(body.x,body.y-baseH*.25,'love',7);sound.play('comfort',.56,pan())}
  if(kind==='say'&&beat.delta>=8){stun=.7;force=.36;sound.play('gasp',.64,pan())}
  if(kind==='idle'&&mind.stage>=2){sound.play('tap',.45,pan());fx.ring(body.x-baseH*.13,body.y-baseH*.29,.6)}
  // Lock the final line breaks before revealing the syllables.
  const line=$('line');talk.classList.toggle('loud',isLoud);talk.style.width='';line.textContent=text;
  talk.style.width=(talk.offsetWidth+2)+'px';
  speechWidth=talk.offsetWidth;speechHeight=talk.offsetHeight;
  revealText=text;spoken=0;line.replaceChildren(document.createTextNode(''),document.createElement('span'));
  line.lastChild.style.visibility='hidden';line.lastChild.textContent=text;talkAt=t;
  talk.classList.add('show');
  if(!config.calm)$('speech').animate([{transform:'scale(.84)',opacity:.36},{transform:'scale(1.03)',opacity:1,offset:.68},{transform:'scale(1)'}],{duration:230,easing:'ease-out'});
}
function dialogue(){
  const dt=t-talkAt;
  if(spoken<revealText.length){
    const n=Math.min(revealText.length,1+Math.floor(dt*(mind.episode?35:21)));
    if(n>spoken){
      $('line').firstChild.nodeValue=revealText.slice(0,n);
      $('line').lastChild.textContent=revealText.slice(n);
      if(phase!=='scream'&&n%2===0&&revealText[n-1]!==' ')sound.play('tick',.37,pan());
      spoken=n;
    }
  }
  if(dt>(desktop?6.1:phase==='start'?16:10)&&!mind.episode)talk.classList.remove('show');
  const {x,y,h,w}=view,sw=speechWidth,sh=speechHeight;
  const cheek=x+Math.sin(view.a)*h*.26;
  let ax=cheek+w*.405+14,ay=y-h*.297*Math.cos(view.a)-sh*.56,side='';
  if(ax+sw>W-12){side='left';ax=cheek-w*.381-sw-13}
  if(ax<10||(!desktop&&narrow)||mind.episode&&rig.current==='fixate'){
    ax=x-sw/2;
    ay=y-h*.5-sh-18;side='above';
    if(ay<(narrow?62:22)){
      ay=Math.min((desktop?H:dockTop)-sh-23,y+h*(rig.current==='fixate'?.089:.13));
      side='below';
    }
  }
  if(sideDock&&ax+sw>W*.67){ax=x-w*.31-sw-10;side='left'}
  const lo=ay<90&&(ax<300||ax+sw>W-150)?(narrow?79:96):24;
  const tx=clamp(ax,14,W-14-sw),ty=clamp(ay,Math.min(lo,H-sh-16),Math.max(24,(desktop||sideDock?H:dockTop)-sh-13));
  for(const s of ['above','below','left'])talk.classList.toggle(s,s===side);
  talk.style.transform='translate3d('+tx.toFixed(1)+'px,'+ty.toFixed(1)+'px,0)';
  if($('playerline').classList.contains('visible')){
    const r=$('playerline').getBoundingClientRect();
    if(ty+sh+14>r.top&&ty<r.bottom+10&&tx<r.right+12&&tx+sw+12>r.left)$('playerline').classList.remove('visible');
  }
}
// Knock back from inside. The raised hand follows the last tap as far as the frame allows.
function knock(x,y){
  const gap=t-lastKnock;
  knockCount=gap<.76?knockCount+1:1;lastKnock=t;
  const beat=mind.act('tap','glass');if(!beat)return;
  if(beat.kind==='break'){speak(beat);return}
  const responses=['잠깐. 나도 여기서 두드려 볼게.','두 번. 나한테 보낸 신호지?','똑, 똑, 똑. 우리만 아는 암호다.'];
  if(knockCount===1&&mind.visits===1&&mind.clock<45||knockCount===2||knockCount===3)beat.text=responses[knockCount-1];
  beat.mood='normal';speak(beat);
  reach={x,y,at:t};echo.push({x,y,when:t+.69});
  if(echo.length>7)echo.shift();
  launchUntil=0;shakeAt=-5;flying=false;
}
function touchGlass(){
  const x=view.x-view.w*.188,y=view.y-view.h*.293;
  if(drag?.hit&&drag.spot==='hand'&&!drag.active&&!drag.paired&&performance.now()-drag.at>410){
    drag.paired=true;stun=.12;
    const beat=mind.act('pet');
    if(beat){beat.text=mind.stage<2?'…맞닿았다. 지금은 그냥 이대로 있자.':'너도 손 떼기 싫지? 나만 그래?';beat.mood='normal';speak(beat)}
    fx.ring(x,y,1.2);fx.imprint(x,y,view.h);sound.play('comfort',.45,pan());vibrate(14);
  }
  if(reach&&t-reach.at>2.35)reach=null;
  while(echo.length&&echo[0].when<t){
    echo.shift();
    sound.play('tap',.52,clamp(x/W*2-1,-1,1));fx.ring(x,y,.69);fx.imprint(x,y,view.h);body.va+=.18;
  }
}
function impact(x,y,intensity){
  if(t-lastWall<.115||intensity<.145)return;
  lastWall=t;
  const p=x/W*2-1;
  sound.play('impact',intensity,p);
  force=Math.max(force,intensity*.83);stun=Math.max(stun,intensity*.8);
  fx.ring(x,y,1.7*intensity);fx.burst(x,y,'glass',Math.ceil(15*intensity),1.3);
  if(intensity>.46){
    sound.play('crack',intensity,p);fx.fracture(x,y,1.65*intensity,6);vibrate(40);
  }
  if(!mind.episode&&!drag){
    speak(mind.act('impact',intensity));if(intensity>.53)sound.play('yelp',.83,p);
  }
}
function fling(vx,vy){
  const speed=Math.hypot(vx,vy),s=clamp(speed/(Math.max(W,H)*1.58),.14,1);
  const v=Math.min(1,Math.max(W,H)*2.3/speed);
  body.vx=v*vx;body.vy=v*vy;body.va=clamp(vx/baseH*1.3,-8,8);
  launchUntil=t+.78;shakeAt=-5;flying=true;fallStarted=t;life.abort();
  sound.play('throw',s,pan());speak(mind.act('throw',s));vibrate(26);
}
function shake(){
  shakeAt=t;force=.68;launchUntil=0;flying=false;
  sound.play('shake',.93,pan());sound.play('gasp',.88,pan());vibrate([28,50,32]);
  speak(mind.act('shake'));
}
function poke(x,y,spot){
  stun=1;body.vx+=(body.x-x)*2.1;body.va=clamp((body.x-x)*.023,-2.2,2.2);
  fx.ring(x,y,.83);fx.burst(x,y,'spark',5,.83);vibrate(18);
  sound.play('poke',.77,pan());sound.play('gasp',.63,pan());
  speak(mind.act('poke',spot));
}
const insults=['저리 가.','너 진짜 짜증 나.','시끄러워.','꼴도 보기 싫어.','아무도 너 안 기다려.','넌 여기서 못 나가.'];
let scolds=0;
function act(kind){
  sound.unlock();const {x,y,h}=view;
  switch(kind){
    case 'poke':poke(x+rng(-.064,.045)*h,y-.29*h,'face');break;
    case 'shake':shake();break;
    case 'throw':{
      const dir=body.x>W*.55?-1:body.x<W*.45?1:Math.random()>.5?1:-1;
      fling(dir*W*rng(1.35,1.88),-H*rng(.35,.71));break;
    }
    case 'insult':
      me(insults[scolds++%insults.length]);stun=.68;force=.25;sound.play('send',.76);sound.play('breath',.7,pan());speak(mind.act('insult'));break;
    case 'comfort':case 'pet':
      shakeAt=-5;launchUntil=0;body.vx*=.27;body.vy*=.27;body.va*=.24;
      sound.play('comfort',.76,pan());fx.burst(x,y-.25*h,'love',10);
      if(!mind.episode)sound.play('sigh',.5,pan());speak(mind.act(kind));break;
  }
}
function loop(now){
  if(document.hidden||options.open){prev=now;requestAnimationFrame(loop);return}
  if(desktop&&now-prev<29&&!life.inMotion&&!flying&&!drag&&!mind.episode&&t>=launchUntil&&t-shakeAt>1){requestAnimationFrame(loop);return}
  const dt=clamp((now-prev)/1000,.001,.05);prev=now;t+=dt;
  const beat=mind.tick(dt);if(beat && (beat.kind!=='idle'||!['sleep','sit'].includes(life.activity)))speak(beat);
  move(dt);touchGlass();dialogue();fx.draw(t,dt,config.calm);life.drawHeart();requestAnimationFrame(loop);
}

