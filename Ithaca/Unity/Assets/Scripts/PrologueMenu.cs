using UnityEngine;
using UnityEngine.InputSystem;

public sealed partial class Prologue
{
    Font roman;
    Texture2D shade;
    readonly Color menuTrim=new Color(1,.845f,.57f,.38f);
    readonly Color menuFill=new Color(.028f,.073f,.111f,.95f);
    readonly Color menuHover=new Color(.102f,.192f,.236f,.99f);
    bool shake=true;
    enum LeaveChoice { None, Title, Quit }
    LeaveChoice leaving;
    float qualityNotice;
    readonly Color ink=new Color(.055f,.096f,.14f);
    readonly Color linen=new Color(1,.977f,.9f);
    float Scale=>Mathf.Max(.01f,Mathf.Min(Screen.width/1100f,Screen.height/660f));
    Vector2 Pointer
    {
        get
        {
            var mouse=checkRun?testMouse:Mouse.current;
            if(mouse==null)return new Vector2(-1,-1);
            Vector2 p=mouse.position.ReadValue();
            return new Vector2(p.x,Screen.height-p.y)/Scale;
        }
    }
    Rect TitleButton(int n)
    {
        float x=Screen.width/Scale*.082f,y=Screen.height/Scale*.5f+80;
        switch(n)
        {
            case 0:return new Rect(x,y,194,49);
            case 1:return new Rect(x+206,y,214,49);
            case 3:return new Rect(x,y+113,420,49);
            case 4:return new Rect(x+206,y+61,102,40);
            case 5:return new Rect(x+318,y+61,102,40);
            default:return new Rect(x,y+61,194,40);
        }
    }
    Rect PauseButton(int n)
    {
        float x=Screen.width/Scale*.5f-326,y=Screen.height/Scale*.5f;
        if(n==7||n==8)return new Rect(x+(n-7)*334,y+41,318,40);
        return n<4 ? new Rect(x+(n%2)*334,y-69+(n/2)*56,318,46):
                     new Rect(x+(n-4)*222,y+162,208,49);
    }
    Rect PauseLink=>new Rect(Screen.width/Scale-185,18,153,38);
    Rect LeaveButton(bool confirm)=>new Rect(Screen.width/Scale*.5f+(confirm?8:-248),
        Screen.height/Scale*.5f+29,240,49);
    void LeaveInput(Keyboard kb,Mouse mouse,Gamepad pad)
    {
        bool click=mouse!=null&&mouse.leftButton.wasPressedThisFrame;
        bool cancel=(kb!=null&&(kb.escapeKey.wasPressedThisFrame||kb.pKey.wasPressedThisFrame))||
            (pad!=null&&(pad.buttonEast.wasPressedThisFrame||pad.startButton.wasPressedThisFrame))||
            (click&&LeaveButton(false).Contains(Pointer));
        bool confirm=(kb!=null&&kb.enterKey.wasPressedThisFrame)||
            (pad!=null&&pad.buttonSouth.wasPressedThisFrame)||(click&&LeaveButton(true).Contains(Pointer));
        if(!cancel&&!confirm)return;
        var action=leaving;
        leaving=LeaveChoice.None;
        if(cancel)return;
        if(action==LeaveChoice.Title)ResetJourney();
        else if(action==LeaveChoice.Quit)Application.Quit();
    }
    void LeavePrompt(float mid,float y)
    {
        bool quit=leaving==LeaveChoice.Quit;
        Bar(mid-300,y-117,600,226,menuFill);
        Bar(mid-112,y-117,224,2,gold);
        MenuLine(mid-275,y-95,550,46,quit?"게임을 종료할까요?":"타이틀로 돌아갈까요?",28,linen,TextAnchor.MiddleCenter);
        string note=journey!=null&&!journey.Available?"자동 저장을 사용할 수 없습니다. 이번 진행은 사라집니다.":
            HasJourney?"열린 구간은 남습니다. 이어하면 구간 처음부터 시작합니다.":
            "아직 저장된 구간이 없습니다.";
        MenuLine(mid-284,y-42,568,50,note,17,gold,TextAnchor.MiddleCenter);
        MenuKey(LeaveButton(false),"취소",true,usingPad?"B":"Esc");
        MenuKey(LeaveButton(true),quit?"게임 종료":"처음으로",false,usingPad?"A":"Enter");
    }
    void SetupMenu()
    {
        roman=Font.CreateDynamicFontFromOSFont(new[]{"Georgia","Times New Roman","Times","Arial"},84);
        shade=new Texture2D(128,1,TextureFormat.RGBA32,false){wrapMode=TextureWrapMode.Clamp};
        for(int i=0;i<128;i++)shade.SetPixel(i,0,new Color(.009f,.04f,.082f,Mathf.SmoothStep(.91f,0,i/127f)));
        shade.Apply(false,true);
    }
    void MenuClick()
    {
        if(paused)
        {
            var p=Pointer;
            if(PauseButton(0).Contains(p))view.Cycle();
            if(PauseButton(1).Contains(p)){muted=!muted;blades.Mute(checkRun||muted);}
            if(PauseButton(2).Contains(p)){toggle=!toggle;toggled=false;progress=0;}
            if(PauseButton(3).Contains(p))slow=!slow;
            if(PauseButton(4).Contains(p)){paused=false;CursorMode();}
            if(PauseButton(5).Contains(p))leaving=LeaveChoice.Title;
            if(PauseButton(6).Contains(p))leaving=LeaveChoice.Quit;
            if(PauseButton(7).Contains(p))shake=!shake;
            if(PauseButton(8).Contains(p))view.report=!view.report;
            return;
        }
        if(PauseLink.Contains(Pointer)){paused=true;CursorMode();return;}
        if(Unlocked>1 && TitleButton(4).Contains(Pointer)){CycleJourney(-1);return;}
        if(Unlocked>1 && TitleButton(5).Contains(Pointer)){CycleJourney(1);return;}
        if(HasJourney && TitleButton(3).Contains(Pointer)){ResumeJourney();return;}
        if(TitleButton(0).Contains(Pointer))Show(Beat.Memory);
        if(TitleButton(1).Contains(Pointer))Show(Beat.Duel);
        if(TitleButton(2).Contains(Pointer))match.Veteran=!match.Veteran;
    }
    // Measure one line in logical coordinates. Font fallback can change
    // Korean glyph widths independently of the current display scale.
    void MenuLine(float x,float y,float width,float height,string text,int size,Color color,
                  TextAnchor align=TextAnchor.MiddleLeft)
    {
        Label(x,y,width,height,text,size,color,align);
    }
    float CapWidth(string hint)
    {
        if(hint=="좌클릭"||hint=="우클릭"||hint=="마우스")return 56;
        return hint.Length==1?28:hint.Length==2?36:hint.Length==3?43:hint.Length==4?57:70;
    }
    void KeyCap(float x,float middle,string hint,bool main=false)
    {
        float width=CapWidth(hint);
        float edge=Mathf.Max(0,1/Scale-1);
        Bar(x-edge,middle-13-edge,width+edge*2,26+edge*2,main?new Color(.1f,.13f,.15f,.64f):menuTrim);
        Bar(x+1,middle-12,width-2,24,main?ink:new Color(.018f,.045f,.069f));
        MenuLine(x+2,middle-14,width-4,27,hint,14,main?linen:gold,TextAnchor.MiddleCenter);
    }
    void MenuSurface(Rect r,bool main)
    {
        bool hot=!usingPad&&r.Contains(Pointer);
        float edge=Mathf.Max(1,1/Scale);
        Bar(r.x-edge,r.y-edge,r.width+edge*2,r.height+edge*2,hot?linen:menuTrim);
        Bar(r.x,r.y,r.width,r.height,main?(hot?linen:gold):(hot?menuHover:menuFill));
        if(hot&&!main)Bar(r.x,r.y,3,r.height,gold);
    }
    void MenuKey(Rect r,string text,bool main=false,string hint=null)
    {
        MenuSurface(r,main);
        Color color=main?ink:linen;
        if(hint==null)
        {
            MenuLine(r.x+6,r.y-1,r.width-12,r.height,text,16,color,TextAnchor.MiddleCenter);
            return;
        }
        float pad=r.width<130?11:17;
        float cap=r.xMax-pad-CapWidth(hint);
        MenuLine(r.x+pad,r.y-1,cap-r.x-pad-7,r.height,text,r.height>43?17:16,color);
        KeyCap(cap,r.center.y,hint,main);
    }
    void JourneyButton()
    {
        Rect r=TitleButton(3);
        MenuSurface(r,false);
        Bar(r.x,r.y,3,r.height,gold);
        MenuLine(r.x+17,r.y-1,78,r.height,"이어하기",17,linen);
        Bar(r.x+104,r.y+13,1,23,menuTrim);
        MenuLine(r.x+122,r.y-1,142,r.height,JourneyLabel,16,gold);
        if(Unlocked>1)
            MenuLine(r.x+266,r.y-1,93,r.height,usingPad?"십자키로 선택":"방향키로 선택",13,linen,TextAnchor.MiddleRight);
        KeyCap(r.xMax-45,r.center.y,usingPad?"B":"G");
    }
    void TitleScreen(float w,float h)
    {
        Picture(shade,0,0,w*.76f,h);
        float x=w*.082f,y=h*.5f;
        Label(x+3,y-194,450,35,"R  E  T  U  R  N     T  O",17,gold,TextAnchor.MiddleLeft,roman);
        Label(x-1,y-177,540,124,"ITHACA",91,linen,TextAnchor.MiddleLeft,roman);
        MenuLine(x+2,y-65,219,43,"이 타 카 로 의    귀 환",21,gold);
        Bar(x+219,y-43,201,1,menuTrim);
        Bar(x+219,y-44,18,3,gold);
        MenuLine(x+1,y+32,78,34,"프롤로그",16,gold);
        Bar(x+83,y+41,1,16,menuTrim);
        MenuLine(x+102,y+31,280,34,"마지막 승선자",18,linen);
        MenuKey(TitleButton(0),"여정 시작",true,usingPad?"A":"Enter");
        MenuKey(TitleButton(1),"전투 바로 시작",false,usingPad?"Y":"B");
        MenuKey(TitleButton(2),match.Veteran?"난도    숙련":"난도    일반",false,usingPad?"X":"V");
        if(HasJourney)JourneyButton();
        if(Unlocked>1)
        {
            MenuKey(TitleButton(4),"이전",false,"←");
            MenuKey(TitleButton(5),"다음",false,"→");
        }
        float note=y+(HasJourney?254:207);
        Bar(x,note+9,3,17,gold);
        MenuLine(x+15,note,405,34,match.Veteran?"숙련   ·   강공격으로 적의 방패를 무너뜨리세요.":"일반   ·   처음 플레이하실 때 추천합니다.",16,linen);
    }
    void ControlHint(float x,float middle,float width,string hint,string label)
    {
        float gap=CapWidth(hint)+10;
        KeyCap(x,middle,hint);
        MenuLine(x+gap,middle-16,width-gap,31,label,16,linen);
    }
    void SettingRow(Rect r,string hint,string label,string value)
    {
        MenuSurface(r,false);
        KeyCap(r.x+14,r.center.y,hint);
        float left=r.x+27+CapWidth(hint);
        MenuLine(left,r.y-1,r.xMax-left-126,r.height,label,16,linen);
        MenuLine(r.xMax-123,r.y-1,107,r.height,value,16,gold,TextAnchor.MiddleRight);
    }
    void PauseRule(float x,float middle,string label)
    {
        Bar(x,middle,257,1,menuTrim);
        Bar(x+395,middle,257,1,menuTrim);
        MenuLine(x+257,middle-14,138,28,label,15,gold,TextAnchor.MiddleCenter);
    }
    void PauseScreen(float w,float h)
    {
        float mid=w*.5f,y=h*.5f,x=mid-326;
        Bar(0,0,w,h,new Color(.005f,.023f,.044f,.78f));
        if(leaving!=LeaveChoice.None){LeavePrompt(mid,y);return;}
        Bar(mid-368,y-288,736,543,new Color(.013f,.045f,.077f,.99f));
        Bar(mid-368,y-288,736,1,menuTrim);
        Bar(mid-368,y+254,736,1,menuTrim);
        MenuLine(mid-105,y-279,210,50,"일시 정지",32,linen,TextAnchor.MiddleCenter);

        PauseRule(x,y-219,"플레이 중 조작");
        ControlHint(x,y-189,151,usingPad?"LS":"WASD","이동");
        ControlHint(x+155,y-189,172,usingPad?"LS 누름":"Shift","달리기");
        ControlHint(x+332,y-189,146,usingPad?"RS":"마우스","시점");
        ControlHint(x+483,y-189,169,usingPad?"RS 누름":"Tab","대상 고정");
        ControlHint(x,y-155,151,usingPad?"X":"좌클릭","연속 검격");
        ControlHint(x+155,y-155,172,usingPad?"Y":"Q","강공격");
        ControlHint(x+332,y-155,146,usingPad?"LB":"우클릭","방어");
        ControlHint(x+483,y-155,169,usingPad?"B":"Space","회피");
        ControlHint(x,y-121,325,usingPad?"A":"E","신호 두 번 · 밧줄 자르기");
        ControlHint(x+332,y-121,305,usingPad?"LS":"A / D","배 조종");

        PauseRule(x,y-91,"정지 중 설정");
        SettingRow(PauseButton(0),usingPad?"십자키 ←":"F2","화질",view.Preset);
        SettingRow(PauseButton(1),usingPad?"십자키 →":"M","효과음",muted?"끔":"켬");
        SettingRow(PauseButton(2),usingPad?"X":"T","밧줄 자르기",toggle?"한 번 누르기":"길게 누르기");
        SettingRow(PauseButton(3),usingPad?"Y":"F","항해 속도",slow?"50%":"100%");
        SettingRow(PauseButton(7),usingPad?"RS 누름":"C","카메라 진동",shake?"켬":"끔");
        SettingRow(PauseButton(8),usingPad?"LS 누름":"F3","성능 표시",view.report?"켬":"끔");
        Bar(x,y+94,652,1,menuTrim);
        MenuLine(x,y+111,652,31,"적의 칼이 닿기 직전에 방어하면 쳐낼 수 있습니다.",16,gold,TextAnchor.MiddleCenter);
        MenuKey(PauseButton(4),"계속",true,usingPad?"START":"Esc");
        MenuKey(PauseButton(5),"처음으로",false,usingPad?"B":"R");
        MenuKey(PauseButton(6),"게임 종료",false,usingPad?"십자키 ↓":"↓");
    }
}
