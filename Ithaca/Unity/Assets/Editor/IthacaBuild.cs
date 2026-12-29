using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

public static class IthacaBuild
{
    const string Entry="Assets/Scenes/Prologue.unity";

    [MenuItem("Tools/Ithaca/Verify project")]
    public static void Verify()
    {
        if(!File.Exists(Entry))IthacaBootstrap.PreparePrologue();
        if(!File.Exists(Entry))throw new InvalidDataException("Missing scene: "+Entry);
        IthacaBootstrap.PrepareBronze();
        var gear=Resources.Load<Material>("IthacaBronze");
        if(!gear||!gear.GetTexture("_BaseMap")||!gear.GetTexture("_MetallicGlossMap")||
           !gear.IsKeywordEnabled("_METALLICSPECGLOSSMAP"))throw new InvalidDataException("Warrior material failed verification.");
        var urp=GraphicsSettings.defaultRenderPipeline as UniversalRenderPipelineAsset;
        if(!urp||urp.scriptableRenderer==null)throw new InvalidDataException("URP pipeline or renderer missing.");
        var renderer=AssetDatabase.LoadAssetAtPath<UniversalRendererData>("Assets/Settings/IthacaRenderer.asset");
        if(!renderer || !renderer.postProcessData)throw new InvalidDataException("Post processing resources missing.");
        foreach(string asset in new[]{"Stills/Shore","Stills/Wreck","Stills/Voyage","TroySky","Ilion","Tactile","Coast/Cliff","Coast/Strand"})
            if(!Resources.Load<Texture2D>(asset))throw new InvalidDataException("Missing texture: "+asset);
        var portrait=TroyView.LoadPortrait();
        if(!portrait || portrait.mipmapCount!=10)throw new InvalidDataException("Invalid Mariner texture or mip chain.");
        UnityEngine.Object.DestroyImmediate(portrait);
        foreach(string id in AssetDatabase.FindAssets("t:Shader",new[]{"Assets/Resources"}))
        {
            string path=AssetDatabase.GUIDToAssetPath(id);
            var shader=AssetDatabase.LoadAssetAtPath<Shader>(path);
            if(shader==null||ShaderUtil.ShaderHasError(shader))
                throw new InvalidDataException("Shader failed: "+path);
        }
        var test=new Duel();
        for(int i=0;i<1200&&!test.Won&&!test.Lost;i++)
            test.Step(1f/60,0,i<53?1:0,0,i%22==0,false,false,false,false);
        if(!test.Won)throw new InvalidOperationException("Tutorial duel failed");
        ChannelRun.VerifyCourse();
        TroyView.VerifyScale();
        BladeAudio.VerifyFoley();
        Debug.Log("Ithaca | Unity scene, URP, shaders, textures, combat and sailing validated.");
    }

    [MenuItem("Tools/Ithaca/Build Windows x64")]
    public static void Windows()
    {
        Verify();
        string parent=Path.GetFullPath(Path.Combine(Application.dataPath,"../../Builds"));
        string dest=Path.Combine(parent,"Windows-"+DateTime.Now.ToString("yyyyMMdd-HHmmss"));
        Directory.CreateDirectory(dest);
        var build=new BuildPlayerOptions
        {
            scenes=new[]{Entry},
            target=BuildTarget.StandaloneWindows64,
            locationPathName=Path.Combine(dest,"Ithaca.exe"),
            options=BuildOptions.StrictMode
        };
        BuildReport report=BuildPipeline.BuildPlayer(build);
        if(report.summary.result!=BuildResult.Succeeded)
            throw new InvalidOperationException("Windows player build failed: "+report.summary.result);
        Debug.Log("Ithaca | Build complete: "+report.summary.outputPath);
    }
}
