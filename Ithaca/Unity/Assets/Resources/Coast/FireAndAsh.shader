Shader "Ithaca/Coast/FireAndAsh"
{
    Properties { _Field("Tile", 2D) = "gray" {} }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="Transparent" "RenderType"="Transparent" }
        Pass
        {
            Name "Fires"
            Tags { "LightMode"="UniversalForwardOnly" }
            Blend One OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            TEXTURE2D(_Field);
            SAMPLER(sampler_Field);
            struct Attributes { float3 p:POSITION; float4 card:TEXCOORD0; };
            struct Varyings { float4 clipPos:SV_POSITION; float4 tex:TEXCOORD0; half fog:TEXCOORD1; half pulse:TEXCOORD2; };
            // Same two sets and beach profile as Tide. Evaluate at the windward
            // toe of a shelf, before offsetting the foam in camera space.
            float WavePhase(float3 p,float t)
            {
                float lip=4.485+.26*sin(.54*p.z)+.125*sin(1.11*p.z);
                float drop=.23+.052*sin(.71*p.z)+.023*sin(1.36*p.z);
                float2 sets=float2(.72*p.z+.39*p.x+.47*t,1.59*p.z-.77*p.x-.28*t);
                return (-p.x-lip-.24/drop)*2.36+2.07*t+dot(float2(.88,.31),sin(sets));
            }
            Varyings vert(Attributes i)
            {
                Varyings o;
                float seed = frac(i.card.w);
                float type = floor(i.card.w);
                float s = i.card.z;
                float3 p=TransformObjectToWorld(i.p);
                float3 side=normalize(float3(UNITY_MATRIX_V[0].x,0,UNITY_MATRIX_V[0].z)+.000001);
                float2 uv = i.card.xy;
                float t=_Time.y+seed*6;
                o.pulse=1;
                if(type<.5)
                {
                    float tempo=p.z<8 ? 13.5 : 11.6;
                    o.pulse=.65+.35*sin(tempo*_Time.y);
                    p+=side*((uv.x-.5)*s*2.85);
                    float rise=(uv.y-.155)*s;
                    p.x+=rise*(.46+.16*sin(4*t));
                    p.y+=rise*(2.37+.36*o.pulse+.18*sin(t*6.1));
                }
                else if(type<1.5)
                {
                    p+=side*((uv.x-.5)*s*6);
                    p.y+=s*uv.y*6.4;
                    p.x+=s*uv.y*(1.28+uv.y*1.4+.3*sin(t*.52));
                }
                else if(type<2.5)
                {
                    float age=frac(seed*28+_Time.y*(.35+.23*seed));
                    p.y+=s*(.14+4.11*age);
                    p.x+=s*(1.19*age+(.26+age*.32)*sin(seed*372+3*age));
                    p.z+=s*cos(seed*71)*.37;
                    p+=side*((uv.x-.5)*.018*s);
                    p.y+=s*uv.y*.067;
                    seed=age;
                }
                else
                {
                    float age=frac((WavePhase(p,_Time.y)-.76-.64*seed)*.15915494)*3.03536;
                    float fan=2.*frac(seed*71.28)-1.;
                    float strength=frac(seed*119.74);
                    p.z+=fan*(.98+.91*age);
                    p.x+=.114*sin(seed*335.)+age*(1.18-.94*strength);
                    if(type<3.5)
                    {
                        // Spindrift hangs briefly after the solid sheet drops.
                        float size=s*(.48+1.44*age)*step(age,1.03);
                        p.y+=age*(1.82+.66*strength-2.18*age);
                        p+=side*((uv.x-.5)*size);
                        p.y+=(uv.y-.49)*size*.87;
                        o.pulse=smoothstep(0.,.12,age)*(1.-smoothstep(.21,1.03,age));
                    }
                    else
                    {
                        float launch=2.83+2.31*strength;
                        float size=s*step(age,1.13);
                        p.y+=age*(launch-4.905*age);
                        p+=side*((uv.x-.5)*size);
                        p.y+=(uv.y-.5)*size*(1.+.31*abs(launch-9.81*age));
                        o.pulse=smoothstep(0.,.08,age)*(1.-smoothstep(.64,1.13,age));
                    }
                }
                o.clipPos=TransformWorldToHClip(p);
                o.tex=float4(uv,seed,type);
                o.fog=1-saturate((length(GetCameraPositionWS()-p)-12)/88);
                return o;
            }
            half4 frag(Varyings i):SV_Target
            {
                float2 uv=i.tex.xy;
                float t=_Time.y+i.tex.z*6;
                float x=uv.x-.5, y=uv.y;
                float vis=i.fog;
                float2 st=uv;
                float alpha=0.;
                float3 color=float3(0.,0.,0.);
                if(i.tex.w>2.5){
                  float2 radial=2.*uv-1.;
                  float falloff=saturate(1.-dot(radial,radial));
                  float spray=.81*falloff;
                  if(i.tex.w<3.5){
                    float2 q=uv*float2(1.31,.97)+float2(i.tex.z*3.,-t*.39);
                    float2 a=SAMPLE_TEXTURE2D(_Field,sampler_Field,q).rg;
                    float fine=SAMPLE_TEXTURE2D(_Field,sampler_Field,q*2.7+a*.25).r;
                    spray=falloff*.54*smoothstep(.38,.78,.33*a.g+.47*a.r+.39*fine-.1);
                  }
                  float coverage=spray*i.pulse*vis;
                  return half4(float3(.55,.686,.792)*coverage,coverage);
                }
                if(i.tex.w>1.5){
                  float trail=abs(x+.14*(y-.5));
                  alpha=(1.-i.tex.z*i.tex.z)*smoothstep(0.,.09,i.tex.z)*(1.-smoothstep(.03,.49,trail))*(1.-abs(2.*y-1.));
                  color=float3(6.7,1.48,.12)*(1.14-.53*i.tex.z);
                }else if(i.tex.w>.5){
                  // The slower, broad field carries hotter, smaller eddies into the crosswind.
                  float4 a=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*.72+float2(.021,-.087)*t);
                  float4 b=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*1.63-float2(.044,.163)*t+.24*a.gr);
                  float4 c=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*3.1+.22*b.gr-float2(.047,.29)*t);
                  float center=x+.24*(a.g-.5)+.139*(b.r-.5);
                  float envelope=1.-smoothstep(.008,.032+.42*sqrt(y),abs(center));
                  float plume=smoothstep(.043,.216,y)*(1.-smoothstep(.52,1.,y))*(1.-smoothstep(.36,.5,abs(x)));
                  float density=smoothstep(.14,.91,.42*a.g+.29*b.r+.29*c.r+.37*envelope-.16);
                  alpha=density*envelope*plume*(.63+.4*c.g);
                  color=lerp(float3(.076,.091,.108),float3(.006,.009,.014),density);
                  color+=float3(.46,.108,.026)*max(0.,1.05-y*3.3)*b.g;
                  color+=float3(.049,.063,.085)*c.g*y;
                }else{
                  // Independent curling edges tear loose as the hot gases rise.
                  float h=max(0.,(y-.145)*1.33);
                  float4 a=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*float2(.74,.43)-float2(.028,.295)*t);
                  float4 b=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*float2(1.66,.87)+.17*a.gr-float2(.027,.53)*t);
                  float4 c=SAMPLE_TEXTURE2D(_Field,sampler_Field,st*float2(3.1,1.26)+.14*b.gr-float2(.02,.76)*t);
                  float bend=x+(.124+.274*h)*(a.g-.5)+.15*(b.g-.5)+.097*(c.g-.5);
                  float heat=.89-h*1.22-abs(bend)*(6.4+2.6*h);
                  heat=max(heat,.84-1.31*h-abs(bend+.122-.19*(b.r-.49))*12.);
                  heat=max(heat,.72-1.14*h-abs(bend-.149+.27*(c.g-.49))*14.);
                  heat+=(a.r-.52)*1.19+(b.r-.49)*1.14+(c.r-.53)*1.14+.087*i.pulse;
                  heat-=.27*smoothstep(.43,.62,c.r)*smoothstep(.17,.32,h);
                  float edge=smoothstep(.118,.201,y)*(1.-smoothstep(.79,.981,y))*(1.-smoothstep(.31,.5,abs(x)));
                  float body=smoothstep(-.037,.167,heat)*edge;
                  float glow=exp2(-45.*(bend*bend+.61*(y-.27)*(y-.27)))*edge;
                  color=lerp(float3(2.42,.174,.009),float3(5.64,1.41,.068),smoothstep(.07,.73,heat));
                  color+=float3(2.32,2.14,.84)*smoothstep(.52,1.13,heat);
                  color=color*body+glow*float3(.43,.098,.014)*(.43+.74*a.g+.3*i.pulse);
                  alpha=clamp(.94*body+.13*glow,0.,1.);
                }
                float opacity=i.tex.w>1.5 ? 0. : alpha;
                if(i.tex.w>.5) color*=alpha;
                return half4(color*vis,opacity*vis);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
