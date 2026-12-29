using System;

// Deterministic XZ arena. The view owns animation, input polling and camera.
// All angles are in degrees, clockwise from +Z. Positions are in metres.
public sealed class Duel
{
    public sealed class Fighter
    {
        public float x, z, yaw, hp, maxHp, stamina, speed, phase;
        public string action = "idle";
        public int combo;

        internal float age, duration, recovery, pushX, pushZ, lastX, lastZ;
        internal bool connected, exposed, counter, deflected;
        // A broken shield is also exposed, but isn't a timed parry.
        // Keep the two responses separate for the UI and the sound mix.
        public bool CanRiposte => deflected && duration-age>=.82f*SwingContact;
        public bool ParryTiming => action=="enemy" && !connected &&
            duration*SwingContact-age<=.16f && phase<SwingContact;
    }

    public Fighter Hero;
    public Fighter[] Enemies;
    public bool Won, Lost;
    public bool Veteran; // Chosen in settings, applied on the next Reset.
    public int HitSerial;
    public int BufferedLights {get; private set;}
    public Fighter LastVictim, LastSource;
    public string LastEvent;
    // A single edge can find two bodies in a sweep. Capture the action at
    // contact time, before an immediate counter can replace it with "hit".
    public struct Contact
    {
        public Fighter from,to;
        public string kind;
        public bool weighted, riposte;
        public int arc;
    }
    public readonly Contact[] Contacts = new Contact[8];
    public int ContactCount {get; private set;}

    const double Tick = 1.0 / 120.0;
    const float Dt = (float)Tick, Rad = (float)(Math.PI / 180.0);
    const float SwingContact = .54f, Radius = .405f;
    double accumulator;
    float elapsed, attackDelay, regenDelay, parryWindow, parryLock, comboWindow;
    float queuedStrike, queuedRoll, queuedGuard, rollX, rollZ;
    int strikeKind, combo, lastAttacker;
    bool heldGuard, exhausted, seasoned, lateGuard;
    Fighter target;

    public Duel() { Reset(0, 0, 2); }

    static float Clamp(float v, float lo, float hi) { return Math.Max(lo, Math.Min(hi, v)); }
    static float Length(float x, float z) { return (float)Math.Sqrt(x*x + z*z); }
    static float Distance(Fighter a, Fighter b) { return Length(b.x-a.x, b.z-a.z); }
    static float Angle(float x, float z) { return (float)Math.Atan2(x,z) / Rad; }
    static float Bearing(Fighter a, Fighter b) { return Angle(b.x-a.x,b.z-a.z); }
    static float Difference(float a, float b) { return ((b-a)%360f + 540f)%360f - 180f; }
    static float Sine(float degrees) { return (float)Math.Sin(degrees * Rad); }
    static float Cosine(float degrees) { return (float)Math.Cos(degrees * Rad); }
    static float Valid(float v) { return float.IsNaN(v) || float.IsInfinity(v) ? 0 : v; }

    static void Face(Fighter f, float yaw, float rate)
    {
        f.yaw = (f.yaw + Clamp(Difference(f.yaw, yaw), -rate*Dt, rate*Dt)) % 360f;
    }

    static void Constrain(Fighter f)
    {
        f.x = Clamp(f.x,-4,4);
        f.z = Clamp(f.z,-1,26);
    }

    static Fighter Spawn(float x, float z, float yaw, float hp)
    {
        var f = new Fighter { x=x, z=z, yaw=yaw, hp=hp, maxHp=hp, stamina=100 };
        Constrain(f);
        return f;
    }

    public void Reset(float x, float z, int count)
    {
        seasoned=Veteran;
        Hero = Spawn(Valid(x), Valid(z), 0, 100);
        Enemies = new Fighter[Math.Max(0,count)];
        for(int i=0;i<Enemies.Length;i++)
        {
            int side = (i & 1) == 0 ? -1 : 1;
            Enemies[i] = Spawn(side * (.48f + (i%3)*.34f), 6 + 4*i, 180, 74 + (i%2)*8);
            Enemies[i].recovery = .55f + i*1.28f;
        }
        Won = count <= 0;
        Lost = heldGuard = exhausted = lateGuard = false;
        accumulator = 0;
        elapsed = regenDelay = parryWindow = parryLock = comboWindow = 0;
        queuedStrike = queuedRoll = queuedGuard = rollX = rollZ = 0;
        attackDelay = .55f;
        lastAttacker = -1;
        HitSerial = strikeKind = combo = BufferedLights = 0;
        LastEvent = null;
        LastVictim = LastSource = target = null;
        Array.Clear(Contacts,0,Contacts.Length);
        ContactCount=0;
    }

