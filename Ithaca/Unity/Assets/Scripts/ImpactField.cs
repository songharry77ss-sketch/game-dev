using UnityEngine;
using UnityEngine.Rendering;

// One transient mesh for soft contact shadows, blade glints, kicked sand and
// impacts. Every point is in world space and depth-tested against the stage.
sealed class ImpactField
{
    // The three rings overlap across consecutive swings. A cleave keeps both
    // impacts alive even when another contact wins the camera and audio cue.
    const int Capacity=440, Steps=9, Motes=64, Samples=7;
    const float Ground=.019f;
    const int Ember=1, LensGlow=2, ScaleDust=3, WetFilm=4, Sweep=5;
    struct Fleck
    {
        public Vector3 at,velocity;
        public float age,life,width,drag,intensity,landing;
        public int pendingBind;
        public bool pale,chip;
    }
    struct Puff
    {
        public Vector3 at,velocity;
        public float age,life,scale,angle,opacity;
        public bool grit;
    }
    struct Burst
    {
        public Vector3 at,axis;
        public float age,span,strength;
        public bool white;
        // Only a timed parry binds the two flashes to moving bones.
        public Transform shield,blade;
        public Vector3 localRim;
    }
    readonly Fleck[] sparks=new Fleck[104];
    readonly Puff[] dust=new Puff[24];
    readonly Burst[] bursts=new Burst[3];
    int nextSpark,nextDust,nextBurst;
    readonly Mesh mesh;
    readonly Material mat;
    readonly Vector3[] pos=new Vector3[Capacity*4];
    readonly Color[] tint=new Color[Capacity*4];
    readonly Vector2[] profile=new Vector2[Capacity*4];
    readonly Vector3[] velocity=new Vector3[Steps], origin=new Vector3[Steps];
    readonly float[] life=new float[Steps], maxAge=new float[Steps];
    readonly Transform[] actors=new Transform[4], grip=new Transform[3], buckler=new Transform[3];
    readonly Transform[] feet=new Transform[8],knees=new Transform[8],hips=new Transform[4];
    readonly bool[] settled=new bool[3];
    readonly Vector3[] lastTip=new Vector3[3];
    readonly Vector3[] bladeHistory=new Vector3[3*Samples], heelHistory=new Vector3[3*Samples];
    readonly float[] trailAge=new float[3*Samples], trailAmount=new float[3*Samples];
    readonly Vector4[] actorData=new Vector4[4];
    readonly Transform[] heads=new Transform[4];
    readonly Vector4[] browMotion=new Vector4[4],jawMotion=new Vector4[4];
    static readonly int BrowMotion=Shader.PropertyToID("_IthacaBrowMotion");
    static readonly int JawMotion=Shader.PropertyToID("_IthacaJawMotion");
    readonly Vector4[] airborne=new Vector4[Motes];
    static readonly int Actors=Shader.PropertyToID("_IthacaActors");
    float breeze;
    readonly Camera lens;
    readonly Transform holder;
    readonly Light flash;
    static readonly int HitLight=Shader.PropertyToID("_IthacaHitLight");
    static readonly int HitEdge=Shader.PropertyToID("_IthacaHitEdge");
    int draw, previous, seed;
    bool profileChanged;
    float pulse;
    readonly System.Random random=new System.Random(376);
    float Unit()=>(float)random.NextDouble();
    Vector3 Right=>lens.transform.right;
    Vector3 Up=>lens.transform.up;
    public ImpactField(Transform stage,Camera camera,Crew captain,Crew[] guards,Crew damon)
    {
        lens=camera;
        actors[0]=captain.Root;actors[1]=guards[0].Root;actors[2]=guards[1].Root;actors[3]=damon.Root;
        for(int i=0;i<4;i++)
        {
            var joints=actors[i].GetComponent<SkinnedMeshRenderer>().bones;
            if(i<3){grip[i]=joints[14];buckler[i]=joints[11];}
            feet[i*2]=joints[5];feet[i*2+1]=joints[8];
            knees[i*2]=joints[4];knees[i*2+1]=joints[7];
            hips[i]=joints[0];
            heads[i]=joints[2];
        }
        holder=new GameObject("Blade and ground contacts").transform;
        holder.SetParent(stage,false);
        mesh=new Mesh { name="Bronze, sparks and sand" };
        mesh.MarkDynamic();
        var uv=new Vector2[pos.Length];
        var ix=new int[Capacity*6];
        for(int k=0;k<Capacity;k++)
        {
            int a=k*4,j=k*6;
            uv[a]=new Vector2(-1,-1);uv[a+1]=new Vector2(1,-1);uv[a+2]=new Vector2(1,1);uv[a+3]=new Vector2(-1,1);
            ix[j]=ix[j+3]=a;ix[j+1]=a+1;ix[j+2]=ix[j+4]=a+2;ix[j+5]=a+3;
        }
        mesh.vertices=pos;mesh.colors=tint;mesh.uv=uv;mesh.uv2=profile;mesh.triangles=ix;
        mesh.bounds=new Bounds(new Vector3(0,2,12),new Vector3(42,18,58));
        holder.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
        mat=new Material(Resources.Load<Shader>("IthacaContact"));
        var renderer=holder.gameObject.AddComponent<MeshRenderer>();
        renderer.sharedMaterial=mat;renderer.shadowCastingMode=ShadowCastingMode.Off;
        flash=new GameObject("Transient glint").AddComponent<Light>();
        flash.transform.SetParent(holder,false);
        flash.type=LightType.Point;flash.shadows=LightShadows.None;
        flash.color=new Color(1,.49f,.18f);flash.range=.82f;flash.enabled=false;
        for(int i=0;i<Motes;i++)airborne[i]=new Vector4(Unit(),Unit(),Unit(),Unit());
    }
    public void Clear()
    {
        pulse=0;flash.enabled=false;
        System.Array.Clear(sparks,0,sparks.Length);
        System.Array.Clear(dust,0,dust.Length);
        System.Array.Clear(bursts,0,bursts.Length);
        System.Array.Clear(settled,0,settled.Length);
        nextSpark=nextDust=nextBurst=0;
        System.Array.Clear(life,0,life.Length);
        System.Array.Clear(lastTip,0,lastTip.Length);
        System.Array.Clear(trailAmount,0,trailAmount.Length);
        Tick(0,null);
    }
    public void Dispose()
    {
        System.Array.Clear(actorData,0,actorData.Length);
        Shader.SetGlobalVectorArray(Actors,actorData);
        Shader.SetGlobalVectorArray(BrowMotion,actorData);
        Shader.SetGlobalVectorArray(JawMotion,actorData);
        Shader.SetGlobalVector(HitEdge,Vector4.zero);
        Shader.SetGlobalVector(HitLight,Vector4.zero);Object.Destroy(mesh);Object.Destroy(mat);
    }
    void Profile(int j,int mode,float seedValue)
    {
        if(profile[j].x==mode&&profile[j].y==seedValue)return;
        profileChanged=true;
        profile[j]=profile[j+1]=profile[j+2]=profile[j+3]=new Vector2(mode,seedValue);
    }
    void Patch(Vector3 point,Vector3 x,Vector3 y,Color color,int mode=0,float seedValue=0)
    {
        if(draw>=Capacity)return;
        int j=draw++*4;
        pos[j]=point-x-y;pos[j+1]=point+x-y;
        pos[j+2]=point+x+y;pos[j+3]=point-x+y;
        tint[j]=tint[j+1]=tint[j+2]=tint[j+3]=color;
        Profile(j,mode,seedValue);
    }
    // The old and new blade positions form each strip. Keep the trail short
    // even at low frame rates and don't leave a stripe on interrupted attacks.
    void Edge(int slot,Duel.Fighter fighter,float dt)
    {
        var point=grip[slot].TransformPoint(Vector3.forward*.94f);
        var heel=grip[slot].TransformPoint(Vector3.forward*.39f);
        var diff=point-lastTip[slot];
        if(slot!=0&&fighter.ParryTiming)
        {
            // Sweep the sunlit bevel once in the same interval as the guard
            // prompt. A blade pointed straight at the viewer keeps a small glint.
            float phase=Mathf.Clamp01(1-(.54f*fighter.duration-fighter.age)/.16f);
            float glint=Mathf.Sin(Mathf.PI*phase);
            var at=Vector3.Lerp(heel,point,Mathf.SmoothStep(0,1,phase));
            var view=(lens.transform.position-at).normalized;
            at+=view*.032f;
            var axis=Vector3.ProjectOnPlane(point-heel,view);
            float length=axis.magnitude;
            axis=length<.025f?Right:axis/length;
            Patch(at,Right*.086f,Up*.086f,new Color(.95f,.84f,.65f,.52f*glint),LensGlow);
            Patch(at,axis*(.038f+.19f*length),Vector3.Cross(view,axis)*.012f,
                  new Color(1.91f,1.72f,1.42f,glint),Ember);
        }
        bool weighted=fighter.action=="heavy"||fighter.combo==3;
        bool cutting=(fighter.action=="light"||fighter.action=="heavy"||fighter.action=="enemy")
            &&fighter.phase>.35f&&fighter.phase<.75f&&diff.sqrMagnitude<1.23f;
        int b=slot*Samples;
        if(dt>0)
        {
            for(int k=b+Samples-1;k>b;k--)
            {
                bladeHistory[k]=bladeHistory[k-1];heelHistory[k]=heelHistory[k-1];
                trailAge[k]=trailAge[k-1]+dt;
                trailAmount[k]=trailAmount[k-1];
            }
            float speed=diff.magnitude/Mathf.Max(.006f,dt);
            bladeHistory[b]=point;heelHistory[b]=heel;
            trailAge[b]=0;trailAmount[b]=cutting?Mathf.InverseLerp(2.7f,13f,speed):0;
            lastTip[slot]=point;
        }
        for(int k=b;k<b+Samples-1;k++)
        {
            float a=Exposure(k,b,weighted),z=Exposure(k+1,b,weighted);
            if(Mathf.Max(a,z)<.018f)continue;
            float distance=(bladeHistory[k+1]-bladeHistory[k]).sqrMagnitude;
            if(distance>1.23f||distance<.00003f)continue;
            if(distance<.012f)
            {
                Ribbon(heelHistory[k],heelHistory[k+1],bladeHistory[k],bladeHistory[k+1],a,z,weighted);
                continue;
            }
            // A fast cut can move the point forty centimetres between frames.
            // Reconstruct the midpoint, with shared tangents at the samples.
            var h=Midpoint(heelHistory,k,b);
            var t=Midpoint(bladeHistory,k,b);
            float m=(a+z)*.5f;
            Ribbon(heelHistory[k],h,bladeHistory[k],t,a,m,weighted);
            Ribbon(h,heelHistory[k+1],t,bladeHistory[k+1],m,z,weighted);
        }
    }
    float Exposure(int index,int first,bool weighted)
    {
        float age=trailAge[index]/(weighted?.107f:.084f);
        float tail=(index-first)/(float)(Samples-1);
        float t=Mathf.Clamp01(Mathf.Max(age,tail));
        return trailAmount[index]*(1-t)*(1-t)*(1+1.33f*t);
    }
    static Vector3 Midpoint(Vector3[] samples,int i,int first)
    {
        var a=samples[i];var b=samples[i+1];
        var delta=b-a;
        var prior=i>first?a-samples[i-1]:delta;
        var later=i+2<first+Samples?samples[i+2]-b:delta;
        if(prior.sqrMagnitude>1.23f||Vector3.Dot(prior,delta)<0)prior=delta;
        if(later.sqrMagnitude>1.23f||Vector3.Dot(later,delta)<0)later=delta;
        return (a+b)*.5f+(prior-later)*.0625f;
    }
    void Ribbon(Vector3 heelA,Vector3 heelB,Vector3 tipA,Vector3 tipB,float a,float b,bool heavy)
    {
        if(draw>Capacity-2)return;
        // Both the veil and the polished edge occupy the blade's actual swept
        // surface. Fade at shared vertices, without separate additive dashes.
        for(int layer=0;layer<2;layer++)
        {
            int j=draw++*4;
            Profile(j,Sweep,0);
            // The bevel catches light over the outer handspan. A full-width
            // sheet here becomes a translucent disk on a descending cut.
            float width=layer==0?(heavy?.41f:.31f):(heavy?.059f:.047f);
            pos[j]=Vector3.LerpUnclamped(tipA,heelA,width);
            pos[j+1]=Vector3.LerpUnclamped(tipB,heelB,width);
            pos[j+2]=tipB;pos[j+3]=tipA;
            var c=layer==0?new Color(.614f,.734f,.824f,heavy?.067f:.052f):
                           new Color(.89f,.848f,.774f,heavy?.116f:.092f);
            float gain=c.a;
            c.a=gain*a;tint[j+3]=c;
            c.a*=.08f;tint[j]=c;
            c.a=gain*b;tint[j+2]=c;
            c.a*=.08f;tint[j+1]=c;
        }
    }
    void Drift(float dt)
    {
        // Wind takes tiny pieces of ash down the shore. Most stay close
        // to the pyres. All use the same world-space contact mesh.
        breeze+=dt;
        var right=Right;var up=Up;
        for(int i=0;i<Motes;i++)
        {
            var r=airborne[i];
            float t=Mathf.Repeat(r.x+breeze*(.065f+r.y*.067f),1);
            float flicker=Mathf.Sin(breeze*(2.4f+r.w*5)+r.z*138);
            var p=new Vector3(5.9f-t*(5.2f+r.w*6),.5f+t*(2.6f+r.z*2.9f)+flicker*.066f,
                r.y*24-1+t*2.9f);
            float dist=(lens.transform.position-p).sqrMagnitude;
            if(dist>390||dist<3)continue;
            float alpha=Mathf.Clamp01(t*6)*Mathf.Clamp01((1-t)*4)*(.53f+.38f*flicker);
            float size=.006f+.009f*r.w;
            bool hot=t<.67f && i%3!=0;
            Patch(p,(right-up*.56f)*size*1.71f,up*size*.74f,
                hot?new Color(1.5f,.36f,.062f,alpha*.77f):new Color(.36f,.42f,.46f,alpha*.31f));
        }
    }
    // If a lowered shield obscures the breastplate, carry the visible scrape
    // to its upper bronze rim. The actual boss is convex, reaching .144 m in
    // front of the hand and falling away to .057 m at a radius of .378 m.
    // Render on that surface rather than shifting sparks through the shield.
    bool CatchRim(Transform shield,ref Vector3 spot,ref Vector3 normal)
    {
        Vector3 local=shield.InverseTransformPoint(spot);
        if(local.z>.14f || local.sqrMagnitude>.49f)return false;
        Vector3 ray=shield.InverseTransformPoint(lens.transform.position)-local;
        if(ray.z<.1f)return false;
        Vector3 radial=local+ray*(Mathf.Max(0,.096f-local.z)/ray.z);
        radial.z=0;
        if(radial.sqrMagnitude>.163f)return false;
        radial.y=Mathf.Max(.065f,radial.y+.035f);
        radial.Normalize();
        spot=shield.TransformPoint(radial*.373f+Vector3.forward*.067f);
        normal=shield.TransformDirection((Vector3.forward+radial*.56f).normalized);
        return true;
    }

