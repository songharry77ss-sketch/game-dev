using System;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;

public sealed partial class Prologue
{
    JourneySlot journey;
    int selectedChapter;
    string saveNotice;
    float saveNoticeTime;
    bool restoring,loadingSail;
    int checkChapter=-1;
    static readonly string[] Chapters={"","해변 전투","다몬 구출","배로 호위","첫 항해","여정 완료"};
    int Unlocked => journey==null ? 0 : Mathf.Min(journey.Stage,4);
    bool HasJourney => Unlocked>0;
    int labelStage=-1,labelMax=-1;
    string stageLabel;
    string JourneyLabel
    {
        get
        {
            int max=Unlocked;
            if(labelStage!=selectedChapter||labelMax!=max)
            {
                labelStage=selectedChapter;labelMax=max;
                stageLabel=selectedChapter+" / "+max+"     "+Chapters[selectedChapter];
            }
            return stageLabel;
        }
    }

    void OpenJourney()
    {
        if(checkRun)
        {
            // Normal smoke, soak and film runs do not read or write the
            // player's profile. The restart test uses a unique temporary slot.
            string[] args=Environment.GetCommandLineArgs();
            int i=Array.IndexOf(args,"-ithacaJourney");
            if(i<0)return;
            if(i+2>=args.Length || !Guid.TryParseExact(args[i+1],"N",out var id) ||
               !int.TryParse(args[i+2],out checkChapter) || checkChapter<0 || checkChapter>5)
            {
                Debug.LogError("Ithaca SAVE FAIL | Invalid test arguments");
                Application.Quit(5);
                return;
            }
            journey=new JourneySlot(Path.Combine(Path.GetTempPath(),"Ithaca-resume-"+id.ToString("N")));
        }
        else journey=new JourneySlot(Path.Combine(Application.persistentDataPath,"Prologue"));
        selectedChapter=Unlocked;
        if(HasJourney)match.Veteran=journey.Veteran;
        if(!journey.Available)SaveMessage("자동 저장을 사용할 수 없습니다");
    }

    void SaveMessage(string message)
    {
        saveNotice=message;
        saveNoticeTime=2.6f;
    }

    void Remember(Beat scene)
    {
        if(journey==null || restoring)return;
        if(scene==Beat.Title)
        {
            selectedChapter=Unlocked;
            if(journey.Available)saveNoticeTime=0;
            return;
        }
        int stage=scene==Beat.Duel ? 1 : scene==Beat.Beach ? 2 : scene==Beat.Escort ? 3 :
                  scene==Beat.Sail ? 4 : scene==Beat.End ? 5 : 0;
        if(stage==0 || stage<journey.Stage ||
           stage==journey.Stage && match.Veteran==journey.Veteran)return;
        if(journey.Advance(stage,match.Veteran))
        {
            selectedChapter=Unlocked;
            SaveMessage("자동 저장    ·    "+Chapters[journey.Stage]);
        }
        else SaveMessage("저장 실패    ·    게임은 계속됩니다");
    }

    void CycleJourney(int delta)
    {
        if(!HasJourney)return;
        selectedChapter=1+(selectedChapter-1+delta+Unlocked)%Unlocked;
    }

    bool JourneyInput(Keyboard kb, Gamepad pad)
    {
        if(kb!=null && (kb.leftArrowKey.wasPressedThisFrame || kb.rightArrowKey.wasPressedThisFrame || kb.gKey.wasPressedThisFrame))
        {
            usingPad=false;
            if(kb.gKey.wasPressedThisFrame)ResumeJourney();
            else CycleJourney(kb.leftArrowKey.wasPressedThisFrame ? -1 : 1);
            return true;
        }
        if(pad!=null && (pad.dpad.left.wasPressedThisFrame || pad.dpad.right.wasPressedThisFrame || pad.buttonEast.wasPressedThisFrame))
        {
            usingPad=true;
            if(pad.buttonEast.wasPressedThisFrame)ResumeJourney();
            else CycleJourney(pad.dpad.left.wasPressedThisFrame ? -1 : 1);
            return true;
        }
        return false;
    }

    void ResumeJourney()
    {
        if(!HasJourney || beat!=Beat.Title)return;
        int chapter=Mathf.Clamp(selectedChapter,1,Unlocked);
        // A player can choose G before the title has had time to assemble
        // the ship. Keep the title visible, accepting this command only once.
        if(chapter==4 && !Passage.Prepare()){loadingSail=true;return;}
        loadingSail=false;
        restoring=true;
        try
        {
            ResetJourney();
            saveNoticeTime=0;
            if(chapter==1){Show(Beat.Duel);return;}
            foreach(var guard in guards)guard.Root.gameObject.SetActive(false);
            if(chapter==4){Show(Beat.Sail);return;}
            bool aboard=chapter==3;
            var start=aboard ? wreck+new Vector3(-1.18f,0,.70f) : new Vector3(.28f,0,6.9f);
            yaw=aboard ? -17 : 6;
            pitch=aboard ? 13 : 6.9f;
            captain.Root.SetPositionAndRotation(start,Quaternion.Euler(0,yaw,0));
            captain.lowReady=0;
            captain.Pose(0,0);
            if(aboard)
            {
                knocks=2;
                damon.Root.rotation=Quaternion.Euler(0,yaw,0);
                damon.Pose(0,0);
            }
            Show(aboard ? Beat.Escort : Beat.Beach);
            Follow(1);
            effects.Tick(0,null);
        }
        finally{restoring=false;}
    }
}
