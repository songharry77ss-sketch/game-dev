// Keep the sources relative to the entry page, even when installed in a subdirectory.
const urls = { music: './music.mp3', sfx: './sfx.mp3', ambience: './ambience.mp3', hearth: './hearth.mp3' }
// [onset, duration, gain] in the single sound-effects recording.
const cues = {
  click: [0, 0.2, 0.26],
  life: [0.25, 0.93, 0.56],
  bless: [1.25, 1.95, 0.53],
  rain: [3.25, 2.7, 0.67],
  bolt: [6, 1.98, 0.71],
  fire: [8, 2.48, 0.66],
  meteor: [10.5, 1.95, 0.75],
  upgrade: [12.5, 1.72, 0.56],
}

// The field recording loops between matching samples inside its one-second
// handles. Longer outdoor effects occupy the rest of the same audio file.
const islandCues = {
  bolt: [75, 4.9, 0.62],
  fire: [80, 4.9, 0.58],
  meteor: [85, 4.9, 0.65],
}

export function createAudio() {
  let ctx, background, nature, effects
  let music = true, sfx = true
  let performer = null, wanted = null, lastSong = null, nextChorus = 0
  let pendingEffect = null
  const buffers = {}
  const loops = {}
  const loading = new Set()

  function load(name) {
    if (buffers[name] || loading.has(name) || typeof fetch !== 'function') return
    loading.add(name)
    fetch(urls[name])
      .then(response => {
        if (!response.ok) throw Error('Missing audio')
        return response.arrayBuffer()
      })
      .then(bytes => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)))
      .then(buffer => {
        loading.delete(name)
        buffers[name] = buffer
        if (name === 'hearth') sing(wanted)
        else if (name !== 'sfx') startLoop(name)
        if (name === 'sfx' || name === 'ambience') flushEffect()
      })
      .catch(() => {
        loading.delete(name) // Retry on the next request.
        // A pending outdoor sound can still use the field recording.
        if (name === 'sfx' && !(loading.has('ambience') && Object.hasOwn(islandCues, pendingEffect?.id))) pendingEffect = null
      })
  }

  function startLoop(name) {
    const ambient = name === 'ambience'
    if (!buffers[name] || loops[name] || !(ambient ? sfx : music) || document.hidden) return
    const source = ctx.createBufferSource()
    source.buffer = buffers[name]
    source.loop = true
    if (ambient) {
      source.loopStart = 1
      source.loopEnd = 73
    }
    source.connect(ambient ? nature : background)
    source.start(0, source.loopStart)
    loops[name] = source
  }

  // One ensemble for the entire village. A second singer joins the phrase
  // in progress instead of stacking a second copy of the same instrument.
  function sing(key, requested = false) {
    wanted = key
    if (!ctx) return
    if (!music || !key) {
      if (performer) {
        performer.level.gain.setTargetAtTime(0, ctx.currentTime, .105)
        performer.src.stop(ctx.currentTime + .5)
        performer = null
        background.gain.setTargetAtTime(music ? .065 : 0, ctx.currentTime, .35)
      }
      lastSong = null
      return
    }
    if (performer || lastSong === key || document.hidden || ctx.state !== 'running' || (!requested && ctx.currentTime < nextChorus)) return
    if (!buffers.hearth) { load('hearth'); return }
    const src = ctx.createBufferSource(), level = ctx.createGain()
    src.buffer = buffers.hearth
    level.gain.value = .21
    src.connect(level).connect(ctx.destination)
    performer = {src,level}
    lastSong = key
    nextChorus = ctx.currentTime + 24
    background.gain.setTargetAtTime(.007, ctx.currentTime, .12)
    src.onended = () => {
      src.disconnect()
      level.disconnect()
      if (performer?.src !== src) return
      performer = null
      background.gain.setTargetAtTime(music ? .065 : 0, ctx.currentTime, .38)
    }
    src.start()
  }

  function sync() {
    if (!ctx) return
    if (!sfx || document.hidden) pendingEffect = null
    if (document.hidden) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {})
      return
    }
    // An automatic simulation event may run before the first user gesture.
    // Defer the downloads until playback has actually been unlocked.
    if (ctx.state !== 'running') {
      if (ctx.state !== 'closed') ctx.resume().then(() => {
        if (ctx.state === 'running') sync() // Recheck visibility and settings after the gesture.
      }).catch(() => {})
      return
    }
    background.gain.setTargetAtTime(music ? performer ? .007 : .065 : 0, ctx.currentTime, 0.07)
    nature.gain.setTargetAtTime(sfx ? 0.105 : 0, ctx.currentTime, 0.12)
    effects.gain.setTargetAtTime(sfx ? 1 : 0, ctx.currentTime, 0.01)
    flushEffect()
    if (sfx) {
      load('ambience')
      startLoop('ambience')
    }
    if (music) {
      load('music')
      startLoop('music')
    }
    sing(wanted)
  }

  function unlock() {
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio || typeof document === 'undefined') return
      try { ctx = new Audio() } catch { return }
      background = ctx.createGain()
      background.gain.value = 0
      background.connect(ctx.destination)
      nature = ctx.createGain()
      nature.gain.value = 0
      nature.connect(ctx.destination)
      effects = ctx.createGain()
      effects.connect(ctx.destination)
      document.addEventListener('visibilitychange', sync)
      sync()
    } else if (ctx.state !== 'running') sync()
  }

  function play(id) {
    if (!sfx || !Object.hasOwn(cues, id) || typeof document === 'undefined' || document.hidden) return
    // Keep at most one cue during the initial decode. A tap should not replace
    // the sound of a power, and an overdue tap should never play on its own.
    const now = performance.now()
    const keepPower = id === 'click' && pendingEffect && pendingEffect.id !== 'click' && pendingEffect.until > now
    if (!keepPower) pendingEffect = { id, until: now + (id === 'click' ? 180 : 700) }
    if (ctx?.state === 'running') flushEffect()
    else unlock()
    if (!ctx) pendingEffect = null
  }

  function flushEffect() {
    if (!pendingEffect) return
    const { id, until } = pendingEffect
    if (!sfx || document.hidden || performance.now() > until) {
      pendingEffect = null
      return
    }
    if (ctx.state !== 'running') return
    const outdoor = buffers.ambience && Object.hasOwn(islandCues, id)
    const buffer = outdoor ? buffers.ambience : buffers.sfx
    if (!buffer) { load('sfx'); return }
    pendingEffect = null
    const [offset, length, level] = outdoor ? islandCues[id] : cues[id]
    const source = ctx.createBufferSource()
    source.buffer = buffer
    if (outdoor) source.playbackRate.value = 0.94 + Math.random() * 0.1
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(level, now)
    gain.gain.setValueAtTime(level, now + length * 0.8)
    gain.gain.linearRampToValueAtTime(0, now + length)
    source.connect(gain).connect(effects)
    source.start(now, offset, length)
  }

  return {
    unlock, play, sing,
    setMusic(on) { music = Boolean(on); sync() },
    setSfx(on) { sfx = Boolean(on); sync() },
  }
}
