// Keep both sources relative to the entry page, even when installed in a subdirectory.
const urls = { music: './music.mp3', sfx: './sfx.mp3' }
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

export function createAudio() {
  let ctx, soundtrack, background, effects
  let music = true, sfx = true
  const buffers = {}
  const loading = new Set()

  function load(name) {
    if (buffers[name] || loading.has(name)) return
    loading.add(name)
    fetch(urls[name])
      .then(response => {
        if (!response.ok) throw Error('Missing audio')
        return response.arrayBuffer()
      })
      .then(bytes => new Promise((resolve, reject) => ctx.decodeAudioData(bytes, resolve, reject)))
      .then(buffer => {
        buffers[name] = buffer
        if (name === 'music') startMusic()
      })
      .catch(() => loading.delete(name)) // Offline loads can retry after a sound toggle.
  }

  function startMusic() {
    if (!buffers.music || !music || soundtrack || document.hidden) return
    soundtrack = ctx.createBufferSource()
    soundtrack.buffer = buffers.music
    soundtrack.loop = true
    soundtrack.connect(background)
    soundtrack.start()
  }

  function sync() {
    if (!ctx) return
    if (document.hidden) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {})
      return
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    background.gain.setTargetAtTime(music ? 0.28 : 0, ctx.currentTime, 0.07)
    effects.gain.setTargetAtTime(sfx ? 1 : 0, ctx.currentTime, 0.01)
    if (sfx) load('sfx')
    if (music) {
      load('music')
      startMusic()
    }
  }

  function unlock() {
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio || typeof document === 'undefined') return
      try { ctx = new Audio() } catch { return }
      background = ctx.createGain()
      background.gain.value = 0
      background.connect(ctx.destination)
      effects = ctx.createGain()
      effects.connect(ctx.destination)
      document.addEventListener('visibilitychange', sync)
      sync()
    } else if (ctx.state !== 'running') sync()
  }

  function play(id) {
    if (!sfx || !Object.hasOwn(cues, id)) return
    unlock()
    if (!buffers.sfx || document.hidden) return
    const [offset, length, level] = cues[id]
    const source = ctx.createBufferSource()
    source.buffer = buffers.sfx
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(level, now)
    gain.gain.setValueAtTime(level, now + length * 0.8)
    gain.gain.linearRampToValueAtTime(0, now + length)
    source.connect(gain).connect(effects)
    source.start(now, offset, length)
  }

  return {
    unlock, play,
    setMusic(on) { music = Boolean(on); sync() },
    setSfx(on) { sfx = Boolean(on); sync() },
  }
}
