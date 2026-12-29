using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

public sealed class TroyView : MonoBehaviour
{
    UniversalRenderPipelineAsset prior, pipeline;
    VolumeProfile profile;
    Bloom bloom;
    Material sky;
    Material gear;
    UniversalAdditionalCameraData worldData;
    Texture2D portrait;
    int tier=1;
    bool rememberQuality;
    float sinceSample, smoothing, cooldown;
    int frames,late;
    public bool report;
    public string Counter { get; private set; } = "";
    public string Preset => tier==0?"성능":tier==1?"균형 · 자동":"고화질";
    public float CurrentScale => pipeline ? pipeline.renderScale : 1f;
    public int EdgeSamples => pipeline ? pipeline.msaaSampleCount : 1;
    public static Texture2D LoadPortrait()
    {
        var relief=Resources.Load<TextAsset>("Mariner");
        if(!relief || relief.GetData<byte>().Length!=512*512*4)return null;
        var texture=new Texture2D(512,512,TextureFormat.RGBA32,true,true) {
            name="Mariner | features in bind pose",wrapMode=TextureWrapMode.Clamp,filterMode=FilterMode.Trilinear
        };
        // Only mip zero is baked. Derive the smaller levels below.
        texture.SetPixelData(relief.GetData<byte>(),0);
        texture.Apply(true,true);
        return texture;
    }
    public void Configure(Camera eye,bool playback=false)
    {
        rememberQuality=!playback;
        var shader=Resources.Load<Shader>("AegeanSky");
        if(shader && shader.isSupported)
        {
            sky=new Material(shader){ mainTexture=Resources.Load<Texture2D>("TroySky") };
            sky.SetTexture("_Ilion",Resources.Load<Texture2D>("Ilion"));
            RenderSettings.skybox=sky;
            eye.clearFlags=CameraClearFlags.Skybox;
        }
        var skin=Resources.Load<Shader>("Regalia");
        var atlas=Resources.Load<Material>("IthacaBronze");
        if(skin && skin.isSupported && atlas)
        {
            gear=new Material(skin);
            gear.SetTexture("_BaseMap",atlas.GetTexture("_BaseMap"));
            gear.SetTexture("_MetallicGlossMap",atlas.GetTexture("_MetallicGlossMap"));
            gear.SetTexture("_Fabric",Resources.Load<Texture2D>("Tactile"));
            portrait=LoadPortrait();
            if(portrait)gear.SetTexture("_Portrait",portrait);
            gear.SetTexture("_CoastLight",Resources.Load<Texture2D>("Ilion"));
            foreach(var item in GetComponentsInChildren<SkinnedMeshRenderer>(true))item.sharedMaterial=gear;
        }
        var source=GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
        if(!source)return;
        prior=QualitySettings.renderPipeline as UniversalRenderPipelineAsset;
        pipeline=Instantiate(source);
        pipeline.name="Ithaca | running quality";
        QualitySettings.renderPipeline=pipeline;
        var cameraData=eye.GetUniversalAdditionalCameraData();
        worldData=cameraData;
        cameraData.renderPostProcessing=true;
        cameraData.antialiasing=AntialiasingMode.FastApproximateAntialiasing;
        var volume=gameObject.AddComponent<Volume>();
        profile=ScriptableObject.CreateInstance<VolumeProfile>();
        volume.sharedProfile=profile;
        volume.isGlobal=true;
        var tint=profile.Add<ColorAdjustments>();
        tint.contrast.Override(7);
        tint.saturation.Override(-8);
        tint.postExposure.Override(-.18f);
        profile.Add<Tonemapping>().mode.Override(TonemappingMode.Neutral);
        var vignette=profile.Add<Vignette>();
        vignette.smoothness.Override(.36f);
        vignette.intensity.Override(.205f);
        bloom=profile.Add<Bloom>();
        bloom.threshold.Override(.81f);
        bloom.intensity.Override(.16f);
        bloom.scatter.Override(.62f);
        QualitySettings.vSyncCount=0;
        Select(playback ? 1 : PlayerPrefs.GetInt("Troy.Quality",1));
    }
    public void SetWorldVisible(Camera eye,bool visible)
    {
        // The illustrated story occupies the entire canvas, including the
        // interval used to assemble the strait. No sky or bloom is visible.
        eye.clearFlags=visible && sky ? CameraClearFlags.Skybox : CameraClearFlags.SolidColor;
        if(worldData)worldData.renderPostProcessing=visible;
    }
    public void Cycle(){ Select((tier+1)%3);if(rememberQuality)PlayerPrefs.SetInt("Troy.Quality",tier); }
    void Select(int index)
    {
        tier=Mathf.Clamp(index,0,2);
        Application.targetFrameRate=tier==0?30:60;
        if(!pipeline)return;
        pipeline.renderScale=tier==0 ? .73f : 1f;
        pipeline.supportsHDR=tier!=0;
        pipeline.shadowDistance=tier==0?14:tier==1?23:38;
        pipeline.msaaSampleCount=tier==2?4:tier==1?2:1;
        pipeline.mainLightShadowmapResolution=tier==2?2048:1024;
        bloom.active=tier!=0;
        frames=late=0;
        smoothing=sinceSample=0;
        cooldown=.5f;
    }
    // In URP 17 the camera snaps the last five percent to native. Step
    // entirely over that range so a correction actually saves pixel work.
    // A pause or an isolated spike must not cause a resolution change.
    static float Adjust(float scale,float ms,float average,int slow,int count)
    {
        if(count<6)return scale;
        if(slow*5>=count && ms>17.4f)
            return Mathf.Max(.68f,scale-(ms>21.2f?.12f:.06f));
        if(average<16.94f && slow<=1)
            return scale>=.939f?1:Mathf.Min(.94f,scale+.03f);
        return scale;
    }
#if UNITY_EDITOR
    public static void VerifyScale()
    {
        float scale=1;
        if(Adjust(1,19f,18f,1,27)!=1 || Adjust(1,28f,28f,3,3)!=1)
            throw new System.Exception("Single spike changed resolution");
        for(int i=0;i<9;i++)
        {
            float next=Adjust(scale,19f,19f,12,27);
            if(next>.941f || next<.68f || next>scale)
                throw new System.Exception("Invalid reduction "+next);
            scale=next;
        }
        if(scale!=.68f)throw new System.Exception("Wrong resolution floor");
        for(int i=0;i<12;i++)
        {
            float next=Adjust(scale,16.7f,16.7f,0,30);
            if(next<scale || (next>.941f && next!=1))
                throw new System.Exception("Invalid recovery "+next);
            scale=next;
        }
        if(scale!=1)throw new System.Exception("Failed to recover native size");
    }
#endif
    public void Sample(bool active)
    {
        if(!pipeline||!active||(!Application.isFocused&&!Application.runInBackground)){frames=late=0;sinceSample=0;return;}
        float dt=Time.unscaledDeltaTime;
        if(dt<=0||dt>.2f)return;
        frames++;sinceSample+=dt;cooldown-=dt;
        if(dt>.018f)late++;
        if(sinceSample<.50f)return;
        float ms=1000*sinceSample/frames;
        smoothing=smoothing<=0?ms:Mathf.Lerp(smoothing,ms,.55f);
        if(tier==1)
        {
            float current=pipeline.renderScale;
            float next=Adjust(current,ms,smoothing,late,frames);
            // Hold recovery for several windows. A sustained slowdown can
            // always take the next step down without waiting for recovery.
            if(next<current || (next>current && cooldown<=0))
            {
                pipeline.renderScale=next;
                cooldown=next<current?2.5f:1.95f;
            }
        }
        if(report)Counter=string.Format("{0:0} FPS   ·   {1:0.0} ms   ·   {2:0}%   ·   {3}",1000/ms,ms,100*pipeline.renderScale,Preset);
        frames=late=0;sinceSample=0;
    }
    void OnDestroy()
    {
        if(gear)Destroy(gear);
        if(portrait)Destroy(portrait);
        if(sky){if(RenderSettings.skybox==sky)RenderSettings.skybox=null;Destroy(sky);}
        if(pipeline){if(QualitySettings.renderPipeline==pipeline)QualitySettings.renderPipeline=prior;Destroy(pipeline);}
        if(profile){foreach(var component in profile.components)Destroy(component);Destroy(profile);}
    }
}
