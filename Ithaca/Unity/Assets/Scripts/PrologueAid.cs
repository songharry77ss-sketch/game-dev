using UnityEngine;

public sealed partial class Prologue
{
    // The final step is part of the interaction. A player can approach the
    // marker from either side without putting the sword through the survivor.
    static readonly Vector3 AidMark=new Vector3(.73f,0,12.87f);
    static readonly Vector3 CastMark=new Vector3(-3.88f,0,25.47f);
    static readonly Vector3 SailorMark=new Vector3(-2.45f,0,24.95f);
    const float TapTime=.42f;
    RescueRig rig;
    MooringCable mooring;
    Vector3 approachOrigin;
    Quaternion approachFacing;
    float aidTime,approachTime,signalTime,replyLight,cutCooldown,cutPose;
    int contactsHeard;
    int sent;
    bool spoke;

    void ReadyAid(bool board)
    {
        aidTime=replyLight=cutCooldown=cutPose=0;
        if(!board)contactsHeard=0;
        sent=0;spoke=false;signalTime=-1;
        approachOrigin=captain.Root.position;
        approachFacing=captain.Root.rotation;
        approachTime=Mathf.Clamp(Vector3.Distance(approachOrigin,board ? CastMark : AidMark)*.207f,.28f,.65f);
        BeginAidView(board);
    }

    void ApproachMark(float dt,bool board)
    {
        aidTime+=dt;
        float t=Mathf.SmoothStep(0,1,aidTime/approachTime);
        var end=board ? CastMark : AidMark;
        Vector3 here=Vector3.Lerp(approachOrigin,end,t);
        if(!board && Vector3.Angle(approachOrigin-wreck,AidMark-wreck)>67)
        {
            var radial=approachOrigin-wreck;
            var finish=AidMark-wreck;
            float a=Mathf.Atan2(radial.x,radial.z)*Mathf.Rad2Deg;
            float b=Mathf.Atan2(finish.x,finish.z)*Mathf.Rad2Deg;
            float angle=Mathf.LerpAngle(a,b,t)*Mathf.Deg2Rad;
            here=wreck+new Vector3(Mathf.Sin(angle),0,Mathf.Cos(angle))*Mathf.Lerp(radial.magnitude,finish.magnitude,t);
        }
        var face=Quaternion.Euler(0,board ? -75:18,0);
        captain.Root.SetPositionAndRotation(here,Quaternion.Slerp(approachFacing,face,t));
        if(board)
        {
            var actor=damon.Root;
            float dist=Vector3.Distance(actor.position,SailorMark);
            actor.position=Vector3.MoveTowards(actor.position,SailorMark,4.42f*dt);
            var look=(SailorMark-actor.position).sqrMagnitude>.0169f ? Quaternion.LookRotation(SailorMark-actor.position) : Quaternion.Euler(0,-83,0);
            actor.rotation=Quaternion.Slerp(actor.rotation,look,1-Mathf.Exp(-10*dt));
            damon.Pose(Mathf.Min(4.42f,dist*12),dt);
        }
    }

    void AidMotion(float dt,bool board)
    {
        Vector3 old=captain.Root.position;
        ApproachMark(dt,board);
        replyLight=Mathf.Max(0,replyLight-dt*4.8f);
        cutCooldown-=dt;
        // Buffer a fast second tap. Both visible shield contacts and both
        // sounds must survive even if input advances to the hold prompt.
        if(!board && signalTime<0 && sent<knocks && aidTime>=approachTime*.54f)
        {
            signalTime=0;spoke=false;sent++;
        }
        if(signalTime>=0)
        {
            signalTime+=dt/TapTime*(knocks==2 ? 1.28f:1f);
            if(!spoke && signalTime>=.42f)
            {
                blades.Play("parry",.38f);
                replyLight=1;spoke=true;contactsHeard++;
            }
            if(signalTime>=1)signalTime=-1;
        }
        if(signalTime<0)cutPose=Mathf.MoveTowards(cutPose,progress,dt*2.3f);
        float pull=beat==Beat.Reply ? -1 : cutPose;
        float speed=Vector3.Distance(old,captain.Root.position)/Mathf.Max(dt,.0001f);
        if(aidTime<approachTime*.52f && speed>.3f)
            captain.Pose(Mathf.Min(5.25f,speed),dt);
        else captain.AidPose(dt,signalTime,pull,board);
        if(!board)damon.TrappedPose(dt,pull);
        rig.Tick(dt,board ? 1:pull,replyLight,board);
        if(board)mooring.SetCut(cutPose);
        if(progress>=.66f && cutCooldown<=0)
        {
            blades.Play("rope",.82f);
            cutCooldown=1.5f;
        }
        AimAidView(dt,board);
        effects.Tick(dt,null,replyLight);
    }

    void StartEscort()
    {
        // A cut to the story card separates the seated and standing poses.
        // Keep the rescued man to the captain's right and face the jetty.
        rig.Tick(0,1,0,true);
        if(restoring)return;
        yaw=Mathf.Atan2(jetty.x-AidMark.x,jetty.z-AidMark.z)*Mathf.Rad2Deg;
        pitch=11.8f;
        var toward=Quaternion.Euler(0,yaw,0);
        captain.Root.SetPositionAndRotation(wreck+new Vector3(-1.18f,0,.70f),toward);
        captain.Pose(0,0);
        damon.Root.SetPositionAndRotation(wreck,toward);
        damon.Pose(0,0);
        steps=0;
        Follow(1);
        effects.Tick(0,null);
    }
}
