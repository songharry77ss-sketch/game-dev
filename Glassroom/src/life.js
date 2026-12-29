// A small director with interruptible activities. No action advances while paused.
class MiraLife{
  constructor(){
    this.activity='rest';this.since=0;this.end=3.5;this.queue=[];this.past=[];
    this.walk=null;this.first=true;this.lastWalk=-10;this.lastSleep=-36;this.pose='atrest';this.headTurn=0;
    this.nextGaze=1.6;this.glanceX=0;this.glanceY=0;this.glanceEnd=0;this.stance=[0,0,0,0];
    this.lastMove=-5;this.lastNotice=-10;this.lastX=-1;this.lastY=-1;
    this.compression=0;this.bounce=0;this.lift=0;this.trace=[];this.paused=false;
  }
  abort(delay=4){
    this.queue.length=0;this.activity='rest';this.since=t;this.end=t+delay;this.walk=null;
    this.lift=0;this.paused=false;
  }
  impact(amount){this.bounce+=Math.min(1.45,amount)*17}
  get sitting(){return ['sit','sleep','crouch'].includes(this.activity)}
  get inMotion(){return !!this.walk||['jump','bend','crouch'].includes(this.activity)}
  action(what,byPlayer=false){
    const seated=this.sitting,asleep=this.activity==='sleep';
    this.abort();
    if(what==='stop'){
      this.paused=true;this.end=Infinity;this.first=false;return;
    }
    const add=(name,span)=>this.queue.push([name,span]);
    const stand=()=>{add('crouch',.22);add('bend',.19)};
    if(seated&&what!=='sleep'&&what!=='sit'){
      if(asleep)add('sit',.45);
      stand();
    }
    if(['walk','left','right','come'].includes(what)){
      add('turn',.23);add(what,0);
      add(what==='come'?'peek':'pause',what==='come'?2.4:.72);
    }else if(what==='sit'||what==='sleep'){
      if(!seated){add('bend',.21);add('crouch',.24)}
      if(what==='sleep'){
        if(!asleep)add('sit',byPlayer?1.08:3.6);
        add('sleep',byPlayer?22:rng(9,16));add('sit',1.12);
      }else add('sit',byPlayer?13:rng(5,7));
      stand();add(what==='sleep'?'stretch':'pause',what==='sleep'?2.4:1.1);
    }else if(what==='jump'){add('bend',.19);add('jump',.68);add('bend',.16);add('pause',.6)}
    else if(what==='wake')add('stretch',2.5);
    else add(what,({hair:3.85,peek:3.05,wave:2.22,pocket:4.42,stretch:2.74,trace:3.16})[what]||2.5);
    this.past.push(what);if(this.past.length>4)this.past.shift();
    this.explicit=byPlayer;
    this.next();
    if(!byPlayer&&t-talkAt>8&&Math.random()<.39){
      const beat=mind.observe(what==='trace'?'wall':what);
      if(beat)speak(beat);
    }
  }
  next(){
    if(!this.queue.length){
      this.activity='rest';this.since=t;this.end=t+rng(1.25,3.1)*(config.calm?1.6:1);return;
    }
    const [name,seconds]=this.queue.shift();this.activity=name;this.since=t;this.end=t+seconds;
    if(['walk','left','right','come'].includes(name)){
      this.lastWalk=t;
      const [lo,hi]=floorLimits();
      let dir=body.x>(lo+hi)*.5?-1:1;
      const interested=pointer.x>0&&t-this.lastMove<9&&!this.explicit;
      if(interested&&Math.abs(body.x-pointer.x)>.45*baseH){
        const toward=Math.sign(pointer.x-body.x)*(mind.bond<-22&&mind.stage<2?-1:1);
        if((toward>0?hi-body.x:body.x-lo)>baseH*.48)dir=toward;
      }
      const aim=name==='come'?(pointer.x<0?W/2:pointer.x):name==='left'?lo:name==='right'?hi:
        body.x+dir*Math.min(baseH*rng(.78,1.66),(hi-lo)*rng(.39,.7));
      const destination=clamp(aim,lo,hi);
      if(Math.abs(destination-body.x)<baseH*.071){this.next();return}
      this.walk=new MiraWalk(body.x,destination,baseH,rng(.96,1.06)+mind.stage*.056);
      this.end=t+this.walk.duration;
    }
    if(name==='sleep'){this.lastSleep=t;sound.play('sigh',.27,pan())}
    if(name==='jump')sound.play('throw',.2,pan());
    if(name==='trace'){this.trace=[];sound.play('tap',.32,pan())}
    if(['bend','crouch','stretch','pause'].includes(name))this.impact(.12);
  }
  choose(){
    if(this.first){this.first=false;return config.roam?'walk':'hair'}
    const hour=new Date().getHours(),night=hour>=23||hour<6;
    if(mind.idle>(night?28:44)&&t-this.lastSleep>54&&mind.stage<2&&!this.past.includes('sleep'))return 'sleep';
    if(config.roam&&t-this.lastWalk>(mind.stage>=2?12:18))return 'walk';
    const all=['hair','peek','wave','stretch','pocket','sit','trace','hair'];
    if(mind.bond>12)all.push('wave','trace','peek');
    if(t-this.lastMove>12)all.push('pocket','stretch','sit');
    if(mind.stage>1)all.push('trace','peek','pocket');
    if(!config.calm)all.push('jump');
    const choices=all.filter(n=>!this.past.includes(n));
    return choices[Math.floor(Math.random()*choices.length)]||'stretch';
  }
  observePointer(x,y){
    const moved=Math.hypot(x-this.lastX,y-this.lastY);
    if(moved<2)return;
    const absent=t-this.lastMove;
    this.lastX=x;this.lastY=y;this.lastMove=t;this.glanceEnd=0;
    if(drag||options.open||mind.episode||!ready||flying||this.paused||t-this.lastNotice<6)return;
    if(Math.hypot(x-body.x,y-(view.y-view.h*.23))>baseH*.35)return;
    if(this.activity==='sleep'&&t-this.since>1.6){
      this.lastNotice=t;this.action('wake',true);
      const beat=mind.observe('wake');if(beat)speak(beat);
    }else if(absent>5&&this.activity==='rest'&&t-talkAt>5){
      this.lastNotice=t;this.action(mind.stage>1?'peek':'wave');
    }
  }
  tick(dt,blocked){
    this.bounce+=(-192*this.compression-20*this.bounce)*dt;
    this.compression+=dt*this.bounce;
    if(blocked){
      if(this.activity!=='rest'||this.walk)this.abort();
      this.end=Math.max(this.end,t+1.8);
    }else if(!drag&&!this.paused){
      if(this.walk){
        const w=this.walk;homeX=w.tick(dt);
        if(w.contact)sound.play('step',rng(.44,.59),clamp(homeX/W*2-1,-1,1));
        if(w.done){homeX=w.to;this.walk=null;this.next()}
      }else if(t>=this.end){
        if(this.activity!=='rest')this.next();
        else this.action(this.choose());
      }
    }
    if(t>this.nextGaze){
      this.nextGaze=t+rng(1.1,3.05);
      if(!blocked&&t-this.lastMove>.84){
        this.glanceEnd=t+rng(.48,1.75);
        this.glanceX=rng(-.91,.91);this.glanceY=rng(-.58,.47);
      }
    }
    const n=this.activity,age=t-this.since,k=clamp01(age/Math.max(.01,this.end-this.since));
    const env=Math.sin(Math.PI*k);
    const mild=config.calm?.45:1;
    this.lift=0;this.blink=0;this.pose='atrest';
    let swing=0,armY=0,lean=.24*Math.sin(t*1.08);
    if(['sit','sleep','stretch','pocket','peek','hair','bend','crouch','trace'].includes(n))this.pose=n;
    if(n==='sleep'){lean=.28*Math.sin(age*1.32);this.blink=1}
    if(n==='wave'){swing=.208*Math.sin(11.85*age)*Math.sqrt(env);lean=.8*env}
    if(n==='peek')lean=1.15*Math.sin(k*4.5-.56);
    if(n==='pocket')lean=-.74*env;
    if(n==='sit')lean=.58*Math.sin(age*1.85)*env;
    if(n==='turn'){lean=(body.x>W/2?-1:1)*.66;this.blink=Math.sin(k*Math.PI)}
    if(n==='hair'){swing=-.105+.094*Math.cos(age*5);armY=.017*Math.sin(age*4.82);lean=-.56*env}
    if(n==='stretch')lean=-.75*Math.sin(age*2.51);
    if(n==='trace'){
      const u=clamp01((age-.3)/2)*Math.PI*2;
      swing=Math.sin(u)**3*.27;
      armY=-(13*Math.cos(u)-5*Math.cos(2*u)-2*Math.cos(3*u)-Math.cos(4*u))*.0024;
      if(age>.31&&age<2.34){
        this.trace.push([.5-.033+swing*.187,.158+armY+.009*(swing/.27)**2]);
        this.traceUntil=t+2.45;
      }
    }
    if(n==='jump'){
      this.pose='joy';this.lift=baseH*(config.calm?.07:.21)*4*k*(1-k);
      if(k>.93&&this.end!==this.jumpEnd){
        this.jumpEnd=this.end;this.impact(.77);sound.play('land',.56,pan());
      }
    }
    if(this.walk)this.pose='stride';
    this.stance=[swing*mild,armY*mild,this.compression,lean*mild];
  }
  eyes(gx,gy){
    if(this.walk)return [this.walk.pace*.53+gx*this.walk.dir*.3,gy*.4];
    if(this.activity==='hair')return [-.91,.43];
    if(this.activity==='pocket')return [.63,-.7];
    if(this.activity==='sleep')return [0,0];
    if(t<this.glanceEnd)return [this.glanceX,this.glanceY];
    return [gx+.025*Math.sin(21*t),gy+.019*Math.cos(t*15.7)];
  }
  drawHeart(){
    if(!this.traceUntil||t>this.traceUntil||this.trace.length<2)return;
    if(this.activity==='trace')this.tracedAt={...view};
    const v=this.tracedAt;if(!v)return;
    const c=fx.ca;fx.dirty=true;c.save();
    c.beginPath();this.trace.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](v.x+(x-.5)*v.w,v.y+(y-.5)*v.h));
    c.lineWidth=Math.max(1.35,v.h*.005);c.lineCap='round';c.lineJoin='round';
    c.globalAlpha=Math.min(1,this.traceUntil-t);c.strokeStyle='#ffe0fc';c.shadowColor='#e976ef';c.shadowBlur=6;c.stroke();c.restore();
  }
}