    // CatchThrust can slip the point outwards in a close bind. Read the
    // posed xiphos and solve for its contact with the curved shield facing
    // in the grip's local space. This also accounts for the raised boss.
    static Vector3 ParryPoint(Transform shield,Transform blade,out Vector3 normal,out float gap2)
    {
        var tip=shield.InverseTransformPoint(blade.TransformPoint(Vector3.forward*.95f));
        var initial=tip;
        var back=shield.InverseTransformPoint(blade.position)-tip;
        float depth=.147f-.612f*(tip.x*tip.x+tip.y*tip.y)-tip.z;
        float slope=back.z+1.224f*(tip.x*back.x+tip.y*back.y);
        if(depth>0 && slope>.04f)
        {
            float curve=.612f*(back.x*back.x+back.y*back.y);
            tip+=back*Mathf.Clamp01(2*depth/(slope+Mathf.Sqrt(slope*slope+4*curve*depth)));
        }
        var radial=Vector3.ClampMagnitude(new Vector3(tip.x,tip.y,0),.375f);
        float r2=radial.sqrMagnitude;
        float z=.147f-.612f*r2;
        var face=Vector3.forward+radial*1.224f;
        if(r2<.083f*.083f)
        {
            float rise=Mathf.Sqrt(1-r2/(.083f*.083f));
            z=.143f+.047f*rise;
            face=Vector3.forward*rise+radial*(.047f/(.083f*.083f));
        }
        normal=shield.TransformDirection(face.normalized);
        var bound=radial+Vector3.forward*z;
        gap2=(bound-initial).sqrMagnitude;
        return shield.TransformPoint(bound);
    }

