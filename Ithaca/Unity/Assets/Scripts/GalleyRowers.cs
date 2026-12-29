using System.Collections.Generic;
using UnityEngine;

// The eight oarsmen share one skinned mesh, the existing costume material
// and one set of bounds. Only the bone transforms change during a stroke.
internal sealed class GalleyRowers
{
    const int PerSeat=7; // waist, head, two upper/lower arm pairs and the actual oar
    const int Count=1+8*PerSeat;
    const float Arm=.282f, ShaftSlope=.355f;
    readonly Transform[] bones=new Transform[Count];
    readonly Vector3[] rest=new Vector3[Count];
    readonly Vector3[] grips=new Vector3[16];
    readonly float[] armScale=new float[16];

    static Vector3 V(float x,float y,float z)=>new Vector3(x,y,z);

    // Keep the loom above the knees and gunwale. Both the wooden shaft
    // and its two hand placements are evaluated on this line in pin space.
    public static Vector3 Shaft(int side,float inboard)
        =>V(-side*inboard,.312f-(.68f-inboard)*ShaftSlope,0);

    void Bind(int slot,Transform boat,Vector3 point,string name)
    {
        var t=new GameObject(name).transform;
        t.SetParent(boat,false);
        t.localPosition=rest[slot]=point;
        bones[slot]=t;
    }

    public GalleyRowers(Transform boat,Transform[,] oars,BeachMotion owner)
    {
        bones[0]=boat;
        var model=new Tailor(rest);
        for(int bank=0;bank<2;bank++)
        for(int bench=0;bench<4;bench++)
        {
            var pin=oars[bank,bench];
            int side=2*bank-1, seat=4*bank+bench, b=1+PerSeat*seat;
            var socket=pin.localPosition;
            var hip=V(socket.x-side*.505f,.866f,socket.z+.315f);
            float height=.414f+.02f*Mathf.Sin(seat*4.22f);
            Bind(b,boat,hip,"Rower | waist");
            Bind(b+1,boat,hip+V(0,height+.11f,-.037f),"Rower | neck");
            bones[b+6]=pin;
            rest[b+6]=socket;
            for(int j=0;j<2;j++)
            {
                var shoulder=hip+V((2*j-1)*(.179f+.008f*Mathf.Cos(seat*3.7f)),height,-.019f);
                Bind(b+2+2*j,boat,shoulder,"Rower | shoulder");
                Bind(b+3+2*j,boat,shoulder+Vector3.down*Arm,"Rower | elbow");
                // Points on the shaft, measured along its sloping inboard end.
                float reach=(2*j-1)==side?.371f:.614f;
                grips[seat*2+j]=Shaft(side,reach);
                armScale[seat*2+j]=1f;
            }
            model.Seated(b,seat,grips[seat*2],grips[seat*2+1]);
        }
        var child=new GameObject("Ithaca | rowing benches");
        child.transform.SetParent(boat,false);
        var skin=child.AddComponent<SkinnedMeshRenderer>();
        var gear=Resources.Load<Material>("IthacaBronze");
        // The land crew may be inactive while the passage is visible.
        foreach(var other in boat.root.GetComponentsInChildren<SkinnedMeshRenderer>(true))
        {
            var mat=other.sharedMaterial;
            if(mat && mat.HasProperty("_CoastLight") && mat.HasProperty("_Fabric"))
            { gear=mat; break; }
        }
        skin.sharedMaterial=gear;
        skin.quality=SkinQuality.Bone1;
        skin.rootBone=boat;
        skin.bones=bones;
        skin.sharedMesh=owner.Keep(model.Finish());
        skin.localBounds=new Bounds(V(0,1.1f,0),V(2.68f,1.76f,5.1f));
    }

