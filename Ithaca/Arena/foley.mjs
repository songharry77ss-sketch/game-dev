// Short mono combat transients. The three weapon cues start on the first
// attack frame. Contact, movement and footfall cues start on the event itself.
const rate = 32000;
const cues = ['light','heavy','enemy','hit','blocked','parry','dodge','step'];
const levels = [.21,.26,.20,.42,.34,.38,.21,.095,.24,.48];
const debounce = [.10,.14,.16,.045,.05,.07,.20,.115];
const lengths = [.335,.59,.70,.345,.43,.56,.47,.155,.435,.49];
// The final light swing uses the longer third animation in Duel.
const contact = [.45*.54,.82*.54,1.06*.54,0,0,0,0,0,.61*.54,0];

// Damped mechanical resonances. Inharmonic frequencies keep metal contact
// distinct from cloth and leather. The recurrence runs only at buffer creation.
function mode(samples, at, hz, decay, gain) {
  const r = Math.exp(-1/(rate*decay)), w = Math.PI*2*hz/rate;
  const a = 2*r*Math.cos(w), b = r*r;
  let old = 0, y = gain*Math.sin(w);
  const end = Math.min(samples.length,Math.ceil((at+decay*8)*rate));
  for (let i=Math.floor(at*rate);i<end;i++) {
    samples[i] += y;
    const next = a*y - b*old;
    old = y; y = next;
  }
}

// A short sliding mechanical impulse gives the metal strike a solid body
// underneath the sharp leading edge. The tail breaks into several uneven
// rattles from the rim, straps and loose plates.
function collision(pcm,id) {
  const mass=id===9, plate=id===3 || mass, shield=id===4;
  const depth=mass ? .83 : plate ? .56 : shield ? .38 : .19;
  const fall=mass ? .064 : plate ? .042 : .027;
  const base=mass ? 53 : plate ? 77 : shield ? 128 : 174;
  let seed=69851+id*877, mid=0, low=0;
  for(let i=0;i<pcm.length;i++) {
    const t=i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    mid+=.42*(noise-mid);
    low+=.063*(noise-low);
    const sweep=2*Math.PI*(base*t+1.56*(1-Math.exp(-t/.012)));
    const knock=depth*Math.exp(-t/fall)*(1-Math.exp(-t/.0017));
    const scrape=Math.exp(-Math.abs(t-.017)/.012);
    const rattle=Math.exp(-Math.abs(t-.061)/.009)+.61*Math.exp(-Math.abs(t-.093)/.012);
    pcm[i] += knock*(Math.sin(sweep)+.27*Math.sin(2.36*sweep)+low*.8)
      +(mid-low)*(.43*scrape+.24*rattle)+(noise-mid)*.15*rattle;
  }
  mode(pcm,.0005,plate ? 3791 : 4591,.012,.12);
  mode(pcm,.003,plate ? 1619 : 2341,.041,.095);
  mode(pcm,.011,shield ? 248 : 637,.026,.108);
  mode(pcm,.041,plate ? 1163 : 2183,.025,.056);
  mode(pcm,.065,plate ? 2247 : 3241,.024,.041);
  if (mass) {
    mode(pcm,.008,183,.062,.19);
    mode(pcm,.019,443,.037,.13);
    mode(pcm,.093,901,.031,.067);
  }
  // Short reflections are baked once. Reverse iteration avoids feedback.
  for(let i=pcm.length-1;i>=217;i--) {
    const taps=.14*pcm[i-217]-(i>=589 ? .086*pcm[i-589] : 0)
                +(i>=1261 ? .044*pcm[i-1261] : 0);
    pcm[i]=Math.tanh(1.26*(pcm[i]+taps));
  }
  for(let i=0;i<217;i++) pcm[i]=Math.tanh(1.26*pcm[i]);
}

