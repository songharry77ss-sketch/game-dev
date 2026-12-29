// Port of Unity/Assets/Scripts/Duel.cs. The clock is double precision, while
// movement and action timers round like C# floats, including contact frames.
const f = Math.fround;
const tick = 1 / 120, dt = f(tick), rad = f(Math.PI / 180);
const contact = f(.54), diameter = f(.81);
const add = (a, b) => f(f(a) + f(b));
const sub = (a, b) => f(f(a) - f(b));
const mul = (a, b) => f(f(a) * f(b));
const div = (a, b) => f(f(a) / f(b));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const valid = v => Number.isFinite(f(v)) ? f(v) : 0;
const len = (x, z) => f(Math.sqrt(add(mul(x,x), mul(z,z))));
const distance = (a, b) => len(sub(b.x,a.x), sub(b.z,a.z));
const angle = (x, z) => div(Math.atan2(x,z), rad);
const bearing = (a, b) => angle(sub(b.x,a.x), sub(b.z,a.z));
const difference = (a, b) => sub(add(sub(b,a) % 360, 540) % 360, 180);
const sin = degrees => f(Math.sin(mul(degrees,rad)));
const cos = degrees => f(Math.cos(mul(degrees,rad)));

function face(actor, yaw, rate) {
  const turn = mul(rate,dt);
  actor.yaw = add(actor.yaw, clamp(difference(actor.yaw,yaw),-turn,turn)) % 360;
}

function constrain(actor) {
  actor.x = clamp(actor.x,-4,4);
  actor.z = clamp(actor.z,-1,26);
}

function spawn(x,z,yaw,hp) {
  const actor = {
    x,z,yaw,hp,maxHp:hp,stamina:100,speed:0,phase:0,action:'idle',combo:0,
    age:0,duration:0,recovery:0,pushX:0,pushZ:0,lastX:0,lastZ:0,
    connected:false,exposed:false,counter:false,deflected:false
  };
  constrain(actor);
  return actor;
}

function setAction(actor, action, duration) {
  actor.action = action;
  actor.age = actor.phase = actor.combo = 0;
  actor.duration = f(duration);
  actor.connected = actor.exposed = actor.counter = actor.deflected = false;
}

function advance(actor) {
  actor.lastX = actor.x;
  actor.lastZ = actor.z;
  actor.age = add(actor.age,dt);
  actor.recovery = sub(actor.recovery,dt);
  if (actor.duration > 0) {
    actor.phase = Math.min(1,div(actor.age,actor.duration));
    if (actor.phase >= 1 && actor.action !== 'dead') setAction(actor,'idle',0);
  }
  if (actor.hp <= 0) return;
  actor.x = add(actor.x,mul(actor.pushX,dt));
  actor.z = add(actor.z,mul(actor.pushZ,dt));
  actor.pushX = mul(actor.pushX,.90);
  actor.pushZ = mul(actor.pushZ,.90);
}

function finishPose(actor) {
  actor.speed = 0;
  if (actor.action === 'dead') actor.phase = Math.min(1,add(actor.phase,div(dt,.65)));
  else if (actor.duration > 0) advance(actor);
  else if (actor.action !== 'idle') setAction(actor,'idle',0);
}

function setSpeed(actor) {
  constrain(actor);
  actor.speed = actor.hp <= 0 ? 0 :
    div(len(sub(actor.x,actor.lastX),sub(actor.z,actor.lastZ)),dt);
}

function separate(a,b,share) {
  let dx = sub(b.x,a.x), dz = sub(b.z,a.z);
  const d = len(dx,dz);
  if (d >= diameter) return;
  if (d < f(.0001)) { dx = 1; dz = 0; }
  else { dx = div(dx,d); dz = div(dz,d); }
  const overlap = sub(diameter,d);
  const x = mul(dx,overlap), z = mul(dz,overlap);
  a.x = sub(a.x,mul(x,share));
  a.z = sub(a.z,mul(z,share));
  b.x = add(b.x,mul(x,sub(1,share)));
  b.z = add(b.z,mul(z,sub(1,share)));
}

