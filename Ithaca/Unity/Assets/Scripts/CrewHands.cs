using UnityEngine;

public sealed partial class Crew
{
    sealed partial class Forge
    {
        // Continue the arm's last section into the grip pivot. The seam
        // stays closed even when the hand turns across the forearm.
        void CloseWrist(int rim,int sides)
        {
            var socket=origin[bone+2]-origin[bone];
            int cap=vertices.Count;
            Point(socket+V(0,-.008f,0),Skin,.5f,.1f,bone+1,1);
            for(int j=0;j<=sides;j++)
            {
                var edge=vertices[rim+j]-origin[bone+2];
                var p=socket+V(edge.x*.84f,.001f,edge.z*.84f);
                int i=vertices.Count;
                Point(p,Skin,j/(float)sides,.03f,bone+1,1);
                if(j==0)continue;
                Stitch(i-1,i,rim+j,rim+j-1);
                triangles.Add(cap);triangles.Add(i);triangles.Add(i-1);
            }
        }

        // Dimensions below are millimetres in the palm frame. The shield has
        // a horizontal bar, the sword a longitudinal grip. Both use the same
        // wrist socket and the original rig, including the web export.
        Vector3 HandPoint(int side,Vector3 p)
        {
            if(side<0)p=armored?V(p.z,p.x,-p.y):V(-p.x,p.y,p.z);
            return p*.001f;
        }

        void SculptHand(int side)
        {
            // Sections across the carpus, heel and knuckle line. Raised
            // extensor tendons separate into four heads on the back.
            var rows=armored?new[]{
                R(-14,6,31,-2,30),R(-9,11,45,-1,30),R(2,14,49,0,28),
                R(14,21,50,0,20),R(25,29,48,-3,9),R(31,33,44,-5,2),
                R(40,28,36,-8,0),R(46,18,26,-9),R(49,2,5,-10)
            }:new[]{
                R(-69,6,36,-1,3),R(-62,13,45,0,4),R(-51,16,49,-1,4),
                R(-36,19,49,-2,1),R(-18,22,44,-1,-2),R(-3,23,37,0,-2),
                R(12,26,33),R(25,23,31),R(31,6,19)
            };
            Grid(Skin,20,rows.Length-1,(u,v)=>{
                var row=rows[Mathf.RoundToInt(v*(rows.Length-1))];
                float a=(u-.25f)*Tau;
                var p=row.At(a);
                float ridge=.5f+.5f*C(Tau*(p.z+1)/(22-7*v)+Mathf.PI);
                p.x+=2.4f*ridge*ridge*Ease(.15f,.97f,S(a))*S(Mathf.PI*v);
                return HandPoint(side,p);
            },side<0);
            // A small bridge behind the thumb joins the wrist even when
            // the weapon is rolled independently of the lower arm.
            Egg(Skin,HandPoint(side,armored?V(-4,23,14):V(-11,-21,19)),
                .022f,.021f,.024f,8,5);
            for(int k=0;k<4;k++)
            {
                float z=34-22*k;
                float r=k==0?10.8f:k==1?11.2f:k==2?10.45f:9.25f;
                if(armored)
                {
                    // The proximal phalanx leaves the palm almost straight.
                    // The next two fold under and around the actual handle.
                    float bar=side>0?22:14;
                    float c=bar+r-.65f;
                    float lead=k==1?2:k==3?-3:0;
                    Digit(side,r,false,new[]{
                        V(27,15,z*.91f),V(c+1,5,z),V(c+3,-5-lead,z),
                        V(c+1,-13-lead,z),V(c*.75f,-c*.81f,z-.5f),
                        V(c*.54f,-c*.98f,z-1),V(c*.32f,-c*1.01f,z-1),
                        V(-c*.24f,-c,z-1),V(-c*.6f,-c*.875f,z-2),
                        V(-c*.85f,-c*.58f,z-2),V(-c*.96f,-c*.28f,z-3),
                        V(-c*.966f,-c*.13f,z-3),V(-c*.95f,-c*.045f,z-3)
                    });
                }
                else
                {
                    // Relaxed fingers have different lengths and closing
                    // angles. The index reaches, the small finger cups in.
                    float length=k==0?79:k==1?88:k==2?81:68;
                    float spread=k==0?15:k==1?4:k==2?-7:-18;
                    float curl=13+6*k;
                    Vector3 F(float t,float bend)
                    {
                        return V(5-curl*bend,-58-length*t+.2f*curl*bend,
                            z+spread*t+.8f*S(4*t+k));
                    }
                    Digit(side,r,false,new[]{
                        F(-.12f,.1f),F(.005f,0),F(.093f,-.045f),F(.17f,-.032f),
                        F(.366f,.018f),F(.43f,.06f),F(.512f,.14f),
                        F(.68f,.38f),F(.762f,.525f),F(.819f,.65f),
                        F(.935f,.89f),F(.982f,.97f),F(1,1)
                    });
                }
            }
            // Oppose the thumb to the index finger, or open its web away
            // from the palm when Damon stretches his arm out.
            if(armored)
            {
                float x=side>0?-1:5;
                Digit(side,14,true,new[]{
                    V(-3,31,7),V(-12,29,17),V(-20+x,22,30),V(-25+x,17,36),
                    V(-30+x,12,39),V(-34+x,8,39),V(-36+x,2,36),
                    V(-38+x,-8,29),V(-39+x,-13,25),V(-39+x,-17,20),
                    V(-38+x,-22,13),V(-37+x,-24,10),V(-36+x,-25,9)
                });
            }
            else Digit(side,13.6f,true,new[]{
                V(-7,-5,7),V(-14,-13,19),V(-17,-20,31),V(-21,-26,39),
                V(-23,-31,47),V(-26,-33,53),V(-29,-36,58),
                V(-34,-43,65),V(-36,-48,68),V(-37,-53,69),
                V(-38,-61,70),V(-38,-65,70),V(-38,-66,70)
            });
        }

