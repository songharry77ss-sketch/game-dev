using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Local-space voyage. The host owns the stage, camera, lighting and input.</summary>
public sealed class ChannelRun
{
    public int Helps { get; private set; }
    public float Progress => time / Duration;
    public int Passed => Mathf.Clamp(Mathf.FloorToInt((time-1.66f)/4),0,Centers.Length);
    public int GateCount => Centers.Length;
    // The rudder eases out exponentially on release. Indicate where the
    // keel will settle, not where the bow happened to point this frame.
    // Advance applies damping before integrating. The remaining distance
    // on release is the geometric sum v*h/(exp(9*h)-1) at h=1/60.
    // Shorter substeps carry slightly farther into the safe zone.
    public float Track => Mathf.Clamp(offset+velocity*.10298604f,-.924f,.924f);
    public int PilotGate => Mathf.Clamp(Mathf.FloorToInt((time-.65f)*.25f),0,Centers.Length);
    public float Target => PilotGate<Centers.Length ? Centers[PilotGate] : 0;
    public float Margin => PilotGate<Centers.Length ? Gaps[PilotGate]-.15f : 0;
    public bool Aligned => Mathf.Abs(Target-Track)<Margin;
    public bool Recovering => time-helpAt<.73f;
    public int OarCycle => started ? Mathf.FloorToInt((stroke+4.54f)/(2*Mathf.PI)) : 0;
    int aided;
    public bool Assisted(int i) => (aided & (1 << i))!=0;

    // Scripted steering only for the optional camera recording. Feed this
    // through the same acceleration, oar response and collision tests as A/D.
    internal float RecordedAxis => !started ? -.2f :
        Mathf.Clamp((Course(time+.24f)/Span-offset)*5.2f,-1,1);
    public string Caption { get; private set; } = "다몬  |  첫 물길은 왼쪽입니다. 키를 잡으세요!";

    const float Duration = 30f, Speed = 12f, Span = 16f;
    // The same seven passages as the hand-drawn chart. Widths are half gaps.
    static readonly float[] Centers = { -.41f, .35f, -.16f, .44f, -.43f, .02f, .42f };
    static readonly float[] Gaps = { .395f, .38f, .35f, .35f, .335f, .31f, .31f };
    readonly Transform root, ship, swells, pilot, surge;
    Material waterSurface;
    static readonly int LeadBoat=Shader.PropertyToID("_LeadBoat"),RowBoat=Shader.PropertyToID("_RowBoat");
    static readonly int Stroke=Shader.PropertyToID("_Stroke");
    static readonly int PortAft=Shader.PropertyToID("_PortAft"),PortFore=Shader.PropertyToID("_PortFore");
    static readonly int StarAft=Shader.PropertyToID("_StarAft"),StarFore=Shader.PropertyToID("_StarFore");
    readonly Transform[,] oars = new Transform[2,4];
    readonly float[] recovery = new float[2];
    bool hasWake;
    GalleyRowers rowers;
    Transform tiller;
    Crew captain;
    IEnumerator<int> assembly;
    static Vector3 Handle(int side)=>V(side*.328f,.59f,.255f);
    float time, clock, offset, velocity, helpAt = -10f;
    float heave, bank, bow, yaw, stroke, impactSide, impactX, impactZ;
    int rescued = -1;
    bool started;
    string helpLine;

    internal ChannelRun(Transform parent,Material captainFinish)
    {
        root = Group(parent, "Strait");
        // Keep every wave in the offshore region of Coast/Tide. The original
        // shore is disabled by Prologue while this stage and its sun are active.
        root.localPosition = V(0, 0, 128);
        ship = Group(root, "Ithacan galley");
        swells = Group(root, "Open water");
        pilot = Group(root, "Escort cutter");
        surge = Group(root, "Reef spray");
        assembly=Build(captainFinish);
    }

    // Consume one mesh group at a time while a still is on screen. A
    // player who loads directly into the strait may skip the stills.
    internal bool Prepare()
    {
        if(assembly==null)return true;
        if(assembly.MoveNext())return false;
        assembly.Dispose();
        assembly=null;
        return true;
    }

    IEnumerator<int> Build(Material captainFinish)
    {
        var art = new Geometry(root);
        yield return 0;
        foreach(int section in art.Sea(root,swells))yield return section;
        waterSurface=swells.GetComponent<MeshRenderer>().sharedMaterial;
        hasWake=waterSurface.HasProperty(RowBoat);
        if(hasWake)
        {
            var reefs=new Vector4[Centers.Length];
            for(int i=0;i<reefs.Length;i++)
                reefs[i]=new Vector4(Centers[i]*Span,root.position.z+4*(i+1)*Speed,Gaps[i]*Span,0);
            waterSurface.SetVectorArray("_Passages",reefs);
        }
        tiller=Group(ship,"Steering sweep");
        tiller.localPosition=V(0,1.137f,-2.53f);
        yield return 0;
        art.Galley(ship,oars,tiller);
        yield return 0;
        var owner=root.GetComponent<BeachMotion>();
        rowers=new GalleyRowers(ship,oars,owner);
        yield return 0;
        captain=new Crew(ship,true,null);
        captain.StowWeapons(owner);
        if(captainFinish)captain.Root.GetComponent<SkinnedMeshRenderer>().sharedMaterial=captainFinish;
        captain.Root.localPosition=V(0,.877f,-2.622f);
        captain.Root.localScale=Vector3.one*.877f;
        yield return 0;
        art.Escort(pilot);
        art.Splash(surge);
        surge.gameObject.SetActive(false);
    }

    public void Reset()
    {
        time = clock = offset = velocity = 0;
        heave = bank = bow = yaw = stroke = 0;
        recovery[0]=recovery[1]=0;
        Helps = 0;
        aided = 0;
        helpAt = -10f;
        rescued = -1;
        started = false;
        helpLine = null;
        Caption = "다몬  |  첫 물길은 왼쪽입니다. 키를 잡으세요!";
    }

    static Transform Group(Transform parent, string name)
    {
        var child = new GameObject(name).transform;
        child.SetParent(parent, false);
        return child;
    }

    static Vector3 V(float x, float y, float z) => new Vector3(x, y, z);
    static float Width(int i, float seconds) => Gaps[i] + .463f * seconds * seconds;

    void Advance(float dt, float axis)
    {
        axis = float.IsNaN(axis) ? 0f : Mathf.Clamp(axis, -1f, 1f);
        clock += dt;
        if (Mathf.Abs(axis) > .07f) started = true;
        if (started)
        {
            // Keep the leading edge of an island solid even when a frame takes a long time.
            float left = Mathf.Min(dt, Duration);
            while (left > 0 && time < Duration)
            {
                float step = Mathf.Min(left, 1f / 60f);
                left -= step;
                time = Mathf.Min(Duration, time + step);
                if (Duration - time < .0005f) time = Duration;
                velocity = Mathf.Lerp(velocity, axis * .86f, 1f - Mathf.Exp(-9f * step));
                offset = Mathf.Clamp(offset + velocity * step, -.924f, .924f);
                int i = Mathf.Clamp(Mathf.RoundToInt(time / 4f) - 1, 0, Centers.Length - 1);
                float d = time - 4f * (i + 1);
                if (Mathf.Abs(d) > 1.65f) continue;
                float free = Width(i, d) - .07f;
                float dx = Centers[i] - offset;
                if (rescued != i && Mathf.Abs(dx) > free)
                {
                    rescued = i;
                    Helps++;
                    aided |= 1 << i;
                    helpAt = time;
                    impactSide = dx > 0 ? -1 : 1;
                    impactX = offset * Span + impactSide;
                    impactZ = time * Speed + 1.3f;
                    helpLine = dx > 0 ? "다몬  |  왼편에 암초! 제가 노로 밀어냅니다!" :
                                        "다몬  |  오른편에 암초! 제가 노로 밀어냅니다!";
                }
                if (rescued != i) continue;
                if (time - helpAt < .73f)
                {
                    velocity = Mathf.Clamp(dx * 5f, -1f, 1f);
                    offset += dx * (1f - Mathf.Exp(-step * 6.5f));
                }
                offset = Mathf.Clamp(offset, Centers[i] - free, Centers[i] + free);
            }
            Caption = Guidance();
        }
    }

