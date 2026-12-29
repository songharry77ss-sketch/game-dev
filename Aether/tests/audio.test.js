import test from 'node:test'
import assert from 'node:assert/strict'
import { createAudio } from '../src/audio.js'

const settle = () => new Promise(resolve => setImmediate(resolve))

// Leave decoding under the test's control so a click can occur before, after
// or during a download. No audio files, network or output devices are used.
function fixture(t, blocked = false) {
  const requests = [], sounds = [], decoders = new Map()
  let now = 0, visibility
  function stub(name, value) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior)
      else delete globalThis[name]
    })
  }
  stub('document', {
    hidden: false,
    addEventListener(event, cb) {
      if (event === 'visibilitychange') visibility = cb
    }
  })
  stub('performance', { now: () => now })
  stub('fetch', async url => {
    const name = url.slice(2, -4)
    requests.push(name)
    return { ok: true, arrayBuffer: async () => name }
  })
  stub('AudioContext', class {
    state = blocked ? 'suspended' : 'running'
    get currentTime() { return now / 1000 }
    async resume() {
      if (blocked) throw Error('Waiting for interaction')
      this.state = 'running'
    }
    async suspend() { this.state = 'suspended' }
    decodeAudioData(name, ready, fail) { decoders.set(name, { ready, fail }) }
    createGain() {
      return {
        gain: { setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} },
        connect: node => node, disconnect() {}
      }
    }
    createBufferSource() {
      return {
        loopStart: 0, playbackRate: {}, connect: node => node, disconnect() {},
        start(time, offset, length) {
          sounds.push({ name: this.buffer.name, offset, length, end: this.loopEnd })
        },
        stop() { this.onended?.() }
      }
    }
  })
  return {
    audio: createAudio(), requests, sounds,
    async finish(name, ok = true) {
      await settle()
      const decoder = decoders.get(name)
      assert.ok(decoder, name + ' requested')
      decoders.delete(name)
      if (ok) decoder.ready({ name })
      else decoder.fail(Error('Missing recording'))
      await settle()
    },
    hide(on) { document.hidden = on; visibility() },
    allow() { blocked = false },
    elapse(ms) { now += ms }
  }
}

test('The two loops start once, effects and village song load only on demand', async t => {
  const {audio, requests, sounds, finish} = fixture(t)
  audio.setMusic(true)
  audio.setSfx(true)
  assert.deepEqual(requests, [])
  audio.unlock()
  audio.unlock()
  assert.deepEqual(requests, ['ambience','music'])
  await finish('ambience')
  await finish('music')
  assert.deepEqual(sounds.map(s => [s.name, s.offset, s.end]), [['ambience',1,73],['music',0,undefined]])
  audio.play('fire')
  assert.equal(sounds.at(-1).offset, 80)
  audio.sing('first')
  audio.sing('first')
  assert.deepEqual(requests, ['ambience','music','hearth'])
  await finish('hearth')
  assert.equal(sounds.at(-1).name, 'hearth')
  audio.sing(null)
  audio.setMusic(false)
  audio.setMusic(true)
  assert.equal(sounds.length, 4)
})

test('An initial tap survives decoding and following taps use the same buffer', async t => {
  const {audio, requests, sounds, finish} = fixture(t)
  audio.play('click')
  assert.equal(requests[0], 'sfx')
  assert.equal(sounds.length, 0)
  await finish('sfx')
  assert.deepEqual(sounds.map(s => [s.offset, s.length]), [[0, .2]])
  audio.play('life')
  assert.equal(sounds.at(-1).offset, .25)
  assert.equal(requests.filter(name => name === 'sfx').length, 1)
})

test('A power replaces an outstanding click and plays only once when either buffer arrives', async t => {
  const {audio, sounds, finish} = fixture(t)
  audio.play('click')
  audio.play('bolt')
  audio.play('click')
  await finish('ambience')
  await finish('sfx')
  assert.deepEqual(sounds.map(s => s.offset), [1,75])
})

test('Expired, muted and background cues never replay on return', async t => {
  const {audio, sounds, finish, elapse, hide} = fixture(t)
  audio.play('click')
  elapse(500)
  await finish('sfx')
  audio.sing('choir')
  audio.setMusic(false)
  await finish('hearth')
  audio.sing(null)
  hide(true)
  audio.play('click')
  await finish('ambience')
  assert.deepEqual(sounds, [])
  hide(false)
  await settle()
  assert.deepEqual(sounds.map(s => s.name), ['ambience'])
})

test('Blocked playback makes no requests and muted pending effects stay silent', async t => {
  const {audio, requests, sounds, allow, finish, elapse} = fixture(t, true)
  audio.play('click')
  await settle()
  assert.deepEqual(requests, [])
  elapse(1000)
  allow()
  audio.unlock()
  await settle()
  assert.deepEqual(requests, ['ambience','music'])
  audio.play('rain')
  audio.setSfx(false)
  await finish('sfx')
  audio.setSfx(true)
  assert.deepEqual(sounds, [])
})

test('A failed effect decode can retry on the next request', async t => {
  const {audio, requests, sounds, finish} = fixture(t)
  audio.play('bless')
  await finish('sfx', false)
  audio.play('click')
  await finish('sfx')
  assert.equal(requests.filter(name => name === 'sfx').length, 2)
  assert.deepEqual(sounds.map(s => s.offset), [0])
})

test('A tap can unlock a pending power, even if only its outdoor version loads', async t => {
  const {audio, sounds, allow, finish} = fixture(t, true)
  audio.play('meteor')
  await settle()
  allow()
  audio.play('click')
  await finish('sfx', false)
  await finish('ambience')
  assert.deepEqual(sounds.map(s => s.offset), [1,85])
})

test('Disabled channels make no requests and a cancelled song stays cancelled', async t => {
  const {audio, requests, sounds, finish} = fixture(t)
  audio.setMusic(false)
  audio.setSfx(false)
  audio.unlock()
  audio.play('click')
  audio.sing('group')
  assert.deepEqual(requests, [])
  audio.setMusic(true)
  assert.deepEqual(requests, ['music','hearth'])
  audio.sing(null)
  await finish('hearth')
  assert.deepEqual(sounds, [])
})
