using System;
using UnityEngine;

// Scene-local foley. Call weapon cues at animation start and
// contact cues on the Duel event. Light attack three uses power >= 1.2.
public sealed class BladeAudio : IDisposable
{
    const int Rate = 32000;
    static readonly string[] Names = { "light","heavy","enemy","hit","blocked","parry","dodge","step",
                                       "light finish","heavy contact","oar","reef","rope","riposte","fall" };
    static readonly double[] Levels = { .21,.26,.20,.42,.34,.42,.21,.095,.24,.48,.105,.33,.19,.55,.32 };
    static readonly double[] Debounce = { .10,.14,.16,.045,.05,.07,.20,.115,.1,.045,.43,.27,.21,.085,.18 };
    static readonly double[] Lengths = { .335,.59,.70,.345,.43,.56,.47,.155,.435,.49,.87,.94,.47,.64,.57 };
    static readonly double[] Contact = { .45*.54,.82*.54,1.06*.54,0,0,0,0,0,.61*.54,0,0,0,0,0,0 };

    readonly GameObject bus;
    readonly AudioClip[] clips = new AudioClip[Lengths.Length];
    readonly AudioSource[] voices = new AudioSource[6];
    readonly double[] last = new double[Names.Length];
    AudioSource shore;
    AudioClip strand;
    bool atSea;
    int cursor, take;
    double weightAt=double.NegativeInfinity;
    bool muted, disposed;
    float[] reel;
    float[][] reelClips;
    internal int ReelFrame;
    int reelEvents;

    // Record the actual gameplay calls on the deterministic frame clock.
    // No audio device or live microphone is involved.
    internal void BeginReel(int frames)
    {
        reel=new float[frames*Rate/60];
        reelClips=new float[Lengths.Length][];
        ReelFrame=reelEvents=take=0;
        weightAt=double.NegativeInfinity;
        for(int i=0;i<last.Length;i++)last[i]=double.NegativeInfinity;
    }

    void MixReel(int id,float power,float pitch)
    {
        var pcm=reelClips[id] ?? (reelClips[id]=Render(id));
        int start=(ReelFrame*Rate+30)/60;
        for(int i=start;i<reel.Length;i++)
        {
            float at=(i-start)*pitch;
            int j=(int)at;
            if(j+1>=pcm.Length)break;
            reel[i]+=power*(pcm[j]+(pcm[j+1]-pcm[j])*(at-j));
        }
        reelEvents++;
    }

    internal int WriteReel(string path)
    {
        var surf=Breakers();
        using(var writer=new System.IO.BinaryWriter(System.IO.File.Create(path)))
        {
            for(int i=0;i<reel.Length;i++)
            {
                double fade=Math.Min(1,Math.Min(i/(Rate*.075),(reel.Length-1-i)/(Rate*.23)));
                double at=(double)i*SurfRate/Rate;
                int j=(int)at;
                for(int ch=0;ch<2;ch++)
                {
                    int a=2*(j%(surf.Length/2))+ch,b=(a+2)%surf.Length;
                    double sea=surf[a]+(surf[b]-surf[a])*(at-j);
                    double sample=(reel[i]+sea)*fade;
                    writer.Write((short)Math.Round(32767*Math.Max(-.98,Math.Min(.98,sample))));
                }
            }
        }
        reel=null;
        reelClips=null;
        return reelEvents;
    }

    public BladeAudio(Transform root)
    {
        bus = new GameObject("Blade foley");
        bus.transform.SetParent(root,false);
        for(int i=0;i<last.Length;i++) last[i]=double.NegativeInfinity;
        for(int i=0;i<voices.Length;i++)
        {
            var source = bus.AddComponent<AudioSource>();
            source.playOnAwake=false;
            source.spatialBlend=0;
            source.dopplerLevel=0;
            voices[i]=source;
        }
        for(int i=0;i<clips.Length;i++)
        {
            var samples = Render(i);
            var name = Names[i];
            var clip = AudioClip.Create("Blade "+name,samples.Length,1,Rate,false);
            if(clip!=null) clip.SetData(samples,0);
            clips[i]=clip;
        }
    }