    public void Pose(int bank,int bench,Quaternion oar,float brace)
    {
        int seat=bank*4+bench,b=1+PerSeat*seat;
        float side=bank*2-1;
        // Draw the loom a hand's breadth through the thole along its own
        // inclined axis. The wooden pin stays on the gunwale. The oar mesh,
        // both palms and the wake probes share this single rigid transform.
        var socket=rest[b+6];
        var origin=socket;
        if(brace>0)
            origin+=oar*V(-side*.105f*brace,ShaftSlope*.105f*brace,0);
        bones[b+6].SetLocalPositionAndRotation(origin,oar);
        var left=origin+oar*grips[seat*2];
        var right=origin+oar*grips[seat*2+1];
        var handle=(left+right)*.5f-socket;
        // The handle ellipse supplies both phase components, including the
        // different stroke lengths on the inside and outside of a turn.
        float draw=Mathf.Clamp((handle.z+.043f)*6.47f,-1.2f,1.2f);
        float lift=Mathf.Clamp((handle.y-.234f)*15.6f,-1.2f,1.2f);
        float load=Mathf.SmoothStep(0,1,(draw+.86f)*.55f);
        float catchArm=Mathf.SmoothStep(0,1,(-draw+.22f)*.87f);
        float effort=1+.034f*((seat*5)%7-3);
        // As the blade clears a reef, follow the low handle with the ribs.
        // The seated legs stay planted and the palms remain bound to the oar.
        float angle=2.4f+effort*(15.1f*draw+5.3f*lift-2.4f*draw*lift)-14.8f*brace;
        // The outer shoulder follows the shorter grip arc. The hip stays
        // on the thwart while the ribs and clavicles complete the draw.
        float twist=side*(6.8f*draw+2.1f*lift-1.4f);
        var body=Quaternion.Euler(angle,twist,side*(1.6f+lift*3.7f-draw*2.4f));
        var hip=rest[b]+V(-side*.008f*lift,.006f*lift,.012f*draw-.015f*brace);
        bones[b].SetLocalPositionAndRotation(hip,body);
        var head=hip+body*(rest[b+1]-rest[b]+V(0,-.012f*catchArm,-.012f*lift));
        float glance=side*(bench==3?10.5f:bench*2.7f-4.3f);
        var gaze=Quaternion.Euler(-2.3f+angle*.29f-4*catchArm+2.8f*lift,
            glance+twist*.52f+side*lift*2.4f,side*(lift*-2.2f+draw*1.7f));
        bones[b+1].SetLocalPositionAndRotation(head,gaze);
        for(int j=0;j<2;j++)
        {
            int k=b+2+j*2;
            float handSide=2*j-1;
            var shoulder=hip+body*(rest[k]-rest[b]+
                V(handSide*.006f*load,.012f*lift-.007f*load,.026f*load-.008f*catchArm));
            var fist=j==0 ? left : right;
            // Project the elbow guide onto the plane orthogonal to the
            // shoulder/hand vector. Both forearms follow the oar even when
            // steering changes the two banks' stroke lengths independently.
            var delta=fist-shoulder;
            float square=delta.sqrMagnitude;
            var guide=V(handSide*(.19f+.32f*load+.046f*lift),-.94f+.28f*load,.65f+.46f*load);
            var plane=guide-delta*(Vector3.Dot(delta,guide)/Mathf.Max(.0001f,square));
            float bend2=Arm*Arm-.25f*square;
            float width=Mathf.Sqrt(Mathf.Max(.0001f,bend2));
            var elbow=shoulder+.5f*delta+plane.normalized*width;
            var upper=bones[k];
            var lower=bones[k+1];
            upper.SetLocalPositionAndRotation(shoulder,Quaternion.FromToRotation(Vector3.down,elbow-shoulder));
            lower.SetLocalPositionAndRotation(elbow,Quaternion.FromToRotation(Vector3.down,fist-elbow));
            // Both arm bones are direct children of the deck. Only a fully
            // straight arm needs a scale correction, including its return to 1.
            float reach=bend2<.0001f ? Mathf.Sqrt(.25f*square+.0001f)/Arm : 1f;
            int key=seat*2+j;
            if(armScale[key]!=reach)
            {
                armScale[key]=reach;
                upper.localScale=lower.localScale=V(1,reach,1);
            }
        }
    }

    // All parts are authored in the same bind space. The knees, shins and
    // foot braces remain planted on the hull, and hands belong to the pins.
    sealed class Tailor
    {
        // Existing CrewForge palette, including Damon's sea-green linen.
        const int Skin=0,Tan=1,Hair=2,Beard=3,Linen=5,Sole=6,Belt=7,Hide=8;
        const int Wine=10,Sea=11,Deep=12,Blue=14,Faded=15,Brass=17;
        readonly Vector3[] rest;
        readonly List<Vector3> vertices=new List<Vector3>(18500);
        readonly List<Vector2> uv=new List<Vector2>(18500);
        readonly List<BoneWeight> weights=new List<BoneWeight>(18500);
        readonly List<int> indices=new List<int>(90000);
        public Tailor(Vector3[] origins){rest=origins;}

