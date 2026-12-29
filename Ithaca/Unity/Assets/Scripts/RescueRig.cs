using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Moving wreckage in the same local frame as BeachStage. No physics colliders.</summary>
public sealed class RescueRig
{
    static Vector3 V(float x,float y,float z) => new Vector3(x,y,z);
    static readonly Vector3 X=Vector3.right, Y=Vector3.up, Z=Vector3.forward;
    static readonly Vector3 Cut=V(1.38f,.43f,13.50f);
    static readonly Vector3 Anchor=V(5.123f,.693f,14.99f);
    static readonly Vector3 Shield=V(2.50f,.055f,13.13f);
    static readonly Quaternion ShieldTilt=Quaternion.FromToRotation(Y,V(-.06f,1,-.06f).normalized);
    readonly Transform spar;
    readonly Halyard line;
    readonly Glints glints;
    float clock,quiet,lastCut=-2;
    bool wasFree;

    public RescueRig(Transform shore)
    {
        var owner=shore.GetComponent<BeachMotion>() ?? shore.gameObject.AddComponent<BeachMotion>();
        Transform root=Child(shore,"Damon | fallen yard");
        spar=Child(root,"Broken timber");
        // Share the existing physical finishes. The cord has its own instance so
        // the cloth vertex wind cannot pull a strand away from its attachment.
        Material Finish(string name)
        {
            var surface=shore.Find("Coast | "+name);
            if(surface!=null && surface.TryGetComponent<MeshRenderer>(out var mr) && mr.sharedMaterial!=null)
                return mr.sharedMaterial;
            return owner.Keep(new Material(Shader.Find("Universal Render Pipeline/Lit")));
        }
        var fibre=owner.Keep(new Material(Finish("Rigging")) {name="Tarred flax"});
        if(fibre.HasProperty("_Finish"))fibre.SetVector("_Finish",new Vector4(.73f,0,4.75f,1.94f));
        if(fibre.HasProperty("_BaseColor"))fibre.SetColor("_BaseColor",new Color32(194,155,99,255));
        var body=new Timber();
        body.Build();
        body.Upload(spar,owner,new[]{Finish("Scorched timber"),Finish("Oak"),Finish("Beaten bronze"),fibre});
        line=new Halyard(root,owner,fibre);
        var shader=Resources.Load<Shader>("IthacaContact");
        if(shader!=null && shader.isSupported)glints=new Glints(root,owner,shader);
        Tick(0,-1,0,false);
    }

    static Transform Child(Transform parent,string name)
    {
        var node=new GameObject(name).transform;
        node.SetParent(parent,false);
        return node;
    }

    static float Ease(float start,float end,float value) =>
        Mathf.SmoothStep(0,1,Mathf.InverseLerp(start,end,value));

    static float Flash(float phase)
    {
        return Ease(0,.056f,phase)*(1-Ease(.068f,.265f,phase));
    }

    public void Tick(float dt,float cut,float pulse,bool free)
    {
        dt=Mathf.Max(0,dt);
        pulse=Mathf.Clamp01(pulse);
        if(cut<0 && !free && (lastCut>=0 || wasFree)){clock=0;quiet=0;}
        clock+=dt;
        quiet=pulse>.004f ? 2.35f : Mathf.Max(0,quiet-dt);
        float phase=Mathf.Repeat(clock,3.24f);
        float beacon=cut<0 && quiet<=0 && !free ? Flash(phase)+Flash(phase-.41f) : 0;
        float signal=Mathf.Max(beacon,pulse);
        float progress=free?1:Mathf.Clamp01(cut);
        // Both sides of the parted rope are functions of the same cut phase.
        // Releasing the button early or reloading a checkpoint restores the pose.
        if(lastCut!=cut || wasFree!=free)
        {
            float opening=Mathf.InverseLerp(.78f,1,progress);
            float travel=Ease(.035f,.996f,opening);
            float lift=Mathf.Sin(Mathf.PI*Mathf.Min(1,opening/.87f));
            float bounce=Mathf.Sin(Mathf.PI*Mathf.InverseLerp(.87f,1,opening));
            var rest=Quaternion.Euler(0,-8.3f,-2.58f);
            var pin=Cut-rest*(Y*.126f);
            spar.localPosition=Vector3.Lerp(pin,V(2.67f,.155f,13.96f),travel)
                               +Y*(.207f*lift+.017f*bounce);
            spar.localRotation=Quaternion.Euler(0,-8.3f-5.4f*travel,-2.58f*(1-travel)-1.87f*lift)
                               *Quaternion.AngleAxis(177*travel,X);
            line.Shape(spar,progress,opening);
            lastCut=cut;
            wasFree=free;
            glints?.Ground(spar);
        }
        glints?.Signal(signal,phase,pulse);
    }