    // Press edges survive render frames shorter than a simulation tick.
    // The short general buffer and the remaining strokes of a light chain
    // are mutually exclusive. Neither can carry a chain into a fourth stroke.
    public void Step(float dt,float moveX,float moveZ,float facingYaw,
                     bool light,bool heavy,bool guard,bool dodge,bool sprint,bool guardPressed=false)
    {
        ContactCount=0;
        dt = Valid(dt);
        if(dt <= 0) return;
        moveX = Clamp(Valid(moveX),-1,1);
        moveZ = Clamp(Valid(moveZ),-1,1);
        facingYaw = Valid(facingYaw) % 360f;
        float divisor = Math.Max(1,Length(moveX,moveZ));
        moveX /= divisor;
        moveZ /= divisor;
        if(!Won && !Lost)
        {
            bool guardEdge=guardPressed || (guard && !heldGuard);
            if(guardEdge || dodge || heavy) BufferedLights=0;
            if(light || heavy)
            {
                strikeKind = heavy ? 2 : 1;
                if(!heavy && Hero.action=="light" && Hero.combo<3)
                {
                    queuedStrike=0;
                    if(!guardEdge && !dodge)
                        BufferedLights=Math.Min(3-Hero.combo,BufferedLights+1);
                }
                else
                {
                    // An immediate riposte must survive the full parry recovery.
                    queuedStrike = Hero.action=="parry" ? Math.Max(.205f,Hero.duration-Hero.age+Dt) : .205f;
                }
            }
            if(dodge) queuedRoll = .16f;
            // Sample edges even on frames too short to advance the simulation.
            if(guardEdge) queuedGuard = .085f;
            heldGuard = guard;
        }
        accumulator += Math.Min(10.0,dt);
        while(accumulator + 1e-10 >= Tick)
        {
            accumulator -= Tick;
            if(Won || Lost)
            {
                FinishPose(Hero);
                foreach(var e in Enemies) FinishPose(e);
                continue;
            }
            Simulate(moveX,moveZ,facingYaw,guard,sprint);
        }
    }

    static void FinishPose(Fighter f)
    {
        f.speed=0;
        if(f.action=="dead") f.phase=Math.Min(1,f.phase+Dt/.65f);
        else if(f.duration>0) Advance(f);
        else if(f.action!="idle") Set(f,"idle",0);
    }

    static void Set(Fighter f, string action, float duration)
    {
        f.action = action;
        f.age = f.phase = 0;
        f.duration = duration;
        f.connected = f.exposed = f.counter = f.deflected = false;
        f.combo = 0;
    }

    static void Advance(Fighter f)
    {
        f.lastX=f.x; f.lastZ=f.z;
        f.age += Dt;
        f.recovery -= Dt;
        if(f.duration>0)
        {
            f.phase = Math.Min(1,f.age/f.duration);
            if(f.phase>=1 && f.action!="dead") Set(f,"idle",0);
        }
        if(f.hp<=0) return;
        f.x += f.pushX * Dt;
        f.z += f.pushZ * Dt;
        f.pushX *= .90f; f.pushZ *= .90f;
    }

    void Simulate(float mx, float mz, float yaw, bool guard, bool sprint)
    {
        elapsed += Dt; attackDelay -= Dt; regenDelay -= Dt;
        parryWindow -= Dt; parryLock -= Dt; comboWindow -= Dt;
        Advance(Hero);
        foreach(var e in Enemies) Advance(e);
        Player(mx,mz,yaw,guard || queuedGuard>0 || (lateGuard && parryWindow>0),sprint);
        queuedGuard = Math.Max(0,queuedGuard-Dt);
        queuedStrike -= Dt; queuedRoll -= Dt;
        int alive = 0;
        for(int i=0;i<Enemies.Length;i++)
        {
            if(Enemies[i].hp<=0) continue;
            alive++;
            if(Hero.hp>0) Opponent(Enemies[i],i);
        }
        Lost = Hero.hp<=0;
        Won = alive==0 && !Lost;
        if(Won || Lost || Hero.action=="hit") BufferedLights=0;
        // Project in two passes so pushing a combatant into a wall cannot
        // let the next combatant walk through them. Fallen bodies are inert.
        for(int pass=0;pass<2;pass++)
        {
            Constrain(Hero);
            for(int i=0;i<Enemies.Length;i++)
            {
                Fighter f=Enemies[i];
                Constrain(f);
                if(f.hp<=0) continue;
                if(Hero.hp>0) Separate(Hero,f,.35f);
                for(int j=0;j<i;j++) if(Enemies[j].hp>0) Separate(Enemies[j],f,.5f);
            }
        }
        SetSpeed(Hero);
        foreach(var e in Enemies) SetSpeed(e);
    }