function approach(a,b,stop,speed) {
  const d = distance(a,b);
  if (d <= f(stop)) return;
  const k = div(Math.min(sub(d,stop),mul(speed,dt)),d);
  a.x = add(a.x,mul(sub(b.x,a.x),k));
  a.z = add(a.z,mul(sub(b.z,a.z),k));
}

function push(from,to,power) {
  const yaw = bearing(from,to);
  to.pushX = mul(sin(yaw),power);
  to.pushZ = mul(cos(yaw),power);
}

export class Duel {
  constructor() { this.Veteran=false; this.Reset(0,0,2); }

  Reset(x=0,z=0,count=2) {
    this.seasoned = !!this.Veteran;
    this.Hero = spawn(valid(x),valid(z),0,100);
    this.Enemies = [];
    const size = Number.isFinite(count) ? Math.trunc(count) : 0;
    for (let i=0;i<size;i++) {
      const side = i%2 === 0 ? -1 : 1;
      const enemy = spawn(side*add(.48,mul(i%3,.34)),6+4*i,180,74+(i%2)*8);
      enemy.recovery = add(.55,mul(i,1.28));
      this.Enemies.push(enemy);
    }
    this.Won = this.Enemies.length === 0;
    this.Lost = this.heldGuard = this.exhausted = this.lateGuard = false;
    this.accumulator = this.elapsed = this.regenDelay = this.parryWindow = 0;
    this.parryLock = this.comboWindow = this.queuedStrike = this.queuedRoll = this.queuedGuard = 0;
    this.rollX = this.rollZ = this.strikeKind = this.combo = this.HitSerial = this.BufferedLights = 0;
    this.attackDelay = f(.55);
    this.lastAttacker = -1;
    this.LastEvent = this.LastVictim = this.target = null;
  }

  // light, heavy and dodge are rising edges. guard and sprint are held.
  Step(seconds, moveX=0, moveZ=0, facingYaw=0, light=false, heavy=false,
       guard=false, dodge=false, sprint=false, guardPressed=false) {
    seconds = valid(seconds);
    if (seconds <= 0) return;
    moveX = clamp(valid(moveX),-1,1);
    moveZ = clamp(valid(moveZ),-1,1);
    facingYaw = valid(facingYaw) % 360;
    const divisor = Math.max(1,len(moveX,moveZ));
    moveX = div(moveX,divisor);
    moveZ = div(moveZ,divisor);
    if (!this.Won && !this.Lost) {
      const guardEdge = guardPressed || (guard && !this.heldGuard);
      if (guardEdge || dodge || heavy) this.BufferedLights = 0;
      if (light || heavy) {
        this.strikeKind = heavy ? 2 : 1;
        if (!heavy && this.Hero.action==='light' && this.Hero.combo<3) {
          this.queuedStrike = 0;
          if (!guardEdge && !dodge)
            this.BufferedLights = Math.min(3-this.Hero.combo,this.BufferedLights+1);
        } else {
          this.queuedStrike = this.Hero.action==='parry'
            ? Math.max(f(.205),add(sub(this.Hero.duration,this.Hero.age),dt)) : f(.205);
        }
      }
      if (dodge) this.queuedRoll = f(.16);
      if (guardEdge) this.queuedGuard = f(.085);
      this.heldGuard = guard;
    }
    this.accumulator += Math.min(10,seconds);
    while (this.accumulator + 1e-10 >= tick) {
      this.accumulator -= tick;
      if (this.Won || this.Lost) {
        finishPose(this.Hero);
        for (const e of this.Enemies) finishPose(e);
      } else this.simulate(moveX,moveZ,facingYaw,guard,sprint);
    }
  }

