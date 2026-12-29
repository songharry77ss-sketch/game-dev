using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;

public sealed partial class Prologue : MonoBehaviour
{
    enum Beat { Title, Memory, Missing, Duel, Beach, Reply, Rescue, Promise, Escort, Cast, Sail, Son, Father, End }
    Beat beat;
    readonly Vector3 wreck=new Vector3(1.5f,0,14), jetty=new Vector3(-3,0,25);
    readonly Dictionary<int,Material> colors=new Dictionary<int,Material>();
    Transform shore,sea;
    Crew captain,damon;
    Camera lens;
    Texture2D coastal,rescue,sunrise;
    Font ui;
    ChannelRun channel;
    ChannelRun Passage=>channel??(channel=new ChannelRun(sea,captain.Root.GetComponent<SkinnedMeshRenderer>().sharedMaterial));
    bool paused,toggle,toggled,slow,usingPad;
    int knocks;
    float progress,age;
    const float Reach=2.15f;
    readonly Color gold=new Color(1,.846f,.57f);
    static readonly Color panels=new Color(.012f,.044f,.076f,.89f);

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        if(SceneManager.GetActiveScene().name=="Prologue" && !FindAnyObjectByType<Prologue>())
            new GameObject("Ithaca").AddComponent<Prologue>();
    }

    Transform Group(string label)
    {
        var node=new GameObject(label).transform;
        node.SetParent(transform,false);
        return node;
    }

    void Start()
    {
        InitPlaybackTest();
        OpenJourney();
        lens=Group("Main Camera").gameObject.AddComponent<Camera>();
        lens.tag="MainCamera";
        lens.gameObject.AddComponent<AudioListener>();
        lens.clearFlags=CameraClearFlags.SolidColor;
        lens.backgroundColor=new Color32(131,148,164,255);
        lens.nearClipPlane=.07f;
        lens.farClipPlane=155;
        lens.fieldOfView=55;
        ui=Font.CreateDynamicFontFromOSFont(new[]{"Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR","Arial"},26);
        SetupMenu();
        coastal=Resources.Load<Texture2D>("Stills/Shore");
        rescue=Resources.Load<Texture2D>("Stills/Wreck");
        sunrise=Resources.Load<Texture2D>("Stills/Voyage");
        shore=Group("Trojan shore");
        BeachStage.Build(shore);
        rig=new RescueRig(shore);
        mooring=new MooringCable(shore);
        captain=new Crew(shore,true,colors);
        damon=new Crew(shore,false,colors);
        SetupDuel();
        sea=Group("Aegean passage");
        var key=Group("Sea sunlight").gameObject.AddComponent<Light>();
        key.transform.SetParent(sea,false);
        key.type=LightType.Directional;
        key.transform.rotation=Quaternion.Euler(31,-57,0);
        key.color=new Color(.94f,.955f,1);
        key.intensity=1.51f;
        ResetJourney();
        if(checkRun){muted=true;blades.Mute(true);StartCoroutine(WatchRun());}
    }

    void ResetJourney()
    {
        loadingSail=false;paused=false;leaving=LeaveChoice.None;knocks=0;
        rig.Tick(0,-1,0,false);
        mooring.SetCut(0);
        channel?.Reset();
        ResetDuel();
        captain.Root.SetPositionAndRotation(Vector3.zero,Quaternion.identity);
        damon.Root.SetPositionAndRotation(wreck,Quaternion.Euler(0,180,0));
        captain.Pose(0,0);
        damon.Pose(0,0,true);
        Follow(1);
        Show(Beat.Title);
    }

    void Show(Beat next)
    {
        beat=next;age=progress=0;toggled=false;
        shore.gameObject.SetActive(next==Beat.Duel || next==Beat.Beach || next==Beat.Reply || next==Beat.Rescue || next==Beat.Escort || next==Beat.Cast);
        sea.gameObject.SetActive(next==Beat.Sail);
        view.SetWorldVisible(lens,shore.gameObject.activeSelf||sea.gameObject.activeSelf);
        if(next==Beat.Duel)ResetDuel();
        if(next==Beat.Reply || next==Beat.Cast)ReadyAid(next==Beat.Cast);
        if(next==Beat.Escort)StartEscort();
        if(next==Beat.Beach)
        {
            // Transfer the combat camera's actual angle. Walk eases the
            // remaining distance instead of snapping back to the beach axis.
            pitch=Mathf.Min(48,pitch+6.1f);
            steps=0;
        }
        CursorMode();
        if(next==Beat.Sail)
        {
            Passage.Tick(0,0,lens,shake);
        }
        Remember(next);
    }

    Vector3 target => beat==Beat.Escort||beat==Beat.Cast ? jetty:wreck;
    float distance => Vector3.Distance(captain.Root.position,target);
    void Follow(float blend)
    {
        Orbit(blend,false);
    }

    void Walk(Vector2 move,float dt,bool run)
    {
        var p=captain.Root.position;
        var dir=Relative(move);
        p+=new Vector3(dir.x,0,dir.y)*(dt*(run?5.25f:3.78f));
        p.x=Mathf.Clamp(p.x,-4,4);
        p.z=Mathf.Clamp(p.z,-1,26);
        float speed=(p-captain.Root.position).magnitude/Mathf.Max(.0001f,dt);
        captain.Root.position=p;
        if(dir.sqrMagnitude>.001f)
        {
            var facing=Quaternion.LookRotation(new Vector3(dir.x,0,dir.y));
            captain.Root.rotation=Quaternion.Slerp(captain.Root.rotation,facing,1-Mathf.Exp(-14*dt));
        }
        captain.Pose(speed,dt);
        if(speed>.35f)
        {
            steps+=speed*dt;
            if(steps>1.1f){steps-=1.1f;blades.Play("step",.41f);effects.Footfall(speed);}
        }
        if(beat==Beat.Escort)
        {
            var follow=new Vector3(Mathf.Min(p.x+1.18f,3.92f),0,p.z-.70f);
            var offset=follow-damon.Root.position;
            float pace=Mathf.Min(offset.magnitude*4,run?5.48f:3.95f);
            damon.Root.position=Vector3.MoveTowards(damon.Root.position,follow,pace*dt);
            if(pace>.18f) damon.Root.rotation=Quaternion.LookRotation(offset);
            damon.Pose(pace,dt);
        }
        Follow(1-Mathf.Exp(-9*dt));
        effects.Tick(dt,null);
    }

    // Choose prompts before dispatch. A menu hotkey, stick click or a guard
    // can be the player's first input, even without any movement.
    void SelectPrompts(Keyboard kb,Mouse mouse,Gamepad pad)
    {
        if(pad==null){usingPad=false;return;}
        if(pad.buttonSouth.wasPressedThisFrame || pad.buttonEast.wasPressedThisFrame ||
           pad.buttonWest.wasPressedThisFrame || pad.buttonNorth.wasPressedThisFrame ||
           pad.leftShoulder.wasPressedThisFrame || pad.startButton.wasPressedThisFrame ||
           pad.leftStickButton.wasPressedThisFrame || pad.rightStickButton.wasPressedThisFrame ||
           pad.dpad.left.wasPressedThisFrame || pad.dpad.right.wasPressedThisFrame || pad.dpad.down.wasPressedThisFrame)
        {usingPad=true;return;}
        if((kb!=null && kb.anyKey.isPressed) ||
           (mouse!=null && (mouse.leftButton.wasPressedThisFrame || mouse.rightButton.wasPressedThisFrame)))
        {usingPad=false;return;}
        if(pad.leftStick.ReadValue().sqrMagnitude>.02f || pad.rightStick.ReadValue().sqrMagnitude>.02f)
            usingPad=true;
        else if(mouse!=null && mouse.delta.ReadValue().sqrMagnitude>6f && !pad.leftShoulder.isPressed)
            usingPad=false;
    }

    void Update()
    {
        if(timingRun)BeginFrameSample();
        if(controlRun && testKeys!=null)InputSystem.Update();
        if(loadingSail)
        {
            // Spend at most a few milliseconds between mesh groups. An
            // individual group must complete before the next budget check.
            double until=Time.realtimeSinceStartupAsDouble+.003;
            do { ResumeJourney(); }
            while(loadingSail && Time.realtimeSinceStartupAsDouble<until);
            return;
        }
        var kb=checkRun?testKeys:Keyboard.current;
        var pad=checkRun?testPad:Gamepad.current;
        var mouse=checkRun?testMouse:Mouse.current;
        SelectPrompts(kb,mouse,pad);
        if(paused&&leaving!=LeaveChoice.None){LeaveInput(kb,mouse,pad);return;}
        // A JPEG readback or the fixed-step input replay is not a measure
        // of GPU load. Leave live play, soak and timed HUD runs adaptive.
        if(!checkRun || Time.captureFramerate==0)
            view.Sample(!paused && (shore.gameObject.activeSelf||beat==Beat.Sail));
        if((kb!=null && kb.f2Key.wasPressedThisFrame)||(paused && pad!=null && pad.dpad.left.wasPressedThisFrame))
        {view.Cycle();qualityNotice=2.5f;}
        qualityNotice=Mathf.Max(0,qualityNotice-Time.unscaledDeltaTime);
        saveNoticeTime=Mathf.Max(0,saveNoticeTime-Time.unscaledDeltaTime);
        if((kb!=null && kb.f3Key.wasPressedThisFrame)||(paused && pad!=null && pad.leftStickButton.wasPressedThisFrame))
            view.report=!view.report;
        if((kb!=null && kb.mKey.wasPressedThisFrame)||(paused && pad!=null && pad.dpad.right.wasPressedThisFrame))
        {muted=!muted;blades.Mute(checkRun||muted);}
        bool click=mouse!=null&&mouse.leftButton.wasPressedThisFrame;
        if(click && (paused || beat==Beat.Title || (!OrbitInput && PauseLink.Contains(Pointer)))){MenuClick();return;}
        bool keyboardAction=kb!=null&&(kb.enterKey.wasPressedThisFrame||kb.spaceKey.wasPressedThisFrame||kb.eKey.wasPressedThisFrame);
        bool padAction=pad!=null&&pad.buttonSouth.wasPressedThisFrame;
        bool go=keyboardAction||padAction||click;
        bool use=(kb!=null&&(kb.enterKey.isPressed||kb.spaceKey.isPressed||kb.eKey.isPressed)) ||
                 (pad!=null&&pad.buttonSouth.isPressed)||(mouse!=null&&mouse.leftButton.isPressed);
        var v=Vector2.zero;
        if(kb!=null)
        {
            if(kb.wKey.isPressed||kb.upArrowKey.isPressed)v.y++;
            if(kb.sKey.isPressed||kb.downArrowKey.isPressed)v.y--;
            if(kb.dKey.isPressed||kb.rightArrowKey.isPressed)v.x++;
            if(kb.aKey.isPressed||kb.leftArrowKey.isPressed)v.x--;
        }
        if(pad!=null)
        {
            Vector2 stick=pad.leftStick.ReadValue();
            if(stick.magnitude>.14f)v=stick;
        }
        if((kb!=null&&(kb.escapeKey.wasPressedThisFrame||kb.pKey.wasPressedThisFrame))||(pad!=null&&pad.startButton.wasPressedThisFrame))
        {
            paused=!paused;CursorMode();return;
        }
        if(paused)
        {
            if((kb!=null&&kb.cKey.wasPressedThisFrame)||(pad!=null&&pad.rightStickButton.wasPressedThisFrame))shake=!shake;
            if((kb!=null&&kb.rKey.wasPressedThisFrame)||(pad!=null&&pad.buttonEast.wasPressedThisFrame))leaving=LeaveChoice.Title;
            else if((kb!=null&&kb.downArrowKey.wasPressedThisFrame)||(pad!=null&&pad.dpad.down.wasPressedThisFrame))leaving=LeaveChoice.Quit;
            else if((kb!=null&&kb.tKey.wasPressedThisFrame)||(pad!=null&&pad.buttonWest.wasPressedThisFrame))
            {toggle=!toggle;toggled=false;progress=0;}
            else if((kb!=null&&kb.fKey.wasPressedThisFrame)||(pad!=null&&pad.buttonNorth.wasPressedThisFrame))slow=!slow;
            return;
        }

        float dt=Mathf.Min(Time.deltaTime,.06f);
        if(checkRun&&!controlRun)DriveTest(ref v,ref go,ref use);
        age+=dt;
        if((beat==Beat.Title||beat==Beat.Memory||beat==Beat.Missing||beat==Beat.Promise)&&age>.075f)
            Passage.Prepare();
        switch(beat)
        {
            case Beat.Title:
                if(HasJourney && JourneyInput(kb,pad))return;
                if((kb!=null&&kb.vKey.wasPressedThisFrame)||(pad!=null&&pad.buttonWest.wasPressedThisFrame))
                {match.Veteran=!match.Veteran;return;}
                if((kb!=null && kb.bKey.wasPressedThisFrame)||(pad!=null&&pad.buttonNorth.wasPressedThisFrame))Show(Beat.Duel);
                else if(go)Show(Beat.Memory);
                break;
            case Beat.Duel:
                PlayDuel(v,dt,kb,mouse,pad,go);
                break;
            case Beat.Beach:
            case Beat.Escort:
                if(beat==Beat.Beach)
                {
                    rig.Tick(dt,-1,0,false);
                    damon.TrappedPose(dt,-1);
                }
                Look(dt,mouse,pad);
                Walk(v,dt,(kb!=null && kb.leftShiftKey.isPressed)||(pad!=null && pad.leftStickButton.isPressed));
                if(distance<Reach && (beat==Beat.Beach||Vector3.Distance(damon.Root.position,jetty)<3.5f))
                {
                    Show(beat==Beat.Beach?Beat.Reply:Beat.Cast);
                }
                break;
            case Beat.Reply:
                if(go)knocks++;
                AidMotion(dt,false);
                if(knocks==2)Show(Beat.Rescue);
                break;
            case Beat.Rescue:
            case Beat.Cast:
                if(toggle&&go)toggled=!toggled;
                progress=Mathf.Clamp01(progress+dt*((toggle?toggled:use) ? .8f : -2.3f));
                AidMotion(dt,beat==Beat.Cast);
                if(progress>=1)
                {
                    if(beat==Beat.Rescue)
                    {
                        rig.Tick(0,1,0,true);
                        Show(Beat.Promise);
                    }
                    else Show(Beat.Sail);
                }
                break;
            case Beat.Sail:
                int cycle=channel.OarCycle, impacts=channel.Helps;
                bool arrived=channel.Tick(dt*(slow ? .5f : 1),Mathf.Clamp(v.x,-1,1),lens,shake);
                if(channel.Helps!=impacts)blades.Play("reef");
                else if(channel.OarCycle!=cycle)blades.Play("oar",.72f+.18f*Mathf.Abs(v.x));
                if(arrived)Show(Beat.Son);
                break;
            case Beat.End:
                if(go)ResetJourney();
                break;
            default:
                if(go)Show((Beat)((int)beat+1));
                break;
        }
    }

    void OnApplicationFocus(bool focused)
    {
        if(!focused&&!checkRun)
        {
            if(loadingSail){loadingSail=false;return;}
            if(beat!=Beat.Title){paused=true;leaving=LeaveChoice.None;CursorMode();}
        }
    }

    // Text components keep their measured geometry. Reuse each caption until
    // the displayed value actually changes, including while the menu is open.
    int shownGate=-1,shownHelps=-1,shownDistance=-1,shownDirection=-1;
    int waypointTurn;
    string gateLabel,helpLabel,finalLine,waypointLabel;
    void UpdateProgressText()
    {
        if(shownGate!=channel.Passed)
        {
            shownGate=channel.Passed;
            gateLabel="암초 통과    "+shownGate+" / "+channel.GateCount;
        }
        if(shownHelps!=channel.Helps)
        {
            shownHelps=channel.Helps;
            helpLabel="도움  "+shownHelps+"회";
            finalLine="다몬 생환    ·    "+(shownHelps==0?"일곱 물길 무사 통과":"암초에서 받은 도움 "+shownHelps+"회")+"    ·    다음 장  거인의 섬";
        }
    }

    void DrawStoryHud()
    {
        float scale=Scale;
        float w=Screen.width/scale,h=Screen.height/scale;
        string title="마지막 승선자",line="",command=usingPad?"[ A / × ]  계속":"[ Enter ]  계속";
        string hold=usingPad ? (toggle?"[ A / × ]  한 번 눌러 자르기":"[ A / × ]  길게 눌러 자르기") :
                              (toggle?"[ E ]  한 번 눌러 자르기":"[ E ]  길게 눌러 자르기");
        Texture2D picture=null;
        switch(beat)
        {
            case Beat.Title:picture=coastal;break;
            case Beat.Memory:picture=coastal;title="트로이 해안";line="내가 이타카를 떠날 때 아들은 걸음마도 떼지 못했다. 열 해가 흘렀다.";break;
            case Beat.Missing:picture=coastal;line="에우리로코스    “잠깐, 맨 앞에 노가 하나 남았잖아. 다몬은 어디 있지?”";break;
            case Beat.Beach:line="다몬의 방패가 반짝입니다. 해변을 따라 이동하세요.";command=usingPad?"[ 왼쪽 스틱 ]  이동":"[ W A S D ]  이동";break;
            case Beat.Reply:
                line="두 번. 우리 배에서 쓰는 신호다. 살아 있다는 뜻이지.";
                command=usingPad ? (knocks==0?"[ A / × ]  방패를 두 번 쳐서 응답하기     0 / 2":"[ A / × ]  한 번 더 쳐서 응답하기     1 / 2") :
                                   (knocks==0?"[ E ]  방패를 두 번 쳐서 응답하기     0 / 2":"[ E ]  한 번 더 쳐서 응답하기     1 / 2");
                break;
            case Beat.Rescue:line="다몬    “이 줄부터 끊어 주세요! 돛대가 다리를 짓눌러요.”";command=hold;break;
            case Beat.Promise:picture=rescue;line="다몬    “제 노는 아직 있습니까? 집에 갈 때는 제가 첫 노를 젓기로 했잖아요.”";break;
            case Beat.Escort:line="다몬과 함께 왼쪽 해안의 배로 돌아가세요.";command=usingPad?"[ 왼쪽 스틱 ]  승선 지점으로 이동":"[ W A S D ]  승선 지점으로 이동";break;
            case Beat.Cast:line="다몬, 맨 앞자리는 네 거다. 배를 묶은 밧줄을 끊자.";command=hold;break;
            case Beat.Sail:
                UpdateProgressText();
                title="첫 항해";line=channel.Caption;
                command=usingPad?"[ 왼쪽 스틱 ]  조타     ·     손을 떼면 직진":"[ A / D ]  조타     ·     손을 떼면 직진";
                break;
            // Keep the final steering line readable beyond the last 0.34s.
            case Beat.Son:picture=sunrise;title=channel.Caption;line="다몬    “아드님이 선장님을 알아볼까요?”";break;
            case Beat.Father:picture=sunrise;line="오디세우스    “글쎄. 내가 그 애를 알아볼지가 더 걱정이구나.”";break;
            case Beat.End:
                UpdateProgressText();
                picture=sunrise;title="프롤로그 완료";line=finalLine;
                command=usingPad?"[ A / × ]  처음으로":"[ E ]  처음으로";break;
        }
        if(picture!=null)Picture(picture,0,0,w,h,true);
        if(loadingSail)
        {
            Bar(0,h-88,w,88,panels);
            Label(0,h-80,w,64,"첫 항해를 준비하고 있습니다",22,gold);
            return;
        }
        if(beat==Beat.Title)TitleScreen(w,h);
        else if(beat==Beat.Duel)BattleHUD(w,h,scale);
        else
        {
            if(beat==Beat.Sail)
            {
                bool steer=channel.PilotGate<channel.GateCount;
                Bar(32,24,247,steer?128:65,panels);
                Label(47,25,124,41,gateLabel,16,Color.white,TextAnchor.MiddleLeft);
                Label(171,25,92,41,helpLabel,15,gold,TextAnchor.MiddleRight);
                for(int i=0;i<channel.GateCount;i++)
                {
                    bool passed=i<channel.Passed;
                    Color tint=channel.Assisted(i) ? warningColor : passed ? gold : new Color(.32f,.39f,.42f);
                    Bar(48+31*i,68,27,5,tint);
                    if(i==channel.Passed)Bar(48+31*i,64,27,2,Color.white);
                }
                if(steer)
                {
                    float guide=155+107*channel.Target;
                    float mark=155+107*channel.Track;
                    float radius=107*channel.Margin;
                    Bar(48,99,214,3,new Color(.48f,.56f,.61f));
                    Bar(guide-radius,95,radius*2,11,gold);
                    Bar(mark-4,88,8,25,panelDark);
                    Bar(mark-2,90,4,21,Color.white);
                    string cue=channel.Recovering ? "다몬이 키를 잡았습니다" :
                               channel.Aligned ? "손을 떼고 직진" : "흰 선을 금색 구간 안으로";
                    Label(36,112,239,34,cue,15,channel.Aligned?gold:Color.white);
                }
            }
            if(beat==Beat.Beach||beat==Beat.Escort)
            {
                var mark=target+Vector3.up*1.9f;
                var pixel=lens.WorldToScreenPoint(mark);
                float x=Mathf.Clamp(pixel.x/scale,102,w-102),y=Mathf.Clamp(h-pixel.y/scale-46,90,h-210);
                // The perspective projection flips x behind the lens. Resolve
                // the shorter turn in world space, retaining the last side
                // within a few centimetres of the exact opposite direction.
                if(pixel.z<=0)
                {
                    float side=Vector3.Dot(mark-lens.transform.position,lens.transform.right);
                    if(Mathf.Abs(side)>.23f||waypointTurn==0)waypointTurn=side<0?-1:1;
                }
                else waypointTurn=pixel.x<0?-1:pixel.x>Screen.width?1:0;
                if(waypointTurn!=0){x=waypointTurn<0?110:w-110;y=h*.48f;}
                if(saveNoticeTime>0&&x>w-400)y=Mathf.Max(y,149);
                Bar(x-85,y,170,41,panels);
                int meters=Mathf.CeilToInt(distance),direction=(pixel.z<=0?2:0)+(beat==Beat.Beach?0:1);
                if(shownDistance!=meters||shownDirection!=direction)
                {
                    shownDistance=meters;shownDirection=direction;
                    waypointLabel=(pixel.z<=0?"뒤쪽  ":"")+(beat==Beat.Beach?"다몬":"승선")+"  "+meters+" m";
                }
                if(waypointTurn!=0)
                {
                    float edge=x+waypointTurn*70;
                    Bar(edge-6,y+14,12,3,gold,waypointTurn*45);
                    Bar(edge-6,y+23,12,3,gold,-waypointTurn*45);
                    Label(x-72-waypointTurn*9,y,144,41,waypointLabel,18,gold);
                }
                else Label(x-85,y,170,41,waypointLabel,18,gold);
                if(beat==Beat.Beach&&age%3.2f%.55f<.22f&&age%3.2f<1.1f)Bar(x-18,y+44,36,5,gold);
            }
            if(beat==Beat.Reply || beat==Beat.Rescue || beat==Beat.Cast)
            {
                // Keep the hands, the fallen shield and the rope clear.
                Bar(w*.5f-344,19,688,51,panels);
                Label(w*.5f-339,19,678,51,line,21,linen);
                float span=beat==Beat.Reply ? 434:328;
                Bar(32,h-97,span,63,panels);
                Label(36,h-96,span-8,53,command,19,gold);
                Bar(32,h-40,span,6,new Color(.25f,.31f,.35f,.95f));
                if(beat==Beat.Reply)
                {
                    for(int i=0;i<2;i++)
                        Bar(32+i*(span+4)*.5f,h-40,(span-4)*.5f,6,i<knocks ? gold:panelDark);
                }
                else Bar(32,h-40,span*progress,6,gold);
            }
            else if(beat==Beat.Beach || beat==Beat.Escort || beat==Beat.Sail)
            {
                float half=beat==Beat.Sail ? 345:312;
                Bar(w*.5f-half,h-92,half*2,84,panels);
                Label(w*.5f-half,h-91,half*2,45,line,21,linen);
                Label(w*.5f-half,h-53,half*2,39,command,17,gold);
                if(beat==Beat.Sail)Bar(w*.5f-half,h-12,half*2*channel.Progress,4,gold);
            }
            else
            {
                Bar(0,h-155,w,155,panels);
                Label(0,h-148,w,33,title,17,gold);
                Label(30,h-113,w-60,55,line,24,Color.white);
                Label(0,h-60,w,50,command,19,gold);
            }
        }
        if(!paused)
        {
            if(saveNoticeTime>0)
            {
                Bar(w-317,105,287,34,panels);
                Label(w-313,105,279,34,saveNotice,14,gold);
            }
            if(OrbitInput)
                Label(w-235,18,200,38,usingPad?"[ START ]   설정":"[ Esc / P ]   설정",16,linen,TextAnchor.MiddleRight);
            else MenuKey(PauseLink,"설정",false,usingPad?"START":"Esc");
            if(view!=null&&(view.report||qualityNotice>0))
                Label(w-500,61,470,31,qualityNotice>0?"화질    "+view.Preset:view.Counter,16,Color.white,TextAnchor.MiddleRight);
        }
        else PauseScreen(w,h);
    }
}
