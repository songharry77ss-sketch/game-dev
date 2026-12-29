using UnityEngine;

// Combat information follows the blade and the person who is about to strike.
// World-to-screen projection is sampled after the camera has settled each frame.
public sealed partial class Prologue
{
    readonly float[] trailingHealth = new float[3];
    readonly float[] lastHealth = new float[3];
    readonly float[] lag = new float[3];
    float hurtHeading;
    float groupWidth;
    float closingTime;
    float recoilTime;
    float recoveryPrompt;
    string contactText="";
    static readonly Color rimColor = new Color(.86f,.7f,.4f,.83f);
    static readonly Color panelDark = new Color(.028f,.039f,.056f,.86f);
    static readonly Color damageColor = new Color(.82f,.2f,.146f);
    static readonly Color warningColor = new Color(1,.41f,.22f);

    void ResetReadout()
    {
        for(int i=0;i<3;i++){trailingHealth[i]=lastHealth[i]=1;lag[i]=0;}
        closingTime=groupWidth=hurtHeading=recoveryPrompt=recoilTime=0;
        contactText="";
    }
    void ReadBattle(float dt)
    {
        for(int i=0;i<3;i++)
        {
            var unit=i==0?match.Hero:match.Enemies[i-1];
            float now=Mathf.Clamp01(unit.hp/unit.maxHp);
            if(now<lastHealth[i])lag[i]=.21f;
            lag[i]-=dt;
            if(lag[i]<0)trailingHealth[i]=Mathf.MoveTowards(trailingHealth[i],now,dt*1.3f);
            lastHealth[i]=now;
        }
        recoilTime=Mathf.Max(0,recoilTime-dt);
        recoveryPrompt=Mathf.Max(0,recoveryPrompt-dt);
        if(match.Hero.stamina<15)recoveryPrompt=.67f;
        if(match.Won)closingTime=Mathf.Min(1.4f,closingTime+dt);
        // Add just enough room for a second flanking opponent. Avoid changing
        // zoom on every footstep and never overrule a manual orbit.
        float target=0;
        if(engaged&&lockOn&&delay<=0&&!match.Won)
        {
            var h=match.Hero;
            float rad=yaw*Mathf.Deg2Rad;
            foreach(var f in match.Enemies)
            {
                if(f.hp<=0)continue;
                float dx=f.x-h.x,dz=f.z-h.z;
                if(dx*dx+dz*dz>16)continue;
                float side=dx*Mathf.Cos(rad)-dz*Mathf.Sin(rad);
                float front=dx*Mathf.Sin(rad)+dz*Mathf.Cos(rad);
                target=Mathf.Max(target,Mathf.InverseLerp(1.45f,3.1f,Mathf.Abs(side-.55f)-front*.29f));
            }
        }
        groupWidth=Mathf.MoveTowards(groupWidth,target,dt*(target>groupWidth?2.2f:.94f));
    }
    void ContactSignal(Duel.Contact contact)
    {
        var source=contact.from;
        var hero=match.Hero;
        recoilTime=0;
        if(contact.to==hero&&source!=null)
            hurtHeading=Mathf.Atan2(source.x-hero.x,source.z-hero.z)*Mathf.Rad2Deg;
        if(source==hero&&contact.kind=="hit"&&contact.to.hp>0)
        {
            contactText=source.action=="heavy"?"강타":source.combo==3?"연속 베기":null;
            if(contactText!=null)recoilTime=.45f;
        }
    }
    // Draw a small bronze lozenge, avoiding a dependency on Unicode symbols
    // being present in the selected Korean font on each platform.
    void TargetMark(float x,float y,float s,Color tint)
    {
        Bar(x-s,y-s,s*2,s*2,panelDark,45);
        Bar(x-s+1,y-s+1,(s-1)*2,(s-1)*2,tint,45);
        Bar(x-s+2.6f,y-s+2.6f,(s-2.6f)*2,(s-2.6f)*2,panelDark,45);
    }
    void Incoming(float w,float h,float heading,string description,Color tint,float visibility)
    {
        float angle=Mathf.DeltaAngle(yaw,heading)*Mathf.Deg2Rad;
        float x=w*(.5f+.406f*Mathf.Sin(angle));
        float y=h*(.495f-.305f*Mathf.Cos(angle));
        tint.a=visibility;
        for(int side=-1;side<=1;side+=2)
        {
            float a=angle+28*side*Mathf.Deg2Rad;
            Bar(x-11+side*11*Mathf.Cos(a),y-2+side*11*Mathf.Sin(a),22,4,tint,a*Mathf.Rad2Deg);
        }
        if(string.IsNullOrEmpty(description))return;
        float top=y+(Mathf.Cos(angle)>.05f?12:-40);
        Bar(x-66,top,132,26,panelDark);
        Label(x-66,top,132,26,description,15,tint);
    }
    void GuardCue(Duel.Fighter enemy,float x,float y,bool reply)
    {
        bool now=!reply&&enemy.ParryTiming;
        string key=reply?(usingPad?"Y":"Q"):(usingPad?"LB":"우클릭");
        Color strip=reply?gold:now?linen:warningColor;
        Bar(x-76,y-53,152,46,now?new Color(.53f,.095f,.04f,.97f):combatInk);
        CombatKey(x-68,y-48,61,key,reply||now);
        Label(x-5,y-50,79,30,reply?"반격":now?"지금 방어":"방어 준비",16,reply?gold:linen);
        Bar(x-68,y-16,136,4,combatRule);
        if(reply)
        {
            // The heavy swing must reach its contact frame before recovery.
            // Show the usable part of the stun, including hit stop and focus.
            float window=Mathf.Max(.001f,enemy.duration-.82f*.54f);
            float remaining=Mathf.Clamp01(1-enemy.age/window);
            Bar(x-68,y-16,136*remaining,4,strip);
        }
        else
        {
            // Give the player the full wind-up to read the key. The pale
            // notch marks the start of the same window as the blade glint.
            float strike=Mathf.Max(.001f,enemy.duration*.54f);
            float notch=136*Mathf.Clamp01(1-.16f/strike);
            Bar(x-68,y-16,136*Mathf.Clamp01(enemy.age/strike),4,strip);
            Bar(x-69+notch,y-18,2,8,linen);
        }
    }
    void DuelReadout(float w,float h,float scale)
    {
        var hero=match.Hero;
        float health=lastHealth[0], energy=Mathf.Clamp01(hero.stamina*.01f);
        Picture(shade,0,8,391,103);
        TargetMark(42,34,9,gold);
        Label(62,19,185,29,"오디세우스",18,linen,TextAnchor.MiddleLeft);
        if(hero.action=="block")Label(190,19,98,29,"방어 중",15,gold,TextAnchor.MiddleRight);
        Label(29,48,44,24,"체력",14,linen,TextAnchor.MiddleLeft);
        Label(29,70,44,24,"기력",14,linen,TextAnchor.MiddleLeft);
        Bar(74,55,212,11,panelDark);
        Bar(76,57,208*trailingHealth[0],7,rimColor);
        Bar(76,57,208*health,7,damageColor);
        Bar(74,78,212,8,panelDark);
        Bar(76,80,208*energy,4,energy<.22f?gold:new Color(.38f,.78f,.69f));
        if(recoveryPrompt>0)
        {
            Bar(28,101,265,32,combatInk);
            Label(31,101,259,31,"공격을 멈추면 기력이 회복됩니다.",15,gold);
        }
        var focus=Focus();
        if(wound>.035f)Incoming(w,h,hurtHeading,"",damageColor,Mathf.Min(1,wound*3.1f));
        float prevX=-1000,prevY=-1000,prevHalf=0,prevHeight=0;
        for(int i=0;i<2;i++)
        {
            var e=match.Enemies[i];
            if(e.hp<=0)continue;
            bool attack=e.action=="enemy"&&e.phase<.54f;
            bool reply=openGuard==e&&e.CanRiposte&&flare>0;
            var point=lens.WorldToScreenPoint(new Vector3(e.x,2.085f,e.z));
            float x=point.x/scale,y=h-point.y/scale;
            if(point.z<.1f||x<43||x>w-43||y>h-55)
            {
                if(attack||reply||lockOn&&e==focus)
                {
                    float bearing=Mathf.Atan2(e.x-hero.x,e.z-hero.z)*Mathf.Rad2Deg;
                    string prompt=reply?(usingPad?"Y   반격":"Q   반격"):!attack?"":
                        e.ParryTiming?(usingPad?"LB   방어":"우클릭   방어"):"찌르기";
                    Incoming(w,h,bearing,prompt,attack?warningColor:rimColor,1);
                }
                continue;
            }
            // Reserve the top strip for feedback and leave space for settings,
            // performance, autosave and stamina notices at the two corners.
            x=Mathf.Clamp(x,87,w-87);
            float floor=118;
            if(x<383)floor=recoveryPrompt>0?195:161;
            if(view!=null&&(view.report||qualityNotice>0)&&x>w-577)
                floor=Mathf.Max(floor,153);
            if(saveNoticeTime>0&&x>w-397)floor=201;
            float bottom=h-(engaged?72:201);
            y=Mathf.Clamp(y,floor,bottom);
            float half=attack||reply?76:56;
            float top=attack||reply?53:e.action=="block"?33:26;
            if(Mathf.Abs(prevX-x)<prevHalf+half+9&&y>prevY-prevHeight-13&&y<prevY+top+13)
            {
                // Prefer unused sky to a second tag over the guard's face.
                float above=prevY-prevHeight-13;
                y=above>=floor?above:prevY+top+13;
            }
            prevX=x;prevY=y;prevHalf=half;prevHeight=top;
            float width=focus==e&&lockOn?106:84;
            float left=x-width*.5f;
            Bar(left-2,y-2,width+4,9,panelDark);
            Bar(left,y,width*trailingHealth[i+1],5,rimColor);
            Bar(left,y,width*lastHealth[i+1],5,damageColor);
            if(attack||reply)GuardCue(e,x,y,reply);
            else if(e.action=="block")
            {
                Bar(x-43,y-33,86,26,combatInk);
                Label(x-43,y-33,86,26,"방어 중",15,gold);
            }
            else if(lockOn&&focus==e)TargetMark(x,y-16,6.7f,gold);
        }
    }
}
