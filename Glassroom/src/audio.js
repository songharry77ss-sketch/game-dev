// The build embeds the dry mono recordings in window.SOUNDS. The glass and
// the thumps ringing through the display are synthesized at the point of contact.
(() => {
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number(x) || 0));
  const between = (a, b) => a + Math.random() * (b - a);
  const gaps = { tick: .052, impact: .078, step: .24, land: .23, shake: .18, tap: .055, poke: .08,
    crack: .23, tear: .46, comfort: .26, scream: 2.5, overload: 1.8 };
  const crisisCues = { break: 'overload', panic: 'gasp', plead: 'plea', recover: 'sigh' };

  class MiraAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.volume = .8;
      this.stress = 0;
      this.last = Object.create(null);
      this.samples = Object.create(null);
      this.voiceUntil = 0;
      this.pulseTimer = null;
      this.visibility = () => this.sync();
    }

    // Call from a pointer or key handler. Keep a single context on mobile.
    unlock() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!this.ctx) {
        try { this.ctx = new Context({ latencyHint: 'interactive' }); }
        catch { return; }
        this.setup();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }

    setup() {
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0;
      this.master.connect(c.destination);
      this.bus = c.createDynamicsCompressor();
      this.bus.threshold.value = -14;
      this.bus.knee.value = 10;
      this.bus.ratio.value = 6;
      this.bus.attack.value = .002;
      this.bus.release.value = .14;
      this.bus.connect(this.master);

      // A pair of short, dark early reflections gives the voice a shallow
      // space behind the screen. No feedback loop or persistent noise bed.
      this.room = c.createBiquadFilter();
      this.room.type = 'lowpass';
      this.room.frequency.value = 3500;
      for (const [dt, level] of [[.027, .14], [.074, .07]]) {
        const delay = c.createDelay(.1);
        delay.delayTime.value = dt;
        const mix = c.createGain();
        mix.gain.value = level;
        this.room.connect(delay).connect(mix).connect(this.bus);
      }

      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = between(-1, 1);

      // Data URIs also work in a single HTML file opened from disk.
      this.ready = Promise.all(Object.entries(window.SOUNDS || {}).map(async ([file, src]) => {
        try {
          const raw = atob(src.slice(src.indexOf(',') + 1));
          const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
          this.samples[file.replace(/\.mp3$/i, '')] = await c.decodeAudioData(bytes.buffer);
        } catch { /* One missing codec must not take down the sound engine. */ }
      }));
      document.addEventListener('visibilitychange', this.visibility);
      this.sync();
    }

    setMuted(on) { this.muted = !!on; this.sync(); }
    setVolume(v) { this.volume = clamp(v); this.sync(); }
    setStress(value) {
      this.stress = clamp(value / 100);
      this.pulse();
    }
    get audible() { return !!this.ctx && !this.muted && this.volume > 0 && !document.hidden; }
    sync() {
      if (!this.ctx) return;
      this.master.gain.setTargetAtTime(this.audible ? this.volume : 0, this.ctx.currentTime, .012);
      this.pulse();
    }

    // One timer per pair of beats, independent of render frame rate.
    pulse() {
      if (!this.audible || this.stress < .58) {
        clearTimeout(this.pulseTimer);
        this.pulseTimer = null;
        return;
      }
      if (this.pulseTimer !== null) return;
      const tension = (this.stress - .58) / .42;
      const period = between(.95, 1.04) * 60 / (74 + tension * 64);
      const level = .034 + .064 * tension;
      const t = this.ctx.currentTime + .012;
      if (this.ctx.state === 'running') {
        for (const [dt, amp, freq] of [[0, 1, 96], [period * .29, .66, 113]]) {
          this.tone(this.bus, t + dt, freq, 47, .16, amp * level, .013);
          this.tone(this.bus, t + dt, freq * 2, 96, .105, amp * level * .24, .007);
        }
      }
      this.pulseTimer = setTimeout(() => { this.pulseTimer = null; this.pulse(); }, period * 1000);
    }

    shape(source, out, time, duration, peak, attack) {
      const envelope = this.ctx.createGain();
      const g = envelope.gain;
      g.setValueAtTime(0, time);
      g.linearRampToValueAtTime(peak, time + attack);
      g.exponentialRampToValueAtTime(.00001, time + duration);
      source.connect(envelope).connect(out);
    }
    tone(out, time, from, to, duration, peak, attack = .002) {
      const osc = this.ctx.createOscillator();
      osc.frequency.setValueAtTime(from, time);
      osc.frequency.exponentialRampToValueAtTime(to, time + duration * .46);
      this.shape(osc, out, time, duration, peak, attack);
      osc.start(time);
      osc.stop(time + duration);
    }
    air(out, time, from, to, duration, peak, attack = .003) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .85;
      filter.frequency.setValueAtTime(from, time);
      filter.frequency.exponentialRampToValueAtTime(to, time + duration * .55);
      src.connect(filter);
      this.shape(filter, out, time, duration, peak, attack);
      src.start(time, between(0, 1 - duration), duration);
    }

    sample(out, time, key, level, speed) {
      const c = this.ctx;
      const start = () => {
        const buffer = this.samples[key];
        if (!buffer || c !== this.ctx || !this.audible || c.currentTime - time > .17) return;
        const src = c.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = speed;
        const gain = c.createGain();
        gain.gain.value = level;
        src.connect(gain).connect(out);
        src.start(Math.max(time, c.currentTime));
      };
      if (this.samples[key]) start();
      else this.ready.then(start);
    }

    // intensity 0..1, pan -1..1. The screen glass has fixed resonant
    // frequencies, while the object hitting the glass varies in pitch.
    play(name, intensity = .7, pan = 0) {
      if (!this.audible) return;
      name = crisisCues[name] || name;
      const c = this.ctx;
      const t = c.currentTime;
      const power = clamp(intensity);
      if (!power || t - this.last[name] < (gaps[name] || .06)) return;
      if (name === 'step' && t - this.last.land < .21) return;
      this.last[name] = t;
      const voice = ['gasp', 'yelp', 'scream', 'sigh', 'plea', 'breath'].includes(name);
      if (voice && name !== 'scream' && t < this.voiceUntil) return;
      const out = c.createGain();
      out.gain.value = Math.sqrt(power) * (t < this.voiceUntil && !voice ? .62 : 1);
      const spatial = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      const x = clamp(pan, -1, 1) * .76;
      if (spatial.pan) spatial.pan.value = x;
      out.connect(spatial).connect(this.bus);
      if (voice || name === 'crack' || name === 'impact' || name === 'step' || name === 'land') spatial.connect(this.room);

      const speed = between(.93, 1.08);
      const hit = (key, level, rate = speed, dt = 0) => this.sample(out, t + dt, key, level, rate);
      const ring = (hz, end, seconds, gain, dt = 0, rise = .002) =>
        this.tone(out, t + dt, hz, end, seconds, gain, rise);
      const noise = (hz, end, seconds, gain, dt = 0, rise = .003) =>
        this.air(out, t + dt, hz, end, seconds, gain, rise);
      const glass = (level) => {
        ring(1056, 1052, .27, level);
        ring(1722, 1720, .18, level * (.38 + power * .3));
        ring(3092, 3086, .13, level * .28);
      };
      switch (name) {
        case 'step':
        case 'land': {
          // A heel strikes first, then the sole rolls onto the floor.
          // When landing, the two contacts are closer and carry more weight.
          const landing = name === 'land';
          const roll = landing ? between(.019, .038) : between(.055, .082);
          const weight = landing ? 1.75 : 1;
          noise(2700 * speed, 680, .047, between(.078, .112) * weight, 0, .001);
          noise(590 * speed, 134, .127, .142 * weight);
          ring((landing ? 138 : 174) * speed, 77, landing ? .212 : .148, .070 * weight);
          noise(1450 * speed, 365, .083, .074 * weight, roll);
          ring(138 * speed, 68, .139, .036 * weight, roll, .005);
          hit('cloth', between(.013, .026) * weight, between(1.64, 2.05), roll * .5);
          break;
        }
        case 'tap':
          hit('knock', .18);
          ring(349 * speed, 194, .123, .155);
          glass(.063);
          break;
        case 'poke':
          ring(476 * speed, 142, .118, .18);
          noise(1940, 830, .09, .094);
          hit('cloth', .13, speed * 1.75);
          glass(.024);
          break;
        case 'grab':
          hit('cloth', .43, speed * 1.34);
          hit('chain', .15, speed * 1.31, .043);
          noise(560, 215, .18, .19, 0, .026);
          break;
        case 'throw':
          if (spatial.pan) {
            spatial.pan.setValueAtTime(-x * .35, t);
            spatial.pan.linearRampToValueAtTime(x, t + .17);
          }
          noise(280, 1760, .32, .22, 0, .062);
          noise(1590, 140, .31, .28, .065, .026);
          hit('cloth', .19, speed * 1.58);
          break;
        case 'impact':
          hit('thud', .57, speed * (1.22 - .32 * power));
          hit('knock', .12 + .14 * power, .78 * speed);
          if (power > .35) hit('chain', .13 * power, speed, .058);
          ring(148, 47, .32, .21);
          noise(800, 174, .138, .14);
          glass(.044 * power);
          break;
        case 'shake':
          hit('chain', .25, speed);
          hit('cloth', .25, 1.36 * speed);
          for (const dt of [0, .132, .239]) {
            noise(1220, 370, .17, .18, dt, .027);
            ring(226 * speed, 82, .138, .106, dt + .018);
          }
          break;
        case 'crack':
          hit('crack', .72);
          noise(5120, 1330, .095, .21);
          glass(.085);
          for (let i = 0; i < 9; i++) {
            const hz = between(1880, 5900);
            const dt = i * i * .005 + between(.004, .024);
            ring(hz, hz * .995, between(.102, .47), .037 / (1 + i * .24), dt);
          }
          break;
        case 'tear':
          hit('rip', .89, speed * .87);
          hit('cloth', .33, speed, .08);
          hit('chain', .21, speed, .414);
          for (let i = 0; i < 16; i++) {
            noise(between(1850, 4260), 920, .076, between(.045, .16), i * .023 + between(0, .012));
          }
          break;
        case 'tick':
          ring(1560 * speed, 740, .023, .026);
          noise(3300, 1100, .025, .021);
          break;
        case 'send':
          ring(540, 1220, .11, .084);
          noise(2200, 1250, .055, .09);
          break;
        case 'comfort':
          ring(655, 796, .51, .083, 0, .04);
          ring(1309, 1594, .46, .02, 0, .052);
          noise(2110, 730, .54, .065, 0, .089);
          break;
        case 'overload':
          ring(139, 36, .98, .31, 0, .058);
          ring(2123, 2029, .92, .026, .047, .088);
          noise(328, 6050, .63, .13, 0, .12);
          for (const dt of [.013, .092, .264, .336]) {
            noise(3290, 470, .118, .16, dt);
            ring(220, 91, .133, .16, dt);
          }
          break;
        case 'gasp':
        case 'yelp': {
          const strong = name === 'yelp' || power > .82;
          this.gaspIndex = !this.gaspIndex;
          hit(strong ? 'yelp' : this.gaspIndex ? 'gasp1' : 'gasp2', strong ? .45 : .48, speed);
          this.voiceUntil = t + .46;
          break;
        }
        case 'plea':
        case 'breath':
        case 'sigh':
          hit(name === 'sigh' ? 'sigh' : 'breath', .68, speed * .94);
          this.voiceUntil = t + (name === 'sigh' ? .78 : 1.31);
          break;
        case 'scream':
          hit('scream', .39, between(.91, .98));
          this.voiceUntil = t + 1.46;
          break;
      }
    }
    dispose() {
      document.removeEventListener('visibilitychange', this.visibility);
      clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
      this.ctx?.close().catch(() => {});
      this.ctx = null;
      this.last = Object.create(null);
      this.voiceUntil = 0;
    }
  }
  window.MiraAudio = MiraAudio;
})();
