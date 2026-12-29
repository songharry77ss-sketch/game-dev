Shader "Ithaca/Contact"
{
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent+25" "RenderType"="Transparent" }
        Pass
        {
            // Premultiplied sand and occlusion share the draw with additive
            // hot steel. A bright fragment adds energy without hiding the plate.
            Blend One OneMinusSrcAlpha
            Cull Off ZWrite Off
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            struct A { float3 p:POSITION; float2 uv:TEXCOORD0; float2 profile:TEXCOORD1; half4 color:COLOR; };
            struct V
            {
                float4 pos:SV_POSITION;
                float2 xy:TEXCOORD0;
                float2 profile:TEXCOORD1;
                float2 ground:TEXCOORD2;
                half4 tint:COLOR;
            };
            V vert(A i)
            {
                V o;
                o.pos=TransformObjectToHClip(i.p);
                o.xy=i.uv;
                o.profile=i.profile;
                o.ground=i.p.xz;
                o.tint=i.color;
                return o;
            }
            float grain(float2 p)
            {
                float3 q=frac(p.xyx*float3(.1031,.1030,.0973));
                q+=dot(q,q.yzx+33.33);
                return frac((q.x+q.y)*q.z);
            }
            half turbulence(float2 p)
            {
                float2 a=floor(p), f=frac(p);
                f=f*f*(3.-2.*f);
                return lerp(lerp(grain(a),grain(a+float2(1,0)),f.x),
                            lerp(grain(a+float2(0,1)),grain(a+1.),f.x),f.y);
            }
            half4 frag(V i):SV_Target
            {
                float mode=i.profile.x;
                half r2=dot(i.xy,i.xy);
                half falloff=saturate(1.-r2);
                half3 c=i.tint.rgb;
                half a=i.tint.a;
                // Unmarked quads include the rescue flash, contact shadows,
                // ash and footsteps. Retain their original colour response.
                [branch] if(mode<.5)
                {
                    half bright=saturate(c.r*2.5);
                    a*=falloff*lerp(falloff,1.,bright);
                    return half4(c*(1.+bright*falloff*1.6)*a,a);
                }
                [branch] if(mode<1.5)
                {
                    // A tapered streak, cooler at the trailing end, and a
                    // round incandescent grain near the moving end.
                    half h=.5+.5*i.xy.x;
                    half y=i.xy.y*(1.96-1.02*h);
                    half feather=saturate(1.-y*y);
                    half streak=feather*feather*smoothstep(0.,.62,h)*(1.-smoothstep(.8,1.,h));
                    half core=saturate(1.-i.xy.y*i.xy.y-12.*(h-.79)*(h-.79));
                    c*=lerp(half3(.68,.39,.21),half3(1.,1.,1.),h);
                    return half4(c*a*(streak+.71*core*core),0.);
                }
                [branch] if(mode<2.5)
                {
                    half halo=exp2(-5.7*r2);
                    return half4(c*a*falloff*(.82*halo+1.6*halo*halo*halo),0.);
                }
                [branch] if(mode<3.5)
                {
                    float2 p=i.xy*2.32+i.profile.y*float2(5.17,7.38);
                    half eddy=turbulence(p)*.72+turbulence(p*2.83)*.28;
                    a*=falloff*saturate(1.82*eddy-.34*r2);
                    return half4(c*a*(.64+.58*eddy),a);
                }
                [branch] if(mode<4.5)
                {
                    // Light breaks over bands fixed on the wet sand, not on
                    // the camera. Keep the reflected fragment much softer.
                    half film=turbulence(i.ground*float2(22.4,79.));
                    return half4(c*a*falloff*falloff*(.06+.94*smoothstep(.31,.79,film)),0.);
                }
                // Along the cutting edge keep neighbouring time samples joined.
                half edge=saturate(.5+.5*i.xy.y);
                a*=edge*(1.-smoothstep(.82,1.,edge));
                return half4(c*a,a);
            }
            ENDHLSL
        }
    }
}
