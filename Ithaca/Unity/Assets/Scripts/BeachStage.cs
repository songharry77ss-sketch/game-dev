using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>Procedural prologue coast with a collider-free combat strip. All coordinates are relative to the stage root.</summary>
public static class BeachStage
{
    public static void Build(Transform parent)
    {
        var scene = new Coast();
        scene.Shore();
        scene.Fleet();
        scene.Rescue();
        scene.Surf();
        scene.Finish(parent);
    }

    const int Sand=0, Silt=1, Shale=2, Rock=3, Stone=4, Wood=5;
    const int Tar=6, Flax=7, Bronze=8, Linen=9, Red=10, Herb=11, Sea=12, Gravel=13;
    static readonly int[] Palette = {
        0x655d58,0x555157,0x252e36,0x3c464e,0x382f2b,0x564233,
        0x211e1b,0x927659,0xa77442,0x6b6153,0x502927,0x594f34,0x162a3a,0x38383a
    };
    static readonly string[] Names = {
        "Wet strand","Shells","Basalt","Limestone","Scorched timber","Oak","Pitch",
        "Rigging","Beaten bronze","Canvas","Madder","Marram","Aegean","Shingle"
    };
    // Roughness, metal fraction, weathering profile and world-space tiling.
    static readonly Vector4[] Finishes = {
        new Vector4(.76f,0,0,.77f),new Vector4(.56f,0,1,1.6f),
        new Vector4(.70f,0,1,.34f),new Vector4(.77f,0,1,.42f),
        new Vector4(.71f,0,2,.53f),new Vector4(.61f,0,2,.68f),
        new Vector4(.55f,0,2,.72f),new Vector4(.77f,0,4,1.78f),
        new Vector4(.29f,.74f,3,1.27f),new Vector4(.79f,0,4,1.14f),
        new Vector4(.75f,0,4,1.21f),new Vector4(.78f,0,4,1.58f),
        new Vector4(.18f,0,0,.2f),new Vector4(.45f,0,1,1.27f)
    };

    static Color Tint(int hex) => new Color32((byte)(hex >> 16), (byte)(hex >> 8), (byte)hex, 255);
    static Vector3 P(float x, float y, float z) => new Vector3(x, y, z);
    static readonly Vector3 X = Vector3.right, Y = Vector3.up, Z = Vector3.forward;

    sealed class Coast
    {
        // Batch by surface rather than creating thousands of scene objects.
        readonly List<Vector3>[] surfaces = new List<Vector3>[Palette.Length];
        readonly System.Random rng = new System.Random(418);
        float R(float lo, float hi) => Mathf.Lerp(lo, hi, (float)rng.NextDouble());

        public Coast()
        {
            for (int i = 0; i < surfaces.Length; i++) surfaces[i] = new List<Vector3>();
        }

        void Tri(int c, Vector3 a, Vector3 b, Vector3 d)
        {
            var vertices = surfaces[c];
            vertices.Add(a);
            vertices.Add(b);
            vertices.Add(d);
        }

        void Quad(int c, Vector3 a, Vector3 b, Vector3 d, Vector3 e)
        {
            Tri(c, a, b, d);
            Tri(c, a, d, e);
        }

        void Cloth(int c, Vector3 a, Vector3 b, Vector3 d, Vector3 e)
        {
            Quad(c, a, b, d, e);
            Quad(c, e, d, b, a);
        }

        void Face(int c, Vector3 p, Vector3 u, Vector3 v) =>
            Quad(c, p - u - v, p + u - v, p + u + v, p - u + v);

        void Box(int c, Vector3 p, Vector3 size, float yaw = 0, float roll = 0)
        {
            var q = Quaternion.Euler(0, yaw, roll);
            var x = q * X * (size.x * .5f);
            var y = q * Y * (size.y * .5f);
            var z = q * Z * (size.z * .5f);
            Face(c, p + x, y, z); Face(c, p - x, z, y);
            Face(c, p + y, z, x); Face(c, p - y, x, z);
            Face(c, p + z, x, y); Face(c, p - z, y, x);
        }

        // Frustum along an arbitrary axis. A zero upper radius makes a flame or spike.
        void Spar(int c, Vector3 a, Vector3 b, float bottom, float top, int sides = 5)
        {
            var q = Quaternion.FromToRotation(Y, b - a);
            var u = q * X;
            var v = q * Z;
            var last = u;
            for (int i = 1; i <= sides; i++)
            {
                float angle = 2 * Mathf.PI * i / sides;
                var next = Mathf.Cos(angle) * u + Mathf.Sin(angle) * v;
                var p = a + bottom * last;
                var r = a + bottom * next;
                Tri(c, a, p, r);
                if (top > 0)
                {
                    var s = b + top * last;
                    var t = b + top * next;
                    Quad(c, p, s, t, r);
                    Tri(c, b, t, s);
                }
                else Tri(c, p, b, r);
                last = next;
            }
        }

        void Line(int c, Vector3 a, Vector3 b, float r) => Spar(c, a, b, r, r, 4);

        readonly List<int> bankFaces = new List<int>();
        readonly List<int> seaFaces = new List<int>();
        readonly List<int>[] rockFaces = new List<int>[Palette.Length];

        static float Shelf(float x, float z)
        {
            float side = Mathf.Max(0,-StrandLimit(z)-x);
            float end = Mathf.Max(0,z-27.2f);
            float cut = Mathf.Max(side*(.23f+.052f*Mathf.Sin(.71f*z)+.023f*Mathf.Sin(1.36f*z)),
                                  end*(.137f-.021f*Mathf.Sin(1.4f*x)));
            float ridge = Mathf.Max(0,x-4.06f)*(1-Mathf.Clamp01((z-5)*.044f));
            float ripples = .007f*(Mathf.Sin(x*4.6f+z*1.62f)+Mathf.Sin(z*4.1f-x*1.13f));
            return ripples - cut + ridge*(.13f+.065f*Mathf.Sin(1.62f*z));
        }

        static int GridFaces(List<int> faces, int start, int nx, int nz)
        {
            for (int j=0; j<nz; j++)
            for (int i=0; i<nx; i++)
            {
                int a=start+i+j*(nx+1), b=a+nx+1;
                faces.Add(a); faces.Add(b); faces.Add(b+1);
                faces.Add(a); faces.Add(b+1); faces.Add(a+1);
            }
            return (nx+1)*(nz+1);
        }

