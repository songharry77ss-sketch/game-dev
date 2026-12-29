using UnityEngine;

public sealed partial class Crew
{
    sealed partial class Forge
    {
        void Torso()
        {
            bone=Pelvis;
            Loft(dark,24,R(-.187f,.02f,.01f),R(-.16f,.201f,.144f),R(-.03f,.19f,.134f),R(.105f,.163f,.113f));
            // A continuous linen lining closes the centre split when either
            // leg advances. Separate tassets can still lift away from it.
            Loft(armored?Blue:Deep,32,R(armored?-.23f:-.218f,.235f,.164f),R(-.102f,.22f,.158f),R(.022f,.193f,.133f));
            // Two overlapping rows of independent leather pteruges.
            int count=armored ? 20 : 24;
            for(int j=0;j<count;j++)
            {
                int side=S((j+.5f)*Tau/count)<0?0:1;
                int leg=Thigh+side*3;
                int color=armored ? (j%5==0?Night:Blue) : (j%4==1?Deep:Sea);
                float length=armored ? .362f+.023f*C(j*3.1f) : .336f+.021f*S(5.25f*j);
                Vector3 Strip(float u,float v,float push)
                {
                    float t=(j-.07f+u*1.16f)*Tau/count;
                    float radius=.193f+.084f*(1-v)+.008f*S(Mathf.PI*u)+push;
                    return V(radius*S(t),.06f-length*(1-v)+.013f*Mathf.Abs(u-.5f),radius*.785f*C(t));
                }
                void Layer(int dye,float low,float high,float raised)
                {
                    int first=vertices.Count;
                    for(int k=0;k<3;k++)
                    for(int i=0;i<=3;i++)
                    {
                        float u=i/3f,v=Mathf.Lerp(low,high,k*.5f);
                        Point(Strip(u,v,raised),dye,u,v,leg,(1-v)*.65f);
                        int a=first+k*4+i;
                        if(i>0 && k>0)Stitch(a-5,a-4,a,a-1);
                    }
                }
                Layer(color,0,1,0);
                Layer(armored?Night:Deep,.065f,.096f,.0014f);
                if(armored && j%5<3) Layer(j%2==0?Belt:Sole,.295f,1,.008f);
            }
            bone=Chest;
            int shirt=armored?Blue:Sea;
            Loft(shirt,28,R(-.124f,.184f,.137f),R(-.04f,.175f,.123f),R(.101f,.156f,.109f),
                 R(.299f,.211f,.136f),R(.39f,.213f,.118f),R(.455f,.176f,.097f),R(.486f,.077f,.077f));
            Loft(Skin,20,R(.423f,.089f,.085f),R(.481f,.078f,.076f),R(.538f,.063f,.072f),
                R(.592f,.066f,.069f,.014f),R(.615f,.066f,.065f,.016f));
            // Continuous folded neckline: both lips terminate inside the
            // garment, including the lower scoop at the collarbone.
            Grid(shirt,48,14,(u,v)=>{
                float a=(u+.25f)*Tau;
                float gather=.006f*S(11*v+.74f*S(3*a))+.0015f*C(a*13+v*5);
                float taper=Ease(.68f,1,v);
                float y=.448f+.056f*v+.006f*S(a)-.011f*C(a)-.017f*taper;
                float radius=.137f-.039f*v+gather-.036f*taper;
                return V(radius*S(a),y,(.087f+.008f*S(v*2.8f)+gather-.026f*taper)*C(a));
            });
            if(armored) Cuirass();
            // A worn baldric and two narrow belts. The back receives the
            // same stitching, rivets and hanging leather as the front.
            Vector3 Sling(float u,float v,float side)
            {
                float x=(v-.48f)*.301f+(u-.5f)*.054f;
                float bulge=armored?(side>0?.045f:.021f):.017f;
                float reach=(armored?.149f:.131f)+bulge*Bell((v-.69f)/.245f);
                float tuck=Ease(.84f,1,v);
                return V(x,v*.462f,side*(reach-x*x*1.39f-.089f*tuck));
            }
            for(int side=-1;side<=1;side+=2)
            {
                Grid(Belt,5,18,(u,v)=>Sling(u,v,side),side<0);
                for(int i=0;i<2;i++)Strand(Hide,20,.0018f,Vector3.forward*side,
                    t=>Sling(.06f+.88f*i,t,side)+V(0,0,.001f*side),1,1);
            }
            Loft(Belt,36,R(-.079f,.196f,.149f),R(-.069f,.201f,.15f),
                 R(-.027f,.196f,.149f),R(.024f,.192f,.142f),R(.029f,.184f,.136f));
            for(int k=0;k<2;k++)
            {
                Grid(k==0?Sole:Hide,34,2,(u,v)=>{
                    float a=Tau*u;
                    return V(.202f*S(a),-.072f+.05f*k+.018f*S(a)+v*.018f,.153f*C(a));
                });
            }
            for(int j=0;j<18;j++) Egg(Shade,V(.201f*S(j*Tau/18),-.024f,.151f*C(j*Tau/18)),.005f,.006f,.005f,6,3);
            // Rectangular buckle, folded tongue and two pins.
            for(int s=-1;s<=1;s+=2)
            {
                Rod(Brass,V(s*.037f,-.052f,.157f),V(s*.037f,.006f,.157f),.0045f);
                Rod(Brass,V(-.037f,-.023f+s*.029f,.157f),V(.037f,-.023f+s*.029f,.157f),.0045f);
            }
            Rod(Brass,V(-.037f,-.023f,.159f),V(.011f,-.023f,.159f),.0036f);
            if(armored)
            {
                Vector3 Tie(float u,float v)=>V(.155f+u*.033f+.031f*(1-v),-.265f+.24f*v,
                    -.165f+.07f*v+.026f*u);
                Grid(Belt,4,12,Tie,true);
                Grid(Belt,4,12,(u,v)=>Tie(u,v)+V(0,0,.002f));
                for(int i=0;i<7;i++)
                    Egg(Shade,Tie(.5f,.13f+i*.132f),.004f,.004f,.004f,6,4);
                Grid(Shade,18,5,(u,v)=>{
                    float a=Tau*u,b=Tau*v;
                    return V(.201f+(.021f+.004f*C(b))*S(a),-.277f+(.023f+.004f*C(b))*C(a),-.154f+.004f*S(b));
                },true);
                Mantle();
            }
        }

