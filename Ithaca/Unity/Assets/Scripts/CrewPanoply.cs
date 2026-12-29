using UnityEngine;

public sealed partial class Crew
{
    sealed partial class Forge
    {
        // Narrow strips with a rounded section follow a three-dimensional
        // centreline. The normal points outward even when a lock twists.
        void Strand(int pigment,int steps,float radius,Vector3 normal,
                    System.Func<float,Vector3> path,int ribs=2,float tip=.035f,float arch=.65f)
        {
            int first=vertices.Count;
            var a=path(0);
            var b=path(1f/steps);
            var previous=a;
            for(int row=0;row<=steps;row++)
            {
                float t=(float)row/steps;
                var axis=(b-previous).normalized;
                var cross=Vector3.Cross(axis,normal).normalized;
                var face=Vector3.Cross(cross,axis);
                float width=radius*(.65f+.35f*Ease(0,.17f,t))*(1-(1-tip)*Ease(.43f,1,t));
                for(int j=0;j<=ribs;j++)
                {
                    float u=j/(float)ribs,x=u*2-1;
                    Point(a+cross*(width*x)+face*(width*arch*(1-x*x)),pigment,u,t);
                    int i=first+row*(ribs+1)+j;
                    if(j>0 && row>0)Stitch(i-ribs-2,i-ribs-1,i,i-1);
                }
                previous=a; a=b; b=path(Mathf.Clamp01((row+2f)/steps));
            }
        }