  simulate(mx,mz,yaw,guard,sprint) {
    const h = this.Hero, enemies = this.Enemies;
    this.elapsed = add(this.elapsed,dt);
    this.attackDelay = sub(this.attackDelay,dt);
    this.regenDelay = sub(this.regenDelay,dt);
    this.parryWindow = sub(this.parryWindow,dt);
    this.parryLock = sub(this.parryLock,dt);
    this.comboWindow = sub(this.comboWindow,dt);
    advance(h);
    for (const e of enemies) advance(e);
    this.player(mx,mz,yaw,guard || this.queuedGuard>0 || (this.lateGuard&&this.parryWindow>0),sprint);
    this.queuedGuard = Math.max(0,sub(this.queuedGuard,dt));
    this.queuedStrike = sub(this.queuedStrike,dt);
    this.queuedRoll = sub(this.queuedRoll,dt);
    let alive = 0;
    for (let i=0;i<enemies.length;i++) {
      if (enemies[i].hp <= 0) continue;
      alive++;
      if (h.hp > 0) this.opponent(enemies[i],i);
    }
    this.Lost = h.hp <= 0;
    this.Won = alive === 0 && !this.Lost;
    if (this.Won || this.Lost || h.action==='hit') this.BufferedLights = 0;
    for (let pass=0;pass<2;pass++) {
      constrain(h);
      for (let i=0;i<enemies.length;i++) {
        const e = enemies[i];
        constrain(e);
        if (e.hp <= 0) continue;
        if (h.hp > 0) separate(h,e,.35);
        for (let j=0;j<i;j++) if (enemies[j].hp > 0) separate(enemies[j],e,.5);
      }
    }
    setSpeed(h);
    for (const e of enemies) setSpeed(e);
  }

  aim(yaw,reach,heavy) {
    let best = null, score = Infinity;
    for (const e of this.Enemies) {
      if (e.hp <= 0) continue;
      const d = distance(this.Hero,e), turn = Math.abs(difference(yaw,bearing(this.Hero,e)));
      if (d > f(reach) || turn > 105) continue;
      if (heavy && e.deflected && sub(e.duration,e.age)>=mul(.82,contact)) return e;
      const cost = sub(add(d,mul(turn,.009)),e.exposed ? .48 : 0);
      if (cost < score) { best = e; score = cost; }
    }
    return best;
  }

  spend(cost) {
    this.Hero.stamina = Math.max(0,sub(this.Hero.stamina,cost));
    this.regenDelay = f(.54);
    if (this.Hero.stamina <= f(.1)) this.exhausted = true;
  }