        // A section stores its distance along the local axis, width,
        // depth, and an optional displacement toward the back.
        static Vector4 R(float y,float x,float z,float back=0)=>new Vector4(x,y,z,back);

        void Form(int bone,int dye,int count,Vector3 origin,Quaternion turn,params Vector4[] rings)
        {
            int start=vertices.Count;
            var weight=new BoneWeight { boneIndex0=bone,weight0=1 };
            for(int i=0;i<rings.Length;i++)
            {
                var row=rings[i];
                for(int j=0;j<count;j++)
                {
                    float u=j/(float)count,v=i/(float)(rings.Length-1);
                    float a=u*2*Mathf.PI;
                    var point=V(row.x*Mathf.Sin(a),row.y,row.w+row.z*Mathf.Cos(a));
                    vertices.Add(origin+turn*point);
                    uv.Add(new Vector2((dye%8+.075f+.85f*u)/8,(dye/8+.075f+.85f*v)/4));
                    weights.Add(weight);
                    if(i==0)continue;
                    int p=start+i*count+j,q=start+i*count+(j+1)%count;
                    indices.Add(p-count);indices.Add(q-count);indices.Add(q);
                    indices.Add(q);indices.Add(p);indices.Add(p-count);
                }
            }
        }

        void Oval(int b,int dye,Vector3 p,float x,float y,float z,int n=8)
        {
            Form(b,dye,n,p,Quaternion.identity,
                R(-y,.002f,.002f),R(-.62f*y,x*.8f,z*.8f),R(0,x,z),
                R(.62f*y,x*.8f,z*.8f),R(y,.002f,.002f));
        }

        void Leg(int sign,Vector3 hip,int dye,int tone)
        {
            var start=hip+V(sign*.084f,-.004f,-.01f);
            var knee=hip+V(sign*.109f,.008f+sign*.009f,-.328f);
            float u=(hip.z-.627f)/3.634f;
            float deck=.5942f+(u<0?.62f:.47f)*u*u*u*u;
            var heel=V(hip.x+sign*.13f,deck+.032f,hip.z-.627f);
            var thigh=Quaternion.FromToRotation(Vector3.up,knee-start);
            Form(0,dye,8,start,thigh,R(-.07f,.066f,.061f),R(.06f,.103f,.091f),
                R(.195f,.092f,.082f),R(.276f,.082f,.074f));
            Form(0,tone,9,start,thigh,R(.227f,.074f,.073f),R(.299f,.065f,.064f),
                R(.333f,.059f,.061f),R(.365f,.042f,.038f),R(.378f,.017f,.009f));
            var shin=heel-knee;
            var along=Quaternion.FromToRotation(Vector3.up,shin);
            Form(0,tone,9,knee,along,R(0,.051f,.053f),R(.093f,.061f,.064f),
                R(.154f,.057f,.061f),R(.251f,.042f,.048f),R(shin.magnitude,.034f,.035f));
            Form(0,Belt,8,knee,along,R(.26f,.044f,.049f),R(.285f,.043f,.047f));
            Form(0,Hide,8,knee,along,R(.314f,.042f,.045f),R(shin.magnitude,.038f,.04f));
            Oval(0,Hide,heel+V(0,.015f,-.036f),.049f,.044f,.092f);
            Oval(0,Sole,heel+V(0,-.012f,-.036f),.051f,.019f,.097f);
        }

