using System.Collections.Generic;
using UnityEngine;

/// <summary>Human scale in metres, facing local +Z. Only the owner moves Root.</summary>
public sealed partial class Crew
{
    public readonly Transform Root;
    public float lowReady;
    public int variant;
    public Vector3 opponent;
    public Crew guardTarget;
    readonly bool armed, foe;
    readonly Transform[] rig = new Transform[22];
    readonly Quaternion[] outgoing = new Quaternion[22];
    Vector3 priorHips;
    string lastAction;
    float transition,blendLength;
    readonly Vector3[] footTargets=new Vector3[2];
    readonly Quaternion[] soleRotations=new Quaternion[2];
    readonly Vector3[] supportPoint=new Vector3[2];
    readonly bool[] heldFoot=new bool[2];
    float closingStep;
    Vector3 previousPosition, previousHeading=Vector3.forward, travelAxis=Vector3.forward;
    Vector3 clothWind;
    float turnLean;
    bool highThrust;
    float impactAge,impactPower,impactSide;
    bool shieldImpact,disarmed,riposte,chained,renewedStun;
    float afterParry;
    Vector3 contactLine;
    bool committed;
    const int Pelvis=0, Chest=1, Head=2, Thigh=3, Upper=9, Cape=15;
    const float HipHeight=.925f;
    float stride, breath;
    static readonly Mesh[] bodies = new Mesh[3];
    static Material finish;
#if UNITY_EDITOR
    public static Material BakeMaterial() => Forge.Surface();
#endif
    static Vector3 V(float x,float y,float z) => new Vector3(x,y,z);
    static Quaternion Q(float x,float y,float z) => Quaternion.Euler(x,y,z);
    static float S(float x) => Mathf.Sin(x);
    static float C(float x) => Mathf.Cos(x);
    static float Ease(float a,float b,float u) => Mathf.SmoothStep(0f,1f,Mathf.InverseLerp(a,b,u));
    static Vector3 Mix(Vector3 a,Vector3 b,float t) => Vector3.Lerp(a,b,t);
    static float Pulse(float p,float start,float peak,float release,float end)
        => Ease(start,peak,p)*(1-Ease(release,end,p));

    // Hermite segments with one shared contact tangent. Stopping an eased
    // interpolation at each key would make the sword stall precisely on hit.
    const float Impact=.54f;
    static Vector3 CutPath(Vector3 rest,Vector3 load,Vector3 atHit,Vector3 pass,
                           Vector3 velocity,float p,float ready,float finish)
    {
        if(p<=ready) return Mix(rest,load,Ease(0,ready,p));
        if(p<Impact)
        {
            float u=(p-ready)/(Impact-ready);
            return Mix(load,atHit,u*u*(3-2*u))+velocity*((Impact-ready)*u*u*(u-1));
        }
        if(p<finish)
        {
            float u=(p-Impact)/(finish-Impact);
            return Mix(atHit,pass,u*u*(3-2*u))+velocity*((finish-Impact)*u*(1-u)*(1-u));
        }
        return Mix(pass,rest,Ease(finish,1,p));
    }

    static Transform Joint(Transform parent,string name,Vector3 position)
    {
        var t = new GameObject(name).transform;
        t.SetParent(parent,false);
        t.localPosition=position;
        return t;
    }

    public Crew(Transform parent,bool captain,Dictionary<int,Material> colors,bool enemy=false)
    {
        foe=enemy;
        armed=captain || enemy;
        Root=Joint(parent,enemy ? "Coast raider" : captain ? "Odysseus" : "Damon",Vector3.zero);
        rig[Pelvis]=Joint(Root,"Pelvis",V(0,HipHeight,0));
        rig[Chest]=Joint(rig[Pelvis],"Spine",V(0,.112f,0));
        rig[Head]=Joint(rig[Chest],"Head",V(0,.625f,.014f));
        for(int i=0;i<2;i++)
        {
            int s=i*2-1, leg=Thigh+3*i, arm=Upper+3*i;
            string side=i==0 ? "L " : "R ";
            rig[leg]=Joint(rig[Pelvis],side+"hip",V(s*.098f,-.031f,0));
            rig[leg+1]=Joint(rig[leg],side+"knee",V(0,-.422f,0));
            rig[leg+2]=Joint(rig[leg+1],side+"ankle",V(0,-.405f,0));
            rig[arm]=Joint(rig[Chest],side+"shoulder",V(s*.211f,.408f,0));
            rig[arm+1]=Joint(rig[arm],side+"elbow",V(0,-.312f,0));
            rig[arm+2]=Joint(rig[arm+1],side+"grip",V(0,-.339f,0));
        }
        rig[Cape]=Joint(rig[Chest],"Mantle",V(0,.431f,-.125f));
        for(int i=Cape+1;i<rig.Length;i++)
            rig[i]=Joint(rig[i-1],"Drape",V(0,-.17f,-.03f));

        int bodyIndex=enemy ? 2 : captain ? 1 : 0;
        if(!bodies[bodyIndex])
        {
            var forge=new Forge(rig,Root,armed,foe);
            bodies[bodyIndex]=forge.Build(Root.name);
        }
#if UNITY_5_3_OR_NEWER
        if(!finish)finish=Resources.Load<Material>("IthacaBronze");
#endif
        if(!finish) finish=Forge.Surface();
        if(colors!=null) colors[-8192]=finish;
        var skin=Root.gameObject.AddComponent<SkinnedMeshRenderer>();
        skin.sharedMesh=bodies[bodyIndex];
        skin.bones=rig;
        skin.rootBone=Root;
        skin.sharedMaterial=finish;
        skin.quality=SkinQuality.Bone2;
        skin.localBounds=new Bounds(V(0,.89f,0),V(4.6f,4.2f,5.1f));
        Pose(0,0);
    }

#if UNITY_5_3_OR_NEWER
    static int deckIndices;

    internal void StowWeapons(BeachMotion owner)
    {
        // Reuse the land rig and its bind poses. The copy is owned by
        // the passage, so replaying the beach keeps the full battle mesh.
        var renderer=Root.GetComponent<SkinnedMeshRenderer>();
        var deck=owner.Keep(Object.Instantiate(renderer.sharedMesh));
        var body=deck.GetSubMesh(0);
        if(deckIndices<=0 || deckIndices>=body.indexCount)
            throw new System.InvalidOperationException("No captain body range");
        body.indexCount=deckIndices;
        deck.SetSubMesh(0,body);
        deck.name="Odysseus | at the helm";
        deck.UploadMeshData(true);
        renderer.sharedMesh=deck;
        renderer.skinnedMotionVectors=false;
    }

