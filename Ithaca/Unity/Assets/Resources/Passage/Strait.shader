Shader "Ithaca/Passage/Strait"
{
    Properties {
        _Field("Tile", 2D) = "gray" {}
        _RowBoat("Galley", Vector) = (0,0,0,0)
        _LeadBoat("Pilot", Vector) = (0,0,0,0)
        _Stroke("Rowing phase, helm, impact, drive", Vector) = (0,0,0,0)
        _PortAft("Port aft blade", Vector) = (0,0,0,0)
        _PortFore("Port forward blade", Vector) = (0,0,0,0)
        _StarAft("Starboard aft blade", Vector) = (0,0,0,0)
        _StarFore("Starboard forward blade", Vector) = (0,0,0,0)
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry+15" }
        Pass
        {
            Name "TidalShelf"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            TEXTURE2D(_Field);
            SAMPLER(sampler_Field);
            CBUFFER_START(UnityPerMaterial)
                float4 _RowBoat, _LeadBoat;
                float4 _Stroke, _PortAft, _PortFore, _StarAft, _StarFore;
                float4 _Passages[7];
            CBUFFER_END
            // Boat coordinates in metres. Both traces use the water's own
            // turbulent field and displace with the underlying swell.
            float2 HullSpace(float2 world,float4 boat)
            {
                float2 q=world-boat.xy;
                float c=sqrt(saturate(1.-boat.z*boat.z));
                return float2(q.x*c-q.y*boat.z,dot(q,float2(boat.z,c)));
            }
            // Pressure wave, hull occlusion and aerated water below the crest.
            float3 HullWash(float2 q,float drive,float2 eddy,float helm,float bend)
            {
                float hull=q.x*q.x+.082*q.y*q.y;
                float contact=1.-smoothstep(.46,1.94,hull);
                float aft=3.48-q.y;
                float tail=max(-q.y-2.65,0.);
                float across=q.x-bend*tail*tail*.029;
                float x=abs(across);
                float outer=1.-clamp(across*helm*.16,-.27,.27);
                float spread=.18+.064*max(aft,0.);
                float crest=x-.19-.304*aft+eddy.x*(.16+1.16*spread);
                float envelope=smoothstep(-.19,1.14,aft)*(1.-smoothstep(4.6,15.,aft))*outer;
                // The high outer face spills inward. Air persists in a wider
                // submerged sheet after the broken white lip has dissolved.
                float lip=1.-smoothstep(.01,spread,abs(crest)*(crest>0. ? 1.32 : .74));
                float sheet=1.-smoothstep(.04,spread*2.28,abs(crest+.75*spread));
                float edge=1.-smoothstep(.025,.48,abs(hull-.73+.25*eddy.y));
                // The steering oars feed a single eddying stern pool. Their
                // two short jets merge rather than tracing parallel stripes.
                float stern=smoothstep(.02,.97,tail)*(1.-smoothstep(1.7,10.8,tail));
                float drift=abs(across+eddy.y*(.29+.16*tail));
                float jet=abs(drift-max(0.,.98-.19*tail)+.28*eddy.x);
                float jets=(1.-smoothstep(.01,.19+.12*tail,jet))*saturate(1.21-tail*.19);
                float churn=1.-smoothstep(.06,1.06+.143*tail,drift);
                float froth=(.78*lip+.19*sheet)*envelope+.52*edge+(.57*jets+.58*churn)*stern;
                return float3(froth*drive,contact,(sheet*envelope+churn*stern+.29*edge)*drive);
            }
            // The end blades carry the actual pitch, roll and rowers' phase.
            // Interpolate the two middle stations on the curved gunwale so
            // only the nearest blade has to be evaluated at each fragment.
            float2 BladeWash(float3 p,float lateral,float2 ripple,float2 eddy)
            {
                float star=step(0.,lateral);
                float side=star*2.-1.;
                float3 aft=lerp(_PortAft.xyz,_StarAft.xyz,star);
                float3 span=lerp(_PortFore.xyz,_StarFore.xyz,star)-aft;
                float invSpan=rsqrt(max(dot(span.xz,span.xz),.001));
                float2 axis=span.xz*invSpan;
                float t=saturate(dot(p.xz-aft.xz,axis)*invSpan);
                float station=floor(t*3.+.5);
                float u=station/3.;
                float3 tip=aft+span*u;
                float2 delta=p.xz-tip.xz+.32*ripple;
                float2 d=float2(dot(delta,float2(axis.y,-axis.x))*side-.409*u*(1.-u),dot(delta,axis));
                float submerged=smoothstep(-.085,.079,p.y-tip.y+.045);
                float stroke=frac((_Stroke.x+.066*station-1.96)*.15915494);
                float linger=smoothstep(.01,.11,stroke)*(1.-smoothstep(.33,.72,stroke));
                float pressure=_Stroke.w*(1.-side*.34*_Stroke.y);
                float splash=1.-smoothstep(.018,.29,length(d*float2(.84,1.24)));
                float radius=length((d+float2(.035,.085))*float2(1.,.84));
                float ring=1.-smoothstep(.009,.103,abs(radius-.138-.33*stroke+.089*eddy.y));
                float pool=1.-smoothstep(.025,.49,radius);
                // At 12 m/s and 4.7 rad/s, sample the stroke that crossed
                // this patch of sea earlier. Let the last puddle drift out
                // on the loaded side as the blade returns through the air.
                float trail=max(0.,-dot(p.xz-aft.xz,axis));
                float past=frac((_Stroke.x-1.96-trail*(.392+.44*abs(_Stroke.z)))*.15915494);
                float deposit=smoothstep(.002,.095,past)*(1.-smoothstep(.29,.53,past))*saturate((_Stroke.w-.12)*1.137);
                float skew=d.x-.076*trail+.42*eddy.x+side*.115*_Stroke.y*trail;
                float swirl=(1.-smoothstep(.02,.30+.095*trail,abs(skew)))
                           *smoothstep(.13,.55,trail)*(1.-smoothstep(1.19,4.36,trail))*deposit;
                return float2(pressure*(submerged*splash+linger*(.14+.38*submerged)*ring+.61*swirl),
                              pressure*(pool*(.72*submerged+.33*linger)+.75*swirl));
            }
            struct Attributes { float3 p:POSITION; };
            struct Varyings
            {
                float4 clipPos:SV_POSITION;
                float3 p:TEXCOORD0;
                float4 boats:TEXCOORD1;
                float2 slope:TEXCOORD2;
            };
            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 p = TransformObjectToWorld(i.p);
                float t = _Time.y;
                // Keep the CPU buoyancy and the GPU wave phases in lockstep.
                float3 phase = float3(p.x*.87+p.z*.24-t*1.65, p.x*.39-p.z*.95-t*1.37, p.x*1.3+p.z*1.67-t*2.28);
                float3 weights = float3(.126,.098,.051);
                float3 waves = sin(phase)*weights;
                float3 deriv = cos(phase)*weights;
                p.y += waves.x+waves.y+waves.z;
                o.slope = float2(dot(deriv,float3(.87,.39,1.30)),dot(deriv,float3(.24,-.95,1.67)));
                // The pressure shoulder is wider than a grid cell. Its slope
                // turns the reflections before the foam appears. Keep the
                // CPU's four buoyancy probes on the unmodified base swell.
                float2 q=HullSpace(p.xz,_RowBoat);
                // Both transforms are affine in world XZ, so interpolate them
                // once across the triangle. Displacement changes only height.
                o.boats=float4(q,HullSpace(p.xz,_LeadBoat)/.72);
                float aft=3.48-q.y;
                // At the end of the fade the outer edge lies at 5.018 m.
                [branch] if(aft>.35 && aft<12.1 && abs(q.x)<5.1)
                {
                    float width=.52+.052*aft;
                    float ridge=(abs(q.x)-.19-.304*aft)/width;
                    float shoulder=saturate(1.-ridge*ridge);
                    float lift=.096*min(_RowBoat.w,1.2)*smoothstep(.95,1.43,abs(q.x))
                              *smoothstep(.35,1.39,aft)*(1.-smoothstep(4.9,12.1,aft));
                    p.y+=lift*shoulder*shoulder;
                    float2 forward=float2(_RowBoat.z,sqrt(saturate(1.-_RowBoat.z*_RowBoat.z)));
                    float2 gradient=float2(forward.y,-forward.x)*sign(q.x)+.304*forward;
                    o.slope-=gradient*(4.*lift*shoulder*ridge/width);
                }
                o.p=p;
                o.clipPos=TransformWorldToHClip(p);
                return o;
            }
            half4 frag(Varyings i):SV_Target
            {
                float t = _Time.y;
                float2 uv=i.p.xz;
                // Five field samples. The unwarped gradients filter for distance
                // without erasing small eddies where wind cuts across the swell.
                float2 dx=ddx(uv),dy=ddy(uv);
                float2 footprint=abs(dx)+abs(dy);
                // The last reef opens onto the sky. Match AegeanSky below
                // its horizon and skip wave detail fully hidden by sea haze.
                float3 toEye=GetCameraPositionWS()-i.p;
                float eyeDistance=length(toEye);
                const half3 horizonTint=half3(.082,.132,.194);
                [branch] if(eyeDistance>=133.)return half4(horizonTint,1.);
                float detail=1.-smoothstep(.033,.24,max(footprint.x,footprint.y));
                const float2 aScale=float2(.088,.127), bScale=float2(.28,.147);
                float4 a=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*aScale+float2(-.051,.031)*t,dx*aScale,dy*aScale);
                float4 b=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv.yx*bScale+float2(.037,-.048)*t,dx.yx*bScale,dy.yx*bScale);
                float2 flow=float2(.635,.206);
                float4 c=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*flow+.176*a.gr-float2(.104,.034)*t,dx*flow,dy*flow);
                float2x2 wind=float2x2(.813,.396,-.324,.678);
                float4 d=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,mul(wind,uv)+.152*b.rg-float2(.074,.139)*t,
                                              mul(wind,dx),mul(wind,dy));
                float2 chopScale=float2(.186,.654);
                float4 chop=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*chopScale+a.gr*.147+float2(.046,-.114)*t,
                                                 dx*chopScale,dy*chopScale);
                float2 ripple=(a.rg-.5)*.17+(b.gr-.5)*.20+(c.rg-.5)*float2(.29,.137);
                ripple+=(d.rg-.5)*(.10+.084*detail)+(chop.rg-.5)*float2(.217,.366);
                float3 n=normalize(float3(-i.slope.x+ripple.x,1.,-i.slope.y+ripple.y));
                float3 v=SafeNormalize(toEye);
                float grazing=1.-saturate(dot(v,n));
                float fresnel=grazing*grazing;
                fresnel*=fresnel;
                float3 reflected=reflect(-v,n);
                float glancing=1.-smoothstep(.015,.54,abs(reflected.y));
                float scud=smoothstep(.19,.84,.65*a.g+.35*b.r);
                float3 sky=lerp(float3(.013,.029,.057),float3(.086,.135,.192),glancing)*(.69+.52*scud);
                float3 col=lerp(float3(.003,.017,.033),float3(.006,.060,.073),
                    smoothstep(.16,.86,.61*a.r+.39*b.g+.79*i.p.y));
                col=lerp(col,sky,.20+.65*fresnel);
                col*=.75+.35*b.r+.25*(chop.g-.42);
                // A muted cloud reflection breaks into silver flecks close by.
                float key=saturate(dot(reflected,normalize(float3(-.29,.41,1.))));
                float opening=exp2(-46.*(1.-key));
                float fleck=smoothstep(.453,.688,.46*d.r+.31*chop.g+.23*c.g);
                float shine=opening*opening;
                float spark=shine*shine*shine*(.10+.91*fleck)*(.32+.68*detail);
                col+=float3(.254,.364,.475)*(opening*(.13+.19*scud)+spark);
                col+=float3(.078,.139,.184)*fleck*glancing*(.22+.78*fresnel);

                float2 eddy=(a.rg-.5)*.94+(b.gr-.5)*.84+(c.rg-.5)*.51;
                float lip=i.p.y+.13*b.g+.09*chop.g+.08*eddy.x;
                col+=float3(.005,.033,.036)*smoothstep(.1,.41,lip);
                float3 traces=0.;
                float2 oar=0.;
                float surf=0.,breaker=0.,lantern=0.;
                if(_RowBoat.w>0.)
                {
                    float2 row=i.boats.xy, lead=i.boats.zw;
                    [branch] if(abs(row.x)<8. && row.y<4. && row.y>-15.)
                    {
                        float bend=_Stroke.y-1.59*_RowBoat.z;
                        traces=HullWash(row+.46*ripple,_RowBoat.w,eddy,_Stroke.y,bend);
                        [branch] if(abs(abs(row.x)-3.26)<1.32 && row.y<3. && row.y>-7.)
                            oar=BladeWash(i.p,row.x,ripple,eddy);
                        float surge=saturate(1.-abs(row.x-1.19*sign(_Stroke.z))*1.79)
                                  *saturate(1.-abs(row.y-1.1)*.61);
                        traces.x+=surge*abs(_Stroke.z);
                    }
                    [branch] if(abs(lead.x)<7. && lead.y<4. && lead.y>-15.)
                    {
                        traces+=HullWash(lead+.65*ripple,_LeadBoat.w,eddy.yx,_LeadBoat.z,0.);
                        // Only fragments close to the pilot can reflect its
                        // sail. Intersect the wave's reflection ray with its
                        // moving yard, letting the folds break up on the sea.
                        float2 axis=float2(_LeadBoat.z,sqrt(saturate(1.-_LeadBoat.z*_LeadBoat.z)));
                        float ray=(.48-.72*lead.y)/max(.22,dot(reflected.xz,axis));
                        float clothX=lead.x*.72+ray*dot(reflected.xz,float2(axis.y,-axis.x));
                        float clothY=i.p.y+reflected.y*ray;
                        float sail=smoothstep(1.03,1.52,clothY)*(1.-smoothstep(3.71,4.18,clothY))
                                 *(1.-smoothstep(1.28,1.95,abs(clothX)));
                        sail*=saturate(ray)*(1.-smoothstep(9.,14.9,-lead.y))*(1.-smoothstep(5.,7.,abs(lead.x)));
                        float3 canvas=lerp(float3(.068,.026,.024),float3(.149,.114,.084),scud);
                        col=lerp(col,canvas,sail*(.16+.31*fresnel));
                    }
                    col*=1.-.62*saturate(traces.y);

                    int nearestPass=clamp((int)floor((uv.y-_Passages[0].y)/48.+.5),0,6);
                    float3 gate=_Passages[nearestPass].xyz;
                    float dz=uv.y-gate.y;
                    // Measure distance normal to the curving reef. Even with
                    // maximum swell and noise, no breaker reaches 4 m from
                    // the nominal bank into the navigable channel.
                    [branch] if(abs(dz)<20.)
                    {
                        float bank=(gate.z+.051445*dz*dz-abs(uv.x-gate.x))*rsqrt(1.+.010586*dz*dz);
                        [branch] if(bank<4.)
                        {
                            float edge=bank+.67*eddy.x+.71*ripple.x;
                            float reef=1.-smoothstep(16.,20.,abs(dz));
                            surf=reef*(1.-smoothstep(.03,1.58,abs(edge-.29)));
                            breaker=reef*(1.-smoothstep(.018,.74,abs(edge-.37-1.6*i.p.y+.59*eddy.y)));
                            col*=1.-.28*reef*(1.-smoothstep(-.17,1.11,bank));
                        }
                    }

                    // Project each flame towards the eye, reflecting the long
                    // glow in the swell and the brighter core in short facets.
                    [branch] if(abs(dz+2.)<7.5)
                    {
                        float side=sign(uv.x-gate.x);
                        float lamp=abs(uv.x-gate.x)-gate.z-.55;
                        lamp+=side*(dz*v.x/max(.55,-v.z)+1.42*ripple.x-.67*i.slope.x);
                        float pulse=.94+.062*sin(t*9.1+gate.y)+.047*sin(t*17.4);
                        float path=saturate(1.-abs(dz+2.)/7.5);
                        float live=smoothstep(.24,.72,.5+b.r-c.r+.29*ripple.y);
                        float hazeLight=.16/(1.+2.2*lamp*lamp);
                        float sliver=(.12+.96*live)*(.33+.87*fleck)/(1.+10.*lamp*lamp);
                        lantern=pulse*path*path*(hazeLight+sliver);
                        lantern/=1.+.39*lantern;
                        col+=float3(1.12,.245,.052)*lantern;
                    }
                }
                // All these contributions are nonnegative. Away from wakes,
                // whitecaps and reefs the open water needs no cellular foam.
                [branch] if(lip>.251 || traces.x+traces.z+surf+breaker+oar.x+oar.y>0.)
                {
                    // Blue is the distance from cell boundaries in BeachGrain.
                    float rafts=1.-smoothstep(.075,.39,a.b+.20*eddy.y);
                    float beads=1.-smoothstep(.089,.425,c.b+.22*(d.r-.5));
                    float lace=1.-smoothstep(.12,.43,chop.b+.25*(b.r-.5));
                    float net=saturate(.67*rafts+.62*beads+.48*lace);
                    float patches=smoothstep(.33,.69,.53*b.g+.31*c.g+.16*d.r+.26*eddy.x);
                    float lather=saturate(.06+.50*patches+.48*net+.22*fleck+.48*(d.g-.5));
                    float foam=smoothstep(.251,.434,lip)*(.066+.66*lather);
                    float rise=smoothstep(.03,.31,lip);
                    float splash=traces.x*(.09+.94*lather)+oar.x*(.48+.63*lather);
                    foam+=splash+surf*(.048+.41*lather)+breaker*(.18+.76*rise)*(.11+.89*lather);
                    col+=float3(.007,.069,.078)*saturate((traces.z+surf)*(.24+.79*lather)+1.13*oar.y);
                    float air=.34+.26*net+.22*c.g+.18*fleck+.17*opening+.09*patches;
                    float3 foamLight=float3(.428,.541,.614)*air+float3(.46,.136,.036)*lantern;
                    col=lerp(col,foamLight,saturate(foam/(1.+.34*foam)));
                }
                // Low-lying mist veils the distant swells.
                float haze=smoothstep(47.,133.,eyeDistance);
                return half4(lerp(col,horizonTint,haze),1);
            }
            ENDHLSL
        }
    }
    Fallback "Universal Render Pipeline/Unlit"
}