    // A handful of shared submeshes keep the splintered shaft, bronze collars
    // and helical seizings moving as one object.
    sealed class Timber
    {
        readonly List<Vector3> vertices=new List<Vector3>(2600);
        readonly List<int>[] faces={new List<int>(),new List<int>(),new List<int>(),new List<int>()};

        void Bridge(int mat,int a,int b,int sides)
        {
            var indices=faces[mat];
            for(int j=0;j<sides;j++)
            {
                int k=(j+1)%sides;
                indices.Add(a+j);indices.Add(a+k);indices.Add(b+k);
                indices.Add(a+j);indices.Add(b+k);indices.Add(b+j);
            }
        }

        void End(int mat,int ring,int sides,bool right)
        {
            var f=faces[mat];
            for(int j=1;j<sides-1;j++)
            {
                f.Add(ring);f.Add(ring+(right?j:j+1));f.Add(ring+(right?j+1:j));
            }
        }

        static Vector3 Radial(float angle) => V(0,Mathf.Cos(angle),Mathf.Sin(angle));

        void Band(float start,float length,float r,int mat)
        {
            const int n=18;
            int first=vertices.Count;
            for(int j=0;j<4;j++)
            {
                float x=start+(j==0?-.006f:j==1?0:j==2?length:length+.006f);
                float radius=j==0 || j==3?r-.019f:r;
                for(int k=0;k<n;k++) vertices.Add(X*x+Radial(2*Mathf.PI*k/n)*radius);
                if(j>0)Bridge(mat,first+(j-1)*n,first+j*n,n);
            }
        }

        void Lashing(float origin,int turns,float radius)
        {
            const int n=6;
            for(int j=0;j<=turns*20;j++)
            {
                float t=j/20f,angle=t*2*Mathf.PI;
                var radial=Radial(angle);
                var p=(origin+t*.031f)*X+radial*radius;
                int ring=vertices.Count;
                for(int k=0;k<n;k++)
                {
                    float a=k*2*Mathf.PI/n;
                    vertices.Add(p+.0167f*(X*Mathf.Cos(a)+radial*Mathf.Sin(a)));
                }
                if(j>0)Bridge(3,ring-n,ring,n);
            }
        }

        public void Build()
        {
            const int n=20;
            const float tau=2*Mathf.PI;
            var rng=new System.Random(3457);
            float Rand()=>(float)rng.NextDouble();
            // Recess the snapped end to reveal pale heartwood between bark strips.
            for(int j=0;j<=12;j++)
            {
                int ring=vertices.Count;
                float t=Mathf.Clamp01((j-2)/10f);
                for(int k=0;k<n;k++)
                {
                    float a=k*tau/n;
                    float x=j==0?-.214f:j==1?-.285f-.143f*Rand():Mathf.Lerp(-.26f,3.01f,t);
                    float r=(.103f+.006f*Mathf.Sin(5*a)+Rand()*.0027f+.028f*t)*(j==0?.49f:1);
                    vertices.Add(X*x+Radial(a)*r);
                }
                if(j>0)Bridge(j==1?1:0,ring-n,ring,n);
                if(j==0 || j==12)End(1,ring,n,j==12);
            }
            for(int j=0;j<10;j++)
            {
                var radial=Radial(j*tau/10);
                var end=V(-.395f-.125f*Rand(),0,0)+radial*(.087f+.043f*Rand());
                int first=vertices.Count;
                for(int k=0;k<5;k++)vertices.Add(end+.003f*Radial(k*tau/5));
                for(int k=0;k<5;k++)vertices.Add(V(-.25f,0,0)+.085f*radial+.021f*Radial(k*tau/5));
                Bridge(j%3==0?0:1,first,first+5,5);
            }
            Band(-.167f,.038f,.115f,2);
            Band(.44f,.052f,.123f,2);
            Band(1.97f,.071f,.14f,2);
            Lashing(.105f,5,.124f);
            Lashing(1.83f,3,.137f);
            Lashing(2.79f,4,.144f);
        }

