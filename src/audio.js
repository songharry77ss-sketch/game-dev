const clamp = value => Math.max(0, Math.min(1, value))
const gears = [13.8, 23.6, 34.4, 46, 60, 76]
const smooth = (param, value, now, tau = 0.06) => param.setTargetAtTime(value, now, tau)

function wave(ctx, harmonics) {
  const real = new Float32Array(64), imag = new Float32Array(64)
  for (const [n, weight] of harmonics) imag[n] = weight
  return ctx.createPeriodicWave(real, imag)
}

export class Sound {
  constructor() {
    this.muted = false
    this.gear = 0
    this.step = 0
    this.nextHorn = this.nextImpact = this.shiftEnd = 0
    this.lastUpdate = -1
  }

  // Create the graph on a user gesture. Older browsers can play silently.
  enable() {
    if (this.muted) return
    try {
      if (!this.ctx) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Context) return
        this.ctx = new Context({ latencyHint: 'interactive' })
        this.init()
        this.volume()
        document.addEventListener('visibilitychange', () => this.volume())
      }
      if (this.ctx.state !== 'running') return this.ctx.resume().catch(() => {})
    } catch {
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  mute(value) {
    this.muted = Boolean(value)
    this.volume()
  }

  volume() {
    if (!this.ctx) return
    smooth(this.master.gain, this.muted || document.hidden ? 0 : 0.64, this.ctx.currentTime, 0.025)
  }

  init() {
    const c = this.ctx
    this.master = c.createGain()
    this.master.gain.value = 0
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.knee.value = 8
    limiter.ratio.value = 5
    this.master.connect(limiter).connect(c.destination)

    // Reuse a stereo noise bed for the road, engine intake and distant city.
    this.noise = c.createBuffer(2, c.sampleRate * 3, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = this.noise.getChannelData(ch)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const source = c.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    source.start()
    const layer = (type, hz, q, input = source, out = this.master) => {
      const filter = c.createBiquadFilter()
      filter.type = type
      filter.frequency.value = hz
      filter.Q.value = q
      const amp = c.createGain()
      amp.gain.value = 0
      input.connect(filter).connect(amp).connect(out)
      return { frequency: filter.frequency, volume: amp.gain }
    }
    this.city = layer('lowpass', 480, 0)
    // Each side has a separate stereo road wash and low engine component.
    this.passing=[-.75,.75].map(side=>{
      const out=c.createStereoPanner()
      out.pan.value=side
      out.connect(this.master)
      return {rubber:layer('bandpass',780,.72,source,out),engine:layer('bandpass',130,1.8,source,out)}
    })
    this.tires = layer('bandpass', 470, 0.57)
    this.wind = layer('lowpass', 200, 0)
    this.slip = layer('bandpass', 1070, 7)
    this.intake = layer('bandpass', 210, 1.5)

    // One oscillator cycle spans two crank revolutions. Six firing pulses
    // and the weaker bank and exhaust harmonics share a single phase.
    this.motor = c.createOscillator()
    this.motor.setPeriodicWave(wave(c, [
      [2, 0.07], [3, 0.42], [5, 0.08], [6, 1], [7, 0.09], [9, -0.35],
      [12, 0.69], [15, 0.24], [18, -0.44], [24, 0.28], [30, 0.15], [36, -0.09],
    ]))
    this.motor.frequency.value = 820 / 120
    this.exhaust = layer('lowpass', 235, -2, this.motor)
    this.motor.start()
    this.hornWave = wave(c, [[1, 1], [2, 0.72], [3, 0.37], [4, 0.14], [5, -0.09]])
  }

  update(dt, player, actors=[], heading=player.yaw) {
    if (!this.ctx || this.muted || document.hidden) return
    const now = this.ctx.currentTime
    const car = player.mode === 'car'
    const pace = Math.abs(player.speed || 0)
    if (!car && player.grounded && this.airborne) {
      this.burst(112,.3,.16)
      this.burst(775,.13,.07,.04)
    }
    this.airborne = !car && player.grounded === false
    if (!car && player.grounded !== false && pace > 0.4) {
      const cadence=pace>2 ? 1.38+.062*pace : .79+Math.min(1.7,pace)*.123
      this.step += Math.min(dt, 0.1) * 2 * cadence * Math.min(1,pace/.75)
      if (this.step >= 1) {
        this.step %= 1
        this.burst(160 + Math.random() * 35, 0.23, 0.115)
        this.burst(1370 + Math.random() * 240, 0.056, 0.095, 0.025)
      }
    } else this.step = 0

    // Target ramps smooth over variable frame intervals.
    if (now - this.lastUpdate < 0.024) return
    this.lastUpdate = now
    const speed = car ? pace : 0
    const gas = car && player.gas && !player.braking ? 1 : 0
    // Attenuate with distance. Radial velocity lowers the pitch as a car passes.
    for(let side=0;side<2;side++){
      let hiss=0,hum=0,weighted=0
      for(const a of actors){
        if(!a.width)continue
        const dx=a.x-player.x,dz=a.z-player.z,d=Math.max(1,Math.hypot(dx,dz))
        const pan=(dx*Math.cos(heading)-dz*Math.sin(heading))/d
        const gain=(1+(side?pan:-pan))*.5*clamp((24-d)/12)/(1+d*.22)
        const rate=clamp(a.speed/16),bus=a.width>2.2
        const approach=a.speed*(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw))/d
        const level=gain*(.14+.86*rate)*(bus?1.55:1)
        hiss+=gain*rate
        hum+=level
        weighted+=level*((bus?84:122)+74*rate)*343/(343-approach)
      }
      const {rubber,engine}=this.passing[side]
      const cabin=car?.31:1
      smooth(rubber.volume,Math.min(.48,hiss*.27)*cabin,now,.09)
      smooth(engine.volume,Math.min(.64,hum*.48)*cabin,now,.09)
      smooth(engine.frequency,hum?weighted/hum:140,now,.095)
    }
    const road = clamp(speed / 42)
    const nearRoad = 1 - clamp(Math.min(Math.abs(player.x), Math.abs(player.z)) / 90)
    const city = (car ? 0.064 : 0.11) * (0.64 + 0.36 * nearRoad)
    smooth(this.city.volume, city * (1 + 0.15 * Math.sin(now * 0.72)), now, 0.3)
    smooth(this.city.frequency, 470 + 95 * Math.sin(now * 0.43), now, 0.35)
    smooth(this.wind.volume, car ? .39*road**1.7 : clamp(-player.vy/43)*.42, now, 0.17)
    smooth(this.tires.volume, 0.18 * Math.sqrt(road), now)
    smooth(this.tires.frequency, 330 + 470 * road, now)
    const slip = clamp((speed - 7) / 18) * clamp((player.braking ? 0.63 : 0) +
      Math.max(0, Math.abs(player.steer || 0) - 0.48) * 1.7)
    smooth(this.slip.volume, slip * 0.61, now, 0.04)
    smooth(this.slip.frequency, 920 + 340 * slip + Math.sin(now * 31) * 55, now, 0.03)

    const last = this.gear
    if (!car || speed < 3 || player.speed < 0) this.gear = 0
    else if (now >= this.shiftEnd) {
      if (last < gears.length - 1 && speed > gears[last] * (gas ? 1 : 0.84)) this.gear++
      else if (last > 0 && speed < gears[last - 1] * 0.72) this.gear--
    }
    if (last !== this.gear) this.shiftEnd = now + 0.19
    const load = gas * clamp(1 - (this.shiftEnd - now) * 8)
    const rpm = Math.min(6400, 820 + 4840 * speed / gears[this.gear] +
      load * (540 + 440 * Math.exp(-speed / 3))) + Math.sin(now * 8.3) * 14 + Math.sin(now * 19.1) * 6
    smooth(this.motor.frequency, rpm / 120, now, gas ? 0.082 : 0.14)
    smooth(this.exhaust.frequency, 125 + rpm * (0.16 + 0.09 * load), now)
    smooth(this.exhaust.volume, car ? 0.048 + 0.084 * load + rpm * 0.000008 : 0, now)
    smooth(this.intake.frequency, 95 + rpm * 0.092, now)
    smooth(this.intake.volume, car ? 0.065 + 0.18 * load : 0, now)
  }

  // Each transient has a short attack to avoid discontinuities and owns
  // only the nodes between its source and the shared output.
  play(source, peak, duration, delay, filter, hold = 0) {
    const c = this.ctx
    const at = c.currentTime + delay
    const amp = c.createGain()
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(peak, at + 0.006)
    if (hold) amp.gain.setValueAtTime(peak, at + hold)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    const output = filter ? source.connect(filter) : source
    output.connect(amp).connect(this.master)
    source.onended = () => { source.disconnect(); filter?.disconnect(); amp.disconnect() }
    if (filter) source.start(at, Math.random() * 2)
    else source.start(at)
    source.stop(at + duration)
  }

  burst(hz, gain, duration, delay = 0) {
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = 0.76
    this.play(source, gain, duration, delay, filter)
  }

  tone(start, end, gain, duration, delay = 0, horn = false) {
    const source = this.ctx.createOscillator()
    if (horn) source.setPeriodicWave(this.hornWave)
    const at = this.ctx.currentTime + delay
    source.frequency.setValueAtTime(start, at)
    source.frequency.exponentialRampToValueAtTime(end, at + duration * 0.62)
    this.play(source, gain, duration, delay, null, horn ? 0.19 : 0)
  }

  horn() {
    if (!this.ctx || this.muted || this.ctx.currentTime < this.nextHorn) return
    this.nextHorn = this.ctx.currentTime + 0.34
    this.tone(405, 398, 0.14, 0.32, 0, true)
    this.tone(502, 493, 0.12, 0.33, 0.006, true)
  }

  impact(volume = 1) {
    if (!this.ctx || this.muted || this.ctx.currentTime < this.nextImpact || volume <= 0) return
    this.nextImpact = this.ctx.currentTime + 0.18
    const v = clamp(volume)
    this.tone(137, 38, 0.52 * v, 0.41)
    this.burst(510, 1.65 * v, 0.33)
    this.burst(2350, 0.66 * v, 0.21, 0.025)
    this.burst(270, 0.9 * v, 0.26, 0.09)
  }

  door() {
    if (!this.ctx || this.muted) return
    this.burst(1950, 0.42, 0.09)
    this.burst(340, 1.34, 0.21, 0.083)
    this.tone(122, 64, 0.36, 0.24, 0.084)
    this.burst(1300, 0.2, 0.085, 0.11)
  }

  goal() {
    if (!this.ctx || this.muted) return
    this.tone(1130, 1100, 0.104, 0.85)
    this.tone(2841, 2820, 0.034, 0.49)
    this.burst(3800, 0.065, 0.34)
  }
}