        void ArmAndHand(int upper,int pin,Vector3 grip,int tone,int cloth)
        {
            var p=rest[upper];
            Form(upper,tone,8,p,Quaternion.identity,R(-Arm-.038f,.025f,.024f),
                R(-Arm,.048f,.047f),R(-.218f,.049f,.051f),R(-.167f,.058f,.064f),
                R(-.095f,.064f,.063f),R(-.02f,.069f,.068f));
            Form(upper,cloth,9,p,Quaternion.identity,R(-.127f,.076f,.073f),
                R(-.105f,.073f,.077f),R(-.049f,.087f,.082f),R(.015f,.083f,.07f),
                R(.055f,.052f,.048f),R(.069f,.012f,.015f));
            Form(upper,cloth,10,p,Quaternion.identity,R(-.139f,.069f,.07f),
                R(-.127f,.082f,.084f),R(-.114f,.08f,.082f),R(-.103f,.075f,.072f));
            Form(upper+1,tone,8,rest[upper+1],Quaternion.identity,
                R(-Arm,.029f,.03f),R(-.208f,.036f,.038f),R(-.134f,.047f,.048f),
                R(-.078f,.056f,.056f),R(-.018f,.05f,.052f),R(.037f,.026f,.024f));
            Form(upper+1,Belt,8,rest[upper+1],Quaternion.identity,
                R(-.231f,.038f,.04f),R(-.192f,.041f,.043f));
            // Both palms and curled fingertips rotate with the inclined
            // shaft. The thumb closes the grip on the underside.
            var hand=rest[pin]+grip;
            var axis=Quaternion.Euler(0,0,Mathf.Sign(grip.x)*19.54f);
            Oval(pin,tone,hand+V(0,.019f,.014f),.054f,.042f,.043f);
            for(int i=0;i<4;i++)
            {
                var root=hand+axis*V((i-1.5f)*.021f,.036f,-.012f);
                var curl=axis*Quaternion.Euler(20,0,0);
                Form(pin,tone,5,root,curl,R(-.061f,.009f,.01f),R(-.046f,.011f,.014f),
                    R(-.018f,.012f,.016f,-.009f),R(.012f,.011f,.014f));
            }
            Oval(pin,tone,hand+axis*V(.034f*Mathf.Sign(hand.x-p.x),-.022f,.016f),.023f,.024f,.036f,6);
        }

        // The fabric hangs in shallow folds between the belt and shoulders.
        // The leather strap follows the same cross sections.
        void Tunic(int b,int dye,int seat,float h)
        {
            var hip=rest[b];
            var rows=new[]{
                R(-.041f,.165f,.134f),R(.063f,.17f,.14f),R(.094f,.149f,.118f),
                R(.127f,.14f,.108f),R(.154f,.155f,.129f),R(.191f,.146f,.117f),
                R(h-.151f,.163f,.124f,-.006f),R(h-.093f,.191f,.132f,-.013f),
                R(h-.032f,.208f,.133f,-.021f),R(h+.022f,.19f,.114f,-.024f),
                R(h+.058f,.128f,.086f,-.031f),R(h+.069f,.077f,.065f,-.033f)
            };
            int first=vertices.Count;
            Form(b,dye,16,hip,Quaternion.identity,rows);
            for(int i=0;i<rows.Length;i++)
            for(int j=0;j<16;j++)
            {
                int at=first+i*16+j;
                float a=j*Mathf.PI/8;
                float pinch=Mathf.Clamp01(1-Mathf.Abs(rows[i].y-.20f)*3.35f);
                float fold=(.003f+.008f*pinch)*Mathf.Sin(5*a+seat+i*.69f);
                vertices[at]+=V(Mathf.Sin(a)*fold,.009f*pinch*Mathf.Sin(3*a+i*.92f),
                    Mathf.Cos(a)*fold-.004f*pinch);
            }
            // Cross-body leather strap, laid on the front of the shirt.
            if(seat==2 || seat==5 || seat==6)return;
            int side=seat<4?-1:1;
            var weight=new BoneWeight {boneIndex0=b,weight0=1};
            for(int i=2;i<rows.Length-1;i++)
            {
                var row=rows[i];
                float t=(i-2)/8f;
                for(int j=0;j<2;j++)
                {
                    float angle=side*(-.66f+1.62f*t)+(j-.5f)*.255f;
                    float space=i==2 || i==rows.Length-2?-.009f:.014f;
                    var pt=V((row.x+space)*Mathf.Sin(angle),row.y,
                        row.w-(row.z+space+.003f)*Mathf.Cos(angle));
                    vertices.Add(hip+pt);
                    uv.Add(new Vector2((Hide%8+.09f+.82f*j)/8,(Hide/8+.1f+.8f*t)/4));
                    weights.Add(weight);
                    if(i==2 || j==0)continue;
                    int k=vertices.Count-1;
                    indices.Add(k-3);indices.Add(k-1);indices.Add(k);
                    indices.Add(k);indices.Add(k-2);indices.Add(k-3);
                }
            }
            var clasp=vertices[vertices.Count-3];
            Oval(b,Brass,clasp,.024f,.022f,.011f,7);
        }