        public void Upload(Transform node,BeachMotion owner,Material[] materials)
        {
            var m=owner.Keep(new Mesh{name="Fallen yard | split oak"});
            m.SetVertices(vertices);
            m.subMeshCount=faces.Length;
            for(int j=0;j<faces.Length;j++)m.SetTriangles(faces[j],j);
            m.RecalculateNormals();
            m.UploadMeshData(true);
            node.gameObject.AddComponent<MeshFilter>().sharedMesh=m;
            node.gameObject.AddComponent<MeshRenderer>().sharedMaterials=materials;
        }
    }

    // The two half-lines meet at the sword tip. Their tubular surfaces use a
    // transported cross-section so the lay of the three strands stays continuous.
    sealed class Halyard
    {
        const int Long=144, Short=22, Fibre=6, Sides=12;
        readonly Mesh mesh;
        readonly Vector3[] spine=new Vector3[Long+1];
        readonly Vector3[] points,normals;
        readonly List<int> faces=new List<int>();
        int cursor;

        public Halyard(Transform root,BeachMotion owner,Material material)
        {
            int count=(Long+1+Short+1)*Sides+6*(Fibre+1)*4;
            points=new Vector3[count];
            normals=new Vector3[count];
            mesh=owner.Keep(new Mesh{name="Halyard | hemp and cut ends"});
            mesh.MarkDynamic();
            mesh.vertices=points;
            Add(Long,Sides);
            Add(Short,Sides);
            for(int i=0;i<6;i++)Add(Fibre,4);
            mesh.SetTriangles(faces,0);
            mesh.bounds=new Bounds(V(3,.54f,14.27f),V(6,3,4));
            var node=Child(root,"Standing rigging").gameObject;
            node.AddComponent<MeshFilter>().sharedMesh=mesh;
            node.AddComponent<MeshRenderer>().sharedMaterial=material;
        }

        void Add(int segments,int sides)
        {
            for(int j=0;j<segments;j++)
            {
                for(int k=0;k<sides;k++)
                {
                    int a=cursor+k,b=cursor+(k+1)%sides;
                    faces.Add(a);faces.Add(b);faces.Add(b+sides);
                    faces.Add(a);faces.Add(b+sides);faces.Add(a+sides);
                }
                cursor+=sides;
            }
            for(int j=1;j<sides-1;j++)
            {
                faces.Add(cursor);faces.Add(cursor+j);faces.Add(cursor+j+1);
            }
            cursor+=sides;
        }

        void Tube(int segments,int sides,float radius,float twist,float taper)
        {
            var side=Z;
            for(int j=0;j<=segments;j++)
            {
                float t=(float)j/segments;
                var direction=(spine[Mathf.Min(segments,j+1)]-spine[Mathf.Max(j-1,0)]).normalized;
                var up=Vector3.Cross(direction,side);
                if(up.sqrMagnitude<.00001f)up=Vector3.Cross(direction,X);
                up.Normalize();
                side=Vector3.Cross(up,direction);
                float r=radius*(1-taper*Ease(.82f,1,t));
                for(int k=0;k<sides;k++)
                {
                    float a=2*Mathf.PI*k/sides;
                    float lay=3*a-t*twist;
                    var radial=side*Mathf.Cos(a)+up*Mathf.Sin(a);
                    var across=up*Mathf.Cos(a)-side*Mathf.Sin(a);
                    points[cursor]=spine[j]+radial*(r*(1+.092f*Mathf.Cos(lay)));
                    normals[cursor++]=(radial+.26f*Mathf.Sin(lay)*across).normalized;
                }
            }
        }

        void Unravel(Vector3 point,Vector3 end,float open)
        {
            for(int k=0;k<3;k++)
            {
                float a=k*2.094395f;
                var radial=Y*Mathf.Cos(a)+Z*Mathf.Sin(a);
                for(int j=0;j<=Fibre;j++)
                {
                    float t=(float)j/Fibre;
                    var q=point+radial*(.009f+.018f*open*t)+end*(t*(.006f+.059f*open));
                    q.y=Mathf.Max(.022f,q.y-.057f*open*t*t);
                    spine[j]=q;
                }
                Tube(Fibre,4,.0065f,4f,.85f);
            }
        }

