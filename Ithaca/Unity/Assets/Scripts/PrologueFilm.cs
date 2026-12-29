using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

// Only selected by the headless playback harness. Keep the native controls,
// damage rules, camera and actor reactions exactly as in the player.
public sealed partial class Prologue
{
    bool filmingJourney;
    IEnumerator RecordJourney(string dir)
    {
        const int limit=65*60;
        int oldRate=Time.captureFramerate;
        Time.captureFramerate=60;
        int w=playbackFrame.width,h=playbackFrame.height;
        lens.aspect=(float)w/h;
        var pixels=new Texture2D(w,h,TextureFormat.RGB24,false);
        var frame=new WaitForEndOfFrame();
        var marks=new List<string>();
        int count=0;
        Beat prior=Beat.Title;
        try
        {
            yield return frame;
            filmingJourney=true;
            Show(Beat.Duel);
            blades.BeginReel(limit);
            int helps=0;
            for(int i=0;i<limit;i++)
            {
                blades.ReelFrame=i;
                yield return frame;
                if(prior!=beat)
                {
                    prior=beat;
                    marks.Add(count+" "+beat);
                }
                if(beat==Beat.Son || match.Lost)break;
                if(beat==Beat.Sail && channel.Helps>helps)
                {
                    helps=channel.Helps;
                    marks.Add(count+" Assist-"+helps);
                }
                if((i&1)==0)continue;
                var previous=RenderTexture.active;
                try
                {
                    // Only the Promise scene uses the full-screen story card.
                    // Sample the original still at the same cropped aspect.
                    if(beat==Beat.Promise)
                    {
                        float screenAspect=w/(float)h;
                        float assetAspect=rescue.width/(float)rescue.height;
                        var scale=new Vector2(Mathf.Min(1,screenAspect/assetAspect),Mathf.Min(1,assetAspect/screenAspect));
                        Graphics.Blit(rescue,playbackFrame,scale,(Vector2.one-scale)*.5f);
                    }
                    RenderTexture.active=playbackFrame;
                    pixels.ReadPixels(new Rect(0,0,w,h),0,0,false);
                }
                finally { RenderTexture.active=previous; }
                File.WriteAllBytes(Path.Combine(dir,"play-"+count.ToString("D4")+".jpg"),pixels.EncodeToJPG(95));
                count++;
            }
            int cues=blades.WriteReel(Path.Combine(dir,"play.pcm"));
            File.WriteAllLines(Path.Combine(dir,"markers.txt"),marks);
            if(beat!=Beat.Son || !match.Won || knocks!=2 || contactsHeard!=2 ||
               channel==null || channel.Progress<.999f || channel.Helps!=0 || cues<3)
            {
                Debug.LogError("Ithaca FILM FAIL | "+beat+" | "+count);
                Application.Quit(6);yield break;
            }
            Debug.Log("Ithaca FILM PASS | "+count+" frames | "+cues+" sounds | "+dir);
            Application.Quit(0);
        }
        finally
        {
            filmingJourney=false;
            Time.captureFramerate=oldRate;
            Destroy(pixels);
        }
    }
}
