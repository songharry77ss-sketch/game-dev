// Run with node --test Ithaca/Tests/web-duel.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel } from '../Arena/duel.mjs';

const frame = 1/60;
test('one late shield edge survives release, unthreatened guard clears',()=>{
  const d=close();
  windup(d);
  d.Step(frame,0,0,0,false,false,false,false,false,true);
  for(let j=0;j<15&&!d.HitSerial;j++)step(d);
  assert.equal(d.LastEvent,'parry');
  assert.equal(d.Hero.hp,100);
  d.Reset(0,0,2);
  step(d,{guard:true});step(d);
  assert.equal(d.Hero.action,'idle');
});
function step(d,{x=0,z=0,yaw=0,light=false,heavy=false,guard=false,dodge=false,sprint=false}={}) {
  d.Step(frame,x,z,yaw,light,heavy,guard,dodge,sprint);
}
function close(veteran=false) {
  const d = new Duel();
  d.Veteran=veteran;
  d.Reset(0,0,1);
  d.Enemies[0].x=0;
  d.Enemies[0].z=Math.fround(1.8);
  return d;
}
function windup(d) {
  for (let i=0;i<240;i++) {
    const e = d.Enemies[0];
    if (e.action==='enemy' && e.phase>.43) return;
    step(d);
  }
  assert.fail('missing attack telegraph');
}
function firstContact(d,keys={}) {
  const count=d.HitSerial;
  for (let i=0;i<240 && d.HitSerial===count;i++) step(d,keys);
  assert.equal(d.HitSerial,count+1);
}
function snapshot(a) {
  return [a.x,a.z,a.yaw,a.hp,a.stamina,a.phase,a.speed,a.action,a.combo];
}

test('Default two-enemy encounter, staggered attacks, defeat and retry',()=>{
  const d = new Duel();
  assert.deepEqual(d.Enemies.map(e=>e.z),[6,10]);
  const events=[], attackers=new Set();
  for (let i=0;i<720;i++) {
    const before=d.HitSerial;
    step(d);
    const active = d.Enemies.filter(e=>e.action==='enemy');
    assert.ok(active.length<=1);
    if (active.length) attackers.add(active[0]);
    if (before!==d.HitSerial) {
      assert.equal(d.LastEvent,'hit');
      assert.equal(d.LastVictim,d.Hero);
      events.push(i);
    }
  }
  assert.equal(attackers.size,2);
  assert.deepEqual(events,[133,255,341,426,512,597]);
  assert.ok(d.Lost && !d.Won);
  assert.equal(d.Hero.action,'dead');
  assert.equal(d.Hero.phase,1);
  d.Reset(0,0,2);
  assert.deepEqual(d,new Duel());
  for (let i=0;i<900 && !d.Won && !d.Lost;i++) {
    const closeEnough=d.Enemies.some(e=>e.hp>0 && Math.hypot(e.x-d.Hero.x,e.z-d.Hero.z)<2.65);
    step(d,{light:closeEnough && i%20===0,z:closeEnough ? 0 : 1});
  }
  assert.ok(d.Won && !d.Lost);
  assert.ok(d.Enemies.every(e=>e.hp===0 && e.action==='dead'));
});

test('Buffered three-strike chain, contact phase and persistent defeat pose',()=>{
  const d = close();
  step(d,{light:true});
  const log=[];
  for (let i=0;i<120;i++) {
    const before=d.HitSerial;
    step(d,{light:i===11 || i===30});
    if (before!==d.HitSerial) {
      assert.ok(d.Hero.phase>=.48 && d.Hero.phase<=.62);
      assert.equal(d.LastVictim,d.Enemies[0]);
      log.push([d.Hero.combo,d.Enemies[0].hp]);
    }
  }
  assert.deepEqual(log,[[1,51],[2,28],[3,0]]);
  assert.equal(d.Hero.stamina,64);
  assert.equal(d.Enemies[0].phase,1);
  assert.ok(d.Won);
  d.Reset(0,0,1);
  step(d,{light:true});
  d.Step(.5);
  assert.equal(d.HitSerial,0);
});