    // Same surface equation as the GPU offshore displacement. Sample four
    // points, then filter the result to keep the hull from following ripples.
    static float Surface(float x, float z, float t)
    {
        return .126f*Mathf.Sin(.87f*x+.24f*z-1.65f*t)
             + .098f*Mathf.Sin(.39f*x-.95f*z-1.37f*t)
             + .051f*Mathf.Sin(1.3f*x+1.67f*z-2.28f*t);
    }

    static float Course(float t)
    {
        int i = Mathf.FloorToInt(t*.25f);
        float a = i>0 ? Centers[Mathf.Min(i-1, Centers.Length-1)] : 0;
        float b = i<Centers.Length ? Centers[i] : Centers[Centers.Length-1];
        return Span*Mathf.Lerp(a,b,.5f-.5f*Mathf.Cos((t*.25f-i)*Mathf.PI));
    }

    // Visual clearance only. Measure the fully extended sweep, not the
    // lifted blade, or the crew would lower it again as soon as it cleared.
    // For each bank project the fore/aft span onto the same parabola as
    // Geometry.BankX, both now and a fraction of a stroke ahead.
    const float OarLead=.21f;
    float ClearOars(int n,int gate,float x,float sinYaw,float cosYaw,float dt)
    {
        const float reach=3.58f, length=2.84f;
        float side=n*2-1;
        float when=time-4*(gate+1)-side*reach*sinYaw/Speed;
        float halfTime=length*cosYaw/Speed;
        float now=Width(gate,Mathf.Max(0,Mathf.Abs(when)-halfTime))*Span;
        float ahead=Width(gate,Mathf.Max(0,Mathf.Abs(when+OarLead)-halfTime))*Span;
        float bankGap=Mathf.Min(now,ahead-side*velocity*Span*OarLead)-side*(x-Centers[gate]*Span);
        float sweep=reach*cosYaw+length*Mathf.Abs(sinYaw);
        float demand=Mathf.Clamp01((sweep+.46f-bankGap)/1.78f);
        // Lift promptly, then let the opposite bank carry the rhythm while
        // the recovering hands ease back into the current stroke.
        float prior=recovery[n];
        float u=Mathf.MoveTowards(prior,demand,dt*(demand>prior ? 6.2f : 3.4f));
        recovery[n]=u;
        return u*u*(3-2*u);
    }

    void Row(int n,int j,float drive,float rise,float force,float brace,float lift)
    {
        float side=2*n-1;
        // Sweep towards the bow before depressing the handle past the knees.
        float sweep=Mathf.Lerp(18*drive*force-5,-38f+1.6f*drive,brace*(1.34f-.34f*brace));
        float pitch=Mathf.Lerp(7.3f*rise*force+1.3f,lift+.95f*rise,brace);
        rowers.Pose(n,j,Quaternion.Euler(0,side*sweep,side*pitch),brace);
    }