    // Reflect the strike on the upper bronze lip where the projected steel
    // emerges from behind the shield. Choose the point once, then keep it
    // fixed on the metal as the camera and the two hands move independently.
    Vector3 ParryRim(Transform shield,Transform blade,Vector3 centre,Vector3 head)
    {
        var eye=lens.transform.position;
        var sight=(shield.position-eye).normalized;
        var steel=Vector3.ProjectOnPlane(blade.position-centre,sight);
        float inv=1/Mathf.Max(.0001f,steel.sqrMagnitude);
        var front=shield.forward;
        var high=Vector3.ProjectOnPlane(Vector3.up,front);
        high=high.sqrMagnitude<.01f ? shield.up : high.normalized;
        var across=Vector3.Cross(high,front);
        // The bronze rim wraps the front and the back of the hide panel.
        float depth=Vector3.Dot(front,sight)>0 ? .019f : .063f;
        var basePoint=shield.position+front*depth;
        var best=basePoint+high*.378f;
        float minimum=float.MaxValue;
        for(int k=-4;k<=4;k++)
        {
            var radial=(high+across*(k*.32f)).normalized;
            var at=basePoint+radial*.378f;
            var offset=Vector3.ProjectOnPlane(at-centre,sight);
            var gap=offset-steel*Mathf.Clamp01(Vector3.Dot(steel,offset)*inv);
            var toHead=Vector3.ProjectOnPlane(head-at,(at-eye).normalized);
            float hidden=Mathf.Max(0,.0361f-toHead.sqrMagnitude);
            float cost=gap.sqrMagnitude+.063f*(1-radial.y)+hidden*6;
            if(cost<minimum){minimum=cost;best=at;}
        }
        return best;
    }

