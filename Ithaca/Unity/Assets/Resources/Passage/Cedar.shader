Shader "Ithaca/Passage/Cedar"
{
    Properties
    {
        _BaseColor("Pigment", Color) = (1,1,1,1)
        _Field("Tileable micro-relief", 2D) = "gray" {}
        _CoastPhoto("Coastal material", 2D) = "gray" {}
        _CoastDetail("Coastal material weight", Float) = 0
        _Finish("Roughness, metal, surface, scale", Vector) = (.6,0,0,1)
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
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseColor;
                float4 _Finish;
                float _CoastDetail;
            CBUFFER_END
            struct Attributes {float3 p:POSITION;float3 n:NORMAL;};
            struct Output {float4 clipPos:SV_POSITION;float3 pos:TEXCOORD0;float3 p:TEXCOORD1;float3 n:TEXCOORD2;float fog:TEXCOORD3;};

            Output vert(Attributes i)
            {
                Output o;
                // Object-space fibres move with the moving boat.
                o.pos=i.p;
                // Both dyes share the same displacement at panel boundaries.
                // Keep the yard and outer bolt ropes fixed. The tied bundle
                // has very little free cloth compared to the escort's sail.
                if(_Finish.z==7 || (_Finish.z==5 && i.p.y>1.05 && abs(i.p.z)<1.36))
                {
                    float yard=saturate((4.-i.p.y)*1.8);
                    float corners=saturate((1.78-.23*saturate((i.p.y-1.38)*.383)-abs(i.p.x))*2.6);
                    float loose=smoothstep(.17,.39,i.p.z);
                    float travel=_Time.y*2.78+i.p.x*3.37+i.p.y*1.65;
                    float wave=sin(travel)+.38*sin(1.81*travel+i.p.x*2.1);
                    i.p.z+=wave*yard*corners*lerp(.004,.047,loose);
                    if(_Finish.z==5 && i.p.y>3.18 && i.p.z<.17)
                    {
                        float freeEnd=saturate(i.p.x*.9);
                        float curl=_Time.y*7.7-i.p.x*6.8;
                        i.p.z+=freeEnd*(.068*sin(curl)+.026*sin(1.6*curl));
                        i.p.y+=freeEnd*.038*cos(.73*curl+i.p.x);
                    }
                }
                o.p=TransformObjectToWorld(i.p);
                o.n=TransformObjectToWorldNormal(i.n);
                o.clipPos=TransformWorldToHClip(o.p);
                o.fog=ComputeFogFactor(o.clipPos.z);
                return o;
            }
            half4 frag(Output i):SV_Target
            {
                float3 p=i.pos, n=normalize(i.n), v=SafeNormalize(GetCameraPositionWS()-i.p);
                float2 uv=p.xy+p.z*float2(.51,-.76);
                float4 broad=SAMPLE_TEXTURE2D(_Field,sampler_Field,uv*.47);
                float4 fine=SAMPLE_TEXTURE2D(_Field,sampler_Field,uv*4.3);
                float3 base=_BaseColor.rgb;
                float3 edge=float3(.14,.18,.23);
                float metal=0.;
                float wet=0.;
                float canvas=0.;
                if(_Finish.z==6)
                {
                    metal=.69;
                    float patina=smoothstep(.53,.78,broad.r+.18*fine.r);
                    base=lerp(base,float3(.029,.069,.064),.71*patina);
                    base*=.67+.77*fine.r;
                    metal*=1.-.59*patina;
                }
                else if(_Finish.z<5)
                {
                    // The sweep oars are baked in pin space. Run their
                    // fibres along the sloping loom, not across the blade.
                    float loom=step(3.5,_Finish.z)*(1.-smoothstep(.07,.12,abs(p.z)))*
                               (1.-smoothstep(.35,.43,p.y));
                    float axial=lerp(p.z,p.x,loom);
                    float radial=lerp(.91*p.x+.78*p.y,p.y+.355*abs(p.x)+.68*p.z,loom);
                    float2 cut=float2(radial*3.07,axial*.31)+.075*broad.rg;
                    float4 wood=SAMPLE_TEXTURE2D(_Field,sampler_Field,cut);
                    float grain=smoothstep(.14,.8,wood.r+.109*(fine.r-.5));
                    float band=radial*78.+2.3*wood.a+1.45*broad.r;
                    float rings=sin(band)*saturate(1.-.29*fwidth(band));
                    float pores=smoothstep(.44,.72,wood.r+.09*rings)*fine.a;
                    base*=(.51+.64*grain+.16*fine.a+.12*rings-.15*pores)*(.76+.58*broad.r);
                    float oil=lerp(1.-smoothstep(.02,.59,p.y),smoothstep(1.39,2.34,abs(p.x)),loom);
                    wet=oil*(.75+.25*broad.a);
                    base*=lerp(float3(1.12,1.03,.96),float3(.54,.58,.64),oil);
                    base+=float3(.019,.016,.013)*smoothstep(.56,.82,wood.a)*grain;
                }
                else
                {
                    canvas=(_Finish.z==7 || (_Finish.z==5 && p.y>1.05 && abs(p.z)<1.36))?1.:0.;
                    float fold=p.x*24.+p.y*1.3+.83*broad.r;
                    float ridges=sin(fold)+.31*cos(fold*1.93);
                    ridges*=saturate(1.-.33*fwidth(fold));
                    float salt=smoothstep(.48,.76,broad.r+.14*fine.a);
                    base*=(.59+.57*fine.r+.17*fine.a)*(.76+.47*broad.r);
                    base*=1.+canvas*(.125*ridges+.12*salt);
                    base+=canvas*float3(.027,.023,.016)*salt;
                }
                Light key=GetMainLight(TransformWorldToShadowCoord(i.p));
                float facing=saturate(dot(n,key.direction))*.57;
                float rim=pow(1.-saturate(dot(v,n)),3.);
                float gleam=pow(saturate(dot(n,SafeNormalize(v+key.direction))),32.);
                float3 col=base*(float3(.28,.32,.39)+.26*n.y+key.color*facing*key.shadowAttenuation);
                col+=edge*rim*(.10+.17*metal)+key.color*gleam*(.031+.38*metal);
                // Cool, wet blade edges and warm transmitted sky on linen.
                col+=wet*(float3(.034,.055,.073)*(.16+.84*rim)+key.color*gleam*.15);
                col+=canvas*base*float3(.29,.237,.174)*(.33+.67*saturate(-dot(n,key.direction)));
                // Warm reflection at each pair of guiding braziers.
                float dz=abs(frac((i.p.z-128.)/48.+.5)-.5)*48.;
                col+=base*float3(.89,.194,.03)*saturate(1.-dz*.15);
                return half4(MixFog(col,i.fog),1);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
        UsePass "Universal Render Pipeline/Lit/DepthOnly"
    }
    Fallback "Universal Render Pipeline/Lit"
}