        static float Bell(float u)=>Mathf.Exp(-u*u);
        void Face()
        {
            bone=Head;
            bool captain=armored && !enemy;
            bool damon=!armored && !enemy;
            // Transverse sections in millimetres, measured from the head pivot.
            // Broad ramus on the captain, narrower chin and higher arch on Damon.
            Ring Section(float y,float width,float fore,float back)
                => R(y*.001f,width*.001f,(fore+back)*.0005f,(fore-back)*.0005f);
            float jaw=damon?5:0;
            var shape=new[]{
                Section(-116,.12f,60,-59.5f), Section(-114,18,78,-36),
                Section(-108,35-jaw*.5f,87,-7), Section(-100,47-jaw,92,14),
                Section(-91,56-jaw,93,31), Section(-83,62-jaw,91,45),
                Section(-74,67-jaw,92,60), Section(-65,70-jaw,94,72),
                Section(-58,72-jaw*.8f,93,78), Section(-50,73-jaw*.6f,92,84),
                Section(-46,73.7f-jaw*.4f,92,86), Section(-44,74-jaw*.4f,92,87),
                Section(-42,74.1f-jaw*.35f,92,88.5f), Section(-41,74.2f-jaw*.33f,92,89),
                Section(-40,74.3f-jaw*.32f,92,89.7f), Section(-39,74.4f-jaw*.31f,92,90.4f),
                Section(-38,74.5f-jaw*.3f,92,91), Section(-37,74.7f-jaw*.3f,92,91.3f),
                Section(-36,74.8f-jaw*.3f,92,91.7f), Section(-34,75.2f-jaw*.3f,92,92.3f),
                Section(-32,75.5f-jaw*.3f,92,93), Section(-30,75.8f-jaw*.15f,92,94),
                Section(-28,76,92,95), Section(-26,76.6f,92,96),
                Section(-23,77.5f,92,97), Section(-17,79,91,99),
                Section(-11,80,90,101), Section(-6,80,89,102),
                Section(-2,80,89,103), Section(3,79.5f,89,104),
                Section(7,79.5f,89,104), Section(12,79.5f,90,105),
                Section(17,80,91,105), Section(23,81,92,105),
                Section(31,82,92,106), Section(42,82,91,106),
                Section(55,81,88,104), Section(68,79,83,101),
                Section(81,75,76,96), Section(94,68,66,89),
                Section(105,57,53,78), Section(113,45,38,64),
                Section(119,30,21,50), Section(122,17,5,35),
                Section(123,.12f,-14.8f,15.2f)
            };
            Ring Slice(float y)
            {
                int i=1;
                while(i<shape.Length-1 && y>shape[i].y)i++;
                var a=shape[i-1];var b=shape[i];
                float t=Mathf.InverseLerp(a.y,b.y,y);
                return R(y,Mathf.Lerp(a.w,b.w,t),Mathf.Lerp(a.d,b.d,t),Mathf.Lerp(a.z,b.z,t));
            }
            // Dorsal relief, half-width and alar relief at each level in mm.
            // The undersurface narrows to the columella independently of the
            // wings. A shallow depression under each wing receives a nostril.
            var nasal=new[]{
                R(-58,0,6),R(-50,1.25f,6),R(-46,4,5),R(-44,7.6f,4.6f,1),
                R(-42,12,4.8f,4),R(-41,14,5.1f,6.5f),R(-40,15.8f,5.7f,9),
                R(-39,17.9f,6.7f,11.2f),R(-38,20,7.9f,12.5f),R(-37,22,8.8f,13.2f),
                R(-36,23.8f,9.4f,13.6f),R(-34,26.3f,10,13.4f),R(-32,27,10.3f,12),
                R(-30,26.9f,10.4f,9),R(-28,26,10.1f,6),R(-26,24.4f,9.7f,3.2f),
                R(-23,22,9.2f,1),R(-17,18.5f,8.9f),R(-11,15,9.4f),
                R(-6,11.6f,9.8f),R(-2,9.5f,10),R(3,7.4f,10.4f),
                R(7,6,11),R(12,4.7f,12),R(17,3,12),R(23,1,14),R(31,0,14)
            };
            float Nose(float px,float y)
            {
                float h=y*1000, x=Mathf.Abs(px)*1000;
                if(h<=-58 || h>=31 || x>=40) return 0;
                int i=1;
                while(h>nasal[i].y)i++;
                var a=nasal[i-1];var b=nasal[i];
                float t=Mathf.InverseLerp(a.y,b.y,h);
                float reach=Mathf.Lerp(a.w,b.w,t);
                float scale=Mathf.Lerp(a.d,b.d,t)+(damon?.42f:0);
                float arch=Mathf.Lerp(a.z,b.z,t);
                float bend=(captain?1.15f:-.4f)*Bell((h+16)/13);
                float u=(px*1000-bend)/scale;
                float ridge=reach*(damon?.936f:1.038f)*Bell(u*.92f)*(1-.10f*u*u);
                float wing=arch*Bell((x-13.6f)/5.65f);
                float sulcus=1.54f*Bell((x-20.1f)/2.4f)*Bell((h+36)/6);
                float hollow=3.4f*Bell((x-10.1f)/4.2f)*Bell((h+39.5f)/1.9f);
                return .001f*(Mathf.Sqrt(ridge*ridge+wing*wing)-sulcus-hollow);
            }
            Vector3 Sculpt(Vector3 p,float facing)
            {
                if(facing<=0)return p;
                float x=Mathf.Abs(p.x),y=p.y;
                float orbit=Bell((x-.032f)/.020f);
                float browLine=(damon?.016f:.014f)+.002f*S((x-.019f)*86)+p.x*.017f;
                float socket=-.0055f*orbit*Bell((y-.002f)/.011f);
                float shelf=(captain?.0063f:.0048f)*orbit*Bell((y-browLine)/.0105f);
                float plane=.0057f*Bell((x-.039f)/.029f)*Bell((y+.004f)/.061f)
                    +.0038f*Bell((x-.053f)/.021f)*Bell(y/.032f);
                float glabella=.0027f*Bell(x/.014f)*Bell((y-.016f)/.009f)
                    -.0017f*Bell((x-.005f)/.0027f)*Bell((y-.024f)/.011f);
                float cheek=.0041f*Bell((x-.043f)/.024f)*Bell((y+.022f)/.018f)
                    -.002f*Bell((x-.051f)/.019f)*Bell((y+.050f)/.020f);
                float muzzle=.0056f*Bell(x/.025f)*Bell((y+.061f)/.014f)
                    -.0023f*Bell((x-.024f+(y+.052f)*.47f)/.0046f)*Bell((y+.053f)/.014f)
                    +.0018f*Bell((x-.004f)/.0027f)*Bell((y+.050f)/.008f);
                float nose=Nose(p.x,y);
                p.z+=Ease(.04f,.55f,facing)*(plane+socket+shelf+glabella+cheek+muzzle+nose);
                return p;
            }
            Vector3 FacePoint(float a,float y)=>Sculpt(Slice(y).At(a),C(a));
            Vector3 SurfaceAt(float x,float y,float lift)
            {
                var r=Slice(y);
                float f=Mathf.Sqrt(Mathf.Max(0,1-x*x/(r.w*r.w)));
                return Sculpt(V(x,y,r.z+r.d*f),f)+V(0,0,lift);
            }
            Grid(Skin,enemy?48:104,shape.Length-1,(u,v)=>{
                var ring=shape[Mathf.RoundToInt(v*(shape.Length-1))];
                float a=(u-.5f)*Tau;
                a-=.525f*S(a)+.022f*S(2*a);
                return Sculpt(ring.At(a),C(a));
            });
            // Carry the back of the jaw into the neck. The lower edge shares
            // the chest motion, so turning the head does not expose a gap.
            const int n=32;
            for(int j=0;j<=8;j++)
            for(int i=0;i<=n;i++)
            {
                float v=j*.125f,u=i/(float)n,a=(u-.5f)*Tau;
                float tendon=Bell((Mathf.Abs(a)-.34f-1.27f*v)/.235f)*S(v*Mathf.PI);
                float w=.065f+.0065f*tendon+.0028f*C(v*Tau);
                float d=.0715f+.005f*tendon+.0048f*Bell(a/.29f)*Bell((v-.42f)/.13f);
                Point(V(w*S(a),-.168f+.141f*v,d*C(a)-.014f+.007f*v),Skin,u,v,Chest,1-Ease(.2f,.96f,v));
                int k=vertices.Count-1;
                if(i>0 && j>0)Stitch(k-n-2,k-n-1,k,k-1);
            }
            for(int s=-1;s<=1;s+=2)
            {
                // The cornea has one curvature across all three pigments.
                // A low upper lid partially covers the iris in the resting pose.
                const float span=.027f, inner=.0185f;
                float openness=(damon?1.045f:.955f)+s*.019f;
                float Corner(float t)=>.00004f+.00128f*t+s*.00021f;
                float Arc(float t)=>Mathf.Pow(Mathf.Max(0,S(Mathf.PI*t)),.755f);
                float UpperLid(float t)=>Corner(t)+openness*(.00393f-.00175f*(t-.5f))*Arc(t);
                float LowerLid(float t)=>Corner(t)-openness*(.00282f+.00135f*(t-.5f))*Arc(t);
                Vector3 Cornea(float t,float y,float offset)
                {
                    float q=y-.0011f;
                    float dome=.00096f+.00366f*S(Mathf.PI*t)-q*q*32;
                    var p=SurfaceAt(s*(inner+span*t),.0011f,dome+offset);
                    p.y=y;
                    return p;
                }
                int lidSteps=enemy?10:18;
                Grid(Linen,lidSteps,4,(u,v)=>Cornea(u,Mathf.Lerp(LowerLid(u),UpperLid(u),v),0),s<0);
                float irisX=.484f+(damon?.004f:0);
                float irisY=.00124f+s*.00021f+(damon?.00039f:0);
                void Iris(int pigment,float radius,float offset)
                {
                    Grid(pigment,enemy?8:14,4,(u,v)=>{
                        float a=(u-.5f)*Mathf.PI;
                        float t=irisX+radius*S(a)/span;
                        float y=irisY+(2*v-1)*radius*C(a);
                        return Cornea(t,Mathf.Clamp(y,LowerLid(t),UpperLid(t)),offset);
                    },s<0);
                }
                Iris(Eye,.00615f,.00019f);
                if(!enemy) Iris(Belt,.00548f,.00034f);
                Iris(Eye,.00265f,.00049f);
                if(!enemy)
                    Egg(Linen,Cornea(irisX-s*.068f,irisY+.00145f,.00063f),.00059f,.00054f,.00038f,6,4);
                const float margin=.00053f;
                Vector3 Lid(float t,float v,bool upper)
                {
                    float arc=Arc(t);
                    float y=upper?UpperLid(t):LowerLid(t);
                    float rise=(upper?.0108f:-.0101f)*(.41f+.59f*arc);
                    float x=inner+span*t;
                    float gap=Cornea(t,y,margin).z-SurfaceAt(s*x,y,0).z;
                    float roll=upper?.00049f*Bell((v-.14f)/.14f)-.00046f*Bell((v-.44f)/.1f)
                                    :.00036f*Bell((v-.25f)/.19f);
                    float lift=gap*(1-Ease(0,1,v))+roll*arc*Ease(0,.12f,v)-.00061f*Ease(.68f,1,v);
                    return SurfaceAt(s*(x+(t-.5f)*v*.012f),y+v*rise,lift);
                }
                int rings=enemy?4:7;
                Grid(Skin,lidSteps,rings,(u,v)=>Lid(u,v,true),s<0);
                Grid(Skin,lidSteps,rings,(u,v)=>Lid(u,v,false),s>0);
                Grid(Tan,lidSteps,1,(u,v)=>Cornea(u,UpperLid(u),margin*v),s<0);
                Grid(Tan,lidSteps,1,(u,v)=>Cornea(u,LowerLid(u),margin*v),s>0);
                for(int end=0;end<2;end++)
                {
                    int side=s*(2*end-1);
                    Grid(Skin,rings,2,(u,v)=>Mix(Lid(end,u,false),Lid(end,u,true),v)
                        +V(side*.00063f*S(v*Mathf.PI)*S(u*Mathf.PI),0,0),side<0);
                }
                // The lash roots taper into the inner canthus. Let the lower
                // lid catch the key light without drawing an outline around it.
                Grid(Beard,lidSteps,1,(u,v)=>{
                    float t=.07f+.928f*u;
                    float edge=(.032f+.025f*t)*Ease(.04f,.27f,t);
                    return Lid(t,v*edge,true)+V(0,0,.00014f);
                },s<0);
                Grid(Tan,4,3,(u,v)=>{
                    float t=u*(.084f+.012f*S(v*Mathf.PI));
                    return Cornea(t,Mathf.Lerp(LowerLid(t),UpperLid(t),v),.00016f);
                },s<0);

                // Short upright inner hairs turn into overlapping lateral
                // sweeps. Vary the pitch and density across the supercilium.
                Vector3 Brow(float t,float height,float lift)
                {
                    float x=.012f+t*.044f;
                    float y=(damon?.0168f:.0139f)+(damon?.0022f:.0041f)*S(t*2.83f)
                        -.0039f*t*t+s*(.00073f-.00051f*t)+.00036f*S(8*t+s)+height;
                    return SurfaceAt(s*x,y,lift);
                }
                float thick=damon?.00256f:.00295f;
                float BrowWidth(float t)=>thick*(.33f+.67f*Ease(0,.16f,t))*(1-.87f*Ease(.49f,1,t));
                Grid(enemy?Beard:Tan,22,3,(u,v)=>{
                    float width=BrowWidth(u)*(.82f+.14f*S(u*36+s));
                    return Brow(u,width*(2*v-1),.00053f*S(v*Mathf.PI)-.00012f);
                },s<0);
                if(!enemy)
                {
                    int hairCount=damon?51:58;
                    for(int j=0;j<hairCount;j++)
                    {
                        float root=(j+.46f*C(j*12.73f+s))/hairCount*.855f;
                        float sweep=.057f+.129f*Ease(0,.61f,root)+.025f*C(7.49f*j);
                        float angle=1.38f-1.32f*root+.38f*S(j*4.22f+s);
                        float h0=-.84f+.48f*C(2.56f*j+s)+.49f*root;
                        if(j%3==0){h0+=.81f;angle*=.48f;}
                        int dye=j%7==0?Tan:j%4==0?Hair:Beard;
                        Strand(dye,4,.00053f+.0001f*S(j*5),Vector3.forward,t=>{
                            float w=root+t*sweep;
                            float h=BrowWidth(w)*(h0+t*angle+.24f*S(t*Mathf.PI));
                            float lift=.00048f+.00052f*S(t*Mathf.PI)+.00014f*C(j*6.5f);
                            return Brow(w,h,lift);
                        },1,.08f);
                    }
                }
                // Place the opening on the return of the ala. The inner edge
                // follows the septum while the outer edge rolls up to the rim.
                Vector3 Nostril(float t,float h)
                {
                    float x=.0059f+.0094f*t;
                    float y=-.03894f-.00103f*t+h*Arc(t);
                    return SurfaceAt(s*x,y,.00056f+.00068f*Arc(t));
                }
                Grid(Beard,14,5,(u,v)=>Nostril(u,(v-.5f)*.0034f),s<0);
                Grid(Tan,14,2,(u,v)=>Nostril(u,.00168f+v*.00093f),s<0);
                if(enemy) continue;

                // A tilted pinna with a recessed bowl, returning helix and
                // rounded lobe. Radius and height share the same surface.
                Vector3 Ear(float a,float r)
                {
                    float h=C(a)*r;
                    float q=-S(a)*r;
                    float y=-.014f+.0304f*h-.0038f*(1-r);
                    float z=-.006f+.0171f*q*(1+.22f*h)-.0057f*h+.0034f*(1-r);
                    float rim=(.0046f+.0017f*h)*Bell((r-.83f)/.15f);
                    float x=.087f-.0062f*q+rim+.004f*Bell((h+.72f)/.31f)
                        -.0086f*Ease(.89f,1,r)+.002f*h;
                    return V(s*x,y,z);
                }
                Grid(Tan,22,3,(u,v)=>Ear(u*Tau,.005f+.375f*v),s<0);
                Grid(Skin,22,6,(u,v)=>Ear(u*Tau,.38f+.62f*v),s<0);
                Grid(Skin,22,3,(u,v)=>{
                    var p=Ear(u*Tau,1);
                    return Mix(p,V(s*.063f,-.014f,-.009f),v)+V(.001f*s*S(v*Mathf.PI),0,0);
                },s<0);
                Vector3 outward=V(s,0,.24f);
                Strand(Skin,12,.0025f,outward,t=>Ear(-.97f+3.73f*t,.49f+.07f*S(3.4f*t)),3,.42f);
                Strand(Skin,7,.0018f,outward,t=>Ear(1.24f-.7f*t,.53f-.55f*t),3,.28f);
                Egg(Skin,V(s*.086f,-.018f,.0018f),.0037f,.0058f,.0043f,8,5);
            }
            BeardAndLips(FacePoint);
            if(enemy) Helmet(); else HairMass(FacePoint);
        }