        static float Spread(int i, int start, int end, float origin, float step)
        {
            float outside = i - Mathf.Clamp(i,start,end);
            return origin + i*step + outside*Mathf.Abs(outside)*.183f;
        }

        void Terrain()
        {
            const int nx=56, nz=130;
            for(int j=0;j<=nz;j++)
            for(int i=0;i<=nx;i++)
            {
                float x=-7.5f+i*.365f, z=-11+j*.335f;
                surfaces[Sand].Add(P(x,Shelf(x,z),z));
            }
            GridFaces(bankFaces,0,nx,nz);
            // Vertex spacing increases offshore. No terrain depth capture or second camera.
            const int across=98, along=135;
            for(int j=0;j<=along;j++)
            for(int i=0;i<=across;i++)
                surfaces[Sea].Add(P(Spread(i,19,81,-26,.431f),-.24f,Spread(j,13,115,-16,.468f)));
            GridFaces(seaFaces,0,across,along);
        }

        // Share adjacent vertices so lighting wraps around the worn edges. Nearby
        // outcrops get more rings than the shingle and distant silhouettes.
        void RockMass(int c,Vector3 p,Vector3 radius)
        {
            bool near = p.z < 38 && p.x > 0;
            int sides = radius.x>2 ? (near ? 19 : 13) : radius.x>.21f ? 10 : 6;
            int layers = sides==19 ? 8 : sides==13 ? 5 : sides==10 ? 4 : 2;
            float tilt = R(-.19f,.19f), phase = R(-2,2), shear=R(-.15f,.15f);
            var verts=surfaces[c];
            if(rockFaces[c]==null) rockFaces[c]=new List<int>();
            var faces=rockFaces[c];
            int start=verts.Count;
            verts.Add(p-Y*radius.y);
            verts.Add(p+Vector3.Scale(P(tilt*.7f,1,shear),radius));
            for(int j=0;j<layers;j++)
            {
                float y = layers==2 ? -.28f+.79f*j : -.64f+1.57f*j/(layers-1);
                float radial = Mathf.Sqrt(Mathf.Max(.01f,1-y*y));
                int ring=verts.Count;
                for(int i=0;i<sides;i++)
                {
                    float a=i*(2*Mathf.PI/sides)+phase+.047f*Mathf.Sin(2*j);
                    float strata=.071f*Mathf.Sin(3*a+y+phase)+.048f*Mathf.Sin(5*a-2*y);
                    float w=radial*(.946f+strata+R(-.073f,.073f));
                    float x=w*Mathf.Cos(a), z=w*Mathf.Sin(a);
                    float up=y+tilt*x*.73f+shear*z*.45f+R(-.048f,.048f);
                    verts.Add(p+Vector3.Scale(P(x+tilt*y,up,z+y*shear),radius));
                    int a0=ring+i, a1=ring+(i+1)%sides;
                    if(j==0){faces.Add(a0); faces.Add(a1); faces.Add(start);}
                    else
                    {
                        faces.Add(a0-sides);faces.Add(a0);faces.Add(a1);
                        faces.Add(a0-sides);faces.Add(a1);faces.Add(a1-sides);
                    }
                    if(j==layers-1){faces.Add(a0);faces.Add(start+1);faces.Add(a1);}
                }
            }
        }

        static float StrandLimit(float z) =>
            4.10f+.52f*(.5f+.5f*Mathf.Sin(z*.54f))+.25f*(.5f+.5f*Mathf.Sin(z*1.11f));

        // Thin shelves of broken slate. Closely spaced edge rings catch the sky
        // while the broad upper planes dip landward under the beach shingle.
        void Ledge(int c,float x,float z,float rx,float rz,float crest,float rake)
        {
            const int count=9;
            var verts=surfaces[c];
            if(rockFaces[c]==null) rockFaces[c]=new List<int>();
            var faces=rockFaces[c];
            int cap=verts.Count;
            verts.Add(P(x,crest,z));
            float phase=R(-.3f,.3f), lean=R(-.11f,.11f);
            for(int i=0;i<count;i++)
            {
                float a=i*2*Mathf.PI/count+phase+R(-.13f,.13f);
                float dx=rx*Mathf.Cos(a)*R(.8f,1.05f);
                float dz=rz*Mathf.Sin(a)*R(.79f,1.05f);
                float y=crest+dz*rake-.148f*dx+R(-.053f,.014f);
                float cut=R(.55f,.88f);
                int v=verts.Count, next=cap+1+4*((i+1)%count);
                verts.Add(P(x+dx*cut,y-.014f,z+dz*cut));
                verts.Add(P(x+dx*.92f,y-.073f,z+dz*.93f));
                verts.Add(P(x+dx,y-R(.14f,.24f),z+dz));
                verts.Add(P(x+dx*1.09f+lean,-1.21f,z+dz*1.09f));
                faces.Add(v);faces.Add(cap);faces.Add(next);
                for(int j=0;j<3;j++)
                {
                    faces.Add(v+j+1);faces.Add(v+j);faces.Add(next+j);
                    faces.Add(v+j+1);faces.Add(next+j);faces.Add(next+j+1);
                }
            }
        }

        void Breaker(float x,float z,float rx,float rz,float height,float rake)
        {
            Ledge(Shale,x,z,rx*.81f,rz*.68f,height,rake);
            Ledge(Rock,x-.16f,z+.64f*rz,rx*.55f,rz*.39f,height*.54f-.064f,rake);
            Ledge(Shale,x+.15f,z-.54f*rz,rx*.52f,rz*.45f,height*.45f,-.05f);
            for(int i=0;i<19;i++)
            {
                float a=i*2.4f, u=x+Mathf.Cos(a)*rx*R(.75f,1.29f);
                float v=z+Mathf.Sin(a)*rz*R(.72f,1.36f);
                float w=R(.073f,.334f);
                RockMass(i%4==0?Rock:Shale,P(u,Mathf.Max(-.42f,Shelf(u,v)),v),P(w,w*R(.43f,.94f),w*1.42f));
            }
            // The existing translucent batch carries spray. Only the tide shader
            // and this pass animate it, with no particle GameObjects or CPU updates.
            var lip=P(x-.74f*rx,-.194f,z);
            for(int i=0;i<100;i++)
            {
                // Keep the rock placement seed in sync with CoastExport.
                float size=i<6 ? R(.81f,1.34f) : R(.009f,.041f);
                float card=(i<6 ? 3 : 4)+R(.01f,.99f);
#if UNITY_5_3_OR_NEWER
                flame.Add(lip,size,card);
#endif
            }
        }

