using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;

// Local-only, opt-in Windows route. Queue hardware state structs into temporary
// Unity devices. Never drive a desktop, an actual controller or a player's save.
public sealed partial class Prologue
{
    bool controlRun;
    Keyboard testKeys;
    Gamepad testPad;
    Mouse testMouse;
    int hudFrames,controlAssertions,controlShots;
    string controlDir;

    IEnumerator VerifyControls(string dir)
    {
        int rate=Time.captureFramerate;
        Time.captureFramerate=60;
        // Keep event delivery deterministic in the hidden test player only.
        // Do not replace the player's runtime settings object. Changing it
        // can destroy a transient default instance before it is restored.
        var options=InputSystem.settings;
        var oldUpdate=options.updateMode;
        var oldFocus=options.backgroundBehavior;
        options.updateMode=InputSettings.UpdateMode.ProcessEventsManually;
        options.backgroundBehavior=InputSettings.BackgroundBehavior.IgnoreFocus;
        controlDir=dir;
        IEnumerator route=ControlRoute();
        bool ok=false;
        try
        {
            while(true)
            {
                try
                {
                    if(!route.MoveNext()){ok=true;break;}
                }
                catch(Exception error)
                {
                    Debug.LogError("Ithaca INPUT FAIL | "+error);
                    break;
                }
                yield return route.Current;
            }
        }
        finally
        {
            if(testKeys!=null)InputSystem.RemoveDevice(testKeys);
            if(testPad!=null)InputSystem.RemoveDevice(testPad);
            if(testMouse!=null)InputSystem.RemoveDevice(testMouse);
            testKeys=null;testPad=null;testMouse=null;
            options.updateMode=oldUpdate;
            options.backgroundBehavior=oldFocus;
            Time.captureFramerate=rate;
        }
        if(ok)Debug.Log("Ithaca INPUT PASS | "+controlAssertions+" checks | "+controlShots+" captures | "+hudFrames+" HUD frames | "+dir);
        Application.Quit(ok?0:7);
    }

    void ExpectInput(bool result,string note)
    {
        if(!result)throw new InvalidOperationException(note+" | "+beat+" t="+age+" | pad "+usingPad+" | "+match.Hero.action+" | "+match.Hero.hp);
        controlAssertions++;
    }

    void CaptureHud(string name)
    {
        var prev=RenderTexture.active;
        var pixels=new Texture2D(Screen.width,Screen.height,TextureFormat.RGB24,false);
        try
        {
            RenderTexture.active=proofFrame;
            pixels.ReadPixels(new Rect(0,0,pixels.width,pixels.height),0,0,false);
            File.WriteAllBytes(Path.Combine(controlDir,name+".png"),pixels.EncodeToPNG());
            var data=pixels.GetRawTextureData();
            int lo=765,hi=0;
            for(int i=0;i+2<data.Length;i+=3*61)
            {
                int sum=data[i]+data[i+1]+data[i+2];
                lo=Math.Min(lo,sum);hi=Math.Max(hi,sum);
            }
            Debug.Log("Ithaca HUD | "+name+" | "+hudFrames+" paints | "+lo+".."+hi);
            if(hi-lo>90 && hudFrames>0)controlShots++;
        }
        finally {RenderTexture.active=prev;Destroy(pixels);}
    }

    readonly WaitForEndOfFrame controlFrame=new WaitForEndOfFrame();
    WaitForEndOfFrame SendControls(Key key=Key.None,GamepadButton? button=null,Vector2 stick=default,
        MouseButton? click=null,Vector2? pointer=null,Vector2 look=default)
    {
        var keyboard=key==Key.None?default:new KeyboardState(key);
        var pad=new GamepadState {leftStick=stick,rightStick=look};
        if(button.HasValue)pad=pad.WithButton(button.Value);
        Vector2 position=pointer.HasValue? new Vector2(pointer.Value.x*Scale,Screen.height-pointer.Value.y*Scale):new Vector2(3,3);
        var mouse=new MouseState {position=position};
        if(click.HasValue)mouse=mouse.WithButton(click.Value);
        InputSystem.QueueStateEvent(testKeys,keyboard);
        InputSystem.QueueStateEvent(testPad,pad);
        InputSystem.QueueStateEvent(testMouse,mouse);
        return controlFrame;
    }

