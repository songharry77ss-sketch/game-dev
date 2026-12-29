using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using FrameClock = System.Diagnostics.Stopwatch;
using UnityEngine;

// Opt-in local playback test. Use the normal state machine, physics, render and
// audio paths. Never request pointer capture or send input to the desktop.
public sealed partial class Prologue
{
    bool checkRun, testStrike,checkHud;
    bool CompositeHud => controlRun||checkHud;
    RenderTexture playbackFrame;
    float nextStrike=.85f;
    readonly List<float> testFrames=new List<float>(720);
    // Time the preceding Update and synchronous camera calls separately.
    // This is host elapsed time, including any waits, not a GPU profiler.
    // Retain only the slowest sample and counters so a hitch can't cause a
    // second hitch from logging or allocating a growing trace during play.
    bool timingRun;
    long updateAt,lateAt,worldAt,overlayAt;
    int beforeGC;
    struct FrameCost
    {
        public float unityMs,elapsed,logic,world,hud,sceneTime,scale;
        public int collections;
    }
    FrameCost preceding;
    void BeginFrameSample()
    {
        long now=FrameClock.GetTimestamp();
        int gc=GC.CollectionCount(0);
        if(updateAt!=0 && overlayAt>=updateAt)
        {
            const float ms=1000f;
            float rate=ms/FrameClock.Frequency;
            preceding=new FrameCost
            {
                unityMs=ms*Time.unscaledDeltaTime,elapsed=(now-updateAt)*rate,
                logic=(lateAt-updateAt)*rate,world=(worldAt-lateAt)*rate,
                hud=(overlayAt-worldAt)*rate,collections=gc-beforeGC,
                sceneTime=age,scale=view.CurrentScale*100
            };
        }
        beforeGC=gc;updateAt=now;
    }
    struct FramePeaks
    {
        FrameCost worst;
        int samples,slow,collections,slowWithGC;

        public void Add(FrameCost value)
        {
            samples++;
            if(value.unityMs>worst.unityMs)worst=value;
            collections+=value.collections;
            if(value.unityMs<=25)return;
            slow++;
            if(value.collections>0)slowWithGC++;
        }
        public void Report(string stage)
        {
            Debug.Log($"Ithaca PACE | {stage} {samples} frames | over25 {slow} | GC cycles {collections} | over25 with GC {slowWithGC} | worst {worst.unityMs:F2} ms at {worst.sceneTime:F2} s | scale {worst.scale:F0}% | update interval {worst.elapsed:F2} ms | to late {worst.logic:F2} ms | world call {worst.world:F2} ms | HUD call {worst.hud:F2} ms");
        }
    }
    void InitPlaybackTest()
    {
#if UNITY_STANDALONE && !UNITY_EDITOR
        checkRun=Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaSmoke")>=0;
        if(checkRun)Application.runInBackground=true;
#endif
    }

    void DriveTest(ref Vector2 axis, ref bool confirm, ref bool use)
    {
        confirm=use=testStrike=false;
        switch(beat)
        {
            case Beat.Duel:
                if(recordShield)
                {
                    axis=age>.28f && age<.96f ? Vector2.up:Vector2.zero;
                    break;
                }
                if(age>.7f && age<1.58f)axis=Vector2.up;
                if(age>=nextStrike){testStrike=true;nextStrike=age+.31f;}
                break;
            case Beat.Beach:
            case Beat.Escort:
                var delta=Quaternion.Euler(0,-yaw,0)*(target-captain.Root.position);
                axis=Vector2.ClampMagnitude(new Vector2(delta.x,delta.z),1);
                break;
            case Beat.Reply: confirm=age>(filmingJourney?1.13f:.32f)*(knocks+1);break;
            case Beat.Promise:confirm=age>(filmingJourney?3.36f:.7f);break;
            case Beat.Rescue:
            case Beat.Cast: use=true; break;
            case Beat.Sail: axis.x=filmingJourney ? channel.RecordedAxis : -Mathf.Cos(age*1.6f)*.37f;break;
            case Beat.End: break;
            default:confirm=age>.7f;break;
        }
    }