        public void Surf()
        {
            Breaker(-5.68f,3.29f,.95f,1.52f,.174f,-.136f);
            Breaker(-6.44f,12.63f,1.36f,2.04f,.332f,.086f);
            Breaker(-5.91f,20.1f,1.12f,1.56f,.104f,-.14f);
        }

        void Spall(Vector3 foot, float extent, float height)
        {
            // Dark strands of charred driftwood have uneven ends and broken fibres.
            float a=R(0,Mathf.PI*2);
            var grain=P(Mathf.Cos(a),0,Mathf.Sin(a));
            var across=P(-grain.z,0,grain.x);
            var tip=foot+grain*extent+Y*height;
            float r=R(.026f,.073f);
            Spar(Tar,foot,tip,r,.70f*r,6);
            for(int i=0;i<3;i++)
            {
                var chip=tip+across*R(-r*.5f,r*.5f);
                Spar(i==1?Wood:Stone,chip,chip+grain*R(.042f,.21f)+Y*R(.01f,.069f),.034f,0);
            }
        }

        void Drift()
        {
            // Debris is deposited in clumps with bare, reflective patches between.
            for(int i=0;i<83;i++)
            {
                float z=R(-6,30);
                float x=i%5==1 ? R(-3.5f,3.5f) : i%2==0 ? R(4.46f,7.7f) : -StrandLimit(z)-R(.07f,1.16f);
                int count=(int)R(3,15);
                for(int j=0;j<count;j++)
                {
                    float tx=x+R(-.4f,.4f),tz=z+R(-.74f,.74f);
                    float w=R(.015f,Mathf.Abs(tx)>4.23f ? .172f:.063f);
                    RockMass(i%3==0?Silt:Gravel,P(tx,Shelf(tx,tz)-.005f,tz),P(w,w*R(.26f,.56f),w*R(.68f,1.46f)));
                }
            }
            for(int i=0;i<39;i++)
            {
                float x=R(4.86f,8.34f),z=R(-6,26);
                var foot=P(x,Shelf(x,z)-.046f,z);
                for(int k=0;k<14;k++)
                {
                    var basePt=foot+P(R(-.18f,.18f),0,R(-.16f,.16f));
                    var top=basePt+P(R(-.18f,.034f),R(.1f,.36f),R(-.07f,.23f));
                    var dir=P(.011f,0,R(-.011f,.011f));
                    var mid=Vector3.Lerp(basePt,top,.61f)+Y*.063f;
                    Cloth(Herb,basePt-dir,mid-dir*.68f,mid+dir*.68f,basePt+dir);
                    Tri(Herb,mid-dir*.68f,top,mid+dir*.68f);
                }
            }
            for(int i=0;i<31;i++)
            {
                float x=i%4==0 ? R(-5.72f,-4.59f):R(5.46f,7.11f),z=R(-5,24);
                Spall(P(x,Shelf(x,z)+.013f,z),R(.19f,.88f),R(-.086f,.15f));
            }
        }

        void Spur(float x,float z,float width,float length,float height,int pieces)
        {
            for(int i=0;i<pieces;i++)
            {
                float u=R(-1,1),v=R(-1,1);
                float r=R(.22f,.92f)*(1-.46f*Mathf.Abs(u));
                float sx=width*r,sz=length*r*R(.41f,.93f);
                float tx=Mathf.Max(4.36f+sx*1.21f,x+width*u),tz=z+length*v;
                float h=height*(1-.52f*Mathf.Abs(v))*(.22f+.93f*r);
                RockMass(i%3==0 ? Rock:Shale,P(tx,Shelf(tx,tz)-.15f*h,tz),P(sx,h,sz));
            }
        }

        public void Shore()
        {
            Terrain();
            Drift();
            // The seaward skyline is deliberately open. Only close headlands break
            // the horizon, allowing the distant city in the sky matte to remain visible.
            Spur(8.1f,-2.8f,3.14f,3.38f,2.75f,19);
            Spur(6.54f,1.24f,1.61f,1.54f,1.28f,9);
            Spur(10.15f,8.02f,3.86f,3.57f,1.96f,13);
            Spur(5.72f,7.76f,1.06f,1.75f,.73f,9);
            Spur(8.91f,18.2f,2.67f,3.92f,1.25f,14);
            Spur(7.74f,25.6f,2.45f,2.02f,.82f,9);
            for(int i=0;i<48;i++)
            {
                float z=R(-7,28);
                float w=R(.12f,.57f);
                float x=i%4==0 ? -StrandLimit(z)-R(.42f,1.22f) : R(4.91f,8.25f);
                RockMass(i%2==0?Shale:Rock,P(x,Shelf(x,z)-.06f,z),P(w,w*R(.39f,.95f),w*R(.7f,1.5f)));
            }
        }

#if UNITY_5_3_OR_NEWER
        // Share vertices only within a single loft. Plank seams stay sharp while
        // the bundled canvas, mast and curved stem have continuously varying normals.
        readonly List<int>[] boarding=new List<int>[Palette.Length];
        readonly int[] boardingEnd=new int[Palette.Length];

