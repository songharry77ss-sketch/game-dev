using UnityEngine;

public sealed partial class Crew
{
    // Project the hilt onto the intersection of a sword-length sphere
    // around the shield and the arm's reach. Resolve after the crossfade:
    // a successful parry replaces the thrust with a stagger on that tick.
    void CatchThrust(string action,float phase)
    {
        bool beaten=disarmed && impactPower>0 && action=="hit";
        bool raised=guardTarget.lastAction=="block" || guardTarget.lastAction=="parry";
        if(!raised || (!beaten && action!="enemy"))return;
        if(!beaten && guardTarget.Root.InverseTransformPoint(Root.position).z<=0)return;
        float latch=beaten ? 1-Ease(.033f,.12f,impactAge) :
            Pulse(phase,.367f,.533f,.554f,.686f);
        if(latch<=0)return;
        var shield=guardTarget.rig[Upper+2];
        var inv=Quaternion.Inverse(Root.rotation);
        var pivot=Root.InverseTransformPoint(rig[Chest].position);
        var torso=inv*rig[Chest].rotation;
        var shoulder=pivot+torso*rig[Upper+3].localPosition;
        var forearm=rig[Upper+5];
        var grip=Root.InverseTransformPoint(forearm.position);
        var edge=inv*forearm.rotation;
        float slide=beaten ? Ease(.013f,.108f,impactAge) : 0;
        var offset=V(-.08f-.157f*slide,.055f+.083f*slide,.143f-.041f*slide);
        var spot=Root.InverseTransformPoint(shield.position+shield.rotation*offset);
        var radius=shoulder-spot;
        float d=radius.magnitude;
        if(d<.39f)
        {
            // When the bodies close, slide onto the curved outer disk.
            // At the boss the blade can be longer than arm plus clearance.
            var normal=inv*(shield.rotation*Vector3.forward);
            var outward=Vector3.ProjectOnPlane(spot-shoulder,normal);
            if(outward.sqrMagnitude<.001f)outward=inv*(shield.rotation*V(-1,.3f,0));
            float slip=(1-Ease(.16f,.39f,d))*(1-slide);
            spot+=slip*(outward.normalized*.209f-normal*.039f);
            radius=shoulder-spot;
            d=radius.magnitude;
        }
        if(d<.025f || d>1.88f)return;
        var toward=radius.normalized;
        // Keep the point on the bronze while bending the elbow outboard.
        // Just before release the deflected blade glances up the curved rim.
        var aim=V(.69f+.18f*slide,-.095f+(highThrust?.22f:0)+.21f*slide,-.89f);
        var plane=Vector3.ProjectOnPlane(aim,toward);
        if(plane.sqrMagnitude<.0001f)plane=Vector3.ProjectOnPlane(Vector3.up,toward);
        const float sword=.95f;
        float bend=Mathf.Lerp(.599f,.646f,Ease(1.34f,1.59f,d));
        float tangent=(d*d+sword*sword-bend*bend)/(2*d);
        float along=Mathf.Clamp(tangent,.13f,sword);
        var back=toward*along+plane.normalized*Mathf.Sqrt(Mathf.Max(0,sword*sword-along*along));
        var hilt=spot+back;
        var aligned=Quaternion.LookRotation(spot-hilt,Vector3.up)*Q(0,0,-21-33*slide);
        var elbow=Root.InverseTransformPoint(rig[Upper+4].position)-shoulder;
        var pole=Mix(elbow*3.2f,V(1,-.87f,-.65f),latch);
        Reach(Upper+3,torso,Mix(grip,hilt,latch)-pivot,pole,Quaternion.Slerp(edge,aligned,latch));
    }

    // A second knock can be requested while the first is still rebounding.
    // Keep a short transition in hand space, ending before the next contact.
    float previousKnock=-1,pickupKnock;
    bool repeatKnock;
    Vector3 lastShield,lastFace,lastGrip,lastBlade;
    Vector3 pickupShield,pickupFace,pickupGrip,pickupBlade;

