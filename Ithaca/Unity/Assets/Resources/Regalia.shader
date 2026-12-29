Shader "Ithaca/BurnishedEquipment"
{
    Properties
    {
        _BaseMap("Pigment",2D)="white"{}
        _BaseColor("Color",Color)=(1,1,1,1)
        _MetallicGlossMap("Alloy",2D)="white"{}
        _Fabric("Surface scans",2D)="gray"{}
        _Portrait("Mariner",2D)="gray"{}
        _CoastLight("Coastal radiance",2D)="black"{}
        [PerRendererData] _SecondWatch("Rear guard",Float)=0
        _Cutoff("Cutoff",Range(0,1))=.5
        _Cull("Culling",Float)=2
        _ZWrite("Write depth",Float)=1
    }
    SubShader
    {
        Tags {"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry"}
        Pass
        {
            Tags {"LightMode"="UniversalForwardOnly"}
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_BaseMap);SAMPLER(sampler_BaseMap);
            TEXTURE2D(_MetallicGlossMap);SAMPLER(sampler_MetallicGlossMap);
            TEXTURE2D(_Fabric);SAMPLER(sampler_Fabric);
            TEXTURE2D(_Portrait);SAMPLER(sampler_Portrait);
            TEXTURE2D(_CoastLight);SAMPLER(sampler_CoastLight);
            float4 _IthacaHitLight, _IthacaHitEdge;
            float4 _IthacaBrowMotion[4],_IthacaJawMotion[4];
            CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4 _BaseColor;
            float _Cutoff, _Cull, _ZWrite, _SecondWatch;
            CBUFFER_END
            struct A {float3 pos:POSITION;float3 normal:NORMAL;float2 uv:TEXCOORD0;float4 portrait:TEXCOORD2;};
            struct V
            {
                float4 clip:SV_POSITION;float3 world:TEXCOORD0;
                float3 normal:TEXCOORD1;float2 uv:TEXCOORD2;
                half fog:TEXCOORD3;half4 portrait:TEXCOORD4;
                half4 fire:TEXCOORD5;
            };
            // Sum the directions at the vertices, retaining distance falloff
            // from each fire. The material needs just one warm lobe per pixel.
            float4 brazier(float3 p,float3 centre,float strength)
            {
                float3 d=centre-p;
                float d2=dot(d,d);
                float weight=saturate(1.-d2*.0125);
                float power=strength*weight*weight/(2.8+d2);
                return float4(d*rsqrt(.36+d2)*power,power);
            }
            // Positions are supplied by the rig in metres; the small facial
            // controls below are easier to specify in millimetres. Keeping
            // them in the vertex pass avoids rebuilding skinned meshes.
            float3 expression(float4 head,float2 uv)
            {
                int actor=(int)clamp(head.w-2.+_SecondWatch,0.,3.);
                float4 up=_IthacaBrowMotion[actor],front=_IthacaJawMotion[actor];
                float3 p=head.xyz*1000.;
                float side=abs(p.x);
                float2 cell=floor(uv*float2(8.,4.));
                float id=cell.x+8*cell.y;
                float face=smoothstep(50.,73.,p.z)*(1.-step(8.,id));
                float eye=face*(1.-smoothstep(14.,21.,abs(side-32.)));
                float lid=1.-smoothstep(5.,13.,abs(p.y-1.));
                float close=eye*up.w*lid;
                float wet=(id==4. || id==5. || id==7.) ? 1.:0.;
                float fall=clamp(p.y+.35,-3.8,6.)*close;
                float jaw=front.w*face*smoothstep(60.,76.,-p.y);
                float brow=eye*(1.-smoothstep(4.,10.,abs(p.y-18.)));
                float lift=.89*brow*(.58*front.w-up.w);
                return .001*(up.xyz*(lift-fall-jaw*4.15)-front.xyz*(jaw*1.7+wet*close*3.4));
            }
            V vert(A i)
            {
                V o;
                o.world=TransformObjectToWorld(i.pos);
                o.portrait=i.portrait;
                [branch] if(i.portrait.w>1.5)o.world+=expression(i.portrait,i.uv);
                o.clip=TransformWorldToHClip(o.world);
                o.normal=TransformObjectToWorldNormal(i.normal);
                o.uv=i.uv;
                o.fog=ComputeFogFactor(o.clip.z);
                float4 fire=float4(.053,.022,.071,.092);
                [branch] if(abs(o.world.x)<13.5 && o.world.z> -4.5 && o.world.z<33.)
                {
                    fire+=brazier(o.world,float3(5.29,.61,4.77),6.4);
                    fire+=brazier(o.world,float3(5.43,.69,11.63),6.7);
                    [branch] if(o.world.z>8.3)
                    {
                        fire+=brazier(o.world,float3(6.63,1.21,17.25),5.2);
                        fire+=brazier(o.world,float3(6.23,.57,22.72),5.8);
                        fire+=brazier(o.world,float3(-4.52,1.08,23.98),3.2);
                    }
                }
                o.fire=fire;
                return o;
            }
            half3 specular(float3 n,float3 v,float3 l,float rough,half3 f0)
            {
                float3 h=SafeNormalize(v+l);
                float nl=saturate(dot(n,l)),nh=saturate(dot(n,h));
                float nv=max(.12,saturate(dot(n,v)));
                float alpha=rough*rough;
                float a=alpha*alpha;
                float d=nh*nh*(a-1)+1;
                float vis=.5/max(.001,nl*(nv*(1-alpha)+alpha)+nv*(nl*(1-alpha)+alpha));
                return (f0+(1-f0)*Pow4(1-saturate(dot(v,h))))*min(10.,vis*nl*a/(PI*d*d+.0001));
            }
            half4 frag(V i):SV_Target
            {
                float3 n=SafeNormalize(i.normal);
                float3 p=i.world,v=SafeNormalize(GetCameraPositionWS()-p);
                float2 tile=i.uv*float2(8,4);
                float id=floor(tile.x)+8*floor(tile.y);
                float2 local=saturate((frac(tile)-.045)/.91);
                float metal=step(15.5,id),skin=1-step(1.5,id);
                float hair=step(1.5,id)*(1-step(3.5,id));
                float head=step(1.5,i.portrait.w);
                float bodySkin=skin*(1.-head);
                float textile=(step(8.5,id)-metal)+(step(4.5,id)-step(5.5,id))*(1.-head);
                float2 corner=float2(1-textile-skin,textile+metal);
                float2 uv=(corner+.019+.962*frac(tile))*.5;
                half3 albedo=SAMPLE_TEXTURE2D(_BaseMap,sampler_BaseMap,i.uv).rgb;
                half2 alloy=SAMPLE_TEXTURE2D(_MetallicGlossMap,sampler_MetallicGlossMap,i.uv).ra;
                half3 broad=SAMPLE_TEXTURE2D(_Fabric,sampler_Fabric,uv).rgb;
                // A smaller, slightly skewed repeat breaks up the broad stains
                // and brings the weave into scale on the full-length mantle.
                // Mirror inside the atlas cell and filter before the fold.
                // A breastplate wraps much farther around the ribs than it
                // extends vertically. Keep the pits from stretching into bands.
                float2 repeatScale=float2(1.87,2.16)+metal*float2(.84,-.74);
                float2 weave=local*lerp(repeatScale,float2(2.81,4.24),textile)
                             +local.yx*float2(-.23,.16)+float2(.31,.23);
                float2 detailUV=(corner+.069+.862*abs(frac(weave*.5)*2.-1.))*.5;
                half3 fine=SAMPLE_TEXTURE2D_GRAD(_Fabric,sampler_Fabric,detailUV,ddx(weave)*.431,ddy(weave)*.431).rgb;
                half3 grain=lerp(broad,fine,.28+.37*textile+.24*metal);
                float intensity=dot(grain,float3(.48,.39,.13));
                float mean=dot(float4(metal,textile,skin,1-metal-textile-skin),float4(.092,.026,.206,.025));
                float relief=saturate(.43*intensity/max(.01,mean));
                float patina=metal*saturate((broad.g-broad.r)*8.+(.38-relief)*.45);
                float wear=metal*saturate((relief-.21)*1.48+(alloy.y-.46)*1.55);
                float dirt=lerp(.65+relief*.79,.54+relief*.96,textile);
                albedo*=lerp(dirt,1.,hair+.42*bodySkin);
                albedo=lerp(albedo,grain*.87,skin*(.13+.17*bodySkin));
                albedo*=lerp(half3(1,1,1),half3(.85,.936,1.),bodySkin);
                // Keep the ochre under the verdigris. Abraded metal retains
                // warm highlights while pitted areas reflect diffuse skylight.
                albedo*=lerp(half3(1,1,1),half3(.39,.82,.89),patina);
                alloy.x*=1.-patina*.56;
                float mantle=step(8.5,id)*(1.-step(10.5,id));
                albedo*=lerp(half3(1,1,1),half3(.84,.72,.77),mantle);
                // Atlas entries 13 and 19 are the dark shield facing and
                // iron panoply. Reuse their scratches under ochre and bronze.
                if(_SecondWatch>.5)
                {
                    if(id==13.)albedo*=lerp(half3(.71,.70,.72),half3(7.4,1.26,.74),smoothstep(.24,.55,p.y));
                    if(id==19.)albedo*=half3(3.86,1.78,.69);
                    if(id==14.)albedo*=half3(2.3,1.0,.71);
                }
                float3 dx=ddx(p),dy=ddy(p);
                float2 du=float2(ddx(tile.x),ddy(tile.x));
                float3 nx=ddx(n),ny=ddy(n);
                float curvature=(dot(dx,nx)+dot(dy,ny))/max(dot(dx,dx)+dot(dy,dy),1.0e-9);
                float crease=saturate(-curvature*.023-.06);
                float variance=saturate(dot(nx,nx)+dot(ny,ny));
                float3 a=cross(dy,n),b=cross(n,dx);
                float det=dot(dx,a);
                float3 gradient=sign(det)*(ddx(relief)*a+ddy(relief)*b)/max(abs(det),.0000001);
                float strength=lerp(.00078,.00124,metal)*lerp(1.,.11,hair);
                strength*=1.-skin*.5-textile*.32;
                n=normalize(n-clamp(strength*gradient,-.13,.13));
                float nv=saturate(dot(n,v)),rim=Pow4(1-nv);
                float rough=clamp(1-alloy.y+(.42-relief)*.125,.242,.92);
                rough=clamp(rough+patina*.19+.041*metal-.093*wear,.238,.93);
                rough=lerp(rough,.92-.086*relief,textile);
                float salt=saturate((alloy.y-.27)*3.25+.54*relief);
                rough=lerp(rough,lerp(.464+.136*(1.-relief),.704-.214*salt,bodySkin),skin);
                // Socket shade, the flushed bridge of the nose and the cool
                // beard shadow stay registered with the skull as the actor turns.
                float profile=0.,iris=0.,moisture=0.,curls=0.,portraitAO=1.,glint=0.,wisps=1.;
                [branch] if(i.portrait.w>1.5 && id<8.)
                {
                    float3 h=i.portrait.xyz*1000.;
                    float2 faceUV=(h.xy+float2(96.,104.))/192.;
                    float side=sign(h.x);
                    h.x=abs(h.x);
                    profile=smoothstep(12.,57.,h.z);
                    float socket=profile*(1.-smoothstep(6.,23.,abs(h.x-32.)))*
                        (1.-smoothstep(3.,16.,abs(h.y-4.)));
                    float cheek=profile*(1.-smoothstep(9.,28.,abs(h.x-45.)))*
                        (1.-smoothstep(7.,24.,abs(h.y+26.)));
                    float nose=profile*(1.-smoothstep(7.,17.,h.x))*smoothstep(95.,114.,h.z);
                    float chin=profile*smoothstep(45.,74.,-h.y);
                    float forehead=profile*smoothstep(12.,35.,h.y);
                    // Fine surface relief baked in Tests/MarinerSurface.cs.
                    // Keep the occlusion on indirect light, including the soft
                    // fill at the waterline, not just on the diffuse albedo.
                    half4 detail=SAMPLE_TEXTURE2D(_Portrait,sampler_Portrait,faceUV);
                    float blend=skin*profile;
                    float stain=detail.b;
                    float wash=detail.g-.47;
                    float flush=saturate(cheek*.52+nose+chin*.25);
                    float3 baseSkin=id==0. ? float3(.42,.173,.098):float3(.264,.082,.052);
                    albedo=lerp(albedo,baseSkin,.51*blend);
                    albedo*=1.+blend*(float3(.14,-.36,-.28)*wash+float3(.054,-.073,-.044)*flush);
                    albedo*=1.-blend*float3(.66,.49,.38)*stain;
                    float arch=1.-smoothstep(3.,16.,abs(h.y+17.));
                    float scar=(1.-smoothstep(.35,1.36,abs(h.x-43.-.376*(h.y+18.)+detail.a)))*arch;
                    if(i.portrait.w<2.5 && side<0.)albedo*=1.-float3(.16,.56,.41)*scar*blend;
                    portraitAO=lerp(1.,max(.19,detail.r*1.4),blend);
                    portraitAO*=1.-.23*skin*(1.-profile);
                    portraitAO*=1.-.38*skin*smoothstep(75.,101.,-h.y)*(1.-smoothstep(104.,148.,-h.y));
                    portraitAO*=lerp(1.,.76+smoothstep(-.23,.4,n.y)*.26,skin*.67);
                    moisture=skin*saturate(.35*forehead+.75*nose+.56*cheek+socket*.35)*(1.-stain);
                    rough=max(.29,rough-.178*moisture+(.5-detail.a)*blend*.24);
                    iris=(id==4. || id==5. || id==7.) ? socket:0.;
                    rough=lerp(rough,.259,iris);
                    if(iris>.025)
                    {
                        float2 deltaEye=h.xy-float2(31.5,2.);
                        float eyeShade=1.-smoothstep(.35,4.,abs(h.y+1.));
                        // Damp, warm sclera and a dark limbal ring. A small
                        // reflection stays fixed to each moving cornea.
                        float2 flash=deltaEye+float2(side*1.67,-1.);
                        glint=1.-smoothstep(.07,.84,length(flash));
                        glint+=.035*(1.-smoothstep(.12,.89,length(flash-float2(side*3.,-1.4))));
                        albedo=lerp(albedo,id==5.?half3(.305,.243,.209):albedo,iris);
                        if(id==7.)albedo*=half3(2.4,2.72,2.28)*(1.2+.86*eyeShade);
                        portraitAO=lerp(.4,.91,eyeShade)*(1.-smoothstep(4.,17.,abs(deltaEye.x))*.56);
                    }
                    curls=(id==2. || id==3.) ? 1.:0.;
                    if(curls>.5)
                    {
                        // The bind-space offset keeps neighbouring locks from
                        // repeating the same wet streak as the head turns.
                        float2 strandUV=float2(.32,.48)+float2(local.x*.195+.012*local.y,local.y*.049)
                                      +float2(h.x-h.z,h.y+h.z)*.00113;
                        float filament=SAMPLE_TEXTURE2D(_Portrait,sampler_Portrait,strandUV).a;
                        wisps=saturate(.15+.72*filament+.24*relief);
                        rough=.76-.18*wisps;
                        float root=smoothstep(.0,.47,local.y);
                        albedo*=float3(1.13,1.22,1.34)*(.59+.73*wisps)*(.81+.19*root);
                        portraitAO=lerp(.7,.97,smoothstep(-.35,.53,n.y));
                    }
                }
                // Filter undersampled facets before they turn into pinpricks.
                rough=min(.938,sqrt(rough*rough+variance*.097));
                half3 f0=lerp(.031,albedo*(1.+.31*wear),alloy.x);
                Light key=GetMainLight(TransformWorldToShadowCoord(p));
                float nl=dot(n,key.direction);
                float shade=key.shadowAttenuation;
                float3 warmDir=SafeNormalize((float3)i.fire.xyz);
                float lit=saturate(dot(n,warmDir));
                float torch=min(1.54,i.fire.w)*(.958+.048*sin(_Time.y*8.35+p.z*.79));
                half3 fire=half3(1,.349,.093)*torch;
                // The sea opens to the left. Low upward illumination is a
                // mix of reflected sky on wet sand and the closest fire.
                half openSea=saturate(.37-.66*n.x+.28*n.y);
                half overhead=saturate(.49+.51*n.y);
                half3 sky=lerp(half3(.101,.104,.123),half3(.393,.531,.735),overhead);
                half3 ambient=sky*(.48+.14*overhead)+openSea*half3(.019,.042,.069);
                ambient+=(1.-overhead)*(.124*fire+half3(.021,.022,.026));
                float occlusion=1.-crease*(.19+.31*textile+.16*metal);
                float cosine=saturate((nl+.087+skin*.148)*.91);
                half3 direct=key.color*shade*cosine;
                half3 fill=fire*saturate(.92*lit+.08);
                float3 color=albedo*(ambient*occlusion+direct+fill)*(1.-alloy.x*.78);
                // Dull wool and hair need their own broad fibre response.
                // Restrict wet skin highlights to a small fraction of the oil
                // mask, preserving the finer treatment of the face and eyes.
                half finishWeight=1.-.87*textile-.947*hair-bodySkin*(.61-.24*salt);
                color+=specular(n,v,key.direction,rough,f0)*key.color*(shade*finishWeight);
                color+=specular(n,v,warmDir,rough,f0)*fire*((1.18+.72*metal)*finishWeight);
                float3 reflection=reflect(-v,n);
                if(metal>.5)
                {
                    // AegeanSky projects Ilion only in the forward sector.
                    // Approximate its longitude over the visible arc, fading
                    // out before the projection folds around the headland.
                    float elevation=abs(reflection.y);
                    float longitude=reflection.x*(.533+.118*reflection.x*reflection.x+.24*elevation*elevation);
                    float2 envUV=clamp(float2(.527+longitude,.071+1.65*elevation),.066,.934);
                    float blur=1.72+rough*6.15;
                    half3 city=SAMPLE_TEXTURE2D_LOD(_CoastLight,sampler_CoastLight,envUV,blur).rgb;
                    half towardCity=smoothstep(.51,.786,reflection.z)*(1.-smoothstep(.38,.554,elevation));
                    towardCity*=1.-step(80.,_WorldSpaceCameraPos.z);
                    // A single broad gap in the cloud bank lights the seaward
                    // face. Below the horizon only a dim wash comes off the water.
                    half dawn=Pow4(saturate(dot(reflection,float3(-.27,.15,-.951))));
                    half3 clouds=lerp(half3(.073,.118,.173),half3(.018,.036,.064),saturate(1.42*elevation));
                    clouds+=half3(.377,.283,.184)*Pow4(dawn);
                    half blaze=saturate((city.r-city.b)*1.86);
                    half3 env=lerp(clouds,city*(1.14+.69*blaze),towardCity);
                    half horizon=smoothstep(-.126,.154,reflection.y);
                    env*=lerp(.174,1.21,horizon);
                    env+=sky*(.046+.069*horizon);
                    float edge=rim;
                    float3 specColor=lerp(f0,half3(.86,.83,.76),edge);
                    float polish=(1.18-rough*.52)*(.61+.59*relief+.52*wear)*(1.-.58*patina);
                    color+=env*specColor*polish*occlusion;
                    // The bevel has a steeper normal than the blade face.
                    // Its reflection crosses a narrow bright line of sky as
                    // the wrist rolls. A nearby flame makes a separate glint.
                    if(id==21.||id==22.)
                    {
                        half bevel=step(21.5,id);
                        half channel=1.-smoothstep(.054,.239,local.x);
                        float band=reflection.y+.164*reflection.x-.066*reflection.z+.189*(local.y-.5)-.156;
                        half streak=1.-smoothstep(.014,.114+.063*variance,abs(band));
                        half lamp=Pow4(saturate(dot(reflection,warmDir)));
                        half3 bladeGlimmer=half3(.238,.369,.531)*streak*(.28+.72*horizon);
                        bladeGlimmer+=fire*lamp*lamp*(.49+.82*lit);
                        bladeGlimmer+=env*(.16+.38*edge+.39*wear);
                        half finish=lerp(.718-.19*channel,1.04,bevel);
                        color=color*finish+bladeGlimmer*(.29+.71*bevel)*(.63+.49*relief)*occlusion;
                    }
                    if(id==16.||id==17.||id==18.||(id==19.&&_SecondWatch>.5))
                    {
                        float bounce=saturate(dot(reflection,warmDir));
                        color+=fire*Pow4(bounce)*(.21+.47*edge)*(.21+.83*wear)*occlusion;
                    }
                }
                half fringe=Pow4(1.-nv*.86);
                half blue=saturate(dot(n,normalize(float3(-.74,.68,.38))));
                half3 edgeLight=half3(.30,.49,.68)*blue;
                half solid=1.-textile-hair;
                // Catch the cold bank of cloud on the outward-facing edges,
                // leaving a much softer rim on skin than on beaten metal.
                color+=edgeLight*(.012+fringe*.57)*solid*(.32+.16*skin+.19*metal);
                color+=fire*(.016+fringe*.66)*lit*solid*(.33+.51*metal+.16*skin);
                half scatter=saturate(.66-nl);
                color+=skin*albedo*scatter*(half3(.116,.062,.044)+profile*half3(.131,.094,.073));
                color+=skin*fire*Pow4(lit)*(.044+.063*relief);
                color+=skin*fringe*lit*half3(.068,.021,.008);
                half sea=saturate(dot(n,half3(-.425,.786,.447)));
                color+=skin*half3(.60,.82,1.)*(.005+.037*Pow4(sea))*(moisture+.39*salt*bodySkin);
                color*=1.-bodySkin*(.11*(1.-overhead)+.12*crease+.106*smoothstep(.68,.88,local.y));

                [branch] if(hair>.5)
                {
                    // Along +V from root to tip. A derivative frame also works
                    // on the low-detail oarsmen, whose meshes omit tangents.
                    float3 flow=dy*du.x-dx*du.y;
                    flow*=rsqrt(max(1.0e-18,dot(flow,flow)));
                    float shift=(wisps-.5)*.22;
                    float cold=dot(flow,SafeNormalize(v+key.direction))+shift;
                    float amber=dot(flow,SafeNormalize(v+warmDir))-shift;
                    half band=Pow4(saturate(1.-1.74*cold*cold));
                    half glimmer=Pow4(saturate(1.-1.52*amber*amber));
                    // Keep the highlight broad across a bundle of wet curls.
                    // Individual filaments disappear into the mass at distance.
                    half bundle=(.29+.83*wisps)*(.83-.45*variance)*(.66+.34*nv);
                    half scalp=lerp(.68,1.,smoothstep(-.064,.027,i.portrait.y));
                    half3 sheen=key.color*shade*band*band*(.006+.033*saturate(nl));
                    sheen+=fire*glimmer*glimmer*(.012+.042*lit);
                    sheen+=sky*(.011+.036*overhead+.049*fringe*blue);
                    color+=sheen*bundle*scalp;
                    color+=(edgeLight*.107+fire*lit*.108)*fringe*bundle;
                }
                [branch] if(textile>.5)
                {
                    // Short wool fibres scatter grazing light in the colour of
                    // the dye. Recesses retain a dry, dark core between folds.
                    half3 fibre=sqrt(max(albedo,half3(.001,.001,.001)));
                    half weft=saturate(.14+.96*relief);
                    half nap=(.021+.097*fringe)*(.56+.74*weft);
                    color*=occlusion*(.78+.30*weft);
                    color+=fibre*(sky*(.53+.63*blue)+fire*lit)*nap*occlusion;
                }
                color*=portraitAO;
                color+=iris*(.003+.051*Pow4(blue)+.52*glint)*float3(.81,.92,1.);
                // A very short incandescent line follows the cutting edge.
                // Use the closest point to the reflection ray for the glint
                // and the centre for diffuse falloff. Reuse the local normal,
                // scratches and alloy response, with no new texture fetches.
                [branch] if(_IthacaHitLight.w>.001)
                {
                    float3 delta=_IthacaHitLight.xyz-p;
                    float d2=dot(delta,delta);
                    [branch] if(d2<.49)
                    {
                        float3 axis=_IthacaHitEdge.xyz;
                        float3 across=axis-reflection*dot(reflection,axis);
                        float shift=clamp(-dot(across,delta)/max(.055,dot(across,across)),-.058,.058);
                        float3 source=delta+axis*shift;
                        float3 incoming=source*rsqrt(max(.000001,dot(source,source)));
                        float facing=saturate(dot(n,delta)*rsqrt(.0002+d2));
                        float window=saturate(1.-d2*2.041);
                        float energy=_IthacaHitLight.w*.071*window*window/(.018+d2);
                        half3 heat=lerp(half3(1.,.46,.126),half3(1.,.836,.55),_IthacaHitEdge.w);
                        half3 bounce=albedo*facing*(1.-.84*alloy.x)*(.52-.27*textile-.29*hair);
                        float spread=max(.315,rough)+.082*saturate(1.-d2*12.);
                        half3 shine=specular(n,v,incoming,spread,f0);
                        shine*=finishWeight*(.35+metal*(.72+.43*wear))*(1.-.5*patina);
                        color+=heat*energy*occlusion*portraitAO*(bounce+shine);
                    }
                }
                color*=lerp(.44,1.,smoothstep(-.04,.56,p.y));
                return half4(MixFog(color,i.fog),1);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
        UsePass "Universal Render Pipeline/Lit/DepthOnly"
    }
}
