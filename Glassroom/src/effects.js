// Transient marks sit in the glass plane, independent of the moving character.
class Glass{
  constructor(){
    this.ca=$('spark').getContext('2d');this.dust=$('dust').getContext('2d');
    this.motes=[];this.list=[];this.cracks=[];this.shock=0;this.dirty=false;
    this.heart=new Path2D('M0 6C-18 -5 -5 -12 0 -5 5 -12 18 -5 0 6Z');
    this.star=new Path2D('M0 -12Q1.2 -1 9 0Q1 1 0 12Q-1 1 -9 0Q-1 -1 0 -12Z');
  }
  resize(w,h){
    const d=Math.min(devicePixelRatio,1.75);
    for(const c of [this.ca,this.dust]){
      c.canvas.width=w*d;c.canvas.height=h*d;c.setTransform(d,0,0,d,0,0);
    }
    this.w=w;this.h=h;
    this.motes=Array.from({length:Math.min(128,Math.round(w*h/7900))},()=>[Math.random()*w,Math.random()*h,Math.random(),Math.random()*6.28]);
  }
  ring(x,y,force=1){
    this.list.push({x,y,life:0,end:.54,force,type:'ring'});
  }
  imprint(x,y,h){
    this.list.push({x,y,life:0,end:3.45,size:h/1619,type:'palm'});
  }
  burst(x,y,type,n=9,s=1){
    for(let i=0;i<n;i++){
      const a=Math.random()*6.283,v=(45+Math.random()*147)*s;
      const heart=type==='love',cloth=type==='cloth';
      this.list.push({x,y,type,vx:Math.cos(a)*v*(heart?.55:1),vy:Math.sin(a)*v*(heart?.36:1)-(heart?110:45),
        gravity:heart?-18:cloth?289:245,spin:Math.random()*12-6,angle:a,life:0,size:(.35+Math.random()*.68)*s,
        color:heart?['#ff95ca','#ffe0ed','#ffb3df'][i%3]:['#fff','#e8c3ff','#d5cbff'][i%3],
        end:(.44+Math.random()*.46)*(heart?1.48:cloth?1.95:1)});
    }
    if(this.list.length>160)this.list.splice(0,this.list.length-160);
  }
  fracture(x,y,size=1,duration=4){
    const paths=new Path2D(),rand=Math.random;
    for(let i=0;i<10;i++){
      let a=i*.628+rand()*.36,px=x,py=y;
      paths.moveTo(px,py);
      for(let j=0;j<7;j++){
        const l=(rand()*22+6)*size;
        a+=rand()*.76-.38;
        px+=Math.cos(a)*l;py+=Math.sin(a)*l;
        paths.lineTo(px,py);
        if(rand()>.39){
          const k=a+(rand()>.5?1:-1)*(.4+rand()*.8);
          paths.lineTo(px+Math.cos(k)*l*.7,py+Math.sin(k)*l*.7);
          paths.lineTo(px+Math.cos(k+.36)*l*1.36,py+Math.sin(k+.36)*l*1.36);
          paths.moveTo(px,py);
        }
        if(j>1&&rand()<.22)break;
      }
    }
    this.cracks.push({paths,x,y,life:0,end:duration});
    if(this.cracks.length>7)this.cracks.shift();
  }
  draw(t,dt,still){
    const {w,h,dust,ca:c}=this;
    if(!desktop&&!still){
      dust.clearRect(0,0,w,h);
      for(const [x,y,k,theta] of this.motes){
        const a=t*(.55+k*.61)+theta,yy=(y+h-t*(4+8*k)%h)%h;
        dust.save();dust.translate(x+Math.sin(a*.8)*14,yy);
        dust.globalAlpha=(.58+.38*Math.sin(a*2))*(.6+k*.4);dust.fillStyle=k>.65?'#ffe1ff':'#ddcaff';
        if(k>.84){const sc=k*(.27+.21*Math.cos(a*2));dust.scale(sc,sc);dust.fill(this.star)}
        else {dust.beginPath();dust.arc(0,0,.46+k*1.8,0,6.283);dust.fill()}
        dust.restore();
      }
    }
    if(this.dirty)c.clearRect(0,0,w,h);
    this.dirty=!!(this.list.length+this.cracks.length);
    this.cracks=this.cracks.filter(f=>{
      f.life+=dt;if(f.life>=f.end)return false;
      c.save();c.globalAlpha=Math.min(.78,(f.end-f.life)*.8);
      const z=Math.min(1,f.life*10);c.translate(f.x,f.y);c.scale(z,z);c.translate(-f.x,-f.y);
      c.strokeStyle='#21063688';c.lineWidth=1.7;c.stroke(f.paths);
      c.translate(.6,-.8);c.strokeStyle='#fff2ff';c.lineWidth=.85;c.stroke(f.paths);c.restore();return true;
    });
    this.list=this.list.filter(p=>{
      p.life+=dt;
      let r=p.life/p.end;if(r>=1)return false;
      c.save();c.globalAlpha=(1-r*r)*.9;
      if(p.type==='palm'){
        c.translate(p.x,p.y);c.scale(p.size,p.size);
        const print=c.createRadialGradient(0,0,3,0,0,136);
        print.addColorStop(0,'#fffaff86');print.addColorStop(1,'#fffaff00');
        c.fillStyle=print;c.fillRect(-145,-145,290,290);
        c.globalAlpha=Math.min(.42,1-r);c.fillStyle='#f3dcff86';c.strokeStyle='#fff4ff';c.lineWidth=1.8;
        for(const [x,y,a,b,theta] of [[0,25,54,43,-.4],[-83,-13,13,31,-.94],[-50,-60,14,42,-.55],[-4,-85,14,44,-.12],[54,-62,14,44,.38],[78,47,14,35,1.38]]){
          c.beginPath();c.ellipse(x,y,a,b,theta,0,6.284);c.fill();
          for(let n=0;n<4;n++){c.beginPath();c.ellipse(x,y,a-n*2.9,b-n*4,theta,2.9,5.76);c.stroke()}
        }
      }else if(p.type==='ring'){
        const radius=p.force*(4+56*Math.sqrt(r));c.translate(p.x,p.y);
        c.lineWidth=2.4*(1-r);c.strokeStyle='#fff';c.beginPath();c.arc(0,0,radius,0,6.284);c.stroke();
        c.fillStyle='#fff4ff2b';c.fill();c.strokeStyle='#e8c4ffb8';c.beginPath();c.arc(0,0,radius*.74,0,6.284);c.stroke();
      }else{
        p.x+=p.vx*dt;p.vy+=p.gravity*dt;p.y+=p.vy*dt;
        c.translate(p.x,p.y);
        c.rotate(p.type==='love'?.35*Math.sin(p.angle+p.life*3.5):p.angle+p.life*p.spin);
        let z=p.size*(1-r*.47);c.scale(z,z);c.fillStyle=p.color;
        if(p.type==='cloth'){
          c.beginPath();c.moveTo(-6,-18);c.lineTo(8,-11);c.lineTo(2,8);c.lineTo(-6,19);c.lineTo(-2,4);c.closePath();
          c.fillStyle='#301839';c.fill();c.strokeStyle='#cc90ef';c.stroke();
        }else if(p.type==='glass'){
          c.beginPath();c.moveTo(0,-12);c.lineTo(4,3);c.lineTo(-4,9);c.closePath();c.fillStyle='#e7e2ff96';c.fill();c.strokeStyle='#fff';c.stroke();
        }else c.fill(p.type==='love'?this.heart:this.star);
      }
      c.restore();return true;
    });
  }
}
