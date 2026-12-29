import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  YEAR, ERAS, JOBS, POWERS, PRIORITIES, TRAITS, UPGRADES, LAWS, CONDITIONS, ruleActive,
  getCost, getStats, getPerson, createWorld, advance, cast, powerCost,
  setLaw, editPerson, upgrade
} from '../src/sim.js'

test('a settled village starts in spring with working families and progresses in real time', () => {
  const w = createWorld(42)
  const { year, season, capacity, population, progress } = getStats(w)
  assert.deepEqual([year, season, population, capacity, progress], [1, '봄', 20, 28, 0])
  assert.equal(new Set(w.people.map(p => p.id)).size, population)
  assert.equal(new Set(w.people.map(p => p.name)).size, population)
  assert.deepEqual(POWERS.map(p => p.id), ['life', 'bless', 'rain', 'bolt', 'fire', 'meteor'])
  for (const item of [...ERAS, ...JOBS, ...POWERS, ...PRIORITIES, ...TRAITS, ...LAWS, ...UPGRADES, ...CONDITIONS]) {
    assert.ok(item.name && item.id && item.desc)
  }
  for (const p of w.people) {
    assert.ok(JOBS.some(job => job.id === p.job))
    assert.ok(TRAITS.some(trait => trait.id === p.trait))
    assert.ok(p.history.length > 0)
    for (const id of p.parents) assert.ok(getPerson(w, id).children.includes(p.id))
  }
  const { faith, food, wood, knowledge } = w
  const { faithRate, foodRate, woodRate, knowledgeRate } = getStats(w)
  advance(w, 1)
  assert.equal(w.faith, faith + faithRate)
  assert.equal(w.food, food + foodRate)
  assert.equal(w.wood, wood + woodRate)
  assert.equal(w.knowledge, knowledge + knowledgeRate)
  advance(w, 14)
  assert.equal(getStats(w).season, '여름')
  advance(w, 45)
  assert.equal(getStats(w).year, 2)
  assert.equal(getStats(w).season, '봄')
})

test('offline progression exactly matches a live session with a JSON save mid-year', () => {
  const original = createWorld(13)
  let w = createWorld(13)
  for (let i = 0; i < 262; i++) advance(w, .25)
  w = JSON.parse(JSON.stringify(w))
  advance(w, 534.5)
  advance(original, 600)
  assert.deepEqual(w, original)
  const copy = structuredClone(w)
  for (const invalid of [0, NaN, -1, Infinity, '200']) advance(w, invalid)
  assert.deepEqual(copy, w)
})

test('individual choices persist, while automatic roles respond to social policy', () => {
  const w = createWorld(88)
  const [a, b, c] = w.people
  assert.equal(editPerson(w, a.id, { name: '빛나', job: 'priest', trait: 'devout', priority: 'rest' }).ok, true)
  assert.equal(a.auto, false)
  assert.equal(editPerson(w, b.id, { priority: 'wisdom' }).ok, true)
  assert.equal(b.job, 'scholar')
  assert.equal(editPerson(w, c.id, { priority: 'family' }).ok, true)
  assert.equal(c.job, 'farmer')
  setLaw(w, 'focus', 'wood')
  advance(w, YEAR)
  // A resident may be eating or resting when the village reassigns jobs.
  const wood = w.people.filter(p => p.job === 'woodcutter').length
  setLaw(w, 'focus', 'faith')
  assert.ok(w.people.filter(p => p.job === 'woodcutter').length < wood)
  for (let i = 0; i < 4; i++) advance(w, YEAR)
  assert.equal(a.name, '빛나')
  assert.equal(a.trait, 'devout')
  assert.equal(a.job, 'priest')
  assert.equal(b.job, 'scholar')
  assert.equal(c.job, 'farmer')
  assert.equal(editPerson(w, a.id, { auto: true }).ok, true)
  assert.equal(a.job, 'healer')
  assert.equal(a.history[0].year, getStats(w).year)
})

test('a seasonal rule overrides either an automatic role or a manual trade until spring', () => {
  const w = createWorld(19)
  const [a, b] = w.people
  editPerson(w, a.id, { priority: 'faith', condition: 'winter', thenJob: 'healer' })
  editPerson(w, b.id, { job: 'scholar', condition: 'winter', thenJob: 'farmer' })
  assert.deepEqual([a.auto, a.job, b.auto, b.job], [true, 'priest', false, 'scholar'])
  for (let i = 0; i < 45 * 60; i++) advance(w, 1 / 60)
  assert.equal(getStats(w).season, '겨울')
  assert.ok(ruleActive(w, a))
  assert.deepEqual([a.job, a.baseJob, b.job, b.baseJob], ['healer', 'priest', 'farmer', 'scholar'])
  // Changing the manual role during winter must not dismiss the override.
  editPerson(w, b.id, { job: 'woodcutter' })
  assert.deepEqual([b.job, b.baseJob], ['farmer', 'woodcutter'])
  const restored = JSON.parse(JSON.stringify(w))
  advance(restored, 15)
  assert.equal(getStats(restored).season, '봄')
  assert.deepEqual(restored.people.slice(0, 2).map(p => p.job), ['priest', 'woodcutter'])
})