    static void SetSpeed(Fighter f)
    {
        Constrain(f);
        f.speed = f.hp<=0 ? 0 : Length(f.x-f.lastX,f.z-f.lastZ)/Dt;
    }

    static void Separate(Fighter a,Fighter b,float share)
    {
        float dx=b.x-a.x, dz=b.z-a.z, d=Length(dx,dz);
        if(d>=2*Radius) return;
        if(d<.0001f) { dx=1; dz=0; }
        else { dx/=d; dz/=d; }
        float overlap=2*Radius-d;
        a.x -= dx*overlap*share; a.z -= dz*overlap*share;
        b.x += dx*overlap*(1-share); b.z += dz*overlap*(1-share);
    }

    Fighter Aim(float yaw, float reach, bool heavy)
    {
        Fighter best=null;
        float score=float.MaxValue;
        foreach(var e in Enemies)
        {
            if(e.hp<=0) continue;
            float d=Distance(Hero,e), turn=Math.Abs(Difference(yaw,Bearing(Hero,e)));
            if(d>reach || turn>105) continue;
            if(heavy && e.CanRiposte) return e;
            float cost=d+turn*.009f-(e.exposed ? .48f : 0);
            if(cost<score) { best=e; score=cost; }
        }
        return best;
    }

    void Spend(float cost)
    {
        Hero.stamina=Math.Max(0,Hero.stamina-cost);
        regenDelay=.54f;
        if(Hero.stamina<=.1f) exhausted=true;
    }