    static float TimeToSand(float y,float speed)
        =>(speed+Mathf.Sqrt(speed*speed+20.8f*Mathf.Max(0,y-Ground)))/10.4f;

    public void Strike(Duel match,Duel.Contact contact,float force,int split)
    {
        var from=contact.from;var to=contact.to;
        if(from==null||to==null||contact.kind=="dodge")return;
        int source=from==match.Hero ? 0 : from==match.Enemies[0]?1:2;
        int target=to==match.Hero ? 0 : to==match.Enemies[0]?1:2;
        bool parry=contact.kind=="parry",blocked=contact.kind=="blocked";
        bool deflected=parry||blocked&&target==0;
        bool counter=contact.riposte;
        bool breach=source==0&&!parry&&!blocked&&to.exposed;
        bool heavy=contact.weighted||counter;

        // A perfect parry reports the defender as the source. Anchor it on
        // the actual convex shield, including the lift from the arm pose.
        var incoming=new Vector3(to.x-from.x,0,to.z-from.z).normalized;
        if(incoming.sqrMagnitude<.5f)incoming=actors[source].forward;
        var normal=parry?incoming:-incoming;
        var sword=grip[parry?target:source];
        var guard=parry?buckler[source]:null;
        Vector3 rise=Vector3.zero;
        bool skim=false;
        Vector3 spot,lip=Vector3.zero;
        if(parry)
        {
            spot=ParryPoint(guard,sword,out normal,out _);
            lip=ParryRim(guard,sword,spot,heads[source].position);
            rise=Vector3.ProjectOnPlane(lip-guard.position,guard.forward).normalized;
        }
        else if(blocked||breach)
        {
            var shield=buckler[target];
            spot=shield.TransformPoint(new Vector3(-.08f,.055f,.143f));
            lip=shield.TransformPoint(new Vector3(-.305f,.239f,.056f));
            normal=(normal+shield.forward).normalized;
        }
        else
        {
            var chest=heads[target].parent.TransformPoint(new Vector3(0,heavy?.33f:.24f,0));
            var front=chest+normal*.193f;
            float alongBlade=Mathf.Clamp(Vector3.Dot(front-sword.position,sword.forward),.16f,.94f);
            var offset=Vector3.ProjectOnPlane(sword.position+sword.forward*alongBlade-front,normal);
            spot=front+Vector3.ClampMagnitude(offset,.092f);
            if(source==0 && !counter)skim=CatchRim(buckler[target],ref spot,ref normal);
        }

        // Bias the spray with the cut, retaining two smaller opposite fans.
        // When the blade is edge-on the transverse fan still clears the armour.
        Vector3 side=new Vector3(incoming.z,0,-incoming.x);
        Vector3 tangent=side*(contact.arc>0?-1:1);
        Vector3 up=Vector3.up;
        Vector3 axis=heavy?tangent*.44f-up*.98f:tangent+up*(contact.arc<0?.36f:-.35f);
        if(parry)
        {
            // The glint may be on the rear bevel, but the filings leave
            // tangentially to the front face and never aim through the disk.
            axis=Vector3.ProjectOnPlane(lip-spot,normal);
            if(axis.sqrMagnitude<.0001f)axis=rise;
        }
        else if(deflected)axis=lip-spot;
        else if(source==0)
        {
            // Strike is evaluated after posing, before Edge advances history.
            // Reject discontinuities from an interrupted pose or a reset.
            var travel=sword.TransformPoint(Vector3.forward*.94f)-lastTip[source];
            var motion=Vector3.ProjectOnPlane(travel,normal);
            if(travel.sqrMagnitude<1.1f && motion.sqrMagnitude>.0004f && Vector3.Dot(axis,motion)>0)
                axis=Vector3.Lerp(axis,motion.normalized,.58f);
        }
        axis.Normalize();
        var across=Vector3.Cross(normal,axis).normalized;
        float gain=parry?1.32f:counter?1.43f:heavy?1.18f:blocked?.89f:.86f;
        gain*=Mathf.Lerp(.92f,1.08f,Mathf.InverseLerp(.72f,1.39f,force));
        if(split<0)gain*=.84f;
        pulse=1;
        int bind=nextBurst;
        bursts[nextBurst]=new Burst {at=spot+normal*(skim?.026f:.039f),axis=axis,
            shield=guard,blade=parry?sword:null,
            span=parry?.247f:heavy?.196f:.154f,strength=gain,white=parry};
        nextBurst=(nextBurst+1)%bursts.Length;
        // From behind the shield the initial contact may be completely hidden.
        // Carry the scrape to the upper lip rather than drawing through it.
        if(deflected)
        {
            bursts[nextBurst]=new Burst {at=lip,axis=axis,age=parry?0:-.066f,span=parry?.148f:.116f,
                shield=guard,localRim=parry?guard.InverseTransformPoint(lip):Vector3.zero,
                strength=parry?1.09f:.64f,white=parry};
            nextBurst=(nextBurst+1)%bursts.Length;
        }
        // Only a true riposte carries the edge down over the ribs. The second
        // glint arrives as the deflected guard starts to fold, not on a block.
        if(counter)
        {
            bursts[nextBurst]=new Burst {at=spot+normal*.051f+axis*.153f,axis=axis,
                age=-.083f,span=.138f,strength=.91f};
            nextBurst=(nextBurst+1)%bursts.Length;
        }

        int count=parry?63:counter?60:heavy?51:blocked?39:32;
        if(split!=0)count=Mathf.Min(46,count);
        for(int i=0;i<count;i++)
        {
            // Redirect existing particles. Preserve the random draws made by
            // every fifth fragment so later ordinary hits keep their pattern.
            bool coarse=i%5==0;
            bool chip=parry ? i%10==0 : coarse;
            bool first=parry ? i%6==1 : i%7==2;
            bool scattered=parry ? i%8==2 : i%4==1;
            bool late=!first&&(heavy||deflected)&&i%4==3;
            float along=(scattered?-1:1)*(.52f+Unit()*.66f);
            var dir=axis*along+across*((Unit()-.5f)*(i%3==0?2.85f:1.14f))
                   +normal*(Unit()*.95f-.19f);
            if(coarse)
            {
                var falling=side*(Unit()*1.8f-.9f)-up*(.39f+Unit())+normal*(Unit()*.69f);
                if(chip)dir=falling;
            }
            // Let a few incandescent grains escape the lip on the contact
            // frame itself. Most fragments follow the steel or fall as slag.
            if(first && parry)
                dir=rise*.84f+up*.35f+across*((i%5-2)*.51f)+normal*((i%7-3)*.12f)+dir*.27f;
            else if(first)
                dir=axis*(scattered?-.84f:1f)+across*((i%3-1)*.93f)
                    +normal*.46f+(skim?up*.41f:Vector3.zero)+dir*.27f;
            float speed=(2.8f+Unit()*4.9f)*(chip?.79f:1)*(.72f+.27f*gain);
            if(first)speed=6.1f+speed*.48f;
            var vel=dir.normalized*speed;
            float delay=late?.051f+Unit()*.058f:Unit()*.026f;
            if(first)delay=parry ? .002f+delay*.52f : delay*.28f-.006f;
            float scatter=Unit()-.41f;
            var start=spot+axis*(scatter*.089f+(late && !parry ? .115f : 0))+normal*.033f;
            if(parry&&first)
                start=lip+rise*.005f+across*(scatter*.043f);
            else if(!parry&&deflected&&late)
            {
                float scrape=Mathf.Clamp01((delay-.029f)*14.5f);
                start=Vector3.Lerp(spot,lip,scrape)+normal*.024f;
            }
            float landing=TimeToSand(start.y,vel.y);
            float lifetime=(.247f+Unit()*.234f)*(parry?1.45f:heavy?1.23f:1);
            if(chip)lifetime=Mathf.Min(.76f,Mathf.Max(lifetime,landing+.135f));
            bool attached=parry && delay>.021f;
            sparks[nextSpark]=new Fleck {
                at=attached ? start-bursts[bind].at : start,pendingBind=attached ? bind+1 : 0,
                velocity=vel,age=.021f-delay,life=lifetime,
                width=(.0044f+.0056f*Unit())*(chip?1.24f:first?1.12f:1),
                drag=coarse?(chip?.82f:2.95f):1.95f+Unit()*2.2f,landing=landing,
                intensity=(.65f+Unit()*.65f)*(late?.79f:first?1.23f:1),
                pale=parry||counter&&i%3==0||first&&i%2==0,chip=chip
            };
            nextSpark=(nextSpark+1)%sparks.Length;
        }

        // Armour sheds a fine drifting veil. The second, much lower plume
        // starts under the recoiling heel and takes longer to settle.
        int mist=heavy?7:4, sand=heavy||parry?5:3;
        var heel=feet[2*target+(contact.arc>0?0:1)].position;
        heel.y=Ground+.012f;
        for(int i=0;i<mist+sand;i++)
        {
            bool grit=i>=mist;
            Vector3 basePoint=grit?heel:spot+normal*.067f;
            var spray=grit?-normal*(.55f+Unit())+up*(.075f+.32f*Unit()):
                axis*(Unit()*.94f)+normal*(.19f+Unit()*.33f)+up*(Unit()*.49f);
            dust[nextDust]=new Puff {
                at=basePoint+side*((Unit()-.5f)*.15f),
                velocity=spray+side*((Unit()-.5f)*1.28f),
                age=-(grit?.08f+Unit()*.12f:Unit()*.044f),
                life=(grit?.55f:.375f)+Unit()*.237f,scale=.78f+Unit()*.44f,
                angle=Unit()*6.28f,opacity=(grit?.31f:.235f)*gain,grit=grit
            };
            nextDust=(nextDust+1)%dust.Length;
        }
    }
    public void Footfall(float speed)
    {
        if(pulse>.05f)return;
        var p=feet[seed++%2].position;
        for(int j=0;j<Steps;j++)
        {
            origin[j]=new Vector3(p.x,.046f,p.z);
            velocity[j]=new Vector3((Unit()-.5f)*1.8f,.42f+Unit()*.81f,(Unit()-.5f)*1.8f)-actors[0].forward*speed*.24f;
            life[j]=maxAge[j]=.12f+Unit()*.11f;
        }
    }

