// The chart is drawn in units of 1/1000 of the canvas height. Steering and
// collisions use a separate, resolution-independent channel from -1 to +1.
(() => {
  'use strict';
  const tau = 2 * Math.PI, { sin, cos, abs, min, max } = Math;
  const clamp = (n, low, high) => max(low, min(high, n));
  function random(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }
  function line(c, points, ink, width = 1, closed = false, fill = null) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
    if (closed) c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (ink) { c.strokeStyle = ink; c.lineWidth = width; c.stroke(); }
  }
  function oval(c, x, y, rx, ry, ink, fill, width = 1) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (ink) { c.strokeStyle = ink; c.lineWidth = width; c.stroke(); }
  }
  function grad(c, x0, y0, x1, y1, ...stops) {
    const g = c.createLinearGradient(x0,y0,x1,y1);
    stops.forEach((v,i) => g.addColorStop(i / (stops.length-1), v));
    return g;
  }
  // OffscreenCanvas only caches ink layers. Drawing directly is equivalent on
  // older webviews without it. At most three neighbouring reefs are retained.
  function layer(w,h,density,paint) {
    if (typeof OffscreenCanvas === 'undefined') return paint;
    const surface = new OffscreenCanvas(Math.ceil(w*density),Math.ceil(h*density));
    const cc = surface.getContext('2d');
    if (!cc) return paint;
    cc.scale(surface.width/w,surface.height/h);
    paint(cc);
    return c => c.drawImage(surface,0,0,w,h);
  }
  function water(c,W) {
    const r = random(439);
    const ink = c.createRadialGradient(W*.48,415,0,W*.48,415,max(700,W*.64));
    ['#18566a','#103e55','#0b2a43','#08182e','#050e1c'].forEach((col,i)=>ink.addColorStop(i/4,col));
    c.fillStyle=ink; c.fillRect(0,0,W,1000);
    // Short curved pen strokes follow the current, with a second shadow stroke.
    for (let i=0; i<W*2.6; i++) {
      const x=r()*W, y=r()*1000, len=5+r()*26, a=r()*tau;
      c.strokeStyle=r()>.46?'#93d3c522':'#040e242b';
      c.lineWidth=.5+r();
      c.beginPath();
      for(let j=0;j<=8;j++) c.lineTo(x+j*len/8,y+sin(j*.7+a)*1.6);
      c.stroke();
    }
    const grid=W<880?93:134;
    for (let i=-Math.ceil(W/grid);i<W/grid;i++) {
      const x=W/2+i*grid;
      line(c,[x,0,x,1000],'#bddacf1b');
      for (let y=50;y<1000;y+=grid) {
        line(c,[x-4,y,x+4,y],'#d9dcae4a');
        line(c,[x,y-4,x,y+4],'#d9dcae4a');
      }
    }
    for(let y=50;y<1000;y+=grid) line(c,[0,y,W,y],'#bddacf1b');
    for(let i=0;i<W*24;i++) {
      c.fillStyle = r()>.3 ? '#c5e2d620' : '#0008193a';
      c.fillRect(W*r(),r()*1000,1+r()*1.6,.5+r());
    }
    for(let i=0;i<16;i++) {
      const a=tau*i/16;
      line(c,[W*.835,198,W*.835+cos(a)*W*3,198+sin(a)*W*3],'#d9c58d1c',i%2?.8:1.6);
    }
  }
  function compass(c,x,y,size) {
    c.save(); c.translate(x,y); c.scale(size/100,size/100);
    const g='#edd390', s='#835939', b='#0a2537';
    oval(c,0,0,85,85,'#ba915d', '#091f31dd',2);
    for(const rad of [89,80,69,62,48,18]) oval(c,0,0,rad,rad,g,null,rad===69?2.3:1);
    for(let i=0;i<64;i++) {
      c.rotate(tau/64);
      line(c,[0,-80,0,i%4===0?-69:-75],i%4===0?g:'#c29766',i%4===0?2.4:1.4);
    }
    for(let i=0;i<16;i++) {
      c.rotate(tau/16);
      const l=i%2===0?32:i%4===1?51:76;
      line(c,[0,-l,-10,0,10,0],g,1,true,b);
      line(c,[0,-l,0,0,10,0],s,.8,true,i%2===0?'#b38653':g);
    }
    oval(c,0,0,11,11,g,b,2.5);
    oval(c,0,0,5,5,null,g);
    line(c,[-7,-88,0,-110,7,-88,0,-94],g,1,true,g);
    c.restore();
  }
  function ship(c,t,helm,rescue) {
    const stroke=sin(t*5.8), gold='#e9ba65', ink='#261c1b', cream='#fff3bb';
    // The wake trails the rudder. Oar blades pull through the water on one
    // half of the cycle and lift on the return stroke.
    for(const side of [-1,1]) {
      for(let n=0;n<78;n++) {
        const p=(t*.72+n*.618)%1, y=195*p;
        const x=side*(19+54*p+sin(n*17+p*3)*12) - helm*p*p*91;
        c.globalAlpha=(1-p)*(.45+.35*sin(n*29));
        line(c,[x,y,x+side*(3+p*8),y+4+4*sin(n)],'#dcfff3',1.7+p);
      }
      c.globalAlpha=1;
      for(let n=0;n<4;n++) {
        c.beginPath();c.moveTo(14*side,-35);
        c.quadraticCurveTo(side*(23+n*8),60,side*(80-n*5)-helm*85,179+n*7);
        c.strokeStyle=grad(c,0,-32,0,170,'#bef5de9e','#b9f3dd22','#adf2d400');c.lineWidth=n===0?4:1.6;c.stroke();
      }
    }
    oval(c,2,6,25,67,null,'#05122291');
    for(const side of [-1,1]) {
      for(let n=0;n<9;n++){
        const y=n*8-31, swing=13*stroke+helm*4*side;
        const x=side*(51-abs(swing)*.32+rescue*8);
        const active=cos(t*5.8)>0;
        if(active) line(c,[x-side*3,y+swing,x+side*2,y+swing+2,x+side*7,y+swing+1],'#dffff2ce',2);
        line(c,[side*12,y,x,y+swing],ink,3.5);
        line(c,[side*12,y,x,y+swing],active?'#d59a52':cream,1.8);
        line(c,[x*.84,y+swing*.8,x,y+swing],active?'#ecbe7a':'#fff4c8',3.6);
      }
    }
    function hull(s,fill,outline,width) {
      c.save();c.scale(s,s);c.beginPath();
      c.moveTo(0,-75);
      c.bezierCurveTo(-5,-59,-22,-44,-21,0);
      c.bezierCurveTo(-20,51,-7,63,0,71);
      c.bezierCurveTo(7,63,20,51,21,0);
      c.bezierCurveTo(22,-44,5,-59,0,-75);
      c.closePath();c.fillStyle=fill;c.fill();
      c.lineWidth=width;c.strokeStyle=outline;c.stroke();c.restore();
    }
    hull(1.04,'#502616','#10202a',3);
    hull(.99,grad(c,-22,0,22,0,'#672e21','#a85b29','#6d381d','#381921'), gold,2.4);
    hull(.83,'#40211b','#e59d49',1.6);
    for(let n=0;n<10;n++) {
      const y=n*8-36, x=16-abs(y)*.118;
      line(c,[-x,y,x,y],'#aa6131',5);
      line(c,[-x,y-2,x,y-2],'#e8b56a',1.5);
      for(const side of [-1,1]) oval(c,x*side,y,2.2,2.4,ink,n===8?'#fff2c6':'#e4ad5f');
    }
    for(const side of [-1,1]) {
      line(c,[0,-69,side*31,-14,0,57],'#ecd9a7',1.15);
      oval(c,side*7,-43,3.5,5,gold,cream);
      oval(c,side*7,-45,1.9,2.4,null,ink);
    }
    line(c,[0,-76,0,-55],cream,3);
    line(c,[0,34,0,72],gold,3);
    oval(c,0,46,7.5,8,'#fed27a','#ab3825',1.6);
    oval(c,0,46,3,3,null,cream);
    // Bent linen panels, painted seams and a bronze sun boss on the spar.
    c.save();c.translate(0,-7);c.rotate(.075*helm+.02*sin(t*1.7));
    for(let k=0;k<8;k++){
      const x=k*8-32, bulge=u=>-16*(1-u*u/1024)+sin(t*3+u*.14)*1.5;
      const top=bulge(x),next=bulge(x+8);
      line(c,[x,top-11,x+8,next-11,x+10,next+13,x-2,top+13], '#572e25',.55,true,
        k===0||k===7||k===4||k===3?
        grad(c,0,-27,0,15,'#ff9351','#ba3827','#772226'):grad(c,0,-25,0,13,'#fffbd7','#ffdfa2','#bc8a52'));
    }
    line(c,[-36,-11,36,-11],ink,4);
    line(c,[-36,-12,36,-12],gold,2);
    oval(c,0,-11,5,5,ink,gold,1.5);
    oval(c,0,-11,2,2,null,cream);
    c.restore();
    const flutter=sin(t*4)*3;
    line(c,[0,60,7+flutter,72,17+flutter,82,5,79,0,81],gold,1.2,true,'#c5402e');
  }
  function mountain(c,x,y,size,r) {
    c.save(); c.translate(x,y); c.scale(size,size);
    line(c,[-32,8,-21,-1,-15,-3,0,-26,6,-17,11,-16,17,-5,30,6,13,1,7,5,-4,1,-12,6,-18,3],
      '#372f28',1.35,true,'#b89967');
    line(c,[0,-26,-7,-9,-1,-12,-8,-1,4,-6,13,1,29,6,17,-5,11,-16,6,-17],null,0,true,'#715439');
    line(c,[-15,-3,0,-26,-6,-10,-4,-13,-13,0],null,0,true,'#f0d998');
    for(let i=0;i<10;i++) {
      const u=r()*17;
      line(c,[u-2,-19+u*.92,u+5+r()*3,-8+u*.65],'#442f27',.95);
    }
    c.restore();
  }
  function reef(c,L,seed) {
    const r=random(seed), K=184, H=87+r()*18, phase=r()*tau;
    const shape=[];
    // x=0 is the tip nearest the fairway. Keep it fixed while varying the
    // coastline and its mirrored engraving on the opposing side.
    for(let i=0;i<K;i++) {
      const a=tau*i/K, f=(1-cos(a))*.5;
      const n=sin(7*a+phase)*.1+sin(13*a)*.063+sin(31*a+phase)*.04+(r()-.5)*.09;
      const x=f*L+min(f*L,24)*n*.6;
      const y=H*(sin(a)*(1+n+.13*cos(3*a+phase))+.10*f*sin(5*a+phase)+.07*f);
      shape.push([x,y]);
    }
    c.save();
    c.translate(62,190); c.lineJoin='round'; c.lineCap='round';
    function contour(offset,ink,thick,fill,dy=0) {
      c.beginPath();
      for (const [x,y] of shape) c.lineTo(x+(2*x/L-1)*offset,y*(1+offset/H)+dy);
      c.closePath();
      if(fill){c.fillStyle=fill;c.fill();}
      if(ink){c.strokeStyle=ink;c.lineWidth=thick;c.stroke();}
    }
    contour(38,'#74c6bd60',.9,'#257e8540');
    contour(27,'#69ccc183',1,'#27848766');
    contour(16,'#c6ebd8ae',1.2,'#4aaca4a3');
    contour(8,'#d3ecce99',2,'#93c8b98a');
    contour(1,'#f3f0cd',3.3,'#061d26',5);
    contour(-1,'#17232a',2.8,grad(c,0,-H,0,H,'#f5d488','#d1a469','#bd8d52','#7a4c31'));
    contour(-5,'#f8da93',1.4);
    contour(-11,'#704827',1.35);
    contour(-15,'#fee5a09e',1.1);
    c.save(); c.clip();
    contour(-23,'#402f25a6',.9,'#948058');
    contour(-28,'#f8d99294',1.2,grad(c,0,-H,0,H,'#c5b87d','#9c8c5c','#62553a'));
    for(let i=0;i<L*1.45;i++) {
      const x=r()*L,y=H*(r()*2.5-1.25);
      line(c,[x,y,x+3+r()*12,y-2-r()*6],r()>.4?'#37282758':'#fce4a45c',.9);
    }
    for(let i=0;i<L/45+1;i++){
      const x=29+r()*L,y=(r()-.5)*63;
      for(let j=0;j<4;j++) {
        const u=x+j*6,v=y+r()*6,h=9+r()*13;
        line(c,[u-3,v,u,v-h,u+3,v], '#302c24',.75,true,'#444736');
        line(c,[u-2,v,u,v-h],'#d3bc77',.75);
      }
    }
    const ranges=max(1,Math.floor(L/90));
    for(let i=0;i<ranges;i++) {
      const x=52+(i+r()*.67)*(L-88)/ranges,y=(r()-.45)*88;
      mountain(c,x-16,y-10,.8+r()*.55,r);
      mountain(c,x+18,y+4,.8+r()*.95,r);
    }
    c.restore();
    for(let i=0;i<K;i++) {
      const [x,y]=shape[i], [u,v]=shape[(i+1)%K];
      const k=1+r()*10, dx=(2*x/L-1)*k, dy=y*k/H;
      if(r()<.56) line(c,[x+dx,y+dy,(x+u)*.5+dx,(y+v)*.5+dy], '#fffae4c9',.7+r()*1.8);
      if(r()<.39) oval(c,x+dx*1.8,y+dy*1.8,1+r()*2,1+r(),null,'#f3f4dac2');
      if(r()<.075 && x>32 && abs(y)>40) {
        const xx=x+(2*x/L-1)*20,yy=y+y*21/H;
        oval(c,xx,yy,11,6,'#e0f5daf0','#346b6f',1.2);
        line(c,[xx-8,yy,xx-4,yy-6,xx+6,yy-4,xx+8,yy+2,xx+1,yy+4], '#222a28',1,true,'#886740');
        line(c,[xx-8,yy,xx-4,yy-6,xx+6,yy-4,xx-2,yy],null,1,true,'#eac784');
      }
    }
    c.restore();
  }
  const duration=30, shipY=659, flow=103;
  const route=[-.41,.35,-.16,.44,-.43,.02,.42].map((x,i)=>({
    x, gap:[.395,.38,.35,.35,.335,.31,.31][i], time:(i+1)*4
  }));
  window.makeChart = function makeChart(canvas,onWin) {
    const c=canvas.getContext('2d');
    let clock=0, travel=0, pos=0, vel=0, assists=0, finished=false;
    let idle=6, rescued=-1, rescueAt=-10, blocked=true, direction=0;
    let W=0, scale=0, radius=0, ocean=null;
    const coasts=new Map();
    function step(delta, axis) {
      clock+=delta;
      const steering=abs(axis)>.07;
      idle=steering?0:idle+delta;
      blocked=idle>5.9 && travel<27;
      if(blocked) { vel=0; return; }
      travel=min(duration,travel+delta);
      vel+=(axis*.86-vel)*(1-Math.exp(-9*delta));
      pos=clamp(pos+vel*delta,-.924,.924);
      for(let i=0;i<route.length;i++) {
        const g=route[i], d=travel-g.time;
        if(abs(d)>1.65) continue;
        // The channel narrows towards its centre. Per-gate protection keeps
        // one collision from triggering multiple rescues or trapping the hull.
        const safe=g.gap-.06 + .463*d*d;
        if(rescued!==i && abs(pos-g.x)>safe) {
          rescued=i; assists++; rescueAt=clock;
          direction=pos<g.x?1:-1;
        }
        if(rescued===i) {
          if(clock-rescueAt<.73) {
            const correction=g.x-pos;
            vel=clamp(correction*6,-1,1);
            pos+=correction*(1-Math.exp(-delta*6.5));
          }
          pos=clamp(pos,g.x-safe,g.x+safe);
        }
      }
      if(travel>=duration) {
        finished=true;
        if(typeof onWin==='function') onWin(assists);
      }
    }
    function update(dt, axis, slower) {
      if(finished || !Number.isFinite(dt) || dt<=0) return;
      const input=Number.isFinite(axis)?clamp(axis,-1,1):0;
      // Substeps prevent crossing a reef unseen after a dropped frame.
      let remain=min(dt*(slower ? .5 : 1),duration+1);
      while(remain>1e-9 && !finished) {
        const d=min(1/60,remain);
        step(d,input);
        remain-=d;
        if(blocked) {clock+=remain;break;}
      }
    }
    function subtitle(message) {
      const size=min(W*.042,W<1050?21:24);
      c.save();
      c.font='600 '+size+'px "Malgun Gothic", sans-serif';
      c.textAlign='center'; c.textBaseline='middle';
      const hw=min(W*.48,c.measureText(message).width/2+size*1.12), box=size*1.01;
      c.translate(W*.5,W>1880 ? 778 : 808);
      line(c,[-hw,0,-hw+11,-box,hw-11,-box,hw,0,hw-11,box,-hw+11,box],
        '#dfba79',1.2,true,'#06131cef');
      c.fillStyle='#ffe9be'; c.fillText(message,0,.5,hw*2-size*1.7);
      c.restore();
    }
    function draw() {
      const w=canvas.width, h=canvas.height;
      if(!w || !h) return;
      if(scale!==h/1000 || W!==w*1000/h) {
        W=w*1000/h; scale=h/1000; radius=min(.437*W,705);
        ocean=layer(W,1000,min(1.7,scale),cc=>water(cc,W));
        coasts.clear();
      }
      c.save();
      c.setTransform(scale,0,0,scale,0,0);
      c.lineCap='round'; c.lineJoin='round';
      ocean(c);
      const xOf=x=>W/2+x*radius;
      const yOf=t=>shipY+(travel-t)*flow;
      const x=xOf(pos), s=clamp(W/716,.59,1.12), age=clock-rescueAt;
      const wake=random(194);
      for(let i=0;i<W*.12;i++){
        const u=(wake()*W+sin(clock*.6+i)*4), v=(wake()*1000+travel*85+clock*8)%1000;
        c.globalAlpha=.18+.17*sin(clock*2+i*5);
        line(c,[u,v,u+5,v-1.5,u+11,v+1,u+18,v],'#acece3',1.4);
      }
      c.globalAlpha=1;
      // A dashed pilot line threads the openings. Its buoy, the rock tips
      // and the collision centres all share the same coordinates.
      let previous={x:0,time:0};
      c.beginPath(); c.moveTo(xOf(0),yOf(0));
      for(const p of route) {
        const mid=yOf((previous.time+p.time)/2);
        c.bezierCurveTo(xOf(previous.x),mid,xOf(p.x),mid,xOf(p.x),yOf(p.time));
        previous=p;
      }
      c.lineTo(xOf(previous.x),yOf(36));
      c.setLineDash([3,12]); c.strokeStyle='#ffd484ab'; c.lineWidth=2.2;c.stroke(); c.setLineDash([]);
      const next=route.find(g=>g.time>travel+.04);
      for(let i=0;i<route.length;i++) {
        const g=route[i],y=yOf(g.time);
        if(y < -190 || y>1190) {coasts.delete(i);continue;}
        if(!coasts.has(i)) {
          coasts.set(i,[-1,1].map(side=>{
            const shore=xOf(g.x+g.gap*side), span=side<0?shore:W-shore;
            const length=max(185,span+35+min(175,span*.35));
            const stamp=layer(length+124,380,min(scale,1.75),cc=>reef(cc,length,129+i*243+side*31));
            return {side,shore,stamp};
          }));
        }
        for(const {side,shore,stamp} of coasts.get(i)) {
          c.save(); c.translate(shore,y);c.scale(side,1);c.translate(-62,-190);stamp(c);c.restore();
          for(let j=0;j<5;j++){
            const f=(clock*.56+j*.2)%1;
            c.globalAlpha=.82*(1-f);
            const a=shore-side*(3+f*19),b=y+sin(j*17+clock*.42)*23;
            line(c,[a+side*3,b-7,a,b,a+side*3,b+7],'#fffbdb',1.65);
          }
          c.globalAlpha=1;
        }
        if(g.time-travel>.55) {
          c.save();c.translate(xOf(g.x),y);
          const size=(g===next?13:9)*max(.8,s);
          oval(c,0,0,size*1.8,size*1.8,'#ffe6a67d','#0a3146ab',1.6);
          line(c,[0,-size,size*.73,0,0,size,-size*.73,0],'#fff3c2',1.7,true,'#dea852');
          if(g===next) {
            const p=clock%1;
            c.globalAlpha=1-p;
            oval(c,0,0,size*(1.8+p),size*(1.8+p),'#ffdf88',null,1.8);
          }
          c.restore();
        }
      }
      // A quiet gilt border and vignettes leave room for the host controls.
      c.fillStyle=grad(c,0,0,0,170,'#020914dd','#050e1a7f','#050e1a00');c.fillRect(0,0,W,170);
      c.fillStyle=grad(c,0,795,0,1000,'#030c1700','#050e1a77','#020914c9');c.fillRect(0,795,W,205);
      for(const side of [-1,1]){
        const u=side===-1?7:W-7;
        line(c,[u,0,u,1000],'#d6b16b77',1.4);
        for(let v=0;v<1000;v+=20) line(c,[u,v,u-side*(v%100===0?9:4),v],'#deb56b88',1);
      }
      compass(c,W*.835,198,min(79,W*.089));
      // The oars quicken and glowing rings spread from the ship on a rescue.
      if(age<1.18) {
        for(let i=0;i<3;i++) {
          const f=clamp(age*1.12-i*.14,0,1);
          c.globalAlpha=1-f;
          oval(c,x,shipY,(34+104*f)*s,(53+96*f)*s,'#ffdc83',null,3.8*(1-f)+.1);
        }
        c.globalAlpha=1;
      }
      c.save(); c.translate(x,shipY+sin(clock*2.8)*2);c.rotate(vel*.47+sin(clock*1.9)*.022);
      c.scale(s,s); ship(c,clock+min(1,age)*1.1,vel,clamp(1-age,0,1));c.restore();
      if(blocked) {
        subtitle(next && next.x<pos?'다몬  ·  왼쪽으로 키를 돌려요!':'다몬  ·  오른쪽으로 키를 돌려요!');
      } else if(age<1.65) {
        subtitle(direction>0?'다몬  ·  오른쪽으로 밀어낼게요!':'다몬  ·  왼쪽으로 밀어낼게요!');
      } else if(travel>28.6) {
        subtitle('다몬  ·  해협을 빠져나왔습니다!');
      }
      c.restore();
    }
    return { update, draw, getProgress:()=>travel/duration };
  };
})();