        void BeardAndLips(System.Func<float,float,Vector3> facePoint)
        {
            // Follow the actual cheek and jaw sections all the way back to the
            // ears. Turn both edges into the skin rather than leaving a cut rim.
            float density=enemy?.58f:armored?1f:.38f;
            Vector3 Jaw(float a,float t)
            {
                float w=Mathf.Abs(a),side=S(a)*S(a);
                float temple=Ease(1.096f,1.305f,w)*(1-Ease(1.36f,1.585f,w));
                float upper=-.078f+.03f*Ease(.235f,1.03f,w)+.018f*side
                            +.005f*Bell(a/.12f)+.062f*temple-.012f*Ease(1.43f,1.61f,w);
                upper+=.0011f*S(16*a)+.0008f*C(23*a)-.005f*(1-density);
                float rim=-.105f+.031f*side;
                var q=facePoint(a,Mathf.Lerp(upper,rim,t*1.19f));
                float fullness=Ease(0,.33f,t)*(1-Ease(.81f,1,t));
                float grain=.00093f*S(17*a+1.2f*C(6*t+3*a))+.00057f*C(39*a+2*S(t*6));
                float depth=density*(.0048f+.0059f*Bell(a/.69f)+grain);
                float coat=(.0015f+depth)*fullness*(1-Ease(1.40f,1.63f,w));
                float chin=(.011f+.009f*density+grain)*Ease(.49f,.862f,t);
                var p=q+V(S(a)*coat,-chin,C(a)*coat);
                p.z+=.002f*Bell(a/.48f)*fullness;
                p-=V(S(a),0,C(a))*(.00052f*(1-fullness));
                // Carry the beard underneath the chin before curling into the
                // neck. The short beard also needs to cover the chin in profile.
                float fold=Ease(.825f,1,t);
                p.x*=1-.32f*fold;
                p.z=Mathf.Lerp(p.z,.003f,fold);
                p.y=Mathf.Lerp(p.y,-.083f+.022f*side,Ease(.931f,1,t));
                return p;
            }
            Grid(Beard,enemy?40:84,enemy?17:21,(u,v)=>Jaw((u-.5f)*3.26f,1-v));
            var random=new System.Random(179);
            float Pick()=>(float)random.NextDouble();
            // Overlapping short curls follow the jaw instead of running in
            // parallel grooves from the upper cheek all the way to the chin.
            int locks=enemy?32:armored?110:91;
            for(int j=0;j<locks;j++)
            {
                float a=(j+.25f+.5f*Pick())*(3.06f/locks)-1.53f;
                float phase=Pick()*Tau;
                float root=.018f+.381f*Pick(),end=.54f+.337f*Pick();
                float width=(.00144f+.00164f*Pick())*(.73f+.27f*density);
                var normal=V(S(a),-.16f,C(a));
                Strand(j%3==1?Beard:Hair,7,width,normal,t=>{
                    float k=Mathf.Lerp(root,end,t);
                    float sweep=.044f*S(phase+6*t)*S(t*3.14f)-.105f*S(2*a)*t;
                    float curl=.00097f*S(phase+8*t)+.0011f*density;
                    return Jaw(a+sweep,k)+normal*(S(3.2f*t)*curl-.00036f)
                           +V(0,-.0024f*density*t*t,0);
                },2,.13f,.37f);
            }
            // Short, staggered roots soften the cheek line. At the temples
            // they run into the locks in front of the ear, clear of its rim.
            for(int s=-1;s<=1;s+=2)
            {
                int roots=enemy?16:38;
                for(int j=0;j<roots;j++)
                {
                    float a=s*(.041f+(j+Pick())*1.32f/roots);
                    float end=.15f+Pick()*.14f;
                    var n=V(S(a),0,C(a));
                    float border=.00075f+.0034f*Pick();
                    float anchor=Jaw(a,0).y+border;
                    // Taper towards the cheek. Beginning the full-width
                    // section above the hairline made the roots look cut off.
                    Strand(j%3==1?Hair:Beard,4,.00081f,n,v=>{
                        float t=1-v;
                        float bend=a-s*(.021f+.026f*S(j*5)) *t;
                        var root=facePoint(bend,anchor)-n*.00008f;
                        return Mix(root,Jaw(bend,t*end),t)+n*(.00089f*S(3*t));
                    },1,.045f);
                }
                if(enemy)continue;
                for(int j=0;j<11;j++)
                {
                    float a=s*(1.19f+j*.024f);
                    var n=V(S(a),0,C(a));
                    float start=.048f-.012f*Pick(),height=.068f+.02f*Pick();
                    Strand(j%4==0?Beard:Hair,9,.00232f,n,t=>{
                        float bend=a+s*.067f*S(j*.46f+6*t);
                        return facePoint(bend,start-height*t)+n*(.0057f-.0014f*t+.001f*C(8*t+j));
                    },2,.12f,.38f);
                }
            }

            // A gently parted mouth with an inset dark seam. Each surface
            // shares the same corner line and follows the cheek at either end.
            Vector3 Lip(float u,float v,int part)
            {
                float x=2*u-1, w=Mathf.Abs(x), taper=1-x*x;
                float seam=-.062f-.0021f*x*x+.00067f*S(x*5+.25f);
                float gap=(armored?.00054f:.00198f)*taper;
                float bow=.0038f+.0024f*Bell((w-.33f)/.25f);
                float y=part==0?seam+(v*2-1)*(gap+.00052f):
                        part==1?seam+gap+v*bow*taper:seam-gap-(1-v)*.00615f*taper;
                var p=facePoint(x*.356f,y);
                float wet=part==0?.00134f:.00171f+.00264f*S(v*Mathf.PI);
                p.z+=.00032f+taper*wet;
                return p;
            }
            Grid(Eye,20,4,(u,v)=>Lip(u,v,0));
            Grid(Tan,20,4,(u,v)=>Lip(u,v,1));
            Grid(Tan,20,4,(u,v)=>Lip(u,v,-1));
            // Keep a continuous pad on the upper lip. Short hairs fan out
            // from beneath the nose and meet both mouth corners on the skin.
            Vector3 Moustache(float x,float t)
            {
                float w=Mathf.Abs(x),part=Bell(x/.114f);
                float top=-.0455f-.0158f*w*w*w-.0021f*part;
                float bottom=-.055f-.0108f*w*w+.0014f*part;
                var p=facePoint(x*.455f,Mathf.Lerp(top,bottom,t)+.00048f*S(x*13));
                float depth=.0014f+.00143f*density+.00032f*C(18*x+2*t);
                p.z+=depth*S(t*Mathf.PI)*(1-.51f*part)*(1-Ease(.78f,1,w))-.00016f;
                return p;
            }
            Grid(Beard,enemy?18:32,6,(u,v)=>Moustache(2*u-1,1-v));
            for(int s=-1;s<=1;s+=2)
            for(int j=0;j<(enemy?8:19);j++)
            {
                float k=(j+Pick()*.71f)/(enemy?8:19);
                float start=.006f+.706f*k,finish=.13f+.875f*k;
                float reach=.79f+.263f*Pick();
                Strand(j%3==0?Beard:Hair,6,.00129f,Vector3.forward,t=>{
                    float u=Mathf.Lerp(start,finish,t)+.027f*S(3*t+j*.57f);
                    return Moustache(s*u,t*reach)+V(0,-.00079f*t,.00094f*S(t*2.8f));
                },2,.09f,.47f);
            }
        }