    // Wet film reflects a virtual point below the beach. Keep this very soft
    // at shoulder height and tighten the glimmer as a chip reaches the sand.
    void Reflection(Vector3 p,Vector3 eye,Color heat,float radius)
    {
        if(eye.y<=Ground||p.y<Ground)return;
        float height=p.y-Ground;
        p.y=Ground-height;
        var mark=Vector3.Lerp(eye,p,(eye.y-Ground)/(eye.y-p.y));
        mark.y=Ground;
        var along=mark-eye;along.y=0;
        along.Normalize();
        var side=new Vector3(along.z,0,-along.x);
        heat.a*=Mathf.Clamp01(.91f-.105f*mark.x);
        Patch(mark,side*radius,along*(radius*2.3f+.21f*height),heat,WetFilm);
    }

    void Dust(float dt,Vector3 right,Vector3 up)
    {
        for(int i=0;i<dust.Length;i++)
        {
            ref Puff p=ref dust[i];
            if(p.age>=p.life)continue;
            float t=p.age;p.age+=dt;
            if(t<0)continue;
            float phase=t/p.life;
            var at=p.at+p.velocity*(t/(1+1.6f*t))-Vector3.right*(.39f*t*t);
            float fade=Mathf.Clamp01(phase*6)*(1-phase)*(1-phase);
            float size=(.042f+.247f*phase)*p.scale;
            var color=p.grit?new Color(.38f,.31f,.224f,p.opacity*fade):
                new Color(.51f-.32f*phase,.313f-.13f*phase,.158f+.066f*phase,p.opacity*fade);
            float a=p.grit?.084f*Mathf.Sin(p.angle):p.angle+t*1.21f;
            float c=Mathf.Cos(a),s=Mathf.Sin(a);
            Patch(at,(right*c+up*s)*(size*1.53f),(up*c-right*s)*(size*(p.grit?.53f:.91f)),
                  color,ScaleDust,p.angle);
        }
    }