    public bool Tick(float dt, float axis, Camera cam,bool dynamicView=true)
    {
        while(!Prepare()){}
        if (!(dt >= 0f) || float.IsInfinity(dt)) dt = 0f;
        Advance(dt,axis);
        float z = time * Speed, x = offset * Span;
        float age = time-helpAt;
        float push = Mathf.Clamp01(1-age/.75f);
        float spray = Mathf.Clamp01(age/.62f);
        bool show = spray<1;
        if(surge.gameObject.activeSelf!=show) surge.gameObject.SetActive(show);
        if(show)
        {
            surge.localPosition=V(impactX-impactSide*spray,.12f+1.35f*Mathf.Sin(spray*Mathf.PI),impactZ+spray*2);
            surge.localScale=V(.25f+spray, 1-spray*.92f, .38f+1.3f*spray);
        }
        float waterTime=Time.time;
        Vector3 world=root.TransformPoint(V(x,0,z));
        float fore=Surface(world.x,world.z+1.75f,waterTime);
        float aft=Surface(world.x,world.z-1.75f,waterTime);
        float port=Surface(world.x-.91f,world.z,waterTime);
        float starboard=Surface(world.x+.91f,world.z,waterTime);
        float blend=1-Mathf.Exp(-7f*dt);
        heave=Mathf.Lerp(heave,(fore+aft+port+starboard)*.25f,blend);
        bank=Mathf.Lerp(bank,(starboard-port)*14-velocity*6,blend);
        bow=Mathf.Lerp(bow,(aft-fore)*13,blend);
        yaw=Mathf.Lerp(yaw,velocity*36,blend);
        float roll=bank+impactSide*push*8;
        ship.SetLocalPositionAndRotation(V(x,heave+.045f+push*.09f,z),Quaternion.Euler(bow-1-push*3,yaw,roll));
        float helm=Mathf.Clamp(yaw/30f+.28f*impactSide*push,-1,1);
        var tilt=Quaternion.Euler(-4*push,helm*16,-4.2f*helm);
        tiller.localRotation=tilt;
        // Both grips and the steering sweep are in the same deck space.
        var pivot=tiller.localPosition-captain.Root.localPosition;
        captain.Helm((pivot+tilt*Handle(-1))/.877f,(pivot+tilt*Handle(1))/.877f,helm,bank,push,clock);
        stroke+=dt*((started?4.7f:1.3f)+push*5.3f);
        float sinYaw=Mathf.Sin(yaw*Mathf.Deg2Rad),cosYaw=Mathf.Cos(yaw*Mathf.Deg2Rad);
        int reef=Mathf.Clamp(Mathf.RoundToInt((time+.5f*OarLead)*.25f)-1,0,Centers.Length-1);
        float portBrace=ClearOars(0,reef,x,sinYaw,cosYaw,dt);
        float starBrace=ClearOars(1,reef,x,sinYaw,cosYaw,dt);
        float portLift=Mathf.Clamp(32f+roll*1.1f,23f,35.5f);
        float starLift=Mathf.Clamp(32f-roll*1.1f,23f,35.5f);
        float effort=started?1f:.17f;
        float portForce=effort*(1+velocity*.41f),starForce=effort*(1-velocity*.41f);
        for(int j=0;j<4;j++)
        {
            float beat=stroke+.066f*j;
            float drive=Mathf.Sin(beat),rise=Mathf.Cos(beat);
            Row(0,j,drive,rise,portForce,portBrace,portLift);
            Row(1,j,drive,rise,starForce,starBrace,starLift);
        }
        swells.localPosition = V(0,0,Mathf.Floor(z*2)*.5f);
        // The lead boat uses the exact seven channel centres. Its turn tells
        // the player where the pass opens before the steering hint changes.
        float lead=time+1.74f;
        float sx=Course(lead), sz=lead*Speed;
        var pilotPoint=root.TransformPoint(V(sx,0,sz));
        float heading=Mathf.Atan2(Course(lead+.08f)-Course(lead-.08f),.16f*Speed)*Mathf.Rad2Deg;
        pilot.localPosition=V(sx,.055f+Surface(pilotPoint.x,pilotPoint.z,waterTime)*.47f,sz);
        pilot.localRotation=Quaternion.Euler(1.7f*Mathf.Sin(clock*2),heading,2.5f*Mathf.Sin(clock*1.8f)-heading*.12f);
        if(hasWake)
        {
            waterSurface.SetVector(RowBoat,new Vector4(world.x,world.z,sinYaw,started?1+push*.3f:.12f));
            waterSurface.SetVector(LeadBoat,new Vector4(pilotPoint.x,pilotPoint.z,Mathf.Sin(heading*Mathf.Deg2Rad),started?.77f:.10f));
            waterSurface.SetVector(Stroke,new Vector4(stroke,velocity,push*impactSide,started?1f:.12f));
            // The shader measures submersion from the animated world tips.
            waterSurface.SetVector(PortAft,oars[0,0].TransformPoint(V(-2.31f,-.804f,0)));
            waterSurface.SetVector(PortFore,oars[0,3].TransformPoint(V(-2.31f,-.804f,0)));
            waterSurface.SetVector(StarAft,oars[1,0].TransformPoint(V(2.31f,-.804f,0)));
            waterSurface.SetVector(StarFore,oars[1,3].TransformPoint(V(2.31f,-.804f,0)));
        }
        if (cam != null)
        {
            // Lower the chase view to expose the horizon. Keep the camera inside
            // the pass behind the stern even when the player cuts sharply across it.
            float cameraZ=z-13.75f;
            int gate=Mathf.Clamp(Mathf.RoundToInt(cameraZ/(4*Speed))-1,0,Centers.Length-1);
            float halfGap=Width(gate,cameraZ/Speed-4*(gate+1))*Span-1.12f;
            float centre=Centers[gate]*Span;
            float cameraX=Mathf.Clamp(x*.87f,centre-halfGap,centre+halfGap);
            float bearing=Mathf.Atan2(x-cameraX,13.75f)*Mathf.Rad2Deg;
            float leadAngle=Mathf.Atan2(Course(time+1.5f)-cameraX,13.75f+1.5f*Speed)*Mathf.Rad2Deg;
            cam.fieldOfView=52f+(dynamicView?push*1.45f:0);
            cam.transform.position=root.TransformPoint(V(cameraX,6.95f+(dynamicView?.22f*heave+.13f*push:0),cameraZ));
            cam.transform.rotation=root.rotation*Quaternion.Euler(15.85f+(dynamicView?.09f*bow:0),
                Mathf.Lerp(bearing,leadAngle,.28f),dynamicView?.085f*bank:0);
        }
        return time >= Duration;
    }

#if UNITY_EDITOR
    // The editor's batch validation runs the real simulation without building
    // game objects, importing assets or modifying the currently open scene.
    ChannelRun() { }
    public static void VerifyCourse()
    {
        var run=new ChannelRun();
        run.Advance(6,0);
        if(run.Progress!=0) throw new System.InvalidOperationException("Ship departed without input.");
        run.Advance(.25f,1);
        run.Advance(30,0);
        if(run.Progress!=1 || run.Helps<1 || run.Helps>Centers.Length)
            throw new System.InvalidOperationException("Reef recovery did not complete the passage.");
        int assisted=0;
        for(int i=0;i<run.Passed;i++)if(run.Assisted(i))assisted++;
        if(assisted!=run.Helps || run.Passed!=run.GateCount)
            throw new System.InvalidOperationException("Incorrect passage tally.");
        if(run.Caption!=OpenSeaLine)
            throw new System.InvalidOperationException("Missing open sea guidance after reef recovery.");
        foreach(int hz in new[]{24,30,60,120})
        {
            run.Reset();
            if(run.Passed!=0 || run.aided!=0) throw new System.InvalidOperationException("Retry retained passage tally.");
            for(int i=0;i<hz*31 && run.Progress<1;i++)
            {
                float goal=Course(run.time+.17f)/Span;
                run.Advance(1f/hz,i==0 ? -.2f : Mathf.Clamp((goal-run.offset)*6,-1,1));
            }
            if(run.Progress!=1 || run.Helps!=0)
                throw new System.InvalidOperationException("Clear passage failed at "+hz+" Hz.");
            run.Reset();
            for(int i=0;i<hz*31 && run.Progress<1;i++)run.Advance(1f/hz,run.RecordedAxis);
            if(run.Passed!=run.GateCount || run.Helps!=0)
                throw new System.InvalidOperationException("Recorded passage failed at "+hz+" Hz.");
            // A player who releases at the first safe indication should
            // stay on course. Test discrete left, neutral and right only.
            run.Reset();
            int signalled=0;
            bool sawFinalPassage=false, sawOpenSea=false;
            for(int i=0;i<hz*31 && run.Progress<1;i++)
            {
                int gate=run.PilotGate;
                if(gate<run.GateCount && run.Aligned)signalled=gate+1;
                bool coast=gate<signalled || gate==run.GateCount;
                if(gate<signalled && !run.Aligned)
                    throw new System.InvalidOperationException("Drift after release at "+hz+" Hz, gate "+gate);
                run.Advance(1f/hz,coast ? 0 : Mathf.Sign(run.Target-run.Track));
                bool clear=run.Passed==run.GateCount;
                bool crossing=run.PilotGate>=run.GateCount && !clear;
                if((run.Caption==OpenSeaLine)!=clear || (run.Caption==FinalPassageLine)!=crossing)
                    throw new System.InvalidOperationException("Incorrect final guidance at "+hz+" Hz, t="+run.time);
                sawFinalPassage|=crossing;
                sawOpenSea|=clear;
            }
            if(!sawFinalPassage || !sawOpenSea)
                throw new System.InvalidOperationException("Missing final guidance transition at "+hz+" Hz.");
            if(run.Helps!=0 || run.Passed!=7 || signalled!=7)
                throw new System.InvalidOperationException("Steering guide failed at "+hz+" Hz.");
        }
    }
#endif

    const string FinalPassageLine="다몬  |  마지막 물길입니다. 이대로 곧장!";
    const string OpenSeaLine="다몬  |  암초를 벗어났습니다. 이제 큰바다로!";

    string Guidance()
    {
        // The steering target ends before the stern clears the last reef.
        // Give recovery notices priority until the passage tally closes.
        if (Passed == GateCount) return OpenSeaLine;
        if (time - helpAt < 1.35f) return helpLine;
        if (PilotGate >= Centers.Length) return FinalPassageLine;
        if (Aligned) return "다몬  |  물길에 들었습니다. 이대로 곧장!";
        return Target < Track ? "다몬  |  왼쪽으로! 두 불빛 사이입니다." :
                           "다몬  |  오른쪽으로! 두 불빛 사이입니다.";
    }

    sealed class Geometry
    {
        const int Shale = 0, Rock = 1, Clay = 2, Hull = 3, Teak = 4, Red = 5, Gold = 6;
        const int Linen = 7, Damon = 8, Blue = 9, Teal = 10, Foam = 11, Skin = 12;
        static readonly int[] Colors = {
            0x27303a, 0x404e5c, 0x86755e, 0x2e2420, 0x735342, 0x68261e, 0xb88046,
            0xb4a181, 0x285762, 0x173e56, 0x397686, 0xb5d7d5, 0x995b42
        };
        readonly List<Vector3>[] points = new List<Vector3>[Colors.Length];
        readonly Material[] materials = new Material[Colors.Length];
        readonly System.Random random = new System.Random(832);
        float R(float a, float b) => Mathf.Lerp(a, b, (float)random.NextDouble());

        readonly BeachMotion owner;
        readonly Texture field;
        readonly List<Vector3> sparks=new List<Vector3>();
        readonly List<Vector4> parameters=new List<Vector4>();
        readonly List<int> cards=new List<int>();