        void Cuirass()
        {
            // Anatomical bronze shell. The obliques and the pectoral crease
            // are displacements in one sheet, not separate convex pieces.
            Vector3 Chased(float a,float v)
            {
                float y=v*.481f-.018f,x=S(a),z=C(a);
                float chest=Bell((y-.321f)/.087f);
                float waist=Bell((y-.105f)/.103f);
                float collar=Ease(.39f,.47f,y);
                float w=.213f+.014f*chest-.044f*waist-.114f*collar;
                float relief=chest*(z>0?.031f:.013f);
                float hollow=Bell((Mathf.Abs(x)-.7f)/.133f);
                relief-=.011f*Bell(x/.089f)*chest;
                relief-=.011f*Bell((y-.252f-.031f*x*x)/.012f)*(z>0?1:0);
                relief-=.005f*hollow*waist;
                float dents=.0009f*S(a*19+v*22)+.0007f*C(a*7-v*37);
                return V(x*(w+dents),y,z*(.146f-.02f*waist-.063f*collar+relief+dents));
            }
            Grid(plate,56,38,(u,v)=>Chased((u+.25f)*Tau,v));
            for(int j=0;j<3;j++)
            {
                float y=j*.031f;
                Loft(j==0?Belt:plate,36,R(y,.194f-.004f*j,.145f-.004f*j),
                    R(y+.028f,.188f-.005f*j,.144f-.005f*j));
                Loft(Shade,36,R(y-.003f,.196f-.004f*j,.147f-.004f*j),
                    R(y+.005f,.195f-.004f*j,.148f-.004f*j));
            }
            // Curved leather-bound bronze guards follow the shoulder arch,
            // leaving the deltoid and the frayed linen sleeve below exposed.
            for(int s=-1;s<=1;s+=2)
            {
                Vector3 Strap(float u,float v,float lift)
                {
                    // Rolled metal cap. Sink both ends inside the breastplate
                    // and arch the outer flange around the linen padding.
                    float a=(v-.5f)*Mathf.PI, w=.5f+s*(u-.5f);
                    float join=Ease(.818f,1,Mathf.Abs(S(a)));
                    float flange=Ease(.915f,1,w);
                    float lip=.004f*Bell((w-.922f)/.044f);
                    float y=.268f+(.24f+lift+lip-.019f*w*w-.007f*flange)*C(a);
                    float x=s*(.117f+.137f*w-join*(.016f+.056f*w));
                    float depth=.17f-.022f*w-.006f*flange+lift+lip;
                    return V(x,y,-(depth-join*(.046f+.026f*w))*S(a));
                }
                Grid(plate,13,26,(u,v)=>Strap(u,v,0));
                for(int k=0;k<2;k++)
                {
                    Grid(Sole,2,26,(u,v)=>Strap(.946f*k+.054f*u,v,.0023f));
                    Grid(Brass,2,26,(u,v)=>Strap(.849f*k+.023f*u+.064f,v,.003f));
                    for(int i=0;i<3;i++)
                    {
                        var p=Strap(.155f+.68f*k,.213f+i*.291f,0);
                        Egg(Brass,p,.004f,.004f,.004f,6,3);
                    }
                }
            }
        }

