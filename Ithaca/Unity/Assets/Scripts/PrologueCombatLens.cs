using UnityEngine;

public sealed partial class Prologue
{
    // Keep the tracking rig separate from its momentary impact displacement.
    // Neither the lens offset nor a target change can feed back into movement.
    struct MeleeShot
    {
        public Vector3 position;
        public float fov, mix, range, bearing, reply, flankRoom;
        public Duel.Contact touch;
    }
    MeleeShot meleeShot;

    void FrameMelee(float active,float blend,ref Vector3 place,ref Vector3 gaze,ref float fov)
    {
        if(blend>=1)
        {
            meleeShot=new MeleeShot { position=place,fov=fov,range=2.65f };
        }
        if(!engaged)return;
        var hero=match.Hero;
        if(match.ContactCount>0 && match.Contacts[impactPriority].kind!="dodge")
            meleeShot.touch=match.Contacts[impactPriority];
        if(match.Lost)
        {
            // Both guards can be close enough to fill a shoulder shot. Rise
            // along the same flank and keep the fallen captain below the
            // retry message. Never spin between the two remaining targets.
            float lift=Mathf.SmoothStep(0,1,Mathf.InverseLerp(.06f,.76f,endTime));
            var basis=Quaternion.Euler(0,yaw-37,0);
            var focus=captain.Root.position+basis*Vector3.forward*.32f;
            var high=focus+Vector3.up*4.32f-basis*Vector3.forward*3.75f;
            place=Vector3.Lerp(meleeShot.position,high,lift);
            gaze=Vector3.Lerp(captain.Root.position+Vector3.up,focus+Vector3.up*.66f,lift);
            fov=Mathf.Lerp(meleeShot.fov,47,lift);
            return;
        }
        var touch=meleeShot.touch;
        var other=touch.from==hero?touch.to:touch.from;
        var foe=Focus();
        bool returning=touch.kind=="parry" && hero.action=="heavy" && other!=null && other.action=="hit";
        // On a kill the sim has already selected the next guard. Finish
        // reading the struck guard's reaction before handing over the shot.
        if(other!=null && (returning || impact>0 || match.Won))foe=other;

        float strength=0;
        float range=meleeShot.range;
        float bearing=0;
        if(lockOn && foe!=null)
        {
            float dx=foe.x-hero.x,dz=foe.z-hero.z;
            float gap=Mathf.Sqrt(dx*dx+dz*dz);
            float angle=Mathf.DeltaAngle(yaw,Mathf.Atan2(dx,dz)*Mathf.Rad2Deg);
            float near=Mathf.SmoothStep(1,0,Mathf.InverseLerp(2.55f,5.60f,gap));
            float front=Mathf.SmoothStep(1,0,Mathf.InverseLerp(38,82,Mathf.Abs(angle)));
            float release=Mathf.SmoothStep(1,0,Mathf.InverseLerp(.33f,.93f,closingTime));
            // A small stick adjustment on approach used to leave the
            // guard entirely behind the captain until orbit delay elapsed.
            // Move the eye to the sword side when the guard is straight
            // ahead, without rotating player input or tracking a pan away.
            float centered=Mathf.SmoothStep(1,0,Mathf.InverseLerp(10,32,Mathf.Abs(angle)));
            strength=near*front*release*(delay>0?centered:1);
            range=Mathf.Clamp(gap,1.06f,2.65f);
            bearing=delay>0?0:Mathf.Clamp(angle,-36,36);
        }
        // The caller supplies 1-exp(-12*dt). Release the lens offset gently
        // on a manual turn while yaw and pitch respond to input immediately.
        float ease=1-Mathf.Pow(1-blend,(delay>0 && strength==0 || !lockOn) ? .37f : .68f);
        meleeShot.mix=Mathf.Lerp(meleeShot.mix,strength,ease);
        meleeShot.range=Mathf.Lerp(meleeShot.range,range,ease);
        meleeShot.bearing=Mathf.Lerp(meleeShot.bearing,bearing,blend);
        bool counter=returning || (touch.riposte && impact>0);
        meleeShot.reply=shake ? Mathf.Lerp(meleeShot.reply,counter?1:0,blend) : 0;
        float weight=active*meleeShot.mix;
        if(weight<.0001f)return;

        // Stand on the sword side. As the gap closes, move farther around
        // the pair to keep the exposed blade and the two silhouettes apart.
        float span=meleeShot.range;
        float close=Mathf.SmoothStep(1,0,Mathf.InverseLerp(1.22f,2.65f,span));
        float load=shake?windup:0;
        float catchBlade=shake?Mathf.SmoothStep(0,1,parryFocus/.32f):0;
        float finish=shake&&match.Won?Mathf.SmoothStep(0,1,closingTime/.49f):0;
        float axis=yaw+meleeShot.bearing;
        // On a heavy answer, arc a little farther around the shield and
        // drop towards the edge. Hold that side through the actual contact.
        float reply=meleeShot.reply;
        float flank=31+close*16+load*3+catchBlade*4+finish*5+reply*5-groupWidth*6;
        float tilt=pitch+5.4f+groupWidth*5-load*2.4f+catchBlade*1.6f-finish*3-reply*2.7f;
        var frame=Quaternion.Euler(tilt,axis-flank,0);
        var center=captain.Root.position+Vector3.up*(1.045f-.135f*finish)
                  +Quaternion.Euler(0,axis,0)*Vector3.forward*(span*.445f);
        float radius=3.73f+(span-1.3f)*.29f+groupWidth*.68f+load*.15f-catchBlade*.09f;
        if(lens.aspect<1.4f)radius*=Mathf.Min(1.5f,1.4f/lens.aspect);

        // A second guard can be inside the player's forward cone but near
        // the edge of this oblique view. Reserve room as he comes into reach,
        // measured against the nominal 48-degree frustum, before any shake.
        float room=0;
        foreach(var guard in match.Enemies)
        {
            if(guard==foe || guard.hp<=0)continue;
            var offset=new Vector3(guard.x-hero.x,0,guard.z-hero.z);
            float danger=Mathf.SmoothStep(1,0,Mathf.InverseLerp(3.6f,5.7f,offset.magnitude));
            if(danger<=0)continue;
            var local=Quaternion.Inverse(frame)*(captain.Root.position+offset+Vector3.up-center);
            float width=Mathf.Max(.1f,(radius+local.z)*.445f*lens.aspect);
            float edge=(Mathf.Abs(local.x)+.53f)/width;
            room=Mathf.Sign(local.x)*danger*Mathf.SmoothStep(0,1,Mathf.InverseLerp(.74f,1.04f,edge));
        }
        meleeShot.flankRoom=Mathf.Lerp(meleeShot.flankRoom,room,ease);
        center+=frame*Vector3.right*(meleeShot.flankRoom*.20f);
        radius+=Mathf.Abs(meleeShot.flankRoom)*.42f;
        gaze=Vector3.Lerp(gaze,center,weight);
        place=Vector3.Lerp(place,center-frame*Vector3.forward*radius,weight);
        fov=Mathf.Lerp(fov,48.4f+groupWidth*2.6f+load*.8f-catchBlade*1.8f,weight);
    }

