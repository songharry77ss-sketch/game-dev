import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance, editPerson, upgrade, cast, setLaw, getPerson } from '../src/sim.js'
import { catchUp, defaults, load, pack, save, unpack } from '../src/save.js'
import { esc } from '../src/hud.js'

const now = 1800000000000
const clock = t => t.mock.method(Date, 'now', () => now)

test('a new island round-trips with preferences and without silently advancing the clock', t => {
  clock(t)
  const w = createWorld(42)
  const prefs = { ...defaults, name: '별바다', speed: 5, music: false, names: true }
  const raw = pack(w, prefs)
  assert.deepEqual(unpack(raw), { w, prefs, at: now })
  assert.deepEqual(unpack('\uFEFF' + raw), { w, prefs, at: now })
  const old = JSON.parse(raw)
  old.at -= 86400000
  assert.deepEqual(unpack(JSON.stringify(old)).w, w)
})

test('a save from before personal rules keeps jobs, then acquires the new defaults', () => {
  const w = createWorld(844)
  editPerson(w, 1, { job: 'healer' })
  cast(w, 'meteor', 2)
  for (const p of [...w.people, ...w.dead]) {
    delete p.baseJob
    delete p.condition
    delete p.thenJob
  }
  const saved = unpack(pack(w, { music: false }))
  assert.deepEqual(saved.prefs, { ...defaults, music: false })
  assert.equal(getPerson(saved.w, 2).diedAt, 0)
  advance(saved.w, 60)
  const p = getPerson(saved.w, 1)
  assert.deepEqual([p.job, p.baseJob, p.condition, p.thenJob], ['healer', 'healer', 'none', 'farmer'])
  assert.deepEqual(unpack(pack(saved.w, saved.prefs)).w, saved.w)
})

test('edited roles, family, deaths, active effects and optional fields survive export and replay', () => {
  const w = createWorld(712)
  setLaw(w, 'birth', 'encourage')
  upgrade(w, 'house')
  setLaw(w, 'focus', 'wisdom')
  advance(w, 46.25)
  assert.ok(w.births > 0)
  editPerson(w, 1, { name: '라희', job: 'healer', trait: 'brave', condition: 'winter', thenJob: 'priest' })
  cast(w, 'bless', 1)
  cast(w, 'meteor', 2)
  cast(w, 'rain', null, [1, 4])
  cast(w, 'life')
  assert.equal(getPerson(w, 1).job, 'priest')
  assert.equal(getPerson(w, 2).cause, '운석')
  const prefs = { ...defaults, extraOption: true }
  const saved = unpack(pack(w, prefs))
  assert.deepEqual(saved.w, w)
  assert.deepEqual(saved.prefs, prefs)
  advance(w, 600)
  advance(saved.w, 600)
  assert.deepEqual(saved.w, w)
})

test('even a completely depopulated island can be saved and rebuilt', () => {
  const w = createWorld(4)
  cast(w, 'meteor')
  cast(w, 'meteor')
  assert.equal(w.people.length, 0)
  advance(w, 100)
  const restored = unpack(pack(w, defaults)).w
  assert.equal(restored.dead.length, 20)
  assert.equal(cast(restored, 'life').ok, true)
  assert.equal(restored.people[0].id, 21)
  assert.deepEqual(unpack(pack(restored, defaults)).w, restored)
})