        // One continuous length of wool from the front clasp over the
        // shoulder to the trailing edge. The shoulder stays with the
        // cuirass; only the free-hanging portion follows the cape chain.
        void CaptainMantle()
        {
            const int across=60, over=12, down=34;
            float Ragged(float x)
            {
                float fray=.006f*S(42*x)+.009f*C(71*x+.74f*S(13*x))+.006f*S(18*x);
                return fray+.031f*Bell((x+.72f)*19)+.071f*Bell((x+.27f)*28)
                    +.023f*Bell((x-.16f)*14)+.056f*Bell((x-.64f)*32);
            }
            void Sheet(float x,float v,bool lining,int dye,float texU,float texV)
            {
                float arc=Mathf.Clamp01(1+v);
                float angle=(arc-.5f)*Mathf.PI;
                float t=Mathf.Max(0,v);
                float gust=Ease(0,.72f,t);
                float opening=Ease(-.015f,.78f,arc);
                float inset=lining?.0038f:0;
                float main=x*7.6f+t*3.4f+.72f*S(4.6f*x+t*5.4f)+.32f*S(4*arc);
                float sweep=main+.55f*S(4*x-7*t+arc)+.33f*S(11*t+2*x);
                float fold=.012f*C(sweep)+.0045f*S(2.35f*sweep+arc)
                          +.0024f*S(x*39+arc*5-12*t)+.0016f*C(24*x+arc*17+19*t);
                // Two heavy folds fan out from the clasp, with a compressed
                // valley next to the leading roll. Vary their width and path
                // independently as the cloth leaves the shoulder.
                float roll=x+.49f-.31f*gust+.152f*S(5*t+arc*2.6f);
                float tuck=x-.21f-.26f*gust+.126f*S(7*t+arc*3.8f);
                float gather=Bell(roll/(.126f+.141f*gust))-.39f*Bell((roll-.186f)/.082f)
                           +.77f*Bell(tuck/(.091f+.107f*gust));
                float ridge=fold*(.26f+.74f*opening)+opening*(.012f+.033f*gust)*gather;
                float w=.027f+.098f*opening+.058f*Ease(-.09f,.42f,t)+.15f*gust;
                float anchor=-.171f+.019f*S(arc*Mathf.PI)-.012f*opening+.029f*opening*S(4.9f*arc-.98f);
                float xx=anchor+x*w-(.175f+.028f*x)*gust+.042f*t*S(8*t+x);
                float yy=.359f+(.163f+ridge)*C(angle)
                        +opening*(.031f*x-.015f*x*x);
                float zz=-(.186f+ridge)*S(angle);
                // Keep the inner selvage clear of the moving neck, and rest
                // the other edge on top of the curved bronze shoulder guard.
                float collar=Bell((arc-.51f)/.197f);
                float windward=Ease(.58f,1,-x);
                xx-=collar*(.007f+.046f*Ease(-.23f,.96f,x));
                yy+=collar*(.005f+.021f*windward);
                // Broad low-frequency wind rolls carry the folds toward
                // the left. Finer diagonal wrinkles die out near the hem.
                if(t>0)
                {
                    float hem=Ease(.72f,1,t);
                    float diagonal=Bell((t+.17f*x-.618f+.036f*S(5*x))/.073f);
                    xx-=windward*(.028f*gust+.013f*S(20*t)+.006f*S(45*t))*Ease(0,.2f,t);
                    yy-=.952f*t;
                    yy+=t*t*(.073f*x+.038f*S(4.5f*x+.5f)+.016f*C(x*13))
                       +hem*Ragged(x)+.043f*windward*t*t-.019f*diagonal;
                    zz+=t*(-.159f+.064f*C(x*4.2f+6*t))-.056f*S(6.15f*t)
                       +gust*(.033f*C(main-.17f)+.019f*S(x*3.8f+8*t)+.014f*x*x)
                       +.013f*Ease(0,.23f,t)*S(x*10-14*t)
                       +.074f*Ease(.52f,.91f,t)-.014f*Bell((t-.322f)/.091f)
                       -diagonal*(.051f-.027f*x);
                    // Let the free side curl forward. Keep the inside fold
                    // behind the belt and the backs of the moving thighs.
                    float intrusion=Mathf.Max(0,zz+.172f+.082f*Ease(.024f,.42f,t));
                    zz-=Ease(-.49f,-.16f,xx)*intrusion*intrusion/(intrusion+.021f);
                }
                yy-=inset*C(angle);
                zz+=inset*S(angle);
                var p=origin[Chest]+V(xx,yy,zz);
                float motion=Ease(0,.081f,t);
                if(motion<1)
                {
                    bone=Chest;
                    Point(p-origin[Chest],dye,texU,texV,Cape,motion);
                }
                else
                {
                    // Continue from Cape at the end of the chest blend.
                    // Previously the next row jumped almost a whole link.
                    float bias=gust*(.24f*windward-.16f*x);
                    float joint=Mathf.Clamp(((origin[Cape].y-p.y)/.17f+bias)*Ease(.081f,.237f,t),0,5.999f);
                    bone=Cape+(int)joint;
                    Point(p-origin[bone],dye,texU,texV,bone+1,joint-(int)joint);
                }
            }
            for(int layer=0;layer<2;layer++)
            {
                int start=vertices.Count;
                for(int j=-over;j<=down;j++)
                for(int i=0;i<=across;i++)
                {
                    float u=(float)i/across,v=(float)j/(j<0?over:down);
                    Sheet(u*2-1,v,layer==1,layer==0?Blood:Wine,u,(j+over)/(float)(over+down));
                    int a=start+(j+over)*(across+1)+i;
                    if(i>0 && j>-over)Stitch(a-across-2,a-across-1,a,a-1,layer!=0);
                }
            }
            // Close the gap between the two surfaces. Duplicate only the
            // rim normals so the narrow cut edge catches the side light
            // without softening the facing wool. Same samples and weights.
            for(int edge=0;edge<3;edge++)
            {
                bool bottom=edge==2;
                int count=bottom ? across : over+down;
                for(int j=0;j<=count;j++)
                {
                    float u=(float)j/count;
                    float x=bottom ? u*2-1 : edge==0 ? -1 : 1;
                    float v=bottom ? 1 : (float)(j-over)/(j<over ? over : down);
                    int a=vertices.Count;
                    Sheet(x,v,false,Wine,u,.46f);
                    Sheet(x,v,true,Wine,u,.48f);
                    if(j>0)Stitch(a-2,a,a+1,a-1,edge==1);
                }
            }
            // Narrow fibres follow the exact skinned edge. Their bases sit
            // just inside the cloth, with loose tips bending in the wind.
            for(int i=0;i<93;i++)
            {
                bool hem=i<60;
                float x=hem?i/30f-1:-1;
                float v=hem?1:(i-59f)/down;
                float tuft=.5f+.5f*C(i*.93f+.53f*S(i*1.76f));
                float drop=.008f+tuft*(.021f+.014f*S(i*17.15f));
                int start=vertices.Count;
                for(int j=0;j<4;j++)
                for(int k=0;k<2;k++)
                {
                    float u=j/3f;
                    float px=x+(.007f+.007f*tuft)*(k-.5f)*(1-u*.86f)+u*.014f*S(i+4*u);
                    Sheet(px-(hem?0:u*(.019f+.054f*tuft)),v-.003f+u*drop,false,
                          i%4==0?Blood:Wine,k,u);
                    int a=start+j*2+k;
                    if(j>0 && k>0)Stitch(a-3,a-2,a,a-1);
                }
            }
            bone=Chest;
            Egg(Shade,V(-.171f,.361f,.184f),.03f,.031f,.016f,14,7);
            Egg(Brass,V(-.171f,.361f,.198f),.011f,.011f,.004f);
        }

