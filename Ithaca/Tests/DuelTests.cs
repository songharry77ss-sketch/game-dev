using System;
using System.Collections.Generic;

// All scenarios drive the production simulation. No engine or test package
// is required. Public coordinates are set only to arrange focused fixtures.
public static class DuelTests
{
    const float Frame = 1f/60;
    static int checks;
    static void Check(bool ok, string label)
    {
        checks++;
        if(!ok) throw new Exception("Duel test failed: " + label);
    }
    static void Near(float actual, float wanted, string label)
    {
        Check(Math.Abs(actual-wanted)<.0001f, label+" ("+actual+" vs "+wanted+")");
    }
    static void FrameStep(Duel d, bool light=false, bool heavy=false, bool guard=false,
                          bool dodge=false, float mx=0, float mz=0, float yaw=0)
    {
        d.Step(Frame,mx,mz,yaw,light,heavy,guard,dodge,false);
    }
    static Duel Close(bool veteran=false)
    {
        Duel d=new Duel();
        d.Veteran=veteran;
        d.Reset(0,0,1);
        d.Enemies[0].x=0; d.Enemies[0].z=1.8f;
        return d;
    }
    static void WaitForWindup(Duel d)
    {
        for(int i=0;i<240;i++)
        {
            var f=d.Enemies[0];
            if(f.action=="enemy" && f.phase>.43f) return;
            FrameStep(d);
        }
        Check(false,"opponent did not signal an attack");
    }
    static void Defense()
    {
        Duel d=Close();
        WaitForWindup(d);
        Check(d.Enemies[0].ParryTiming,"shield cue covers late guard");
        d.Step(Frame,0,0,0,false,false,false,false,false,true);
        for(int j=0;j<15 && d.HitSerial==0;j++) FrameStep(d);
        Check(d.LastEvent=="parry" && d.LastVictim==d.Enemies[0],"fresh guard parries");
        Check(d.Enemies[0].CanRiposte && !d.Contacts[0].riposte,"parry opens the window before damage");
        Check(d.Hero.action=="parry" && d.Hero.hp==100,"parry pose and health");
        for(int j=0;j<17;j++) FrameStep(d);
        FrameStep(d,heavy:true);
        for(int j=0;j<30 && d.HitSerial<2;j++) FrameStep(d);
        Near(d.Enemies[0].hp,2,"parry enables a 72 damage riposte");
        Check(!d.Enemies[0].CanRiposte && d.ContactCount==1 && d.Contacts[0].riposte,"counter impact consumes the opening");
        d=Close();
        WaitForWindup(d);
        for(int j=0;j<15 && d.HitSerial==0;j++) FrameStep(d,guard:true);
        for(int j=0;j<43;j++) FrameStep(d);
        Check(!d.Enemies[0].CanRiposte,"late heavy prompt closes before exposure ends");
        FrameStep(d,heavy:true);
        for(int j=0;j<30 && d.HitSerial<2;j++) FrameStep(d);
        Check(d.ContactCount==1 && !d.Contacts[0].riposte,"late impact gets no counter credit");

        d=Close();
        for(int j=0;j<180 && d.HitSerial==0;j++) FrameStep(d,guard:true);
        Check(d.LastEvent=="blocked" && d.LastVictim==d.Hero && d.Hero.hp==100,"held shield blocks");
        Check(!d.Enemies[0].CanRiposte && !d.Contacts[0].riposte,"held shield doesn't grant a counter");
        Near(d.Hero.stamina,80,"block stamina");
        d=Close();
        WaitForWindup(d);
        d.Hero.stamina=0;
        for(int j=0;j<20 && d.HitSerial==0;j++) FrameStep(d,guard:true);
        Check(d.LastEvent=="hit" && d.Hero.hp==77 && d.Hero.action=="hit","guard break");

        d=Close();
        WaitForWindup(d);
        FrameStep(d,dodge:true);
        for(int j=0;j<20 && d.HitSerial==0;j++) FrameStep(d);
        Check(d.LastEvent=="dodge" && d.Hero.hp==100 && d.Hero.action=="dodge","dodge window");
        Near(d.Hero.stamina,78,"roll cost");
        for(int i=0;i<120;i++) FrameStep(d,mz:-1);
        Check(d.Hero.stamina>78,"stamina regenerates");

        d=Close();
        for(int j=0;j<180 && d.HitSerial==0;j++) FrameStep(d,guard:true,yaw:180);
        Check(d.LastEvent=="hit" && d.Hero.hp==83,"shield does not protect back");
    }

