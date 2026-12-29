using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

/// <summary>Generate the prototype's editor assets once, using the installed URP version.</summary>
public static class IthacaBootstrap
{
    const string ScenePath = "Assets/Scenes/Prologue.unity";
    const string RendererPath = "Assets/Settings/IthacaRenderer.asset";
    const string PipelinePath = "Assets/Settings/IthacaURP.asset";

    [InitializeOnLoadMethod]
    static void OnLoad()
    {
        // Asset database reads must wait until the editor has finished importing scripts.
        EditorApplication.delayCall += AfterImport;
    }

    static void AfterImport()
    {
        if (EditorApplication.isCompiling || EditorApplication.isUpdating)
        {
            EditorApplication.delayCall += AfterImport;
            return;
        }
        if (!File.Exists(ScenePath) && EditorBuildSettings.scenes.Length == 0)
            PreparePrologue();
    }

    [MenuItem("Tools/Ithaca/Prepare Prologue")]
    public static void PreparePrologue()
    {
        if (EditorApplication.isPlayingOrWillChangePlaymode ||
            PlayerSettings.productName != "Ithaca Prologue" ||
            !File.Exists("Assets/Scripts/Prologue.cs")) return;
        if (File.Exists(ScenePath) || EditorBuildSettings.scenes.Length > 0 ||
            AssetDatabase.FindAssets("t:Scene", new[] { "Assets" }).Length > 0)
        {
            Debug.Log("Ithaca | 기존 씬과 빌드 목록을 유지합니다.");
            return;
        }

        var current = SceneManager.GetActiveScene();
        if (SceneManager.sceneCount > 1 ||
            (current.IsValid() && (current.isDirty || !string.IsNullOrEmpty(current.path))))
        {
            Debug.LogWarning("Ithaca | 열린 씬을 보호하기 위해 자동 설정을 건너뜁니다. Unity/README.md를 확인하세요.");
            return;
        }

        var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(PipelinePath);
        if ((GraphicsSettings.defaultRenderPipeline != null && GraphicsSettings.defaultRenderPipeline != pipeline) ||
            (QualitySettings.renderPipeline != null && QualitySettings.renderPipeline != pipeline))
        {
            Debug.LogWarning("Ithaca | 기존 렌더 파이프라인 설정을 유지합니다.");
            return;
        }

        EnsureFolder("Settings");
        EnsureFolder("Resources");
        EnsureFolder("Scenes");
        if (pipeline == null)
        {
            var data = AssetDatabase.LoadAssetAtPath<UniversalRendererData>(RendererPath);
            if (data == null)
            {
                data = ScriptableObject.CreateInstance<UniversalRendererData>();
                data.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
                CreateNew(data, RendererPath);
            }
            pipeline = UniversalRenderPipelineAsset.Create(data);
            pipeline.supportsHDR = true;
            pipeline.msaaSampleCount = 2;
            pipeline.mainLightShadowmapResolution = 1024;
            pipeline.maxAdditionalLightsCount = 2;
            CreateNew(pipeline, PipelinePath);
        }
        GraphicsSettings.defaultRenderPipeline = pipeline;

        // Retain runtime Shader.Find targets without retaining every URP shader variant.
        ReferenceShader("Lit");
        ReferenceShader("Unlit");
        PrepareBronze();
        AssetDatabase.SaveAssets();

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        // A scene-level reference retains the linear fog variant used by BeachStage.
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.fogStartDistance = 12f;
        RenderSettings.fogEndDistance = 94f;
        if (!EditorSceneManager.SaveScene(scene, ScenePath))
            throw new IOException("Ithaca | 씬을 저장하지 못했습니다. " + ScenePath);

        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        AssetDatabase.SaveAssets();
#if !ENABLE_INPUT_SYSTEM
        Debug.LogWarning("Ithaca | Player 설정의 Active Input Handling에서 Input System Package (New)를 선택한 후 에디터를 재시작하세요.");
#endif
        Debug.Log("Ithaca | Prologue 씬 준비 완료. Play 버튼으로 시작하세요.");
    }

    static void EnsureFolder(string name)
    {
        if (!AssetDatabase.IsValidFolder("Assets/" + name) &&
            string.IsNullOrEmpty(AssetDatabase.CreateFolder("Assets", name)))
            throw new IOException("Ithaca | 폴더를 만들 수 없습니다. Assets/" + name);
    }

    // Build the colour and gloss atlas once on import. Retain the Lit shader
    // variant for metals even when there is no character in the saved scene.
    public static void PrepareBronze()
    {
        const string path="Assets/Resources/IthacaBronze.mat";
        if(File.Exists(path))return;
        var bronze=Crew.BakeMaterial();
        var albedo=bronze.GetTexture("_BaseMap");
        var gloss=bronze.GetTexture("_MetallicGlossMap");
        if(!albedo||!gloss)throw new InvalidDataException("Missing gear textures");
        CreateNew(bronze,path);
        AssetDatabase.AddObjectToAsset(albedo,bronze);
        AssetDatabase.AddObjectToAsset(gloss,bronze);
        bronze.SetTexture("_BaseMap",albedo);
        bronze.SetTexture("_MetallicGlossMap",gloss);
        EditorUtility.SetDirty(bronze);
        AssetDatabase.SaveAssets();
    }

    static void CreateNew(Object asset, string path)
    {
        if (File.Exists(path)) throw new IOException("Ithaca | 기존 파일을 보호합니다. " + path);
        AssetDatabase.CreateAsset(asset, path);
        if (!AssetDatabase.Contains(asset)) throw new IOException("Ithaca | 에셋 생성 실패. " + path);
    }

    static void ReferenceShader(string name)
    {
        var path = "Assets/Resources/Ithaca" + name + ".mat";
        var shader = Shader.Find("Universal Render Pipeline/" + name);
        if (shader == null) throw new InvalidDataException("Ithaca | URP 셰이더를 찾을 수 없습니다. " + name);
        var existing = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (existing == null) CreateNew(new Material(shader), path);
        else if (existing.shader != shader) throw new InvalidDataException("Ithaca | 머티리얼의 셰이더를 확인하세요. " + path);
    }
}
