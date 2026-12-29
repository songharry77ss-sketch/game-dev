using UnityEngine;

public sealed partial class Prologue
{
    // Reply and Rescue share one uninterrupted move even though the beat
    // clock resets between them. Only advance while the host plays the scene.
    float aidViewTime;

    void BeginAidView(bool boarding)
    {
        aidViewTime=0;
        // Cut directly to a clear angle. Interpolating from an arbitrary
        // player view could sweep through the wreck or the actors' heads.
        AimAidView(0,boarding);
    }

    void AimAidView(float dt,bool boarding)
    {
        float duration=boarding ? 1.86f : 3.42f;
        aidViewTime=Mathf.Clamp(aidViewTime+dt,0,duration);
        float t=shake ? Mathf.SmoothStep(0,1,aidViewTime/duration) : .5f;
        Vector3 eye,focus;
        if(boarding)
        {
            // Look back from the water. Leave the captain in profile on the
            // left, the mooring line above the subtitles and the sail at right.
            eye=Vector3.Lerp(new Vector3(-3.15f,1.73f,31.15f),
                             new Vector3(-3.46f,1.52f,30.61f),t);
            focus=Vector3.Lerp(new Vector3(-5.89f,1.21f,25.75f),
                               new Vector3(-5.66f,1.16f,25.70f),t);
            // The sea behind this camera is clear, so a narrower viewport
            // can frame the yard and bow by backing away along the same axis.
            float distanceScale=Mathf.Clamp(1.70f/Mathf.Max(.5f,lens.aspect),1,2.28f);
            eye=focus+(eye-focus)*distanceScale;
        }
        else
        {
            // Slide along the clear strip beside the wreck. Damon's face
            // stays on the right while the two hands meet near frame centre.
            eye=Vector3.Lerp(new Vector3(3.94f,1.25f,11.95f),
                             new Vector3(3.73f,1.10f,12.70f),t);
            focus=new Vector3(1.23f,Mathf.Lerp(.752f,.715f,t),13.55f);
            // Keep the raised sword in frame as the pommel meets the rim.
            float headroom=shake ? 1-Mathf.SmoothStep(0,1,Mathf.InverseLerp(.13f,.74f,progress)) : .67f;
            focus.y+=.084f*headroom;
            eye+=(eye-focus)*(.055f*headroom);
            // Retreat down the beach on narrow screens, never into the pyre.
            float narrow=Mathf.Clamp01((1.10f-lens.aspect)/.55f);
            eye+=new Vector3(.045f,.265f,-2.6f)*narrow;
            focus.z-=.11f*narrow;
        }
        lens.transform.SetPositionAndRotation(eye,Quaternion.LookRotation(focus-eye,Vector3.up));
    }
}