        public Geometry(Transform stage)
        {
            owner=stage.gameObject.AddComponent<BeachMotion>();
            // Reuse the beach noise field even though that stage is inactive.
            field=null;
            foreach(var renderer in stage.root.GetComponentsInChildren<MeshRenderer>(true))
            {
                Material m=renderer.sharedMaterial;
                if(m!=null && m.HasProperty("_Field")) field=m.GetTexture("_Field");
                if(field!=null) break;
            }
            if(field==null) field=owner.Keep(BeachGrain.Generate());
            var water=Resources.Load<Shader>("Passage/Strait") ?? Resources.Load<Shader>("Coast/Tide");
            var cedar=Resources.Load<Shader>("Passage/Cedar");
            var weathered=Resources.Load<Shader>("Coast/Weathered");
            var cliff=Resources.Load<Texture2D>("Coast/Cliff");
            var lit = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var flat = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color") ?? lit;
            for (int i = 0; i < Colors.Length; i++)
            {
                points[i] = new List<Vector3>();
                int c = Colors[i];
                var shader = i < Blue ? lit : flat;
                if(i==Blue && water!=null && water.isSupported) shader=water;
                if(i<=Clay && weathered!=null && weathered.isSupported) shader=weathered;
                if(((i>=Hull && i<Blue) || i==Skin) && cedar!=null && cedar.isSupported) shader=cedar;
                var m = owner.Keep(new Material(shader) { name = "Strait " + i });
                var color = new Color32((byte)(c >> 16), (byte)(c >> 8), (byte)c, 255);
                if(m.HasProperty("_BaseColor")) m.SetColor("_BaseColor",color);
                else if(m.HasProperty("_Color")) m.color=color;
                if(m.HasProperty("_Field")) m.SetTexture("_Field",field);
                if(m.HasProperty("_Finish"))
                {
                    m.SetVector("_Finish",new Vector4(.77f,0,i<=Clay?1:i,.38f));
                    if(cliff!=null) { m.SetTexture("_CoastPhoto",cliff); m.SetFloat("_CoastDetail",1); }
                }
                if (m.HasProperty("_Smoothness")) m.SetFloat("_Smoothness", i == Gold ? .46f : .12f);
                if (i==Gold && m.HasProperty("_Metallic")) m.SetFloat("_Metallic",.45f);
                materials[i] = m;
            }
        }

        void Bake(Transform parent)
        {
            for (int i = 0; i < points.Length; i++)
            {
                var verts = points[i];
                if (verts.Count == 0) continue;
                var obj = Group(parent, materials[i].name).gameObject;
                var mesh = owner.Keep(new Mesh { name = obj.name });
                var indices = new int[verts.Count];
                for (int j = 0; j < indices.Length; j++) indices[j] = j;
                if(verts.Count>65535) mesh.indexFormat=IndexFormat.UInt32;
                // Share normals within a single rock, retaining hard edges on planks.
                if(i<=Clay)
                {
                    var weld=new Dictionary<Vector3,int>();
                    var unique=new List<Vector3>();
                    for(int j=0;j<verts.Count;j++)
                    {
                        if(!weld.TryGetValue(verts[j],out int id))
                        {
                            id=unique.Count;
                            unique.Add(verts[j]);
                            weld[verts[j]]=id;
                        }
                        indices[j]=id;
                    }
                    mesh.SetVertices(unique);
                }
                else mesh.SetVertices(verts);
                mesh.SetTriangles(indices, 0);
                mesh.RecalculateNormals();
                mesh.UploadMeshData(true);
                obj.AddComponent<MeshFilter>().sharedMesh = mesh;
                var renderer = obj.AddComponent<MeshRenderer>();
                renderer.sharedMaterial = materials[i];
                if (i >= Blue) renderer.shadowCastingMode = ShadowCastingMode.Off;
                verts.Clear();
            }
        }

        void Tri(int i, Vector3 a, Vector3 b, Vector3 c)
        {
            points[i].Add(a); points[i].Add(b); points[i].Add(c);
        }

        void Quad(int i, Vector3 a, Vector3 b, Vector3 c, Vector3 d)
        {
            Tri(i, a, b, c); Tri(i, a, c, d);
        }

        void Bar(int i, Vector3 a, Vector3 b, float r, float end, int sides = 5,bool cap=true)
        {
            var q = Quaternion.FromToRotation(Vector3.up, b - a);
            var last = q * Vector3.right;
            for (int j = 1; j <= sides; j++)
            {
                float angle = j * Mathf.PI * 2 / sides;
                var next = q * V(Mathf.Cos(angle), 0, Mathf.Sin(angle));
                var p = a + last * r;
                var t = a + next * r;
                if (end > 0)
                {
                    Quad(i, p, b + last * end, b + next * end, t);
                    if(cap)Tri(i, b, b + next * end, b + last * end);
                }
                else Tri(i, p, b, t);
                if(cap)Tri(i, a, p, t);
                last = next;
            }
        }

        public IEnumerable<int> Sea(Transform parent, Transform swell)
        {
            // One indexed, camera-relative grid. The shader samples world
            // coordinates so its small discrete translations do not move waves.
            const int columns=129, rows=157;
            var vertices=new Vector3[columns*rows];
            var indices=new int[(columns-1)*(rows-1)*6];
            int ix=0;
            for(int j=0;j<rows;j++)
            for(int k=0;k<columns;k++)
            {
                int n=j*columns+k;
                float dx=k-columns/2;
                float x=dx*.5f+Mathf.Sign(dx)*Mathf.Pow(Mathf.Max(0,Mathf.Abs(dx)-48),2)*.58f;
                float z=j*.5f-18+Mathf.Pow(Mathf.Max(0,j-112),2)*.0625f;
                vertices[n]=V(x,0,z);
                if(j==0 || k==0) continue;
                indices[ix++]=n-columns-1; indices[ix++]=n-1; indices[ix++]=n;
                indices[ix++]=n-columns-1; indices[ix++]=n; indices[ix++]=n-columns;
            }
            var mesh=owner.Keep(new Mesh { name="Strait | offshore grid", vertices=vertices, triangles=indices });
            mesh.UploadMeshData(true);
            swell.gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var sea=swell.gameObject.AddComponent<MeshRenderer>();
            sea.sharedMaterial=materials[Blue];
            sea.shadowCastingMode=ShadowCastingMode.Off;
            sea.receiveShadows=false;
            yield return 0;
            // Seven pairs, carried by the rock materials only. The shader shades
            // the nearest basket with the existing direct light calculation.
            var beacons=new Vector4[Centers.Length];
            for(int i=0;i<Centers.Length;i++)
            {
                var origin=parent.TransformPoint(V(Centers[i]*Span,BeaconRim+.38f,4*(i+1)*Speed));
                float reach=Gaps[i]*Span+BeaconInset;
                beacons[i]=new Vector4(origin.x-reach,origin.x+reach,origin.y,origin.z);
            }
            var cloudBank=Resources.Load<Texture2D>("TroySky");
            for(int i=Shale;i<=Clay;i++)
            {
                var rock=materials[i];
                if(!rock.HasProperty("_StraitInfo"))continue;
                if(cloudBank && rock.HasProperty("_PassageSky"))rock.SetTexture("_PassageSky",cloudBank);
                rock.SetVector("_StraitInfo",new Vector4(1/(4*Speed),i,0,0));
                rock.SetVectorArray("_ChannelLights",beacons);
            }
            // Divide the route into stretches so the frustum can drop whole
            // stretches after they pass behind the camera. No per-rock objects.
            for(int first=0;first<Centers.Length;first+=3)
            {
                int last=Mathf.Min(first+3,Centers.Length);
                float start=first==0 ? -20 : (first+.5f)*4*Speed;
                float end=last==Centers.Length ? Duration*Speed+117 : (last+.5f)*4*Speed;
                for(int side=-1;side<=1;side+=2)
                {
                    // Staggered coastal spurs. Leave low gaps in the near range
                    // so distant blue ridges and open sky appear between them.
                    for(float z=start;z<end;z+=R(9,18))
                    {
                        float ridge=.5f+.5f*Mathf.Sin(.073f*z+side*1.71f);
                        float width=R(7,15);
                        float setback=R(25,34)+width;
                        var foot=V(side*setback,-.54f,z);
                        Crag(Shale,foot,width,R(2.3f,5.6f)+ridge*R(4.5f,9.2f),R(10,20),13);
                        if(ridge>.52f)
                            Crag(Rock,foot+V(side*4,0,R(-7,7)),width*.66f,R(7,15),R(5,11),11);
                    }
                    for(float z=start;z<end;z+=R(22,37))
                    {
                        float height=R(9,20)+5.7f*Mathf.Sin(.043f*z-1.1f*side);
                        Crag(Shale,V(side*R(53,69),-1,z),R(14,22),height,R(19,31),15);
                    }
                    yield return first;
                    for(int i=first;i<last;i++)Reef(i,side);
                    yield return first;
                }
                Bake(parent);
                yield return first;
            }
            Beacons(parent);
        }