    static void DefenseBuffers()
    {
        Duel d=Close();
        WaitForWindup(d);
        for(int j=0;j<15 && d.HitSerial==0;j++) FrameStep(d,guard:true);
        for(int j=0;j<6;j++) d.Step(Frame*.09f,0,0,0,false,j==0,false,false,false);
        Check(d.Hero.action=="parry","immediate riposte respects parry recovery");
        for(int j=0;j<46;j++) FrameStep(d);
        Near(d.Enemies[0].hp,2,"single press in hit stop delivers the riposte");
        Check(d.HitSerial==2,"riposte issued once");

        d=new Duel();
        d.Step(1f/240,0,0,0,false,false,true,false,false);
        d.Step(1f/240,0,0,0,false,false,false,false,false);
        Check(d.Hero.action=="block","short guard survives a sub-tick release");
        FrameStep(d);
        Check(d.Hero.action=="idle","released guard does not stick");
        d.Reset(0,0,1);
        d.Step(1f/120,0,0,0,false,false,false,false,false,true);
        Check(d.Hero.action=="block","guard pressed and released in one input frame");
        d.Reset(0,0,1);
        FrameStep(d,light:true);
        for(int j=0;j<24;j++) FrameStep(d);
        FrameStep(d,guard:true);
        Check(d.Hero.action=="light","short guard cannot cancel a swing");
        for(int j=0;j<8 && d.Hero.action=="light";j++)
            d.Step(1f/120,0,0,0,false,false,false,false,false);
        Check(d.Hero.action=="block","late guard edge survives attack recovery");
    }

    static void Strikes()
    {
        Duel d=Close();
        FrameStep(d,light:true);
        Check(d.Hero.action=="light" && d.Hero.combo==1,"light attack starts");
        for(int i=0;i<90 && !d.Won;i++)
        {
            int old=d.HitSerial;
            FrameStep(d,light:i==11 || i==30);
            if(d.HitSerial>old)
            {
                Check(d.Hero.phase>.48f && d.Hero.phase<.62f,"contact during swing");
                Check(d.Hero.combo==d.HitSerial,"combo count matches impacts");
            }
        }
        Check(d.Won && !d.Lost && d.HitSerial==3,"three-hit combo kills first opponent");
        for(int i=0;i<150;i++) FrameStep(d,light:true);
        Check(d.Enemies[0].action=="dead" && d.Enemies[0].phase==1 && d.HitSerial==3,"dead remains dead");
        d.Reset(0,0,2);
        Check(!d.Won && !d.Lost && d.HitSerial==0 && d.LastVictim==null && d.LastEvent==null,"retry after victory");
        Check(d.Hero.hp==100 && d.Hero.stamina==100 && d.Enemies[0].z==6 && d.Enemies[1].z==10,"spawn state");
        FrameStep(d,light:true);
        for(int i=0;i<28;i++) FrameStep(d);
        Check(d.HitSerial==0,"air swing cannot hit at range");
        d=Close();
        d.Enemies[0].x=2.7f; d.Enemies[0].z=.3f;
        FrameStep(d,heavy:true);
        for(int i=0;i<32;i++) FrameStep(d);
        Check(d.Hero.x>.6f && d.Hero.yaw>60 && d.Enemies[0].hp==26,"soft aim and heavy lunge");
        d=Close();
        d.Hero.stamina=1;
        FrameStep(d,light:true);
        Check(d.Hero.action=="idle","exhausted strike rejected");
        d=Close();
        d.Step(1f/240,0,0,0,true,false,false,false,false);
        d.Step(1f/240,0,0,0,false,false,false,false,false);
        Check(d.Hero.action=="light","short press survives sub-tick frame");
    }