        void Mantle()
        {
            if(!enemy){CaptainMantle();return;}
            // The sailcloth hangs from a single clasp over the left shoulder.
            // The other shoulder and roughly a third of the wooden-backed
            // cuirass remain visible even when the mantle hangs straight down.
            bone=Chest;
            int dye=enemy?Night:Blood;
            for(int fold=0;fold<3;fold++)
            {
                Grid(fold==1?dark:dye,16,22,(u,v)=>{
                    float a=(v-.5f)*3.82f;
                    float ridge=.009f*S(13*u+v*4)+.005f*S(19*u-v*9);
                    float front=1-Ease(.03f,.33f,v);
                    float gather=Ease(.027f,.35f,v)*(1-Ease(.78f,1,v));
                    float depth=.142f+fold*.017f+ridge+.008f*front-.093f*Ease(.88f,1,Mathf.Abs(S(a)))*Ease(.7f,1,Mathf.Abs(2*v-1));
                    float x=-.14f+(u-.5f)*(.056f+gather*.147f)-.008f*fold+.022f*S(a*1.2f);
                    return V(x,.369f+(.129f+fold*.017f+ridge)*C(a)-.018f*(1-u),-depth*S(a));
                });
            }
            Egg(Shade,V(-.171f,.361f,.178f),.029f,.031f,.018f,14,7);
            Egg(Brass,V(-.171f,.361f,.193f),.011f,.011f,.005f);
            bone=Cape;
            float Notch(float x)
            {
                float wear=.016f*S(x*37)+.012f*C(x*54)+.01f*S(x*91);
                return wear+.095f*Mathf.Max(0,1-Mathf.Abs(x+.45f)*20)
                           +.16f*Mathf.Max(0,1-Mathf.Abs(x-.753f)*18)
                           +.056f*Mathf.Max(0,1-Mathf.Abs(x-.121f)*22);
            }
            void Drape(float x,float v,float inset,int color,float mapU,float mapV)
            {
                float length=enemy?.676f:1.089f;
                float f=Ease(0,1,v);
                float shoulder=1-Ease(0,.202f,v);
                float width=.082f+.232f*Ease(-.04f,.73f,v)+.032f*S(9*v);
                float crease=x*12+v*3.35f+.81f*S(x*5.2f+v*8);
                float y=.04f-length*v+.009f*S(11*x)-.026f*x+.137f*v*v*x+.044f*S(x*7)*v*v+
                    Notch(x)*Ease(.74f,1,v)*(enemy?.54f:1);
                float bend=.021f*C(crease)+.009f*S(1.8f*crease-v*5)+.009f*C(x*41-v*8);
                float z=-.052f+.093f*shoulder-.159f*f-.046f*S(v*6.2f)+inset+
                       (1+.87f*v)*bend+.028f*x*x+.013f*S(x*10+v*11)*v;
                float across=-.137f-width*.04f+width*x-v*(enemy?.034f:.164f)
                             +.049f*S(v*6.7f)*v+.014f*C(v*15+x)*x*x;
                float segment=Mathf.Clamp(-y/.17f,0,5.999f);
                bone=Cape+(int)segment;
                var point=origin[Cape]-origin[bone]+V(across,y,z);
                Point(point,color,Mathf.Clamp01(mapU),Mathf.Clamp01(mapV),bone+1,segment-(int)segment);
            }
            int cols=enemy?36:62,rows=enemy?22:34;
            for(int layer=0;layer<2;layer++)
            {
                bool inside=(layer&1)!=0;
                int first=vertices.Count;
                int n=cols, m=rows;
                for(int j=0;j<=m;j++)
                for(int i=0;i<=n;i++)
                {
                    float v=(float)j/m, u=(float)i/n;
                    Drape(u*2-1,v,inside?.004f:0,inside?dark:dye,u,v);
                    int a=first+j*(n+1)+i;
                    if(i>0 && j>0)Stitch(a-n-2,a-n-1,a,a-1,inside);
                }
            }
            if(enemy)return;
            // Fraying is concentrated at the hem and windward edge. Each
            // filament remains skinned to the same cloth bones as its root.
            for(int i=0;i<94;i++)
            {
                bool bottom=i<62;
                float x=bottom?i/31f-1:-1;
                float v=bottom?1:(i-62)*.0303f;
                float drop=.017f+.045f*(.5f+.5f*S(i*17.15f));
                int first=vertices.Count;
                for(int j=0;j<4;j++)
                for(int k=0;k<2;k++)
                {
                    float u=j/3f;
                    float px=x+.006f*(k-.5f)*(1-u*.9f)+.015f*S(i+u*5)*u;
                    Drape(px-(bottom?0:u*.047f),v-.005f+u*drop,-.002f,i%4==0?Blood:Wine,k,u);
                    int a=first+j*2+k;
                    if(j>0 && k>0)Stitch(a-3,a-2,a,a-1);
                }
            }
        }