    void Flash(float dt,Vector3 eye,Vector3 right,Vector3 up,Vector3 forward)
    {
        float strongest=0;
        Vector3 luminous=Vector3.zero;
        int candidate=-1;
        for(int i=0;i<bursts.Length;i++)
        {
            ref Burst b=ref bursts[i];
            if(b.age>=b.span)continue;
            float t=b.age/b.span;b.age+=dt;
            if(t<0)continue;
            float heat=(1-t)*(1-t)*b.strength;
            // Bursts cool in real time, while the simulated blade can slow
            // almost to a stop. Sample the bind from the current bones; once
            // the point leaves the bronze let the last contact fade in place.
            bool rim=b.shield!=null && b.blade==null;
            if(rim)
            {
                b.at=b.shield.TransformPoint(b.localRim);
                b.axis=Vector3.Cross(b.shield.forward,b.at-b.shield.position).normalized;
            }
            else if(b.shield!=null && t>0)
            {
                var bind=ParryPoint(b.shield,b.blade,out var normal,out var gap2);
                if(gap2<.01f)b.at=bind+normal*.039f;
            }
            var core=b.shield!=null ? b.at : b.at+b.axis*(t*.075f);
            if(heat>.005f&&heat>strongest){candidate=i;strongest=heat;luminous=core;}
            var tangent=Vector3.ProjectOnPlane(b.axis,forward);
            if(tangent.sqrMagnitude<.08f)tangent=right+up*.28f;
            tangent.Normalize();
            var side=Vector3.Cross(forward,tangent);
            var at=core+(eye-core).normalized*.019f;
            // The hottest part of the tapered Ember profile is 58% past
            // centre. Keep it on the steel as the afterglow contracts.
            float r=(.142f-.053f*t)*b.strength;
            if(rim)r*=.53f;
            Color glow=b.white?new Color(.95f,.893f,.691f,.41f*heat):
                new Color(1,.336f,.061f,.38f*heat);
            Patch(at,tangent*(r*1.21f),side*(r*.59f),glow,LensGlow);
            Color hot=b.white?new Color(2.19f,2.06f,1.77f,heat):
                new Color(2.14f,1.21f,.413f,heat);
            Patch(at-tangent*(r*.57f),tangent*r,side*(.012f*b.strength),hot,Ember);
            if(b.white||b.strength>1.1f)
            {
                var cross=(side+tangent*.36f)*(.44f*r);
                Patch(at-cross*.55f,cross,tangent*.006f,new Color(1.5f,1.29f,.81f,.67f*heat),Ember);
            }
            glow.a*=.43f;
            Reflection(core,eye,glow,r*1.25f);
        }
        flash.enabled=candidate>=0;
        if(candidate<0)
        {
            Shader.SetGlobalVector(HitLight,Vector4.zero);
            return;
        }
        var winner=bursts[candidate];
        flash.transform.position=luminous;
        flash.color=winner.white?new Color(1,.89f,.71f):new Color(1,.58f,.26f);
        flash.intensity=strongest*(winner.white?.88f:.63f);
        Illuminate(luminous,winner.axis,strongest*(winner.white?1.26f:1.08f),winner.white?1:0);
    }

    static void Illuminate(Vector3 point,Vector3 along,float power,float pale)
    {
        Shader.SetGlobalVector(HitEdge,new Vector4(along.x,along.y,along.z,pale));
        Shader.SetGlobalVector(HitLight,new Vector4(point.x,point.y,point.z,power));
    }

    void ShieldReply(Vector3 eye,float amount)
    {
        // The reply is made with the rounded pommel. Follow the same local
        // point on the rim as AidPose, even while the captain is stepping.
        var shield=buckler[0];
        var lip=shield.TransformPoint(new Vector3(.377f,.016f,.039f));
        var view=(eye-lip).normalized;
        var along=Vector3.ProjectOnPlane(shield.up,view);
        along=along.sqrMagnitude<.015f ? Up : along.normalized;
        var across=Vector3.Cross(view,along);
        var point=lip+view*.017f;
        float power=amount*amount;
        Patch(point,along*.064f,across*.032f,new Color(1,.51f,.17f,.31f*power),LensGlow);
        Patch(point-along*.032f,along*.055f,across*.008f,
              new Color(1.72f,1.32f,.68f,.86f*power),Ember);
        Illuminate(lip+shield.right*.025f,shield.up,.24f*power,.37f);
    }