    static void RapidChain()
    {
        foreach(int hz in new[]{30,60,120})
        {
            var d=Close();
            for(int i=0;i<hz;i++)
            {
                d.Step(1f/hz,0,0,0,i==0 || i==hz/10 || i==hz/5,false,false,false,false);
                if(i==hz/10) Check(d.BufferedLights==1,"second stroke reserved at "+hz);
                if(i==hz/5) Check(d.BufferedLights==2,"third stroke reserved at "+hz);
                if(i==hz/2) Check(d.Hero.combo==2 && d.BufferedLights==1,"second stroke consumed once");
            }
            Check(d.Won && d.HitSerial==3 && d.BufferedLights==0,"three quick taps finish the chain at "+hz);
            Near(d.Hero.stamina,64,"three full stamina costs");
        }

        // Additional taps during the first two cuts can't book a fourth swing.
        var air=new Duel();
        for(int i=0;i<60;i++) FrameStep(air,light:i<36);
        Check(air.Hero.combo==3 && air.BufferedLights==0,"mashing is bounded by the finisher");
        for(int i=0;i<18;i++) FrameStep(air);
        Check(air.Hero.action=="idle","no extra attack after finisher");

        foreach(string cancel in new[]{"guard","roll","heavy","shield","win","reset","tired"})
        {
            var d=Close(cancel=="shield");
            if(cancel=="win") d.Enemies[0].hp=1;
            if(cancel=="tired") d.Hero.stamina=14;
            for(int i=0;i<13;i++) FrameStep(d,light:i%6==0);
            Check(d.BufferedLights==2,"two follow-ups before "+cancel);
            if(cancel=="reset") d.Reset(0,0,1);
            else FrameStep(d,guard:cancel=="guard",dodge:cancel=="roll",heavy:cancel=="heavy");
            for(int i=0;i<9;i++) FrameStep(d,guard:cancel=="guard");
            Check(d.BufferedLights==0 && d.Hero.combo<2,"clear pending strokes on "+cancel);
            if(cancel=="heavy") Check(d.Hero.action=="heavy","strong attack replaces queued cuts");
            if(cancel=="roll") Check(d.Hero.action=="dodge","roll replaces queued cuts");
            if(cancel=="shield") Check(d.LastEvent=="blocked","veteran shield stops the chain");
            if(cancel=="win") Check(d.Won,"victory stops the chain");
        }
        foreach(int health in new[]{100,1})
        {
            var d=Close();
            WaitForWindup(d);
            d.Hero.hp=health;
            FrameStep(d,light:true);
            FrameStep(d,light:true);
            Check(d.BufferedLights==1,"cut queued before enemy contact");
            for(int i=0;i<12 && d.HitSerial==0;i++) FrameStep(d);
            Check(d.LastVictim==d.Hero && d.BufferedLights==0 && d.Lost==(health==1),
                  "incoming damage clears the chain, including defeat");
        }
    }

    static void CrowdedRiposte()
    {
        foreach(int hz in new[]{30,60})
        foreach(int slot in new[]{0,1})
        {
            var d=new Duel { Veteran=true };
            d.Reset(0,0,2);
            var open=d.Enemies[0];
            var shield=d.Enemies[1];
            open.x=0; open.z=1.8f; shield.z=25;
            WaitForWindup(d);
            for(int i=0;i<15 && d.HitSerial==0;i++) FrameStep(d,guard:true);
            Check(open.CanRiposte && d.LastVictim==open,"real deflection before crowded counter");
            for(int i=0;i<17;i++) FrameStep(d);
            if(slot==1) Array.Reverse(d.Enemies);
            // A nearer guard is in the same sweep but is not the one parried.
            open.x=slot==0 ? -.88f : .88f;
            open.z=1.72f;
            shield.x=0; shield.z=.96f;
            FrameStep(d);
            Check(shield.action=="block","competing shield raised");
            for(int i=0;i<hz && d.HitSerial==1;i++)
            {
                d.Step(1f/hz,0,0,0,false,i==0,false,false,false);
                if(i==0) Check(Math.Abs(d.Hero.yaw)>20,"riposte tracks the deflected opponent");
            }
            Check(d.HitSerial==2 && d.ContactCount==1 && d.Contacts[0].riposte &&
                  d.LastVictim==open && open.hp==0,"one counter lands regardless of array order");
            Near(shield.hp,shield.maxHp,"no free shield break on a counter");
        }
    }

