Shader "Ithaca/Offshore"
{
    Properties {
        _MainTex ("Clouds", 2D) = "grey" {}
        _Ilion ("Distant city", 2D) = "grey" {}
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" "RenderPipeline"="UniversalPipeline" }
        Cull Off ZWrite Off
        Pass
        {
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            TEXTURE2D(_MainTex); SAMPLER(sampler_MainTex);
            TEXTURE2D(_Ilion); SAMPLER(sampler_Ilion);
            struct SkyData { float4 clipPos:SV_POSITION; float3 ray:TEXCOORD0; };
            SkyData vert(float3 pos:POSITION)
            {
                SkyData o;
                o.clipPos=TransformObjectToHClip(pos);
                o.ray=pos;
                return o;
            }
            half4 frag(SkyData s):SV_Target
            {
                float3 r=normalize(s.ray);
                // Mirrored side and rear seams remain outside the main sight line.
                // Longitude is independent of elevation. Measuring the angle on
                // the sphere smeared the clouds astern into horizontal bands.
                float2 bearing=r.xz*rsqrt(max(.00001,dot(r.xz,r.xz)));
                float u=acos(clamp(dot(bearing,normalize(float2(1,.47))),-.99999,.99999))*.31831;
                float v=saturate(r.y*1.52+.043);
                float drift=.008*sin(_Time.y*.11+v*3);
                float2 uv=clamp(float2(u+drift,v),.002,.998);
                half3 sky=SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,uv).rgb*1.23;
                sky=lerp(sky,half3(.012,.025,.049),smoothstep(.48,.71,r.y));
                half3 atmosphere=lerp(half3(.082,.132,.194),sky,smoothstep(-.018,.102,r.y));
                // Distant landscape projected by direction. The reverse view
                // and the offshore strait use the moving cloud layer alone.
                float angle=atan2(r.x,r.z);
                float2 cityUV=float2(.527+angle*.525+r.x*.008,r.y*1.65+.071);
                float side=smoothstep(.0,.14,cityUV.x)*(1-smoothstep(1.395,1.548,cityUV.x));
                float mask=side*(1-smoothstep(.73,.966,cityUV.y))*smoothstep(-.055,-.003,r.y);
                half3 city=SAMPLE_TEXTURE2D(_Ilion,sampler_Ilion,clamp(cityUV,.002,.998)).rgb;
                float incandescent=saturate((city.r-city.b)*1.9);
                float blaze=.92+.105*sin(_Time.y*9.1+cityUV.x*191)+.067*sin(_Time.y*4.3+cityUV.y*270.);
                city*=1.04+incandescent*blaze*.80;
                // Continue beyond the last bastion with the unbuilt foothills from
                // the opposite side of the painting. Preserve the painted waterline
                // while the ridge recedes and the upper clouds meet the moving sky.
                float turn=cityUV.x-.997;
                float relief=.66+.61*smoothstep(-.012,.443,turn);
                float2 ridgeUV=float2(.476-.833*turn,.064+(cityUV.y-.064)*relief);
                float2 dx=ddx(ridgeUV),dy=ddy(ridgeUV);
                [branch] if(_WorldSpaceCameraPos.z<80. && cityUV.x>.922 && cityUV.x<1.548)
                {
                    half3 ridge=SAMPLE_TEXTURE2D_GRAD(_Ilion,sampler_Ilion,clamp(ridgeUV,.002,.998),dx,dy).rgb;
                    // A sloping overlap follows the stone silhouette instead of a
                    // vertical dissolve. Do not duplicate firelight on the headland.
                    float upper=smoothstep(.315,.58,cityUV.y);
                    float overlap=smoothstep(.961-.039*upper,.997,cityUV.x);
                    float veil=smoothstep(.38,.754,cityUV.y);
                    float shade=lerp(.77,1.04,smoothstep(.01,.34,turn));
                    ridge*=lerp(1.04,shade,smoothstep(.08,.28,cityUV.y));
                    ridge=lerp(ridge,atmosphere,veil);
                    city=lerp(city,ridge,overlap);
                }
                atmosphere=lerp(atmosphere,city,mask*(1-step(80.,_WorldSpaceCameraPos.z)));
                return half4(atmosphere,1);
            }
            ENDHLSL
        }
    }
}