    // Feet brace against the afterdeck. Both fists follow the rotating
    // looms, even while the shoulders turn independently to find the gate.
    internal void Helm(Vector3 port,Vector3 starboard,float turn,float roll,float surge,float t)
    {
        var hips=Q(0,turn*5,-turn*3);
        var seat=V(.044f*turn,.839f-.052f*surge+.007f*S(3*t),0);
        rig[Pelvis].localRotation=hips;
        rig[Pelvis].localPosition=seat;
        var spine=Q(9-6*surge+1.7f*S(2.4f*t),turn*9,-roll*.45f-turn*3);
        var chest=seat+hips*rig[Chest].localPosition;
        rig[Chest].localRotation=spine;
        rig[Head].localRotation=Q(-6+3*S(1.44f*t),14*turn+4*S(1.73f*t),-.32f*roll);
        for(int i=0;i<2;i++)
        {
            int side=2*i-1;
            var ankle=V(.235f*side,.082f,-.071f*side);
            Reach(Thigh+i*3,hips,ankle-seat,V(.43f*side,0,1),Q(0,side*19,0));
            var grip=i==0 ? port : starboard;
            Reach(Upper+i*3,hips*spine,grip-chest,V(.65f*side,-1,-.42f),
                  Q(-9,turn*16,side*67));
        }
        for(int i=Cape;i<rig.Length;i++)
        {
            int k=i-Cape;
            float wave=S(7.4f*t-k*.88f);
            rig[i].localRotation=Q((k==0?19f:k<4?5f:-5f)+wave*3.2f,
                                  turn*(k==0?14:2)+wave*2.7f,-1.7f+2.9f*C(5.2f*t-.92f*k));
        }
    }
#endif

    public void Pose(float speed,float dt,bool down=false)
    {
        impactPower=0;
        riposte=chained=disarmed=committed=renewedStun=false;
        afterParry=0;
        Animate(speed,dt,down ? "seated" : "walk",0);
    }

    // Once per resolved contact. Side is the direction the victim is driven
    // in local space. This never changes the fighter's simulation transform.
    public void Impulse(float side,float power,bool guard,bool deflected=false)
    {
        impactAge=0;
        impactSide=side<0 ? -1 : 1;
        impactPower=Mathf.Clamp(power,.55f,1.4f);
        shieldImpact=guard;
        renewedStun=foe && disarmed && lastAction=="hit";
        disarmed=deflected;
    }

    public void FightPose(float speed,float dt,string action,float phase)
    {
        // Simulation time preserves hit-stop. A zero-time snap is also used
        // by respawn and the deterministic clip exporter, and clears impacts.
        if(dt<=0)
        {
            impactPower=0;
            transition=0;
            afterParry=0;
            riposte=chained=disarmed=committed=renewedStun=false;
        }
        else if(impactPower>0)
        {
            impactAge+=dt;
            if(shieldImpact ? ((action!="block" && action!="hit") || impactAge>=.265f) :
                              (action!="hit" && action!="dead"))impactPower=0;
        }
        // A delayed heavy can still catch the exposed guard. This only
        // selects its motion; the simulation decides timing and damage.
        if(action=="parry")afterParry=.411f;
        else if(action=="light" || action=="dodge" || action=="hit" || action=="dead")afterParry=0;
        else afterParry=Mathf.Max(0,afterParry-dt);
        // Preserve the last evaluated pose when a follow-up cancels the end
        // of a swing. The transition finishes before the next blade contact.
        // A light counter can replace the stun with another "hit" clip
        // without changing its name. Preserve the displaced shield first.
        if(lastAction!=action || (renewedStun && action=="hit"))
        {
            committed=false;
            bool recoverGuard=foe && disarmed && lastAction=="hit" && (action=="block" || action=="idle");
            riposte=dt>0 && action=="heavy" && afterParry>0;
            chained=dt>0 && ((action=="returnCut" && lastAction=="light") ||
                             (action=="finisher" && lastAction=="returnCut"));
            if(foe && action=="enemy" && dt>0)highThrust=!highThrust;
            blendLength=action=="parry" ? .025f : action=="hit" ? .049f : recoverGuard ? .137f :
                        chained || riposte ? .103f :
                        action=="dodge" || action=="dead" ? .054f : .078f;
            transition=lastAction!=null && dt>0 ? blendLength : 0;
            lastAction=action;
            priorHips=rig[Pelvis].localPosition;
            for(int i=0;i<rig.Length;i++) outgoing[i]=rig[i].localRotation;
        }
        renewedStun=false;
        Animate(speed,dt,action,Mathf.Clamp01(phase));
        if(dt<=0)return;
        if(transition>0)
        {
            transition=Mathf.Max(0,transition-dt);
            float t=Ease(0,blendLength,transition);
            rig[Pelvis].localPosition=Mix(rig[Pelvis].localPosition,priorHips,t);
            for(int i=0;i<rig.Length;i++)
            {
                // The buckler is in position on the first contact frame,
                // including a guard edge taken in the same simulation tick.
                if(action=="parry" && i>=Upper && i<Upper+3)continue;
                rig[i].localRotation=Quaternion.Slerp(rig[i].localRotation,outgoing[i],t);
            }
        }
        if(foe && guardTarget!=null)CatchThrust(action,phase);
    }

    // Use the distance covered per stride for the stance phase. The opposite
    // leg swings through a cubic arc with matching ground speed at both ends.
    static float StepArc(float u,float stance,float distance,out float lift,out float roll)
    {
        float half=stance*distance*.5f;
        if(u<stance)
        {
            float t=u/stance;
            lift=0;
            roll=-10*(1-Ease(0,.235f,t))+23*Ease(.626f,1,t);
            return half-u*distance;
        }
        float s=(u-stance)/(1-stance);
        lift=S(s*Mathf.PI);
        roll=23+14*Pulse(s,0,.165f,.246f,.5f)-33*Ease(.25f,.83f,s);
        return half*(2*s*s*(3-2*s)-1)-distance*(1-stance)*s*(1-s)*(1-2*s);
    }

    void TrackHeading(float dt,bool moving)
    {
        var facing=Root.rotation*Vector3.forward;
        var here=Root.position;
        if(dt>0)
        {
            var delta=Quaternion.Inverse(Root.rotation)*(here-previousPosition);
            delta.y=0;
            float approach=delta.sqrMagnitude<.5f ? Mathf.InverseLerp(.7f,4.6f,delta.z/dt) : 0;
            closingStep=Mathf.Lerp(closingStep,approach,1-Mathf.Exp(-dt*(approach>closingStep?39:17)));
            float steer=Vector3.Cross(previousHeading,facing).y/Mathf.Max(.001f,dt);
            turnLean=Mathf.Lerp(turnLean,moving ? Mathf.Clamp(steer*.19f,-1,1) : 0,1-Mathf.Exp(-12*dt));
            var desired=moving && delta.sqrMagnitude>.000001f && delta.sqrMagnitude<1 ?
                delta.normalized : Vector3.forward;
            travelAxis=Mix(travelAxis,desired,1-Mathf.Exp(-23*dt));
        }
        else { turnLean=closingStep=0;travelAxis=Vector3.forward; }
        previousPosition=here;
        previousHeading=facing;
    }

    // Save the point under the planted foot, in world space. A small amount
    // of slip is allowed on wet sand, particularly when spun or pushed.
    Vector3 SettleFoot(int i,Vector3 ankle,Quaternion rotation,float weight)
    {
        if(weight<=0)
        {
            heldFoot[i]=false;
            return ankle;
        }
        var ground=ankle+rotation*V(0,-.087f,.108f);
        if(!heldFoot[i])
        {
            heldFoot[i]=true;
            supportPoint[i]=Root.position+Root.rotation*ground;
        }
        var offset=Root.InverseTransformPoint(supportPoint[i])-ground;
        offset.y=0;
        float ds=offset.sqrMagnitude;
        if(ds>.118f*.118f)
        {
            offset*=.118f/Mathf.Sqrt(ds);
            supportPoint[i]=Root.position+Root.rotation*(ground+offset);
        }
        return ankle+offset*weight;
    }