        void BoardingShip(Vector3 origin,float yaw,float scale)
        {
            const float tau=2*Mathf.PI;
            var rotation=Quaternion.Euler(0,yaw,0);
            void Loft(int mat,int steps,int sides,bool closed,System.Func<float,float,Vector3> surface)
            {
                var verts=surfaces[mat];
                if(boarding[mat]==null)
                {
                    boarding[mat]=new List<int>();
                    for(int j=0;j<verts.Count;j++)boarding[mat].Add(j);
                }
                var idx=boarding[mat];
                int stride=closed?sides:sides+1;
                for(int j=0;j<=steps;j++)
                {
                    int offset=verts.Count;
                    float t=(float)j/steps;
                    for(int k=0;k<stride;k++)
                        verts.Add(origin+rotation*surface(t,(float)k/sides)*scale);
                    if(j==0)continue;
                    for(int k=0;k<sides;k++)
                    {
                        int a=offset-stride+k,b=offset-stride+(k+1)%stride;
                        idx.Add(a);idx.Add(b);idx.Add(b+stride);
                        idx.Add(a);idx.Add(b+stride);idx.Add(a+stride);
                    }
                }
                boardingEnd[mat]=verts.Count;
            }

            void Seal(int mat,int ring,int sides,bool end)
            {
                // Duplicate the edge for a hard end-grain normal.
                var verts=surfaces[mat];
                var idx=boarding[mat];
                int first=verts.Count;
                for(int k=0;k<sides;k++)verts.Add(verts[ring+k]);
                for(int k=1;k<sides-1;k++)
                {
                    idx.Add(first);
                    idx.Add(first+(end?k:k+1));
                    idx.Add(first+(end?k+1:k));
                }
                boardingEnd[mat]=verts.Count;
            }

            void Sweep(int mat,int steps,int sides,System.Func<float,Vector3> curve,float from,float to)
            {
                int start=surfaces[mat].Count;
                Vector3 radial=Y,other=X,p=Vector3.zero;
                Loft(mat,steps,sides,true,(t,f)=>{
                    if(f==0)
                    {
                        p=curve(t);
                        var tangent=(curve(Mathf.Min(1,t+.003f))-curve(Mathf.Max(0,t-.003f))).normalized;
                        other=Vector3.Cross(tangent,radial);
                        if(other.sqrMagnitude<.0001f)other=Vector3.Cross(tangent,Z);
                        other.Normalize();
                        radial=Vector3.Cross(other,tangent);
                    }
                    float a=f*tau;
                    return p+(radial*Mathf.Cos(a)+other*Mathf.Sin(a))*Mathf.Lerp(from,to,t);
                });
                if(from>=.04f)Seal(mat,start,sides,false);
                if(to>=.04f)Seal(mat,start+steps*sides,sides,true);
            }

            void Stay(int mat,Vector3 start,Vector3 end,float r,float sag=0)
            {
                Sweep(mat,sag>0?10:1,7,t=>Vector3.Lerp(start,end,t)-Y*(4*sag*t*(1-t)),r,r);
            }

            // The deck lip and beam coincide with the boarding plank and cut line.
            Vector3 Frame(float t,float side,float h)
            {
                float u=2*t-1,bow=u*u*u*u;
                float w=1.36f*(1-.83f*u*u-.15f*bow)*(.33f+.67f*Mathf.Sqrt(h));
                return P(side*w,-.64f+1.63f*h+(u<0?.84f:.71f)*bow,u*(5.45f+.55f*h));
            }
            const int bays=36;
            for(int j=0;j<10;j++)
            {
                float start=j*.2f-1;
                Loft(j%3==0?Stone:Wood,bays,1,false,(t,f)=>Frame(t,start+.197f*(1-f),.829f));
            }
            for(int j=0;j<10;j++)
            {
                float t=.106f+j*.087f;
                var a=Frame(t,-.935f,.857f);
                var b=Frame(t,.935f,.857f);
                Loft(j%3==0?Wood:Stone,1,10,true,(s,f)=>
                    Vector3.Lerp(a,b,s)+P(0,.044f*Mathf.Cos(f*tau),.116f*Mathf.Sin(f*tau)));
            }
            var masthead=P(0,5.48f,0);
            // The spare line lives on deck, never crossing the boarding plank.
            Sweep(Flax,88,6,t=>{
                float a=tau*4*t;
                float r=.122f+.171f*t;
                var p=Frame(.236f+.078f*r*Mathf.Sin(a),0,.834f);
                return p+P(.14f+r*Mathf.Cos(a),.019f+.004f*t,0);
            },.019f,.019f);
            for(int side=-1;side<=1;side+=2)
            {
                // Cambered planks sit slightly proud of the seam below them.
                for(int j=0;j<8;j++)
                {
                    float start=j*.125f;
                    int mat=j<2?Tar:j==6?Red:j%2==0?Stone:Wood;
                    Loft(mat,bays,3,false,(t,f)=>{
                        float v=side>0?f:1-f;
                        return Frame(t,side,start+.125f*v)+X*(side*.014f*Mathf.Sin(v*Mathf.PI));
                    });
                    if(j>=5)Sweep(Tar,bays,5,t=>Frame(t,side,start),.012f,.012f);
                }
                Loft(Stone,bays,2,false,(t,f)=>Frame(t,.946f*side,.8f+.2f*(side>0?1-f:f)));
                Sweep(Wood,bays,10,t=>Frame(t,side,1),.072f,.072f);
                Sweep(Tar,bays,6,t=>Frame(t,side,.978f)+X*(side*.061f),.021f,.021f);
                for(int j=1;j<18;j++)
                {
                    float t=j/18f;
                    var rail=Frame(t,side,1);
                    var outboard=X*side;
                    if(j%2!=0)
                    {
                        var post=rail+outboard*.038f+Y*.075f;
                        Sweep(Stone,4,7,s=>Vector3.Lerp(Frame(t,side,.32f),post,s)
                             +outboard*(.052f*Mathf.Sin(s*Mathf.PI)),.046f,.058f);
                        Sweep(Bronze,1,8,s=>post+Y*(s*.03f),.057f,.046f);
                    }
                    var pin=Frame(t,side,.819f);
                    Sweep(Bronze,1,7,s=>pin+outboard*(.027f+.033f*s),.026f,.008f);
                    if(side<0 && j>2 && j<16)
                    {
                        var socket=Frame(t,side,.94f);
                        var paddle=socket+P(-1.17f,-.76f,-1.15f);
                        Stay(Stone,socket,paddle,.031f);
                        Stay(Wood,paddle,paddle+P(-.39f,-.25f,-.28f),.057f);
                    }
                }
                // Draw the stem into a single curved timber. A second nib closes
                // the old gap between the hooked prow and the last plank.
                Vector3 Stem(float t)=>P(0,.17f+(side<0?2.29f:1.94f)*t,
                    side*(5.53f+.71f*Mathf.Sin(t*2.13f)));
                Sweep(Stone,24,14,Stem,.16f,.093f);
                Sweep(Wood,16,10,t=>Vector3.Lerp(Frame(side>0?1:0,0,.19f),Stem(.83f),t),
                    .144f,.086f);
                Sweep(Bronze,9,14,t=>Stem(1)+P(0,.128f*Mathf.Sin(1.8f*t),-side*.19f*t*t),.097f,.044f);
                for(int j=0;j<3;j++)
                {
                    float a=.765f+j*.038f;
                    Sweep(j==1?Bronze:Tar,2,12,t=>Stem(a+t*.024f),.125f,.122f);
                }
                Stay(Tar,masthead,Stem(.69f),.021f,.092f);
                for(int j=0;j<3;j++)
                {
                    var rail=Frame(.368f+j*.137f,side,1);
                    var bed=rail+P(-.006f*side,.264f,0);
                    Stay(Tar,P(.048f*side,4.85f,0),bed,.016f,.044f);
                    Stay(Flax,bed,rail,.029f);
                    Sweep(Wood,1,9,t=>bed+Y*(.101f*t-.072f),.053f,.043f);
                }
            }

            // Tapered mast and yard, including the step, collars and lashings.
            Sweep(Wood,3,20,t=>Vector3.Lerp(P(0,.48f,0),masthead,t),.139f,.055f);
            Sweep(Stone,1,16,t=>P(0,.7f+.33f*t,0),.25f,.173f);
            for(int j=0;j<5;j++)
            {
                float y=j==0?1.04f:j==1?1.16f:j==2?4.72f:j==3?5.16f:5.435f;
                float radius=Mathf.Lerp(.14f,.058f,(y-.48f)/5)+.016f;
                Sweep(j==1||j==4?Bronze:Tar,1,14,t=>P(0,y+.052f*t,0),radius,radius);
            }
            Vector3 Yard(float u)=>P(u,4.99f+.0712f*u,-.08f);
            Sweep(Wood,2,14,t=>Yard(6.46f*t-3.23f),.049f,.049f);
            Sweep(Flax,51,6,t=>P(.148f*Mathf.Cos(30*t),4.823f+t*.154f,.148f*Mathf.Sin(30*t)),.015f,.015f);

            // A full, rolled cross-section keeps the underside visible in the
            // low-angle close-up. The cloth gathers at each binding and hangs
            // unevenly between them, with creases running back into each knot.
            Vector3 Fold(float u,float a,float offset=0)
            {
                float hang=Mathf.Abs(Mathf.Sin((u+3)*2.0943951f));
                float fullness=hang*(.913f+.136f*Mathf.Sin(2.51f*u+.74f));
                float depth=.125f+.204f*fullness;
                float fold=.024f*Mathf.Sin(5*a+2*u)+.014f*Mathf.Sin(9*a-3.8f*u);
                float wrinkle=.016f*Mathf.Sin(16*u+.9f*Mathf.Cos(a))+.009f*Mathf.Sin(27*u+a);
                float ridge=(fold+wrinkle)*(.24f+.76f*hang)+offset;
                return Yard(u)+P(.016f*hang*Mathf.Sin(2*a+u),
                    -depth+(depth+ridge)*Mathf.Cos(a),
                    (.092f+.083f*fullness+ridge)*Mathf.Sin(a)-.048f*fullness);
            }
            int rollStart=surfaces[Linen].Count;
            Loft(Linen,132,24,true,(t,f)=>Fold(6*t-3,tau*f));
            Seal(Linen,rollStart,24,false);
            Seal(Linen,rollStart+132*24,24,true);
            for(int j=-2;j<=2;j++)
            {
                float u=j*1.5f;
                Stay(Tar,masthead,Yard(u),.014f,.037f);
                for(int k=-1;k<=1;k++)
                {
                    float seam=u+.031f*k;
                    Sweep(k==0?Flax:Tar,24,6,t=>Fold(seam,t*tau,.017f),.014f,.014f);
                }
            }
            for(int side=-1;side<=1;side+=2)
            {
                var clew=Fold(3*side,Mathf.PI);
                var root=Frame(.399f,side,1);
                Stay(Flax,clew,root,.018f,.09f);
                Stay(Tar,Yard(3.16f*side),Frame(.68f,side,1),.012f,.086f);
                for(int k=0;k<3;k++)
                {
                    float u=side*(3.09f+.031f*k);
                    Sweep(Bronze,1,10,t=>Yard(u+t*side*.026f),.054f,.054f);
                }
                // Tucked hem along the lower roll.
                Sweep(Flax,68,5,t=>Fold(6*t-3,Mathf.PI+side*.45f,.004f),.009f,.009f);
            }
        }
#endif