    // All placements are in the captain's local frame. The caller moves Root.
    // The pommel strikes at signal .42 and the cutting edge crosses at cut .78.
    public void AidPose(float dt,float signal,float cut,bool boarding)
    {
        dt=Mathf.Max(0,dt);
        TrackHeading(dt,false);
        breath+=dt;
        float air=S(3.17f*breath)+.26f*S(6.34f*breath-.71f);
        float lag=S(3.17f*breath-.72f);
        bool knocking=signal>=0;
        float q=knocking?Mathf.Clamp01(signal):0;
        float p=knocking?0:Mathf.Clamp01(cut);
        if(!knocking || previousKnock<0 || dt==0)repeatKnock=false;
        else if(q<previousKnock)
        {
            repeatKnock=true;
            pickupKnock=previousKnock;
            pickupShield=lastShield;pickupFace=lastFace;
            pickupGrip=lastGrip;pickupBlade=lastBlade;
        }
        float carry=repeatKnock?1-Ease(0,.24f,q):0;
        float raise=Pulse(q,0,.30f,.58f,1);
        float recoil=Pulse(q,.42f,.488f,.51f,.72f);
        float brace=Pulse(q,.19f,.42f,.45f,.81f);
        if(carry>0)
        {
            raise=Mathf.Lerp(raise,Pulse(pickupKnock,0,.30f,.58f,1),carry);
            recoil=Mathf.Lerp(recoil,Pulse(pickupKnock,.42f,.488f,.51f,.72f),carry);
            brace=Mathf.Lerp(brace,Pulse(pickupKnock,.19f,.42f,.45f,.81f),carry);
        }
        float crouch=Ease(.055f,.535f,p);
        float coil=Pulse(p,.19f,.44f,.465f,.69f);
        float press=Pulse(p,.51f,.721f,.78f,.944f);
        float release=Ease(.838f,1,p);
        float leftStep=Ease(.012f,.204f,p);
        float rearStep=Ease(.175f,.4f,p);
        float forward=.048f*crouch+.022f*press-.026f*release-.024f*recoil;
        float sway=-.026f*raise+.051f*crouch+.009f*press-.015f*release;
        // Plant the right greave before applying pressure. The higher jetty
        // line is reached by opening the arm, not by lifting the knee.
        float h=Mathf.Lerp(.903f+.007f*air-.032f*brace,boarding?.532f:.528f,crouch)
            +.027f*release;
        float yaw=9*raise-8*brace-6*crouch+9*coil-2*press;
        var hips=Q(2*crouch,yaw,2*raise-4*crouch);
        for(int i=0;i<2;i++)
        {
            int side=i*2-1;
            bool front=i==0;
            float step=front?leftStep:rearStep;
            float roll=front?0:(boarding?31:47)*rearStep;
            float angle=roll*.017453293f;
            float heel=.213f*S(angle)+.087f*C(angle)-.012f*step;
            var foot=V(side*(.128f+step*(front?.07f:.132f)),
                       heel+.074f*S(step*Mathf.PI),
                       front?.036f+.331f*step:-.036f-.336f*step);
            footTargets[i]=foot;
            soleRotations[i]=Q(roll,side*(9+step*(front?3:11)),0);
            var socket=hips*rig[Thigh+i*3].localPosition;
            float x=foot.x-sway-socket.x,z=foot.z-forward-socket.z;
            float limit=foot.y-socket.y+Mathf.Sqrt(Mathf.Max(0,.826f*.826f-x*x-z*z));
            if(h>limit)h=limit;
        }
        var rootHip=V(sway,h,forward);
        rig[Pelvis].localPosition=rootHip;
        rig[Pelvis].localRotation=hips;
        for(int i=0;i<2;i++)
        {
            var bend=i==0?V(-.34f,0,1):V(.31f,-.48f*crouch,1);
            Reach(Thigh+i*3,hips,footTargets[i]-rootHip,bend,soleRotations[i]);
        }

        float tilt=5+1.12f*air+6*brace-4*recoil+9*crouch+4*press-5*coil-3*release;
        var spine=Q(tilt,10*raise-19*brace+14*coil+8*press,2*lag+4*brace-2*crouch);
        rig[Chest].localRotation=spine;
        var torso=hips*spine;
        var pivot=rootHip+hips*rig[Chest].localPosition;
        rig[Head].localRotation=Q(6-1.2f*lag+5*raise-5*recoil+8*crouch-2*press,
            -yaw-7*raise+12*crouch-8*coil+2*S(1.48f*breath),-4*raise+5*crouch);

        var left=pivot+V(-.411f,.013f+.01f*lag,.318f);
        var face=V(-.88f,.03f,1);
        var right=pivot+V(.378f,-.151f+.016f*lag,.132f);
        var blade=V(.42f,-.41f+.03f*lag,1);
        float rollAngle=0;
        if(knocking)
        {
            // The lip of the shield is .378 m from the grip axis. Meet its
            // bronze edge with the rounded end of the hilt, not the blade.
            left=Mix(left,V(-.268f,1.196f,.431f)+V(-.05f,-.027f,-.048f)*recoil,raise);
            face=Mix(face,V(-.17f-.14f*recoil,.036f+.1f*recoil,1),raise);
            var rim=left+Quaternion.LookRotation(face,Vector3.up)*V(.377f,.016f,.039f);
            var strike=V(.718f,.655f,-.24f).normalized;
            var hit=rim+strike*.189f;
            var swing=V(.493f,1.463f,.271f);
            float lift=Pulse(q,0,.247f,.548f,1);
            float tap=q<.42f?Ease(.247f,.42f,q):1-Ease(.42f,.61f,q);
            right=Mix(Mix(right,swing,lift),hit,tap);
            var raised=Quaternion.Slerp(Quaternion.LookRotation(blade,Vector3.up),
                Quaternion.LookRotation(V(.53f,.83f,-.12f),Vector3.up),lift);
            blade=Mix(raised*Vector3.forward,strike,tap);
            rollAngle=-28*lift;
            if(carry>0)
            {
                left=Mix(left,pickupShield,carry);
                face=Mix(face,pickupFace,carry);
                right=Mix(right,pickupGrip,carry);
                blade=Mix(blade,pickupBlade,carry);
                rollAngle=Mathf.Lerp(rollAngle,-28*Pulse(pickupKnock,0,.247f,.548f,1),carry);
            }
            lastShield=left;lastFace=face;lastGrip=right;lastBlade=blade;
        }
        else if(p>0)
        {
            // Let the shield hang outside the leading knee. Lift the sword
            // clear of the casualty. Set the stronger part of the blade
            // against the line, letting the point pass outside his thigh.
            float lift=Ease(.018f,.414f,p);
            float lower=Ease(.414f,.713f,p);
            float draw=Ease(.643f,.917f,p)-.5f;
            var knot=boarding?V(.4f,.56f,.96f):V(.42f,.43f,.8f);
            // Approach the mooring obliquely to clear the top of its post.
            var edge=(boarding?V(.501f,-.422f,.755f):V(.36f,-.422f,.83f)).normalized;
            var grip=knot-edge*(.396f+.19f*draw)+V(.016f,-.073f,-.011f)*draw;
            left=Mix(left,pivot+V(-.481f,.106f,-.044f),crouch);
            face=Mix(face,V(-1,.12f,.12f),crouch);
            // Keep the point down and outside the sailor's silhouette while
            // raising the wrist. The final draw still meets the same knot.
            var readyGrip=boarding?V(.581f,1.284f,.253f):V(.647f,1.121f,.239f);
            var readyEdge=boarding?V(.344f,.41f,.848f):V(.608f,-.566f,.679f);
            right=Mix(Mix(right,readyGrip,lift),grip,lower);
            right+=V(.116f,.036f,.184f)*S(Mathf.PI*lower);
            blade=Mix(Mix(blade,readyEdge,lift),edge+V(0,-.137f,-.06f)*draw,lower);
            right+=V(.153f,.045f,-.106f)*release;
            blade+=V(.502f,.128f,-.096f)*release;
            rollAngle=14*lift-19*lower+20*release;
        }
        previousKnock=knocking?q:-1;
        Reach(Upper,torso,left-pivot,V(-1,-.8f,-.61f),Quaternion.LookRotation(face,Vector3.up));
        var cuttingElbow=Mix(V(1,-.81f,-.58f),V(.48f,-.65f,-1.1f),Ease(.354f,.667f,p));
        Reach(Upper+3,torso,right-pivot,cuttingElbow,
              Quaternion.LookRotation(blade,Vector3.up)*Q(0,0,rollAngle));

        // Send a smaller, delayed ripple down the cape at each contact.
        for(int k=0;k<rig.Length-Cape;k++)
        {
            float swing=Pulse(q-.033f*k,.395f,.511f,.53f,.76f);
            if(carry>0)
                swing=Mathf.Lerp(swing,Pulse(pickupKnock-.033f*k,.395f,.511f,.53f,.76f),carry);
            float billow=Pulse(p-.025f*k,.241f,.57f,.71f,.98f);
            float pitch=k==0?11+3*crouch+7*swing:-2+1.4f*billow;
            rig[Cape+k].localRotation=Q(pitch+1.3f*S(4.15f*breath-.81f*k),
                (k==0?7:1.68f)*(billow-swing),
                1.76f*C(2.81f*breath-k)-billow*2);
        }
    }