        // Root-to-tip UVs follow the wet groups, including the finer fibres
        // that separate at each bend. All of this is built once on the head.
        void CaptainCurls(System.Func<float,float,float,Vector3> surface)
        {
            var seed=new System.Random(497);
            float Pick()=>(float)seed.NextDouble();
            Grid(Hair,64,16,(u,v)=>surface((u+.25f)*Tau,.001f+v*.999f,0),true);

            // A shallow crescent catches the light across each lock. Transport
            // the frame over the crown so a curl can turn back on itself.
            void Curl(int dye,int steps,int ribs,float width,System.Func<float,Vector3> curve,
                      float tip=.084f)
            {
                int start=vertices.Count;
                var p=curve(0);
                var prior=p;
                var across=Vector3.zero;
                float taperStart=.446f+.022f*(start%9);
                for(int j=0;j<=steps;j++)
                {
                    var next=j<steps?curve((j+1f)/steps):p;
                    float v=j/(float)steps;
                    var travel=(next-prior).normalized;
                    var outside=V(p.x*1.32f,(p.y-.012f)*.83f,p.z+.009f).normalized;
                    var axis=Vector3.Cross(travel,outside);
                    if(j>0)
                    {
                        var transported=Vector3.ProjectOnPlane(across,travel);
                        if(Vector3.Dot(transported,axis)<0)axis*=-1;
                        axis+=transported*.67f;
                    }
                    across=axis.normalized;
                    var normal=Vector3.Cross(across,travel);
                    float shape=(.42f+.58f*Ease(0,.218f,v))*(1-(1-tip)*Ease(taperStart,1,v));
                    float w=width*shape*(1+.092f*S(13*v+start));
                    for(int r=0;r<=ribs;r++)
                    {
                        float u=r/(float)ribs,x=u*2-1;
                        Point(p+across*(x*w)+normal*(.31f*w*(1-x*x)),dye,u,v);
                        int k=vertices.Count-1;
                        if(j>0 && r>0)Stitch(k-ribs-2,k-ribs-1,k,k-1);
                    }
                    prior=p;
                    p=next;
                }
            }

            // Interleaved S waves start at the whorl and again above the ears.
            // The wet groups cross one another instead of radiating in grooves.
            for(int i=0;i<70;i++)
            {
                bool under=i>=40;
                float a=under?1.18f+(i-40+.76f*Pick())*3.93f/30:(i+.8f*Pick())*Tau/40;
                float rear=1-Ease(-.6f,.46f,C(a));
                float root=under?.336f+.172f*Pick():.023f+.102f*Pick();
                float end=under?.766f+.156f*Pick():.559f+.312f*Pick();
                float phase=Pick()*Tau, frequency=9.7f+5.6f*Pick();
                float radius=.0061f+.0057f*Pick();
                float width=.0047f+.0034f*Pick();
                float part=.422f*S(a+.49f)+.163f;
                float fork=Pick()<.5f?-1:1;
                var tangent=V(C(a),0,-S(a));
                Vector3 Wave(float t)
                {
                    float turn=phase+t*frequency+.61f*S(4.8f*t);
                    float rise=Ease(0,.191f,t)*(1-.54f*Ease(.72f,1,t));
                    float q=Mathf.Lerp(root,end,t)+.026f*S(turn)*rise;
                    float theta=a+part*(t-.559f)+.107f*S(turn*.57f);
                    var p=surface(theta,q,-.003f+rise*(.009f+.0041f*C(turn)));
                    p+=tangent*(radius*rise*S(turn));
                    p.x-=.011f*t*t;
                    p.y+=.0061f*rise*C(turn+.91f)-rear*(under?.011f:.004f)*t*t;
                    return p;
                }
                Curl(i%6==1?Beard:Hair,16,i%5==0?3:2,width,Wave,.052f+.012f*(i%4));
                Curl(i%5==3?Beard:Hair,under?13:12,1,.00108f+.00075f*Pick(),t=>{
                    var p=Wave(t);
                    float bend=S(t*frequency+phase);
                    return p+tangent*(fork*width*(.53f+.81f*t*bend))+
                        V(-.004f*t*t,.0037f*t*bend,-.0021f*rear*t);
                });
            }

            // Clusters at the nape turn back under the hairline. Their
            // returning hooks break the silhouette without exposing neck
            // through a row of thin, evenly spaced ends.
            for(int i=0;i<21;i++)
            {
                float a=1.74f+(i+.64f*Pick())*2.83f/21;
                float start=.47f+.119f*Pick();
                float length=Pick();
                float phase=Tau*Pick(), sign=Pick()>.54f?-1:1;
                float bend=.5f+.5f*S(phase+4.1f*a);
                float end=.796f+.112f*length+.041f*bend;
                float depth=.021f+.029f*length;
                float returnAt=.635f+.143f*bend;
                var tangent=V(C(a),0,-S(a));
                var outward=V(S(a),0,C(a));
                Vector3 Hook(float t)
                {
                    float angle=phase+t*8.5f+1.64f*t*t;
                    float lift=Ease(0,.217f,t);
                    var p=surface(a+.101f*S(phase+5.9f*t),Mathf.Lerp(start,end,t),
                                  -.004f+lift*(.012f+.004f*C(angle)));
                    float tuck=Ease(returnAt,1,t);
                    p+=tangent*(.0129f*S(angle)*lift+sign*(.007f*t+.012f*tuck));
                    p+=outward*(.008f*lift-(.012f+.008f*(1-length))*tuck);
                    p.y+=.0073f*C(angle)*lift-depth*(Ease(.158f,.803f,t)-(.81f-.42f*length)*tuck);
                    p.x-=.011f*t;
                    return p;
                }
                Curl(i%5==2?Beard:Hair,13,2,.0045f+.0026f*Pick(),Hook,.048f+.064f*bend);
                Curl(Hair,11,1,.00153f,t=>Hook(t)+tangent*(.007f*t*S(phase+9*t))+
                     outward*(.0028f*t)+V(0,-(.003f+.007f*bend)*t*t,0));
            }

            // Flyaways lean into the same crosswind as the mantle. Two
            // nearby filaments separate around each loop and meet the mass
            // again. Leave a little daylight between the largest arcs.
            for(int i=0;i<45;i++)
            {
                bool high=i<21;
                bool crest=high && (i==2 || i==7 || i==12 || i==18);
                bool side=!high && i%4==3;
                float a=high?(i+Pick())*Tau/21:1.47f+(i-21+Pick())*3.37f/24;
                if(crest)a=3.22f+.94f*S(i*2.1f);
                if(side)a=3.98f+.53f*S(i*2.43f);
                float start=high?.032f+.175f*Pick():.214f+.41f*Pick();
                float run=high?.212f+.12f*Pick():.185f+.16f*Pick();
                float phase=Pick()*Tau,spin=5.83f+4.8f*Pick();
                float wind=.008f+.028f*Pick(),lift=.013f+.017f*Pick();
                if(crest){start+=.048f;lift+=.009f;wind+=.014f;}
                if(side){start=.178f+.53f*start;wind+=.019f;lift+=.005f;}
                var tangent=V(C(a),0,-S(a));
                Vector3 Loose(float t)
                {
                    float q=phase+spin*t;
                    float arc=S(Mathf.PI*t);
                    var p=surface(a+.27f*t+.103f*arc*S(q),start+run*t,
                                  -.0042f+arc*(lift+.0058f*C(q)));
                    p+=tangent*(.012f*arc*S(q));
                    return p+V(-wind*arc*(t*1.50f+(side?.34f:0)),.0087f*arc*C(q+.51f),-.003f*arc);
                }
                int steps=high?14:13;
                Curl(i%5==0?Beard:Hair,steps,1,.00107f+.00089f*Pick(),Loose);
                Curl(Hair,steps,1,.00083f+.0005f*Pick(),t=>{
                    float s=S(Mathf.PI*t);
                    return Loose(t)+tangent*(.0062f*s*C(phase+8*t))+
                        V(-.0041f*s,.0033f*s*S(phase+4*t),-.0032f*s);
                });
                if(i%4==1 || i==16 || i==40)Curl(Hair,17,2,.0022f,t=>
                    Loose(t)+V(.0018f*t,-.0028f*S(Mathf.PI*t),.0019f*t));
            }
        }