        void Limbs(int index)
        {
            int s=index*2-1;
            bone=Thigh+3*index;
            float hem=armored?-.139f:-.197f;
            Loft(Skin,16,R(-.465f,.043f,.055f),R(-.421f,.07f,.078f,.01f),R(-.355f,.072f,.082f),
                R(-.269f,.087f,.093f,.002f),R(hem,.091f,.097f));
            Loft(armored?Belt:Sea,16,R(hem-.003f,.093f,.099f),R(.017f,.092f,.094f));
            bone++;
            Egg(Skin,V(0,-.004f,.011f),.071f,.079f,.08f,14,7);
            Loft(Skin,16,R(-.436f,.044f,.051f),R(-.355f,.045f,.049f),R(-.26f,.054f,.07f,-.009f),
                R(-.164f,.072f,.094f,-.014f),R(-.087f,.07f,.08f,-.012f),R(0,.063f,.067f));
            if(armored)
            {
                Loft(plate,18,R(-.365f,.056f,.062f),R(-.335f,.061f,.065f),R(-.188f,.078f,.104f,-.01f),
                     R(-.079f,.081f,.098f),R(-.013f,.079f,.104f,.007f),R(.044f,.069f,.078f,.012f));
                Egg(plate,V(0,.012f,.057f),.073f,.068f,.056f,14,8);
                Rod(trim,V(0,-.353f,.063f),V(0,-.013f,.11f),.003f,.008f);
                Loft(trim,16,R(-.365f,.058f,.063f),R(-.347f,.061f,.067f));
            }
            for(int j=0;j<2;j++)
            {
                float y=-.315f+j*.194f, r=armored?(j==0?.067f:.083f):(j==0?.053f:.076f);
                Loft(Belt,16,R(y,r,r*1.21f,-.006f),R(y+.027f,r+.003f,r*1.23f,-.006f));
                Egg(Brass,V(s*r,y+.012f,-.015f),.008f,.015f,.016f,8,4);
            }
            bone++;
            if(enemy)
            {
                Loft(Sole,18,R(-.087f,.001f,.002f,.065f),R(-.086f,.075f,.151f,.062f),
                    R(-.061f,.076f,.153f,.062f),R(-.054f,.069f,.14f,.06f));
                Loft(Hide,18,R(-.061f,.071f,.148f,.062f),R(-.022f,.071f,.145f,.06f),
                    R(.006f,.059f,.101f,.023f),R(.056f,.054f,.061f,-.006f));
                for(int j=0;j<3;j++)
                {
                    float z=.042f+j*.048f;
                    Cord(Belt,.011f,V(-.069f,-.05f,z),V(-.047f,.011f-.01f*j,z),
                        V(.048f,.011f-.01f*j,z),V(.069f,-.05f,z));
                }
            }
            else Sandal(s);

            bone=Upper+3*index;
            bool captain=armored && !enemy;
            // A continuous arm, with the elbow sharing the two neighbouring
            // bones. Cross sections follow the flexors, biceps and triceps.
            var arm=new[]{
                R(-.64f,.031f,.033f),R(-.594f,.032f,.036f),R(-.548f,.035f,.04f),
                R(-.505f,.04f,.044f,.001f),R(-.45f,.05f,.054f,.002f),
                R(-.394f,.056f,.063f,.003f),R(-.351f,.053f,.055f,-.001f),
                R(-.325f,.047f,.055f,-.006f),R(-.31f,.048f,.056f,-.007f),
                R(-.293f,.049f,.052f,-.004f),R(-.261f,.05f,.056f,.001f),
                R(-.228f,.055f,.064f,.004f),R(-.184f,.061f,.074f,.006f),
                R(-.152f,.065f,.074f,.007f),R(-.119f,.068f,.072f,.002f),
                R(-.086f,.075f,.076f,0,.003f*s),R(-.055f,.082f,.08f),
                R(-.036f,.06f,.066f),R(-.022f,.04f,.043f),R(-.012f,.022f,.024f)
            };
            int first=vertices.Count;
            int n=enemy?22:27;
            int rows=enemy?arm.Length:2*arm.Length-1;
            for(int i=0;i<rows;i++)
            for(int j=0;j<=n;j++)
            {
                int key=enemy?i:i/2;
                var row=arm[key];
                if(!enemy && (i&1)!=0)
                {
                    var next=arm[key+1];
                    var before=key>0?arm[key-1]:row;
                    var after=key+2<arm.Length?arm[key+2]:next;
                    float Mid(float a0,float b0,float c0,float d0)=>(9*(b0+c0)-a0-d0)/16;
                    row=R((row.y+next.y)*.5f,Mid(before.w,row.w,next.w,after.w),
                        Mid(before.d,row.d,next.d,after.d),Mid(before.z,row.z,next.z,after.z),
                        Mid(before.x,row.x,next.x,after.x));
                }
                float u=j/(float)n;
                // Keep the UV seam under the arm, clear of the front ridge.
                float a=Tau*(enemy?u:u-.25f*s),side=s*S(a);
                float muscle=.043f*S(3*a+.5f)*Bell((row.y+.21f)/.09f)
                    +.063f*C(2*a+side*.3f)*Bell((row.y+.398f)/.06f);
                if(!enemy)
                {
                    // Paired triceps heads taper into the olecranon. The
                    // brachioradialis crosses the outer elbow diagonally.
                    float y=row.y, front=C(a);
                    float biceps=Bell((y+.194f)/.067f);
                    float triceps=Bell((y+.201f)/.079f);
                    float tendon=Bell((y+.35f)/.078f);
                    float ridge=side*C(9*(y+.32f))+front*S(9*(y+.32f));
                    muscle=biceps*(.108f*Bell((front-.96f)/.29f)-.048f*Bell((front-.37f)/.16f))
                        +triceps*(.108f*Bell((front+.83f)/.36f)-.044f*Bell((front+.46f)/.2f))
                        +tendon*(.081f*Bell((ridge-.94f)/.26f)-.043f*Bell((ridge-.55f)/.15f))
                        +.099f*Bell((y+.315f)/.024f)*Bell((front+1)/.21f)
                        -.068f*Bell((y+.31f)/.023f)*Bell((front-1)/.37f)
                        +.081f*Bell((y+.59f)/.018f)*side*side;
                }
                var point=row.At(a,1+muscle+.018f*S(4*a-8*row.y));
                Point(point,Skin,u,(row.y+.64f)/.7f,bone+1,1-Ease(-.35f,-.275f,row.y));
                int k=first+i*(n+1)+j;
                if(i>0 && j>0)Stitch(k-n-2,k-n-1,k,k-1);
            }
            CloseWrist(first,n);

            if(!armored)
            {
                SailorSleeve(s);
                bone++;
                SailorBindings(s);
                bone++;
                SculptHand(s);
                return;
            }
            // Torn indigo linen falls out from under the shoulder guard.
            const int sleeve=Blue;
            Vector3 Cloth(float a,float t)
            {
                float outside=S(a)*s;
                float edge=-.14f+.017f*outside+.015f*C(2*a+.5f)+.009f*S(9*a)+.008f*C(23*a);
                float gathers=.007f*C(8*a+2*t+S(4*a-3*t))+.0038f*S(13*a+t);
                float seam=.003f*Bell((t-.088f)*25)-.002f*Bell((t-.158f)*26);
                float radius=.092f+.009f*S(t*2.4f)+gathers+seam+.003f*C(5*a-15*t);
                radius*=1-.99f*Ease(.66f,1,t);
                float y=Mathf.Lerp(edge,.065f,t)+.006f*S(3*a+7*t)*(1-t);
                // Under the arch the padding compresses. Keep the loose
                // lower folds clear of the triceps as the sword rises.
                float tuck=Ease(.41f,.68f,t)*Ease(-.74f,.21f,C(a)*C(a)-outside*.7f);
                return V(S(a)*radius-s*.024f*Ease(.52f,1,t),y,C(a)*radius*(1.093f-.17f*tuck));
            }
            // Padding under the plated arch belongs to the torso. Only
            // the top of the sleeve follows it as the arm is raised.
            int armBone=bone;
            bone=Chest;
            Egg(sleeve,origin[armBone]-origin[Chest]+V(-.016f*s,-.02f,0),
                .093f,.089f,.098f,18,10);
            bone=armBone;
            int cuff=vertices.Count;
            const int sides=52,cuffRows=14;
            for(int j=0;j<=cuffRows;j++)
            for(int i=0;i<=sides;i++)
            {
                float u=i/(float)sides,t=j/(float)cuffRows,a=Tau*(u-.25f*s);
                float binding=Ease(.46f,.97f,t)*(.84f-.16f*s*S(a));
                Point(Cloth(a,t),sleeve,u,t,Chest,binding);
                int k=cuff+j*(sides+1)+i;
                if(i>0 && j>0)Stitch(k-sides-2,k-sides-1,k,k-1);
            }
            // A reverse-facing return hides the cut edge of the cloth.
            Grid(Night,sides,2,(u,v)=>{
                float a=Tau*(u-.25f*s);
                var p=Cloth(a,.004f+.087f*v);
                float r=1-.192f*v;
                return V(p.x*r,p.y-.001f,p.z*r);
            },true);
            for(int j=0;j<27;j++)
            {
                float a=j*2.4f;
                var start=Cloth(a,.023f);
                var outward=V(S(a),0,C(a));
                Strand(j%5==0?Night:sleeve,3,.0027f,outward,t=>
                   start+V(.004f*S(6*t+j),-t*(.011f+.015f*S(j*7)*S(j*7)),.001f),1);
            }
            // Fitted bracer with bound edges and a narrow hammered ridge.
            bone++;
            if(captain) CaptainBracer(s);
            else
            {
                Loft(plate,20,R(-.289f,.04f,.046f),R(-.273f,.041f,.046f),R(-.188f,.049f,.055f),
                               R(-.141f,.055f,.061f),R(-.113f,.061f,.068f));
                for(int j=0;j<3;j++)
                {
                    float y=-.29f+.083f*j;
                    float r=.042f+j*.009f;
                    Loft(j==1?Shade:Brass,20,R(y,r,r*1.14f),R(y+.006f,r+.001f,r*1.16f));
                }
                for(int k=0;k<3;k++)
                    Egg(Shade,V(s*(.044f+k*.008f),-.265f+k*.065f,.005f),.003f,.005f,.005f,7,4);
            }
            bone++;
            SculptHand(s);
        }