        const float BeaconInset=.55f, BeaconRim=2.52f;

        // Retain the exact parabolic silhouette used by steering and whitewater.
        // Convexity keeps triangle edges between samples outside the open channel.
        static float BankX(int gate,int side,float z)
        {
            float dt=z/Speed-4*(gate+1);
            return (Centers[gate]+side*Width(gate,dt))*Span;
        }

        // The cliffs are longitudinal headlands, with a wave-cut bench, a steep
        // scarp and a second, offset watershed. None converge at a central apex.
        // Keep the original scenery random stream so the fleet and fires don't move.
        void Crag(int mat,Vector3 p,float x,float height,float depth,int n,int gate=-1,int side=0)
        {
            float phase=R(0,6.28f), shear=R(-.23f,.23f), dip=R(-.19f,.19f);
            float crown=R(.16f,.49f), step=R(.055f,.14f);
            if(gate<0)side=p.x<0?-1:1;
            float anchor=gate<0?0:BankX(gate,side,p.z);
            Vector3 Place(float dx,float y,float dz)
            {
                float wx=p.x+dx*x;
                float wz=p.z+dz*depth;
                float wy=p.y+y;
                if(gate>=0)
                {
                    float shore=BankX(gate,side,wz);
                    wx+=(shore-anchor)*Mathf.Clamp01(1.02f-.19f*x);
                    float inset=side*(wx-shore);
                    // Sculpt the submerged tips to the shelf instead of letting
                    // a corner project into the safe water on a tight bend.
                    inset=.035f+.5f*(inset+Mathf.Sqrt(inset*inset+.13f));
                    wx=shore+side*inset;
                    float dzGate=Mathf.Abs(wz-(gate+1)*4*Speed);
                    float clear=.48f+.43f*inset+Mathf.Min(.66f,dzGate*.074f);
                    // Round the clearance cap so neighbouring crests don't all
                    // reproduce the exact same sloping plane above the fairway.
                    float extra=Mathf.Max(0,wy-.72f*clear);
                    wy-=extra*extra/(extra+.28f*clear);
                }
                return V(wx,wy,wz);
            }

            if(gate<0 || mat==Clay)
            {
                // Paired stations share a fault throw. Narrow, offset gullies
                // cross the toe, while a different ridge line rises behind it.
                const int bands=9;
                var a=new Vector3[bands];
                var b=new Vector3[bands];
                float fault=0;
                float summit=.6f*Mathf.Cos(phase);
                float scarp=gate>=0 ? .93f : n==15 ? .84f : .95f;
                float tilt=.12f+shear;
                for(int j=0;j<2*n;j++)
                {
                    // Eleven draws per pair, as in the old six-ring rocks.
                    if((j&1)==0)fault=R(-.12f,.105f);
                    float u=(2*j+R(-.38f,.38f))/(2*n-1)-1;
                    float toe=R(-.066f,.067f), ledge=R(-.056f,.057f);
                    float crest=R(-.063f,.061f), spur=R(-.084f,.091f);
                    float end=Mathf.Clamp01((1-Mathf.Abs(u))*(3.05f+dip*4));
                    if(j==0 || j==2*n-1)end=0;
                    float rift=Mathf.Abs(Mathf.Sin(5.3f*u+phase+.49f*Mathf.Sin(9.7f*u)));
                    float notch=Mathf.Max(0,1-4.7f*rift);
                    float face=Mathf.Max(.37f,.77f+.21f*Mathf.Sin(4.1f*u+phase)+.105f*Mathf.Cos(12.5f*u-phase)
                               +.07f*Mathf.Sin(21.3f*u+phase)+fault-.18f*notch);
                    float mass=1.17f-.39f*Mathf.Abs(u-summit)+.16f*Mathf.Cos(7.4f*u-phase);
                    float rise=height*scarp*end;
                    float foot=-1.26f*(1-end);
                    float back=foot+rise*(mass+.07f*Mathf.Sin(16.4f*u+phase)+spur);
                    float high=foot+rise*(face+crest);
                    float shelf=foot+rise*Mathf.Clamp(face*(.23f+.53f*crown+dip*u)+ledge,.08f,face-.19f);
                    float jut=.16f*Mathf.Cos(5.8f*u+phase)+.25f*notch+fault;
                    float baseX=-.88f+jut;
                    float brow=baseX+.36f+tilt+.093f*rift;
                    // Oblique joints displace the ridge relative to the foot
                    // without changing the submerged ends of the section.
                    float offset=.27f*shear*end;
                    b[0]=Place(side*(baseX-.36f+toe),-1.65f,u-offset);
                    b[1]=Place(side*(baseX-.12f+toe),Mathf.Lerp(foot,shelf,.39f),u-offset);
                    b[2]=Place(side*(baseX+.08f),shelf-.055f*rise,u-offset*.53f);
                    b[3]=Place(side*(baseX+.09f-step*.64f),shelf,u-offset*.53f);
                    b[4]=Place(side*(baseX+.21f+ledge),shelf+rise*.036f,u-offset*.39f);
                    b[5]=Place(side*brow,high-rise*.063f,u);
                    b[6]=Place(side*(brow+.055f),high,u);
                    b[7]=Place(side*(.38f+.24f*rift+fault),back,u+offset);
                    b[8]=Place(side*(1.29f+spur),-1.45f,u+offset);
                    if(j>0)for(int k=0;k<bands-1;k++)
                    {
                        if(side>0)Quad(mat,a[k],b[k],b[k+1],a[k+1]);
                        else Quad(mat,a[k+1],b[k+1],b[k],a[k]);
                    }
                    var swap=a;a=b;b=swap;
                }
                return;
            }

            // At the water's edge: broken slabs with two joint directions and
            // a tilted plane across the entire cap. A short bevel preserves
            // sharp, chipped edges after vertex normals are shared in Bake.
            int layers=n>=10?6:n>=7?4:3;
            float angleStep=2*Mathf.PI/n;
            float grain=.32f*Mathf.Sin(.26f*p.z)+.82f*shear;
            float cs=Mathf.Cos(grain), sn=Mathf.Sin(grain);
            float slopeX=.17f*side+.48f*dip, slopeZ=.105f+shear;
            float split=.37f+dip*.69f;
            float lid=.44f+.93f*crown;
            var ring=new Vector3[n];
            var next=new Vector3[n];
            var cap=Place(shear,height,dip);
            for(int k=0;k<layers;k++)
            {
                bool top=k==layers-1, lip=k==layers-2;
                float t=k==0 ? 0 : top ? 1 : lip ? .88f : k==1 ? .19f : k==2 ? split : split+.09f;
                float width=Mathf.Lerp(1,lid,t);
                if(lip)width+=step;
                if(k==2 && layers==6)width+=step*.53f;
                if(k==3 && layers==6)width-=step;
                for(int j=0;j<n;j++)
                {
                    float angle=phase+angleStep*j;
                    float c=Mathf.Cos(angle),s=Mathf.Sin(angle);
                    float joint=Mathf.Max(Mathf.Abs(c+.18f*s),Mathf.Abs(s-.09f*c));
                    float fault=1+.09f*Mathf.Sin(3*angle+phase)+.073f*Mathf.Cos(5*angle-dip);
                    float w=width*(fault+R(-.046f,.046f))/(.19f+.81f*joint);
                    float dx=(cs*c-sn*s)*w, dz=(sn*c+cs*s)*w;
                    float y=k==0?-1f:height*(t+dx*slopeX+dz*slopeZ+R(-.041f,.041f));
                    if(k>0)y=Mathf.Max(y,ring[j].y-p.y+.022f*height);
                    next[j]=Place(dx+t*shear,y,dz+t*dip);
                }
                if(k>0)for(int j=0;j<n;j++)
                {
                    int j2=(j+1)%n;
                    Quad(mat,ring[j],next[j],next[j2],ring[j2]);
                    if(top)Tri(mat,next[j],cap,next[j2]);
                }
                var swap=ring;ring=next;next=swap;
            }
        }

