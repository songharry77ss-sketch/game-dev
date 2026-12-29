Shader "Ithaca/Coast/Aegean"
{
    Properties {
        _Field("Tile", 2D) = "gray" {}
        _RowBoat("Galley", Vector) = (0,0,0,0)
        _LeadBoat("Pilot", Vector) = (0,0,0,0)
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
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            TEXTURE2D(_Field);
            SAMPLER(sampler_Field);
            CBUFFER_START(UnityPerMaterial)
                float4 _RowBoat, _LeadBoat;
                float4 _Passages[7];
            CBUFFER_END
            // Boat coordinates in metres. Both traces use the water's own
            // turbulent field and displace with the underlying swell.
            float2 HullWash(float2 world,float4 boat,float size,float noise)
            {
                float2 q=(world-boat.xy)/size;
                float c=sqrt(saturate(1.-boat.z*boat.z));
                float x=abs(q.x*c-q.y*boat.z), z=dot(q,float2(boat.z,c));
                float aft=3.4-z;
                float width=.26+max(aft,0.)*.075;
                float edge=abs(x-.34-.257*aft+noise*.33);
                float vshape=(1.-smoothstep(.04,width,edge))*smoothstep(-.3,1.,aft)*(1.-smoothstep(5.,17.,aft));
                float churn=(1.-smoothstep(.1,1.5,x))*smoothstep(2.5,4.,-z)*(1.-smoothstep(4.,12.,-z));
                float contact=1.-smoothstep(.54,1.73,x*x+.083*z*z);
                return float2((vshape+.51*churn)*boat.w,contact);
            }
            struct Attributes { float3 p:POSITION; };
            struct Varyings { float4 clipPos:SV_POSITION; float3 p:TEXCOORD0; float4 shore:TEXCOORD1; float3 slope:TEXCOORD2; };
            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 p = TransformObjectToWorld(i.p);
                float t = _Time.y;
                // Same two slopes as BeachStage.Shelf. Solve the waterline at
                // mean tide first, then carry the actual depth after displacement.
                float lip=4.485+.26*sin(.54*p.z)+.125*sin(1.11*p.z);
                float2 drop=float2(.23+.052*sin(.71*p.z)+.023*sin(1.36*p.z),
                                   .137-.021*sin(1.4*p.x));
                float2 edge=float2(-p.x-lip,p.z-27.2);
                float2 crossing=edge-.24/drop;
                float shore=max(crossing.x,crossing.y);
                float2 cut=max(edge,0.)*drop;
                float bed=max(cut.x,cut.y)-.007*(sin(4.6*p.x+1.62*p.z)+sin(4.1*p.z-1.13*p.x));
                float deep = smoothstep(.5,13,shore);
                float3 phase = float3(p.x*.87+p.z*.24-t*1.65, p.x*.39-p.z*.95-t*1.37, p.x*1.3+p.z*1.67-t*2.28);
                float3 weights = float3(.126,.098,.051)*(.17+.83*deep);
                float3 waves = sin(phase)*weights;
                float3 deriv = cos(phase)*weights;
                // Two crossing sets fold around the headland. Both phases
                // are continuous at the bend in the shelf beside the jetty.
                float2 setPhase=float2(.72*p.z+.39*p.x+.47*t,1.59*p.z-.77*p.x-.28*t);
                float swash=shore*2.36+2.07*t+dot(float2(.88,.31),sin(setPhase));
                float runup=sin(swash);
                // The offshore lip stands up over the bar, then spends its
                // energy before reaching the sand. Match Weathered.CoastWash.
                float breaker=(.084+.052*smoothstep(0.,1.52,shore))*(1.-smoothstep(.25,7.5,shore));
                p.y+=waves.x+waves.y+waves.z + breaker*(runup+.32*runup*runup+.21);
                o.slope = float3(dot(deriv,float3(.87,.39,1.30)),dot(deriv,float3(.24,-.95,1.67)),p.y);
                // The reflected streak should turn around the bays in the
                // strand. Differentiate the shelf crossing and both wave sets.
                float lipSlope=.1404*cos(.54*p.z)+.13875*cos(1.11*p.z);
                float2 dropSlope=float2(.03692*cos(.71*p.z)+.03128*cos(1.36*p.z),-.0294*cos(1.4*p.x));
                float2 bend=.24*dropSlope/(drop*drop);
                float2 bank=lerp(float2(-1,bend.x-lipSlope),float2(bend.y,1),smoothstep(-.85,.85,crossing.y-crossing.x));
                float2 sets=cos(setPhase)*float2(.88,.31);
                float2 face=2.36*bank+sets.x*float2(.39,.72)+sets.y*float2(-.77,1.59);
                o.slope.xy+=face*(breaker*cos(swash)*(1.+.64*runup));
                // Interpolate signed clearance. Clamping on this coarse grid
                // would erase the centimetre-scale line where sand meets sea.
                o.shore = float4(shore,deep,runup,p.y+bed);
                // The sky painting already contains a strip of still sea below
                // its headland. Carry only the outer skirt of BeachStage.Spread
                // up to the horizon so this strip never sits above the swells.
                // Leave both ships and the actual crest heights untouched.
                if(_WorldSpaceCameraPos.z<80.)
                {
                    float2 skirt=max((p.xz-float2(25.,57.))/float2(39.,56.),
                                     (-p.xz-float2(39.,24.))/float2(46.,20.));
                    float edgeFade=smoothstep(0.,1.,max(skirt.x,skirt.y));
                    p.y=lerp(p.y,GetCameraPositionWS().y,edgeFade);
                }
                o.p=p;
                o.clipPos=TransformWorldToHClip(p);
                return o;
            }
            half4 frag(Varyings i):SV_Target
            {
                float t = _Time.y;
                float2 uv=i.p.xz;
                // Use the actual pixel footprint to retire fine glints before
                // they alias at grazing angles. No extra normal or noise maps.
                float2 dx=ddx(uv),dy=ddy(uv);
                float2 footprint=abs(dx)+abs(dy);
                float span=max(footprint.x,footprint.y);
                float detail=1.-smoothstep(.032,.28,span);
                float4 a=SAMPLE_TEXTURE2D(_Field,sampler_Field,uv*float2(.077,.144)+float2(-.046,.033)*t);
                float4 b=SAMPLE_TEXTURE2D(_Field,sampler_Field,uv.yx*float2(.363,.087)+float2(.064,-.025)*t);
                // Use the undisplaced footprint when choosing the mip. The
                // moving warp should pull the crest apart, not blur its edges.
                float2 freq=float2(.64,.315);
                float4 c=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*freq+.13*a.gr-float2(.092,.038)*t,dx*freq,dy*freq);
                float2x2 wind=float2x2(1.11,.46,-.069,.166);
                float4 d=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,mul(wind,uv)+.079*b.rg-float2(.134,.037)*t,
                                              mul(wind,dx),mul(wind,dy));
                float2 crossFreq=float2(.195,.68);
                float4 chop=SAMPLE_TEXTURE2D_GRAD(_Field,sampler_Field,uv*crossFreq+a.gr*.147+float2(.046,-.114)*t,
                                                 dx*crossFreq,dy*crossFreq);
                float2 ripple=(a.rg-.5)*.22+(b.gr-.5)*.29+(c.rg-.5)*.22;
                ripple+=(d.rg-.5)*(.178+.089*detail)+(chop.rg-.5)*float2(.235,.386);
                float3 n=normalize(float3(-i.slope.x+ripple.x,1.,-i.slope.y+ripple.y));
                float3 v=SafeNormalize(GetCameraPositionWS()-i.p);
                // The painted coast in AegeanSky covers just one sector. Two
                // scaled plane distances follow its feathered azimuth edges
                // without evaluating atan2 or sampling the sky textures here.
                float coastEdge=min(dot(-v.xz,float2(2.099,3.206)),
                                    dot(-v.xz,float2(1.221,3.248)));
                float openSea=1.-smoothstep(0.,1.,coastEdge);
                float fresnel=pow(1.-clamp(dot(v,n),0.,1.),4.);
                float3 reflected=reflect(-v,n);
                float glancing=1.-smoothstep(.012,.42,abs(reflected.y));
                float3 sky=lerp(float3(.007,.016,.032),float3(.063,.107,.169),glancing);
                float3 col=lerp(float3(.009,.059,.074),float3(.004,.016,.03),i.shore.y);
                col=lerp(col,sky,.24+.61*fresnel);
                col*=.63+.53*b.r+.37*(chop.g-.42);
                // A broad reflection of the cold opening in the clouds and
                // tighter flecks from the short ripples on a sun-facing facet.
                float key=saturate(dot(reflected,normalize(float3(-.29,.41,1.))));
                float beacon=exp2(-50.*(1.-key));
                float sparkle=beacon*beacon;
                float cuts=smoothstep(.45,.71,d.r*.44+c.g*.31+chop.r*.25);
                col+=float3(.235,.375,.53)*(beacon*.26+sparkle*sparkle*(.41+1.31*cuts*detail));
                float graze=smoothstep(.29,.82,fresnel)*smoothstep(-.17,.06,reflected.y);
                float facets=smoothstep(.466,.69,b.r*.19+chop.g*.31+d.r*.50);
                col+=float3(.103,.171,.245)*graze*facets*(.39+.87*cuts);
                float flash=smoothstep(.54,.72,.64*d.r+.36*c.g)*smoothstep(.34,.77,chop.r);
                col+=float3(.29,.39,.53)*flash*(.12+.88*detail)*(.16+.84*facets);
                // Warm slit in the western cloud deck. Only aligned facets
                // catch the low light, with smaller flecks fading offshore.
                float glow=exp2(-86.*(1.-saturate(dot(reflected,normalize(float3(-.962,.231,.146))))));
                float shards=glow*glow*glow*glow;
                col+=float3(.97,.738,.48)*(glow*.085+shards*(.14+.87*cuts)*(.26+.74*detail));
                float az=reflected.x-.395*reflected.z;
                float firePath=exp2(-88.*az*az)*smoothstep(.74,.97,reflected.z);
                col+=float3(.32,.074,.014)*firePath*(.12+.59*chop.g+.27*cuts)*(.31+.63*fresnel);
                float x=uv.x+5.3+1.92*ripple.x;
                col+=float3(.89,.23,.051)*(.68*clamp(.56-a.r+b.r,0.,1.)*max(0.,1.-abs(uv.y-24.)*.19)/(1.+14.*x*x));
        
                // The B channel carries cell-edge distance. Large cells ride
                // in with the swell, smaller bubbles drift across the return flow.
                float depth=max(0.,i.shore.w);
                float breakUp=(b.r-.5)*.84+(c.g-.5)*.49+(d.r-.5)*.24;
                float swirl=.47*(a.r-.5)+.33*(chop.r-.5)+.20*(c.r-.5);
                float cells=1.-smoothstep(.09,.43,a.b+.30*breakUp);
                float bubbles=1.-smoothstep(.04,.40,b.b+.39*swirl);
                float lace=1.-smoothstep(.15,.47,chop.b+.23*(d.g-.5));
                float net=saturate(.71*cells+.59*bubbles+.47*lace);
                float cloud=smoothstep(.30,.74,.53*a.g+.47*c.r+breakUp);
                float froth=saturate(.05+.53*net+.56*cloud+.82*swirl);

                // A thin meniscus, a perforated sheet and a steep white lip
                // occupy different depths. Avoid a solid band along the beach.
                float rim=1.-smoothstep(.006,.046,depth+.033*breakUp);
                float sheet=1.-smoothstep(.025,.217,depth+.095*breakUp+.18*swirl);
                float front=i.shore.x+1.33*(a.g-.5)+.63*breakUp;
                float surf=1.-smoothstep(.34,4.28,abs(front));
                float roll=smoothstep(.29,.93,i.shore.z+.84*breakUp+swirl)*surf;
                float curl=smoothstep(.56,.93,i.shore.z+breakUp+swirl)*surf;
                float cap=smoothstep(.216,.383,i.slope.z+.24+.27*breakUp+.13*chop.r);
                float foam=saturate(rim*(.40+.38*froth)+sheet*(.09+.80*froth)
                                  +roll*(.07+.62*froth)+curl*(.20+.43*net)+cap*froth*.69);
                col+=float3(.011,.078,.089)*(.29*sheet+.88*roll+.64*cap);
                // The three basalt groups in BeachStage. Their footprints
                // barely overlap, so each pixel needs only the closest one.
                // Carry the advancing lip into the windward face, leaving
                // broken pockets of aerated water between the smaller stones.
                [branch] if(uv.x > -10. && uv.x < -4. && uv.y > -.5 && uv.y < 24.)
                {
                    float4 rock=uv.y<7.35 ? float4(-5.68,3.29,.95,1.52) :
                               uv.y<16.86 ? float4(-6.44,12.63,1.36,2.04) : float4(-5.91,20.10,1.12,1.56);
                    float2 q=(uv-rock.xy+.65*ripple)/rock.zw;
                    float r2=dot(q,q);
                    float impact=smoothstep(-.33,.87,i.shore.z+.53*breakUp)*saturate(.70-.44*q.x);
                    float trailing=1.-smoothstep(.48,2.72,r2+1.06*swirl);
                    float burst=1.-smoothstep(.13,1.21,abs(r2-.78-.51*impact+.59*breakUp));
                    float boil=trailing*(.11+.43*net)+burst*impact*(.34+.76*froth);
                    col*=1.-.44*trailing;
                    foam=saturate(foam+boil*saturate(.22+.84*froth+.50*swirl));
                }
                // Keep both hull ellipses and their contact shadows local to
                // the anchorage. All noise derivatives were evaluated above.
                [branch] if(uv.y>15. && uv.y<51. && uv.x> -36. && uv.x< -1.7)
                {
                    float2 skew=uv+1.28*ripple;
                    float2 vessel=skew-float2(-7.39,25.44);
                    float2 boat=float2(dot(vessel,float2(.914,-.407)),dot(vessel,float2(.407,.914))*.238);
                    float2 farShip=skew-float2(-24.9,43.82);
                    float2 ship=float2(dot(farShip,float2(.358,.934))*.83,dot(farShip,float2(-.934,.358))*.199);
                    float hull=min(dot(boat,boat),dot(ship,ship));
                    col*=.32+.68*smoothstep(.36,4.1,hull);
                    foam=clamp(foam+(.78-d.b)*.46*(1.-smoothstep(.05,.38,abs(hull-.73))),0.,1.);
                }
                if(_RowBoat.w>0.)
                {
                    float2 stirred=uv+1.24*ripple;
                    float2 traces=HullWash(stirred,_RowBoat,1.,b.g-.5)+HullWash(stirred,_LeadBoat,.74,c.g-.5);
                    int nearestPass=clamp((int)floor((uv.y-_Passages[0].y)/48.+.5),0,6);
                    float3 gate=_Passages[nearestPass].xyz;
                    float dz=stirred.y-gate.y;
                    float bank=gate.z+.051445*dz*dz-abs(stirred.x-gate.x);
                    float bankFoam=(1.-smoothstep(0.,1.32,abs(bank-.16)))*(1.-smoothstep(18.,20.,abs(dz)));
                    float micro=saturate(.86*c.r+.56*b.g+.75*(.58-d.b)+.27*d.a-.18);
                    foam=saturate(.27*foam+micro*(.89*traces.x+.78*bankFoam));
                    col*=1.-.64*saturate(traces.y);
                    col+=float3(.009,.068,.068)*saturate(traces.x+bankFoam);
                    float lampX=abs(abs(stirred.x-gate.x)-gate.z-.55);
                    col+=float3(.88,.23,.04)*saturate(1.-abs(dz+1.1)*.22)*saturate(.5+b.r-c.r)/(1.+11.*lampX*lampX);
                }
                float aeration=.25+.29*c.g+.29*d.r+.24*net+.20*curl+.15*rim+.12*swirl;
                col=lerp(col,float3(.438,.556,.632)*aeration,foam);
                // ChannelRun uses this material only if Passage/Strait is missing.
                [branch] if(_WorldSpaceCameraPos.z>=80.)
                {
                    float horizon=1.-smoothstep(.030,.073,abs(v.y));
                    float distant=smoothstep(.021,.068,abs(v.y));
                    float3 offshore=float3(.018,.035,.058)*(.66+.68*a.r+.22*(b.g-.5));
                    offshore+=float3(.047,.073,.104)*distant*(facets*.64+beacon*.58);
                    offshore+=float3(.092,.073,.056)*distant*glow*(.21+facets);
                    col=lerp(col,offshore,horizon*.97);
                    float seaMist=openSea*(1.-smoothstep(.020,.089,abs(v.y)));
                    return half4(lerp(col,float3(.082,.132,.194),seaMist),1);
                }
                // Keep a broken skyline reflection all the way to the fleet.
                // Fade to the haze UNDER the painted hills, and to AegeanSky's
                // exact low cloud tint on the open side of the headland.
                float elevation=abs(v.y);
                float haze=1.-smoothstep(.0,.071,elevation);
                float3 air=lerp(float3(.091,.133,.182),float3(.082,.132,.194),openSea);
                float streak=saturate(.45*a.g+.32*b.r+.23*chop.g+.55*breakUp);
                float3 offshore=float3(.017,.032,.051)+float3(.036,.061,.085)*streak;
                offshore+=float3(.067,.108,.141)*(.56*facets+.42*beacon+.32*curl);
                offshore+=float3(.110,.067,.033)*(glow*(.21+facets)+firePath*cuts*.58);
                col=lerp(col,offshore,1.-smoothstep(.006,.107,elevation));
                col=lerp(col,air,haze*haze*(.90+.10*openSea));
                return half4(col,1);
            }
            ENDHLSL
        }
    }
    Fallback "Universal Render Pipeline/Unlit"
}