    void Metal(float dt,Vector3 eye,Vector3 right,Vector3 up,Vector3 forward)
    {
        for(int i=0;i<sparks.Length;i++)
        {
            ref Fleck s=ref sparks[i];
            if(s.age>=s.life)continue;
            float t=s.age;s.age+=dt;
            if(t<0)continue;
            // The last delayed filings release within 88 ms, while the
            // original bind is still active. Only the release point follows
            // the blade. Once free, each particle travels in world space.
            if(s.pendingBind>0)
            {
                s.at+=bursts[s.pendingBind-1].at;
                s.pendingBind=0;
                s.landing=TimeToSand(s.at.y,s.velocity.y);
            }
            float cool=Mathf.Clamp01(1-t/s.life);
            // Integrate drag along the path rather than per frame. The first
            // contact with the beach is solved once when the chip is spawned.
            float travel=Mathf.Min(t,s.landing);
            float inv=1/(1+s.drag*travel);
            var at=s.at+s.velocity*(travel*inv);
            at.y=Ground+(s.at.y-Ground+travel*(s.velocity.y-5.2f*travel))*inv;
            var v=s.velocity*(inv*inv);
            v.y-=(10.4f*travel+s.drag*(5.2f*travel*travel+s.at.y-Ground))*inv*inv;
            float rebound=t-s.landing;
            if(rebound>=0)
            {
                if(!s.chip||rebound>.151f){s.age=s.life;continue;}
                v.y=.79f;v.x*=.44f;v.z*=.44f;
                at+=v*rebound;
                at.y=Ground+.004f+rebound*(.79f-5.2f*rebound);
                v.y-=10.4f*rebound;
                cool=Mathf.Max(cool,.41f*(1-rebound/.151f));
            }
            if(at.y<Ground)continue;
            var view=at-eye;
            float dist=view.magnitude;
            if(dist<.64f||Vector3.Dot(forward,view)<.44f)continue;
            view*=1/dist;
            // Resolve the actual shutter length in the plane of the eye.
            // A fragment coming straight at the lens reads as an ember.
            var imageVelocity=v-view*Vector3.Dot(v,view);
            float speed=imageVelocity.magnitude;
            var tangent=speed>.08f?imageVelocity/speed:right;
            var side=Vector3.Cross(view,tangent).normalized;
            float width=s.width*(.67f+cool*.44f)*Mathf.Clamp(dist*.194f,.85f,1.36f);
            // A new fleck cannot leave a streak longer than the path it has
            // travelled, especially on the frame the sword first connects.
            float shutter=Mathf.Min(.62f*t,s.chip?.008f:.014f);
            float trail=Mathf.Clamp(speed*shutter*(.41f+.59f*cool),width*1.26f,.118f);
            float fade=Mathf.SmoothStep(0,1,Mathf.Clamp01(cool*1.64f))*s.intensity;
            fade*=Mathf.InverseLerp(.64f,1.54f,dist);
            float yellow=.11f+.92f*cool*cool;
            Color hot=s.pale?new Color(1.79f,.27f+1.31f*cool,.089f+1.18f*cool*cool,fade):
                new Color(1.73f,yellow,.045f+.36f*cool*cool,fade);
            Patch(at-tangent*(trail*.63f),tangent*trail,side*width,hot,Ember);
            if(i%5==0&&cool>.18f)
            {
                float radius=width*5.4f;
                hot.a=fade*.21f;
                Patch(at,right*radius,up*radius,hot,LensGlow);
            }
            if(s.chip&&at.y<.32f)
            {
                hot.a=fade*(.25f-.58f*at.y);
                Reflection(at,eye,hot,.028f+.079f*at.y);
            }
        }
    }
    static float Contact(float height,float clear,float fade)
        =>1-Mathf.SmoothStep(0,1,Mathf.InverseLerp(clear,fade,height));