    static void Squad()
    {
        Duel d=new Duel();
        int prior=-1000;
        var attacks=new HashSet<Duel.Fighter>();
        for(int i=0;i<1000 && !d.Lost;i++)
        {
            int previous=d.HitSerial;
            FrameStep(d);
            int striking=0;
            foreach(var e in d.Enemies)
                if(e.action=="enemy"){ striking++;attacks.Add(e); }
            if(striking>1) Check(false,"enemies wind up in turns");
            if(d.HitSerial!=previous)
            {
                Check(i-prior>=80,"minimum interval between enemy hits");
                prior=i;
                Check(d.LastEvent=="hit" && d.LastVictim==d.Hero,"incoming damage event");
            }
        }
        Check(attacks.Count==2,"both opponents engage");
        Check(d.Lost && !d.Won && d.Hero.hp==0 && d.Hero.action=="dead","defeat");
        d.Reset(0,0,2);
        int presses=0;
        for(int i=0;i<900 && !d.Won && !d.Lost;i++)
        {
            bool close=false;
            float nearest=100;
            foreach(var e in d.Enemies)
            {
                if(e.hp==0) continue;
                float x=e.x-d.Hero.x, z=e.z-d.Hero.z;
                nearest=Math.Min(nearest,(float)Math.Sqrt(x*x+z*z));
            }
            close=nearest<2.65f;
            bool press=close && i%20==0;
            if(press) presses++;
            FrameStep(d,light:press,mz:close ? 0 : 1);
        }
        Check(d.Won && !d.Lost && presses>=3,"playable victory from default spawn");
    }

    static void Compare(Duel.Fighter a,Duel.Fighter b)
    {
        Near(a.x,b.x,"frame-independent x"); Near(a.z,b.z,"frame-independent z");
        Near(a.hp,b.hp,"frame-independent hp"); Near(a.speed,b.speed,"frame-independent speed");
        Near(a.stamina,b.stamina,"frame-independent stamina");
        Near(a.yaw,b.yaw,"frame-independent facing");
        Near(a.phase,b.phase,"frame-independent action phase");
        Check(a.action==b.action && a.combo==b.combo,"frame-independent animation");
        Check(a.x>=-4 && a.x<=4 && a.z>=-1 && a.z<=26 && a.phase>=0 && a.phase<=1,"arena and animation bounds");
    }

    static void VeteranRules()
    {
        var d=Close(true);
        FrameStep(d);
        Check(d.Enemies[0].action=="block","veteran raises a shield on approach");
        FrameStep(d,light:true);
        for(int i=0;i<40 && d.HitSerial==0;i++) FrameStep(d);
        Check(d.LastEvent=="blocked" && d.LastVictim==d.Enemies[0] && d.Enemies[0].hp==74,
              "a frontal light attack bounces off a veteran shield");
        for(int i=0;i<40 && d.Enemies[0].action!="enemy";i++) FrameStep(d);
        Check(d.Enemies[0].action=="enemy" && d.Enemies[0].duration==.9f,"shield counter");
        d=Close(true);
        FrameStep(d,heavy:true);
        for(int i=0;i<60 && d.HitSerial==0;i++) FrameStep(d);
        Check(d.Enemies[0].action=="hit" && d.Enemies[0].hp==40,"heavy exposes shield bearer");
        for(int i=0;i<48 && !d.Won;i++) FrameStep(d,light:i==7);
        Check(d.Won,"buffered light strike defeats exposed veteran");
        d=Close(true);
        for(int i=0;i<180 && d.HitSerial==0;i++) FrameStep(d,guard:true);
        Check(d.LastEvent=="blocked" && d.LastVictim==d.Hero,"veteran thrust reaches shield");
        FrameStep(d,light:true);
        for(int i=0;i<35 && d.HitSerial==1;i++) FrameStep(d);
        Check(d.Enemies[0].hp==51,"thrust recovery leaves the veteran open");
        d.Reset(0,0,2);
        for(int i=0;i<900 && !d.Lost && !d.Won;i++) FrameStep(d,light:i%7==0);
        Check(d.Lost && d.Enemies[0].hp>0 && d.Enemies[1].hp>0,"repeated light attacks lose");
        d.Reset(0,0,2);
        int parries=0;
        bool punish=false;
        for(int i=0;i<720 && !d.Won && !d.Lost;i++)
        {
            bool guard=false;
            foreach(var e in d.Enemies)
                if(e.action=="enemy" && e.phase>=.4f && e.phase<.55f) guard=true;
            int before=d.HitSerial;
            bool heavy=punish && d.Hero.action=="idle";
            if(heavy) punish=false;
            FrameStep(d,guard:guard,heavy:heavy);
            if(before!=d.HitSerial && d.LastEvent=="parry") { parries++; punish=true; }
        }
        Check(d.Won && d.Hero.hp==100 && parries==2,"two clean ripostes clear veteran encounter");
        d.Veteran=false;
        d.Reset(0,0,1);
        d.Enemies[0].z=1.8f;
        FrameStep(d);
        Check(d.Enemies[0].action=="idle","standard rules restored on reset");
    }