test('Three taps at 0, 100 and 200 ms reserve and consume exactly three strokes at 30/60/120 Hz',()=>{
  for(const hz of [30,60,120]) {
    const d=close();
    for(let i=0;i<hz;i++) {
      d.Step(1/hz,0,0,0,i===0 || i===hz/10 || i===hz/5);
      if(i===hz/10) assert.equal(d.BufferedLights,1);
      if(i===hz/5) assert.equal(d.BufferedLights,2);
      if(i===hz/2) assert.deepEqual([d.Hero.combo,d.BufferedLights],[2,1]);
    }
    assert.deepEqual([d.Won,d.HitSerial,d.BufferedLights,d.Hero.stamina],[true,3,0,64]);
  }
  const air=new Duel();
  for(let i=0;i<60;i++) step(air,{light:i<36});
  assert.deepEqual([air.Hero.combo,air.BufferedLights],[3,0]);
  for(let i=0;i<18;i++) step(air);
  assert.equal(air.Hero.action,'idle');
});

test('Pending cuts clear on defense, heavy, shield bounce, low stamina, hit, terminal states and reset',()=>{
  for(const cancel of ['guard','dodge','heavy','shield','win','reset','tired']) {
    const d=close(cancel==='shield');
    if(cancel==='win') d.Enemies[0].hp=1;
    if(cancel==='tired') d.Hero.stamina=14;
    for(let i=0;i<13;i++) step(d,{light:i%6===0});
    assert.equal(d.BufferedLights,2);
    if(cancel==='reset') d.Reset(0,0,1);
    else step(d,{[cancel]:true});
    for(let i=0;i<9;i++) step(d,{guard:cancel==='guard'});
    assert.equal(d.BufferedLights,0,cancel);
    assert.ok(d.Hero.combo<2,cancel);
    if(cancel==='heavy' || cancel==='dodge') assert.equal(d.Hero.action,cancel);
    if(cancel==='shield') assert.equal(d.LastEvent,'blocked');
    if(cancel==='win') assert.ok(d.Won);
  }
  for(const hp of [100,1]) {
    const d=close();
    windup(d);
    d.Hero.hp=hp;
    step(d,{light:true});
    step(d,{light:true});
    assert.equal(d.BufferedLights,1);
    firstContact(d);
    assert.equal(d.LastVictim,d.Hero);
    assert.equal(d.BufferedLights,0);
    assert.equal(d.Lost,hp===1);
  }
});

test('A heavy riposte commits to the deflected opponent despite a nearer shield in either order',()=>{
  for(const hz of [30,60]) for(const slot of [0,1]) {
    const d=new Duel();
    d.Veteran=true;
    d.Reset(0,0,2);
    const [open,shield]=d.Enemies;
    open.x=0; open.z=Math.fround(1.8); shield.z=25;
    windup(d);
    firstContact(d,{guard:true});
    assert.equal(d.LastEvent,'parry');
    assert.equal(d.LastVictim,open);
    for(let i=0;i<17;i++) step(d);
    if(slot===1) d.Enemies.reverse();
    open.x=Math.fround(slot===0 ? -.88 : .88);
    open.z=Math.fround(1.72);
    shield.x=0; shield.z=Math.fround(.96);
    step(d);
    assert.equal(shield.action,'block');
    for(let i=0;i<hz && d.HitSerial===1;i++) {
      d.Step(1/hz,0,0,0,false,i===0);
      if(i===0) assert.ok(Math.abs(d.Hero.yaw)>20);
    }
    assert.equal(d.LastVictim,open);
    assert.deepEqual([d.HitSerial,open.hp,shield.hp],[2,0,shield.maxHp]);
  }
});

test('Parry window, stagger and 72-point heavy riposte',()=>{
  const d = close();
  windup(d);
  firstContact(d,{guard:true});
  assert.equal(d.LastEvent,'parry');
  assert.equal(d.LastVictim,d.Enemies[0]);
  assert.equal(d.Hero.action,'parry');
  assert.equal(d.Hero.hp,100);
  for (let i=0;i<17;i++) step(d);
  step(d,{heavy:true});
  firstContact(d);
  assert.equal(d.Enemies[0].hp,2);
});

