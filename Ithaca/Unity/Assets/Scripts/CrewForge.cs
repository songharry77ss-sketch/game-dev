using System;
using System.Collections.Generic;
using UnityEngine;

public sealed partial class Crew
{
    sealed partial class Forge
    {
        const int Skin=0, Tan=1, Hair=2, Beard=3, Eye=4, Linen=5, Sole=6, Belt=7;
        const int Hide=8, Blood=9, Wine=10, Sea=11, Deep=12, Night=13, Blue=14, Faded=15;
        const int Bronze=16, Brass=17, Gold=18, Steel=19, Iron=20, Blade=21, Silver=22, Shade=23;
        const int Tile=128;
        static readonly int[] Pigments={
            0xa76f51,0x804a38,0x181515,0x2c201a,0x151316,0xb7aa92,0x241b1a,0x442d24,
            0x68442d,0x5d2028,0x321821,0x28575b,0x1b3940,0x25242a,0x18252f,0x674139,
            0x896343,0xa27a4d,0xc7a36c,0x3d4852,0x252b32,0x9da8a9,0xcfcfc5,0x59412a
        };

        // Bilinear value noise at powers of two. A single random table makes
        // staining and wear correlate at several scales without per-pixel GC.
        static float Grain(float[] table,int x,int y,int shift)
        {
            int cell=1<<shift, a=x>>shift, b=y>>shift;
            int id=a+(b<<7);
            float u=(x&(cell-1))/(float)cell, v=(y&(cell-1))/(float)cell;
            u=u*u*(3-2*u);v=v*v*(3-2*v);
            float x0=table[id]+u*(table[id+1]-table[id]);
            float x1=table[id+128]+u*(table[id+129]-table[id+128]);
            return x0+v*(x1-x0);
        }