        // Heel, instep, ball and toes in millimetres, measured along +Z.
        // The stitched sole is wider under the metatarsals and slopes away
        // from the big toe. Keep the same heel and toe pivots as the gait.
        static readonly float[] FootZ={-86,-78,-61,-32,0,31,64,94,119,141,157,178,194,207,214};
        static readonly float[] FootHalf={1,31,46,51,51,48,49,55,62,63,62,56,44,26,1};
        static readonly float[] FootOffset={0,0,0,0,2,4,6,6,4,2,1,-4,-12,-23,-31};
        static readonly float[] Instep={-65,-46,-5,34,49,32,10,-7,-17,-26,-40};
        static readonly float[] Arch={4,1,0,0,1,5,7,3,0,0,0,1,3,6,9};

        void Sandal(int side)
        {
            bool fine=!armored;
            int rows=FootZ.Length-1;
            // Rolled edge, compressed heel and a narrow strip of dyed hide.
            float[] rimX={-1,-.88f,.88f,1,1,.94f,-.94f,-1,-1};
            float[] rimY={4,0,0,4,15,19,19,15,4};
            Grid(Sole,8,rows,(u,v)=>{
                int k=Mathf.RoundToInt(v*rows),j=Mathf.RoundToInt(u*8);
                return V(side*FootOffset[k]+rimX[j]*FootHalf[k],-87+Arch[k]+rimY[j],FootZ[k])*.001f;
            });
            for(int edge=-1;edge<=1;edge+=2)
            {
                Grid(Hide,1,rows,(u,v)=>{
                    int k=Mathf.RoundToInt(v*rows);
                    return V(side*FootOffset[k]+edge*(FootHalf[k]+.7f),
                        -77+Arch[k]+u*4,FootZ[k])*.001f;
                },edge<0);
            }
            // A shared section function lets the three straps follow the
            // dome of the foot instead of cutting straight through it.
            Vector3 UpperFoot(float a,float z,float lift,bool strap)
            {
                int k=0;
                while(k<9 && FootZ[k+1]<z)k++;
                float t=Mathf.InverseLerp(FootZ[k],FootZ[k+1],z);
                float width=Mathf.Lerp(FootHalf[k],FootHalf[k+1],t);
                float centre=side*Mathf.Lerp(FootOffset[k],FootOffset[k+1],t);
                float top=Mathf.Lerp(Instep[k],Instep[k+1],t);
                float bed=-69+Mathf.Lerp(Arch[k],Arch[k+1],t);
                float x=S(a),y=C(a);
                float r=k==0 && t<.08f?.5f:width-5;
                float under=bed+5*(1-side*x)*Bell((z-49)/37);
                float high=(top-under)*.5f;
                float lateral=centre+x*(r+lift);
                float height=under+high+(high+lift)*y;
                if(strap)
                {
                    float fold=Ease(1.25f,1.77f,Mathf.Abs(a));
                    lateral=Mathf.Lerp(lateral,centre+(a>0?1:-1)*width,fold);
                    height=Mathf.Lerp(height,bed-5,fold);
                }
                return V(lateral,height,z)*.001f;
            }
            Grid(Skin,fine?20:10,11,(u,v)=>{
                int j=Mathf.RoundToInt(v*11);
                return j==11?V(0,-.054f,.163f):UpperFoot(Tau*u,FootZ[j],0,false);
            },true);
            // Toe pads overlap the forefoot at their roots only. The toe
            // line recedes towards the outer edge of each foot.
            for(int i=0;i<5;i++)
            {
                float width=i==0?14.3f:11.8f-.86f*(i-1);
                float length=i==0?33:i==1?31:34-3.95f*i;
                float x=side*(i==0?-39:i==1?-13:i==2?9:i==3?29:47);
                float y=-52-i*1.45f,z=139+length;
                Egg(Skin,V(x,y,z)*.001f,width*.001f,(width+.7f)*.001f,
                    length*.001f,fine?10:5,fine?7:4);
                if(fine)
                {
                    Grid(Tan,4,3,(u,v)=>{
                        float across=(u-.5f)*.96f,fore=.39f+v*.36f-.04f*across*across;
                        float rise=Mathf.Sqrt(Mathf.Max(.001f,1-across*across-fore*fore));
                        return V(x+width*across,y+(width+.7f)*rise+.74f,z+length*fore)*.001f;
                    },true);
                }
            }
            Vector3 Tie(int k,float u,float v,float height)
            {
                float a=(u-.5f)*3.54f;
                float z=k==2?139-17*S(a)*S(a):64+(k==0?1:-1)*side*43*S(a);
                z+=(v-.5f)*(k==2?22:17);
                return UpperFoot(a,z,3.8f+k*.8f+height+1.7f*S(v*Mathf.PI),true);
            }
            for(int k=0;k<3;k++)
            {
                Grid(k==1?Hide:Belt,fine?22:10,fine?4:2,(u,v)=>Tie(k,u,v,0),true);
                if(fine)for(int i=0;i<2;i++)
                    Grid(Sole,22,1,(u,v)=>Tie(k,u,.072f+.76f*i+.084f*v,.84f),true);
            }
            Grid(Belt,fine?28:12,fine?4:2,(u,v)=>{
                float a=Tau*u,bulge=.0024f*S(Mathf.PI*v);
                return V(S(a)*(.049f+bulge),.009f+.024f*v+.013f*S(a)*side,
                    -.006f+C(a)*(.056f+bulge));
            });
            Egg(Brass,Tie(1,.5f,.5f,1),.008f,.0045f,.008f,6,3);
            if(!fine)return;
            // The underside and heel are exposed when the seated man
            // raises his toe. A recessed line of hobnails follows the welt.
            for(int k=2;k<=12;k++)
            for(int s=-1;s<=1;s+=2)
            {
                var nail=V(side*FootOffset[k]+s*(FootHalf[k]-11),-86.8f+Arch[k],FootZ[k]);
                Egg(Shade,nail*.001f,.0041f,.0015f,.0041f,6,3);
            }
            for(int s=-1;s<=1;s+=2)
            {
                Grid(Hide,3,8,(u,v)=>{
                    float z=-53+64*v+18*(u-.5f);
                    float r=44+5*S(Mathf.PI*v)+1.5f*S(Mathf.PI*u);
                    return V(s*r,-72+96*v,z)*.001f;
                },s>0);
                Egg(Brass,V(.051f*s,.018f+.012f*side*s,.003f),.004f,.006f,.006f,7,4);
            }
        }