    // Minimized Windows players can skip the entire automatic camera pass.
    // Draw exactly once per simulated frame for this isolated benchmark.
    void LateUpdate()
    {
        if(timingRun)lateAt=FrameClock.GetTimestamp();
        if(checkRun&&playbackFrame&&lens&&!lens.enabled)
            lens.Render();
        if(timingRun)worldAt=FrameClock.GetTimestamp();
        if(!checkRun||CompositeHud)DrawOverlay();
        if(timingRun)overlayAt=FrameClock.GetTimestamp();
    }

    IEnumerator WatchRun()
    {
        var dir=Path.Combine(Path.GetTempPath(),"Ithaca-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        Debug.Log("Ithaca TEST | "+SystemInfo.graphicsDeviceName+" | "+Screen.width+"x"+Screen.height+" | "+dir);
        // A hidden Windows swap chain may suppress presentation entirely.
        // Keep the real URP camera rendering even with no visible desktop.
        playbackFrame=new RenderTexture(Screen.width,Screen.height,24,RenderTextureFormat.ARGB32,RenderTextureReadWrite.sRGB);
        // Match the balanced live camera's edge sampling when supported.
        // The offscreen target can disable geometry MSAA even with URP
        // configured for two samples, skewing both the footage and timings.
        var desc=playbackFrame.descriptor;
        desc.msaaSamples=view.EdgeSamples;
        playbackFrame.antiAliasing=Mathf.Max(1,SystemInfo.GetRenderTextureSupportedMSAASampleCount(desc));
        playbackFrame.Create();
        Debug.Log("Ithaca camera | requested "+view.EdgeSamples+"x | target "+playbackFrame.antiAliasing+"x MSAA");
        lens.targetTexture=playbackFrame;
        lens.enabled=false;
        if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaControls")>=0)
        {
            controlRun=true;
            yield return VerifyControls(dir);
            yield break;
        }
        if(checkChapter>=0){yield return CheckJourney();yield break;}
        if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaFilm")>=0)
        {
            yield return RecordJourney(dir);
            yield break;
        }
        if(WantsReel()) { yield return RecordReel(dir); yield break; }
        checkHud=Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaHUD")>=0;
        if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaSoak")>=0)
        {
            yield return SoakDuels();
            yield break;
        }
        timingRun=true;
        var battleTime=new FramePeaks();
        var sailTime=new FramePeaks();
        var joinTime=new FramePeaks();
        var shotNames=Enum.GetNames(typeof(Beat));
        float start=Time.realtimeSinceStartup;
        var taken=new HashSet<string>();
        var frame=new WaitForEndOfFrame();
        var passageFrames=new List<float>(1850);
        bool portraitCheck=Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaFaces")>=0;
        float waterMin=1,waterMax=0;
        float boardingPeak=0;
        int boardingFrames=0,boardingLate=0;
        int skip=0;
        float minimumScale=1,maximumScale=0,firstContact=-1;
        while(Time.realtimeSinceStartup-start<135)
        {
            yield return frame;
            // unscaledDeltaTime refers to the preceding rendered frame.
            // Sailing has no capture in its first three seconds. Keep the
            // cost of instantiating the strait visible as a separate result.
            if(beat==Beat.Sail && age>0 && age<=1.2f)
            {
                float frameMs=Time.unscaledDeltaTime*1000;
                joinTime.Add(preceding);
                boardingPeak=Mathf.Max(boardingPeak,frameMs);
                boardingFrames++;
                if(frameMs>25)boardingLate++;
            }
            bool inDuel=beat==Beat.Duel;
            string shot=shotNames[(int)beat];
            if(inDuel && hits>0)
            {
                if(firstContact<0)firstContact=age;
                if(age-firstContact>=.046f)shot="Combat";
            }
            bool show=age>.25f && (inDuel||beat==Beat.Beach||beat==Beat.Escort||
                                   (beat==Beat.Sail && age>3)||
                                   (beat==Beat.Reply && contactsHeard>0)||
                                   ((beat==Beat.Rescue||beat==Beat.Cast) && progress>=.775f));
            if(show&&taken.Add(shot))
            {
                var previous=RenderTexture.active;
                RenderTexture.active=checkHud ? proofFrame : playbackFrame;
                var tex=new Texture2D(playbackFrame.width,playbackFrame.height,TextureFormat.RGB24,false);
                tex.ReadPixels(new Rect(0,0,tex.width,tex.height),0,0,false);
                RenderTexture.active=previous;
                var pixels=tex.GetRawTextureData();
                int bad=0,points=0,lo=765,hi=0;
                for(int i=0;i+2<pixels.Length;i+=3*199)
                {
                    int r=pixels[i],g=pixels[i+1],b=pixels[i+2];
                    if(r>221&&g<32&&b>213)bad++;
                    points++;
                    hi=Math.Max(hi,r+g+b);lo=Math.Min(lo,r+g+b);
                }
                File.WriteAllBytes(Path.Combine(dir,shot+".png"),tex.EncodeToPNG());
                if(portraitCheck && beat==Beat.Reply)
                {
                    ReviewFace(captain,dir,"Captain",tex);
                    ReviewFace(damon,dir,"Oarsman",tex);
                }
                Destroy(tex);
                Debug.Log("Ithaca TEST | "+shot+" | "+age+"s | pixel range "+lo+"-"+hi);
                if(hi-lo<48||bad>points/100)
                {
                    Debug.LogError("Ithaca FAIL | Invalid rendered frame: "+shot);
                    Application.Quit(2);yield break;
                }
                skip=3;
            }
            if(skip>0)skip--;
            else if(inDuel&&age>1.2f&&endTime<.45f)
            {
                testFrames.Add(1000*Time.unscaledDeltaTime);
                battleTime.Add(preceding);
                minimumScale=Mathf.Min(minimumScale,view.CurrentScale);
                maximumScale=Mathf.Max(maximumScale,view.CurrentScale);
            }
            else if(beat==Beat.Sail && age>1.2f)
            {
                passageFrames.Add(1000*Time.unscaledDeltaTime);
                sailTime.Add(preceding);
                waterMin=Mathf.Min(waterMin,view.CurrentScale);
                waterMax=Mathf.Max(waterMax,view.CurrentScale);
            }
            if(match.Lost)break;
            if(beat==Beat.End&&age>.55f&&taken.Contains("Combat")&&taken.Contains("Sail")&&taken.Contains("Escort")&&testFrames.Count>0)
            {
                int n=passageFrames.Count;
                battleTime.Report("Duel");
                joinTime.Report("Boarding");
                sailTime.Report("Strait");
                Debug.Log($"Ithaca TEST | Boarding {boardingFrames} samples | worst {boardingPeak:F2} ms | over25 {boardingLate}");
                if(checkHud)
                {
                    if(hudFrames<n+testFrames.Count)
                    {
                        Debug.LogError("Ithaca FAIL | Incomplete HUD rendering");
                        Application.Quit(6);yield break;
                    }
                    Debug.Log("Ithaca TEST | HUD frames "+hudFrames);
                }
                if(contactsHeard!=2 || !taken.Contains("Reply") || !taken.Contains("Rescue") || !taken.Contains("Cast"))
                {
                    Debug.LogError("Ithaca FAIL | incomplete rescue rehearsal");
                    Application.Quit(1);yield break;
                }
                if(n<1 || channel.Passed!=channel.GateCount || channel.Helps<1)
                {
                    Debug.LogError("Ithaca FAIL | incomplete reef recovery");
                    Application.Quit(1);yield break;
                }
                passageFrames.Sort();
                float sailTotal=0;
                int delayed=0;
                foreach(float ms in passageFrames){sailTotal+=ms;if(ms>25)delayed++;}
                Debug.LogFormat("Ithaca TEST | Strait {0} samples | {1:F1} FPS | p95 {2:F2} ms | p99 {3:F2} ms | worst {4:F2} ms | over25 {5} | scale {6:F1} to {7:F1}% | {8} assists",
                    n,1000*n/sailTotal,passageFrames[(int)(.95f*n)],passageFrames[(int)(.99f*n)],passageFrames[n-1],
                    delayed,waterMin*100,waterMax*100,channel.Helps);
                testFrames.Sort();
                float sum=0;
                foreach(var ms in testFrames)sum+=ms;
                Debug.LogFormat("Ithaca TEST | render scale {0:F1} to {1:F1}% | p99 {2:F2} ms | worst {3:F2} ms",
                    100*minimumScale,100*maximumScale,testFrames[(int)(.99f*testFrames.Count)],testFrames[testFrames.Count-1]);
                Debug.LogFormat("Ithaca PASS | {0} samples | {1:F1} FPS | p95 {2:F2} ms | {3} | {4} hits",
                    testFrames.Count,1000*testFrames.Count/sum,testFrames[(int)(.95f*testFrames.Count)],view.Preset,hits);
                Application.Quit(0);yield break;
            }
        }
        Debug.LogError("Ithaca FAIL | "+beat+" | "+hits+" contacts");
        Application.Quit(1);
    }

    // Optional inspection camera. The normal frame has already been saved.
    // Do not use these additional close-ups as gameplay or benchmark samples.
    void ReviewFace(Crew actor,string folder,string name,Texture2D pixels)
    {
        var head=actor.Root.GetComponent<SkinnedMeshRenderer>().bones[2];
        var camera=lens.transform;
        var origin=camera.position;
        var angle=camera.rotation;
        float fov=lens.fieldOfView;
        var old=RenderTexture.active;
        try
        {
            var focus=head.TransformPoint(new Vector3(0,.002f,.019f));
            float side=actor==captain ? 1:-1;
            camera.position=head.TransformPoint(new Vector3(.204f*side,.032f,.372f));
            camera.LookAt(focus,Vector3.up);
            lens.fieldOfView=46;
            lens.Render();
            RenderTexture.active=playbackFrame;
            pixels.ReadPixels(new Rect(0,0,pixels.width,pixels.height),0,0,false);
            File.WriteAllBytes(Path.Combine(folder,name+".png"),pixels.EncodeToPNG());
        }
        finally
        {
            RenderTexture.active=old;
            lens.fieldOfView=fov;
            camera.SetPositionAndRotation(origin,angle);
        }
    }

    // Each phase runs in a fresh Windows process with the same isolated slot.
    // The normal driver still has to fight, answer the signal and sail.
    IEnumerator CheckJourney()
    {
        var frame=new WaitForEndOfFrame();
        yield return frame;
        if(journey==null || !journey.Available || journey.Stage!=checkChapter ||
           HasJourney!=(checkChapter>0) || match.Veteran!=(checkChapter==1))
        {SaveFailure("Unexpected data on launch");yield break;}
        if(checkChapter==0)
        {
            match.Veteran=true;
            Show(Beat.Duel);
        }
        else
        {
            if(checkChapter==1)match.Veteran=false;
            ResumeJourney();
            int loadingFrames=0;
            while(loadingSail && loadingFrames<100)
            {
                loadingFrames++;
                yield return frame;
            }
            if(loadingSail){SaveFailure("Passage preparation timed out");yield break;}
            if(checkChapter>=4)Debug.Log("Ithaca SAVE | Direct sailing preparation frames "+loadingFrames);
            var expected=checkChapter==1 ? Beat.Duel : checkChapter==2 ? Beat.Beach :
                         checkChapter==3 ? Beat.Escort : Beat.Sail;
            if(beat!=expected || (checkChapter>1 && guards[0].Root.gameObject.activeSelf) ||
               (checkChapter==3 && knocks!=2) || (checkChapter>=4 && (channel.Helps!=0 || channel.Progress!=0)))
            {SaveFailure("Bad restore "+beat);yield break;}
        }
        float timeout=Time.realtimeSinceStartup+105;
        if(checkChapter==5)
        {
            // Completed slots permit replay of any chapter in either direction.
            for(int n=4;n>=1;n--)
            {
                ResetJourney();
                for(int i=4;i>n;i--)CycleJourney(-1);
                if(selectedChapter!=n){SaveFailure("Chapter cycle");yield break;}
                ResumeJourney();
                yield return frame;
                if(beat!=(n==1 ? Beat.Duel : n==2 ? Beat.Beach : n==3 ? Beat.Escort : Beat.Sail))
                {SaveFailure("Chapter replay");yield break;}
            }
            ResetJourney();CycleJourney(1);
            if(selectedChapter!=1){SaveFailure("Chapter wrapping");yield break;}
            Show(Beat.Duel);
        }
        int targetStage=Math.Min(5,checkChapter+1);
        while(journey.Stage<targetStage && beat!=Beat.End && !match.Lost &&
              Time.realtimeSinceStartup<timeout)
            yield return frame;
        yield return frame;
        if(!journey.Reload() || journey.Stage!=targetStage || journey.Veteran!=(targetStage==1))
        {SaveFailure("Checkpoint did not persist "+beat);yield break;}
        Debug.Log("Ithaca SAVE PASS | "+checkChapter+" -> "+targetStage+" | "+beat);
        Application.Quit(0);
    }
    void SaveFailure(string detail)
    {
        Debug.LogError("Ithaca SAVE FAIL | "+checkChapter+" | "+detail);
        Application.Quit(5);
    }

    // Long run without screenshots, readbacks, unbounded buffers or the
    // separate capture clock. Exercise real combat, camera and post effects.
    IEnumerator SoakDuels()
    {
        timingRun=true;
        var soakTime=new FramePeaks();
        const int rounds=10;
        var frames=new List<float>(11000);
        var wait=new WaitForEndOfFrame();
        float minScale=1,maxScale=0,total=0;
        int spikes=0;
        for(int round=0;round<rounds;round++)
        {
            nextStrike=.85f;
            Show(Beat.Duel);
            float timeout=Time.realtimeSinceStartup+50;
            int count=0;
            float elapsed=0;
            while(beat==Beat.Duel&&endTime<.5f)
            {
                yield return wait;
                if(match.Lost||Time.realtimeSinceStartup>timeout)
                {
                    Debug.LogError("Ithaca SOAK FAIL | interrupted round "+round);
                    Application.Quit(3);yield break;
                }
                if(age<1.2f)continue;
                float ms=Time.unscaledDeltaTime*1000;
                frames.Add(ms);elapsed+=ms;total+=ms;count++;
                soakTime.Add(preceding);
                if(ms>25)spikes++;
                minScale=Mathf.Min(minScale,view.CurrentScale);
                maxScale=Mathf.Max(maxScale,view.CurrentScale);
            }
            if(!match.Won||count==0)
            {
                Debug.LogError("Ithaca SOAK FAIL | incomplete round "+round);
                Application.Quit(4);yield break;
            }
            Debug.LogFormat("Ithaca ROUND {0} | {1} frames | {2:F1} FPS | scale {3:F1}%",
                round+1,count,1000*count/elapsed,100*view.CurrentScale);
        }
        if(checkHud)
        {
            if(hudFrames<frames.Count)
            {
                Debug.LogError("Ithaca SOAK FAIL | Missing overlay");
                Application.Quit(4);yield break;
            }
            Debug.Log("Ithaca TEST | HUD frames "+hudFrames);
        }
        frames.Sort();
        soakTime.Report("Soak");
        Debug.LogFormat("Ithaca SOAK PASS | {0} frames | {1:F1} FPS | p95 {2:F2} ms | p99 {3:F2} ms | peak {4:F2} ms | {5} above 25ms | scale {6:F1} to {7:F1}% | {8}",
            frames.Count,1000*frames.Count/total,frames[(int)(.95f*frames.Count)],frames[(int)(.99f*frames.Count)],
            frames[frames.Count-1],spikes,minScale*100,maxScale*100,view.Preset);
        Application.Quit(0);
    }
}