        public void Seated(int b,int seat,Vector3 leftGrip,Vector3 rightGrip)
        {
            int dye=seat==3?Sea:seat==1||seat==6?Faded:seat==2||seat==4?Blue:
                seat==5?Linen:seat==7?Deep:Wine;
            int tone=seat==1||seat==4||seat==6?Tan:Skin;
            var hip=rest[b];
            var neck=rest[b+1];
            float h=neck.y-hip.y-.11f;
            var up=Quaternion.identity;
            Leg(-1,hip,dye,tone);
            Leg(1,hip,dye,tone);
            Oval(0,dye,hip,.167f,.099f,.129f,11);
            Tunic(b,dye,seat,h);
            Form(b,Belt,14,hip,up,R(.078f,.171f,.142f),R(.099f,.165f,.134f),R(.143f,.162f,.134f));
            Oval(b,Brass,hip+V(0,.108f,-.137f),.026f,.019f,.01f,6);
            Form(b,tone,9,neck,up,R(-.102f,.064f,.062f),R(-.042f,.057f,.059f),R(.04f,.066f,.064f));
            Form(b,dye==Linen?Belt:seat%3==1?Faded:dye,12,neck,up,R(-.068f,.131f,.098f),
                R(-.059f,.113f,.095f),R(-.048f,.088f,.081f),R(-.035f,.066f,.064f));
            int hair=seat%3==0?Hair:Beard;
            Form(b+1,tone,10,neck,up,R(-.006f,.039f,.043f,-.049f),
                R(.033f,.075f,.087f,-.024f),R(.082f,.085f,.099f,-.013f),
                R(.124f,.086f,.091f,-.008f),R(.173f,.074f,.073f));
            Oval(b+1,tone,neck+V(0,.061f,-.106f),.018f,.036f,.025f,6);
            float beard=seat%3==1?.002f:seat%3==2?.025f:.041f;
            Form(b+1,hair,11,neck,up,R(-beard,.024f,.031f,-.066f),
                R(.008f,.062f,.047f,-.061f),R(.029f,.074f,.049f,-.06f),
                R(.051f,.076f,.048f,-.054f));
            for(int side=-1;side<=1;side+=2)
            {
                Oval(b+1,hair,neck+V(.038f*side,.092f,-.103f),.025f,.008f,.007f,6);
                Oval(b+1,Hair,neck+V(.032f*side,.078f,-.106f),.014f,.005f,.006f,5);
                Oval(b+1,hair,neck+V(.021f*side,.036f,-.116f),.029f,.011f,.013f,6);
                Oval(b+1,tone,neck+V(.082f*side,.071f,0),.018f,.03f,.018f,6);
            }
            Form(b+1,hair,11,neck,up,R(.054f,.084f,.071f,.021f),
                R(.119f,.099f,.115f,-.007f),R(.165f,.093f,.108f,-.006f),
                R(.198f,.069f,.076f),R(.211f,.013f,.012f));
            if(seat==0 || seat==5 || seat==6)
            {
                Form(b+1,seat==5?Wine:seat==6?Sea:Linen,13,neck,Quaternion.Euler(5,0,seat==0?-4:6),
                    R(.117f,.102f,.119f,-.006f),R(.132f,.106f,.121f,-.006f),
                    R(.147f,.101f,.116f,-.006f));
            }
            else
            {
                for(int i=0;i<7;i++)
                {
                    float a=2*Mathf.PI*i/7;
                    Oval(b+1,hair,neck+V(.079f*Mathf.Sin(a),.142f+.024f*Mathf.Sin(i*4+seat),
                        .091f*Mathf.Cos(a)),.035f,.043f,.037f,6);
                }
            }
            ArmAndHand(b+2,b+6,leftGrip,tone,dye);
            ArmAndHand(b+4,b+6,rightGrip,tone,dye);
        }

        public Mesh Finish()
        {
            var bind=new Matrix4x4[Count];
            for(int i=0;i<Count;i++)bind[i]=Matrix4x4.Translate(-rest[i]);
            var mesh=new Mesh { name="Ithaca | eight oarsmen" };
            mesh.SetVertices(vertices);
            mesh.SetUVs(0,uv);
            mesh.SetTriangles(indices,0);
            mesh.bindposes=bind;
            mesh.boneWeights=weights.ToArray();
            mesh.RecalculateNormals();
            return mesh;
        }
    }
}
