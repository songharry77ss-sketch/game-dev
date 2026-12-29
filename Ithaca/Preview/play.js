(() => {
'use strict';
const $ = id => document.getElementById(id);
const game=$('game'),stage=$('stage'),hud=$('hud'),menu=$('settings'),water=$('sea'),cinders=$('embers'),ctx=cinders.getContext('2d');
const arrow='<svg viewBox="0 0 46 14" aria-hidden="true"><path d="M0 7h44M36 1l8 6-8 6"/></svg>';
const mark=$('emblem').innerHTML;
const speak=(who,what,control)=>'<div class="caption" aria-live="polite"><div class="speaker">'+who+'</div><p>'+what+'</p>'+control+'</div>';
const next=(word='계속')=>'<button class="next" data-go="next">'+word+' <kbd>Enter</kbd> 〉</button>';
const help='<button class="hint" data-go="hint"><kbd>H</kbd> 힌트</button>';
const action=(text,fill='')=>'<button class="act" data-go="action"><kbd>E</kbd>'+text+fill+'</button>';
const row=s=>'<div class="buttons">'+s+'</div>';
const legend=(chapter,goal)=>mark+'<div><small>'+chapter+'</small><strong>'+goal+'</strong></div>';
const keys=new Set(), clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
let scene,age=0,chart=null,taps=0,cleared=0,progress=0,markerX=.5,markerY=.5,toastTime=0,assist=0;
let cutting=false,press=0,drag=0,notice=false;
const sparks=Array.from({length:65},()=>[Math.random(),Math.random(),Math.random()*.9+.25,Math.random()*6]);
const story={
 intro:['shore','트로이 해안  ·  전쟁이 끝난 새벽','내가 이타카를 떠날 때 아들은 걸음마도 떼지 못했다.<br>열 해가 흘렀다. 오늘, 드디어 집으로 간다.','오디세우스로 시작'],
 oath:['shore','에우리로코스  ·  부선장','배를 밀어라! …잠깐, 맨 앞에 노가 하나 남았잖아.<br>다몬은 어디 있지?','다몬을 찾는다'],
 reply:['beach','오디세우스','두 번. 우리 배에서 쓰는 신호다.<br>살아 있다는 뜻이지.','답신 준비'],
 friend:['wreck','다몬  ·  노잡이','선장님! 이 줄부터 끊어 주세요.<br>파도가 칠 때마다 돛대가 다리를 짓눌러요.','밧줄 살피기'],
 saved:['wreck','다몬','제 노는 아직 있습니까?<br>집에 갈 때는 제가 첫 노를 젓기로 했잖아요.','배로 부축한다'],
 cast:['voyage','오디세우스','다몬, 맨 앞자리는 네 거다.<br>저 바위들만 넘으면 고향으로 가는 바다다.','출항 준비'],
 helm:['voyage','다몬','뱃머리를 암초 사이로 돌리세요.<br>너무 붙으면 제가 노로 밀어낼게요.','키 잡기'],
 final:['voyage','다몬','아드님이 선장님을 알아볼까요?','대답한다'],
 answer:['voyage','오디세우스','글쎄. 내가 그 애를 알아볼지가 더 걱정이구나.','수평선 너머로']
};
function showTip(str,s=3.3){
 $('toast').textContent=str;$('toast').classList.toggle('show',!!str);toastTime=s;
}
function reset(){keys.clear();drag=0;press=0;if(!$('tap').checked)cutting=false}
function change(name){
 reset();scene=name;game.dataset.scene=name;age=0;notice=false;progress=0;cutting=false;showTip('');
 let content='',top='',pic=story[name]?.[0]||'shore';
 if(name==='home'){
   chart=null;taps=0;assist=0;cleared=0;
   top=mark+'<div class="loc">PROLOGUE</div>';
   content='<div class="title"><div class="letters">RETURN TO</div><h1>ITHACA</h1><div class="kr">이타카로의 귀환</div><div class="eyebrow">프롤로그 <i></i> 마지막 승선자</div><button class="primary" data-go="next">여정 시작'+arrow+'</button></div><div class="foot"><kbd>Enter</kbd> &nbsp; 시작하기　 ·　 무음 플레이 시안</div>';
 }else if(story[name]){
   const [,person,line,btn]=story[name];
   content=speak(person,line,next(btn));
   top=legend(name==='final'||name==='answer'?'에 게 해':'프 롤 로 그',name==='intro'?'열 번째 여름':pic==='voyage'?'첫 항해':'마지막 승선자');
 }else if(name==='search'){
   pic='beach';markerX=.41;markerY=.49;
   top=legend('01　탐색','다몬의 신호 찾기');
   content='<div class="beacon" id="flash"></div><div id="aim"></div>'+speak('오른쪽  ·  금속이 두 번 울린다','두 번 반짝이는 곳을 찾아보세요.',row('<button class="sub" data-go="action">클릭 또는 방향키 + E</button>'+help));
 }else if(name==='signal'){
   pic='beach';top=legend('02　답신','방패를 두 번 쳐서 응답하기');
   content='<div class="beacon" id="flash"></div>'+speak('이타카 선단의 신호','같은 횟수로 대답하세요.','<div class="dots"><i></i><i></i></div>'+row(action('방패 치기')+help));
 }else if(name==='cut'||name==='moor'){
   const rescue=name==='cut';pic=rescue?'wreck':'voyage';
   top=legend(rescue?'03　구조':'04　출항',rescue?'다몬을 옥죈 밧줄 끊기':'배를 묶은 밧줄 끊기');
   content='<div class="beacon" id="flash"></div>'+speak(rescue?'오디세우스':'에우리로코스',rescue?'움직이지 마라. 내 칼이 더 빠르니.':'전원 승선했습니다. 마지막 줄만 남았습니다.',row(action('<span id="holdText"></span>','<span id="fill"></span>')+help));
 }else if(name==='chart'){
   pic='';top=legend('05　조타','암초 사이로 빠져나가기');
   content='<div class="steer"><button class="sub" data-go="left">←　좌현 <kbd>A</kbd></button><button class="sub" data-go="right"><kbd>D</kbd> 우현　→</button></div>';
   chart=window.makeChart(water,n=>{assist=n;cleared=1});
 }else if(name==='done'){
   pic='voyage';top=mark+'<div class="loc">ITHACA</div>';
   const record=assist?'다몬이 노로 배를 밀어 암초를 '+assist+'번 피했습니다.':'한 번도 암초에 부딪히지 않고 통과했습니다.';
   content='<div class="outro"><div class="eyebrow">프롤로그　 ·　 완료</div><h2>마지막 승선자</h2><p>빈 노에 주인이 돌아왔습니다.<br>'+record+'</p><p>다음 장　·　거인의 섬</p><button class="sub" data-go="next">처음으로 돌아가기</button></div>';
 }
 hud.innerHTML=top;stage.innerHTML=content;
 water.hidden=scene!=='chart';cinders.hidden=!['home','intro','oath','search','signal','reply','friend','cut','saved'].includes(name);
 Array.from($('art').children).forEach(el=>el.classList.toggle('active',el.id===pic));
 $('bar').style.width='0';renderPrompt();place();
}
const order=['home','intro','oath','search','reply','signal','friend','cut','saved','cast','moor','helm','chart','final','answer','done'];
function advance(){change(order[(order.indexOf(scene)+1)%order.length])}
function renderPrompt(){
 if($('holdText'))$('holdText').textContent=$('tap').checked?(cutting?'취소하기':'한 번 눌러 자르기'):'길게 눌러 자르기';
}
function spot(){
 const [id,x,y,anchor]=scene==='cut'?['wreck',.422,.538,.4]:scene==='moor'?['voyage',.334,.676,innerWidth<=innerHeight ? .334 : .28]:['beach',.756,.54,.76];
 const img=$(id),ratio=img.naturalWidth/(img.naturalHeight||1)||2.345;
 const w=Math.max(innerWidth,innerHeight*ratio),h=w/ratio;
 return [(innerWidth-w)*anchor+x*w,(innerHeight-h)*.5+y*h, w];
}
function near(){
 const [x,y,w]=spot();
 return Math.hypot(x-markerX*innerWidth,y-markerY*innerHeight)<clamp(.075*w,51,innerWidth*.205);
}
function place(){
 const flash=$('flash'),aim=$('aim');
 if(flash){const [x,y]=spot();flash.style.left=x+'px';flash.style.top=y+'px'}
 if(aim){aim.style.left=(markerX*100)+'%';aim.style.top=(markerY*100)+'%';aim.classList.toggle('locked',near())}
}
function hint(){
 if(scene==='search'){
  const [x,y]=spot();markerX=x/innerWidth;markerY=y/innerHeight;place();
  showTip('잔해 속 청동 방패에 시선을 맞췄어요. E로 확인하세요.');
 }else if(scene==='signal')showTip(taps?'한 번 더 두드리세요.':'E 또는 방패 치기를 두 번 누르세요.');
 else if($('fill'))showTip($('tap').checked?'E를 한 번 누르면 자동으로 줄을 자릅니다.':'E 또는 자르기 버튼을 금색 선이 찰 때까지 계속 누르세요.');
 else if(scene==='chart')showTip('좌우로 방향을 바꿔 섬과 섬 사이의 푸른 바다로 가세요.');
}
function act(){
 if(menu.open)return;
 if(scene==='search'){
   if(near())advance();else showTip('여기에는 아무도 없군. 오른쪽 잔해를 살펴보자.');
 }else if(scene==='signal'){
   document.querySelectorAll('.dots i')[taps]?.classList.add('hit');taps++;
   if(taps>=2)advance();else showTip('한 번 더',1);
 }else if($('fill')){
   cutting=$('tap').checked?!cutting:true;renderPrompt();
 }else if(scene!=='chart')advance();
}
function pause(){
 if(menu.open){menu.close();document.activeElement?.blur();return}
 reset();menu.showModal();
}
$('pause').onclick=pause;$('resume').onclick=pause;$('home').onclick=()=>{pause();change('home')};
menu.addEventListener('close',()=>document.activeElement?.blur());
$('tap').onchange=()=>{cutting=false;progress=0;renderPrompt()};
$('motion').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
$('motion').onchange=()=>{document.body.classList.toggle('still',$('motion').checked);ctx.clearRect(0,0,innerWidth,innerHeight)};
$('motion').onchange();
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await game.requestFullscreen()}catch{showTip('브라우저에서 전체 화면을 허용해 주세요.')}};
function mouseAim(e){
 markerX=e.clientX/innerWidth;markerY=e.clientY/innerHeight;place();
}
game.addEventListener('pointermove',e=>{
 if(scene==='search'&&!menu.open&&!e.target.closest('button'))mouseAim(e)
});
game.addEventListener('pointerdown',e=>{
 if(menu.open||e.button!==0||e.target.closest('nav'))return;
 const b=e.target.closest('[data-go]'),id=b?.dataset.go;
 if(id==='left'||id==='right'){
   drag=id==='left'?-1:1;b.setPointerCapture(e.pointerId);return;
 }
 if(id==='action'&&$('fill')){
   b.setPointerCapture(e.pointerId);press=e.pointerId;act();return;
 }
 if(!id&&scene==='search'){mouseAim(e);act()}
 else if(!id&&scene==='signal')act();
 else if(!id&&$('fill')){
   const [x,y,w]=spot();if(Math.hypot(x-e.clientX,y-e.clientY)<w*.075){press=e.pointerId;act()}
 }
});
stage.addEventListener('click',e=>{
 const id=e.target.closest('[data-go]')?.dataset.go;
 if(id==='hint')hint();else if(id==='next'||(id==='action'&&(!$('fill')||e.detail===0)))act();
});
function release(e){drag=0;if(e.pointerId===press){press=0;if(!$('tap').checked)cutting=false}}
window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
const interaction=['Enter','Space','KeyE'],move=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS'];
window.addEventListener('keydown',e=>{
 if(menu.open||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='Escape'){e.preventDefault();pause();return}
 if(e.code==='KeyH'){hint();return}
 if(!move.includes(e.code)&&!interaction.includes(e.code))return;
 if((e.code==='Enter'||e.code==='Space')&&e.target.matches('button:focus-visible'))return;
 e.preventDefault();if(e.repeat)return;
 keys.add(e.code);if(interaction.includes(e.code)){act()}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);if(interaction.includes(e.code)){if(!$('tap').checked)cutting=false}});