function render(id) {
  const pcm = new Float32Array(Math.ceil(lengths[id]*rate));
  let seed = 52381+id*173, air=0, grit=0, body=0, band=0, low=0;
  const arrival = contact[id], heavy = id===1, spear = id===2;
  for (let i=0;i<pcm.length;i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const noise = seed/2147483648-1, t = i/rate;
    air += .52*(noise-air);
    grit += .14*(noise-grit);
    body += .032*(noise-body);
    let v;
    if (arrival) {
      // Low leather movement, then an accelerating turbulent air pass whose
      // widest point leads the actual impact by about 40 milliseconds.
      const u = (t-arrival+.04)/(heavy ? .085 : spear ? .059 : .064);
      const sweep = Math.exp(-u*u);
      const speed = Math.min(1,t/arrival);
      const center = (heavy ? 210 : spear ? 430 : 325) +
        (heavy ? 490 : spear ? 1270 : 890)*speed*speed;
      const coeff = 2*Math.sin(Math.PI*center/rate);
      low += coeff*band;
      band += coeff*(noise-low-.64*band);
      v = (band*.68 + (air-grit)*.31 + body*(heavy ? .93 : .44))*sweep;
      v += (grit-body)*.27*(1-Math.exp(-90*t))*Math.exp(-t/.052);
      const slip=Math.exp(-Math.abs(t-arrival+.018)/.025);
      v+=(air-grit)*slip*(spear ? .21 : .31) + body*sweep*(id===8 ? 1.02 : .34);
    } else if (id<=5 || id===9) {
      const impact = id===3 || id===9;
      const transient = Math.exp(-t/(impact ? .023 : .012));
      const scrape = Math.exp(-Math.abs(t-(impact ? .042 : .018))/.017);
      v = ((noise-air)*.59+(air-grit)*.84)*transient;
      v += (grit-body)*scrape*.65 + body*(impact ? 2.6 : .94)*Math.exp(-t/.041);
    } else if (id===6) {
      const rush = Math.exp(-Math.abs(t-.127)/.069);
      const slide = Math.exp(-Math.abs(t-.298)/.046);
      v = (grit+body*.97)*rush + ((air-grit)*.46+grit)*slide;
    } else {
      v = (body*2.1+grit*.40)*Math.exp(-t/.028);
      v += (air-grit)*.39*Math.exp(-Math.abs(t-.046)/.017);
    }
    pcm[i] = v;
  }
  if (id===3 || id===9) {
    mode(pcm,0,109,.037,.55); mode(pcm,.003,286,.026,.31);
    mode(pcm,.006,1241,.029,.21); mode(pcm,.013,2693,.019,.15);
    mode(pcm,.042,721,.018,.12);
  } else if (id===4 || id===5) {
    const bright = id===5;
    mode(pcm,0,bright ? 591 : 337,.028,.24);
    mode(pcm,.001,bright ? 1913 : 1187,bright ? .095 : .057,.24);
    mode(pcm,.002,bright ? 3259 : 2839,bright ? .073 : .042,.17);
    mode(pcm,.004,bright ? 5213 : 4547,.029,.14);
    mode(pcm,.012,bright ? 3967 : 2093,.035,.09);
  } else if (id===6) {
    mode(pcm,.098,89,.033,.27); mode(pcm,.272,124,.023,.22);
  } else if (id===7) {
    mode(pcm,.001,117,.025,.30); mode(pcm,.018,215,.013,.12);
  }
  if ((id>=3 && id<=5) || id===9) collision(pcm,id);
  // DC removal, soft edges and bounded per-cue peaks.
  let dc=0,peak=1e-6;
  for (let i=0;i<pcm.length;i++) {
    dc += .006*(pcm[i]-dc);
    pcm[i] = (pcm[i]-dc)*Math.min(1,i/24,(pcm.length-i-1)/288);
    peak = Math.max(peak,Math.abs(pcm[i]));
  }
  const scale = levels[id]/peak;
  for (let i=0;i<pcm.length;i++) pcm[i] *= scale;
  return pcm;
}

// Independent streams of filtered spray share the same low wind. The two
// sides of each breaking crest arrive at slightly different times. Only the
// initial scene entry runs this synthesis; playback is an ordinary PCM loop.
const surfRate=16000, surfSeconds=19;
function breakers(ctx) {
  const onset=[.83,3.94,6.22,9.87,11.19,15.02,17.4], swell=[.87,.53,.94,.59,.34,1,.48];
  const count=surfRate*surfSeconds, overlap=surfRate*.08;
  const buffer=ctx.createBuffer(2,count,surfRate);
  let energy=0,peak=0;
  for(let ch=0;ch<2;ch++) {
    const samples=buffer.getChannelData(ch);
    let sea=79301, spray=ch===0?63293:42311;
    let wind=0,deep=0,air=0,foam=0,roll=0,hp=0,surge=0,spume=0,gust=0;
    let ds=0,df=0,dg=0;
    for(let i=0;i<count+overlap;i++) {
      if((i&63)===0){
        const t=(i+64)/surfRate;
        let body=0,wash=0;
        for(let j=0;j<onset.length;j++){
          let d=t-onset[j]-.115*ch*(j%3-1);
          if(d<0)d+=surfSeconds;
          const s=swell[j];
          body+=s*(1-Math.exp(-3.9*d))*Math.exp(-d/(.80+.63*s));
          const w=Math.max(0,d-.19);
          wash+=s*(1-Math.exp(-6*w))*Math.exp(-w/(.47+.46*s));
        }
        const a=t*2*Math.PI/surfSeconds;
        ds=(body-surge)/64;df=(wash-spume)/64;
        dg=(.92+.18*Math.sin(a*3)+.11*Math.sin(5*a+1.8)-gust)/64;
      }
      surge+=ds;spume+=df;gust+=dg;
      sea=(Math.imul(sea,1664525)+1013904223)>>>0;
      spray=(Math.imul(spray,1664525)+1013904223)>>>0;
      const aNoise=sea/2147483648-1,bNoise=spray/2147483648-1;
      wind+=.066*(aNoise-wind);
      deep+=.016*(wind-deep);
      air+=.19*(bNoise-air);
      foam+=.64*(bNoise-foam);
      roll+=.078*(bNoise-roll);
      let v=(wind-deep)*(.33*gust+.88*surge)+roll*(.17+1.1*surge)
        +(air-roll)*(.09*gust+.64*spume)+(foam-air)*(.009+.19*spume);
      hp+=.017*(v-hp);
      v-=hp;
      const index=i%count;
      if(i>=count) {
        const q=(i-count)*Math.PI/(2*overlap);
        v=samples[index]*Math.sin(q)+v*Math.cos(q);
      }
      samples[index]=v;
      if(i>=overlap){energy+=v*v;peak=Math.max(peak,Math.abs(v));}
    }
  }
  const scale=Math.min(.035/peak,.0047/Math.sqrt(energy/(2*count)));
  for(let ch=0;ch<2;ch++){
    const samples=buffer.getChannelData(ch);
    for(let i=0;i<samples.length;i++)samples[i]*=scale;
  }
  return buffer;
}