    public void TrappedPose(float dt,float cut)
    {
        // Keep the asymmetrical seated legs. The left hand stays planted
        // in the sand while the right beckons and then draws out of danger.
        Pose(0,Mathf.Max(0,dt),true);
        float p=Mathf.Clamp01(cut);
        float air=S(3.66f*breath)+.33f*S(7.32f*breath);
        float phase=(breath*.293f+.18f)%1;
        float help=Pulse(phase,.02f,.238f,.445f,.755f)*(1-Ease(.01f,.283f,p));
        float flinch=Pulse(p,.43f,.73f,.814f,.956f);
        float rise=Ease(.807f,1,p);
        // One leg stays extended, the other foot braces against the sand.
        // As the line parts he can draw the free heel back under his knee.
        var seat=rig[Pelvis].localPosition;
        Reach(Thigh,Quaternion.identity,V(-.21f,.117f,.812f)-seat,
              V(-.21f,1,0),Q(-57,-14,0));
        Reach(Thigh+3,Quaternion.identity,V(.229f,.105f,.579f-.062f*rise)-seat,
              V(.144f,1,0),Q(-21+11*rise,14,0));
        // The neck follows the chest. Share the recoil through the back and
        // the bracing arm so the jaw stays clear of the raised collar.
        var spine=Q(-13+1.9f*air+4*help-4*flinch+10*rise,9*help+7*rise,
                    4-2*help+2*flinch);
        rig[Chest].localRotation=spine;
        rig[Head].localRotation=Q(5-1.2f*air-9*help+4*flinch+3*rise,
            17+4*S(1.4f*breath)-7*help-10*flinch,-4+3*help-4*flinch);
        var pivot=rig[Pelvis].localPosition+rig[Chest].localPosition;
        var planted=V(-.914f,-.11f,-.407f);
        var braceHand=Quaternion.LookRotation(Vector3.Cross(Vector3.up,planted),-1f*planted);
        Reach(Upper,spine,V(-.323f,.055f,-.182f)-pivot,V(-.64f,-.04f,-1),braceHand);
        var right=Mix(V(.335f,.443f+.013f*air,.196f),
            V(.329f+.048f*S(8*breath),.904f+.045f*S(6*breath),.299f),help);
        right=Mix(right,V(.277f,.533f,.184f),flinch);
        right=Mix(right,V(.324f,.217f,.283f),rise);
        // The open palm rolls towards the rescuer. Pull the fingertips
        // back and up as the knife approaches the taut line.
        var fingers=Mix(V(-.079f,-.227f,.99f),V(.114f*S(8*breath),.569f,.91f),help);
        fingers=Mix(fingers,V(-.162f,.71f,.69f),flinch);
        fingers=Mix(fingers,V(-.073f,-.59f,.854f),rise);
        var palm=Mix(V(-.59f,.84f-.29f*help,.21f+.54f*help),V(-.89f,.21f,.33f),flinch);
        var hand=Quaternion.LookRotation(Vector3.Cross(palm,fingers),-1f*fingers);
        Reach(Upper+3,spine,right-pivot,V(1,-.52f,-.31f),hand);
    }
}