  player(mx,mz,yaw,guard,sprint) {
    const h = this.Hero, move = len(mx,mz);
    if (this.regenDelay <= 0 && h.action !== 'dodge' && h.action !== 'hit')
      h.stamina = Math.min(100,add(h.stamina,mul(dt,guard ? 8 : 24)));
    if (h.stamina >= 18) this.exhausted = false;
    const swing = h.action === 'light' || h.action === 'heavy';
    const free = h.duration === 0;
    const cancel = swing && h.phase >= f(h.action === 'heavy' ? .80 : .68);
    if (cancel && h.stamina < 12) this.BufferedLights = 0;
    if (this.queuedRoll > 0 && (free || cancel) && h.stamina >= 22) {
      this.rollX = move > f(.08) ? div(mx,move) : -sin(yaw);
      this.rollZ = move > f(.08) ? div(mz,move) : -cos(yaw);
      setAction(h,'dodge',.48);
      this.spend(22);
      this.BufferedLights = 0;
      this.queuedRoll = this.queuedStrike = this.comboWindow = this.parryWindow = 0;
    } else if ((this.queuedStrike > 0 || this.BufferedLights > 0) && (free || cancel) && h.stamina >= (this.strikeKind===2 ? 27 : 12)) {
      const heavy = this.strikeKind === 2;
      if (this.BufferedLights > 0) this.BufferedLights--;
      this.combo = heavy ? 0 : (this.comboWindow > 0 ? this.combo%3+1 : 1);
      setAction(h,heavy ? 'heavy' : 'light',heavy ? .82 : this.combo===3 ? .61 : .45);
      h.combo = this.combo;
      this.comboWindow = heavy ? 0 : add(h.duration,.34);
      this.queuedStrike = this.parryWindow = 0;
      this.spend(heavy ? 27 : 12);
      this.target = this.aim(yaw,heavy ? 3.7 : 3.05,heavy);
      h.yaw = this.target === null ? yaw : bearing(h,this.target);
    } else if (free) {
      const run = sprint && move > f(.1) && !guard && !this.exhausted && h.stamina > 0;
      const next = guard ? 'block' : run ? 'sprint' : 'idle';
      if (h.action !== next) setAction(h,next,0);
      if (this.queuedGuard>0 && this.parryLock <= 0 && h.stamina >= 6) {
        this.parryWindow = f(.167);
        this.parryLock = f(.48);
        this.lateGuard=this.Enemies.some(e=>e.action==='enemy' && !e.connected &&
          sub(mul(e.duration,contact),e.age)<=f(.16) && e.phase<contact);
      }
      this.queuedGuard = 0;
      if (!guard) this.parryWindow = 0;
      if (run) this.spend(mul(14,dt));
      const speed = guard ? 1.85 : run ? 6.35 : 3.78;
      h.x = add(h.x,mul(mul(mx,speed),dt));
      h.z = add(h.z,mul(mul(mz,speed),dt));
      face(h,guard || move < f(.08) ? yaw : angle(mx,mz),guard ? 1050 : 760);
    }
    if (h.action === 'dodge') {
      const stride = mul(mul(7.45,sin(mul(180,add(.1,mul(.9,h.phase))))),dt);
      h.x = add(h.x,mul(this.rollX,stride));
      h.z = add(h.z,mul(this.rollZ,stride));
      face(h,yaw,900);
    } else if (h.action === 'light' || h.action === 'heavy') {
      const heavy = h.action === 'heavy';
      if (h.phase < f(.46) && this.target && this.target.hp > 0) {
        face(h,bearing(h,this.target),660);
        approach(h,this.target,1.29,heavy ? 4.8 : 5.25);
      }
      if (!h.connected && h.phase >= contact) {
        h.connected = true;
        // Hurt clears deflected. Capture the single recipient before the loop.
        const reply = heavy && this.target && this.target.deflected ? this.target : null;
        for (const e of this.Enemies) {
          if (reply && e!==reply) continue;
          if (e.hp <= 0 || distance(h,e) > f(heavy ? 2.28 : 2.02)) continue;
          if (Math.abs(difference(h.yaw,bearing(h,e))) > (heavy ? 72 : 53)) continue;
          // A veteran's front is vulnerable after contact, from the flank,
          // and during the stagger following a heavy blow or a timed parry.
          const shield = this.seasoned && (e.action==='block' || (e.action==='enemy' && !e.connected))
            && Math.abs(difference(e.yaw,bearing(e,h)))<=82;
          if (shield && !heavy) {
            if (e.action==='block') e.counter=true;
            setAction(h,'hit',.19);
            push(e,h,1.8);
            this.queuedStrike = this.comboWindow = 0;
            this.signal(e,'blocked');
            break;
          }
          const damage = (shield ? 34 : heavy ? 48 : this.combo===3 ? 38 : 23) *
            (e.exposed ? (this.seasoned ? 1.75 : 1.5) : 1);
          const stun = shield ? .62 : heavy ? .60 : this.combo===3 ? .47 :
            this.seasoned && e.exposed ? .38 : .23;
          this.hurt(h,e,damage,stun,
                    heavy ? 7.2 : this.combo===3 ? 5.4 : 2.1);
          if (shield) {
            if (e.hp>0) e.exposed=true;
            break;
          }
        }
      }
    }
  }