    static void FixedRate()
    {
        var slow=new Duel();
        var fast=new Duel();
        for(int i=0;i<360;i++)
        {
            float mx=(float)Math.Sin(i*.083)*.55f, mz=i<40 ? 1 : i<90 ? -.25f : 0;
            bool light=i==38 || i==48 || i==60 || i==178;
            bool heavy=i==130 || i==218, dodge=i==78 || i==170;
            bool block=i>90 && i<124, run=i<18;
            slow.Step(1f/30,mx,mz,0,light,heavy,block,dodge,run);
            fast.Step(Frame,mx,mz,0,light,heavy,block,dodge,run);
            fast.Step(Frame,mx,mz,0,false,false,block,false,run);
            Compare(slow.Hero,fast.Hero);
            for(int j=0;j<2;j++) Compare(slow.Enemies[j],fast.Enemies[j]);
            Check(slow.HitSerial==fast.HitSerial && slow.LastEvent==fast.LastEvent &&
                  slow.Won==fast.Won && slow.Lost==fast.Lost,"frame-independent game outcome");
        }
        Check(slow.HitSerial>=2,"mixed scenario exercised collisions");
        var d=new Duel();
        d.Step(.2f,1,1,0,false,false,false,false,true);
        Near(d.Hero.speed,6.35f,"sprint diagonal normalization");
        d.Reset(4,26,2);
        d.Step(.1f,1,1,0,false,false,false,false,false);
        Check(d.Hero.x==4 && d.Hero.z==26 && d.Hero.speed==0,"wall blocks movement");
        d.Reset(0,0,2);
        d.Enemies[0].x=d.Enemies[1].x=0;
        d.Enemies[0].z=d.Enemies[1].z=2;
        FrameStep(d);
        float dx=d.Enemies[0].x-d.Enemies[1].x, dz=d.Enemies[0].z-d.Enemies[1].z;
        Check(dx*dx+dz*dz>.64f,"coincident opponents separate");
    }

    static void MultiContact()
    {
        foreach(int rate in new[]{30,60,120})
        {
            var d=new Duel();
            for(int i=0;i<2;i++)
            {
                d.Enemies[i].x=i==0?-.49f:.49f;
                d.Enemies[i].z=1.53f;
            }
            for(int frame=0;frame<rate&&d.HitSerial==0;frame++)
                d.Step(1f/rate,0,0,0,false,frame==0,false,false,false);
            Check(d.HitSerial==2 && d.ContactCount==2,"sweep captured two contacts at "+rate);
            for(int i=0;i<2;i++)
            {
                var contact=d.Contacts[i];
                Check(contact.from==d.Hero && contact.to==d.Enemies[i] && contact.kind=="hit" &&
                      contact.weighted && contact.arc==1,"contact metadata matches each enemy");
                Near(contact.to.maxHp-contact.to.hp,48,"heavy damage once per target");
            }
            FrameStep(d);
            Check(d.ContactCount==0 && d.HitSerial==2,"event consumed once");
            d.Reset(0,0,2);
            Check(d.Contacts[0].from==null && d.ContactCount==0,"clear contact references on reset");
        }
    }
    public static string Run()
    {
        checks=0;
        Defense(); DefenseBuffers(); Strikes(); RapidChain(); CrowdedRiposte();
        Squad(); FixedRate(); VeteranRules(); MultiContact();
        return "Duel passed " + checks + " checks, including 360 matched 30/60 Hz snapshots.";
    }
}