        void Ember(Vector3 p,float radius,float seed)
        {
            int start=sparks.Count;
            for(int i=0;i<4;i++)
            {
                sparks.Add(p);
                parameters.Add(new Vector4(i==0||i==3?0:1,i<2?0:1,radius,seed));
            }
            cards.Add(start);cards.Add(start+1);cards.Add(start+2);
            cards.Add(start);cards.Add(start+2);cards.Add(start+3);
        }

        void Beacons(Transform parent)
        {
            var fx=Resources.Load<Shader>("Coast/FireAndAsh");
            if(fx==null)return;
            var obj=Group(parent,"Wind • signal fires").gameObject;
            var mesh=owner.Keep(new Mesh());
            mesh.SetVertices(sparks);
            mesh.SetUVs(0,parameters);
            mesh.SetTriangles(cards,0);
            var bounds=mesh.bounds;
            bounds.Expand(17);
            mesh.bounds=bounds;
            mesh.UploadMeshData(true);
            var mat=owner.Keep(new Material(fx));
            mat.SetTexture("_Field",field);
            obj.AddComponent<MeshFilter>().sharedMesh=mesh;
            var mr=obj.AddComponent<MeshRenderer>();
            mr.sharedMaterial=mat;
            mr.shadowCastingMode=ShadowCastingMode.Off;
        }

        // Split-off plates lie at the foot of the larger blocks. Extend each
        // through the water and use the same curved boundary as its parent.
        void Flake(int gate,int side,float z,float size,float lean)
        {
            float rise=.12f+.55f*size, run=size*(1.56f+lean*.6f);
            float baseX=.06f+.16f*(1+lean);
            Vector3 Tip(float x,float y,float along)
            {
                float wz=z+side*along*run;
                return V(BankX(gate,side,wz)+side*(baseX+x*size),y*rise,wz);
            }
            var a=Tip(.11f,.7f-.21f*lean,-.71f);
            var b=Tip(.24f,.78f+.18f*lean,.82f);
            var c=Tip(1.16f,1.11f,.47f);
            var d=Tip(.95f,.93f,-1.08f);
            var e=Tip(0,.49f-.2f*lean,-.82f);
            var f=Tip(.06f,.63f+.17f*lean,.89f);
            var g=Tip(1.39f,.82f,.61f);
            var h=Tip(1.09f,.61f,-1.15f);
            int mat=lean<-.18f?Rock:Shale;
            Quad(mat,a,b,c,d);
            void Edge(Vector3 u,Vector3 v,Vector3 lowerU,Vector3 lowerV)
            {
                Quad(mat,lowerU,lowerV,v,u);
                Quad(mat,V(lowerU.x,-.49f,lowerU.z),V(lowerV.x,-.49f,lowerV.z),lowerV,lowerU);
            }
            Edge(a,b,e,f); Edge(b,c,f,g); Edge(c,d,g,h); Edge(d,a,h,e);
        }

        // A cross-section from a flooded rock lip to the high bank. Varying
        // the grade between these samples breaks up broad horizontal shelves.
        static readonly float[] ShelfOffsets={0,.24f,.63f,1.25f,2.16f,3.71f,6.2f,9.5f};

        void Reef(int i, int side)
        {
            float z = 4f * (i + 1) * Speed;
            float phase=R(0,6.28f);
            int lanes=ShelfOffsets.Length+4;
            var previous=new Vector3[lanes];
            var sample=new Vector3[lanes];
            for(int j=-18;j<=18;j++)
            {
                float dz=j*1.1f;
                float edge=BankX(i,side,z+dz);
                float outer=Mathf.Max(15,43-side*edge);
                float taper=Mathf.Clamp01((19.8f-Mathf.Abs(dz))*.42f);
                float weathering=.64f+.31f*Mathf.Sin(phase+.48f*dz)+.17f*Mathf.Cos(.82f*dz);
                for(int k=0;k<lanes;k++)
                {
                    float inset=k<ShelfOffsets.Length ? ShelfOffsets[k]*R(.91f,1.09f)
                        : Mathf.Lerp(10.4f,outer,(k-ShelfOffsets.Length+1)*.25f);
                    float seam=phase+.74f*dz+inset*.39f+.37f*Mathf.Sin(.88f*dz);
                    float joint=Mathf.Abs(Mathf.Sin(seam));
                    float cleft=Mathf.Clamp01(1-3.1f*joint);
                    float erosion=.086f*Mathf.Sin(inset*2.7f+dz*.58f)+R(-.096f,.097f);
                    float ramp=.111f+weathering*.23f;
                    float bench=Mathf.Clamp01((inset-.57f+.43f*joint)*2.5f);
                    float elevation=Mathf.Min(3.8f,inset*ramp)+erosion+Mathf.Min(.73f,inset*.15f)*R(-.62f,.5f)
                        +.26f*bench+.17f*(joint-.52f)-cleft*Mathf.Min(.84f,.18f+.24f*inset);
                    float mantle=Mathf.Clamp01((lanes-1-k)*.63f);
                    float y=k==0?-.39f:Mathf.Lerp(-.73f,elevation,taper*mantle);
                    sample[k]=V(edge+side*inset,y,z+dz);
                }
                if(j>-18)for(int k=0;k<lanes-1;k++)
                {
                    if(side>0)Quad(Shale,previous[k],sample[k],sample[k+1],previous[k+1]);
                    else Quad(Shale,previous[k+1],sample[k+1],sample[k],previous[k]);
                }
                var swap=previous;previous=sample;sample=swap;
            }
            // Broken slabs and talus collect in clusters rather than a row of
            // equally spaced peaks. All points are constrained to the bank.
            for(float dz=-17;dz<18;dz+=R(2.13f,4.2f))
            {
                float wide=R(1.22f,3.5f);
                float edge=BankX(i,side,z+dz);
                var foot=V(edge+side*(wide+R(1.15f,3.1f)),0,z+dz);
                float h=R(1.49f,3.98f)*(.87f+.31f*Mathf.Sin(.52f*dz+phase));
                Crag(Rock,foot,wide,h,R(1.58f,3.29f),10,i,side);
                int chips=random.Next(2,6);
                for(int j=0;j<chips;j++)
                {
                    float size=R(.17f,.97f);
                    float wz=z+dz+R(-1.06f,1.19f);
                    float setback=R(.23f,1.69f)+size*.36f;
                    var piece=V(BankX(i,side,wz)+side*setback,-.07f,wz);
                    Crag(j%2==0?Rock:Shale,piece,size,R(.36f,.91f)*size+setback*.28f,
                        size*R(.73f,1.83f),6,i,side);
                    if(size>.36f)
                    {
                        float lean=Mathf.Sin(wz*13.81f+phase);
                        Flake(i,side,wz+lean*1.49f,size*(.42f+.16f*lean),lean);
                    }
                }
            }
            for(float dz=-13;dz<=14;dz+=R(4.9f,8.6f))
            {
                var spur=V(BankX(i,side,z+dz)+side*R(9,14),0,z+dz);
                Crag(Clay,spur,R(3.7f,6.3f),R(3.7f,7.9f),R(3.9f,7.3f),12,i,side);
            }
            var p = V(BankX(i,side,z)+side*BeaconInset,0,z);
            var basin=p+V(0,BeaconRim,0);
            for(int j=0;j<6;j++)
            {
                float a=j*1.0472f;
                var d=V(Mathf.Cos(a),0,Mathf.Sin(a));
                if(j%2==0)
                {
                    var foot=p+d*.54f-Vector3.up*.46f;
                    Bar(Hull,foot,basin+d*.17f,.095f,.078f,6);
                    var next=V(Mathf.Cos(a+2.0944f),0,Mathf.Sin(a+2.0944f));
                    Bar(Hull,p+d*.38f+Vector3.up*.78f,p+next*.33f+Vector3.up*1.24f,.045f,.045f);
                }
                Bar(Gold,basin+d*.35f,basin+d*.411f+V(0,.41f,0),.025f,.022f);
            }
            Bar(Hull,basin-V(0,.34f,0),basin,.18f,.41f,10);
            Bar(Gold,basin,basin+V(0,.084f,0),.41f,.41f,11);
            Ember(basin,.92f,1+R(.01f,.99f));
            Ember(basin,.93f,R(.01f,.99f));
            Ember(basin+V(.1f,0,.04f),.58f,R(.01f,.99f));
            for(int j=0;j<17;j++)Ember(basin,.86f,2+R(.01f,.99f));
        }

