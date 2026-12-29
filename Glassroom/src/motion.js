// Body position is the centre of mass of a standing character. Foot contact
// and the different projected heights of seated poses are handled separately.
function letGo(){
  life.abort();flying=true;saveLanding=true;fallStarted=t;
  launchUntil=0;shakeAt=-5;
  body.vx=clamp(body.vx,-baseH*.35,baseH*.35);
  body.vy=clamp(body.vy,-baseH*.16,baseH*.28);
  body.va*=.43;
}
function land(v){
  flying=false;launchUntil=0;
  const strength=clamp(v/(baseH*3.1),.14,1);
  life.impact(strength);body.vy=0;body.y=homeY;
  body.vx*=.29;body.va*=.19;
  homeX=clamp(body.x+body.vx*.115,...floorLimits());
  if(saveLanding&&desktop){config.x=homeX/W;delete config.y;saveConfig()}
  saveLanding=false;
  sound.play('land',strength*.78,pan());
  if(strength>.46)vibrate(14);
  if(strength>.5){until=Math.min(until,t+.38);stun=Math.max(.34,stun)}
}
function move(dt){
  const b=body,episode=mind.episode,et=mind.episodeTime;
  const shaken=t-shakeAt<.92&&t>=shakeAt;
  const zoom=episode&&(et<1.6||et>6.97&&et<7.5)&&!config.calm;
  const panic=episode&&et>=5.5&&et<7.5;
  const hold=!!drag?.active;
  const tension=mind.gauge*.01,ease=config.calm?.18:1;
  life.tick(dt,episode||hold||shaken||flying||!!reach);
  const turn=life.walk;
  if(hold){
    const duration=(performance.now()-drag.at)/1000;
    life.stance[2]=Math.sin(duration*13)*(.58-.42*Math.cos(duration*4.1))*ease;
    if(duration>1.75&&!drag.wriggled&&!episode){
      drag.wriggled=true;sound.play('breath',.45,pan());
      speak({kind:'idle',text:mind.stage>1?'떨어뜨릴 거면… 다시 잡아 줘.':'발이 안 닿아… 조금만 내려 줘.',mood:'scared',delta:0});
    }
  }
  let pose=t<until&&state!=='normal'?state:life.pose;
  if(mind.stage>=2&&pose==='atrest'&&life.activity==='rest'&&t-talkAt>.9)pose='cling';
  if(reach||drag?.paired)pose='atrest';
  if(shaken||flying||hold)pose='fling';
  if(episode)pose=zoom?'fixate':et<1.6?'hurt':et<7.5?'scream':'hurt';
  if(!rig.poses[pose])pose='atrest';
  const target=zoom?(desktop?1.42:Math.min(H/baseH*1.15,W/baseH*1.3)):episode&&et>=1.6&&et<5.5?1.095:
    panic||flying?(narrow?.77:.9):hold?.96:shaken?.94:1;
  b.zoom=follow(b.zoom,target,dt,zoom?14:10);
  const box=sheets[pose],h=baseH*b.zoom*(box?box[5]:1);
  const w=h*(box?box[3]/box[4]:pose==='fixate'?.914:.6004);
  const gx=clamp((pointer.x<0?0:pointer.x-b.x)/Math.max(125,W*.31),-1,1);
  const gy=clamp((pointer.y<0?0:pointer.y-b.y+h*.30)/Math.max(110,H*.42),-1,1);
  const [lx,ly]=life.eyes(gx,gy);
  lookX=follow(lookX,lx,dt,14);lookY=follow(lookY,ly,dt,14);
  const step=Math.ceil(dt*144);
  const massH=baseH*b.zoom;
  if(turn&&!hold){
    b.vx=(homeX-b.x)/dt;b.x=homeX;b.y=homeY;b.vy=b.a=b.va=0;
  }else for(let i=0;i<step;i++){
    const d=dt/step;
    if(hold){
      const c=Math.cos(b.a),s=Math.sin(b.a),qx=drag.u*w,qy=drag.v*h;
      const armX=qx*c-qy*s,armY=qx*s+qy*c;
      const ax=drag.x-armX,ay=drag.y-armY;
      const pullX=1450*(ax-b.x)-67*(b.vx-armY*b.va);
      const pullY=1450*(ay-b.y)-67*(b.vy+armX*b.va);
      b.vx+=pullX*d;b.vy+=(pullY+baseH*3.9)*d;
      const torque=(armX*pullY-armY*pullX)/(.148*baseH*baseH);
      b.va+=d*(clamp(torque,-115,115)-21*Math.sin(b.a)-7.6*b.va);
    }else if(flying||panic){
      if(panic&&Math.abs(b.vx)<W*.52)b.vx=(b.x>W/2?-1:1)*W*1.15;
      b.vy+=d*(panic?1.35*H:Math.max(H*2.14,baseH*4.5));
      b.vx*=Math.exp(-.68*d);
      b.va+=d*(-b.a*11-b.va*2.7);
    }else{
      let ax=homeX,ay=homeY,k=63,damper=14,angle=0;
      if(reach&&!config.calm){
        ax=clamp(reach.x+w*.187,...floorLimits());
        ay=clamp(reach.y+h*.296,h*.477,homeY);k=84;damper=16;
      }
      if(shaken){
        ax+=Math.sin((t-shakeAt)*22)*Math.min(W*.23,baseH*.42)*ease;
        ay-=Math.abs(Math.sin((t-shakeAt)*19))*H*.153*ease;k=680;damper=31;
        angle=Math.cos((t-shakeAt)*22)*.56*ease;
      }
      if(episode){
        ax=desktop?homeX:W*.5;ay=desktop?Math.min(homeY,H*.56):Math.min(H*.53,homeY);k=58;damper=13;
        if(et>=1.6&&et<5.5)angle+=Math.sin(et*13.5)*.065*ease;
      }
      b.vx+=((ax-b.x)*k-b.vx*damper)*d;b.vy+=((ay-b.y)*k-b.vy*damper)*d;
      b.va+=((angle-b.a)*(shaken?418:98)-b.va*(shaken?22:14))*d;
    }
    b.a=clamp(b.a+b.va*d,-1.42,1.42);
    b.x+=b.vx*d;b.y+=b.vy*d;
    const sn=Math.abs(Math.sin(b.a)),cs=Math.abs(Math.cos(b.a));
    const rx=Math.min(W*.49,Math.hypot(.257*massH*cs,.465*massH*sn)*(hold?.68:1));
    const ry=Math.min(H*.487,Math.hypot(.483*massH*cs,.239*massH*sn)*(hold?.76:1));
    if(zoom)continue;
    if(b.x<rx||b.x>W-rx){
      const left=b.x<rx;b.x=left?rx:W-rx;
      if((left?-1:1)*b.vx>0){
        if((flying||panic)&&!hold)impact(left?1:W-1,b.y-massH*.16,clamp(Math.abs(b.vx)/W*.72,0,1));
        b.vx*=-.54;b.va*=-.56;
      }
    }
    if(b.y<ry){
      b.y=ry;
      if(b.vy<0){
        if((flying||panic)&&!hold)impact(b.x,1,clamp(Math.abs(b.vy)/H*.62,0,1));
        b.vy*=-.43;b.va*=-.61;
      }
    }
    const ground=panic||episode||hold?H:floorY;
    if(b.y>ground-ry){
      b.y=ground-ry;
      if(b.vy>0){
        const speed=b.vy;
        if(flying&&!hold){
          if(speed>baseH*2.4&&t-fallStarted<1.23){
            if(launchUntil>0)impact(b.x,floorY,clamp(speed/H*.54,0,1));
            else sound.play('land',.7,pan());
            b.vx*=.67;b.vy*=-.255;b.va*=-.47;
          }else land(speed);
        }else if(panic){impact(b.x,H-1,clamp(speed/H*.58,0,1));b.vy*=-.58}
        else b.vy=0;
      }
    }
  }
  stun=Math.max(0,stun-dt*3.1);force*=Math.exp(-dt*5.6);
  const energy=ease*(force+(shaken?.63:0)+(episode&&et>=1.6&&et<5.5?.39:0));
  const jitter=ease*(episode&&et<7.5?4:Math.max(0,tension-.68)*3.4);
  const a=(config.calm?b.a*.36:b.a)+rng(-.003,.003)*jitter;
  const planted=!hold&&!flying&&!episode&&!shaken;
  const sole=box?box[6]/box[4]:({joy:.992,hurt:.982,cling:.991})[pose]||1;
  const x=b.x+rng(-1,1)*jitter;
  const y=(planted?b.y+baseH*.5-(sole-.5)*h-life.lift:b.y)+rng(-1,1)*jitter;
  Object.assign(view,{x,y,w,h,a});
  dx.style.width=w+'px';dx.style.height=h+'px';
  dx.style.transform='translate3d('+(x-w/2)+'px,'+(y-h/2)+'px,0) rotate('+a+'rad)'+(turn?.dir<0?' scaleX(-1)':'');
  $('palm').hidden=pose!=='atrest';
  const altitude=Math.max(0,floorY-(y+h*(sole-.5)))/baseH;
  const shadowSize=baseH*(life.sitting?.39:.296)*Math.max(.46,1-altitude*.91);
  shadow.style.width=shadowSize+'px';shadow.style.height=Math.max(7,baseH*.037)+'px';
  shadow.style.opacity=episode?0:Math.max(.12,.86-altitude*.82);
  shadow.style.transform='translate3d('+(x-shadowSize/2)+'px,'+(floorY-Math.max(7,baseH*.037)*.57)+'px,0)';
  rig.render(pose,t,dt,{lookX,lookY,talk:spoken<revealText.length?Math.abs(Math.sin((t-talkAt)*16)):0,
    pain:stun,stress:tension,vx:b.vx/baseH,vy:b.vy/baseH,spin:b.va,tilt:a,still:config.calm,
    walk:turn,stance:life.stance,blink:life.blink});
  room.style.transform=energy>.01?'translate3d('+rng(-10,10)*energy+'px,'+rng(-8,8)*energy+'px,0)':'';
  if(!desktop){
    $('sky').style.transform='translate3d('+(-lookX*9*ease)+'px,'+(-lookY*9*ease)+'px,0)';
    $('heat').style.opacity=clamp((tension-.32)*.86+(episode?.15:0),0,.74);
  }
}