  opponent(e,index) {
    if (e.action === 'hit') return;
    const h = this.Hero, d = distance(e,h);
    if (e.action === 'enemy') {
      if (e.phase < f(.29)) face(e,bearing(e,h),340);
      if (e.phase > f(.31) && e.phase < contact && d > f(1.12)) {
        e.x = add(e.x,mul(mul(sin(e.yaw),dt),2.65));
        e.z = add(e.z,mul(mul(cos(e.yaw),dt),2.65));
      }
      if (!e.connected && e.phase >= contact) {
        e.connected = true;
        this.resolveThrust(e);
      }
      return;
    }
    if (this.elapsed < mul(index,.89) && d > f(3.4)) return;
    face(e,bearing(e,h),490);
    if (this.seasoned) {
      if (e.action==='idle' && d<=f(3.6)) setAction(e,'block',0);
      else if (e.action==='block' && d>f(4.1)) setAction(e,'idle',0);
    }
    const reserve = this.lastAttacker === index && this.otherReady(index);
    const ready = !this.seasoned || e.counter || e.age>=f(.72);
    if (this.attackDelay <= 0 && e.recovery <= 0 && d <= f(2.15) && !reserve && ready) {
      setAction(e,'enemy',this.seasoned && e.counter ? .90 : 1.06);
      e.yaw = bearing(e,h);
      this.attackDelay = f(1.42);
      e.recovery = f(2.03);
      this.lastAttacker = index;
      return;
    }
    const waiting = reserve || e.recovery > f(.24) || this.attackDelay > f(.36);
    approach(e,h,waiting ? 2.32 : 1.64,d > 4 ? 2.72 : 2.04);
    if (waiting && d < f(2.12)) {
      const back = mul(dt,e.recovery > f(.62) ? 1.05 : .48);
      e.x = sub(e.x,mul(sin(e.yaw),back));
      e.z = sub(e.z,mul(cos(e.yaw),back));
    }
    if (waiting && d < f(3.25) && this.Enemies.length > 1) {
      const side = mul(index%2===0 ? -dt : dt,.52);
      e.x = sub(e.x,mul(cos(e.yaw),side));
      e.z = add(e.z,mul(sin(e.yaw),side));
    }
  }

  otherReady(index) {
    for (let i=0;i<this.Enemies.length;i++) {
      const e = this.Enemies[i];
      if (i !== index && e.hp > 0 && (e.action === 'idle' || (this.seasoned && e.action==='block')) && e.recovery <= 0 &&
          distance(e,this.Hero) < f(2.6)) return true;
    }
    return false;
  }

  resolveThrust(e) {
    const h = this.Hero;
    const evading = h.action === 'dodge' && h.phase >= f(.055) && h.phase <= f(.73);
    if (evading || distance(e,h) > f(2.34) || Math.abs(difference(e.yaw,bearing(e,h))) > 34) {
      this.signal(h,'dodge');
      return;
    }
    const front = Math.abs(difference(h.yaw,bearing(h,e))) <= 78;
    if (h.action === 'block' && front && this.parryWindow > 0) {
      setAction(h,'parry',.26);
      setAction(e,'hit',1.12);
      e.exposed = true;
      e.deflected = true;
      e.recovery = f(1.6);
      push(h,e,3.5);
      h.stamina = Math.min(100,add(h.stamina,22));
      this.parryWindow = 0;
      this.attackDelay = Math.max(this.attackDelay,f(1.12));
      this.signal(e,'parry');
    } else if (h.action === 'block' && front && h.stamina >= 20) {
      this.spend(20);
      push(e,h,2.35);
      this.signal(h,'blocked');
    } else {
      const broken = h.action === 'block' && front;
      if (broken) this.spend(20);
      this.hurt(e,h,broken ? 23 : 17,broken ? .64 : .32,4.25);
      this.comboWindow = this.parryWindow = 0;
    }
  }

  hurt(from,to,damage,stun,force) {
    to.hp = Math.max(0,sub(to.hp,damage));
    setAction(to,to.hp > 0 ? 'hit' : 'dead',to.hp > 0 ? stun : .65);
    if (to.hp > 0) push(from,to,force);
    this.signal(to,'hit');
  }

  signal(victim,outcome) {
    this.HitSerial++;
    this.LastVictim = victim;
    this.LastEvent = outcome;
  }
}