window.addEventListener('blur',reset);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scene==='chart'&&!menu.open)pause()});
function resize(){
 const r=Math.min(devicePixelRatio||1,1.5);
 for(const el of [cinders,water]){el.width=Math.round(innerWidth*r);el.height=Math.round(innerHeight*r)}
 ctx.setTransform(r,0,0,r,0,0);place();
}
window.addEventListener('resize',resize);
for(const img of $('art').children)img.addEventListener('load',place);
function drawAsh(){
 if(cinders.hidden||$('motion').checked)return;
 ctx.clearRect(0,0,innerWidth,innerHeight);
 for(const [a,b,v,p] of sparks){
   const x=(a*innerWidth+innerWidth-((age*31*v)%innerWidth)+Math.sin(age+p)*9)%innerWidth;
   const y=innerHeight-((b*innerHeight+age*26*v)%innerHeight);
   ctx.fillStyle='rgba(255,165,84,'+(.30+.23*Math.cos(age*2+p))+')';
   ctx.beginPath();ctx.ellipse(x,y,2.7*v,.85*v,.49,0,Math.PI*2);ctx.fill();
 }
}
const down=(a,b)=>Number(keys.has(a)||keys.has(b));
let last=performance.now();
function frame(now){
 const dt=Math.min(.06,(now-last)/1000);last=now;
 if(!menu.open){
   age+=dt;if(toastTime>0&&(toastTime-=dt)<=0)showTip('');
   const x=drag||down('ArrowRight','KeyD')-down('ArrowLeft','KeyA'),y=down('ArrowDown','KeyS')-down('ArrowUp','KeyW');
   if(scene==='chart'){
     chart.update(dt,x,$('slow').checked);chart.draw();
     $('bar').style.width=chart.getProgress()*100+'%';
     for(const btn of stage.querySelectorAll('button'))btn.classList.toggle('on',btn.dataset.go===(x<0?'left':x>0?'right':''));
     if(cleared){cleared=0;advance()}
   }else if(scene==='search'){
     if(x||y){markerX=clamp(markerX+x*dt*.5,.02,.98);markerY=clamp(markerY+y*dt*.62,.06,.93);place()}
     if(age>9&&!notice){notice=true;showTip('반짝이는 방패를 클릭하세요. H를 누르면 위치를 짚어 드립니다.',5)}
   }else if($('fill')){
     progress=clamp(progress+dt*(cutting?1/1.25:-2.3),0,1);
     $('fill').style.width=progress*100+'%';
     if(progress>=1)advance();
     else if(age>8&&!notice){notice=true;hint()}
   }
   drawAsh();
 }
 requestAnimationFrame(frame);
}
resize();change('home');requestAnimationFrame(frame);
})();