        void Cable(Vector3 a,Vector3 b,float slack,float diameter,int pigment=Hull)
        {
            var point=a;
            for(int k=1;k<=6;k++)
            {
                float t=k/6f;
                var end=Vector3.Lerp(a,b,t)-Vector3.up*(4*t*(1-t)*slack);
                Bar(pigment,point,end,diameter,diameter,4,false);
                point=end;
            }
        }

        // The deck is recessed inside the sheer. The hull uses six overlapping strakes.
        void Keel(float scale)
        {
            const int sections=24;
            Vector3 Rib(int j,int side,float h)
            {
                float u=j/12f-1, flare=u*u*u*u;
                float span=1.16f*(1-.71f*u*u-.26f*flare);
                return V(side*span*(.26f+.74f*Mathf.Sqrt(h)),
                    -.48f+h*1.31f+flare*(u<0?.62f:.47f),u*(3.29f+.42f*h))*scale;
            }
            for(int j=0;j<sections;j++)
            {
                var a=Rib(j,-1,.82f);
                var b=Rib(j,1,.82f);
                var c=Rib(j+1,1,.82f);
                var d=Rib(j+1,-1,.82f);
                Quad(Teak,a,d,c,b);
                if(j%2==0)Bar(Hull,a,b,.033f,.033f);
                for(int lane=1;lane<6;lane++)
                {
                    float f=lane/6f;
                    Bar(Hull,Vector3.Lerp(a,b,f),Vector3.Lerp(d,c,f),.008f,.008f,3,false);
                }
                for(int side=-1;side<=1;side+=2)
                {
                    var gunwale=Rib(j,side,1);
                    for(int k=0;k<6;k++)
                    {
                        float lo=k/6f,hi=(k+1)/6f;
                        int id=k==4 ? Red : k==5||k==2 ? Teak:Hull;
                        var from=Rib(j,side,lo);var to=Rib(j+1,side,lo);
                        var top=Rib(j+1,side,hi);var end=Rib(j,side,hi);
                        if(side>0)Quad(id,from,end,top,to);
                        else Quad(id,from,to,top,end);
                        if(k>=4)
                        {
                            if(side<0)Quad(Hull,from,end,top,to);
                            else Quad(Hull,from,to,top,end);
                        }
                    }
                    Bar(Hull,gunwale,Rib(j+1,side,1),.071f*scale,.071f*scale,7,false);
                    Bar(Teak,gunwale+Vector3.up*.051f,Rib(j+1,side,1)+Vector3.up*.051f,.032f,.032f,5,false);
                    if(j<7||j>=17)
                    {
                        var rim=V(side*.008f,0,0);
                        Bar(Gold,Rib(j,side,.795f)+rim,Rib(j+1,side,.795f)+rim,.013f,.013f,4,false);
                    }
                    if(j%2==0)
                        Bar(Hull,Rib(j,side,.73f)*.988f,gunwale+Vector3.up*.106f,.047f,.054f);
                }
            }
            for(int side=-1;side<=1;side+=2)
            {
                // Close the ends of the strakes against a single curved stem.
                int endRow=side<0?0:sections;
                for(int k=0;k<6;k++)
                {
                    var a=Rib(endRow,-side,k/6f);
                    var b=Rib(endRow,side,k/6f);
                    var c=Rib(endRow,side,(k+1)/6f);
                    var d=Rib(endRow,-side,(k+1)/6f);
                    Quad(Hull,a,b,c,d);
                    Bar(k==4?Red:Hull,(a+b)*.5f,(c+d)*.5f,.064f*scale,.072f*scale,7,false);
                }
                var tip=V(0,side<0?1.38f:1.28f,side*3.67f)*scale;
                var last=tip;
                for(int k=1;k<=9;k++)
                {
                    float t=k/9f;
                    var p=tip+V(0,(side<0?.58f:.74f)*t+.18f*Mathf.Sin(t*3.14f),side*(.41f*Mathf.Sin(t*3.64f)))*scale;
                    Bar(k==9?Gold:Hull,last,p,(.144f-.01f*k)*scale,(.14f-.01f*k)*scale,8);
                    if(side<0)
                    {
                        float width=(.142f-.01f*k)*scale;
                        for(int edge=-1;edge<=1;edge+=2)
                        {
                            var band=V(edge*width*.78f,.008f,-.52f*width);
                            Bar(k%3==1?Gold:Red,last+band,p+band,.025f*scale,.023f*scale,5);
                        }
                    }
                    last=p;
                }
            }
        }

        void Afterdeck()
        {
            // Planked quarterdeck with a rope locker, low bulwarks and
            // a transverse beam carrying the two steering oar crutches.
            for(int j=0;j<7;j++)
            {
                float z=-3.114f+j*.134f;
                float w=.337f+.065f*j;
                var a=V(-w,.875f,z);
                var b=V(-w-.057f,.875f,z+.131f);
                Quad(j==0?Hull:Teak,a,b,V(-b.x,b.y,b.z),V(-a.x,a.y,a.z));
            }
            Bar(Hull,V(-.774f,.878f,-2.18f),V(.774f,.878f,-2.18f),.044f,.044f,6);
            for(int side=-1;side<=1;side+=2)
            {
                var knee=V(.716f*side,.864f,-2.37f);
                var stem=V(0,1.458f,-3.71f);
                var corner=V(.46f*side,1.14f,-3.02f);
                Bar(Hull,knee,corner,.048f,.052f);
                Bar(Hull,corner,stem,.052f,.038f);
                var lace=V(.035f*side,.015f,-.018f);
                Bar(Red,knee+lace,corner+lace,.026f,.034f);
                Bar(Red,corner+lace,stem+lace,.034f,.023f);
                var fork=V(.57f*side,1.14f,-2.53f);
                Bar(Teak,knee,fork,.062f,.049f);
                Bar(Gold,fork-Vector3.up*.045f,fork,.064f,.064f,7);
                Cable(corner,V(.152f*side,1.76f,-4.02f),.071f,.016f,Teak);
            }
        }

        void Rudders(Transform sweep)
        {
            // A linked pair of quarter rudders. The blades are flattened
            // and tapered so they read separately from the rowing shafts.
            Bar(Hull,Handle(-1),Handle(1),.032f,.032f,7);
            for(int side=-1;side<=1;side+=2)
            {
                var grip=Handle(side);
                var joint=V(.556f*side,0,0);
                var head=V(.81f*side,-.708f,-.49f);
                var toe=V(.968f*side,-1.386f,-1.102f);
                Bar(Teak,grip+V(0,0,.17f),grip-V(0,0,.079f),.024f,.033f,7);
                Bar(Hull,grip,joint,.035f,.057f,7);
                Bar(Teak,joint,head,.061f,.055f,8);
                Bar(Gold,joint-Vector3.up*.081f,joint,.068f,.07f,8);
                var breadth=V(.028f*side,-.097f,.134f);
                for(int edge=-1;edge<=1;edge+=2)
                {
                    var lip=V(.018f*edge,0,0);
                    Quad(Teak,head-breadth*(.3f*edge)+lip,head+breadth*(.3f*edge)+lip,
                         toe+breadth*edge+lip,toe-breadth*edge+lip);
                    Bar(Hull,head+breadth*(.3f*edge),toe+breadth*edge,.028f,.019f,5);
                }
                Bar(Teak,head,toe,.054f,.023f);
            }
            Bake(sweep);
        }