        void Ship(Vector3 origin, float yaw, float scale, bool wreck, bool furled)
        {
#if UNITY_5_3_OR_NEWER
            // Only the moored vessel is seen close up. Its original intact
            // construction consumes no random numbers, and neither does this.
            if(!wreck && furled && origin.x>-12f)
            {
                BoardingShip(origin,yaw,scale);
                return;
            }
#endif
            var q=Quaternion.Euler(0,yaw,wreck ? -14 : 0);
            Vector3 At(float x,float y,float z) => origin+q*P(x,y,z)*scale;
            const int bays=22;
            Vector3 Hull(int i,int side,float height)
            {
                float t=2f*i/bays-1;
                float bow=t*t*t*t;
                float beam=1.36f*(1-.83f*t*t-.15f*bow);
                float width=beam*(.33f+.67f*Mathf.Sqrt(height));
                float sheer=(t<0?.84f:.71f)*bow;
                return At(side*width,-.64f+height*1.63f+sheer,t*(5.45f+.55f*height));
            }
            for(int i=0;i<bays;i++)
            {
                if(wreck && i>=8 && i<14)continue;
                var left=Hull(i,-1,.83f);
                var right=Hull(i,1,.83f);
                if(!wreck || i%3!=0)
                {
                    Quad(Tar,left,Hull(i+1,-1,.83f),Hull(i+1,1,.83f),right);
                    if(i%2==1)Line(Wood,left,right,.055f*scale);
                }
                for(int side=-1;side<=1;side+=2)
                {
                    var a=Hull(i,side,1); var b=Hull(i+1,side,1);
                    // Stagger a burnt hull's planks so the split follows the wood grain.
                    for(int k=0;k<6;k++)
                    {
                        float lo=k/6f,hi=(k+1)/6f;
                        if(wreck && (i==7||i==14) && k%2==0)continue;
                        int pigment=k<2 ? Tar : k==4 && !wreck ? Red : k%2==0 ? Wood : Stone;
                        Cloth(pigment,Hull(i,side,lo),Hull(i+1,side,lo),Hull(i+1,side,hi),Hull(i,side,hi));
                        if(k==3||k==5)
                            Line(Tar,Hull(i,side,lo),Hull(i+1,side,lo),.022f*scale);
                    }
                    if(wreck || i%2==0)
                    {
                        float exposed=wreck?R(.05f,.43f):.073f;
                        var upr=a+q*P(side*.07f,exposed,0)*scale;
                        Line(Stone,Hull(i,side,.126f),upr,.061f*scale);
                        if(wreck)
                            Spar(Wood,upr,upr+q*P(.042f,R(.028f,.147f),-.08f),.041f,0);
                    }
                    Line(Stone,a,b,.066f*scale);
                    if(!wreck && i>3 && i<18 && !(furled && side==1))
                    {
                        var socket=Hull(i,side,.94f);
                        var blade=socket+q*P(side*1.17f,-.76f,-1.15f)*scale;
                        Line(Stone,socket,blade,.032f*scale);
                        Line(Wood,blade,blade+q*P(side*.39f,-.25f,-.28f)*scale,.062f*scale);
                    }
                }
            }
            if(wreck)
            {
                for(int j=0;j<17;j++)
                {
                    int end=j%2==0 ? 8:14,side=j%4<2?-1:1;
                    var rim=Hull(end,side,R(.44f,1));
                    Spar(j%3==0 ? Wood : Tar,rim,rim+q*P(R(-.14f,.14f),R(-.22f,.36f),
                        (end==8?1:-1)*R(.22f,1.37f)),.079f,.012f);
                }
                return;
            }
            for(int side=-1;side<=1;side+=2)
            {
                var last=At(0,.17f,side*5.53f);
                for(int j=1;j<=9;j++)
                {
                    float t=j/9f;
                    var stem=At(0,.17f+(side<0 ? 2.29f:1.94f)*t,side*(5.53f+.71f*Mathf.Sin(t*2.13f)));
                    Spar(Stone,last,stem,(.16f-.072f*t)*scale,(.15f-.072f*t)*scale,6);
                    last=stem;
                }
                Spar(Bronze,last,last+q*P(0,.112f,-side*.181f)*scale,.09f*scale,.065f*scale,7);
            }
            var tip=At(0,5.48f,0);
            Spar(Stone,At(0,.5f,0),tip,.139f*scale,.055f*scale,9);
            Line(Wood,At(-3.23f,4.76f,-.08f),At(3.23f,5.22f,-.08f),.046f*scale);
            // Drape folded linen between the clew lines. Each stitch stays on the canvas.
            Vector3 Canvas(float u,float t)
            {
                float slot=Mathf.Abs(Mathf.Sin((u+3)*2.094395f));
                float mid=.997f-u*u/9.1f;
                float fill=furled ? .29f+.41f*slot : 1.86f+.44f*mid;
                float crease=Mathf.Sin(u*14.1f+.56f*t);
                float belly=Mathf.Sin(Mathf.PI*t)*(.27f+.73f*mid);
                return At(u,4.99f+.0712f*u-t*fill+.046f*t*crease,
                    -.08f-(furled?.28f:.63f)*belly+.047f*crease*t);
            }
            for(int k=0;k<36;k++)
            {
                float u=-3+k/6f;
                for(int j=0;j<5;j++)
                {
                    float t=j*.2f;
                    Cloth(Linen,Canvas(u,t),Canvas(u+1/6f,t),Canvas(u+1/6f,t+.2f),Canvas(u,t+.2f));
                }
            }
            for(int k=-2;k<=2;k++)
            {
                float u=k*1.5f;
                var rim=Canvas(u,0);
                Line(Tar,tip,rim,.014f*scale);
                for(int j=0;j<4;j++)
                    Line(Flax,Canvas(u,j*.25f),Canvas(u,(j+1)*.25f),.018f*scale);
            }
            for(int side=-1;side<=1;side+=2)
            {
                Line(Tar,tip,At(0,1.66f,side*5.67f),.021f*scale);
                for(int j=0;j<3;j++)
                    Line(Tar,At(.03f*side,4.85f,0),Hull(8+3*j,side,1),.014f*scale);
                Line(Flax,Canvas(3*side,.92f),At(side*1.24f,1,-1.21f),.021f*scale);
            }
        }