    IEnumerator ControlRoute()
    {
        journey=new JourneySlot(Path.Combine(controlDir,"slot"));
        testKeys=InputSystem.AddDevice<Keyboard>();
        testPad=InputSystem.AddDevice<Gamepad>();
        testMouse=InputSystem.AddDevice<Mouse>();
        yield return controlFrame;
        yield return SendControls();
        ExpectInput(beat==Beat.Title && !HasJourney && !match.Veteran,"Fresh start");
        CaptureHud("Title");
        yield return SendControls(click:MouseButton.Left,pointer:TitleButton(2).center);
        ExpectInput(match.Veteran&&!usingPad,"Mouse difficulty | "+Pointer+" expected "+TitleButton(2).center+
            " | enabled "+testMouse.enabled+" | pressed "+testMouse.leftButton.isPressed+" | edge "+testMouse.leftButton.wasPressedThisFrame);
        yield return SendControls(button:GamepadButton.West);
        ExpectInput(!match.Veteran&&usingPad,"Pad difficulty");
        yield return SendControls(Key.Enter);
        ExpectInput(beat==Beat.Memory&&!usingPad,"Story start");
        CaptureHud("Memory");
        yield return SendControls(button:GamepadButton.South);
        ExpectInput(beat==Beat.Missing&&usingPad,"Pad story");
        yield return SendControls(Key.E);
        ExpectInput(beat==Beat.Duel&&!engaged&&!usingPad&&Unlocked==1,"Keyboard story");
        yield return SendControls();
        CaptureHud("Arrival");
        yield return SendControls(button:GamepadButton.RightStick);
        ExpectInput(!lockOn&&usingPad,"Pad lock toggle");
        yield return SendControls(Key.Tab);
        ExpectInput(lockOn&&!usingPad,"Keyboard lock toggle");
        yield return SendControls(look:Vector2.right);
        ExpectInput(usingPad&&yaw>0,"Right stick");
        // Walk into range, then tap the mouse precisely three times at
        // 100 ms intervals. Check a pad cancel after the final retry.
        for(int walk=0;walk<96;walk++)
        {
            yield return SendControls(Key.W);
            var foe=match.Enemies[0];
            float dx=foe.x-match.Hero.x,dz=foe.z-match.Hero.z;
            if(dx*dx+dz*dz<=2.63f*2.63f)break;
        }
        ExpectInput(engaged && match.Hero.hp==100 && !learnedChain,"Approach");
        CaptureHud("Reach");
        int strokes=0;
        for(int f=0;f<105 && !learnedChain;f++)
        {
            if(f==0||f==6||f==12)yield return SendControls(click:MouseButton.Left);
            else yield return SendControls();
            if(f==0)ExpectInput(!usingPad && match.Hero.action=="light","Mouse attack");
            if(f==12)
            {
                ExpectInput(match.BufferedLights==2 && match.Hero.combo==1,"Two stored strokes");
                CaptureHud("Chain");
            }
            for(int j=0;j<match.ContactCount;j++)
            {
                var hit=match.Contacts[j];
                if(hit.kind=="hit" && hit.from==match.Hero && hit.to==match.Enemies[0])
                {
                    strokes++;
                    ExpectInput(match.Hero.combo==strokes,"Chain contact "+strokes);
                    if(strokes==2)CaptureHud("Reverse");
                }
            }
        }
        ExpectInput(learnedChain && strokes==3 && match.Enemies[0].hp==0 && match.Hero.hp==100,"Three clean hits");
        Debug.Log("Ithaca INPUT | Light chain 3/3 | 100 ms apart");
        CaptureHud("Finisher");
        yield return SendControls(button:GamepadButton.Start);
        ExpectInput(paused&&usingPad,"Pause by Start");
        float before=age;
        CaptureHud("PadMenu");
        yield return SendControls(button:GamepadButton.West);
        ExpectInput(toggle,"Pad one tap");
        yield return SendControls(button:GamepadButton.North);
        ExpectInput(slow,"Pad slow");
        yield return SendControls(button:GamepadButton.LeftStick);
        ExpectInput(view.report,"Pad FPS");
        yield return SendControls(button:GamepadButton.RightStick);
        ExpectInput(!shake,"Pad shake");
        yield return SendControls(button:GamepadButton.DpadRight);
        ExpectInput(!muted,"Pad audio");
        string preset=view.Preset;
        yield return SendControls(button:GamepadButton.DpadLeft);
        ExpectInput(preset!=view.Preset,"Pad quality");
        yield return SendControls(Key.F2);
        ExpectInput(!usingPad && Application.targetFrameRate==30,"Keyboard quality");
        yield return SendControls();
        yield return SendControls(Key.F2);
        ExpectInput(view.Preset==preset && Application.targetFrameRate==60,"Balanced again");
        yield return SendControls(Key.F3);
        ExpectInput(!view.report,"Keyboard FPS");
        yield return SendControls(Key.F);
        ExpectInput(!slow,"Keyboard slow");
        yield return SendControls(Key.C);
        ExpectInput(shake,"Keyboard shake");
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(1).center);
        ExpectInput(muted&&!usingPad && age==before,"Mouse sound, pause freezes gameplay");
        CaptureHud("KeysMenu");
        yield return SendControls();
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(7).center);
        ExpectInput(!shake,"Mouse shake");
        yield return SendControls(Key.C);
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(8).center);
        ExpectInput(view.report&&shake,"Mouse performance");
        yield return SendControls(Key.F3);
        yield return SendControls(button:GamepadButton.East);
        ExpectInput(paused&&leaving==LeaveChoice.Title&&usingPad&&age==before,"Confirm before returning");
        CaptureHud("Leave");
        yield return SendControls();
        yield return SendControls(button:GamepadButton.East);
        ExpectInput(paused&&leaving==LeaveChoice.None&&age==before,"Pad cancel keeps progress");
        yield return SendControls(button:GamepadButton.DpadDown);
        ExpectInput(paused&&leaving==LeaveChoice.Quit&&usingPad,"Try quit by pad");
        yield return SendControls(Key.Escape);
        ExpectInput(paused&&leaving==LeaveChoice.None&&age==before,"Cancel quit");
        yield return SendControls(button:GamepadButton.East);
        yield return SendControls(button:GamepadButton.South);
        ExpectInput(!paused&&usingPad&&beat==Beat.Title&&HasJourney,"Pad return");
        CaptureHud("Continue");
        yield return SendControls(Key.G);
        ExpectInput(beat==Beat.Duel&&!usingPad&&!engaged,"Resume chapter");
        yield return SendControls(Key.Space);
        ExpectInput(match.Hero.action=="dodge","Keyboard dodge");
        yield return SendControls(Key.Escape);
        ExpectInput(paused,"Esc pause");
        yield return SendControls(Key.R);
        ExpectInput(paused&&leaving==LeaveChoice.Title,"Keyboard confirm prompt");
        yield return SendControls(Key.Enter);
        ExpectInput(!paused&&beat==Beat.Title,"Keyboard return");
        yield return SendControls(Key.V);
        yield return SendControls(button:GamepadButton.North);
        ExpectInput(beat==Beat.Duel&&!engaged&&usingPad&&match.Veteran,"Veteran direct combat");
        yield return SendControls();
        CaptureHud("Veteran");
        int parries=0,counters=0,wait=-1;
        for(int i=0;i<650 && beat==Beat.Duel;i++)
        {
            bool danger=false;
            foreach(var e in match.Enemies)if(e.ParryTiming && e.phase>.425f)danger=true;
            bool guard=danger&&match.Hero.action!="block";
            if(guard && parries==0)CaptureHud("Guard");
            bool approach=age>.28f && age<.96f;
            bool strike=wait==0;
            if(wait>=0)wait--;
            GamepadButton? pad=null;
            if(guard && parries==0)pad=GamepadButton.LeftShoulder;
            if(strike && parries==1)pad=GamepadButton.North;
            yield return SendControls(strike&&parries==2?Key.Q:Key.None,pad,approach?Vector2.up:Vector2.zero,
                guard&&parries==1?MouseButton.Right:(MouseButton?)null);
            if(beat!=Beat.Duel)break;
            for(int k=0;k<match.ContactCount;k++)
            {
                var hit=match.Contacts[k];
                if(hit.kind=="parry")
                {
                    ExpectInput(usingPad==(parries==0),"Guard prompts");
                    parries++;wait=10;
                    Debug.Log("Ithaca INPUT | Parry "+parries+" frame "+i);
                }
                if(hit.riposte)
                {
                    ExpectInput(usingPad==(counters==0),"Riposte prompts");
                    counters++;
                    Debug.Log("Ithaca INPUT | Riposte "+counters+" frame "+i);
                }
            }
            if(wait==4)CaptureHud(parries==1?"PadParry":"MouseParry");
            if(counters==2 && match.Won && endTime>.10f && endTime<.119f)CaptureHud("Finish");
        }
        ExpectInput(beat==Beat.Beach && match.Hero.hp==100 && parries==2 && counters==2 && Unlocked==2,"Two counters, no damage");
        for(int i=0;i<900 && beat!=Beat.Sail;i++)
        {
            if(beat==Beat.Beach || beat==Beat.Escort)
            {
                if(age==0)CaptureHud(beat==Beat.Beach?"Beach":"Escort");
                Vector3 path=Quaternion.Euler(0,-yaw,0)*(target-captain.Root.position);
                yield return SendControls(stick:new Vector2(path.x,path.z).normalized);
            }
            else if(beat==Beat.Reply)
            {
                yield return SendControls(Key.E);
                ExpectInput(knocks==1,"Keyboard signal");
                CaptureHud("OneKnock");
                yield return SendControls();
                yield return SendControls(button:GamepadButton.South);
                ExpectInput(beat==Beat.Rescue && knocks==2 && toggle,"Pad signal");
            }
            else if(beat==Beat.Rescue || beat==Beat.Cast)
            {
                if(age==0)yield return SendControls(Key.E);
                else yield return SendControls();
                if(progress>.46f && progress<.475f)CaptureHud(beat==Beat.Rescue?"Rescue":"Cast");
            }
            else if(beat==Beat.Promise)yield return SendControls(Key.Enter);
            else throw new InvalidOperationException("Unexpected route "+beat);
        }
        ExpectInput(beat==Beat.Sail && Unlocked==4,"Rescue and cast off");
        bool helmCheck=Array.IndexOf(Environment.GetCommandLineArgs(),"-ithacaHelm")>=0;
        if(helmCheck)
        {
            for(int i=0;i<12;i++)yield return SendControls();
            ExpectInput(channel.Progress==0 && channel.PilotGate==0 && channel.Target<0,"Wait for steering");
            CaptureHud("Departure");
        }
        for(int i=0;i<92;i++)yield return SendControls(stick:Vector2.left*.32f);
        ExpectInput(channel.Progress>.04f&&usingPad,"Steer with stick");
        CaptureHud("Sail");
        if(helmCheck)
        {
            // Follow only the same course marks available to the player.
            // Alternate controller and keyboard, with no scripted rudder
            // correction and no access to the recorded marketing course.
            int changes=0;
            bool straight=false;
            bool lastReef=false;
            for(int tick=0;tick<1850 && beat==Beat.Sail && channel.Passed<channel.GateCount;tick++)
            {
                int gate=channel.PilotGate;
                float delta=channel.Target-channel.Track;
                if(gate>=channel.GateCount || channel.Aligned)
                {
                    if(!straight && gate<channel.GateCount)
                    {
                        ExpectInput(gate==changes,"Course marks in order");
                        changes++;
                    }
                    straight=true;
                    yield return SendControls();
                }
                else
                {
                    straight=false;
                    if((gate&2)==0)yield return SendControls(stick:delta<0?Vector2.left:Vector2.right);
                    else yield return SendControls(delta<0?Key.A:Key.D);
                }
                if(tick==203)
                {
                    float held=channel.Progress;
                    yield return SendControls(Key.P);
                    yield return SendControls(Key.C);
                    yield return SendControls();
                    ExpectInput(paused && !shake && held==channel.Progress,"Pause between gates");
                    yield return SendControls(Key.Escape);
                    ExpectInput(!paused,"Resume between gates");
                }
                if(tick==216)CaptureHud("Turn");
                if(tick==1281)CaptureHud("Sixth");
                if(!lastReef && channel.PilotGate==7 && channel.Passed==6)
                {
                    lastReef=true;
                    ExpectInput(channel.Caption.Contains("마지막 물길"),"Hold course before stern clears");
                    CaptureHud("LastReef");
                }
            }
            ExpectInput(beat==Beat.Sail && changes==7 && channel.Passed==7 && channel.Helps==0,"Clear seven gates");
            yield return SendControls();
            CaptureHud("Clear");
            ExpectInput(lastReef && channel.Caption.Contains("큰바다"),"Open sea after seven gates");
            for(int i=0;i<35 && beat==Beat.Sail;i++)yield return SendControls();
            ExpectInput(beat==Beat.Son && channel.Caption.Contains("큰바다"),"Keep departure line on screen");
            CaptureHud("OpenSea");
            yield return SendControls(Key.E);
            ExpectInput(beat==Beat.Father,"Read the reply");
            yield return SendControls(button:GamepadButton.South);
            ExpectInput(beat==Beat.End && journey.Stage==5,"Save the completed prologue");
            CaptureHud("Home");
            Debug.Log("Ithaca INPUT | Helm 7/7 | no assists | both devices");
        }
        yield return SendControls(Key.P);
        yield return SendControls(Key.R);
        yield return SendControls(Key.Enter);
        yield return SendControls(button:GamepadButton.DpadLeft);
        ExpectInput(beat==Beat.Title && selectedChapter==3 && usingPad,"Pad chapter select");
        yield return SendControls();
        CaptureHud("Chapters");
        yield return SendControls(button:GamepadButton.East);
        ExpectInput(beat==Beat.Escort&&!paused,"Pad resume chapter three");
        // Turn away from the jetty, then reacquire it using the same stick.
        for(int i=0;i<64;i++)yield return SendControls(look:Vector2.right);
        for(int i=0;i<6;i++)yield return SendControls();
        ExpectInput(waypointTurn<0 && lens.WorldToScreenPoint(target+Vector3.up*1.9f).z<0,"Jetty behind on the left");
        CaptureHud("TurnBack");
        for(int i=0;i<64;i++)yield return SendControls(look:Vector2.left);
        for(int i=0;i<6;i++)yield return SendControls();
        ExpectInput(waypointTurn==0 && beat==Beat.Escort,"Face the jetty again");
        yield return SendControls(Key.Escape);
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(4).center);
        ExpectInput(!paused&&beat==Beat.Escort&&!usingPad,"Mouse resume");
        yield return SendControls(Key.P);
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(6).center);
        ExpectInput(paused&&leaving==LeaveChoice.Quit,"Mouse quit prompt");
        yield return SendControls();
        yield return SendControls(click:MouseButton.Left,pointer:LeaveButton(false).center);
        ExpectInput(paused&&leaving==LeaveChoice.None&&beat==Beat.Escort,"Mouse cancel quit");
        yield return SendControls();
        yield return SendControls(click:MouseButton.Left,pointer:PauseButton(5).center);
        yield return SendControls();
        yield return SendControls(click:MouseButton.Left,pointer:LeaveButton(true).center);
        ExpectInput(beat==Beat.Title&&!paused,"Mouse confirm title");
        yield return SendControls(Key.B);
        ExpectInput(beat==Beat.Duel && !engaged,"Combat shortcut");
        yield return SendControls(Key.J);
        ExpectInput(match.Hero.action=="light","Keyboard attack");
        for(int i=0;i<1450 && !match.Lost;i++)yield return SendControls();
        ExpectInput(match.Lost,"Defeat");
        yield return SendControls(Key.R);
        ExpectInput(match.Lost,"Early retry rejected");
        for(int i=0;i<52;i++)yield return SendControls();
        CaptureHud("Defeat");
        yield return SendControls(Key.R);
        ExpectInput(!match.Lost&&!engaged&&match.Hero.hp==100&&Unlocked==4,"Retry with progress");
        yield return SendControls(button:GamepadButton.West);
        yield return SendControls();
        yield return SendControls(button:GamepadButton.West);
        yield return SendControls();
        yield return SendControls(button:GamepadButton.West);
        ExpectInput(match.BufferedLights==2 && usingPad,"Pad queued strokes");
        yield return SendControls(button:GamepadButton.LeftShoulder);
        ExpectInput(match.BufferedLights==0,"Pad cancels stored strokes");
        ExpectInput(controlShots>=14,"Missing UI captures");
    }
}