        void Pennant()
        {
            // Two narrow tails. Each is sewn to the same luff, but the
            // free edge curls ahead of its neighbour in the crosswind.
            Vector3 Fold(float t,int seam)
            {
                float run=t*(seam==0?1.17f:seam==1?.85f:1.056f);
                return V(run,3.59f-.16f*seam-.092f*t
                         +.061f*t*Mathf.Sin(10*run+seam*.46f),
                         .1f-.61f*run+.103f*Mathf.Sin(12*run)*t);
            }
            for(int j=0;j<12;j++)
            for(int k=0;k<2;k++)
            {
                float a=j/12f,b=(j+1)/12f;
                var p=Fold(a,k);var q=Fold(b,k);
                var r=Fold(b,k+1);var s=Fold(a,k+1);
                Quad(Red,p,q,r,s);Quad(Red,s,r,q,p);
            }
        }

        void Furl()
        {
            // Canvas lies in scallops between the points where the
            // brails pull it tight to the yard. Match vertices at each tie.
            Vector3 Roll(int j,int k,float lift=0)
            {
                float x=(j-24)*.0685f;
                float sag=Mathf.Abs(Mathf.Sin(j*Mathf.PI/8));
                float angle=k*(Mathf.PI/5);
                float tuck=.006f*Mathf.Cos(3*angle+.41f*j)+.008f*Mathf.Sin(j*1.9f-angle);
                float radius=.091f+.05f*sag+lift+tuck;
                return V(x,2.993f+.029f*x-.046f*sag+radius*Mathf.Cos(angle),
                       .126f+radius*Mathf.Sin(angle));
            }
            for(int j=0;j<48;j++)
            for(int k=0;k<10;k++)
            {
                int dye=(j==5||j==6||j==41||j==42||k==6)?Red:Linen;
                Quad(dye,Roll(j,k),Roll(j,k+1),Roll(j+1,k+1),Roll(j+1,k));
                if(j%8!=0 && j<47)continue;
                int end=j==47?48:j;
                var a=Roll(end,k,.013f);
                var b=Roll(end,k+1,.013f);
                Bar(Hull,a,b,.019f,.019f,4,false);
                if(end==0||end==48)
                {
                    var middle=V(a.x,2.993f+.029f*a.x,.126f);
                    if(end==0)Tri(Linen,middle,b,a); else Tri(Linen,middle,a,b);
                }
            }
        }

        public void Galley(Transform boat, Transform[,] banks,Transform sweep)
        {
            Keel(1);
            Afterdeck();
            for(int j=0;j<4;j++)
            {
                float z=(j-1.5f)*.954f;
                Bar(Teak,V(-.89f,.73f,z),V(.89f,.73f,z),.068f,.068f,6);
                for(int side=-1;side<=1;side+=2)
                {
                    var badge=V(side*(1.18f-.061f*z*z),.639f,z);
                    var step=V(side,0,0);
                    Bar(Gold,badge-step*.094f,badge,.298f,.293f,14);
                    Bar(Red,badge,badge+step*.044f,.25f,.24f,14);
                    Bar(Gold,badge+step*.041f,badge+step*.125f,.104f,.045f,9);
                    var socket=V(side*(1.11f-.05f*z*z),.868f,z-.22f);
                    Bar(Hull,socket-V(0,.113f,0),socket+V(0,.129f,0),.052f,.045f,6);
                }
            }
            // Lash the furled sail to the yard to keep the player's route unobstructed.
            Bar(Teak,V(0,.63f,.1f),V(0,3.64f,.1f),.116f,.057f,11);
            Bar(Hull,V(-1.89f,3.03f,.14f),V(1.89f,3.14f,.14f),.062f,.062f,8);
            Furl();
            for(int side=-1;side<=1;side+=2)
            {
                Cable(V(0,3.55f,.1f),V(side*1.76f,3.058f,.14f),.072f,.016f);
                Cable(V(0,3.49f,.1f),V(0,1.52f,side*3.73f),.053f,.018f);
                for(int k=0;k<3;k++)
                    Cable(V(0,3.21f,.1f),V(side*.94f,.86f,1.32f*k-1.38f),.08f,.014f);
                Cable(V(side*1.75f,3.086f,.14f),V(side*.76f,.97f,-2.41f),.13f,.015f);
            }
            Pennant();
            Bake(boat);
            Rudders(sweep);
            for(int n=0;n<2;n++)
            for(int j=0;j<4;j++)
            {
                int side=n*2-1;
                float z=(j-1.5f)*.954f;
                var pin=Group(boat,"Tholepin");
                banks[n,j]=pin;
                pin.localPosition=V(side*(1.11f-.05f*z*z),.876f,z-.22f);
                Bar(Teak,GalleyRowers.Shaft(side,.68f),GalleyRowers.Shaft(side,-1.72f),.029f,.051f,7);
                var neck=V(side*1.65f,-.52f,0);
                var tip=V(side*2.39f,-.838f,0);
                for(int s=-1;s<=1;s+=2)
                {
                    var a=V(0,.051f*s,0);
                    var b=V(0,.128f*s,0);
                    Bar(Teak,neck+a*.37f,tip+b*.72f,.034f,.052f,6);
                }
                Bar(Teak,neck,tip,.044f,.066f,6);
                Bake(pin);
            }
        }

        static Vector3 Sail(float u,float v)
        {
            float hem=(1-u*u);
            float belly=Mathf.Sin(v*Mathf.PI);
            float seam=.047f*Mathf.Cos(8*Mathf.PI*u+1.1f*belly);
            float sag=.038f*Mathf.Sin(5*Mathf.PI*u+.3f);
            return V(u*(1.78f-.23f*v-.083f*belly)+.104f*belly,
                     1.38f+v*2.61f-(hem*.228f+sag)*(1-v),
                     .28f+.688f*hem*belly+seam*hem*(1-.64f*v)+.14f*u*(1-v));
        }

        public void Escort(Transform boat)
        {
            Keel(.72f);
            Bar(Teak,V(0,.52f,.27f),V(0,4.44f,.27f),.113f,.051f);
            Bar(Teak,V(-1.76f,4,.28f),V(1.76f,4,.28f),.058f,.058f);
            for(int j=0;j<32;j++)
            for(int k=0;k<12;k++)
            {
                float u=j/16f-1,v=k/12f;
                var a=Sail(u,v);var b=Sail(u,v+1/12f);
                var c=Sail(u+.0625f,v+1/12f);var d=Sail(u+.0625f,v);
                int pigment=j==3||j==4||j==27||j==28||k==0?Red:Linen;
                Quad(pigment,a,b,c,d);
                if(j%4==0)Bar(Teak,a,b,.010f,.010f,3,false);
                if(k==0)Bar(Hull,a,d,.021f,.021f,4,false);
            }
            for(int side=-1;side<=1;side+=2)
            {
                Cable(Sail(side,0),V(0,.54f,-2.2f),.053f,.026f);
                Cable(V(0,4.43f,.27f),V(1.73f*side,4,.28f),.046f,.021f);
                Cable(V(0,4.39f,.27f),V(side*.78f,.59f,-1.23f),.083f,.021f);
                Cable(V(0,4.28f,.27f),V(0,.86f,side*2.45f),.046f,.018f);
                Bar(Red,V(side*.53f,.56f,-1.8f),V(side*.45f,.56f,1.78f),.078f,.078f);
            }
            Bake(boat);
        }

        public void Splash(Transform parent)
        {
            for(int i=0;i<72;i++)
            {
                var tip=V(R(-1.6f,1.6f),R(.06f,1.49f),R(-2,1.7f));
                var foot=tip*.80f-Vector3.up*R(.08f,.35f);
                Tri(i%3==0 ? Teal : Foam,foot,tip,foot+Vector3.right*R(.035f,.15f));
            }
            Bake(parent);
        }
    }
}