test('threshold rules immediately redirect production and release workers after recovery', () => {
  const w = createWorld(34)
  const [a, b, c] = w.people
  const food = getStats(w).foodRate
  editPerson(w, b.id, { condition: 'food', thenJob: 'farmer' })
  assert.equal(b.job, 'farmer')
  assert.ok(getStats(w).foodRate > food)
  advance(w, 60)
  assert.ok(!ruleActive(w, b))
  assert.equal(b.job, b.baseJob)
  editPerson(w, a.id, { condition: 'unhappy', thenJob: 'scholar' })
  editPerson(w, c.id, { condition: 'faith', thenJob: 'priest' })
  w.faith = 60
  cast(w, 'bolt', a.id)
  assert.equal(a.job, 'scholar')
  assert.equal(c.job, 'priest')
  cast(w, 'bless', a.id)
  assert.equal(a.job, a.baseJob)
  advance(w, 30)
  assert.ok(!ruleActive(w, c))
  assert.equal(c.job, c.baseJob)
})

test('parenting rules use living minor children and never require minors to work', () => {
  const w = createWorld(34)
  const a = w.people[0], child = getPerson(w, a.children[0])
  editPerson(w, a.id, { condition: 'children', thenJob: 'healer', job: 'farmer' })
  assert.equal(a.job, 'healer')
  editPerson(w, child.id, { condition: 'food', thenJob: 'scholar' })
  assert.equal(ruleActive(w, child), false)
  cast(w, 'meteor', child.id)
  cast(w, 'meteor', child.id)
  assert.ok(getPerson(w, child.id).diedAt != null)
  assert.equal(a.job, 'farmer')
  assert.equal(ruleActive(w, a), false)
})

test('older saves adopt safe rule defaults, disabling rules restores the base job', () => {
  const w = createWorld(89)
  for (const p of w.people) {
    delete p.condition
    delete p.thenJob
    delete p.baseJob
  }
  const a = w.people[0]
  assert.equal(ruleActive(w, a), false)
  advance(w, 1)
  assert.deepEqual([a.baseJob, a.condition, a.thenJob], [a.job, 'none', 'farmer'])
  const copy = structuredClone(w)
  assert.equal(editPerson(w, a.id, { condition: 'invalid', thenJob: 'healer' }).ok, false)
  assert.equal(editPerson(w, a.id, { condition: 'food', thenJob: 'invalid' }).ok, false)
  assert.deepEqual(copy, w)
  editPerson(w, a.id, { condition: 'food', thenJob: 'priest' })
  assert.equal(a.job, 'priest')
  editPerson(w, a.id, { condition: 'none' })
  assert.equal(a.job, copy.people[0].job)
})

test('natural birth records both parents and respects each person’s veto and the birth law', () => {
  const w = createWorld(56)
  const [a] = w.people
  editPerson(w, a.id, { fertile: false })
  advance(w, 24)
  assert.equal(w.births, 1)
  const child = w.people.at(-1)
  assert.equal(child.age, 0)
  assert.equal(child.parents.length, 2)
  assert.ok(!child.parents.includes(a.id))
  for (const id of child.parents) {
    const parent = getPerson(w, id)
    assert.ok(parent.children.includes(child.id))
    assert.ok(parent.history[0].text.includes(child.name))
  }
  setLaw(w, 'birth', 'forbid')
  advance(w, YEAR * 16)
  assert.equal(w.births, 1)
  assert.equal(child.age, 16)
  assert.ok(child.history.some(e => e.text.includes('어른')))
  advance(w, YEAR * 100)
  assert.equal(w.people.length, 0)
  assert.equal(w.deaths, 21)
  assert.equal(getPerson(w, child.id).cause, '노환')
  assert.ok(getPerson(w, child.id).diedAt > 0)
})

test('birth incentives increase the number of young villagers in early years', () => {
  const a = createWorld(102), b = createWorld(102)
  setLaw(b, 'birth', 'encourage')
  advance(a, 150)
  advance(b, 150)
  assert.ok(b.births > a.births)
  assert.ok(b.food < a.food)
})

test('a blessing protects one villager, not a nearby unblessed target, and wears off', () => {
  const w = createWorld(12)
  const [a, b, c] = w.people
  w.faith = 1000
  const base = getStats(w).foodRate
  cast(w, 'bless', a.id)
  assert.ok(getStats(w).foodRate > base)
  const faith = w.faith
  cast(w, 'meteor', a.id, [a.id, a.id, b.id, -1])
  assert.equal(w.faith, faith - powerCost(w, 'meteor'))
  assert.equal(a.health, 1)
  assert.equal(b.health, 0)
  assert.equal(c.health, 100)
  assert.equal(a.partnerId, null)
  assert.equal(w.deaths, 1)
  assert.equal(getPerson(w, b.id).cause, '운석')
  assert.equal(getPerson(w, b.id).diedAt, 0)
  advance(w, YEAR * 2)
  assert.equal(a.blessedUntil, w.time)
  cast(w, 'meteor', a.id)
  assert.equal(w.deaths, 2)
})