        public void Shape(Transform yard,float progress,float opening)
        {
            float snap=1-Mathf.Pow(1-opening,3);
            float lift=Mathf.Sin(Mathf.PI*Mathf.Min(1,opening*1.42f));
            float settle=Ease(.07f,.91f,opening);
            float tension=Ease(.14f,.78f,progress)*(1-snap);
            float pull=.015f*tension*Mathf.Sin(34*progress);
            var target=Cut+V(pull,0,-.019f*tension);
            var looseA=Vector3.Lerp(target,V(2.35f,.052f,14.12f),snap);
            looseA.y+=lift*.283f;
            var looseB=Vector3.Lerp(target,V(2.81f,.043f,13.60f),settle);
            looseB+=V(-.07f,.134f,-.22f)*lift;
            // Pull the short end away immediately, even before the spar rolls.
            looseB-=X*(.04f*lift);
            cursor=0;
            var q=yard.localPosition;
            var axis=yard.localRotation*X;
            var side=Vector3.Cross(axis,Y).normalized;
            for(int j=0;j<=Long;j++)
            {
                float t=(float)j/Long;
                var p=Vector3.Lerp(Anchor,looseA,t);
                float envelope=4*t*(1-t);
                p.y-=envelope*((.069f-.047f*tension)+.52f*settle);
                p.y+=envelope*lift*.14f*Mathf.Sin(17*t-10*opening);
                p.z+=envelope*(settle*.37f*Mathf.Sin(12*t)+lift*.09f*Mathf.Sin(24*t-8*opening));
                p.y=Mathf.Max(p.y,.048f+.013f*Mathf.Sin(19*t));
                // Drape slack cord over the timber where the two paths cross.
                float along=Vector3.Dot(p-q,axis);
                if(along>-.29f && along<3.01f)
                {
                    float cross=Vector3.Dot(p-q,side);
                    float cover=Mathf.Sqrt(Mathf.Max(0,.0289f-cross*cross));
                    float top=q.y+along*axis.y+cover;
                    if(cover>0)p.y=Mathf.Lerp(p.y,Mathf.Max(p.y,top),settle*Ease(0,.077f,cover));
                }
                spine[j]=p;
            }
            Tube(Long,Sides,.033f,163,.36f*snap);
            // A loose turn can slip around the shaft as the yard rolls.
            var orientation=Quaternion.LookRotation(side,Vector3.Cross(side,axis));
            var bind=q+orientation*V(.126f,.078f,-.096f);
            var guide=q+orientation*V(.022f,.122f,-.115f);
            guide=Vector3.Lerp(guide,V(2.55f,.14f,13.58f),settle);
            for(int j=0;j<=Short;j++)
            {
                float t=(float)j/Short;
                var p=bind*((1-t)*(1-t))+guide*(2*t*(1-t))+looseB*(t*t);
                p.y=Mathf.Max(.041f,p.y);
                spine[j]=p;
            }
            Tube(Short,Sides,.032f,11,.52f*snap);
            Unravel(looseA,V(-1,.12f,-.36f),snap);
            Unravel(looseB,V(.14f,.25f,-1),snap);
            mesh.vertices=points;
            mesh.normals=normals;
            mesh.bounds=new Bounds(V(3,.54f,14.27f),V(6,3,4));
        }
    }

    // One transparent batch for the contact shadows and reflected sunlight.
    // The thin highlights travel across the existing bronze boss, in pairs.
    sealed class Glints
    {
        const int Quads=10;
        readonly Mesh mesh;
        readonly Vector3[] positions=new Vector3[Quads*4];
        readonly Color[] colors=new Color[Quads*4];
        bool dirty=true,lit;