        // Each tile has matching albedo and metal/gloss. Pits and rubbed
        // scratches therefore interrupt the metal highlights as well as hue.
        public static Material Surface()
        {
            var shader=Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var material=new Material(shader){name="Aegean | hammered bronze, wool and hide"};
            const int size=Tile*8;
            var basePixels=new Color32[size*Tile*4];
            var glossPixels=new Color32[basePixels.Length];
            var rng=new System.Random(1982);
            float[] noise=new float[Tile*Tile];
            for(int tile=0;tile<Pigments.Length;tile++)
            {
                int rgb=Pigments[tile];
                bool metal=tile>=Bronze, cloth=tile>=Blood && tile<=Faded || tile==Linen;
                bool patina=tile==Bronze || tile==Brass || tile==Shade;
                bool flesh=tile==Skin || tile==Tan, hair=tile==Hair || tile==Beard;
                for(int k=0;k<noise.Length;k++)noise[k]=(float)rng.NextDouble()-.5f;
                for(int y=0;y<Tile;y++)
                for(int x=0;x<Tile;x++)
                {
                    int idx=(y+(tile/8)*Tile)*size+x+(tile%8)*Tile;
                    float grain=noise[x+y*Tile], fine=Grain(noise,x,y,1), mid=Grain(noise,x,y,3);
                    float bloom=Grain(noise,x,y,5)+mid*.61f+fine*.38f;
                    float light=.98f+.12f*grain+.11f*fine+.08f*bloom;
                    float gloss=.285f+fine*.1f, alloy=0, tarnish=0, warm=0;
                    if(metal)
                    {
                        float abrasion=Grain(noise,x,y,2)*.4f+grain*.5f;
                        float rim=Mathf.Clamp01((Mathf.Abs(y-64)-52)*.13f);
                        float wet=Mathf.Clamp01((mid+fine*.36f-.13f)*3f);
                        float pit=grain<-.42f && fine<-.09f?.25f:0;
                        float score=Mathf.Abs(S(x*.139f+y*.326f+bloom*.62f));
                        float scrape=score<.14f && mid>.079f ? .18f:0;
                        tarnish=patina?Mathf.Clamp01((bloom+abrasion-.365f)*1.38f):0;
                        light+=abrasion*.36f+rim*.17f+scrape-pit-wet*.052f;
                        alloy=(tile==Blade || tile==Silver?.79f:.63f)*(1-tarnish)*(1-pit);
                        gloss=(tile==Blade || tile==Silver?.713f:.463f)+wet*.195f
                             +abrasion*.22f+scrape*.76f+rim*.12f-tarnish*.29f-pit*.65f;
                    }
                    else if(flesh)
                    {
                        float freckle=grain<-.43f && fine<-.12f?.158f:0;
                        float salt=Mathf.Clamp01((mid+grain*.23f-.14f)*2.25f);
                        light+=bloom*.097f+mid*.083f-freckle;
                        warm=10*bloom+4*S(y*.08f);
                        gloss=.285f+salt*.172f+grain*.086f;
                    }
                    else if(hair)
                    {
                        float strand=C(x*1.19f+S(y*.083f)*1.9f+mid*.74f);
                        light+=strand*.19f+mid*.37f;
                        gloss=.24f+.115f*strand+.08f*mid;
                    }
                    else if(cloth)
                    {
                        float twill=((x+y/2)%4<2?.075f:-.06f);
                        light+=twill+mid*.18f+bloom*.16f;
                        if(tile==Blood || tile==Wine)
                            light-=Mathf.Clamp01((y-81)*.022f)*(.23f+bloom*.37f);
                        gloss=.15f+.091f*mid;
                    }
                    byte Tint(float n,int pat) => (byte)Mathf.Clamp(Mathf.Lerp(n,pat,tarnish),0,255);
                    basePixels[idx]=new Color32(Tint((rgb>>16)*light+warm,46),
                        Tint(((rgb>>8)&255)*light-warm*.35f,85),Tint((rgb&255)*light,70),255);
                    glossPixels[idx]=new Color32((byte)(255*alloy),0,0,(byte)(255*Mathf.Clamp01(gloss)));
                }
            }
            Texture2D Map(Color32[] pixels,bool linear)
            {
                var texture=new Texture2D(size,Tile*4,TextureFormat.RGBA32,true,linear);
                texture.name=linear?"Burnish":"Dyestuffs";
                texture.anisoLevel=4;
                texture.SetPixels32(pixels);
                texture.Apply(true,true);
                return texture;
            }
            var albedo=Map(basePixels,false);
            material.mainTexture=albedo;
            if(material.HasProperty("_BaseMap")) material.SetTexture("_BaseMap",albedo);
            if(material.HasProperty("_MetallicGlossMap"))
            {
                material.SetTexture("_MetallicGlossMap",Map(glossPixels,true));
                material.EnableKeyword("_METALLICGLOSSMAP");
                material.EnableKeyword("_METALLICSPECGLOSSMAP");
            }
            if(material.HasProperty("_Smoothness")) material.SetFloat("_Smoothness",1);
            if(material.HasProperty("_GlossMapScale")) material.SetFloat("_GlossMapScale",1);
            return material;
        }

        readonly List<Vector3> vertices=new List<Vector3>(36000);
        readonly List<Vector2> uv=new List<Vector2>(36000);
        readonly List<BoneWeight> skin=new List<BoneWeight>(36000);
        readonly List<int> triangles=new List<int>(150000);
        readonly Vector3[] origin;
        readonly Matrix4x4[] binds;
        readonly bool armored, enemy;
        readonly int plate, trim, cloth, dark;
        int bone;
        const float Tau=Mathf.PI*2;

        public Forge(Transform[] bones,Transform root,bool equipped,bool foe)
        {
            armored=equipped; enemy=foe;
            plate=foe?Steel:Bronze;
            trim=foe?Shade:Brass;
            cloth=foe?Night:equipped?Blood:Sea;
            dark=foe?Night:equipped?Wine:Deep;
            origin=new Vector3[bones.Length];
            binds=new Matrix4x4[bones.Length];
            for(int i=0;i<bones.Length;i++)
            {
                binds[i]=bones[i].worldToLocalMatrix*root.localToWorldMatrix;
                origin[i]=root.InverseTransformPoint(bones[i].position);
            }
        }