        void Pyre(float x,float z,float scale)
        {
            var p=P(x,Shelf(x,z)+.036f,z);
            for(int i=0;i<17;i++)
            {
                float a=i*2*Mathf.PI/17+.142f*Mathf.Sin(i*2.1f+z);
                var edge=P(Mathf.Cos(a),0,Mathf.Sin(a));
                float w=R(.06f,.17f)*scale;
                var ring=p+edge*R(.38f,.66f)*scale;
                RockMass(i%2==0 ? Gravel:Silt,P(ring.x,Shelf(ring.x,ring.z),ring.z),P(w,w*.78f,w*1.37f));
                if(i%2==0)
                {
                    float width=(.079f+.027f*Mathf.Sin(a*4.3f))*scale;
                    var log=p+edge*R(.51f,.93f)*scale;
                    log=P(log.x,Shelf(log.x,log.z)+width*.74f,log.z);
                    var end=p-edge*R(.14f,.38f)*scale+Y*R(.115f,.43f)*scale;
                    end+=P(-edge.z,0,edge.x)*(.23f*scale*Mathf.Sin(3*a));
                    Spar(i%4==0 ? Tar:Stone,log,end,width,.69f*width,7);
                    Spar(Wood,log,log+edge*.028f,.91f*width,.67f*width,7);
                    Spar(Tar,end,end-edge*(1.41f*width)+Y*.035f,.62f*width,.113f*width,5);
                }
            }
            Fire(p+.078f*scale*Y,.71f*scale,true);
            Fire(p+P(-.248f,.049f,.139f)*scale,.388f*scale,false);
            Fire(p+P(.21f,.057f,-.256f)*scale,.47f*scale,false);
        }

