Shader "Ithaca/Coast/Weathered"
{
    Properties
    {
        _BaseColor("Pigment", Color) = (1,1,1,1)
        _Field("Tileable micro-relief", 2D) = "gray" {}
        _CoastPhoto("Coastal material", 2D) = "gray" {}
        _CoastDetail("Coastal material weight", Float) = 0
        _Finish("Roughness, metal, surface, scale", Vector) = (.6,0,0,1)
        [HideInInspector] _StraitInfo("Inverse gate spacing and stone type",Vector) = (0,0,0,0)
        [HideInInspector] _PassageSky("Cloud bank",2D) = "grey" {}
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Name "Weathered"
            Tags { "LightMode" = "UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            TEXTURE2D(_Field);
            SAMPLER(sampler_Field);
            TEXTURE2D(_CoastPhoto);
            SAMPLER(sampler_CoastPhoto);
            TEXTURE2D(_PassageSky);
            SAMPLER(sampler_PassageSky);
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseColor;
                float4 _Finish;
                float _CoastDetail;
                float4 _StraitInfo;
                float4 _ChannelLights[7];
            CBUFFER_END
            // Global from the game. Each entry stores a ground point in world metres
            // and the actor's radius multiplier. A zero multiplier disables that entry.
            float4 _IthacaActors[4];

            // BeachStage light centres and BeachMotion's primary lamp rates.
            static const float3 nearPyreWS=float3(5.29,.54,4.77);
            static const float3 farPyreWS=float3(5.43,.65,11.63);
            static const float3 beaconWS=float3(-4.52,1.08,23.98);
            static const float2 pyreRates=float2(13.5,11.6);

            // Analytic contact, sky occlusion and a blurred reflection of the body.
            // Only the sand evaluates this. Reuse the sand's slope and grain rather
            // than rendering the actors into a second camera or sampling scene colour.
            float3 SandCover(float3 p,float3 eye,float3 light,float2 ripple)
            {
                float invLight=rsqrt(max(.001,dot(light.xz,light.xz)));
                float2 away=-light.xz*invLight;
                float rise=clamp(light.y*invLight,.35,4.);
                float invView=rsqrt(max(.001,dot(eye.xz,eye.xz)));
                float2 toward=eye.xz*invView;
                float slope=max(.06,eye.y*invView);
                float3 cover=0;
                [unroll] for(int j=0;j<4;j++)
                {
                    float4 actor=_IthacaActors[j];
                    float2 d=p.xz-actor.xz;
                    float d2=dot(d,d);
                    // Reject pixels outside both projections before evaluating the profiles.
                    float reach=dot(d,away);
                    float side=abs(dot(d,float2(-away.y,away.x)));
                    float along=dot(d,toward);
                    float lateral=abs(dot(d,float2(-toward.y,toward.x))+ripple.x);
                    bool affected=d2<1.6 || (reach>-.3 && side<1.23) || (along>-.15 && lateral<.89);
                    [branch] if(actor.w>0. && d2<36. && affected)
                    {
                        float width=clamp(actor.w,.38,1.75);
                        float ground=p.y-actor.y;
                        float local=saturate(1.-d2*.027778);
                        float contact=saturate(1.-d2/(width*width*.51));
                        contact=contact*contact/(1.+6.*d2);

                        // Marching feet cast a compact core. The penumbra widens
                        // as the projecting part of the body rises above the sand.
                        float h=max(0.,reach*rise+ground);
                        float penumbra=.19*width+.28*h;
                        float soft=saturate(1.-side/(.18*width+penumbra));
                        soft*=smoothstep(-.29,.12,reach)*(1.-smoothstep(1.08,2.01,h));
                        soft*=saturate(light.y*7.);

                        // Reflect the eye ray about a horizontal film. Its height
                        // at the actor's plane gives a perspective-correct silhouette.
                        float height=along*slope+ground+ripple.y;
                        float shoulders=smoothstep(.46,1.03,height)*(1.-smoothstep(1.36,1.71,height));
                        float extent=width*(.22+.15*shoulders)+.065*saturate(height);
                        float body=1.-smoothstep(.41*extent,extent+.16,lateral);
                        body*=smoothstep(-.14,.12,along)*(1.-smoothstep(1.36,1.94,height));
                        body*=.69+.31*saturate(shoulders+lateral*6.);
                        cover=max(cover,float3(contact,soft,body)*local*saturate(actor.w*2.5));
                    }
                }
                return cover;
            }

            // Match the Tide vertex displacement on the beach-facing stones.
            // Return signed height over water and distance from the mean shore.
            // No scene-depth copy, screen fade or extra render pass is needed.
            float2 CoastWash(float3 p)
            {
                float t=_Time.y;
                float lip=4.485+.26*sin(.54*p.z)+.125*sin(1.11*p.z);
                float2 drop=float2(.23+.052*sin(.71*p.z)+.023*sin(1.36*p.z),
                                   .137-.021*sin(1.4*p.x));
                float2 crossing=float2(-p.x-lip,p.z-27.2)-.24/drop;
                float shore=max(crossing.x,crossing.y);
                float3 phase=float3(p.x*.87+p.z*.24-t*1.65,p.x*.39-p.z*.95-t*1.37,p.x*1.3+p.z*1.67-t*2.28);
                float swell=dot(sin(phase),float3(.126,.098,.051))*(.17+.83*smoothstep(.5,13.,shore));
                float runup=sin(shore*2.36+2.07*t+.88*sin(.72*p.z+.39*p.x+.47*t)
                               +.31*sin(1.59*p.z-.77*p.x-.28*t));
                float breaker=(.084+.052*smoothstep(0.,1.52,shore))*(1.-smoothstep(.25,7.5,shore));
                return float2(p.y+.24-swell-breaker*(runup+.32*runup*runup+.21),shore);
            }

            // Project a finite flame onto a thin film of water. The image
            // slides with the camera, but the breaks in it belong to the sand.
            float FireInSand(float3 toFlame,float3 ray,float2 jitter)
            {
                float d2=dot(toFlame,toFlame);
                float lateral=dot(toFlame.xz,float2(ray.z,-ray.x));
                // Even at full spread the image and grain jitter occupy
                // less than 1.84 m either side of the reflection ray.
                [branch] if(d2>=39. || abs(lateral)>1.84)return 0.;
                float along=dot(toFlame,ray);
                float3 miss=toFlame-ray*along;
                float span=.23+.082*max(0.,along);
                float side=lateral/span+jitter.x;
                float rise=miss.y+jitter.y;
                float shape=side*side+rise*rise*2.08+.39*dot(miss,miss);
                float falloff=saturate(1.-d2/39.)*smoothstep(-.1,.32,along);
                return falloff*(1.-smoothstep(.03,1.82,shape));
            }

            struct Attributes { float3 p:POSITION; float3 n:NORMAL; };
            struct Interpolators { float4 clipPos:SV_POSITION; float3 p:TEXCOORD0; half3 n:TEXCOORD1; half fog:TEXCOORD2; half2 coast:TEXCOORD3; };
            Interpolators vert(Attributes i)
            {
                Interpolators o;
                o.p = TransformObjectToWorld(i.p);
                if (_Finish.z > 1.5 && _Finish.z < 4.5 && (o.p.x < -6.0 || (o.p.z>34 && o.p.x<4)))
                    o.p.y += .062*sin(.51*i.p.x+.24*i.p.z-1.34*_Time.y);
                if (_Finish.z > 3.5 && _Finish.z < 4.5)
                    o.p.z += .036 * sin(i.p.x*4.0 + i.p.y*3.0 - _Time.y*3.2);
                o.clipPos = TransformWorldToHClip(o.p);
                o.n = TransformObjectToWorldNormal(i.n);
                o.fog = ComputeFogFactor(o.clipPos.z);
                o.coast=half2(1.,-3.);
                [branch] if(_Finish.z<1.5 && _StraitInfo.x==0. && (o.p.x< -3.4 || o.p.z>26.1))
                    o.coast=CoastWash(o.p);
                return o;
            }

            // Height derivatives follow the actual surface, including fractured cliff faces.
            float3 Relief(float3 p, float3 n, float height)
            {
                float3 dx = ddx(p), dy = ddy(p);
                float hx=ddx(height), hy=ddy(height);
                // Once the relief has faded to zero (48 m), the interpolated
                // normal is already unit length. Test the actual derivatives
                // to keep quads that cross the end of the fade continuous.
                [branch] if(hx==0. && hy==0.)return n;
                float3 u = cross(dy,n), v = cross(n,dx);
                float det = dot(dx,u);
                float3 grad = (u * hx + v * hy) * sign(det);
                return normalize(n - grad / max(abs(det), 0.000001));
            }
            // All lanes need the same warped projection to choose mip levels.
            // Only visible lanes need the three colour samples.
            float3 CliffTexture(float3 rp,float3 n,bool skyOnly)
            {
                float3 dx=ddx(rp),dy=ddy(rp);
                [branch] if(skyOnly)return 0.;
                float3 axisWeight=n*n;
                axisWeight*=axisWeight;
                axisWeight/=max(.001,axisWeight.x+axisWeight.y+axisWeight.z);
                return SAMPLE_TEXTURE2D_GRAD(_CoastPhoto,sampler_CoastPhoto,rp.zy,dx.zy,dy.zy).rgb*axisWeight.x
                      +SAMPLE_TEXTURE2D_GRAD(_CoastPhoto,sampler_CoastPhoto,rp.xz,dx.xz,dy.xz).rgb*axisWeight.y
                      +SAMPLE_TEXTURE2D_GRAD(_CoastPhoto,sampler_CoastPhoto,rp.xy,dx.xy,dy.xy).rgb*axisWeight.z;
            }
            // GGX normal distribution, Schlick Fresnel and separable Smith visibility.
            float3 Shade(float3 albedo, float3 n, float3 v, float3 l, float rough, float metal)
            {
                float3 h = SafeNormalize(l+v);
                float nl = saturate(dot(n,l)), nv = max(saturate(dot(n,v)),.045);
                float nh = saturate(dot(n,h));
                float a = rough*rough, a2 = a*a;
                float d = nh*nh*(a2-1)+1;
                float k = (1+rough)*(1+rough)*.125;
                float vis = rcp(max(.005,4*lerp(nv,1,k)*lerp(nl,1,k)));
                float3 f0 = lerp(float3(.04,.04,.04),albedo,metal);
                float grazing=1.-saturate(dot(h,v));
                float g2=grazing*grazing;
                float3 f=f0+(1.-f0)*(g2*g2*grazing);
                return nl*((1-metal)*albedo*(1-f) + f*vis*a2/max(.0001,d*d));
            }
            // Same moving cloud projection as AegeanSky. The haze has to
            // meet the ray colour at the far clip, including high ridges.
            half3 CloudBank(float3 r)
            {
                float u=acos(clamp(dot(r.xz,normalize(float2(1,.47))),-.99999,.99999))*.31831;
                float v=saturate(r.y*1.52+.043);
                float drift=.008*sin(_Time.y*.11+v*3);
                float2 uv=clamp(float2(u+drift,v),.002,.998);
                half3 sky=SAMPLE_TEXTURE2D_LOD(_PassageSky,sampler_PassageSky,uv,1.).rgb*1.23;
                return lerp(half3(.082,.132,.194),sky,smoothstep(-.018,.102,r.y));
            }
            half4 frag(Interpolators i):SV_Target
            {
                float3 p=i.p, toEye=GetCameraPositionWS()-p;
                float3 v=SafeNormalize(toEye);
                float distanceToEye=length(toEye);
                bool skyOnly=_StraitInfo.x>0. && distanceToEye>=144.;
                float3 n=normalize(i.n);
                float kind = _Finish.z;
                float rough = _Finish.x, metal = _Finish.y;
                float3 base = _BaseColor.rgb;
                float2 uv = (p.xz + p.y*float2(.57,-.83))*_Finish.w;
                // The coarse field distorts the cliff projections, so keep
                // this one sample alive across the 144 m haze boundary.
                float2 dx=ddx(uv),dy=ddy(uv);
                float4 macro = SAMPLE_TEXTURE2D(_Field,sampler_Field,uv*.14);
                float4 fine=0.,grit=0.;
                [branch] if(!skyOnly)
                {
                    fine=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv,dx,dy);
                    grit=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*3.6+.281,dx*3.6,dy*3.6);
                }
                float height = .003*(fine.r + grit.a*.25);
                float occlusion = 1;
                float wet = 0, pool = 0, film=0., waterline=0.;
                [branch] if(i.coast.y> -1.46)
                {
                    float shore=smoothstep(-1.46,-.38,i.coast.y);
                    float above=i.coast.x+.038*(fine.g-.5)+.017*(grit.r-.5);
                    film=shore*(1.-smoothstep(.018,.166,above+.051*(macro.g-.5)));
                    waterline=shore*(1.-smoothstep(.002,.033,abs(above)));
                }
                if (kind < .5)
                {
                    // Tide pools and pebbly ridges through the wash line.
                    float tide = max(-p.x-2.4,p.z-25.7) + (macro.r-.5)*2;
                    wet = saturate(.61 + tide*.092 + .55*macro.g - .24*fine.g);
                    // Shallow transverse runnels catch the sky in long slivers.
                    // Warp the large basins first, then chip their edges with grit.
                    float4 runnel=SAMPLE_TEXTURE2D(_Field,sampler_Field,p.xz*float2(.153,.427)+.098*macro.gr);
                    float highWater=macro.g*.28+runnel.r*.41+runnel.g*.15+fine.r*.11+grit.g*.05+wet*.126;
                    pool=max(smoothstep(.587,.716,highWater),film*.88);
                    float trace=1.-smoothstep(.003,.033,abs(highWater-.601));
                    float stones = saturate(macro.r*1.4 + .32*fine.g - .39);
                    float grains = lerp(grit.a,grit.b,stones);
                    height = (.011*fine.r+.012*fine.b*stones+.003*grains+.0008*grit.a)*(1-pool*.96);
                    float3 shale = lerp(float3(.041,.038,.04),float3(.25,.213,.167),fine.r);
                    base = lerp(base,shale,stones*.74) * (.58 + grains*.72 + .32*fine.b);
                    base *= lerp(1,.48,wet)*(1.0-.25*pool);
                    occlusion = lerp(.64,1,smoothstep(.02,.44,fine.b));
                    rough = lerp(lerp(.77,.568,wet),.368,pool);
                    wet = max(wet,pool);
                    // Warp and cross-fade two projections to conceal a recurring footprint.
                    float2 coastUV=p.xz*.267+(macro.rg-.5)*.052;
                    float2 altUV=float2(.79*coastUV.x+.61*coastUV.y,-.61*coastUV.x+.79*coastUV.y)*.69;
                    float3 original=SAMPLE_TEXTURE2D(_CoastPhoto,sampler_CoastPhoto,coastUV).rgb;
                    float3 rotated=SAMPLE_TEXTURE2D(_CoastPhoto,sampler_CoastPhoto,altUV+.38).rgb;
                    float3 sand=lerp(original,rotated,smoothstep(.34,.74,macro.r));
                    float grain=sqrt(max(.0001,dot(sand,float3(.23,.68,.09))));
                    float occluded=1-.43*smoothstep(3.6,5.7,abs(p.x)+macro.g*.6);
                    // A wet surface has less relief than the exposed grit.
                    // Avoid lighting every noisy pair of adjacent pixels as
                    // a distinct stone at grazing angles.
                    float ridge=.0018*runnel.r+.0021*fine.r+.0015*macro.g;
                    float relief=lerp(.0046,.0022,wet)*grain+ridge;
                    height=lerp(height*.58,relief,_CoastDetail)*(1.-.88*pool);
                    base=lerp(base*.65,sand*float3(.84,.86,.91)*(.78-.39*wet-.16*pool),_CoastDetail);
                    base*=occluded*(.64+.55*macro.g)*(1.-.19*trace);
                    occlusion=lerp(occlusion,.72+.27*grain,_CoastDetail);
                }
                else if (kind < 1.5)
                {
                    float fissure = smoothstep(.035,.20,macro.b+.05*grit.a);
                    wet = 1-smoothstep(-.18,.42,p.y+.21*(fine.r-.5));
                    // The procedural fallback is fully replaced when the
                    // cliff texture is present. This branch is per material.
                    [branch] if(_CoastDetail!=1.)
                    {
                        float vein=sin(17*(p.y+.18*p.z)+macro.g*5+fine.g*3);
                        occlusion=lerp(.30,1,fissure)*lerp(.58,1,saturate(n.y+.59));
                        height=.023*fine.r+.011*grit.r+.017*fissure+.002*vein;
                        base*=(.42+.47*macro.g+.60*fine.r+.07*vein+.20*grit.a)*(1.-.37*wet);
                    }
                    rough = lerp(rough,.46,wet);
                    // Triplanar rock keeps the bedded detail on the vertical slopes.
                    float3 rp=p*.266+float3(.04*macro.g,.043*macro.r,.032*macro.r);
                    if(_StraitInfo.x>0.)
                    {
                        // Elongate the stone along the strike. The two steep
                        // projections share a dip, even across material changes.
                        rp*=.71+.159*_StraitInfo.y;
                        rp.y+=.112*rp.x-.149*rp.z;
                        rp.y*=1.29;
                        rp+=.081*macro.grg+float3(.37,.28,.17)*_StraitInfo.y;
                        float soak=p.y+.31*(fine.g-.5)+.52*(macro.r-.5);
                        wet=max(wet,1.-smoothstep(.08,1.18,soak));
                        rough=lerp(.745,.321+.076*grit.r,wet);
                    }
                    float3 cliff=CliffTexture(rp,n,skyOnly);
                    float rockHeight=sqrt(max(.0001,dot(cliff,float3(.23,.68,.09))));
                    float shade=.54+.39*saturate(.5+.5*n.y)+.16*macro.r;
                    base=lerp(base,cliff*float3(.72,.79,.87)*shade*(1-.39*wet),_CoastDetail);
                    height=lerp(height,.035*rockHeight+.006*fine.r+.003*fissure,_CoastDetail);
                    occlusion=lerp(occlusion,(.47+.67*rockHeight)*(.53+.47*fissure),_CoastDetail);
                    base*=(.65+.51*macro.g)*(.61+.39*smoothstep(-.12,.64,p.y));
                    if(_StraitInfo.x>0.)
                    {
                        // A pale weathered edge above broken horizontal beds
                        // and darker joints descending into the spray. Reuse
                        // the existing field and filter down to a broad mass.
                        float ledge=saturate(1.41*n.y-.19);
                        float lip=0., cavity=0.;
                        [branch] if(distanceToEye<54.)
                        {
                            float dip=p.y+.112*p.x-.149*p.z;
                            float strata=.56*dip+.36*macro.g+.112*fine.r;
                            float seam=frac(strata)-.5;
                            float detail=1.-smoothstep(14.,54.,distanceToEye);
                            float breakLine=(1.-smoothstep(.013,.087,abs(seam)))*detail;
                            lip=(1.-smoothstep(.024,.104,abs(seam-.092)))*detail;
                            float joint=abs(frac(.47*p.x+.39*p.z+.062*p.y+.26*macro.r+.107*fine.g)-.5);
                            float split=(1.-smoothstep(.006,.052,joint))*saturate(2.43*macro.g-.79);
                            cavity=max(breakLine*(1.-.61*ledge),split*detail);
                        }
                        float exposed=saturate(.34*_StraitInfo.y+.44*(macro.r-.36)+ledge*.29);
                        float chalk=saturate(.34*ledge+.63*lip+.48*(macro.g-.48))*(1.-wet);
                        base*=lerp(float3(.55,.707,.84),float3(.989,.916,.827),exposed);
                        base*=.93-.42*cavity-.19*wet+.18*ledge+.21*chalk;
                        height+=.0034*lip-.009*cavity;
                        occlusion*=(.65+.35*saturate(.48+.62*n.y+.34*macro.g))*(1.-.31*cavity);
                        rough=min(.91,rough+.095*chalk+.102*cavity);
                    }
                }
                else if (kind < 2.5)
                {
                    // Salt-stained planks, framing timber and the mast.
                    float2 oak=float2((p.x+.42*p.z)*.15,p.z*1.89+.085*macro.r);
                    if(abs(n.y)<.5) oak=float2((p.x+p.z)*.17,p.y*2.74)+.058*fine.r;
                    float4 rings=SAMPLE_TEXTURE2D(_Field,sampler_Field,oak);
                    float grainLine=smoothstep(.48,.62,rings.r+.11*(rings.g-.5));
                    base*=(.18+.87*rings.r+.17*grit.a+.29*grainLine)*(.53+.74*macro.g);
                    base*=.69+.31*smoothstep(-.03,.55,p.y);
                    height=.005*rings.r+.002*grainLine+.002*fine.r+.0006*grit.a;
                }
                else if (kind < 3.5)
                {
                    // Patina follows the pits, leaving polished high points.
                    float pits = smoothstep(.53,.73,grit.r*.35+fine.g*.65);
                    base = lerp(base,float3(.031,.109,.096),pits*.76);
                    rough += pits*.25;
                    height = .001*grit.a+.002*fine.r;
                }
                else
                {
                    float thread=SAMPLE_TEXTURE2D(_Field,sampler_Field,uv*float2(.31,2.7)).r;
                    float stain=smoothstep(.23,.64,.62*macro.g+.38*fine.r);
                    base*=(.39+.71*fine.r+.24*grit.a+.24*thread)*(.36+.72*stain);
                    height=.00074*grit.a+.002*thread;
                }
                // The last sheet of water rounds off the grains and fills the
                // pits in the basalt. Leave the dry combat strip undisturbed.
                rough=lerp(rough,.295,film);
                base*=1.-.23*film;
                height*=1.-.34*film;
                float attenuation = 1-smoothstep(13,48,distanceToEye);
                n = Relief(p,n,height*attenuation);
                // Broaden specular lobes where neighbouring texels disagree on slope.
                float3 sx=ddx(n), sy=ddy(n);
                // Leave the quad only after the last normal derivative.
                [branch] if(skyOnly)return half4(CloudBank(-v),1.);
                rough=min(.96,rough+min(.21,.37*(dot(sx,sx)+dot(sy,sy))));
                float3 sky = lerp(float3(.026,.043,.065),float3(.233,.312,.405),saturate(n.y*.54+.42));
                Light key = GetMainLight(TransformWorldToShadowCoord(p));
                float3 cover=0;
                if(kind<.5)
                {
                    // Perturb the reflected silhouette with the same microrelief
                    // as the specular glints. These offsets are fixed in world space.
                    float2 ripple=(fine.gr-.5)*float2(.31,.37)+(grit.rg-.5)*.19+n.xz*.16;
                    cover=SandCover(p,v,key.direction,ripple);
                }
                float3 col = base * (sky + .059) * occlusion;
                if(kind<.5) col*=1.12-.21*cover.y;
                float3 sunlight=Shade(base,n,v,key.direction,rough,metal)*key.color;
                if(kind<1.5) sunlight/=1.+sunlight*1.94;
                // Respect an existing shadow map rather than shadowing direct light twice.
                col+=sunlight*min(key.shadowAttenuation,1.-.53*cover.y)*occlusion;
                float rim=1.-saturate(dot(n,v));
                rim*=rim;
                rim*=rim;
                col += sky*(rim*.34 + .021)*(wet+metal)*(1-rough*.62);
                if(kind<.5)
                {
                    // Broken reflections of the city and the cold opening in the clouds.
                    float3 eye=float3(v.x,v.y,-v.z);
                    float streak=-eye.x/max(.13,eye.z)+.076*(fine.g-.5)+.084*(grit.r-.5);
                    float horizon=smoothstep(.32,.94,eye.z);
                    float darkLanes=smoothstep(.21,.73,fine.r*.49+macro.r*.28+grit.g*.23);
                    float reflection=(.044*wet+.59*pool)*(.19+.81*darkLanes)*horizon;
                    float amber=exp2(-82.*(streak-.404)*(streak-.404));
                    float spire=exp2(-860.*(streak-.317)*(streak-.317))+.65*exp2(-910.*(streak-.482)*(streak-.482));
                    float3 firePath=float3(.57,.127,.023)*(.49*amber+.72*spire);
                    float3 cloudPath=float3(.089,.154,.238)*(.36+.64*exp2(-19.*(streak+.284)*(streak+.284)));
                    float glass=saturate(.44*wet+.67*pool);
                    float flecks=smoothstep(.47,.74,.61*fine.r+.39*grit.g);
                    float glint=glass*(.44+.56*darkLanes)*(.25+.75*flecks);
                    // The brighter film reflects the sky until the actor masks it.
                    float mirror=cover.z*glint;
                    float3 paths=(firePath+cloudPath)*(reflection*1.12+.093*glint*horizon);
                    // In the reverse angle the cloud break is above open water.
                    float west=eye.z-.15*eye.x+.12*(fine.g-.5)+.068*(grit.r-.5);
                    float dusk=exp2(-24.*west*west)*smoothstep(.69,.97,eye.x);
                    paths+=float3(.191,.159,.116)*dusk*glint*(.14+.55*pool)*(.3+.7*rim);
                    // Test each image independently: the distant fire can
                    // reflect in front of the nearer lamp's lighting boundary.
                    float3 ray=float3(-v.x,v.y,-v.z);
                    float2 jitter=(fine.gr-.5)*float2(1.52,.60)+(grit.rg-.5)*float2(.64,.28);
                    float fire=0.;
                    [branch] if(p.x>-.98 && p.z> -1.5 && p.z<17.94)
                    {
                        float nearPyre=FireInSand(nearPyreWS-p,ray,jitter);
                        float farPyre=FireInSand(farPyreWS-p,ray,jitter);
                        float2 flames=.65+.35*sin(_Time.y*pyreRates);
                        fire=dot(float2(.82*nearPyre,farPyre),.38+.78*flames);
                    }
                    [branch] if(p.x<1.75 && p.z>17.7)
                        fire+=.78*FireInSand(beaconWS-p,ray,jitter);
                    paths+=float3(.93,.264,.041)*fire*(.16*wet+.83*pool)*(.16+.84*flecks)*(.36+.64*darkLanes);
                    col=col*(1.-.38*mirror)+paths*(1.-.91*mirror);
                    col+=float3(.012,.017,.023)*mirror;
                }
                // Only evaluate the nearest source in this narrow strip.
                float3 lamp=p.x < -1.?beaconWS:
                    (p.z<8.2?nearPyreWS:p.z<14.5?farPyreWS:
                    p.z<20.?float3(6.63,1.21,17.25):float3(6.23,.52,22.72));
                float power=6.4, range2=32.;
                if(_StraitInfo.x>0.)
                {
                    // Left X, right X, flame height and world Z. At most one
                    // bank can light this fragment inside a single passage.
                    int index=clamp((int)floor((p.z-_ChannelLights[0].w)*_StraitInfo.x+.5),0,6);
                    float4 pair=_ChannelLights[index];
                    lamp=float3(p.x<(pair.x+pair.y)*.5?pair.x:pair.y,pair.z,pair.w);
                    power=23.;
                    range2=69.;
                }
                float3 lv=lamp-p;
                float dist2=dot(lv,lv);
                // Both direct and bounced firelight vanish at the same
                // radius. Skip the second GGX evaluation and both flicker
                // terms on the rest of the cliffs and over the open strand.
                [branch] if(dist2<range2)
                {
                    bool pyre=_StraitInfo.x==0. && lamp.x>0. && lamp.z<14.5;
                    float phase=pyre ? _Time.y*(lamp.z<8.2 ? pyreRates.x : pyreRates.y) : _Time.y*9.1+lamp.z;
                    float pulse=.96+(pyre ? .147 : .062)*sin(phase)+.047*sin(_Time.y*17.4);
                    float warm=1.-dist2/range2;
                    float energy=pulse*warm*warm;
                    col+=Shade(base,n,v,SafeNormalize(lv),max(.37,rough),metal)
                        *float3(1,.253,.051)*(power*energy/(1.+dist2));
                    if(_StraitInfo.x>0.)
                        col+=float3(.059,.014,.0028)*energy*(.47+.78*occlusion);
                    else if(kind>1.5 && kind<2.5)
                        col+=float3(1.28,.105,.011)*smoothstep(.55,.75,fine.r+.21*grit.a)*pulse*saturate(1.-dist2*1.91);
                }
                if(_StraitInfo.x>0.)
                {
                    // Low, cool fill reflected from the channel reaches the
                    // exposed seaward facets. The deep joints stay in shadow.
                    float openSea=saturate(.4-.051*p.x*n.x-.49*n.y-.26*n.z);
                    col+=float3(.014,.034,.057)*wet*(.13+.71*rim+.29*openSea)*occlusion;
                    col+=base*float3(.037,.084,.123)*openSea*occlusion;
                    // A shallow bank of salt spray separates overlapping spurs.
                    // Leave contrast on the ridges until just before the far clip.
                    float mist=1.-smoothstep(1.1,10.4,p.y+2.6*(macro.g-.5));
                    float haze=smoothstep(17.,131.,distanceToEye);
                    float3 air=lerp(float3(.042,.068,.103),float3(.087,.136,.181),mist);
                    float spray=.18*mist*smoothstep(9.,46.,distanceToEye);
                    col=lerp(col,air,saturate(spray+haze*(.67+.128*mist)));
                    [branch] if(distanceToEye>65.)
                    {
                        float fade=smoothstep(65.,144.,distanceToEye);
                        col=lerp(col,CloudBank(-v),fade);
                    }
                    return half4(col,1);
                }
                [branch] if(film>0.)
                {
                    float gleam=smoothstep(.39,.70,fine.r*.54+macro.g*.26+grit.g*.20);
                    col+=float3(.058,.096,.143)*film*(.21+.79*rim)*(.34+.80*gleam);
                    // A breaking wave climbs a few centimetres up exposed
                    // stone. Its reach follows the displaced tide, not a timer.
                    float fizz=saturate(.42+.69*fine.r-.50*grit.b);
                    if(kind>.5)
                    {
                        float surge=smoothstep(.018,.156,p.y+.24-i.coast.x);
                        float face=saturate(.56-.73*n.x+.42*n.z);
                        float reach=1.-smoothstep(.011,.13,abs(i.coast.x)+.057*(grit.b-.45));
                        waterline=max(waterline,film*reach*surge*face*saturate(.39+gleam));
                    }
                    col=lerp(col,float3(.34,.446,.50)*(.72+.38*gleam),waterline*fizz);
                }
                col*=1.-.51*cover.x;
                return half4(MixFog(col,i.fog),1);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
        UsePass "Universal Render Pipeline/Lit/DepthOnly"
    }
    Fallback "Universal Render Pipeline/Lit"
}