    public void Play(string cue,float power=1)
    {
        if(disposed || (muted && reel==null) || bus==null || !(power>0) || float.IsInfinity(power)) return;
        int index=Array.IndexOf(Names,cue);
        if(index<0) return;
        int id=index==0 && power>=1.2f ? 8 : index;
        double now=reel!=null ? ReelFrame/60.0 : AudioSettings.dspTime;
        if((reel==null && clips[id]==null) || now-last[index]<Debounce[index]) return;
        last[index]=now;
        if(index<=2)weightAt=id==1 || id==8 ? now+Contact[id] : double.NegativeInfinity;
        if(index==3 && (power>=1.18f || Math.Abs(now-weightAt)<.13))
        {
            id=9;
            weightAt=double.NegativeInfinity;
            if(reel==null && clips[id]==null)return;
        }
        if(reel!=null)
        {
            MixReel(id,Math.Min(1f,power),Contact[id]>0 ? 1f : 1f+((take++%3)-1)*.032f);
            return;
        }
        var source=voices[cursor];
        cursor=(cursor+1)%voices.Length;
        if(source==null || !source.isActiveAndEnabled) return;
        source.Stop();
        source.clip=clips[id];
        source.pitch=Contact[id]>0 ? 1f : 1f+((take++%3)-1)*.032f;
        source.volume=Math.Min(1f,power);
        source.Play();
    }

    public void Mute(bool muted)
    {
        this.muted=muted;
        if(disposed) return;
        Ambience(atSea);
        if(!muted) return;
        weightAt=double.NegativeInfinity;
        foreach(var voice in voices) if(voice!=null) voice.Stop();
        for(int i=0;i<last.Length;i++) last[i]=double.NegativeInfinity;
    }

    public void Ambience(bool on)
    {
        if(disposed || bus==null) return;
        atSea=on;
        if(!on || muted || !bus.activeInHierarchy)
        {
            if(shore!=null && shore.isPlaying) shore.Stop();
            return;
        }
        if(shore==null)
        {
            shore=bus.AddComponent<AudioSource>();
            shore.playOnAwake=false;
            shore.loop=true;
            shore.spatialBlend=0;
            shore.dopplerLevel=0;
            shore.priority=195;
        }
        if(!shore.isActiveAndEnabled || shore.isPlaying) return;
        if(strand==null)
        {
            float[] pcm=Breakers();
            strand=AudioClip.Create("Aegean swash",pcm.Length/2,2,SurfRate,false);
            if(strand==null) return;
            strand.SetData(pcm,0);
            shore.clip=strand;
        }
        shore.Play();
    }

    public void Dispose()
    {
        if(disposed) return;
        Mute(true);
        disposed=true;
        if(bus!=null) UnityEngine.Object.Destroy(bus);
        if(strand!=null) UnityEngine.Object.Destroy(strand);
        foreach(var clip in clips) if(clip!=null) UnityEngine.Object.Destroy(clip);
    }

    // A broad, correlated wind bed and two independent foam fronts. The
    // first and last 80 ms overlap at equal power for a continuous noise seam.
    // Built once on entering the coast. Playback needs no per-frame DSP.
    const int SurfRate=16000, SurfSeconds=19;
    static readonly double[] BreakTime={.83,3.94,6.22,9.87,11.19,15.02,17.4};
    static readonly double[] Swell={.87,.53,.94,.59,.34,1,.48};