test('rain heals the selected area and increases harvest, fire hits each inhabitant once', () => {
  const w = createWorld(95)
  const [a, b] = w.people
  cast(w, 'bolt', a.id)
  assert.equal(a.health, 35)
  assert.ok(a.admittedUntil > w.time)
  assert.equal(a.stunnedUntil, a.admittedUntil)
  const wood = w.wood
  cast(w, 'fire', b.id, [b.id, b.id])
  assert.equal(b.health, 60)
  assert.equal(w.wood, wood * .8)
  const food = getStats(w).foodRate
  cast(w, 'rain', null, [a.id])
  assert.equal(a.health, 70)
  assert.equal(a.stunnedUntil, a.admittedUntil)
  assert.equal(a.activity, 'hospital')
  assert.equal(b.health, 60)
  assert.ok(getStats(w).foodRate > food)
  advance(w, 45)
  assert.equal(w.rainUntil, w.time)
  assert.equal(w.casts, 3)
})

test('destruction can empty the world, which the player can re-found for free', () => {
  const w = createWorld(50)
  cast(w, 'meteor')
  cast(w, 'meteor')
  assert.equal(w.people.length, 0)
  w.faith = 0
  advance(w, YEAR * 8)
  assert.equal(w.people.length, 0)
  assert.equal(powerCost(w, 'life'), 0)
  const a = cast(w, 'life'), b = cast(w, 'life')
  assert.ok(a.ok && b.ok && a.personId !== b.personId)
  assert.notEqual(getPerson(w, a.personId).sex, getPerson(w, b.personId).sex)
  assert.equal(cast(w, 'life').ok, false)
  advance(w, YEAR * 5)
  assert.ok(w.people.length > 2)
  assert.ok(w.faith > 0)
})

test('construction spends stock but preserves discovery progress and enforces upgrade caps', () => {
  const w = createWorld(2)
  const { capacity, progress } = getStats(w)
  const cost = getCost(w, 'house')
  assert.equal(upgrade(w, 'house').ok, true)
  assert.equal(cost.knowledge, 0)
  assert.equal(w.knowledge, 0)
  assert.equal(w.wood, 85 - cost.wood)
  assert.ok(getCost(w, 'house').wood > cost.wood)
  assert.equal(getStats(w).capacity, capacity + 6)
  assert.equal(getStats(w).progress, progress)
  assert.equal(upgrade(w, 'house').ok, false)
  w.wood = w.knowledge = 1e6
  const initial = getStats(w)
  for (const spec of UPGRADES) {
    while (w.upgrades[spec.id] < spec.max) assert.ok(upgrade(w, spec.id).ok)
    const before = w.wood
    assert.equal(upgrade(w, spec.id).ok, false)
    assert.equal(w.wood, before)
  }
  const after = getStats(w)
  for (const rate of ['foodRate', 'knowledgeRate', 'faithRate']) assert.ok(after[rate] > initial[rate])
  assert.equal(after.progress, progress)
})

test('invalid orders are atomic and do not charge faith or append misleading history', () => {
  const w = createWorld(88)
  const copy = structuredClone(w)
  for (const action of [
    cast(w, 'bless'), cast(w, 'bolt', -1), cast(w, 'invalid'), setLaw(w, 'bad', 'x'),
    setLaw(w, 'birth', 'off'), editPerson(w, 1, { name: '준', job: 'nonsense' }),
    editPerson(w, 1, { name: ' ' }), editPerson(w, 1, { name: '<b>x</b>' }),
    editPerson(w, 1, { priority: '__proto__' }), upgrade(w, 'nope')
  ]) assert.ok(!action.ok && action.message)
  assert.deepEqual(w, copy)
})

test('eight idle hours span generations without demographic collapse, corrupt numbers or unbounded history', () => {
  const w = createWorld(322)
  advance(w, 8 * 3600)
  const stats = getStats(w)
  assert.equal(w.era, ERAS.length - 1)
  assert.equal(stats.progress, 1)
  assert.equal(stats.nextEra, null)
  assert.ok(w.births > 100 && w.deaths > 100)
  assert.ok(w.people.length > 20 && w.people.length <= stats.capacity)
  assert.ok(w.logs.length <= 120 && w.dead.length <= 320)
  assert.ok(JSON.stringify(w).length < 500000)
  for (const p of w.people) {
    assert.ok(p.health > 0 && p.health <= 100)
    assert.ok(p.happiness >= 0 && p.happiness <= 100)
    if (p.partnerId) assert.equal(getPerson(w, p.partnerId).partnerId, p.id)
    assert.ok(p.history.length <= 16)
  }
  for (const n of [w.wood, w.knowledge, w.food, w.faith, w.time]) assert.ok(Number.isFinite(n) && n >= 0)
  assert.ok(w.logs.every((log, index) => index === 0 || w.logs[index - 1].time >= log.time))
})