        void Beacon(Vector3 foot)
        {
            // Iron fire basket straddling three oak spars at the gangway.
            var basin=foot+.87f*Y;
            for(int i=0;i<3;i++)
            {
                var d=P(Mathf.Cos(i*2.0944f),0,Mathf.Sin(i*2.0944f));
                Spar(Stone,foot+.34f*d-.12f*Y,basin+.068f*d,.044f,.027f,7);
            }
            Spar(Tar,basin-.16f*Y,basin+.04f*Y,.117f,.224f,15);
            Spar(Bronze,basin+.023f*Y,basin+.052f*Y,.232f,.232f,15);
            for(int i=0;i<10;i++)
            {
                float a=i*.6283f;
                var d=P(Mathf.Cos(a),0,Mathf.Sin(a));
                Line(Tar,basin+.21f*d,basin+.243f*d+.173f*Y,.011f);
            }
            Fire(basin,.316f,true);
        }

        public void Fleet()
        {
            // The only vessel inside the player's reach has bundled sails.
            Ship(P(-7.39f,-.26f,25.44f),24,.72f,false,true);
            Ship(P(-24.9f,-.31f,43.82f),-69,.84f,false,true);
            Ship(P(-44.61f,-.28f,63.1f),58,.58f,false,false);
            Ship(P(6.37f,-.11f,14.82f),-12,.91f,true,false);
            for(int i=0;i<10;i++)
                Box(i%3==0 ? Tar:Wood,P(-4.29f-.237f*i,.03f+.042f*i,25),P(.229f,.087f,1.26f),R(-2.3f,2.3f),-10);
            for(int side=-1;side<=1;side+=2)
                Line(Tar,P(-4.16f,-.02f,25+.49f*side),P(-6.65f,.36f,25+.49f*side),.067f);
            Beacon(P(-4.52f,-.028f,23.98f));
            var bollard=P(-4.52f,-.18f,26.08f);
            Spar(Tar,bollard,bollard+.93f*Y,.136f,.111f,9);
            for(int i=0;i<4;i++)
                Spar(Flax,bollard+Y*(.63f+i*.053f),bollard+Y*(.68f+i*.053f),.145f,.145f,7);
#if !UNITY_5_3_OR_NEWER
            // The native interaction replaces this export-only static line.
            var line=bollard+.74f*Y;
            for(int i=1;i<=6;i++)
            {
                float t=i/6f;
                var end=Vector3.Lerp(bollard+.74f*Y,P(-6.28f,.52f,26.35f),t)-Y*(.26f*Mathf.Sin(Mathf.PI*t));
                Line(Flax,line,end,.031f);
                line=end;
            }
#endif
            Pyre(5.29f,4.77f,.91f);
            Pyre(5.43f,11.63f,1.14f);
            Pyre(6.23f,22.72f,.57f);
            Fire(P(6.63f,.89f,17.25f),.58f,true);
            for(int i=0;i<33;i++)
            {
                float x=R(5.17f,6.74f),z=R(9.95f,18.2f);
                Spall(P(x,Shelf(x,z),z),R(.46f,1.18f),R(.08f,.62f));
            }
        }

        public void Rescue()
        {
            var basePoint=P(5.56f,-.11f,14.74f);
            var broken=P(4.89f,1.61f,15.57f);
            Spar(Stone,basePoint,broken,.19f,.13f,11);
            for(int k=0;k<7;k++) Spar(Wood,broken+P(R(-.082f,.08f),0,R(-.04f,.04f)),
                broken+P(R(-.29f,.04f),R(.13f,.43f),R(-.09f,.15f)),.034f,0);
            var knot=Vector3.Lerp(basePoint,broken,.4f);
            for(int i=0;i<4;i++)
                Line(Flax,knot+Y*(.061f*i),knot+Y*(.061f*i+.049f),.218f);
            var sparA=P(4.48f,1.28f,15.12f);
            var sparB=P(7.46f,.92f,16.08f);
            Line(Stone,sparA,sparB,.083f);
            Vector3 edge=sparA+.08f*X;
            for(int i=0;i<18;i++)
            {
                var top=Vector3.Lerp(sparA,sparB,i/18f);
                var next=Vector3.Lerp(sparA,sparB,(i+1)/18f);
                var bottom=next+P(-.031f,-R(.32f,.83f),.26f+.091f*Mathf.Sin(i*1.73f));
                if(i!=5 && i!=13)Cloth(i<2 ? Red:Linen,top,next,bottom,edge);
                edge=bottom;
            }
#if !UNITY_5_3_OR_NEWER
            // Keep the static lines in the standalone web mesh export. Unity
            // supplies the moving halyard and its severed ends through RescueRig.
            var feet = P(1.73f, .055f, 14.08f);
            Line(Flax, knot, feet, .033f);
            Line(Flax, knot + .09f * Y, feet + .12f * Z, .023f);
            Line(Flax, feet, P(2.35f, .035f, 13.81f), .032f);
#endif
            var center = P(2.5f, .055f, 13.13f);
            var axis = P(-.06f, 1, -.06f).normalized;
            Spar(Bronze, center - axis * .045f, center, .47f, .49f, 24);
            Spar(Tar, center, center + .035f * axis, .436f, .41f, 24);
            Spar(Bronze, center + axis * .035f, center + axis * .075f, .36f, .23f, 20);
            Spar(Flax, center + axis * .075f, center + axis * .135f, .13f, .077f, 20);
            var q = Quaternion.FromToRotation(Y,axis);
            for(int i=0;i<20;i++)
            {
                float a=i*Mathf.PI*.10f;
                var pin=center + q*P(Mathf.Cos(a)*.393f,.037f,Mathf.Sin(a)*.393f);
                Spar(Bronze,pin,pin+axis*.013f,.017f,.013f,6);
            }
        }

        sealed class Cards
        {
            readonly List<Vector3> centers = new List<Vector3>();
            readonly List<Vector4> parameters = new List<Vector4>();
            readonly List<int> indices = new List<int>();

            public void Add(Vector3 p, float size, float seed)
            {
                int start = centers.Count;
                for (int i = 0; i < 4; i++)
                {
                    centers.Add(p);
                    parameters.Add(new Vector4(i&1,i>>1,size,seed));
                }
                indices.Add(start); indices.Add(start+2); indices.Add(start+1);
                indices.Add(start+1); indices.Add(start+2); indices.Add(start+3);
            }

