// World-space stepping. A planted shoe's x does not depend on the moving pelvis.
// Step lengths are fitted to the destination, including half-steps at both ends.
const easeOut=u=>u*u*(3-2*u);
const clamp01=u=>Math.max(0,Math.min(1,u));
class MiraWalk{
  constructor(from,to,height,tempo){
    this.from=from;this.to=to;this.height=height;this.dir=Math.sign(to-from)||1;
    this.scale=height/1810;
    this.distance=Math.abs(to-from)/this.scale;
    this.count=Math.max(2,1+Math.ceil(this.distance/433));
    this.pitch=this.distance/(this.count-1);
    this.interval=(.414+.054*this.pitch/433)/tempo;
    this.elapsed=0;this.last=0;this.done=false;
    this.duration=this.count*this.interval;
    this.feet=[-42,42];
    this.takeoff=-42;
    this.contact=false;
    this.tick(0);
  }
  tick(dt){
    this.elapsed=Math.min(this.duration,this.elapsed+dt);
    const z=this.elapsed/this.interval;
    const step=Math.min(this.count-1,Math.floor(z)),u=clamp01(z-step);
    this.contact=false;
    if(step!==this.last){
      this.feet[this.last%2]=this.dest(this.last);
      this.takeoff=this.feet[step%2];this.last=step;
    }
    const swing=step%2,progress=easeOut(clamp01((u-.055)/.858));
    const end=this.dest(step);
    this.feet[swing]=this.takeoff+(end-this.takeoff)*progress;
    if(u>=.913&&this.landed!==step){this.contact=true;this.landed=step}
    const weight=Math.sin(Math.PI*progress),stride=Math.min(1,this.pitch/280);
    this.swing=swing;
    this.lift=weight*(68+stride*45);
    this.flex=weight*(.29-.58*progress+.19*Math.sin(Math.PI*progress));
    const a=this.count-1;
    const pos=z<1?z*z*.5:z>a?a-(this.count-z)**2*.5:z-.5;
    this.center=pos*this.pitch;
    this.x=this.from+this.center*this.dir*this.scale;
    this.pace=clamp01(Math.min(z,this.count-z)*1.75);
    this.phase=z*Math.PI;
    this.done=this.elapsed>=this.duration-1e-6;
    return this.x;
  }
  dest(i){return i===this.count-1?this.distance-42:i===this.count-2?this.distance+42:(i+1)*this.pitch}
}
// Affine transform mapping a local attachment point to its parent joint.
function frame(x,y,cx,cy,angle,sx=1,sy=1){
  const c=Math.cos(angle),s=Math.sin(angle),a=c*sx,b=s*sx,d=-s*sy,e=c*sy;
  return [a,b,0,d,e,0,x-a*cx-d*cy,y-b*cx-e*cy,1];
}
function pointAt(m,x,y){return [x*m[0]+y*m[3]+m[6],x*m[1]+y*m[4]+m[7]]}
function alignSegment(ox,oy,ex,ey,x,y,tx,ty){
  const r=Math.atan2(ty-y,tx-x)-Math.atan2(ey-oy,ex-ox);
  return frame(x,y,ox,oy,r,1,Math.hypot(tx-x,ty-y)/Math.hypot(ex-ox,ey-oy));
}
const walkCuts={
 torso:[0,0,702,1024], sleeve:[704,300,252,718], leg:[995,264,203,756], boot:[1220,708,315,313]
};
// A two-link IK chain per leg. The ankle target explicitly includes heel and toe roll.
function assembleWalk(w){
  const near=[],far=[],sn=Math.sin(w.phase),wave=Math.cos(w.phase);
  const hips=857-18*sn*sn+4*Math.sin(w.phase*2);
  const torso=frame(550,hips,444,853,.035+.018*sn+.018*w.pace);
  for(let i=0;i<2;i++){
    const front=i===0,side=front?1:-1, shade=front?1:.72,down=i!==w.swing;
    const ankleAngle=down?0:w.flex;
    const height=down?0:w.lift;
    const ankleX=550+w.feet[i]-w.center;
    const ankleY=1810-164-height-(!front?7:0);
    const hipX=550-side*12,hipY=hips+side*5*sn;
    const dx=ankleX-hipX,dy=ankleY-hipY;
    const d=Math.hypot(dx,dy),thigh=398,shin=414;
    const dot=(thigh**2-shin**2+d*d)/(2*d);
    const flex=Math.sqrt(Math.max(0,thigh**2-dot**2));
    const kneeX=hipX+(dot*dx+dy*flex)/d,kneeY=hipY+(dot*dy-dx*flex)/d;
    const up=alignSegment(1098,314,1094,585,hipX,hipY,kneeX,kneeY);
    const lo=alignSegment(1094,585,1076,957,kneeX,kneeY,ankleX,ankleY);
    const foot=frame(ankleX,ankleY,1304,846,ankleAngle);
    const bucket=front?near:far;
    bucket.push(['leg',up,lo,585,53,shade],['boot',foot,foot,0,0,shade]);
    const [x,y]=pointAt(torso,front?365:555,491);
    const armAngle=-side*.41*wave*w.pace+.075;
    const upper=frame(x,y,840,394,armAngle);
    const [elbowX,elbowY]=pointAt(upper,826,670);
    const sleeve=frame(elbowX,elbowY,826,670,armAngle-.18-side*.12*sn);
    bucket.push(['sleeve',upper,sleeve,670,85,shade]);
  }
  return [...far,near[0],near[1],['torso',torso,torso,0,0,1],near[2]];
}
function walkerHit(w,x,y){
  if(!w)return false;
  if(w.dir<0)x=1-x;
  const qx=550+(x-.5)*1810*.6004,qy=y*1810;
  for(const [key,m1,m2,split] of assembleWalk(w)){
    const [l,top,width,h]=walkCuts[key];
    for(const m of m1===m2?[m1]:[m1,m2]){
      const det=m[0]*m[4]-m[1]*m[3],a=qx-m[6],b=qy-m[7];
      const u=(a*m[4]-b*m[3])/det,v=(b*m[0]-a*m[1])/det;
      if(split&&(m===m1?v>split+35:v<split-35))continue;
      if(u<l||u>=l+width||v<top||v>=top+h)continue;
      if(w.mask[4*(Math.floor(u/3)+512*Math.floor(v*342/1024))+3]>42)return true;
    }
  }
  return false;
}