        void HairMass(System.Func<float,float,Vector3> facePoint)
        {
            // A continuous cap closes the part, temples and nape. The whorl,
            // broad wet curls and fine split ends all follow the same surface.
            bool captain=armored;
            Vector3 Crown(float a,float t,float lift)
            {
                float x=S(a),z=C(a);
                float rear=1-Ease(-.54f,.24f,z);
                float temple=1-Ease(.16f,.744f,z);
                float hairline=1.187f+.447f*temple+.615f*rear;
                hairline+=.017f*C(6*a)+.023f*S(3*a)+.011f*S(13*a);
                hairline+=.069f*Bell((x+.13f)/.31f)*Ease(.62f,.93f,z);
                float angle=t*hairline;
                float flow=14*a+1.27f*S(8*t+2*a)-t*2.7f;
                float ridges=t*(.0023f*C(flow)+.0011f*C(flow*2+5*t));
                float r=lift+ridges;
                float w=S(angle);
                var p=V((.097f+r)*x*w-.006f*(1-t),
                         .019f+(.119f+r)*C(angle)-.018f*t*t*rear,
                         (.119f-.007f*z+r)*z*w-.010f);
                if(captain)
                {
                    float bend=S(7*a+1.23f*S(7*t)+4*t)+.47f*C(13*a-9*t);
                    // Keep the windward temple under the curls as the part
                    // sweeps across the crown.
                    p.x+=.0085f*x*w-.004f*(1-t)-.0028f*w*bend;
                    p.y+=(.0057f+.0062f*w*bend)*(1-t);
                    // Continue over the neck below the last skull section.
                    // A ripple at the collar replaces the straight cut edge.
                    float taper=Ease(.845f,1,t);
                    var baseLine=V(x*(.085f-.023f*taper+r),
                        -.069f+.008f*S(6*a+1.37f)+.0048f*C(11*a)+.0028f*bend,
                        z*(.099f-.031f*taper+r)-.014f);
                    p=Mix(p,baseLine,rear*Ease(.664f,1,t));
                }
                // Comb the last few rows down to the exact forehead, not a
                // second ellipsoid. This avoids a hard ledge over the temples.
                if(t<=.72f)return p;
                float y=.019f+.119f*C(angle)-.018f*t*t*rear;
                float edge=(.013f+rear*.008f+ridges)*(1-Ease(.766f,1,t));
                var root=facePoint(a,y)+V(x,0,z)*(edge+lift-.00074f);
                return Mix(p,root,Ease(.72f,.958f,t)*(captain?1-rear:1));
            }
            if(captain)CaptainCurls(Crown);
            else Grid(Hair,78,21,(u,v)=>Crown((u+.25f)*Tau,1-v*.999f,0));
            var rng=new System.Random(captain?312:151);
            float Rand()=>(float)rng.NextDouble();

            // Damon wears a softer, longer part in two overlapping courses.
            // Each lock starts under the cap and emerges through the previous
            // row. Forked ends retain their parent curl rather than floating.
            const int top=42, lower=28;
            if(!captain)for(int i=0;i<top+lower;i++)
            {
                bool low=i>=top;
                float a=low?1.06f+(i-top+.23f+.54f*Rand())*4.16f/lower:
                            (i+.16f+.66f*Rand())*Tau/top;
                float rear=1-Ease(-.64f,.45f,C(a));
                const float wind=.006f;
                float start=low?.39f+.15f*Rand():.027f+.116f*Rand();
                float end=low?.898f+.045f*Rand():.655f+.251f*Rand();
                float drop=low?.013f+rear*(.011f+.017f*Rand()):.004f+.009f*Rand();
                drop+=low?.010f:.003f;
                float width=(low?.0059f:.0065f)+Rand()*.0033f;
                float phase=Rand()*Tau, turn=6.9f+3.4f*Rand();
                float curl=.0045f+.0046f*Rand();
                float sweep=.34f*S(a+.34f);
                var radial=V(S(a),low?.035f:.51f,C(a));
                var tangent=V(C(a),0,-S(a));
                Vector3 Lock(float t)
                {
                    float spin=phase+t*turn;
                    float rise=Ease(0,.285f,t)*(1-.48f*Ease(.77f,1,t));
                    float q=Mathf.Lerp(start,end,t);
                    float theta=a+sweep*(t-.46f)+.085f*S(spin*.72f);
                    float volume=rise*(.0079f+.0038f*C(spin))-.0023f;
                    var p=Crown(theta,q,volume);
                    p+=tangent*(rise*curl*S(spin));
                    p+=V(-wind*t*t,.004f*rise*S(spin+.55f)-drop*t*t*t,-.004f*rear*t*t);
                    return p;
                }
                Strand(i%7==2?Beard:Hair,15,width,radial,Lock,3,.126f,.39f);
                float split=i%2==0?1:-1;
                Strand(i%5==1?Beard:Hair,10,.00109f+.00076f*Rand(),radial,t=>
                    Lock(t)+tangent*(split*width*(.39f+t*.72f*S(t*8+phase)))+
                    radial*(.0031f*t)+V(-.0032f*t*t,.0024f*t*S(9*t+phase),0),1,.103f,.34f);
            }

            // Individual forehead curls follow the brow rather than crossing
            // the eyes. Damon's fringe is heavier and falls farther forward.
            int fringe=captain?16:21;
            for(int i=0;i<fringe;i++)
            {
                float a=-1.105f+(i+.34f+.36f*Rand())*2.21f/fringe;
                float phase=Tau*Rand();
                float drop=(captain?.013f:.019f)+.026f*Rand();
                float curl=.005f+.007f*Rand();
                var n=V(S(a),.36f,C(a));
                var tangent=V(C(a),0,-S(a));
                Vector3 Forelock(float t)
                {
                    float spin=phase+8.3f*t;
                    float lift=.008f*S(2.45f*t)-.001f;
                    var q=Crown(a+.153f*S(5*t+phase),.606f+.334f*t,lift);
                    q+=tangent*(curl*S(spin)*t);
                    q.y=Mathf.Max(.019f+.003f*S(phase),q.y-drop*t*t+.0048f*t*C(spin));
                    q.z+=.0065f*t;
                    return q;
                }
                Strand(Hair,14,.002f+.0027f*Rand(),n,Forelock,2,.126f,.39f);
                Strand(i%5==1?Beard:Hair,10,.0011f,n,t=>
                    Forelock(t)+tangent*(.0047f*t*C(phase+t*5))+n*(.0018f*t),1);
            }
            // Stagger the short hairs where the solid cap meets bare skin.
            for(int i=0;i<30;i++)
            {
                float a=-1.31f+(i+Rand())*.087f;
                float phase=Rand()*Tau, drop=.002f+.013f*Rand();
                var n=V(S(a),.13f,C(a));
                Strand(i%4==1?Beard:Hair,9,.00074f+.00066f*Rand(),n,t=>{
                    float angle=a+.116f*S(phase+3.8f*t)*t;
                    var p=Crown(angle,.805f+.175f*t,.0029f*S(t*2.44f)-.00027f);
                    p.y-=drop*t*t;
                    return p+n*(.0022f*t);
                },1,.16f);
            }

            // A few shorter loose strands catch backlight along the silhouette.
            if(captain)return;
            const int wisps=34;
            for(int i=0;i<wisps;i++)
            {
                float a=.75f+4.8f*Rand(), start=.07f+.56f*Rand();
                float phase=Rand()*Tau, turn=6.7f+Rand()*2.8f;
                float drift=.006f+.009f*Rand();
                var normal=V(S(a),.27f,C(a));
                var tangent=V(C(a),0,-S(a));
                Strand(i%6==0?Beard:Hair,12,.00081f+.00061f*Rand(),normal,t=>{
                    float spin=phase+t*turn, rise=S(t*2.77f);
                    var p=Crown(a+.14f*t,start+.296f*t,-.002f+rise*(.013f+.005f*C(spin)));
                    return p+tangent*(.009f*rise*S(spin))+V(-drift*t*t,.005f*rise*C(spin)-.008f*t*t,0);
                },1);
            }
        }