export class BladeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bank = [];
    this.voices = new Set();
    this.last = Array(cues.length).fill(-Infinity);
    this.take = 0;
    this.weightAt = -Infinity;
    this.atSea=false;
    this.coast=null;
    this.strand=null;
  }

  // Call from a pointer/key gesture. Unsupported or denied audio is silent.
  unlock() {
    try {
      if (!this.ctx || this.ctx.state==='closed') {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return;
        this.ctx = new Context({ latencyHint:'interactive' });
        this.bank = [];
        this.last.fill(-Infinity);
        this.voices.clear();
        this.coast=null;
        this.strand=null;
      }
      const ctx = this.ctx;
      if (ctx.state!=='running') ctx.resume()?.then?.(()=>{
        if(ctx===this.ctx)this.ambience(this.atSea);
      })?.catch?.(()=>{});
      if (!this.bank.length) {
        this.bank = lengths.map((_,i)=>{
          const pcm = render(i);
          const buffer = ctx.createBuffer(1,pcm.length,rate);
          buffer.getChannelData(0).set(pcm);
          return buffer;
        });
      }
      this.ambience(this.atSea);
    } catch { /* Audio is optional on locked devices and embedded pages. */ }
  }

  ambience(on) {
    this.atSea=!!on;
    const ctx=this.ctx;
    if(!this.atSea || this.muted || !ctx || ctx.state==='closed'){
      if(this.coast){
        const {source,gain}=this.coast;
        this.coast=null;
        try{
          const now=ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value,now);
          gain.gain.linearRampToValueAtTime(0,now+.025);
          source.stop(now+.026);
        }catch{ source.disconnect(); gain.disconnect(); }
      }
      return;
    }
    if(this.coast || ctx.state!=='running')return;
    let source,gain;
    try {
      if(!this.strand)this.strand=breakers(ctx);
      source=ctx.createBufferSource(); gain=ctx.createGain();
      source.buffer=this.strand;
      source.loop=true;
      const now=ctx.currentTime;
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(1,now+.28);
      source.connect(gain); gain.connect(ctx.destination);
      source.onended=()=>{
        if(this.coast?.source===source)this.coast=null;
        source.disconnect(); gain.disconnect();
      };
      source.start();
      this.coast={source,gain};
    } catch { source?.disconnect(); gain?.disconnect(); }
  }

  play(cue,power=1) {
    const ctx = this.ctx, index = cues.indexOf(cue);
    if (!ctx || this.muted || index<0 || !(power>0) || !Number.isFinite(power)) return;
    let id = index===0 && power>=1.2 ? 8 : index;
    if (!this.bank[id]) return;
    try {
      const now = ctx.currentTime;
      if (ctx.state!=='running' || now-this.last[index] < debounce[index]) return;
      this.last[index] = now;
      if (index<=2) this.weightAt = id===1 || id===8 ? now+contact[id] : -Infinity;
      if (index===3 && (power>=1.18 || Math.abs(now-this.weightAt)<.13)) {
        id=9;
        this.weightAt=-Infinity;
      }
      if (this.voices.size>=6) this.release(this.voices.values().next().value);
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = this.bank[id];
      // Keep the air pass locked to the animation, vary short contact textures.
      source.playbackRate.value = contact[id] ? 1 : 1 + ((this.take++%3)-1)*.032;
      gain.gain.value = Math.min(power,1.25);
      source.connect(gain);
      gain.connect(ctx.destination);
      const voice = {source,gain};
      source.onended = () => {
        this.voices.delete(voice);
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      this.voices.add(voice);
    } catch { /* The host may have suspended or closed the audio device. */ }
  }

  release(voice) {
    this.voices.delete(voice);
    try {
      const now = this.ctx.currentTime;
      voice.gain.gain.setValueAtTime(voice.gain.gain.value,now);
      voice.gain.gain.linearRampToValueAtTime(0,now+.008);
      voice.source.stop(now+.009);
    } catch { /* Already stopped. */ }
  }

  mute(muted) {
    this.muted = !!muted;
    this.ambience(this.atSea);
    if (this.muted) {
      for (const voice of this.voices) this.release(voice);
      this.last.fill(-Infinity);
      this.weightAt=-Infinity;
    }
  }
}