    void Player(float mx,float mz,float yaw,bool guard,bool sprint)
    {
        Fighter h=Hero;
        float move=Length(mx,mz);
        if(regenDelay<=0 && h.action!="dodge" && h.action!="hit")
            h.stamina=Math.Min(100,h.stamina+Dt*(guard ? 8 : 24));
        if(h.stamina>=18) exhausted=false;
        bool swing=h.action=="light" || h.action=="heavy";
        bool free=h.duration==0;
        bool cancel=swing && h.phase>=(h.action=="heavy" ? .80f : .68f);
        // A reserved stroke is spent at the regular cancel frame. Don't
        // leave it waiting for stamina to regenerate after recovery.
        if(cancel && h.stamina<12) BufferedLights=0;
        if(queuedRoll>0 && (free || cancel) && h.stamina>=22)
        {
            rollX=move>.08f ? mx/move : -Sine(yaw);
            rollZ=move>.08f ? mz/move : -Cosine(yaw);
            Set(h,"dodge",.48f);
            Spend(22);
            BufferedLights=0;
            queuedRoll=queuedStrike=comboWindow=parryWindow=0;
        }
        else if((queuedStrike>0 || BufferedLights>0) && (free || cancel) && h.stamina>=(strikeKind==2 ? 27 : 12))
        {
            bool heavy=strikeKind==2;
            if(BufferedLights>0) BufferedLights--;
            combo = heavy ? 0 : (comboWindow>0 ? combo%3+1 : 1);
            Set(h,heavy ? "heavy" : "light",heavy ? .82f : (combo==3 ? .61f : .45f));
            h.combo=combo;
            comboWindow=heavy ? 0 : h.duration+.34f;
            queuedStrike=parryWindow=0;
            Spend(heavy ? 27 : 12);
            target=Aim(yaw,heavy ? 3.7f : 3.05f,heavy);
            h.yaw=target==null ? yaw : Bearing(h,target);
        }
        else if(free)
        {
            bool run = sprint && move>.1f && !guard && !exhausted && h.stamina>0;
            string next=guard ? "block" : run ? "sprint" : "idle";
            if(h.action!=next) Set(h,next,0);
            if(queuedGuard>0 && parryLock<=0 && h.stamina>=6)
            {
                parryWindow=.167f;
                parryLock=.48f;
                // A tap inside the visible timing cue should survive the
                // release edge until contact. Outside that cue guard follows
                // the button exactly. Dodge and attack still cancel it.
                lateGuard=false;
                foreach(var enemy in Enemies)
                    if(enemy.ParryTiming){lateGuard=true;break;}
            }
            queuedGuard=0;
            if(!guard) parryWindow=0;
            if(run) Spend(14*Dt);
            float speed=guard ? 1.85f : run ? 6.35f : 3.78f;
            h.x+=mx*speed*Dt; h.z+=mz*speed*Dt;
            Face(h,guard || move<.08f ? yaw : Angle(mx,mz),guard ? 1050 : 760);
        }
        if(h.action=="dodge")
        {
            float stride=7.45f*Sine(180*(.1f+.9f*h.phase))*Dt;
            h.x+=rollX*stride; h.z+=rollZ*stride;
            Face(h,yaw,900);
        }
        else if(h.action=="light" || h.action=="heavy")
        {
            bool heavy=h.action=="heavy";
            if(h.phase<.46f && target!=null && target.hp>0)
            {
                Face(h,Bearing(h,target),660);
                Approach(h,target,1.29f,heavy ? 4.8f : 5.25f);
            }
            if(!h.connected && h.phase>=SwingContact)
            {
                h.connected=true;
                // Snapshot before Hurt clears deflected. A timed counter
                // spends the whole swing on one opponent, in either order.
                Fighter reply=heavy && target!=null && target.deflected ? target : null;
                foreach(var e in Enemies)
                {
                    if(reply!=null && e!=reply) continue;
                    if(e.hp<=0 || Distance(h,e)>(heavy ? 2.28f : 2.02f)) continue;
                    if(Math.Abs(Difference(h.yaw,Bearing(h,e)))>(heavy ? 72 : 53)) continue;
                    // Veterans guard the front through the wind-up, then
                    // expose it for the entire recovery after each thrust.
                    bool shield=seasoned && (e.action=="block" || (e.action=="enemy" && !e.connected))
                                && Math.Abs(Difference(e.yaw,Bearing(e,h)))<=82;
                    if(shield && !heavy)
                    {
                        if(e.action=="block") e.counter=true;
                        Set(h,"hit",.19f);
                        Push(e,h,1.8f);
                        queuedStrike=comboWindow=0;
                        Signal(e,"blocked",h);
                        break;
                    }
                    // At .62 s, the breach admits a buffered light follow-up,
                    // but closes just before another heavy can connect.
                    float damage=shield ? 34 : heavy ? 48 : combo==3 ? 38 : 23;
                    if(e.exposed) damage*=seasoned ? 1.75f : 1.5f;
                    float stun=shield ? .62f : heavy ? .60f : combo==3 ? .47f :
                               seasoned && e.exposed ? .38f : .23f;
                    Hurt(h,e,damage,stun,
                         heavy ? 7.2f : combo==3 ? 5.4f : 2.1f);
                    if(shield)
                    {
                        if(e.hp>0) e.exposed=true;
                        break; // The shield absorbs the remaining arc.
                    }
                }
            }
        }
    }

    static void Approach(Fighter a, Fighter b, float stop, float speed)
    {
        float d=Distance(a,b);
        if(d<=stop) return;
        float k=Math.Min(d-stop,speed*Dt)/d;
        a.x+=(b.x-a.x)*k; a.z+=(b.z-a.z)*k;
    }