    static float[] Breakers()
    {
        const int count=SurfRate*SurfSeconds, overlap=SurfRate*8/100;
        var samples=new float[2*count];
        double energy=0, peak=0;
        for(int ch=0;ch<2;ch++)
        {
            uint sea=79301u, spray=ch==0?63293u:42311u;
            double wind=0, deep=0, air=0, foam=0, roll=0, hp=0, surge=0, spume=0, gust=0;
            double ds=0, df=0, dg=0;
            for(int i=0;i<count+overlap;i++)
            {
                if((i&63)==0)
                {
                    double t=(i+64.0)/SurfRate, body=0, wash=0;
                    for(int j=0;j<BreakTime.Length;j++)
                    {
                        double d=t-BreakTime[j]-.115*ch*(j%3-1);
                        if(d<0)d+=SurfSeconds;
                        double s=Swell[j];
                        body+=s*(1-Math.Exp(-3.9*d))*Math.Exp(-d/(.80+.63*s));
                        double w=Math.Max(0,d-.19);
                        wash+=s*(1-Math.Exp(-6*w))*Math.Exp(-w/(.47+.46*s));
                    }
                    double a=t*2*Math.PI/SurfSeconds;
                    ds=(body-surge)/64; df=(wash-spume)/64;
                    dg=(.92+.18*Math.Sin(a*3)+.11*Math.Sin(5*a+1.8)-gust)/64;
                }
                surge+=ds;spume+=df;gust+=dg;
                sea=unchecked(sea*1664525u+1013904223u);
                spray=unchecked(spray*1664525u+1013904223u);
                double aNoise=sea/2147483648.0-1, bNoise=spray/2147483648.0-1;
                wind+=.066*(aNoise-wind);
                deep+=.016*(wind-deep);
                air+=.19*(bNoise-air);
                foam+=.64*(bNoise-foam);
                roll+=.078*(bNoise-roll);
                double v=(wind-deep)*(.33*gust+.88*surge)+roll*(.17+1.1*surge)
                    +(air-roll)*(.09*gust+.64*spume)+(foam-air)*(.009+.19*spume);
                hp+=.017*(v-hp);
                int index=2*(i%count)+ch;
                v-=hp;
                if(i>=count)
                {
                    double q=(i-count)*Math.PI/(2*overlap);
                    v=samples[index]*Math.Sin(q)+v*Math.Cos(q);
                }
                samples[index]=(float)v;
                if(i>=overlap){energy+=v*v;peak=Math.Max(peak,Math.Abs(v));}
            }
        }
        double gain=Math.Min(.035/peak,.0047/Math.Sqrt(energy/samples.Length));
        for(int i=0;i<samples.Length;i++)samples[i]=(float)(samples[i]*gain);
        return samples;
    }

    // A bank of short, damped, inharmonic mechanical resonances.
    static void Mode(float[] samples,double at,double hz,double decay,double gain)
    {
        double r=Math.Exp(-1/(Rate*decay)), w=Math.PI*2*hz/Rate;
        double a=2*r*Math.Cos(w), b=r*r;
        double old=0, y=gain*Math.Sin(w);
        int end=Math.Min(samples.Length,(int)Math.Ceiling((at+decay*8)*Rate));
        for(int i=(int)(at*Rate);i<end;i++)
        {
            samples[i]=(float)(samples[i]+y);
            double next=a*y-b*old;
            old=y;
            y=next;
        }
    }

    // Layer a decaying body impulse, blade scrape and loose armour rings.
    // Reverse iteration keeps the short early reflections free of feedback.
    static void Collision(float[] pcm,int id)
    {
        bool mass=id==9 || id==13,plate=id==3 || mass,shield=id==4;
        double depth=mass ? .83 : plate ? .56 : shield ? .38 : .19;
        double fall=mass ? .064 : plate ? .042 : .027;
        double hz=mass ? 53 : plate ? 77 : shield ? 128 : 174;
        uint seed=(uint)(69851+id*877);
        double mid=0,low=0;
        for(int i=0;i<pcm.Length;i++)
        {
            double t=(double)i/Rate;
            seed=unchecked(seed*1664525u+1013904223u);
            double noise=seed/2147483648.0-1;
            mid+=.42*(noise-mid);
            low+=.063*(noise-low);
            double sweep=2*Math.PI*(hz*t+1.56*(1-Math.Exp(-t/.012)));
            double knock=depth*Math.Exp(-t/fall)*(1-Math.Exp(-t/.0017));
            double scrape=Math.Exp(-Math.Abs(t-.017)/.012);
            double rattle=Math.Exp(-Math.Abs(t-.061)/.009)+.61*Math.Exp(-Math.Abs(t-.093)/.012);
            pcm[i]=(float)(pcm[i]+knock*(Math.Sin(sweep)+.27*Math.Sin(2.36*sweep)+low*.8)
                +(mid-low)*(.43*scrape+.24*rattle)+(noise-mid)*.15*rattle);
        }
        Mode(pcm,.0005,plate ? 3791 : 4591,.012,.12);
        Mode(pcm,.003,plate ? 1619 : 2341,.041,.095);
        Mode(pcm,.011,shield ? 248 : 637,.026,.108);
        Mode(pcm,.041,plate ? 1163 : 2183,.025,.056);
        Mode(pcm,.065,plate ? 2247 : 3241,.024,.041);
        if(mass)
        {
            Mode(pcm,.008,183,.062,.19);
            Mode(pcm,.019,443,.037,.13);
            Mode(pcm,.093,901,.031,.067);
        }
        if(id==13)
        {
            // The counter lands low, then the rim and loose scales report
            // separately as the armour recoils under the blade.
            Mode(pcm,.003,79,.087,.39);
            Mode(pcm,.033,1963,.046,.162);
            Mode(pcm,.071,291,.058,.153);
            Mode(pcm,.109,3184,.032,.114);
            Mode(pcm,.174,1129,.047,.071);
        }
        if(id==5)
        {
            Mode(pcm,.007,224,.058,.22);
            Mode(pcm,.024,1437,.134,.114);
            Mode(pcm,.034,2917,.078,.084);
        }
        for(int i=pcm.Length-1;i>=0;i--)
        {
            double taps=(i>=217 ? .14*pcm[i-217] : 0)-(i>=589 ? .086*pcm[i-589] : 0)
                        +(i>=1261 ? .044*pcm[i-1261] : 0);
            pcm[i]=(float)Math.Tanh(1.26*(pcm[i]+taps));
        }
    }

