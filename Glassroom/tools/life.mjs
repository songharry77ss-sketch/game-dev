import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
const err=[];
try{
  const p=await browser.newPage({viewport:{width:1190,height:810},deviceScaleFactor:1});
  p.on('pageerror',e=>err.push(e.message));
  p.on('console',c=>{if(c.type()==='error')err.push(c.text().slice(0,300))});
  await p.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.nextFrame=fn;return 1}});
  await p.goto(new URL('../MIRA.html',import.meta.url).href);
  await p.waitForFunction('ready && !!rig.poses.stride && Object.keys(rig.poses).length===18',null,{polling:80});
  const sim=async(secs,command=null)=>p.evaluate(([secs,command])=>{
    if(command){field.value=command;form.requestSubmit()}
    const start=t;
    while(t-start<secs-.0001){loop(prev+1000/30)}
    return {name:life.activity,pose:rig.current,step:life.walk?.last,feet:life.walk?.feet,x:body.x,y:body.y,floor:floorY,h:baseH,grounded:Math.abs(body.y-homeY)<2,gl:rig.gl?.getError()};
  },[secs,command]);
  async function shot(name,full=false){
    const clip=await p.evaluate(()=>({x:Math.max(0,view.x-220),y:Math.max(0,floorY-baseH*1.13),width:440,height:baseH*1.17}));
    await p.screenshot({path:'check/'+name+'.jpg',quality:94,...full?{}:{clip}});
  }
  let r=await sim(4.15);console.log('first free motion',r);assert.equal(r.pose,'stride');
  for(let i=0;i<6;i++){await shot('step'+i);r=await sim(.1);console.log(i,r.x,r.feet)}
  let s=await sim(4.7);console.log(s);
  for(const [command,pose,secs] of [['왼쪽으로 가','stride',.58],['오른쪽으로 가','stride',.52],['앉아','sit',.91],['낮잠 자','sleep',1.65],['일어나','stretch',1.91],['머리 정리해','hair',1.52],['빼꼼','peek',1.26],['손 흔들어','atrest',1.2],['점프해','joy',.46]]){
    let r=await sim(secs,command);console.log(command,r.name,r.pose,r.gl);await shot(command==='왼쪽으로 가'?'left':pose);
    assert.equal(r.pose,pose);assert.equal(r.gl,0);
  }
  await sim(1.2);await p.evaluate(()=>life.action('trace',true));await sim(2.42);await shot('trace');
  await p.evaluate(()=>life.action('pocket',true));await sim(.74);await shot('pocket');
  await p.evaluate(()=>life.action('sit',true));await sim(.28);await shot('crouch');
  await sim(1,'멈춰');let stopped=await sim(5);await sim(4);assert.equal(stopped.x,(await sim(.2)).x);
  await p.evaluate(()=>{body.y=baseH*.5;body.vy=0;letGo()});
  const falling=await sim(.12);assert(!falling.grounded);assert(falling.y>falling.h*.5);
  const landed=await sim(2.5);assert(landed.grounded);
  console.log('landing',landed);
  // Exercise an unattended minute at night or during the day, independently of the wall clock.
  const routine=await p.evaluate(()=>{
    mind.reset();life.abort(.2);life.lastSleep=t-90;life.past.length=0;
    const old=rig.render,poses=[];
    rig.render=pose=>{rig.current=pose};
    for(let i=0;i<1640;i++){
      t+=.05;mind.tick(.05);move(.05);
      if(poses.at(-1)!==life.activity)poses.push(life.activity);
      if(!Number.isFinite(body.x+body.y+view.w+view.h)||body.x<0||body.x>W)throw Error('Invalid position');
    }
    rig.render=old;return poses;
  });
  console.log('idle',routine.join(' '));assert(routine.includes('walk'));assert(routine.includes('sleep'));
  console.log('errors',err);assert.deepEqual(err,[]);
}finally{await browser.close()}