    void PlaceMeleeLens(Vector3 place,Vector3 gaze,float fov,float blend)
    {
        meleeShot.position=Vector3.Lerp(meleeShot.position,place,blend);
        meleeShot.fov=Mathf.Lerp(meleeShot.fov,fov,blend);
        var position=meleeShot.position;
        var rotation=Quaternion.LookRotation(gaze-position,Vector3.up);
        float zoom=meleeShot.fov;
        if(shake && impact>0)
        {
            // One contact, one damped kick. The guard catches the weight,
            // a parry lifts it, and a clean strike follows the cutting edge.
            var touch=meleeShot.touch;
            bool parry=touch.kind=="parry",block=touch.kind=="blocked";
            bool hurt=touch.to==match.Hero;
            float t=1-Mathf.Clamp01(impact/(block ? .18f : .23f));
            float kick=Mathf.Sin(t*Mathf.PI*3)*(1-t)*(1-t)*shock;
            float press=Mathf.SmoothStep(0,1,t/.19f)*Mathf.SmoothStep(1,0,(t-.19f)/.70f)*shock;
            float travel=block ? -.04f : parry ? .055f : hurt ? -.11f : touch.riposte ? .15f : .115f;
            var shift=new Vector3(attackSign*.044f*kick,(parry ? .067f : hurt ? -.041f : .027f)*kick,travel*press);
            position+=rotation*shift;
            rotation*=Quaternion.Euler((parry ? -1.28f : hurt ? .89f : .48f)*kick,
                -attackSign*.54f*kick,attackSign*(parry?-1.38f:1.04f)*kick);
            zoom-=(block ? .42f : parry ? 1.28f : hurt ? -.76f : 1.12f)*press;
        }
        lens.transform.SetPositionAndRotation(position,rotation);
        lens.fieldOfView=zoom;
    }
}