    static float[] Render(int id)
    {
        var pcm = new float[(int)Math.Ceiling(Lengths[id]*Rate)];
        uint seed=(uint)(52381+id*173);
        double air=0,grit=0,body=0,band=0,low=0;
        double arrival=Contact[id];
        bool heavy=id==1, spear=id==2;
        for(int i=0;i<pcm.Length;i++)
        {
            seed=unchecked(seed*1664525u+1013904223u);
            double noise=seed/2147483648.0-1, t=(double)i/Rate;
            air+=.52*(noise-air);
            grit+=.14*(noise-grit);
            body+=.032*(noise-body);
            double v;
            if(arrival>0)
            {
                // Peak roughly 40 ms before impact. The filter accelerates
                // with the point of the weapon rather than changing clip speed.
                double u=(t-arrival+.04)/(heavy ? .085 : spear ? .059 : .064);
                double sweep=Math.Exp(-u*u);
                double speed=Math.Min(1,t/arrival);
                double center=(heavy ? 210 : spear ? 430 : 325)+
                    (heavy ? 490 : spear ? 1270 : 890)*speed*speed;
                double coeff=2*Math.Sin(Math.PI*center/Rate);
                low+=coeff*band;
                band+=coeff*(noise-low-.64*band);
                v=(band*.68+(air-grit)*.31+body*(heavy ? .93 : .44))*sweep;
                v+=(grit-body)*.27*(1-Math.Exp(-90*t))*Math.Exp(-t/.052);
                double slip=Math.Exp(-Math.Abs(t-arrival+.018)/.025);
                v+=(air-grit)*slip*(spear ? .21 : .31)+body*sweep*(id==8 ? 1.02 : .34);
            }
            else if(id<=5 || id==9 || id==13)
            {
                bool impact=id==3 || id==9 || id==13;
                double transient=Math.Exp(-t/(impact ? .023 : .012));
                double scrape=Math.Exp(-Math.Abs(t-(impact ? .042 : .018))/.017);
                v=((noise-air)*.59+(air-grit)*.84)*transient;
                v+=(grit-body)*scrape*.65+body*(impact ? 2.6 : .94)*Math.Exp(-t/.041);
            }
            else if(id==10 || id==11)
            {
                // A blade digs into water, then the separated sheet of
                // water breaks into finer drops as the shaft comes up.
                double wash=Math.Exp(-Math.Abs(t-.142)/.16);
                double crest=Math.Exp(-Math.Abs(t-.039)/.035);
                double spray=Math.Exp(-Math.Abs(t-.397)/.116);
                double flutter=1+.19*Math.Sin(74*t)+.13*Math.Cos(151*t);
                v=(body*1.9+grit*.53)*wash*flutter+(air-grit)*(.27*crest+.12*spray);
                v+=(noise-air)*.066*spray*(1+.61*Math.Sin(373*t));
                if(id==11)v+=body*3.3*Math.Exp(-t/.126)+(air-grit)*.9*Math.Exp(-Math.Abs(t-.028)/.013);
            }
            else if(id==12)
            {
                double fibres=Math.Exp(-Math.Abs(t-.085)/.059);
                v=(air-grit)*.43*fibres*(1+.8*Math.Sin(296*t));
                v+=(body*2+air)*Math.Exp(-Math.Abs(t-.158)/.014);
            }
            else if(id==14)
            {
                // Impact in wet sand, then a shorter skid and the loose rim.
                double skid=Math.Exp(-Math.Abs(t-.093)/.065);
                v=(body*3.2+grit*.31)*Math.Exp(-t/.049)
                  +(grit-body+.19*(air-grit))*.68*skid;
            }
            else if(id==6)
            {
                double rush=Math.Exp(-Math.Abs(t-.127)/.069);
                double slide=Math.Exp(-Math.Abs(t-.298)/.046);
                v=(grit+body*.97)*rush+((air-grit)*.46+grit)*slide;
            }
            else
            {
                v=(body*2.1+grit*.40)*Math.Exp(-t/.028);
                v+=(air-grit)*.39*Math.Exp(-Math.Abs(t-.046)/.017);
            }
            pcm[i]=(float)v;
        }
        if(id==3 || id==9 || id==13)
        {
            Mode(pcm,0,109,.037,.55);
            Mode(pcm,.003,286,.026,.31);
            Mode(pcm,.006,1241,.029,.21);
            Mode(pcm,.013,2693,.019,.15);
            Mode(pcm,.042,721,.018,.12);
        }
        else if(id==4 || id==5)
        {
            bool bright=id==5;
            Mode(pcm,0,bright ? 591 : 337,.028,.24);
            Mode(pcm,.001,bright ? 1913 : 1187,bright ? .095 : .057,.24);
            Mode(pcm,.002,bright ? 3259 : 2839,bright ? .073 : .042,.17);
            Mode(pcm,.004,bright ? 5213 : 4547,.029,.14);
            Mode(pcm,.012,bright ? 3967 : 2093,.035,.09);
        }
        else if(id==6)
        {
            Mode(pcm,.098,89,.033,.27);
            Mode(pcm,.272,124,.023,.22);
        }
        else if(id==7)
        {
            Mode(pcm,.001,117,.025,.30);
            Mode(pcm,.018,215,.013,.12);
        }
        else if(id==10)
        {
            Mode(pcm,.013,136,.038,.21);
            Mode(pcm,.041,397,.021,.094);
            Mode(pcm,.27,218,.032,.046);
        }
        else if(id==11)
        {
            Mode(pcm,.002,63,.078,.88);
            Mode(pcm,.011,194,.052,.46);
            Mode(pcm,.024,583,.032,.24);
            Mode(pcm,.086,124,.061,.37);
            Mode(pcm,.094,879,.02,.17);
        }
        else if(id==12)
        {
            Mode(pcm,.155,248,.033,.31);
            Mode(pcm,.167,132,.048,.47);
        }
        else if(id==14)
        {
            Mode(pcm,.005,76,.067,.77);
            Mode(pcm,.029,145,.044,.32);
            Mode(pcm,.071,1058,.031,.119);
            Mode(pcm,.096,1969,.026,.07);
            Mode(pcm,.144,246,.039,.11);
        }
        if((id>=3 && id<=5) || id==9 || id==13) Collision(pcm,id);
        double dc=0,peak=1e-6;
        for(int i=0;i<pcm.Length;i++)
        {
            dc+=.006*(pcm[i]-dc);
            double fade=Math.Min(1,Math.Min(i/24.0,(pcm.Length-i-1)/288.0));
            pcm[i]=(float)((pcm[i]-dc)*fade);
            peak=Math.Max(peak,Math.Abs(pcm[i]));
        }
        double scale=Levels[id]/peak;
        for(int i=0;i<pcm.Length;i++) pcm[i]=(float)(pcm[i]*scale);
        return pcm;
    }

#if UNITY_EDITOR
    // Validate the samples before creating clips, even on a batch machine
    // where there is no sound device.
    public static void VerifyFoley()
    {
        int n=Names.Length;
        if(Lengths.Length!=n || Levels.Length!=n || Debounce.Length!=n || Contact.Length!=n)
            throw new InvalidOperationException("Mismatched foley tables.");
        for(int id=0;id<n;id++)
        {
            var pcm=Render(id);
            double peak=0,energy=0;
            foreach(float s in pcm){peak=Math.Max(peak,Math.Abs(s));energy+=s*s;}
            if(!(energy>.01 && peak<=.98 && Math.Abs(peak-Levels[id])<.0001) ||
               pcm[0]!=0 || pcm[pcm.Length-1]!=0)
                throw new InvalidOperationException("Invalid sound "+Names[id]);
        }
        Debug.Log("Ithaca | "+n+" foley transients validated.");
    }
#endif
}