            public void Upload(Transform parent, BeachMotion owner, Shader shader, Texture2D field, bool smoke)
            {
                if (centers.Count == 0 || shader == null) return;
                var obj = new GameObject(smoke ? "Cinders | smoke" : "Cinders | flame and sparks");
                obj.transform.SetParent(parent,false);
                var mesh = owner.Keep(new Mesh {name=obj.name});
                mesh.SetVertices(centers);
                mesh.SetUVs(0,parameters);
                mesh.SetTriangles(indices,0);
                var box = mesh.bounds;
                box.Expand(43);
                mesh.bounds = box;
                mesh.UploadMeshData(true);
                var mat = owner.Keep(new Material(shader){name=obj.name});
                mat.SetTexture("_Field",field);
                mat.renderQueue = smoke ? 3010 : 3020;
                obj.AddComponent<MeshFilter>().sharedMesh = mesh;
                var mr = obj.AddComponent<MeshRenderer>();
                mr.sharedMaterial=mat;
                mr.shadowCastingMode=ShadowCastingMode.Off;
                mr.receiveShadows=false;
            }
        }

        readonly Cards ash = new Cards(), flame = new Cards();

        void Fire(Vector3 p, float s, bool smoke)
        {
            flame.Add(p,s,R(.01f,.98f));
            if (smoke) ash.Add(p + Y * (.17f*s),s*1.29f,1 + R(.01f,.98f));
            for (int i=0; i<(smoke ? 31 : 4); i++)
                flame.Add(p,s,2+R(.01f,.98f));
        }

        Light Lamp(Transform parent, string name, Vector3 p, float range)
        {
            var lamp = new GameObject(name).AddComponent<Light>();
            lamp.transform.SetParent(parent,false);
            lamp.transform.localPosition = p;
            lamp.type = LightType.Point;
            lamp.color=Tint(0xff8b42);
            lamp.range=range;
            lamp.shadows=LightShadows.None;
            return lamp;
        }

        public void Finish(Transform parent)
        {
            var owner = parent.gameObject.AddComponent<BeachMotion>();
            var field = owner.Keep(BeachGrain.Generate());
            var cliff=Resources.Load<Texture2D>("Coast/Cliff");
            var strand=Resources.Load<Texture2D>("Coast/Strand");
            var weathered = Resources.Load<Shader>("Coast/Weathered");
            var tide = Resources.Load<Shader>("Coast/Tide");
            var fx = Resources.Load<Shader>("Coast/FireAndAsh");
            var fallback = Shader.Find("Universal Render Pipeline/Lit");
            for (int i=0; i<surfaces.Length; i++)
            {
                var verts = surfaces[i];
                if (verts.Count == 0) continue;
                var obj = new GameObject("Coast | " + Names[i]);
                obj.transform.SetParent(parent,false);
                var mesh = owner.Keep(new Mesh { name=obj.name });
                if (verts.Count > 65535) mesh.indexFormat=IndexFormat.UInt32;
                mesh.SetVertices(verts);
                if (i == Sea || i == Sand) mesh.SetTriangles(i == Sea ? seaFaces : bankFaces,0);
#if UNITY_5_3_OR_NEWER
                else if(boarding[i]!=null)
                {
                    // The other vessels and props append independent triangles
                    // after this vessel, using the same material batch as before.
                    for(int j=boardingEnd[i];j<verts.Count;j++)boarding[i].Add(j);
                    mesh.SetTriangles(boarding[i],0);
                }
#endif
                else if(rockFaces[i] != null) mesh.SetTriangles(rockFaces[i],0);
                else
                {
                    var indices = new int[verts.Count];
                    for (int j=0; j<indices.Length; j++) indices[j]=j;
                    mesh.SetTriangles(indices,0);
                }
                if (i != Sea) mesh.RecalculateNormals();
                else
                {
                    var bounds = mesh.bounds;
                    bounds.Expand(1);
                    mesh.bounds = bounds;
                }
                mesh.UploadMeshData(true);
                obj.AddComponent<MeshFilter>().sharedMesh=mesh;
                var shader = i==Sea ? tide : weathered;
                var mat = owner.Keep(new Material(shader!=null && shader.isSupported ? shader : fallback){name=obj.name});
                if (mat.HasProperty("_Field")) mat.SetTexture("_Field",field);
                if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor",Tint(Palette[i]));
                if (mat.HasProperty("_Finish")) mat.SetVector("_Finish",Finishes[i]);
                var photo=i==Sand ? strand:cliff;
                if (photo!=null && mat.HasProperty("_CoastPhoto"))
                {
                    photo.wrapMode=TextureWrapMode.Repeat;
                    photo.filterMode=FilterMode.Trilinear;
                    photo.anisoLevel=4;
                    mat.SetTexture("_CoastPhoto",photo);
                    mat.SetFloat("_CoastDetail",1);
                }
                var renderer = obj.AddComponent<MeshRenderer>();
                renderer.sharedMaterial=mat;
                if (i==Sea || i==Sand || i==Gravel || i==Herb) renderer.shadowCastingMode=ShadowCastingMode.Off;
            }
            ash.Upload(parent,owner,fx,field,true);
            flame.Upload(parent,owner,fx,field,false);
            RenderSettings.ambientMode=AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=Tint(0x98b6d1);
            RenderSettings.ambientEquatorColor=Tint(0x687385);
            RenderSettings.ambientGroundColor=Tint(0x403730);
            RenderSettings.fog=true;
            RenderSettings.fogMode=FogMode.Linear;
            RenderSettings.fogColor=Tint(0x455b70);
            RenderSettings.fogStartDistance=17;
            RenderSettings.fogEndDistance=116;
            var dawn=new GameObject("Before dawn").AddComponent<Light>();
            dawn.transform.SetParent(parent,false);
            dawn.type=LightType.Directional;
            dawn.transform.localRotation=Quaternion.LookRotation(P(.29f,-.41f,-1));
            dawn.color=Tint(0xb4d0f5);
            dawn.intensity=.97f;
            dawn.shadows=LightShadows.Hard;
            dawn.shadowStrength=.63f;
            owner.Lamps(Lamp(parent,"Wreck glow",P(4.91f,1.26f,11.63f),6.7f),
                        Lamp(parent,"Ember glow",P(4.79f,1.06f,4.77f),6.9f));
        }
    }
}