test('A single heavy press during parry hit stop lands after the full recovery',()=>{
  const d=close();
  windup(d);
  firstContact(d,{guard:true});
  for(let i=0;i<6;i++) d.Step(frame*.09,0,0,0,false,i===0);
  assert.equal(d.Hero.action,'parry');
  for(let i=0;i<46;i++) step(d);
  assert.equal(d.Enemies[0].hp,2);
  assert.equal(d.HitSerial,2);
});

test('Brief guard presses survive sub-tick releases and the end of attack recovery',()=>{
  const d=new Duel();
  d.Step(1/240,0,0,0,false,false,true);
  d.Step(1/240);
  assert.equal(d.Hero.action,'block');
  step(d);
  assert.equal(d.Hero.action,'idle');
  d.Reset(0,0,1);
  d.Step(1/120,0,0,0,false,false,false,false,false,true);
  assert.equal(d.Hero.action,'block');
  d.Reset(0,0,1);
  step(d,{light:true});
  for(let i=0;i<24;i++) step(d);
  step(d,{guard:true});
  assert.equal(d.Hero.action,'light');
  for(let i=0;i<8 && d.Hero.action==='light';i++) d.Step(1/120);
  assert.equal(d.Hero.action,'block');
});

test('Sustained shield, rear impact, stamina break, invulnerable roll and recovery',()=>{
  const d=close();
  firstContact(d,{guard:true});
  assert.equal(d.LastEvent,'blocked');
  assert.equal(d.Hero.stamina,80);
  const rear=close();
  firstContact(rear,{guard:true,yaw:180});
  assert.equal(rear.Hero.hp,83);
  const tired=close();
  windup(tired);
  tired.Hero.stamina=0;
  firstContact(tired,{guard:true});
  assert.equal(tired.Hero.hp,77);
  assert.equal(tired.Hero.action,'hit');
  const roll=close();
  windup(roll);
  step(roll,{dodge:true});
  firstContact(roll);
  assert.equal(roll.LastEvent,'dodge');
  assert.equal(roll.Hero.stamina,78);
  assert.equal(roll.Hero.hp,100);
  for (let i=0;i<120;i++) step(roll,{z:-1});
  assert.ok(roll.Hero.stamina>78);
});

test('Target correction, sub-tick press, collision boundaries and finite inputs',()=>{
  const d=close();
  d.Enemies[0].x=Math.fround(2.7);
  d.Enemies[0].z=Math.fround(.3);
  d.Step(1/240,0,0,0,false,true);
  d.Step(1/240);
  assert.equal(d.Hero.action,'heavy');
  firstContact(d);
  assert.ok(d.Hero.x>.6 && d.Hero.yaw>60);
  assert.equal(d.Enemies[0].hp,26);
  d.Reset(0,0,2);
  d.Enemies[0].x=d.Enemies[1].x=0;
  d.Enemies[0].z=d.Enemies[1].z=2;
  step(d);
  const [a,b]=d.Enemies;
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.8);
  d.Reset(4,26,2);
  step(d,{x:1,z:1,sprint:true});
  assert.deepEqual([d.Hero.x,d.Hero.z,d.Hero.speed],[4,26,0]);
  d.Reset(0,0,2);
  for (const seconds of [NaN,-1,0,Infinity]) d.Step(seconds,1,1,0,true);
  assert.deepEqual(d,new Duel());
  d.Step(.2,1,1,0,false,false,false,false,true);
  assert.ok(Math.abs(d.Hero.speed-6.35)<.0001);
});