        void SailorSleeve(int side)
        {
            // The cloth is supported by the moving arm at the rolled hem.
            // The shoulder cap blends back into the stationary collar seam.
            Vector3 Fold(float a,float t,float offset)
            {
                float x=S(a),z=C(a);
                float tuck=Ease(.64f,1,t);
                float hem=-.137f+.011f*side*x+.008f*S(3*a+side)+.003f*C(11*a);
                float crease=.004f*S(7*a+2*t)+.003f*C(11*a-3*t)
                    +.005f*Bell((t-.22f-.073f*z)/.053f);
                float radius=.082f+.013f*S(2.49f*t)+crease*(1-.8f*tuck)+offset;
                float y=Mathf.Lerp(hem,.049f,t)+.023f*Bell((t-.89f)/.171f);
                float reach=x*(radius-.064f*tuck)-side*.14f*tuck;
                return V(reach,y-.011f*x*side*tuck,z*(radius*1.089f-.069f*tuck));
            }
            const int n=48;
            int start=vertices.Count;
            for(int j=0;j<=19;j++)
            for(int k=0;k<=n;k++)
            {
                float u=k/(float)n,t=j/19f,a=Tau*(u-.25f*side);
                float seam=Ease(.58f,1,t-.047f*side*S(a));
                Point(Fold(a,t,0),Sea,u,t,Chest,seam);
                int p=start+j*(n+1)+k;
                if(k>0&&j>0)Stitch(p-n-2,p-n-1,p,p-1);
            }
            Grid(Deep,n,4,(u,v)=>Fold(u*Tau,.039f-.036f*S(Mathf.PI*v),.004f-.02f*v));
            Grid(Sea,n,6,(u,v)=>Fold(u*Tau,.136f*v,.002f+.0058f*S(Mathf.PI*v)));
            Grid(Deep,n,1,(u,v)=>Fold(u*Tau,.098f+.012f*v,.0076f));
            for(int i=0;i<19;i++)
            {
                float a=i*2.4f;
                var p=Fold(a,.008f,.004f);
                Strand(i%3==0?Deep:Sea,3,.0017f,V(S(a),0,C(a)),t=>
                    p+V(.003f*S(5*t+i)*t,-t*(.006f+.009f*C(6.7f*i)*C(6.7f*i)),.002f*t),1);
            }
        }