    // Two-link analytic IK keeps a planted sole stationary and the blade on its
    // strike line while the sternum rotates. All vectors are in model space.
    void Reach(int index,Quaternion baseRotation,Vector3 target,Vector3 bend,Quaternion endRotation)
    {
        float a=-rig[index+1].localPosition.y, b=-rig[index+2].localPosition.y;
        var vector=target-baseRotation*rig[index].localPosition;
        float d=Mathf.Clamp(vector.magnitude,Mathf.Abs(a-b)+.001f,a+b-.0005f);
        Vector3 axis=vector.sqrMagnitude>.000001f ? vector.normalized : Vector3.down;
        var pole=Vector3.ProjectOnPlane(bend,axis);
        if(pole.sqrMagnitude<.00001f) pole=Vector3.ProjectOnPlane(Vector3.forward,axis);
        float along=(a*a+d*d-b*b)/(2*d);
        var midpoint=axis*along + pole.normalized*Mathf.Sqrt(Mathf.Max(0,a*a-along*along));
        var proximal=Quaternion.FromToRotation(Vector3.down,midpoint);
        var distal=Quaternion.FromToRotation(Vector3.down,axis*d-midpoint);
        rig[index].localRotation=Quaternion.Inverse(baseRotation)*proximal;
        rig[index+1].localRotation=Quaternion.Inverse(proximal)*distal;
        rig[index+2].localRotation=Quaternion.Inverse(distal)*endRotation;
    }