    void Opponent(Fighter e,int index)
    {
        if(e.action=="hit") return;
        float d=Distance(e,Hero);
        if(e.action=="enemy")
        {
            // A committed thrust tracks only during anticipation. A lateral
            // step can beat it even without the dodge invulnerability window.
            if(e.phase<.29f) Face(e,Bearing(e,Hero),340);
            if(e.phase>.31f && e.phase<SwingContact && d>1.12f)
            {
                e.x+=Sine(e.yaw)*Dt*2.65f;
                e.z+=Cosine(e.yaw)*Dt*2.65f;
            }
            if(!e.connected && e.phase>=SwingContact)
            {
                e.connected=true;
                ResolveThrust(e);
            }
            return;
        }
        if(elapsed<index*.89f && d>3.4f) return;
        Face(e,Bearing(e,Hero),490);
        if(seasoned)
        {
            // Hysteresis avoids an idle/block flicker near the approach limit.
            if(e.action=="idle" && d<=3.6f) Set(e,"block",0);
            else if(e.action=="block" && d>4.1f) Set(e,"idle",0);
        }
        bool reserve=lastAttacker==index && OtherReady(index);
        bool ready=!seasoned || e.counter || e.age>=.72f;
        if(attackDelay<=0 && e.recovery<=0 && d<=2.15f && !reserve && ready)
        {
            Set(e,"enemy",seasoned && e.counter ? .90f : 1.06f);
            e.yaw=Bearing(e,Hero);
            attackDelay=1.42f;
            e.recovery=2.03f;
            lastAttacker=index;
            return;
        }
        bool waiting=reserve || e.recovery>.24f || attackDelay>.36f;
        float stop=waiting ? 2.32f : 1.64f;
        Approach(e,Hero,stop,d>4 ? 2.72f : 2.04f);
        if(waiting && d<2.12f)
        {
            float back=Dt*(e.recovery>.62f ? 1.05f : .48f);
            e.x-=Sine(e.yaw)*back;
            e.z-=Cosine(e.yaw)*back;
        }
        if(waiting && d<3.25f && Enemies.Length>1)
        {
            float side=(index%2==0 ? -1 : 1)*Dt*.52f;
            e.x-=Cosine(e.yaw)*side;
            e.z+=Sine(e.yaw)*side;
        }
    }

    bool OtherReady(int index)
    {
        for(int j=0;j<Enemies.Length;j++)
        {
            var e=Enemies[j];
            if(j!=index && e.hp>0 && (e.action=="idle" || (seasoned && e.action=="block"))
               && e.recovery<=0 && Distance(e,Hero)<2.6f)
                return true;
        }
        return false;
    }

    void ResolveThrust(Fighter e)
    {
        Fighter h=Hero;
        bool evading=h.action=="dodge" && h.phase>=.055f && h.phase<=.73f;
        if(evading || Distance(e,h)>2.34f || Math.Abs(Difference(e.yaw,Bearing(e,h)))>34)
        {
            Signal(h,"dodge",e);
            return;
        }
        bool front=Math.Abs(Difference(h.yaw,Bearing(h,e)))<=78;
        if(h.action=="block" && front && parryWindow>0)
        {
            Set(h,"parry",.26f);
            Set(e,"hit",1.12f);
            e.exposed=true;
            e.deflected=true;
            e.recovery=1.6f;
            Push(h,e,3.5f);
            h.stamina=Math.Min(100,h.stamina+22);
            parryWindow=0;
            attackDelay=Math.Max(attackDelay,1.12f);
            Signal(e,"parry",h);
        }
        else if(h.action=="block" && front && h.stamina>=20)
        {
            Spend(20);
            Push(e,h,2.35f);
            Signal(h,"blocked",e);
        }
        else
        {
            bool broken=h.action=="block" && front;
            if(broken) Spend(20);
            Hurt(e,h,broken ? 23 : 17,broken ? .64f : .32f,4.25f);
            comboWindow=parryWindow=0;
        }
    }

    static void Push(Fighter from,Fighter to,float power)
    {
        float angle=Bearing(from,to);
        to.pushX=Sine(angle)*power;
        to.pushZ=Cosine(angle)*power;
    }

    void Hurt(Fighter from,Fighter to,float damage,float stun,float force)
    {
        bool reply=to.deflected && from.action=="heavy" && from==Hero;
        to.hp=Math.Max(0,to.hp-damage);
        Set(to,to.hp>0 ? "hit" : "dead",to.hp>0 ? stun : .65f);
        if(to.hp>0) Push(from,to,force);
        Signal(to,"hit",from,reply);
    }

    void Signal(Fighter victim,string outcome,Fighter source,bool reply=false)
    {
        HitSerial++;
        if(ContactCount<Contacts.Length)
        {
            Contacts[ContactCount++]=new Contact {
                from=source,to=victim,kind=outcome,arc=source.combo==2?-1:1,riposte=reply,
                weighted=source.action=="heavy"||source.combo==3||victim.hp<=0
            };
        }
        LastVictim=victim;
        LastSource=source;
        LastEvent=outcome;
    }
}