test('invalid world values and untrusted data in raw panel fields are rejected before use', () => {
  const raw = pack(createWorld(15), defaults)
  const invalid = '저장 파일을 확인해 주세요.'
  for (const source of ['', null, 'null', '[]', '{', ' '.repeat(2500001)]) {
    assert.throws(() => unpack(source), { message: invalid })
  }
  const edits = [
    d => d.version++, d => { d.at = -1 }, d => { d.w.seed = 0 }, d => { d.w.nextId = 3 },
    d => { d.w.people[0].id = 2 }, d => { d.w.people[0] = null }, d => { d.w.people[0].history = [] },
    d => { d.w.people[0].partnerId = '2' }, d => { d.w.people[1].partnerId = 7 },
    d => { d.w.people[0].parents = [1] }, d => { d.w.people[0].children = ['17'] },
    d => { d.w.people[0].sex = '<잘못된 정보>' }, d => { d.w.people[0].age = '31' },
    d => { d.w.people[0].auto = 1 }, d => { d.w.people[0].health = 101 },
    d => { d.w.people[0].diedAt = 0 }, d => { d.w.people[0].trait = {} },
    d => { d.w.people[0].job = 'unknown' }, d => { d.w.people[0].condition = 'unknown' },
    d => { d.w.people[0].baseJob = 0 }, d => { d.w.people[0].thenJob = false },
    d => { d.w.logs[0].type = {} }, d => { d.w.logs[0].season = '<계절>' },
    d => { d.w.logs[0].year = '1' }, d => { d.w.logs[0].personId = '1' },
    d => { d.w.upgrades = null }, d => { d.w.upgrades.house = '2' }, d => { d.w.laws = [] },
    d => { d.w.births = '0' }, d => { d.w.casts = -1 }, d => { d.w.era = 999 },
    d => { cast(d.w, 'meteor', 1); d.w.dead[0].cause = '<알 수 없음>' },
    d => { cast(d.w, 'meteor', 1); d.w.dead[0].history = [] }
  ]
  for (const edit of edits) {
    const data = JSON.parse(raw)
    edit(data)
    assert.throws(() => unpack(JSON.stringify(data)), { message: invalid }, String(edit))
  }
})

test('free-text labels retain their value and are escaped at display time', () => {
  const w = createWorld(53)
  const raw = '<별&"\'>'
  w.people[0].name = w.logs[0].text = w.people[0].history[0].text = raw
  const saved = unpack(pack(w, { name: raw, speed: 99, paused: 'true' }))
  for (const label of [saved.prefs.name, saved.w.people[0].name, saved.w.logs[0].text, saved.w.people[0].history[0].text]) {
    assert.equal(label, raw)
    assert.equal(esc(label), '&lt;별&amp;&quot;&#39;&gt;')
  }
  assert.equal(saved.prefs.speed, 1)
  assert.equal(saved.prefs.paused, false)
})

test('catch-up skips pauses, disabled progression and clock reversals, preserving fractions on resume', t => {
  clock(t)
  const w = createWorld(75), copy = structuredClone(w)
  for (const [prefs, at] of [
    [{ ...defaults, paused: true }, now - 90000],
    [{ ...defaults, offline: false }, now - 90000],
    [defaults, now + 90000], [defaults, NaN], [defaults, -1]
  ]) assert.equal(catchUp(w, prefs, at), undefined)
  assert.deepEqual(w, copy)
  const fast = { ...defaults, speed: 5 }
  assert.equal(catchUp(w, fast, now - 625), undefined)
  assert.equal(catchUp(w, fast, now - 500), undefined)
  advance(copy, 1.125)
  assert.deepEqual(w, copy)
  assert.equal(catchUp(w, fast, now - 60000).duration, '1분')
  assert.equal(catchUp(w, fast, now - 3660000).duration, '1시간 1분')
})

test('eight hours is the offline ceiling and the summary matches the actual simulated state', t => {
  clock(t)
  const w = createWorld(322), copy = structuredClone(w)
  const r = catchUp(w, { ...defaults, speed: 5 }, now - 24 * 3600 * 1000)
  advance(copy, 8 * 3600)
  assert.deepEqual(w, copy)
  assert.equal(r.duration, '8시간')
  const stats = Object.fromEntries(r.stats)
  assert.equal(stats['인구'], '20명 → ' + w.people.length + '명')
  assert.equal(stats['출생 / 사망'], w.births + '명 / ' + w.deaths + '명')
  assert.equal(stats['신앙'], '+' + (Math.floor(w.faith) - 125).toLocaleString('en-US'))
  assert.ok(w.dead.length === 320 && w.deaths > 320)
  assert.deepEqual(unpack(pack(w, defaults)).w, w)
})

test('browser storage round-trip, malformed records and denied access keep the UI usable', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let file
  const store = { getItem: () => file, setItem: (_, raw) => { file = raw } }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  })
  const fresh = load()
  assert.equal(fresh.failed, undefined)
  assert.equal(save(fresh.w, fresh.prefs), true)
  assert.deepEqual(load().w, fresh.w)
  file = 'not JSON'
  assert.ok(load().failed)
  assert.equal(file, 'not JSON')
  store.getItem = store.setItem = () => { throw Error('storage blocked') }
  assert.equal(save(fresh.w, fresh.prefs), false)
  assert.ok(load().failed)
})