    void Animate(float speed,float dt,string action,float p)
    {
        bool seated=action=="seated", combat=action!="walk" && !seated;
        bool heavy=action=="heavy", thrust=action=="enemy";
        bool reverse=action=="returnCut", finisher=action=="finisher";
        bool attack=action=="light" || heavy || thrust || reverse || finisher;
        bool sprint=action=="sprint";
        // A lunge is already moving the actor's root. Giving it a walk cycle
        // as well would make the lead foot pump in the middle of the cut.
        bool travelling=action=="walk" || action=="idle" || sprint || action=="block";
        float move=travelling?Mathf.Clamp01(Mathf.Abs(speed)*1.1f):0;
        float run=sprint ? 1 : Mathf.InverseLerp(3.75f,6.35f,Mathf.Abs(speed));
        TrackHeading(dt,move>.08f);
        breath+=dt;
        var adversary=combat ? Root.InverseTransformPoint(opponent) : Vector3.zero;
        // Two different ways of approaching the captain. Return to the
        // shared bind before either weapon is in range, including a veteran
        // absorbing a heavy blow at 2.28 m. Never displace an impact pose.
        bool rear=foe && variant==1;
        float gap=foe && (action=="idle" || action=="block") && impactPower<=0
            ? adversary.magnitude : 0;
        float watch=Ease(2.31f,3.82f,gap);
        float shiftWeight=0, inhale=0;
        if(watch>0)
        {
            float air=rear ? 2.08f*breath+1.58f : 2.32f*breath-.36f;
            inhale=.84f*S(air)+.16f*S(2*air-.58f);
            shiftWeight=S(air*.54f+(rear ? 1.32f : -.53f))*(1-.79f*move);
        }
        float cadence=Mathf.Clamp(Mathf.Abs(speed)*3.5f,5.4f,13.8f);
        // A shorter, quicker step for the second guard. StepArc still uses
        // the true distance per cycle so a change of pace cannot drag a sole.
        cadence*=1+watch*(rear ? .102f : .036f);
        stride=(stride+dt*cadence*move)%(2*Mathf.PI);
        float cycle=stride/(2*Mathf.PI);
        float stance=Mathf.Lerp(.502f,.32f,run)+watch*(rear ? .026f : .031f);
        float strideLength=2*Mathf.PI*Mathf.Clamp(Mathf.Abs(speed),0,6.35f)/cadence;
        float lean=turnLean*move;
        float bash=heavy && !riposte ? Pulse(p,.012f,.18f,.214f,.397f) : 0;
        // Focus can jump to the next living guard even during the contact
        // pause. Finish through the original line before taking a new aim.
        if(attack && dt>0)
        {
            if(!committed)contactLine=adversary;
            if(p>=Impact)committed=true;
            adversary=contactLine;
        }
        bool lined=adversary.z>.38f && Mathf.Abs(adversary.x)<1.28f;
        float close=lined ? 1-Ease(.89f,1.64f,adversary.z) : 0;
        float stretch=lined ? Ease(1.57f,2.24f,adversary.z) : 0;
        bool checkedThrust=thrust && guardTarget!=null && guardTarget.lastAction=="block";
        float ready=reverse ? .235f : finisher ? .321f : heavy ? .347f : thrust ? .375f : .296f;
        float release=reverse ? .756f : finisher ? .743f : heavy ? .716f : thrust ? .692f : .741f;
        float windup=attack?Ease(0,ready,p)*(1-Ease(ready,.54f,p)):0;
        float strike=attack?Ease(ready,.54f,p)*(1-Ease(.54f,release,p)):0;
        float follow=attack?Ease(.54f,release,p)*(1-Ease(release,1,p)):0;
        float planted=attack ? Pulse(p,.10f,.461f,.73f,.99f) : 0;
        float transfer=attack ? Pulse(p,ready-.105f,.49f,.63f,.985f) : 0;
        float coil=attack ? Pulse(p,0,ready-.06f,ready-.022f,.47f) : 0;
        float carry=attack ? Pulse(p,.456f,.674f,.735f,.958f) : 0;
        float advance=transfer*(finisher ? .179f : heavy ? .141f : thrust ? .161f : .112f)-coil*.062f;
        if(thrust)advance+=.119f*(Pulse(p,.425f,.605f,.626f,.867f)-transfer);
        float room=checkedThrust ? close*Pulse(p,.279f,.483f,.603f,.712f) : 0;
        advance+=transfer*(.124f*stretch-.077f*close)-.126f*room;
        float parry=action=="parry" ? Pulse(p,.066f,.388f,.458f,.972f) : 0;
        float catchBack=action=="parry" ? Pulse(p,0,.122f,.155f,.395f) : 0;
        float counter=action=="parry" ? Ease(.41f,.96f,p) : riposte ? 1-Ease(.037f,.32f,p) : 0;
        float guard=action=="block" ? 1 : action=="parry" ? 1-Ease(.50f,1,p) : 0;
        bool dead=action=="dead", injured=action=="hit";
        float hit=injured ? Pulse(p,0,.123f,.166f,.54f) : dead ? Pulse(p,0,.115f,.138f,.35f) : 0;
        float recoil=injured ? Pulse(p,.11f,.431f,.5f,.935f) : 0;
        float stagger=injured ? Pulse(p,.041f,.263f,.455f,.974f) : 0;
        // A buckler takes the first blow. Its recoil travels through the elbow,
        // then hips and knees. The wrist rebounds before the stance recovers.
        float impact=shieldImpact ? 0 : impactPower;
        float direction=impact>0 ? impactSide : 1;
        bool repelled=injured && shieldImpact && impactPower>0;
        // The blade springs clear quickly, but the shield arm cannot close
        // the opening until balance returns at the end of the stun.
        bool deflected=foe && disarmed && injured && impact>0;
        float beaten=deflected ? Pulse(impactAge,0,.117f,.236f,.693f) : 0;
        float flared=deflected ? Ease(.029f,.223f,p)*(1-.29f*Ease(.856f,1,p)) : 0;
        float exposed=deflected ? Pulse(p,.147f,.417f,.751f,.963f) : 0;
        float sentry=foe && action=="block" ? 1 : 0;
        float rock=injured ? Pulse(p,.042f,.205f,.328f,.865f) : 0;
        float wrenchSide=direction*rock*(foe?.94f:.64f);
        float dent=0,brace=0,spring=0,whip=0;
        if(repelled)
        {
            // A veteran intercepted the captain's blade. Only the sword arm
            // rebounds fully; the captain keeps his feet and shield forward.
            hit*=.33f;
            stagger*=.36f;
            recoil*=.39f;
            wrenchSide*=.25f;
        }
        else if(impactPower>0 && shieldImpact)
        {
            dent=impactPower*Pulse(impactAge,0,.031f,.044f,.126f);
            brace=impactPower*Pulse(impactAge,.013f,.082f,.103f,.265f);
            spring=impactPower*Pulse(impactAge,.077f,.146f,.151f,.24f);
        }
        else if(impact>0)
        {
            // The head snaps in real strike time even on a long parry stun.
            float force=Mathf.Lerp(.63f,1.12f,Mathf.InverseLerp(.55f,1.4f,impact));
            float shock=Pulse(impactAge,0,.029f,.043f,.127f)*(1-Ease(.17f,.47f,p));
            whip=impact*(Pulse(impactAge,.012f,.058f,.071f,.17f)-
                         .36f*Pulse(impactAge,.098f,.171f,.185f,.266f))*(1-Ease(.29f,.71f,p));
            hit=Mathf.Max(hit*.87f,shock)*force;
            recoil*=force;
            stagger*=force;
        }
        float tilt=impactSide*(dent-.47f*spring);
        float lateralLoad=direction*stagger+impactSide*.45f*brace;
        float evade=action=="dodge" ? Pulse(p,0,.31f,.57f,1) : 0;
        float skid=action=="dodge" ? Pulse(p,.396f,.711f,.79f,1) : 0;
        // One guard loses his sword-side knee, the other his shield-side
        // knee. The terminating cut determines which way the upper body goes.
        bool folded=dead && variant==1;
        float collapse=folded ? -1 : 1;
        float struck=impact>0 ? direction : collapse;
        float buckle=dead ? Pulse(p,.068f,.288f,.364f,.62f) : 0;
        float fall=dead ? Ease(folded?.179f:.133f,.742f,p) : 0;
        float bounce=dead ? Pulse(p,.741f,.802f,.807f,.927f) : 0;
        float settleArm=dead ? Pulse(p,.805f,.866f,.87f,.996f) : 0;
        float wrench=struck*buckle*(.72f+.24f*impact);
        float gait=-C(stride)*move*travelAxis.z, rest=S(breath*2.55f);
        rest=Mathf.Lerp(rest,inhale,watch);
        if(dead)rest*=1-fall;
        float plantLoad=.5f-.5f*C(stride*2+.39f);
        float duel=combat ? 1f : 0f;
        // Preserve the opening pose through the player's first transition.
        // Reactions always take over and no trace survives to strike contact.
        float survey=armed && !foe && combat && !dead && !injured ? Mathf.Clamp01(lowReady) : 0;
        if(guard>0 || action=="parry")survey=0;
        if(attack && survey>0)survey*=1-Ease(.25f,.45f,p);
        float h=HipHeight-.015f-.055f*duel-.018f*move-.05f*guard-.237f*evade-.064f*skid
                -.059f*transfer-.041f*carry-move*(.037f+.056f*run)*plantLoad+.005f*rest
                -.084f*stagger-.053f*recoil-.039f*parry+.014f*hit;
        h+=coil*(heavy || finisher ? .012f : -.045f);
        h+=.024f*survey;
        if(finisher || heavy)h-=.027f*planted;
        float hand=reverse ? -1 : 1;
        float sway=-.031f*S(stride)*move+hand*(.063f*coil-.056f*transfer-.024f*carry)
                  -.041f*guard+.071f*lateralLoad+.072f*evade-.048f*skid;
        h-=.048f*brace+.036f*catchBack+.035f*counter;
        advance-=.062f*brace+.021f*dent;
        advance+=.082f*parry-.049f*catchBack-.122f*stagger-.045f*hit-.056f*evade+.093f*bash;
        sway+=.029f*lean-.046f*bash;
        sway+=.077f*wrenchSide+.026f*direction*hit-.039f*parry+.041f*counter-.036f*exposed;
        sway+=.108f*wrench;
        // The first man bears down on his leading leg behind the shield.
        // The second keeps his weight back over the sword hip. Transfer the
        // static lean into the existing gait as each foot takes the load.
        float poised=watch*(1-.68f*move);
        h+=watch*((rear ? -.011f : -.033f)+.004f*shiftWeight);
        sway+=poised*((rear ? .032f : -.027f)+.018f*shiftWeight);
        advance+=poised*((rear ? -.022f : .035f)+.011f*shiftWeight);
        h-=buckle*(folded?.155f:.077f);
        h=Mathf.Lerp(h,.224f,fall)+bounce*.028f;
        float yaw=duel*12-gait*(8+run*3)+coil*(reverse ? -27 : thrust ? 7 : 15)
                  -transfer*(reverse ? 19 : 22)+carry*(reverse ? 24 : -12)
                  +guard*9-parry*12+9*lateralLoad-evade*18+lean*8+bash*5+8*counter;
        yaw+=watch*((rear ? 8.5f : 3f)-1.9f*shiftWeight);
        var hips=Q(-88f*fall+4*bounce,yaw*(1-fall),-8f*fall+hand*(coil*4-transfer*3)-4*lateralLoad-8*wrench);
        rig[Pelvis].localRotation=hips;
        float twist=duel*5f+gait*(17f+7f*run)+windup*31f-strike*22f-follow*40f
                   +guard*8f+direction*hit*24f-direction*recoil*9-parry*18+catchBack*8-evade*16+tilt*10;
        twist+=19*wrenchSide+10*counter+13*room-22*exposed;
        if(reverse)twist+=-54f*windup+3f*strike+56f*follow;
        if(finisher)twist+=5f*windup+4f*strike-2f*follow;
        twist+=survey*(3.3f+.68f*S(breath*1.7f));
        float drive=finisher || heavy ? -13*windup+18*strike+24*follow :
                    reverse ? 9*windup+11*strike+3*follow : -4*windup+strike*14+follow*10;
        float bank=reverse ? 7*windup-7*follow : finisher ? -10*windup+13*follow : -windup*5;
        bank+=-16*wrenchSide+6*parry-4*counter-7*beaten+5*exposed;
        drive+=5*stretch*transfer-11*room-6*counter+4*parry-14*exposed-3*sentry;
        if(riposte)drive+=5*strike;
        drive-=2.45f*survey;
        bank-=1.45f*survey;
        twist+=watch*((rear ? 8f : 2.8f)+2.4f*shiftWeight-.9f*inhale);
        drive+=watch*((rear ? -.75f : 4.6f)+.82f*inhale);
        bank+=watch*((rear ? -3.4f : 2.5f)-1.1f*shiftWeight);
        if(dead)
        {
            twist+=13*wrench+struck*3*bounce;
            bank-=16*wrench;
            drive+=buckle*(folded?14:4);
        }
        var spine=Q(seated ? -33f : 3f+.55f*rest+move*(6+run*11)+guard*9+drive+evade*34+bash*10+
                    skid*8-hit*31+recoil*27+parry*7+fall*3-bounce*6-dent*8+brace*4,
                    twist+lean*6,-2f*gait-direction*hit*13+direction*recoil*7+bank+evade*19-skid*9-lean*11-tilt*6);
        rig[Chest].localRotation=spine;
        var torso=hips*spine;
        rig[Head].localRotation=Q(seated ? 22 : duel*2-move*6-hit*11+stagger*18-
                                  strike*9-.8f*rest-evade*20-guard*4+fall*8-whip*9+brace*6-6*exposed,
                                  -.76f*(yaw+twist)+1.7f*S(breath*1.4f)*(1-fall)+
                                  fall*(collapse*36+struck*10)+lean*15+direction*whip*23+tilt*5+12*wrenchSide,
                                  direction*hit*14-direction*recoil*8-evade*11+fall*5-direction*whip*12);

        for(int i=0;i<2;i++)
        {
            int side=i*2-1, leg=Thigh+i*3;
            float lift,rollAngle;
            float beat=(cycle+i*.5f)%1;
            float step=StepArc(beat,stance,strideLength,out lift,out rollAngle);
            lift*=move;
            bool lead=reverse ? i==1 : i==0;
            float stepLength=(reverse ? .415f : finisher || heavy ? .263f : .217f)
                +.072f*stretch-.057f*close;
            float walkStep=step*move;
            float plant=lead ? planted : attack ? Pulse(p,.466f,.592f,.62f,.726f) : 0;
            float shuffle=attack ? closingStep*Pulse(p,.016f,.118f,.423f,.549f) : 0;
            float push=attack && !lead ? Pulse(p,.21f,.484f,.597f,.879f) : 0;
            float catchStep=injured && side==direction ? Pulse(p,.033f,.321f,.609f,.983f) : 0;
            float dodgeStep=action=="dodge" ?
                (i==0 ? Pulse(p,0,.306f,.394f,.834f) : Pulse(p,.227f,.584f,.712f,1)) : 0;
            float forward=walkStep*travelAxis.z-side*(.036f+.121f*duel)*(1-move)+plant*(lead ? stepLength : .087f)
                          -.136f*stagger*(side==direction ? 1 : .15f)+.065f*guard*(1-i)-dodgeStep*.21f;
            forward-=side*watch*(1-move)*(rear ? .053f : .021f);
            forward+=shuffle*(lead?-.136f:.061f)-.051f*catchStep-.047f*brace*i;
            float ankleRoll=move*rollAngle*travelAxis.z-74*fall+(lead ? -10*coil : 18*push)+skid*side*5;
            ankleRoll+=shuffle*(lead?8:16)-9*catchStep+6*parry*i;
            float theta=ankleRoll*.017453293f;
            float pivot=ankleRoll>=0 ? .213f : -.089f;
            float heel=pivot*S(theta)+.087f*(C(theta)-1);
            if(!dead)forward+=pivot*(1-C(theta))+.087f*S(theta);
            float toe=lead ? .089f*S(Mathf.PI*plant) : .032f*S(Mathf.PI*plant);
            float liftHeight=lift*lift*(.101f+.148f*run)+toe+.112f*S(Mathf.PI*dodgeStep);
            liftHeight+=shuffle*(lead?.023f:.058f)+.027f*S(catchStep*Mathf.PI);
            // Restrict lateral travel to avoid crossing the opposite knee
            // as the actor turns, strafes or backs away with a raised shield.
            float shift=Mathf.Clamp(walkStep*travelAxis.x,-.143f,.143f);
            float lateral=.128f+.047f*duel+.077f*evade+.042f*guard+.058f*move*Mathf.Abs(travelAxis.x);
            lateral+=poised*(rear ? -.009f : .025f);
            lateral+=.034f*planted+.03f*parry*(1-i)+.024f*carry*i;
            if(impact>0 && injured && side==direction)
            {
                lateral+=.092f*stagger;
                liftHeight+=.057f*impact*Pulse(p,.046f,.152f,.158f,.275f);
            }
            var ankle=V(side*lateral+shift,
                        .087f+heel+liftHeight,forward);
            // During the fall the boots come to rest on their heels.
            if(dead)
            {
                bool tucked=side==collapse;
                float heelSlide=tucked ? (folded?.535f:.649f) : .798f;
                float spread=tucked ? (folded?.347f:.287f) : (folded?.185f:.224f);
                ankle=Mix(ankle,V(side*spread,.096f,heelSlide),fall);
                ankle.y=Mathf.Max(ankle.y,.088f+heel);
                if(tucked)ankle.y+=.048f*buckle+.047f*settleArm;
            }
            float pivotYaw=lead ? -13f*planted : 9*push-13*carry;
            float toeYaw=side*(9f+duel*9f+pivotYaw+11*catchStep-12*move)+lean*12;
            toeYaw+=watch*(1-move)*(i==0 ? 7 : rear ? 14 : 6);
            soleRotations[i]=Q(ankleRoll,toeYaw,0);
            float lockFoot=0;
            if(dt>0 && !seated && !dead && action!="dodge")
            {
                if(move>.05f)lockFoot=move*Pulse(beat,0,.055f,stance-.083f,stance);
                else if(attack)lockFoot=lead ? Pulse(p,.404f,.474f,.682f,.769f) :
                    1-Ease(.069f,.285f,p)+Pulse(p,.46f,.543f,.702f,.92f);
                else if(injured)lockFoot=side==direction ? Pulse(p,.297f,.386f,.551f,.694f) :
                    1-Ease(.394f,.762f,p);
                else if(guard>0)lockFoot=.88f;
            }
            ankle=SettleFoot(i,ankle,soleRotations[i],lockFoot);
            footTargets[i]=ankle;
            // Both soles constrain a single pelvis. Lower it, rather than
            // lifting a planted boot, when either leg reaches full extension.
            var socket=hips*rig[leg].localPosition;
            float x=ankle.x-sway-socket.x,z=ankle.z-advance-socket.z;
            float ceiling=ankle.y-socket.y+Mathf.Sqrt(Mathf.Max(0,.826f*.826f-x*x-z*z));
            if(!dead && ceiling<h)h=ceiling;
        }
        rig[Pelvis].localPosition=seated ? V(0,.166f,0) : V(sway,h,advance);
        for(int i=0;i<2;i++)
        {
            int side=i*2-1,leg=Thigh+i*3;
            float knee=side*(.24f+.119f*planted+.147f*guard+.072f*stagger);
            Reach(leg,hips,footTargets[i]-rig[Pelvis].localPosition,V(knee,fall,1-fall),soleRotations[i]);
            if(seated)
            {
                rig[leg].localRotation=Q(i==0?-90:-134,0,side*13);
                rig[leg+1].localRotation=Q(i==0?13:85,0,0);
                rig[leg+2].localRotation=Q(20,side*19,0);
            }
        }

        // Wrist targets are relative to the spine pivot; the off hand braces
        // the shield independently of the sword arm.
        var left=V(-.418f,-.007f+.088f*duel,.362f+.079f*duel+.076f*gait);
        var right=V(.367f,-.177f+.111f*duel,.128f+.098f*duel-.144f*gait);
        var blade=V(.34f,-.48f+.73f*duel,1);
        var face=V(-.89f+.35f*duel,.03f,1);
        float pitchThrough=0;
        if(!armed || seated)
        {
            left=seated?V(-.31f,-.17f,-.23f):V(-.302f,-.199f,.039f+.23f*gait);
            right=seated?V(.17f,-.02f,.165f):V(.302f,-.199f,.039f-.23f*gait);
            if(seated){left=torso*left;right=torso*right;}
        }
        if(armed)
        {
            // Carry the point outside the knee on the backswing. Brace the
            // shield ahead of the leading shoulder instead of freezing both hands.
            float running=move*run*(1-guard);
            right=Mix(right,V(.403f,.114f-.066f*gait,.139f-.248f*gait),running);
            blade=Mix(blade,V(.83f,.309f-.136f*gait,.582f-.42f*gait),running);
            left=Mix(left,V(-.439f,.129f+.043f*gait,.338f+.126f*gait),running);
            face=Mix(face,V(-1,.098f,.426f+.18f*gait),running);
            right.y+=.014f*rest;blade.y+=.034f*S(breath*2.55f-.5f);
            float line=lined?Mathf.Clamp(adversary.x*.44f,-.21f,.245f):0;
            if(watch>0 && guard==0)
            {
                // Give the heavy disk very little pendulum swing. The free
                // wrist counterbalances the stride, with the point lagging
                // behind it. A real block below supersedes both ready poses.
                float wrist=.014f*inhale-.021f*gait;
                float tip=.056f*shiftWeight+.041f*inhale-.055f*gait;
                var cover=rear ? V(-.434f,.048f+.011f*inhale,.396f+.051f*gait) :
                                 V(-.271f,.188f+.009f*inhale,.493f+.033f*gait);
                var normal=rear ? V(-.592f+.08f*shiftWeight,.034f,1) :
                                  V(-.174f+.064f*shiftWeight,.102f+.04f*inhale,1);
                var hilt=rear ? V(.437f,-.073f+wrist,.083f-.118f*gait) :
                                V(.414f,.048f+wrist,.192f-.081f*gait);
                var point=rear ? V(.72f+.081f*gait,-.365f+tip,.816f) :
                                 V(.302f-.069f*gait,.579f+tip,.88f);
                if(rear)
                {
                    // Recover the low point on approach before a veteran
                    // snaps into the actual block. The hilt leads the tip.
                    hilt=Mix(hilt,V(.41f,.061f+wrist,.143f-.072f*gait),1-Ease(3.84f,5.91f,gap));
                    point=Mix(point,V(.442f,.322f+tip,.927f),1-Ease(3.47f,5.47f,gap));
                }
                left=Mix(left,cover,watch);
                face=Mix(face,normal,watch);
                right=Mix(right,hilt,watch);
                blade=Mix(blade,point,watch);
            }
            left=Mix(left,V(-.128f+line-.245f*parry+.068f*catchBack,.297f+.124f*parry+.012f*rest,
                            .518f+parry*.074f-.083f*catchBack+.022f*gait-.104f*close),guard);
            face=Mix(face,V(-.068f+line*1.7f-.72f*parry+.21f*catchBack,.132f+.337f*parry,1),guard);
            right=Mix(right,V(.351f,.121f+parry*.118f,.186f-.21f*parry-.05f*gait),guard);
            blade=Mix(blade,V(.198f+.6f*parry,.86f+.04f*rest,.491f-.63f*parry),guard);
            if(sentry>0)
            {
                // Watch the approaching captain over the rim. Keep the
                // leading shoulder covered and the point outside the cheek.
                left+=V(-.119f,-.147f+.013f*gait,-.052f);
                face+=V(-.104f,.129f,-.052f);
                right+=V(.043f,.024f,-.028f);
                blade+=V(.104f,-.073f,.08f);
            }
            // Circle the sword out of the deflection into a high guard.
            // A buffered counter can now continue on the very same arc.
            left=Mix(left,V(-.507f,.216f,.271f),counter);
            face=Mix(face,V(-.91f,.15f,.58f),counter);
            right=Mix(right,V(.456f,.465f,-.087f),counter);
            blade=Mix(blade,V(.68f,.87f,.154f),counter);
            if(attack)
            {
                var cock=V(.702f,.444f,-.131f);
                var before=V(.95f,.35f,.05f);
                var cut=V(-.375f,.085f,.41f);
                var after=V(-1,-.308f,.166f);
                var contact=V(.1f,heavy?.324f:.252f,.828f);
                var edge=V(-.055f,heavy?-.145f:0,1);
                if(heavy)
                {
                    cock=riposte?V(.427f,.862f,-.278f):V(.32f,.903f,-.21f);
                    cut=riposte?V(-.341f,-.109f,.45f):V(-.131f,-.119f,.526f);
                    // Keep the fist on our side of the bind. The middle
                    // third of the blade crosses the open collar on .54.
                    if(riposte)contact=V(.259f,.643f,.571f+.165f*stretch);
                }
                if(thrust)
                {
                    // An underarm stab alternates with a high overhand feint.
                    // Both telegraphs keep the same instant of full extension.
                    float high=highThrust ? 1 : 0;
                    cock=V(.424f,.143f+.425f*high,-.246f);
                    before=V(-.17f,.132f-.35f*high,1);
                    contact=V(.107f,.215f+.14f*high,.843f);
                    edge=V(-.068f,.025f-.138f*high,1);
                    cut=V(.276f,.179f+.137f*high,.559f);
                    after=V(.174f,-.066f-.109f*high,1);
                    // At grappling range leave room for the whole blade.
                    // The point drives toward the breast, the hilt stays
                    // outside the ribcage and the forearm stays folded.
                    contact=Mix(contact,V(.426f,.175f+.203f*high,.121f),close);
                    edge=Mix(edge,V(-.382f,.111f-.174f*high,1),close);
                    contact.x+=Mathf.Clamp(adversary.x,-.23f,.23f)*.47f*strike;
                    edge.x+=Mathf.Clamp(adversary.x,-.46f,.46f)*.48f*strike;
                }
                if(reverse)
                {
                    // Backhand. The wrist leads out of the previous left-side
                    // finish, the hips turn first and the point follows.
                    cock=V(-.239f,.002f,.503f); before=V(-.95f,-.237f,.16f);
                    contact=V(.061f,.21f,.845f); edge=V(-.088f,.127f,1);
                    cut=V(.71f,.522f,.163f); after=V(1,.414f,.18f);
                }
                if(finisher)
                {
                    // A short high guard flows into a descending diagonal.
                    cock=V(.487f,.814f,-.02f); before=V(.623f,.942f,-.397f);
                    contact=V(.076f,.396f,.849f); edge=V(-.077f,-.189f,1);
                    cut=V(-.288f,-.182f,.474f); after=V(-.75f,-.759f,.324f);
                }
                if(chained && p<ready)
                {
                    // Skip the neutral wrist key between consecutive cuts.
                    // Carry the previous cut into the opposite shoulder.
                    right=reverse?V(-.307f,.109f,.536f):V(.642f,.498f,.313f);
                    blade=reverse?V(-.96f,-.204f,.416f):V(.851f,.397f,.422f);
                }
                if(!thrust)
                {
                    contact.z-=close*.17f;
                    contact.x+=.051f*close;
                    if(lined)edge.x+=Mathf.Clamp(adversary.x,-.29f,.29f)*.63f;
                }
                var wristVelocity=thrust ? V(0,0,.96f) : reverse ? V(2.53f,.92f,.05f) :
                                 riposte ? V(-1.83f,-2.93f,.563f) :
                                 heavy ? V(-.64f,-3.43f,.17f) : finisher ? V(-2,-2.47f,.16f) : V(-2.49f,-1.31f,.11f);
                var tipVelocity=thrust ? V(.15f,-.13f,0) : reverse ? V(8.61f,3.7f,0) :
                                finisher ? V(-6.64f,-7.78f,0) : V(-8.95f,-3.93f,0);
                right=CutPath(right,cock,contact,cut,wristVelocity,p,ready,release);
                blade=CutPath(blade,before,edge,after,tipVelocity,p,ready,release);
                if(heavy)
                {
                    // Pivot through the high guard rather than interpolating
                    // nearly opposite vectors through a zero-length direction.
                    var sweep=CutPath(riposte && p<ready?V(.68f,1.397f,0):V(.33f,.243f,0),
                                      V(.236f,2.06f,0),riposte?V(-.286f,-.493f+.12f*stretch,0):V(edge.x,-.165f,0),
                                      riposte?V(-.851f,-.813f,0):V(-.294f,-.958f,0),
                                      riposte?V(-4.35f,-11.9f,0):V(-1.14f,-11.8f,0),p,ready,release);
                    blade=V(sweep.x,S(sweep.y),C(sweep.y));
                    pitchThrough=sweep.y;
                }
                float clearance=reverse?windup+strike+.3f*follow:strike+follow;
                left=Mix(left,V(-.57f,.08f,-.05f),clearance);
                face=Mix(face,V(-1,0,.15f),clearance);
                left=Mix(left,V(-.103f,.275f,.727f),bash);
                face=Mix(face,V(.087f,.119f,1),bash);
            }
            right+=V(.16f,.21f,-.264f)*hit+V(.17f,-.048f,.212f)*recoil;
            left+=V(-.094f,-.111f,-.15f)*hit+V(.156f,-.11f,.08f)*recoil;
            blade=Mix(blade,V(1,.89f,-.29f),hit);
            blade=Mix(blade,V(.89f,-.71f,.45f),recoil);
            face=Mix(face,V(-1,.17f,.21f),stagger);
            if(injured)
            {
                // Let the struck shoulder lead, then let the shield hang
                // and the blade sweep wide as the victim catches balance.
                right+=V(.089f*wrenchSide,.135f*rock,.092f*rock);
                left+=V(.116f*wrenchSide,-.109f*rock,.081f*rock);
                right=Mix(right,V(.619f,.594f,-.089f),beaten);
                blade=Mix(blade,V(.873f,.65f+.412f*S(17*impactAge),-.234f),beaten);
                if(deflected)
                {
                    // The off arm swings past the flank, then the shield
                    // settles below the elbow. Let the disk turn
                    // edge-on as its momentum pulls the shoulder back.
                    float dip=Pulse(p,.165f,.39f,.44f,.693f);
                    float drift=S((p-.18f)*9.03f);
                    var dropped=V(-.572f+.113f*exposed,-.056f-.048f*exposed-.049f*dip,
                                  .028f-.247f*exposed-.057f*drift);
                    left=Mix(left,dropped,flared);
                    face=Mix(face,V(-.85f,-.34f-.215f*dip,-.14f-.36f*exposed+.11f*drift),flared);
                    right+=V(.045f,.072f,-.243f)*exposed;
                    blade=Mix(blade,V(.958f,-.563f+.142f*drift,-.261f),exposed*(1-beaten));
                }
                if(repelled)
                {
                    float bind=1-Ease(.42f,.993f,p);
                    float kick=Ease(0,.54f,p);
                    right=Mix(right,V(.184f+.309f*kick,.277f+.15f*kick,.513f-.297f*kick),bind);
                    blade=Mix(blade,V(.43f+.324f*kick,.26f+.52f*kick,.83f-.79f*kick),bind);
                }
            }
            if(impactPower>0)
            {
                left+=V(.081f*tilt,.038f*dent-.049f*brace,.067f*spring-.116f*dent);
                face+=V(.395f*tilt,.276f*dent-.162f*spring,0);
                right+=V(.042f*tilt,-.05f*brace,-.067f*brace);
                blade+=V(.21f*tilt,.06f*dent,-.19f*brace);
                float dragHand=direction*whip;
                left.x+=.085f*dragHand;
                right.x+=.072f*dragHand;
                face.y+=.22f*whip;
                blade.x+=.17f*dragHand;
            }
            right=Mix(right,V(.478f,.133f,-.168f),evade);
            blade=Mix(blade,V(.57f,-.093f,-1),evade);
            left=Mix(left,V(-.276f,.33f,.481f),evade);
            face=Mix(face,V(-.31f,.34f,1),evade);
        }
        if(dead)
        {
            // The heavy shield and loose sword finish on separate beats.
            right=Mix(right,folded?V(.49f,-.082f,.069f):V(.645f,-.085f,-.299f),fall);
            left=Mix(left,folded?V(-.619f,-.123f,-.19f):V(-.553f,-.137f,.186f),fall);
            right.y+=.084f*settleArm;
            left.y+=.064f*bounce;
            blade=Mix(blade,folded?V(.538f,.021f,.917f):V(.92f,.025f,.34f),fall);
            face=Mix(face,V(collapse*.14f,1,.081f+.096f*bounce),fall);
        }
        var elbowL=V(-1,-1,-.38f);
        var elbowR=V(1,-.68f,-.73f);
        // The sharpened edge is local Y. Roll it into the path of travel
        // as the forearm turns over, then let the weight carry the wrist.
        float roll=reverse ? -51*windup-68*strike-27*follow :
            finisher ? 24*windup-38*strike-55*follow :
            heavy ? 17*windup-(riposte?29:7)*strike-24*follow :
            thrust ? -27*windup-11*strike-14*follow :
            -29*windup-67*strike-83*follow;
        roll+=15*counter-12*parry+direction*(21*hit-18*recoil)+36*beaten;
        if(watch>0 && guard==0)
        {
            elbowL=Mix(elbowL,rear ? V(-.73f,-1,-.42f) : V(-.47f,-1,-.57f),watch);
            elbowR=Mix(elbowR,rear ? V(.53f,-.41f,-1) : V(.78f,-.92f,-.56f),watch);
            roll+=watch*((rear ? -17 : 11)+3*inhale);
        }
        if(attack)
        {
            // Keep the elbows out of the cuirass when drawing across the
            // body. During a high cut the forearm folds behind the hand.
            var load=reverse?V(.53f,-1,-.46f):heavy || finisher?
                V(.79f,-.66f,.76f):V(.82f,-.89f,-.71f);
            var finish=reverse?V(.76f,-1,-.24f):V(.38f,-1,-.26f);
            elbowR=Mix(elbowR,load,windup);
            elbowR=Mix(elbowR,V(.63f,-1,-.41f),strike);
            elbowR=Mix(elbowR,finish,follow);
        }
        elbowL=Mix(elbowL,V(-.31f,-1,-.6f),guard);
        elbowL=Mix(elbowL,V(-.178f,-.245f,-1),flared);
        elbowR=Mix(elbowR,V(.72f,-.64f,-1),beaten);
        if(survey>0)
        {
            // The shield hangs almost edge-on. Keep its elbow inside the rim
            // and the sword elbow behind the grip with a little natural flex.
            float lag=S(breath*2.55f-.58f);
            left=Mix(left,V(-.319f,-.174f+.006f*lag,.163f),survey);
            face=Mix(face,V(-1,-.031f,.184f),survey);
            elbowL=Mix(elbowL,V(-.11f,-.48f,-1),survey);
            right=Mix(right,V(.349f,-.19f+.006f*lag,-.028f),survey);
            // Let the point hang below the fist, outside the sword knee.
            // It trails the rising wrist by a fraction of a breath. The
            // opening blend releases before the first attack reaches contact.
            float tipLag=S(breath*2.55f-1.29f);
            blade=Mix(blade,V(.494f+.009f*lag,-.634f+.009f*tipLag,.619f),survey);
            elbowR=Mix(elbowR,V(.45f,-.35f,-1),survey);
            roll-=survey*(19.5f+1.2f*lag+.74f*tipLag);
        }
        Reach(Upper,torso,left,elbowL,Quaternion.LookRotation(face,Vector3.up)*
              Q(0,0,13*parry-9*catchBack-8*guard+8*tilt-12*direction*hit-29*flared));
        // Construct the vertical arc in pitch space. LookRotation with a
        // fixed world up would flip the hand when the edge passes overhead.
        Quaternion sword=heavy
            ? Q(-57.29578f*pitchThrough,0,0)*Quaternion.LookRotation(V(blade.x,0,1),Vector3.up)
            : Quaternion.LookRotation(blade,Vector3.up);
        Reach(Upper+3,torso,right,elbowR,sword*Q(0,0,roll));
        // Resolve the same shore wind against each moving back. The heavy
        // wool carries the old direction briefly through a turn. The pose
        // exporter and a zero-time reset sample the equilibrium directly.
        bool loose=armed && !dead && !seated;
        float gustTime=0, pressure=0;
        if(loose)
        {
            var wind=Quaternion.Inverse(Root.rotation*torso)*V(-.89f,.08f,-.44f);
            clothWind=dt<=0 ? wind : Mix(clothWind,wind,1-Mathf.Exp(-7.4f*dt));
            var pos=previousPosition;
            gustTime=breath*2.55f+.38f*pos.x+.17f*pos.z;
            pressure=(foe ? (rear ? .74f : .54f) : 1)*(1-.48f*move);
        }
        float shoulderArc=11+move*(21+run*22)+evade*19;
        for(int j=Cape;j<rig.Length;j++)
        {
            int k=j-Cape;
            float ripple=S(breath*4.1f-k*.86f);
            float arc=k==0 ? shoulderArc : -2;
            float trail=p-k*.024f;
            float drag=attack ? Pulse(trail,.208f,.53f,.58f,.83f)-.43f*Pulse(trail,.59f,.767f,.79f,.96f) : 0;
            float snap=injured ? Pulse(trail,0,.19f,.24f,.68f) : parry*.63f;
            float lag=(hand*drag-direction*snap*.69f-.28f*tilt)*(k==0 ? 18f : 3.1f);
            float billow=(k==0 ? 15 : 2.25f)*(drag+.74f*snap);
            if(attack)
            {
                // The hem arrives after the shoulders, leaving the outside
                // shoulder visible as the blade crosses the chest.
                float returnWave=Pulse(trail,.572f,.736f,.761f,.984f);
                lag-=hand*(k==0?5f:1.7f)*returnWave;
                billow+=(heavy||finisher?1:.58f)*(k==0?4f:1.65f)*returnWave;
            }
            float capePitch=arc+(.8f+2.4f*move)*ripple+billow;
            float turn=gait*1.5f+lag+lean*(k==0?9:2);
            float sweep=C(breath*2.6f-k)*1.7f+lag*.69f-lean*2;
            if(loose)
            {
                // A travelling fold accelerates on its way to the loose
                // edge. Lift the full belly, then let the hem curl back
                // under, rather than swinging the entire sheet as a plank.
                float u=k/6f;
                float phase=gustTime-k*(.79f-.19f*u);
                float wave=S(phase+.38f*S(phase*2+.41f*k));
                float curl=C(2*phase-1.15f*k);
                float belly=Pulse(k,0,2,3,6);
                float looseEdge=Ease(1,6,k);
                float lift=pressure*(.77f-.49f*clothWind.z+.39f*survey);
                capePitch+=lift*(belly*(1.76f+2.04f*wave)+looseEdge*(2.82f*curl-1.55f));
                sweep+=pressure*clothWind.x*((2.73f+1.35f*survey)*belly+
                                             (1.4f*belly+2.1f*looseEdge)*wave);
                turn+=pressure*(belly*1.47f*curl+looseEdge*(3.22f*wave-1.23f*curl));
                // The clasp sits left of the skeleton's central pivot.
                // Excessive yaw at the first link sweeps the gathered cloth
                // through the shield arm. Keep the twist below that shoulder.
                if(foe)
                {
                    // The shorter enemy cloth ends around the fourth link.
                    // The rear guard's more oblique stance exposes its edge.
                    float trailing=watch*belly;
                    capePitch+=trailing*(rear ? 2.8f : -.83f);
                    turn+=trailing*(rear ? -2.1f : .71f);
                }
                else
                {
                    if(k==0)
                    {
                        turn*=.24f;
                        sweep*=.32f;
                        capePitch=Mathf.Max(7,arc*.76f+billow*.5f+ripple);
                    }
                    else
                    {
                        float carryFold=Pulse(k,0,1,2,4);
                        capePitch+=carryFold*(.093f*shoulderArc+.58f*billow);
                        turn=Mathf.Clamp(turn,-7,3.2f+2.4f*looseEdge);
                        sweep=Mathf.Clamp(sweep,-6,3.2f);
                    }
                }
            }
            float settle=dead && k==0 ? 22*Pulse(p,.2f,.379f,.47f,.73f)+19.4f*Ease(.45f,.68f,p) : 0;
            rig[j].localRotation=Q(capePitch*(1-fall)-settle,turn,sweep*(1-fall));
        }
        // Rotate the solved figure around the up axis, leaving Root and all
        // vertical contacts untouched. The blade and feet turn with the hips.
        if(dead)
        {
            float spin=collapse*24-struck*(8+4*impact);
            rig[Pelvis].localRotation=Q(0,spin*Ease(.144f,.818f,p)+struck*2.6f*settleArm,0)*hips;
        }
    }
}
