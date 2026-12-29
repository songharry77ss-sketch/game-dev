using UnityEngine;
using UnityEngine.InputSystem;

// Simulation, controls and presentation are deliberately separate so the fixed-step
// rules do not depend on the camera, hit stop, input device, or render resolution.
public sealed partial class Prologue
{
    readonly Duel match=new Duel();
    readonly Crew[] guards=new Crew[2];
    readonly string[] priorSwing=new string[3];
    readonly float[] priorTime=new float[3];
    TroyView view;
    BladeAudio blades;
    bool muted,engaged,lockOn;
    float yaw,pitch=13,impact,freeze,endTime,steps,delay,flare;
    string callout;
    int hits;
    bool learnedChain;
    static readonly Color queuedCut=new Color(.52f,.86f,.91f);
    ImpactField effects;
    float pullBack,shock,attackSign,windup,wound;
    float parryFocus,readyBlend;
    int impactPriority;
    Duel.Fighter openGuard;
    readonly Vector3[] spill=new Vector3[2];
    void SetupDuel()
    {
        for(int i=0;i<guards.Length;i++)guards[i]=new Crew(shore,false,colors,true);
        foreach(var sentry in guards)sentry.guardTarget=captain;
        view=gameObject.AddComponent<TroyView>();
        view.Configure(lens,checkRun);
        // Both guards share a skeleton and atlas. Distinguish the rear
        // guard's equipment and fall without making a second mesh.
        guards[1].variant=1;
        var watch=new MaterialPropertyBlock();
        watch.SetFloat("_SecondWatch",1);
        guards[1].Root.GetComponent<SkinnedMeshRenderer>().SetPropertyBlock(watch);
        blades=new BladeAudio(transform);
        effects=new ImpactField(shore,lens,captain,guards,damon);
    }
    void OnDestroy()
    {
        if(blades!=null)blades.Dispose();
        effects?.Dispose();
        if(shade)Destroy(shade);
        if(proofFrame)
        {
            if(proofCamera)proofCamera.targetTexture=null;
            proofFrame.Release();
            Destroy(proofFrame);
        }
        if(playbackFrame)
        {
            if(lens)lens.targetTexture=null;
            playbackFrame.Release();
            Destroy(playbackFrame);
        }
        if(!checkRun){Cursor.lockState=CursorLockMode.None;Cursor.visible=true;}
    }
    bool OrbitInput => !paused&&((beat==Beat.Duel&&!match.Lost)||beat==Beat.Beach||beat==Beat.Escort);
    void CursorMode()
    {
        if(blades!=null)blades.Ambience(!paused&&!checkRun&&(shore.gameObject.activeSelf||beat==Beat.Sail));
        if(checkRun)return;
        Cursor.lockState=OrbitInput?CursorLockMode.Locked:CursorLockMode.None;
        Cursor.visible=!OrbitInput;
    }
    void ResetDuel()
    {
        match.Reset(0,0,2);
        yaw=hits=0;pitch=4.2f;ResetReadout();
        pullBack=shock=windup=wound=0;
        impact=freeze=steps=endTime=delay=flare=parryFocus=0;
        engaged=false;lockOn=true;callout="";readyBlend=1;openGuard=null;
        learnedChain=false;
        for(int i=0;i<guards.Length;i++)
        {
            spill[i]=Vector3.zero;
            guards[i].Root.gameObject.SetActive(true);
            SetFighter(guards[i],match.Enemies[i],0,i+1);
        }
        SetFighter(captain,match.Hero,0,0);
        effects.Clear();
        Orbit(1,true);
    }
    Vector2 Relative(Vector2 move)
    {
        Vector3 m=Quaternion.Euler(0,yaw,0)*new Vector3(move.x,0,move.y);
        return Vector2.ClampMagnitude(new Vector2(m.x,m.z),1);
    }
    void Look(float dt, Mouse mouse, Gamepad pad)
    {
        Vector2 motion=mouse!=null ? Vector2.ClampMagnitude(mouse.delta.ReadValue(),140)*.107f : Vector2.zero;
        if(pad!=null)motion+=pad.rightStick.ReadValue()*(dt*145);
        yaw=Mathf.Repeat(yaw+motion.x+180,360)-180;
        pitch=Mathf.Clamp(pitch-motion.y*.72f,2,48);
        delay=motion.sqrMagnitude>.03f ? .77f : Mathf.Max(0,delay-dt);
    }
    Duel.Fighter Focus()
    {
        float best=float.MaxValue;
        Duel.Fighter result=null;
        foreach(var e in match.Enemies)
        {
            if(e.hp<=0)continue;
            float dx=e.x-match.Hero.x,dz=e.z-match.Hero.z;
            float score=dx*dx+dz*dz;
            if(e.action=="enemy")score*=.48f;
            if(e==openGuard && e.CanRiposte && score<=3.7f*3.7f)return e;
            if(score<best){best=score;result=e;}
        }
        return result;
    }
    void Orbit(float blend,bool fighting)
    {
        if(blend<=0)return;
        float active=fighting?Mathf.SmoothStep(0,1,pullBack):1;
        float finale=fighting&&shake ? Mathf.Sin(Mathf.PI*Mathf.Clamp01(closingTime/1.4f)):0;
        float open=fighting&&shake&&lens.aspect>1.4f ? 1-active:0;
        float arm=fighting ? Mathf.Lerp(2.10f,3.49f,active)+.62f*groupWidth-.45f*finale+.09f*open : 3.05f;
        if(lens.aspect<1.4f)arm*=Mathf.Min(1.5f,1.4f/lens.aspect);
        Vector3 eye=captain.Root.position+Vector3.up*(fighting?Mathf.Lerp(1.37f,1.16f,active)-.19f*open:1.28f);
        var rot=Quaternion.Euler(pitch+(fighting?active*6.1f+groupWidth*3.2f:0)-finale*4-open*1.2f,yaw+attackSign*finale*6.5f+open*4.25f,0);
        // Cross the line of the shoulder during the initial pullback. With
        // camera motion disabled use the normal combat shoulder from frame 1.
        var side=rot*Vector3.right*(fighting && lens.aspect>1 ? Mathf.Lerp(.64f,.88f,active)-.33f*groupWidth-1.30f*open : .51f);
        var direction=rot*Vector3.forward;
        var desired=eye+side-direction*arm;
        var gaze=eye+side+direction*.45f;
        float fov=fighting?Mathf.Lerp(46,54,active):52;
        if(fighting)FrameMelee(active,blend,ref desired,ref gaze,ref fov);
        // The beach has a clear strip between the wreck and the surf.
        if(desired.x>4.25f)
        {
            float overlap=desired.x-4.25f;
            desired.x=4.25f;desired.y+=overlap*.68f;
        }
        if(desired.x< -5.25f)
        {
            float overlap=-5.25f-desired.x;
            desired.x=-5.25f;desired.y+=overlap*.56f;
        }
        if(fighting)PlaceMeleeLens(desired,gaze,fov,blend);
        else
        {
            lens.transform.position=Vector3.Lerp(lens.transform.position,desired,blend);
            lens.transform.LookAt(gaze);
            lens.fieldOfView=Mathf.Lerp(lens.fieldOfView,fov,blend);
        }
    }
    // Death removes a fighter from the collision solver. Carry the remaining
    // force into the fall, keeping the landing clear of the other guard's
    // approach or his final resting place. This never moves a live hitbox.
    void PlanFall(Duel.Contact contact)
    {
        int index=contact.to==match.Enemies[0] ? 0:1;
        var p=new Vector3(contact.to.x,0,contact.to.z);
        var attacker=new Vector3(contact.from.x,0,contact.from.z);
        var away=(p-attacker).normalized;
        var lateral=Vector3.Cross(Vector3.up,away);
        var other=match.Enemies[1-index];
        Vector3 avoid=new Vector3(other.x,0,other.z)+spill[1-index];
        if(other.hp>0)
        {
            var lane=avoid-attacker;
            float along=Vector3.Dot(lane,p-attacker)/Mathf.Max(.001f,lane.sqrMagnitude);
            avoid=attacker+lane*Mathf.Clamp01(along);
        }
        float side=Vector3.Dot(p-avoid,lateral);
        if(Mathf.Abs(side)<.05f)side=index==0 ? -1:1;
        float reach=contact.riposte ? .66f:.49f;
        var recoil=p+away*(contact.riposte ? .44f:.33f);
        Vector3 end=recoil+lateral*(Mathf.Sign(side)*reach);
        if(Mathf.Abs(end.x)>4.25f)end=recoil-lateral*(Mathf.Sign(side)*reach);
        end.x=Mathf.Clamp(end.x,-4.25f,4.25f);
        end.z=Mathf.Clamp(end.z,-1.1f,26.1f);
        spill[index]=end-p;
    }
    void SetFighter(Crew avatar,Duel.Fighter f,float dt,int slot)
    {
        var body=new Vector3(f.x,0,f.z);
        if(slot>0 && f.hp<=0)
        {
            float t=Mathf.InverseLerp(.048f,.92f,f.phase);
            body+=spill[slot-1]*(Mathf.SmoothStep(0,1,t)*.78f+.22f*t*(2-t));
            if(f.phase>=.724f && priorTime[slot]<.724f && dt>0)blades.Play("fall",slot==1 ? .82f:.9f);
        }
        avatar.Root.SetPositionAndRotation(body,Quaternion.Euler(0,f.yaw,0));
        string clip=f.action=="light"&&f.combo>1?(f.combo==2?"returnCut":"finisher"):f.action;
        if(slot==0)avatar.lowReady=Mathf.SmoothStep(0,1,readyBlend);
        // Look toward the actual contact even when this hit removes our target
        // from the list of live opponents. Otherwise the killing blow can snap
        // over to the second guard on the very frame the sword connects.
        var opposite=slot==0 ? Focus() : match.Hero;
        if(slot==0 && match.ContactCount>0)
        {
            var touch=match.Contacts[impactPriority];
            opposite=touch.from==f ? touch.to:touch.from;
        }
        avatar.opponent=opposite==null ? avatar.Root.position : new Vector3(opposite.x,0,opposite.z);
        avatar.FightPose(f.speed,dt,clip,f.phase);
        if((f.action!=priorSwing[slot]||f.phase<priorTime[slot])&&(f.action=="heavy"||f.action=="light"||f.action=="enemy"||f.action=="dodge"))
            blades.Play(f.action,slot!=0 ? .72f : f.combo==3 ? 1.25f : 1);
        priorSwing[slot]=f.action;
        priorTime[slot]=f.phase;
    }
    // Distribute tactile feedback to every victim before pose evaluation.
    // Only the strongest cue drives the shared lens, audio and hit stop.
    void Reactions()
    {
        int best=-1;
        impactPriority=0;
        for(int i=0;i<match.ContactCount;i++)
        {
            var c=match.Contacts[i];
            if(c.kind=="dodge")continue;
            if(c.to!=match.Hero && c.to.hp<=0)PlanFall(c);
            bool guard=c.kind=="blocked";
            int priority=c.kind=="parry"?7:c.to==match.Hero?6:c.riposte?6:c.to.hp<=0?5:c.weighted?4:guard?2:3;
            if(priority>best){best=priority;impactPriority=i;}
            var avatar=c.to==match.Hero?captain:c.to==match.Enemies[0]?guards[0]:guards[1];
            float rad=c.to.yaw*Mathf.Deg2Rad;
            float side=(c.to.x-c.from.x)*Mathf.Cos(rad)-(c.to.z-c.from.z)*Mathf.Sin(rad);
            if(Mathf.Abs(side)<.32f)side=c.from==match.Hero?c.arc:-1;
            float power=guard?.64f:c.kind=="parry"?1.15f:c.weighted?1.38f:c.to==match.Hero?1.05f:.79f;
            avatar.Impulse(Mathf.Sign(side),power,guard,c.kind=="parry");
        }
    }
    void PlayDuel(Vector2 input,float dt,Keyboard kb,Mouse mouse,Gamepad pad,bool confirm)
    {
        if(match.Lost && endTime>.78f && (confirm||(kb!=null&&kb.rKey.wasPressedThisFrame))){ResetDuel();CursorMode();return;}
        bool light=(mouse!=null&&mouse.leftButton.wasPressedThisFrame)||(kb!=null&&kb.jKey.wasPressedThisFrame)||(pad!=null&&pad.buttonWest.wasPressedThisFrame);
        bool heavy=(kb!=null&&(kb.qKey.wasPressedThisFrame||kb.kKey.wasPressedThisFrame))||(pad!=null&&pad.buttonNorth.wasPressedThisFrame);
        bool block=(mouse!=null&&mouse.rightButton.isPressed)||(kb!=null&&kb.lKey.isPressed)||(pad!=null&&pad.leftShoulder.isPressed);
        bool guardDown=(mouse!=null&&mouse.rightButton.wasPressedThisFrame)||(kb!=null&&kb.lKey.wasPressedThisFrame)||(pad!=null&&pad.leftShoulder.wasPressedThisFrame);
        bool evade=(kb!=null&&kb.spaceKey.wasPressedThisFrame)||(pad!=null&&pad.buttonEast.wasPressedThisFrame);
        bool run=(kb!=null&&kb.leftShiftKey.isPressed)||(pad!=null&&pad.leftStickButton.isPressed);
        if(checkRun&&!controlRun)light=testStrike;
        if(recordShield)ShieldControls(ref block,ref guardDown,ref heavy);
        if((kb!=null&&kb.tabKey.wasPressedThisFrame)||(pad!=null&&pad.rightStickButton.wasPressedThisFrame))lockOn=!lockOn;
        if(!match.Lost)Look(dt,mouse,pad);
        if(input.sqrMagnitude>.02f||light||heavy||block||guardDown||evade)engaged=true;
        // The opening pose is visual only. Never gate the first input or
        // postpone a guard, even while the shoulder camera is crossing over.
        if(engaged&&readyBlend>0)
        {
            bool quick=light||heavy||block||guardDown||evade||match.Hero.action!="idle";
            readyBlend=Mathf.MoveTowards(readyBlend,0,dt*(quick?10f:4.65f));
        }
        pullBack=Mathf.MoveTowards(pullBack,engaged?1:0,dt*(shake?1.27f:1.76f));
        // Integrate partial frames at the boundary. A short stop must still
        // have the same duration if a single slow frame spans the entire hit.
        float stopped=Mathf.Min(dt,freeze);
        float focusTime=Mathf.Min(dt-stopped,parryFocus);
        float simdt=dt-.91f*stopped-.41f*focusTime;
        parryFocus=Mathf.Max(0,parryFocus-focusTime);
        DecayImpact(dt);
        var targetFoe=Focus();
        if(targetFoe!=null && lockOn && delay<=0 && engaged && !match.Lost)
        {
            float desired=Mathf.Atan2(targetFoe.x-match.Hero.x,targetFoe.z-match.Hero.z)*Mathf.Rad2Deg;
            yaw=Mathf.MoveTowardsAngle(yaw,desired,dt*128);
        }
        // Let the final blow settle before picking up the stranded crewman.
        // Keep a manual orbit intact when returning to free movement.
        else if(match.Won&&endTime>.52f&&lockOn&&delay<=0&&shake)
        {
            float desired=Mathf.Atan2(wreck.x-match.Hero.x-.51f,Mathf.Max(.1f,wreck.z-match.Hero.z))*Mathf.Rad2Deg;
            float ease=Mathf.SmoothStep(0,1,(endTime-.52f)/.29f);
            yaw=Mathf.MoveTowardsAngle(yaw,desired,Mathf.Min(76,Mathf.Abs(Mathf.DeltaAngle(yaw,desired))*4.7f)*ease*dt);
            pitch=Mathf.MoveTowards(pitch,6.9f,15*dt*ease);
        }
        var m=Relative(input);
        if(engaged)match.Step(simdt,m.x,m.y,yaw,light,heavy,block,evade,run,guardDown);
        if(openGuard!=null && (!openGuard.CanRiposte || match.Hero.action=="heavy" ||
           match.Hero.action=="light" || match.Hero.action=="dodge" || match.Hero.action=="hit"))
        {
            openGuard=null;
            flare=0;
        }
        if(hits!=match.HitSerial)Reactions();
        SetFighter(captain,match.Hero,simdt,0);
        for(int i=0;i<guards.Length;i++)SetFighter(guards[i],match.Enemies[i],simdt,i+1);
        if(match.Hero.speed>1&&(match.Hero.action=="idle"||match.Hero.action=="sprint"||match.Hero.action=="block"&&input.sqrMagnitude>.02f))
        {
            steps+=simdt*match.Hero.speed;
            if(steps>1.1f){steps=0;blades.Play("step",.47f);effects.Footfall(match.Hero.speed);}
        }
        if(hits!=match.HitSerial)
        {
            hits=match.HitSerial;
            var key=match.Contacts[impactPriority];
            ContactSignal(key);
            var foe=key.to;
            bool weighted=key.weighted;
            attackSign=key.arc;
            if(foe==match.Hero)attackSign=-1;
            shock=weighted?1.39f:foe==match.Hero?1.08f:.74f;
            callout="";flare=.74f;
            switch(key.kind)
            {
                case "parry":
                    openGuard=foe;
                    callout=usingPad?"쳐내기 성공   ·   Y로 반격":"쳐내기 성공   ·   Q로 반격";
                    impact=.23f;shock=1.26f;freeze=.115f;parryFocus=.32f;flare=.91f;break;
                case "blocked":callout=foe==match.Hero?"방어 성공":"적이 막았다   ·   강공격으로 방패를 깨세요";impact=.18f;freeze=.042f;break;
                case "dodge":callout=match.Hero.action=="dodge"?"회피":"";break;
                default:
                    impact=.23f;freeze=weighted?.090f:.052f;
                    if(key.riposte)
                    {
                        freeze=.117f;
                        shock=1.47f;
                        callout="반격 적중";
                        flare=.64f;
                    }
                    else if(key.from==match.Hero && match.Hero.combo==3)
                    {
                        // Let the third stroke settle before the next guard
                        // closes. Preserve the same hit frame and recovery.
                        learnedChain=true;
                        callout="마무리 베기 적중";
                        flare=.68f;
                    }
                    if(foe==match.Hero)wound=.52f;
                    break;
            }
            if(key.kind!="dodge")
            {
                blades.Play(key.riposte?"riposte":key.kind,weighted?1.2f:1);
                bool split=false;
                for(int i=0;i<match.ContactCount;i++){
                    if(i==impactPriority||match.Contacts[i].kind=="dodge")continue;
                    effects.Strike(match,match.Contacts[i],shock,-1);split=true;
                }
                effects.Strike(match,key,shock,split?1:0);
            }
        }
        ReadBattle(dt);
        if(match.Lost && endTime<.47f && endTime+dt>=.47f)blades.Play("fall",.93f);
        windup=Mathf.MoveTowards(windup,match.Hero.action=="heavy"&&match.Hero.phase<.48f?1:0,dt*5.5f);
        Orbit(1-Mathf.Exp(-dt*12),true);
        effects.Tick(dt,match);
        if(match.Lost && endTime==0)CursorMode();
        if(match.Won||match.Lost)endTime+=dt;
        if(match.Won&&endTime>1.65f){effects.Clear();Show(Beat.Beach);}
    }
    void DecayImpact(float dt)
    {
        flare=Mathf.Max(0,flare-dt);impact=Mathf.Max(0,impact-dt);freeze=Mathf.Max(0,freeze-dt);wound=Mathf.Max(0,wound-dt);
    }
    // All battle dimensions are in the same virtual pixels as the pause
    // screen. The key row fits the 1100 px minimum even on a 4:3 window.
    static readonly Color combatInk=new Color(.024f,.049f,.075f,.94f);
    static readonly Color combatRule=new Color(.83f,.69f,.44f,.44f);
    void CombatKey(float x,float y,float width,string key,bool lit)
    {
        Bar(x,y,width,27,lit?gold:combatRule);
        if(!lit)Bar(x+1,y+1,width-2,25,combatInk);
        Label(x,y-1,width,28,key,15,lit?ink:linen);
    }
    void CombatControl(float x,float y,float width,string key,string caption,bool lit)
    {
        CombatKey(x,y,width,key,lit);
        Label(x+width+7,y-2,95,30,caption,16,lit?gold:linen,TextAnchor.MiddleLeft);
    }
    void BattleControls(float w,float h)
    {
        var hero=match.Hero;
        bool warning=match.Enemies[0].ParryTiming||match.Enemies[1].ParryTiming;
        bool reply=openGuard!=null&&openGuard.CanRiposte;
        float x=(w-1024)*.5f,y=h-41;
        Bar(0,h-55,w,55,panels);
        Bar(x,h-55,1024,1,combatRule);
        CombatControl(x,y,usingPad?79:64,usingPad?"왼쪽 스틱":"WASD","이동",hero.speed>.14f);
        CombatControl(x+143,y,usingPad?71:55,usingPad?"LS 누름":"Shift","달리기",hero.action=="sprint");
        bool cutting=hero.action=="light";
        CombatControl(x+291,y,usingPad?35:65,usingPad?"X":"좌클릭","베기",cutting);
        if(cutting)
        {
            for(int j=0;j<3;j++)
            {
                bool buffered=j>=hero.combo&&j<hero.combo+match.BufferedLights;
                Bar(x+291+j*35,y+31,31,3,j<hero.combo?gold:buffered?queuedCut:combatRule);
            }
        }
        CombatControl(x+421,y,35,usingPad?"Y":"Q",reply?"반격":"강공격",reply||hero.action=="heavy");
        CombatControl(x+545,y,usingPad?45:65,usingPad?"LB":"우클릭",warning?"쳐내기":"방어",warning||hero.action=="block");
        CombatControl(x+700,y,usingPad?35:63,usingPad?"B":"Space","회피",hero.action=="dodge");
        Bar(x+841,y+2,1,23,combatRule);
        CombatControl(x+862,y,usingPad?68:46,usingPad?"RS 누름":"Tab",lockOn?"대상 고정 켬":"대상 고정 끔",false);
    }
    // The welcome card goes away on the first step. Keep a single cue in
    // reach of the key row until the first encounter teaches the sequence.
    // The three marks track strokes, not a promise of three hits.
    void ChainCue(float mid,float h)
    {
        var hero=match.Hero;
        if(match.Veteran || learnedChain || !lockOn || openGuard!=null ||
           hero.stamina<12 || match.Enemies[0].hp<=0 || match.Enemies[1].hp<=0)return;
        var foe=Focus();
        if(foe==null || foe.ParryTiming)return;
        bool cutting=hero.action=="light";
        if(!cutting && hero.action!="idle" && hero.action!="sprint")return;
        float dx=foe.x-hero.x,dz=foe.z-hero.z;
        float gap=dx*dx+dz*dz;
        bool approach=gap>2.75f*2.75f;
        if(approach&&(cutting||gap>6.5f*6.5f))return;
        int arc=cutting?hero.combo:0;
        int accepted=arc+match.BufferedLights;
        string cue=approach?"파수병에게 다가가세요":
            accepted>=3?(arc==3?"마무리 베기":"연속 베기 예약 완료"):
            accepted==2?(usingPad?"X 한 번 더":"좌클릭 한 번 더"):
            accepted==1?(usingPad?"X 두 번 더":"좌클릭 두 번 더"):
            (usingPad?"X 세 번   ·   연속 베기":"좌클릭 세 번   ·   연속 베기");
        float y=h-110;
        Bar(mid-178,y,356,42,combatInk);
        for(int i=0;i<3;i++)
        {
            float left=mid-146+24*i;
            Bar(left,y+10,10,22,i<arc?gold:i<accepted?queuedCut:combatRule,24);
        }
        Bar(mid-66,y+9,1,24,combatRule);
        Label(mid-62,y,236,40,cue,17,accepted>=3||(!approach&&accepted==0)?gold:linen);
    }
    void BattleOpening(float centre,float h)
    {
        float top=h-184;
        Bar(centre-374,top,748,111,combatInk);
        Bar(centre-93,top,186,2,rimColor);
        Label(centre-271,top+6,542,36,"파수병 둘을 쓰러뜨리세요",23,gold);
        Bar(centre,top+49,1,48,combatRule);
        string first=match.Veteran?"방패 깨기":"세 번 연속 베기";
        string attack=match.Veteran?
            (usingPad?"적이 방어할 때 Y로 강공격하세요.":"적이 방어할 때 Q로 강공격하세요."):
            (usingPad?"가까이 다가가 X를 세 번 누르세요.":"가까이 다가가 좌클릭을 세 번 누르세요.");
        Label(centre-362,top+44,348,25,first,17,linen);
        Label(centre-362,top+70,348,28,attack,15,gold);
        Label(centre+14,top+44,348,25,"쳐내고 반격하기",17,linen);
        Label(centre+14,top+70,348,28,usingPad?
              "칼끝이 번쩍일 때 LB를 누른 뒤 Y로 반격하세요.":
              "칼끝이 번쩍일 때 우클릭하고 Q로 반격하세요.",15,gold);
    }
    void BattleResult(float centre,string text,float time,bool objective)
    {
        // One short line between player status and settings, above every
        // projected attack cue. A kill can still show its riposte first.
        float fade=Mathf.Clamp01(time*7.5f);
        float width=objective?348:text.Length>17?420:text.Length>8?312:206;
        float left=centre-width*.5f;
        Color bg=combatInk,accent=gold;
        bg.a*=fade;accent.a*=fade;
        Bar(left,13,width,44,bg);
        Bar(left,13,2,44,accent);
        Bar(left+width-2,13,2,44,accent);
        Label(left+5,13,width-10,43,text,width>400?17:19,accent);
    }
    void BattleHUD(float w,float h,float scale)
    {
        if(paused)return;
        float centre=w*.5f;
        if(wound>0)
        {
            Bar(0,0,w,h,new Color(.49f,.014f,.003f,wound*wound*.53f));
            Bar(0,0,w,3,new Color(.77f,.18f,.06f,wound));
        }
        if(match.Lost)
        {
            // Retire all prompts and health bars immediately. The retry key
            // appears on exactly the first frame in which it is accepted.
            float fade=Mathf.SmoothStep(0,1,Mathf.InverseLerp(.22f,.72f,endTime));
            Bar(0,0,w,h,new Color(.055f,.021f,.023f,.74f*fade));
            if(endTime<.58f)return;
            float y=h*.28f;
            Bar(centre-288,y-94,576,179,new Color(.02f,.035f,.05f,.79f*fade));
            Label(centre-274,y-87,548,51,"쓰러졌습니다",32,gold);
            Bar(centre-120,y-26,240,1,rimColor);
            Label(centre-277,y-18,554,38,usingPad?
                "LB를 길게 눌러 막거나, 칼끝이 번쩍일 때 짧게 눌러 쳐내세요.":
                "우클릭을 유지해 막거나, 칼끝이 번쩍일 때 짧게 눌러 쳐내세요.",17,linen);
            if(endTime>.78f)
            {
                float width=usingPad?42:150;
                float x=centre-(width+125)*.5f;
                CombatKey(x,y+42,width,usingPad?"A":"R / Enter / 좌클릭",true);
                Label(x+width+10,y+37,128,36,"다시 싸우기",20,linen,TextAnchor.MiddleLeft);
            }
            return;
        }
        if(!match.Won)
        {
            DuelReadout(w,h,scale);
            BattleControls(w,h);
            if(!engaged)BattleOpening(centre,h);
            else ChainCue(centre,h);
        }
        if(openGuard!=null&&openGuard.CanRiposte&&flare>0)
            BattleResult(centre,usingPad?"쳐내기 성공   ·   Y로 반격":"쳐내기 성공   ·   Q로 반격",flare,false);
        else if(flare>0&&!string.IsNullOrEmpty(callout))
            BattleResult(centre,callout,flare,false);
        else if(match.Won)
            BattleResult(centre,"길이 열렸습니다   ·   다몬에게 이동",1.65f-endTime,true);
        else if(recoilTime>0&&!string.IsNullOrEmpty(contactText))
            BattleResult(centre,contactText,recoilTime,false);
    }
}