        void Helmet()
        {
            // Close-fitting iron cap with individual hinged cheek pieces.
            Loft(Steel,30,R(.016f,.095f,.114f,-.007f),R(.045f,.097f,.114f,-.008f),
                R(.082f,.085f,.101f,-.011f),R(.117f,.058f,.076f,-.013f),
                R(.133f,.032f,.043f,-.016f),R(.14f,.001f,.001f,-.014f));
            Loft(Iron,30,R(.014f,.098f,.116f,-.007f),R(.03f,.099f,.117f,-.008f));
            Loft(Brass,30,R(.026f,.099f,.118f,-.007f),R(.029f,.099f,.118f,-.007f));
            for(int s=-1;s<=1;s+=2)
            {
                Grid(Steel,18,8,(u,v)=>{
                    float a=.43f+u*2.72f+.18f*(1-v)*(1-u);
                    float baseY=-.091f+.033f*S(u*4.15f)+.016f*Ease(.86f,1,u);
                    float top=.03f-.052f*Mathf.Clamp01(1-u*4.4f);
                    return V(s*.096f*S(a),Mathf.Lerp(baseY,top,v),.118f*C(a)-.004f);
                },s<0);
                Cord(Brass,.0024f,V(.056f*s,-.084f,.094f),V(.041f*s,-.022f,.104f),
                     V(.071f*s,.001f,.078f),V(.084f*s,.022f,.054f));
                Egg(Brass,V(.096f*s,.004f,.007f),.004f,.008f,.008f);
                for(int j=0;j<6;j++)
                {
                    float a=.31f+j*.476f;
                    Egg(Brass,V(.098f*s*S(a),.038f,.116f*C(a)-.008f),.003f,.003f,.003f,6,4);
                }
            }
            Loft(Steel,9,R(-.048f,.008f,.004f,.126f),R(-.04f,.01f,.005f,.124f),
                 R(.014f,.007f,.007f,.112f),R(.03f,.017f,.007f,.108f));
        }