        static readonly float[] FingerProfile={
            1.07f,1.04f,1.14f,1.02f,.933f,1.043f,.96f,.85f,.923f,.861f,.784f,.54f,.047f
        };

        // Sweep elliptical sections normal to each phalanx. A wider middle
        // joint and a flattened nail bed break the cylindrical silhouette.
        void Digit(int side,float radius,bool thumb,Vector3[] line)
        {
            int count=enemy?6:8;
            int start=vertices.Count;
            var reference=thumb?V(.1f,.15f,-1):Vector3.forward;
            var nailBase=Vector3.zero;
            var nailAxis=Vector3.zero;
            var nailAcross=Vector3.zero;
            for(int i=0;i<line.Length;i++)
            {
                var a=line[i>0?i-1:0];
                var b=line[i+1<line.Length?i+1:i];
                var axis=(b-a).normalized;
                var outer=Vector3.Cross(reference,axis).normalized;
                var across=Vector3.Cross(axis,outer);
                float r=radius*FingerProfile[i];
                if(i==10)
                {
                    nailBase=line[i]+outer*(r*.931f);
                    nailAxis=axis-outer*.189f;
                    nailAcross=across;
                }
                for(int j=0;j<count;j++)
                {
                    float u=(float)j/count;
                    float t=(u+.5f)*Tau;
                    float d=C(t);
                    if(i>=9 && d>.91f)d=.91f;
                    var point=line[i]+outer*(r*d)+across*(r*.937f*S(t));
                    Point(HandPoint(side,point),Skin,u,i/(float)(line.Length-1));
                    if(i==0)continue;
                    int here=start+i*count+j,next=start+i*count+(j+1)%count;
                    Stitch(here-count,next-count,next,here,side<0);
                }
            }
            if(enemy)return;
            Grid(Tan,4,2,(u,v)=>{
                float w=u*2-1;
                var p=nailBase+radius*(nailAcross*(w*.429f)
                    +nailAxis*((v-.556f)*(.925f-.19f*w*w)));
                return HandPoint(side,p);
            },side<0);
        }
    }
}