        public Mesh Build(string label)
        {
            Torso();
            Face();
            for(int i=0;i<2;i++) Limbs(i);
#if UNITY_5_3_OR_NEWER
            // Aboard ship the captain needs both hands on the tiller.
            // The blade and shield occupy the final contiguous index range.
            if(armored && !enemy) deckIndices=triangles.Count;
#endif
            if(armored){ Shield(); Sword(); }
            var mesh=new Mesh { name=label+" | articulated panoply" };
            if(vertices.Count>65534) mesh.indexFormat=UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.SetVertices(vertices);
            mesh.SetUVs(0,uv);
#if UNITY_5_3_OR_NEWER
            // Store the head's bind coordinates alongside the atlas. These
            // remain stable under skinning, including the knock-back poses.
            // The two guards share a mesh, so the rear guard is distinguished
            // in the shader by the existing per-renderer uniform.
            var details=new List<Vector4>(vertices.Count);
            float actor=enemy ? 4:armored ? 2:3;
            var headAt=origin[Head];
            for(int i=0;i<vertices.Count;i++)
            {
                var p=vertices[i]-headAt;
                details.Add(skin[i].boneIndex0==Head ? new Vector4(p.x,p.y,p.z,actor):Vector4.zero);
            }
            mesh.SetUVs(2,details);
#endif
            mesh.SetTriangles(triangles,0);
            mesh.bindposes=binds;
            mesh.boneWeights=skin.ToArray();
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        void Point(Vector3 p,int color,float u,float v,int link=-1,float t=0)
        {
            vertices.Add(origin[bone]+p);
            uv.Add(new Vector2((color%8+.045f+u*.91f)/8,(color/8+.045f+v*.91f)/4));
            skin.Add(new BoneWeight { boneIndex0=bone,weight0=1-t,boneIndex1=link<0?bone:link,weight1=t });
        }

        void Stitch(int a,int b,int c,int d,bool reverse=false)
        {
            if(reverse){int temp=b;b=d;d=temp;}
            triangles.Add(a);triangles.Add(b);triangles.Add(c);
            triangles.Add(c);triangles.Add(d);triangles.Add(a);
        }

        void Grid(int color,int across,int rows,Func<float,float,Vector3> evaluate,bool reverse=false)
        {
            int first=vertices.Count;
            for(int j=0;j<=rows;j++)
            for(int i=0;i<=across;i++)
            {
                float u=(float)i/across,v=(float)j/rows;
                Point(evaluate(u,v),color,u,v);
                int a=first+j*(across+1)+i;
                if(i>0 && j>0) Stitch(a-across-2,a-across-1,a,a-1,reverse);
            }
        }

        // Elliptical sections are in ascending height, with local offsets to
        // place the heel, shin, scapula and brow independently of symmetry.
        readonly struct Ring
        {
            public readonly float y,w,d,z,x;
            public Ring(float height,float width,float depth,float fore,float side)
            {y=height;w=width;d=depth;z=fore;x=side;}
            public Vector3 At(float angle,float r=1) => V(x+r*w*S(angle),y,z+r*d*C(angle));
        }
        static Ring R(float y,float w,float d,float z=0,float x=0)=>new Ring(y,w,d,z,x);
        void Loft(int c,int n,params Ring[] rows)
        {
            // Keep the UV join off the face and the centre of the back.
            Grid(c,n,rows.Length-1,(u,v)=>rows[Mathf.RoundToInt(v*(rows.Length-1))].At((u+.25f)*Tau));
        }

        void Egg(int c,Vector3 pos,float w,float h,float d,int n=10,int rows=6)
        {
            Grid(c,n,rows,(u,v)=>{
                float a=Tau*u,e=(v-.5f)*3.134f;
                return pos+V(w*S(a)*C(e),h*S(e),d*C(a)*C(e));
            });
        }

        void Rod(int c,Vector3 a,Vector3 b,float r,float end=-1,int sides=7)
        {
            var q=Quaternion.FromToRotation(Vector3.up,b-a);
            if(end<0) end=r;
            Grid(c,sides,1,(u,v)=>Mix(a,b,v)+q*V(S(Tau*u),0,C(Tau*u))*Mathf.Lerp(r,end,v));
        }

        void Cord(int c,float r,params Vector3[] path)
        {
            for(int i=1;i<path.Length;i++) Rod(c,path[i-1],path[i],r,r,6);
        }
    }
}