        void Shield()
        {
            bone=Upper+2;
            const float radius=.378f;
            Vector3 Disk(float a,float r,float dz=0)
                => V(r*S(a),r*C(a),.144f-.612f*r*r+dz+.0007f*S(a*16)*r);
            void Annulus(int color,float low,float high,float depth,int rows=2,bool invert=false)
                => Grid(color,56,rows,(u,v)=>Disk(u*Tau,Mathf.Lerp(low,high,v),depth),invert);
            // The reverse is a dark concave hide panel with a leather loop
            // over a bronze grip and two stitched reinforcement straps.
            Annulus(Belt,.0001f,radius,-.033f,11,true);
            Annulus(Sole,.274f,.325f,-.035f,2,true);
            Annulus(Shade,.316f,.335f,-.036f,2,true);
            Annulus(Brass,.368f,radius,-.037f,2,true);
            Rod(Hide,V(-.114f,0,0),V(.114f,0,0),.014f);
            for(int s=-1;s<=1;s+=2)
            {
                Rod(Shade,V(.092f*s,0,0),V(.092f*s,0,.111f),.012f);
                Grid(Hide,3,16,(u,v)=>{
                    float x=s*.102f+.041f*(u-.5f), y=(v-.5f)*.536f;
                    return V(x,y,.104f-.612f*(x*x+y*y));
                },true);
                for(int j=-1;j<=1;j++)
                    Egg(Brass,V(s*.104f,j*.233f,.097f-.034f*j*j),.007f,.007f,.004f,7,4);
            }
            Annulus(enemy?Steel:Bronze,.0001f,radius,0,11);
            Annulus(enemy?Night:Shade,.054f,.298f,.003f,9);
            Annulus(Brass,.288f,.293f,.005f);
            Annulus(Brass,.36f,.378f,.006f);
            Grid(Shade,56,2,(u,v)=>Disk(u*Tau,radius,.006f-v*.043f),true);
            for(int j=0;j<24;j++)
            {
                float a=j*Tau/24;
                Egg(Brass,Disk(a,.368f,.008f),.0055f,.0055f,.004f,6,4);
                Egg(Shade,Disk(a,.367f,-.039f),.006f,.006f,.005f,6,4);
                // Interlocking incised meanders run around the raised lip.
                Vector3 F(float t,float r)=>Disk(a+t*Tau/24,r,.005f);
                Cord(Shade,.0029f,F(0,.311f),F(0,.345f),F(.74f,.345f),F(.74f,.323f),F(.41f,.323f));
                Rod(Shade,F(0,.311f),F(1,.311f),.0029f);
            }
            for(int j=0;j<3;j++)
            {
                int index=j;
                Grid(enemy?Shade:Brass,3,23,(u,v)=>{
                    float a=index*Tau/3+v*1.68f+.2f*S(v*3)+(u-.5f)*.34f*(1-v*.94f);
                    return Disk(a,.065f+.207f*v,.006f);
                });
            }
            Egg(plate,V(0,0,.143f),.083f,.083f,.047f,22,9);
            Annulus(Brass,.082f,.093f,.006f);
        }

