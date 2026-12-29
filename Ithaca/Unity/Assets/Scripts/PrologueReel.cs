using System;
using System.Collections;
using System.IO;
using UnityEngine;

public sealed partial class Prologue
{
    bool recordShield;
    int shieldAt=-1;
    // Use the same block edge, held shield and buffered Q available to a
    // player. No edits to enemy timings, HP, recovery or hit resolution.
    void ShieldControls(ref bool held,ref bool press,ref bool heavy)
    {
        bool late=false;
        foreach(var opponent in match.Enemies)
            if(opponent.ParryTiming && opponent.phase>.425f)late=true;
        press=late && match.Hero.action!="block";
        held=false; // A single tap, without holding through contact.
        heavy=shieldAt>=0 && blades.ReelFrame-shieldAt==11;
    }
    bool WantsReel()
    {
        return checkRun && Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaReel")>=0;
    }

    // WatchRun supplies a dedicated offscreen camera and LateUpdate renders
    // it. Read only every second result, leaving the 60 Hz game loop intact.
    IEnumerator RecordReel(string dir)
    {
        recordShield=Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaShield")>=0;
        int width=recordShield?1920:1280,height=recordShield?1080:720,frames=recordShield?600:300;
        int priorRate=Time.captureFramerate;
        Time.captureFramerate=60;
        if(playbackFrame.width!=width || playbackFrame.height!=height)
        {
            lens.targetTexture=null;
            playbackFrame.Release();
            playbackFrame.width=width;
            playbackFrame.height=height;
            playbackFrame.Create();
            lens.targetTexture=playbackFrame;
        }
        lens.aspect=(float)width/height;
        var pixels=new Texture2D(width,height,TextureFormat.RGB24,false);
        var frame=new WaitForEndOfFrame();
        try
        {
            // Use the same combat controller and input driver as the smoke
            // run. Give the first approach and the follow-through room.
            yield return frame;
            if(recordShield)match.Veteran=true;
            Show(Beat.Duel);
            int ticks=recordShield?frames:frames*2;
            blades.BeginReel(ticks);
            float[] rhythm={2.34f,2.75f,3.16f,4.58f,6.02f,7.42f,7.81f,8.20f};
            nextStrike=rhythm[0];
            int strikes=0;
            int parries=0,returns=0,outputFrames=0;
            var cuts=new System.Collections.Generic.List<string>();
            for(int i=0;i<ticks;i++)
            {
                blades.ReelFrame=i;
                yield return frame;
                if(recordShield)
                {
                    for(int c=0;c<match.ContactCount;c++)
                    {
                        var hit=match.Contacts[c];
                        string cue=hit.riposte?"riposte":hit.kind;
                        if(hit.kind=="parry"){parries++;shieldAt=i;}
                        if(hit.riposte)returns++;
                        var hero=lens.WorldToViewportPoint(captain.Root.position+Vector3.up);
                        var guard=lens.WorldToViewportPoint(new Vector3(hit.to.x,1,hit.to.z));
                        string mark=i+" "+cue+" "+Mathf.RoundToInt(width*hero.x)+" "+Mathf.RoundToInt(width*guard.x);
                        cuts.Add(mark);
                        Debug.Log("Ithaca SHIELD | "+mark);
                    }
                }
                if(testStrike && beat==Beat.Duel)
                {
                    strikes++;
                    nextStrike=strikes<rhythm.Length ? rhythm[strikes] : age+.39f;
                }
                if(!recordShield && (i&1)==0)continue;
                var previous=RenderTexture.active;
                try
                {
                    RenderTexture.active=playbackFrame;
                    pixels.ReadPixels(new Rect(0,0,width,height),0,0,false);
                }
                finally { RenderTexture.active=previous; }
                File.WriteAllBytes(Path.Combine(dir,"duel-"+outputFrames.ToString("D4")+".jpg"),pixels.EncodeToJPG(96));
                outputFrames++;
                if(recordShield && (match.Lost || (match.Won && endTime>1.1f)))break;
            }
            int cues=blades.WriteReel(Path.Combine(dir,"duel.pcm"));
            Debug.Log("Ithaca REEL | "+cues+" synchronized SFX | 32000 Hz stereo");
            if(recordShield)
            {
                File.WriteAllLines(Path.Combine(dir,"contacts.txt"),cuts);
                if(!match.Veteran || !match.Won || match.Hero.hp!=100 || parries!=2 || returns!=2 || cues<8)
                {
                    Debug.LogError("Ithaca SHIELD FAIL | "+parries+" parries | "+returns+" ripostes | hp "+match.Hero.hp);
                    Application.Quit(2);yield break;
                }
                Debug.Log("Ithaca SHIELD PASS | "+outputFrames+" frames | "+parries+" parries | "+returns+" ripostes | "+dir);
                Application.Quit(0);yield break;
            }
            if(hits<2 || match.Lost || cues<2)
            {
                Debug.LogError("Ithaca REEL FAIL | "+hits+" contacts");
                Application.Quit(2);
                yield break;
            }
            Debug.Log("Ithaca REEL PASS | "+frames+" frames | "+hits+" contacts | "+dir);
            Application.Quit(0);
        }
        finally
        {
            Time.captureFramerate=priorRate;
            Destroy(pixels);
        }
    }
}