        public Glints(Transform root,BeachMotion owner,Shader shader)
        {
            var node=Child(root,"Bronze shield | two flashes").gameObject;
            mesh=owner.Keep(new Mesh{name="Yard shadow and polished bronze"});
            mesh.MarkDynamic();
            var uv=new Vector2[Quads*4];
            var indices=new int[Quads*6];
            for(int i=0;i<Quads;i++)
            {
                int j=i*4,k=i*6;
                uv[j]=new Vector2(-1,-1);
                uv[j+1]=new Vector2(1,-1);
                uv[j+2]=new Vector2(1,1);
                uv[j+3]=new Vector2(-1,1);
                indices[k]=j;indices[k+1]=j+1;indices[k+2]=j+2;
                indices[k+3]=j;indices[k+4]=j+2;indices[k+5]=j+3;
            }
            mesh.vertices=positions;
            mesh.uv=uv;
            mesh.triangles=indices;
            node.AddComponent<MeshFilter>().sharedMesh=mesh;
            var renderer=node.AddComponent<MeshRenderer>();
            renderer.sharedMaterial=owner.Keep(new Material(shader){name="Salt and reflected fire"});
            renderer.shadowCastingMode=ShadowCastingMode.Off;
            renderer.receiveShadows=false;
        }

        void Patch(int i,Vector3 p,Vector3 a,Vector3 b,Color c)
        {
            int j=i*4;
            positions[j]=p-a-b;
            positions[j+1]=p+a-b;
            positions[j+2]=p+a+b;
            positions[j+3]=p-a+b;
            colors[j]=colors[j+1]=colors[j+2]=colors[j+3]=c;
        }

        public void Ground(Transform yard)
        {
            var axis=yard.localRotation*X;
            axis.y=0;
            axis.Normalize();
            var across=Vector3.Cross(axis,Y);
            var p=yard.localPosition+axis*1.285f;
            p.y=.018f;
            float shadow=Mathf.Lerp(.75f,.42f,Mathf.Clamp01((yard.localPosition.y-.15f)*3));
            Patch(0,p+V(.055f,0,-.124f),axis*2.21f,across*.43f,new Color(.004f,.007f,.013f,shadow*.63f));
            Patch(1,p,axis*2.05f,across*.26f,new Color(.002f,.005f,.009f,shadow));
            Patch(2,Shield-Y*.036f,X*.646f,Z*.582f,new Color(.004f,.008f,.014f,.81f));
            dirty=true;
        }

        public void Signal(float amount,float phase,float strike)
        {
            bool on=amount>.001f;
            if(!dirty && !on && !lit)return;
            lit=on;
            dirty=false;
            bool contact=strike>.001f;
            float tick=contact ? 1-strike : Mathf.Repeat(phase,.41f)/.265f;
            float sweep=Mathf.Clamp01(tick)-.42f;
            var right=ShieldTilt*X;
            var forward=ShieldTilt*Z;
            var boss=Shield+ShieldTilt*V(.12f*sweep,.15f,-.041f);
            var edge=Shield+ShieldTilt*V(.25f+.056f*sweep,.059f,-.296f);
            var ray=(X+.105f*Y).normalized;
            var up=Vector3.Cross(Z,ray);
            // Keep the rescue cue easy to spot from a distance. At contact the camera
            // is close to the raised boss, so shrink the specular flare to its rim.
            float width=contact ? .55f : 1;
            float spot=contact ? .45f : 1;
            float size=(.42f+.58f*amount)*spot;
            float light=amount*(contact ? .6f : 1);
            var core=new Color(2.22f,1.82f,1.02f,.96f*light);
            var gleam=new Color(1.19f,.64f,.197f,.59f*light);
            Patch(3,boss,right*(width*.49f),forward*(width*.368f),new Color(.83f,.414f,.091f,.39f*light));
            Patch(4,boss,ray*(.52f*size),up*.018f,gleam);
            Patch(5,boss,ray*.017f,up*(.16f*size),gleam);
            Patch(6,boss,X*(.147f*size),Y*(.093f*size),core);
            Patch(7,edge,(right+forward)*.16f,Y*.035f,gleam);
            Patch(8,edge,X*(.068f*spot),Y*(.043f*spot),core);
            Patch(9,Shield+V(0,-.035f,-.28f),X*.69f,Z*.94f,
                new Color(.52f,.21f,.036f,.14f*light));
            mesh.vertices=positions;
            mesh.colors=colors;
            mesh.bounds=new Bounds(V(3,.49f,13.65f),V(6,2.5f,4));
        }
    }
}