test('360 snapshots at 30 and 60 Hz and the recorded C# combat trace',()=>{
  const a=new Duel(), b=new Duel(), events=[];
  for (let i=0;i<360;i++) {
    const x=Math.sin(i*.083)*.55, z=i<40?1:i<90?-.25:0;
    const light=[38,48,60,178].includes(i), heavy=[130,218].includes(i);
    const dodge=[78,170].includes(i), guard=i>90 && i<124, run=i<18;
    const serial=a.HitSerial;
    a.Step(1/30,x,z,0,light,heavy,guard,dodge,run);
    b.Step(frame,x,z,0,light,heavy,guard,dodge,run);
    b.Step(frame,x,z,0,false,false,guard,false,run);
    // Different groupings of double-precision clock additions leave a
    // sub-picosecond residue. Every simulation field must match exactly.
    const {accumulator:clockA,...stateA}=a, {accumulator:clockB,...stateB}=b;
    assert.ok(Math.abs(clockA-clockB)<1e-12);
    assert.deepEqual(stateA,stateB,'frame '+i);
    if (a.HitSerial!==serial) {
      const victim=[a.Hero,...a.Enemies].indexOf(a.LastVictim);
      events.push([i,a.LastEvent,victim,a.Hero.hp,...a.Enemies.map(e=>e.hp)]);
    }
  }
  // Recorded from Duel.cs using the identical 12-second input sequence.
  assert.deepEqual(events,[
    [33,'dodge',0,100,74,82],[55,'hit',2,100,74,59],[70,'hit',2,100,74,21],
    [122,'hit',0,83,74,21],[145,'hit',1,83,26,21],[165,'hit',0,66,26,21],
    [185,'hit',2,66,26,0],[208,'hit',0,49,26,0],[269,'hit',0,32,26,0],[330,'hit',0,15,26,0]
  ]);
  const expected=[
    [3.172734,5.576848,-89.999985,15,93.599525,0,2.0765877,'idle',0],
    [3.4952435,3.935383,-10.9673,26,100,0,.7076677,'idle',0],
    [2.8796496,6.025122,149.7781,0,100,1,0,'dead',0]
  ];
  assert.deepEqual([a.Hero,...a.Enemies].map(snapshot),
    expected.map(row=>row.map(x=>typeof x==='number'?Math.fround(x):x)));
});

test('Veteran shields counter lights, break to a heavy and open after thrusts',()=>{
  const d=close(true);
  step(d);
  assert.equal(d.Enemies[0].action,'block');
  step(d,{light:true});
  firstContact(d);
  assert.equal(d.LastEvent,'blocked');
  assert.equal(d.LastVictim,d.Enemies[0]);
  assert.equal(d.Enemies[0].hp,74);
  for(let i=0;i<40 && d.Enemies[0].action!=='enemy';i++) step(d);
  assert.equal(d.Enemies[0].duration,Math.fround(.9));
  const broken=close(true);
  step(broken,{heavy:true});
  firstContact(broken);
  assert.equal(broken.Enemies[0].hp,40);
  assert.equal(broken.Enemies[0].action,'hit');
  for(let i=0;i<48 && !broken.Won;i++) step(broken,{light:i===7});
  assert.ok(broken.Won);
  const opening=close(true);
  firstContact(opening,{guard:true});
  assert.equal(opening.LastVictim,opening.Hero);
  step(opening,{light:true});
  firstContact(opening);
  assert.equal(opening.Enemies[0].hp,51);
  opening.Veteran=false;
  opening.Reset(0,0,2);
  assert.deepEqual(opening,new Duel());
});

test('Two veterans punish mashing but can both be beaten by a timed riposte',()=>{
  const d=new Duel();
  d.Veteran=true;
  d.Reset(0,0,2);
  for(let i=0;i<900 && !d.Lost && !d.Won;i++) step(d,{light:i%7===0});
  assert.ok(d.Lost && d.Enemies.every(e=>e.hp>0));
  d.Reset(0,0,2);
  let punish=false;
  const events=[];
  for(let i=0;i<720 && !d.Won && !d.Lost;i++) {
    const guard=d.Enemies.some(e=>e.action==='enemy' && e.phase>=.4 && e.phase<.55);
    const heavy=punish && d.Hero.action==='idle';
    const before=d.HitSerial;
    if(heavy) punish=false;
    step(d,{guard,heavy});
    if(d.HitSerial!==before) {
      events.push([i,d.LastEvent]);
      if(d.LastEvent==='parry') punish=true;
    }
  }
  assert.ok(d.Won && d.Hero.hp===100);
  assert.deepEqual(events,[[134,'parry'],[178,'hit'],[266,'parry'],[310,'hit']]);
});