        void SailorBindings(int side)
        {
            // A continuous leather winding follows the taper of the wrist.
            // Its edges overlap, with a short tucked tail on the outer side.
            Vector3 Wrap(float a,float t,float lift)
            {
                float r=.037f+.018f*t+.007f*t*t+lift;
                return V(r*S(a),-.296f+.172f*t+.004f*C(a+2*t),
                    (.003f+r*1.093f)*C(a)+.002f*t);
            }
            Grid(Sole,26,7,(u,v)=>Wrap(Tau*u,v,0));
            Grid(Belt,108,5,(u,v)=>{
                float a=Tau*4*u;
                float t=u*.8f+.205f*v+.026f*S(2*a+4*u);
                return Wrap(a,t,.002f+.0018f*S(v*Mathf.PI)+.0011f*v);
            });
            Grid(Hide,5,7,(u,v)=>Wrap(side*1.57f+(u-.5f)*.41f+.84f*v,.67f+.24f*v,.005f));
            Egg(Shade,Wrap(side*1.57f+.66f,.87f,.005f),.005f,.006f,.006f,7,4);
        }

        void CaptainBracer(int side)
        {
            // Flared bronze with a rolled lip over the dark hide lining.
            // The outside ridge is pressed into the plate in one piece.
            Vector3 Shell(float a,float t,float lift)
            {
                float outer=side*S(a);
                float ridge=Bell((1-outer)/.048f)*S(t*Mathf.PI);
                float r=.041f+.012f*t+.011f*t*t+.004f*ridge+lift;
                float y=-.288f+t*(.172f+.01f*outer)-.004f*C(a);
                return V(S(a)*r,y,C(a)*(r+.006f)+.002f*t);
            }
            Grid(Bronze,26,7,(u,v)=>Shell(Tau*u,v,0));
            for(int end=0;end<=1;end++)
            {
                float sign=end==0?1:-1;
                Grid(Belt,24,1,(u,v)=>Shell(Tau*u,end+sign*(v*.061f-.04f),.0009f),end==1);
                Grid(Brass,24,4,(u,v)=>Shell(Tau*u,end+sign*v*.045f,
                    .0012f+.0029f*S(Mathf.PI*v)),end==1);
                Grid(Shade,24,1,(u,v)=>Shell(Tau*u,end+sign*(.082f+v*.022f),.0011f),end==1);
                for(int k=0;k<3;k++)
                {
                    float a=side*(.71f+.86f*k);
                    Egg(Brass,Shell(a,end+.137f*sign,.0006f),.0034f,.0037f,.0034f,6,3);
                }
            }
        }

    }
}