    // The walkable sand rises by up to 14 mm. Keep the receiver just clear
    // of its highest ripple and move the penumbra away from the cold key.
    void Shade(Vector3 p,Vector3 x,Vector3 z,float opacity)
    {
        if(opacity<.012f)return;
        float lift=Mathf.Max(0,p.y);
        p.x+=.036f*lift;p.z-=.085f*lift;p.y=.016f;
        Patch(p,x,z,new Color(.0015f,.002f,.0035f,opacity));
    }
    void Limb(Vector3 a,Vector3 b,float width,float height,float depth)
    {
        var p=(a+b)*.5f;
        float close=Contact(p.y,height,height+.26f);
        if(close<=.02f)return;
        var longAxis=b-a;longAxis.y=0;
        float length=longAxis.magnitude;
        longAxis=length<.01f?Vector3.forward:longAxis/length;
        var shortAxis=new Vector3(longAxis.z,0,-longAxis.x);
        float radius=width+.07f*(1-close);
        Shade(p,shortAxis*radius,longAxis*(.55f*length+radius),depth*close);
    }
    void Sole(int leg,Vector3 facing)
    {
        // Use two independent points on the bottom of the sandal. The toe
        // stays planted during push-off and only the heel touches after a fall.
        var foot=feet[leg];
        var heel=foot.TransformPoint(new Vector3(0,-.086f,-.066f));
        var toe=foot.TransformPoint(new Vector3(0,-.086f,.182f));
        var along=toe-heel;along.y=0;
        float length=along.magnitude;
        along=length<.022f?facing:along/length;
        var side=new Vector3(along.z,0,-along.x);
        float lower=Mathf.Min(heel.y,toe.y);
        float soft=Contact(lower,.018f,.316f);
        float spread=.076f*(1-soft);
        Shade((heel+toe)*.5f,side*(.187f+spread),along*(.202f+.48f*length+spread),.65f*soft);
        Shade(heel+along*(.13f*length),side*.126f,along*.153f,.87f*Contact(heel.y,.015f,.137f));
        Shade(toe-along*(.16f*length),side*.142f,along*.169f,.89f*Contact(toe.y,.014f,.122f));
        var knee=knees[leg].position;
        var ankle=foot.position;
        if(knee.y<.5f)
        {
            Limb(ankle,knee,.155f,.119f,.69f);
            Limb(knee,knees[leg].parent.position,.205f,.174f,.63f);
            Shade(knee,side*.194f,along*.21f,.67f*Contact(knee.y,.096f,.345f));
        }
    }
    void GroundedGear(int i)
    {
        var shield=buckler[i];
        var face=shield.forward;
        var centre=shield.position+face*.032f;
        if(centre.y<.82f)
        {
            // Project the round shield as an ellipse. The lower rim can
            // touch first while the opposite edge still swings above it.
            var low=Vector3.ProjectOnPlane(Vector3.down,face);
            float slope=low.magnitude;
            var lip=centre+low*(.374f/Mathf.Max(.001f,slope));
            float close=Contact(lip.y,.047f,.39f);
            float flat=Mathf.Abs(face.y);
            var axis=slope>.01f?new Vector3(face.x,0,face.z)/slope:actors[i].forward;
            var longAxis=new Vector3(axis.z,0,-axis.x);
            float bed=Contact(centre.y,.13f,.54f);
            Shade(centre,longAxis*.657f,axis*(.244f+.401f*flat),.64f*bed);
            Shade(centre,longAxis*.536f,axis*(.115f+.416f*flat),.85f*bed);
            Shade(Vector3.Lerp(centre,lip,.8f),longAxis*.347f,axis*.209f,
                  .78f*close*Mathf.Clamp01(slope*4));
        }
        var hand=grip[i];
        if(hand.position.y<.46f)
        {
            var hilt=hand.TransformPoint(Vector3.forward*.12f);
            Limb(hand.position,hand.parent.position,.141f,.12f,.74f);
            Limb(hilt,hand.TransformPoint(Vector3.forward*.943f),.084f,.063f,.74f);
        }
    }
    void BodyShadow(int i)
    {
        var hip=hips[i].position;
        var head=heads[i].position;
        var chest=heads[i].parent.TransformPoint(new Vector3(0,.353f,0));
        var side=actors[i].right;
        var front=actors[i].forward;
        Shade(hip,side*.48f,front*.51f,.83f*Contact(hip.y,.212f,.557f));
        Limb(hip,chest,.399f,.229f,.82f);
        Limb(chest,head,.31f,.174f,.71f);
        Shade(head,side*.242f,front*.262f,.82f*Contact(head.y,.152f,.388f));
        if(i<3)GroundedGear(i);
    }
    void Landing(int i)
    {
        // A short, low spray displaced from the two sides of the sliding
        // body, timed to the thud. Sample the shifted bones, not the arena AI.
        var along=actors[i].forward;
        var side=actors[i].right;
        for(int k=0;k<6;k++)
        {
            var randoms=airborne[i*8+k];
            var outwards=side*(k%2==0?-1:1);
            var at=k<4?hips[i].position+outwards*.179f-along*(randoms.z*.38f):
                       buckler[i].position+outwards*.276f;
            at.y=Ground+.017f;
            dust[nextDust]=new Puff {
                at=at,velocity=outwards*(.53f+.68f*randoms.x)-along*(.18f+.35f*randoms.z)
                    +Vector3.up*(.082f+.23f*randoms.y),
                age=-.042f*randoms.x,life=.371f+.19f*randoms.y,scale=.72f+.31f*randoms.w,
                angle=randoms.z*6.28f,opacity=.29f,grit=true
            };
            nextDust=(nextDust+1)%dust.Length;
        }
    }
    // Work in the current head axes, after the bones have been animated.
    // Timing follows the active scene, so pausing never leaves the face
    // moving independently of the rest of the actor.
    void Expression(int i,float exertion)
    {
        int channel=i==0 ? 0:i==3 ? 1:i+1;
        var vertical=heads[i].up;
        var forward=heads[i].forward;
        float t=breeze+1.67f*i;
        float phase=Mathf.Repeat(t,9.84f+.31f*i);
        float age=phase>7.06f ? phase-7.06f:phase>2.83f ? phase-2.83f:phase-.91f;
        float blink=age<0 || age>.187f ? 0:
            Mathf.SmoothStep(0,1,age<.064f ? age/.064f:(.187f-age)/.123f);
        float breath=Mathf.Sin(t*(i==3 ? 4.36f:3.53f));
        float stress=Mathf.Clamp01(exertion);
        float jaw=.074f+(i==3 ? .35f:.14f)*(.5f+.5f*breath)+stress*.50f;
        browMotion[channel]=new Vector4(vertical.x,vertical.y,vertical.z,blink);
        jawMotion[channel]=new Vector4(forward.x,forward.y,forward.z,jaw);
    }
    public void Tick(float dt,Duel match,float shieldPulse=0)
    {
        draw=0;
        for(int i=0;i<4;i++)
        {
            var p=actors[i].position;
            float grounded=Contact(hips[i].position.y,.25f,.755f);
            p=Vector3.Lerp(p,(hips[i].position+heads[i].position)*.5f,grounded);
            p.y=Ground;
            float radius=actors[i].gameObject.activeInHierarchy ? 1 : 0;
            // The shoulder-height reflection disappears as the torso goes
            // horizontal. Its local contact is then handled by the limbs.
            if(i<3)radius*=Mathf.Lerp(1,.112f,grounded);
            actorData[i]=new Vector4(p.x,p.y,p.z,radius);
            if(radius==0)continue;
            Expression(i,i==3 ? shieldPulse : pulse);
            Shade(p,Vector3.right*.84f,Vector3.forward*.82f,.41f-.18f*grounded);
            if(grounded>0)BodyShadow(i);
            Sole(2*i,actors[i].forward);
            Sole(2*i+1,actors[i].forward);
            if(i==3||match==null)continue;
            var fighter=i==0 ? match.Hero:match.Enemies[i-1];
            bool down=i>0&&fighter.hp<=0&&fighter.phase>=.724f;
            if(down&&!settled[i]&&dt>0)Landing(i);
            settled[i]=down;
            Edge(i,fighter,dt);
        }
        Shader.SetGlobalVectorArray(Actors,actorData);
        Shader.SetGlobalVectorArray(BrowMotion,browMotion);
        Shader.SetGlobalVectorArray(JawMotion,jawMotion);
        Drift(dt);
        pulse=Mathf.Max(0,pulse-dt*7.1f);
        var eye=lens.transform.position;
        var forward=lens.transform.forward;
        var right=Right;
        var up=Up;
        Dust(dt,right,up);
        Flash(dt,eye,right,up,forward);
        if(shieldPulse>.01f)ShieldReply(eye,shieldPulse);
        for(int j=0;j<Steps;j++)
        {
            if(life[j]<=0)continue;
            life[j]-=dt;
            float t=maxAge[j]-life[j],w=Mathf.Clamp01(life[j]/maxAge[j]);
            Vector3 vel=velocity[j],p=origin[j]+vel*t-Vector3.up*(5.6f*t*t);
            if(p.y<.013f)continue;
            var axis=(vel-Vector3.up*11.2f*t)*.006f;
            var side=Vector3.Cross(forward,axis).normalized;
            Patch(p,axis,side*(.009f*(.68f+w*.64f)),new Color(.44f,.57f,.66f,w*.42f));
        }
        Metal(dt,eye,right,up,forward);
        if(previous>draw)System.Array.Clear(pos,draw*4,(previous-draw)*4);
        previous=draw;
        mesh.SetVertices(pos);mesh.SetColors(tint);
        if(profileChanged){mesh.SetUVs(1,profile);profileChanged=false;}
    }
}