        void Sword()
        {
            bone=Upper+5;
            Rod(Belt,V(0,0,-.132f),V(0,0,.122f),.022f,.022f,12);
            for(int i=0;i<12;i++)
            {
                float z=-.123f+.019f*i;
                Rod(Hide,V(0,0,z),V(0,0,z+.005f),.024f,.024f,12);
            }
            Egg(Brass,V(0,0,-.143f),.041f,.041f,.039f,14,8);
            Egg(Gold,V(0,0,-.169f),.021f,.021f,.021f);
            Egg(trim,V(0,0,.113f),.036f,.096f,.02f,14,7);
            for(int side=-1;side<=1;side+=2)
            {
                Rod(Brass,V(0,0,.107f),V(0,.107f*side,.133f),.02f,.009f);
                Egg(trim,V(0,.108f*side,.133f),.013f,.013f,.013f);
            }
            // Leaf-shaped xiphos with diamond section, polished bevels and fuller.
            float[] zrow={.124f,.187f,.362f,.624f,.76f,.856f,.95f};
            float[] width={.038f,.031f,.026f,.041f,.035f,.021f,.0002f};
            for(int i=-1;i<=1;i+=2)
            for(int j=-1;j<=1;j+=2)
            for(int k=0;k<2;k++)
            {
                Grid(k==0?Blade:Silver,2,zrow.Length-1,(u,v)=>{
                    int row=Mathf.RoundToInt(v*(zrow.Length-1));
                    float t=k==0?u*.79f:.79f+u*.21f;
                    // The separate bevel strips used to lie in exactly the
                    // same plane as the blade. Grind a shallow hollow into
                    // each face and leave a steeper facet at the cutting edge.
                    // Both surfaces meet at .38 of the spine thickness.
                    float section=k==0 ? .38f+.62f*(1-u)-.128f*u*(1-u) : .38f*(1-u);
                    return V(i*.009f*section*(1-v*v),j*width[row]*t,zrow[row]);
                },i!=j);
            }
            Rod(Brass,V(0,0,.12f),V(0,0,.154f),.038f,.034f,10);
        }
    }
}
