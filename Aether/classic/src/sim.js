// The clock and RNG are part of the save. Offline play advances the same
// one-second steps as live play, independent of display refresh rate.
export const YEAR = 60
export const SEASONS = ['봄', '여름', '가을', '겨울']
export const POWERS = [
  { id: 'life', name: '생명 창조', cost: 20, radius: 0, desc: '아이나 성인을 빚어냅니다. 탄생 전에 이름과 성격을 정할 수 있어요. 주민이 2명 미만이면 무료입니다.' },
  { id: 'bless', name: '축복', cost: 10, radius: 0, desc: '한 사람의 건강과 행복을 채웁니다. 2년 동안 생산량이 두 배가 되고 죽음을 피합니다.' },
  { id: 'rain', name: '단비', cost: 18, radius: 110, desc: '범위 안의 주민을 치료하고 45초 동안 섬 전체의 수확량을 두 배로 늘립니다.' },
  { id: 'bolt', name: '벼락', cost: 12, radius: 0, desc: '한 사람에게 피해 65를 주고 8초 동안 일을 멈추게 합니다.' },
  { id: 'fire', name: '화염', cost: 25, radius: 70, desc: '범위 안에 피해 40을 주고 비축한 목재의 20%를 태웁니다.' },
  { id: 'meteor', name: '운석', cost: 55, radius: 130, desc: '범위 안에 피해 120을 주고 비축한 식량과 목재의 30%를 없앱니다.' }
]
export const JOBS = [
  { id: 'farmer', name: '농부', desc: '밭을 일궈 식량을 생산합니다.' },
  { id: 'woodcutter', name: '나무꾼', desc: '숲에서 건설에 필요한 목재를 모읍니다.' },
  { id: 'priest', name: '사제', desc: '기도를 올려 신앙을 모읍니다.' },
  { id: 'scholar', name: '학자', desc: '지식을 쌓아 문명을 발전시킵니다.' },
  { id: 'healer', name: '치유사', desc: '주민 모두의 건강 회복을 돕습니다.' }
]
export const TRAITS = [
  { id: 'diligent', name: '근면함', desc: '모든 일의 효율이 25% 높습니다.' },
  { id: 'kind', name: '상냥함', desc: '주변의 행복을 높이며 치유에 능합니다.' },
  { id: 'curious', name: '호기심', desc: '학자로 일할 때 지식을 60% 더 얻습니다.' },
  { id: 'devout', name: '독실함', desc: '언제나 기도하며 사제로 일할 때 신앙을 60% 더 얻습니다.' },
  { id: 'brave', name: '용감함', desc: '재앙으로 받는 피해와 행복 감소가 30% 줄어듭니다.' }
]
export const PRIORITIES = [
  { id: 'village', name: '공동체', desc: '마을의 필요에 맞춰 일합니다.' },
  { id: 'family', name: '가족', desc: '농사를 선호하고 자녀를 두 배 자주 얻습니다.' },
  { id: 'faith', name: '신앙', desc: '사제를 선호하고 매일 기도로 신앙을 더합니다.' },
  { id: 'wisdom', name: '탐구', desc: '학자를 선호하고 여가에 지식을 쌓습니다.' },
  { id: 'rest', name: '안식', desc: '치유사를 선호합니다. 일은 25% 줄이고 건강과 행복을 돌봅니다.' }
]
export const CONDITIONS = [
  { id: 'none', name: '사용 안 함', desc: '원래 직업을 유지합니다.' },
  { id: 'food', name: '식량 부족', desc: '주민 한 명당 식량이 10 미만일 때' },
  { id: 'faith', name: '신앙 부족', desc: '마을의 신앙이 50 미만일 때' },
  { id: 'winter', name: '겨울', desc: '겨울이 시작되어 봄이 오기 전까지' },
  { id: 'unhappy', name: '행복 저하', desc: '자신의 행복이 60 미만일 때' },
  { id: 'children', name: '육아 중', desc: '16세 미만인 자녀가 있을 때' }
]
export const LAWS = [
  {
    id: 'birth', name: '탄생', desc: '새 생명을 맞는 방식을 정합니다.',
    options: [
      { id: 'free', name: '자유', desc: '식량과 주거 공간이 충분하면 새 생명이 태어납니다.' },
      { id: 'encourage', name: '장려', desc: '가족들이 아이를 두 배 자주 얻습니다. 출산 시 식량 10을 더 나눠 줍니다.' },
      { id: 'forbid', name: '금지', desc: '자연 출산과 이주를 막습니다. 세월이 흐르면 마을이 사라질 수 있습니다.' }
    ]
  },
  {
    id: 'work', name: '노동', desc: '일하고 쉬는 시간을 정합니다.',
    options: [
      { id: 'normal', name: '균형', desc: '일상적인 속도로 일하고 쉽니다.' },
      { id: 'hard', name: '혹사', desc: '생산량을 45% 높이지만 행복이 낮아지고 건강이 나빠집니다.' },
      { id: 'festival', name: '축제', desc: '생산량이 20% 줄고 행복과 건강이 높아집니다.' }
    ]
  },
  {
    id: 'focus', name: '진로', desc: '직업을 스스로 고르는 주민에게 적용됩니다.',
    options: [
      { id: 'balance', name: '자립', desc: '식량을 확보하고 다양한 직업에 고르게 종사합니다.' },
      { id: 'faith', name: '숭배', desc: '농사 다음으로 사제의 길을 권합니다.' },
      { id: 'wisdom', name: '학문', desc: '농사 다음으로 학자의 길을 권합니다.' },
      { id: 'wood', name: '개척', desc: '농사 다음으로 목재 수집을 권합니다.' }
    ]
  }
]
export const UPGRADES = [
  { id: 'house', name: '주택', desc: '거주 가능한 인구가 6명 늘어납니다.', wood: 45, knowledge: 10, max: 5 },
  { id: 'farm', name: '농장', desc: '기본 식량 생산량이 25% 늘어납니다.', wood: 55, knowledge: 15, max: 5 },
  { id: 'temple', name: '신전', desc: '기본 신앙 획득량이 25% 늘어납니다.', wood: 65, knowledge: 20, max: 5 },
  { id: 'library', name: '도서관', desc: '기본 지식 획득량이 25% 늘어납니다.', wood: 80, knowledge: 30, max: 5 },
  { id: 'clinic', name: '치유소', desc: '건강 회복이 빨라지고 수명이 3년 늘어납니다.', wood: 75, knowledge: 25, max: 5 }
]
export const ERAS = [
  { id: 'hamlet', name: '개척 시대', threshold: 0, desc: '첫 정착민들이 모여 작은 마을을 이루었습니다.' },
  { id: 'village', name: '농경 시대', threshold: 100, desc: '관개 기술을 익혔습니다. 정원 8명 추가, 생산량 10% 증가' },
  { id: 'town', name: '수공업 시대', threshold: 500, desc: '장인들이 공방을 세웠습니다. 정원 8명 추가, 생산량 10% 증가' },
  { id: 'city', name: '도시 시대', threshold: 1800, desc: '새로운 도시가 자라납니다. 정원 8명 추가, 생산량 10% 증가' },
  { id: 'kingdom', name: '황금 시대', threshold: 6000, desc: '섬에 왕국이 탄생했습니다. 정원 8명 추가, 생산량 10% 증가' }
]

const names = ('하람 소라 다온 나래 가온 아린 시온 루나 이안 미르 서진 하늘 단우 별하 라온 여울 태오 도아 은우 이슬 ' +
  '온유 가람 찬솔 윤슬 다솜 이든 아라 한결 지유 우진 새봄 진우 보람 산들 누리 호수 단비 해솔 솔비 서우 ' +
  '시우 다인 재하 동하 윤재 서아 여름 로운 아윤 하랑 채원 하늬 유진 다혜 리안 신우 리아 선유 우림 유나 ' +
  '이수 다해 소담 하온 서준 설아 가을 소율 다현 우주 담이 유하 연우 예나 은호 윤서 시아 예준 태양 예솔 ' +
  '은별 해준 채윤 새벽 지안 민호 다희 은찬 하루 아람 겨울 하진 지오 호연 나봄 해나 고운 이솔 채아 윤호').split(' ')
const clamp = (n, min = 0, max = 100) => Math.min(max, Math.max(min, n))
const find = (items, id) => items.find(item => item.id === id)
const yearOf = time => Math.floor(time / YEAR) + 1
const seasonOf = time => Math.floor(time / (YEAR / 4)) % 4
const capacity = w => 28 + 8 * w.era + 6 * w.upgrades.house
const ok = (message, personId) => ({ ok: true, message, personId })
const fail = message => ({ ok: false, message })
const particle = (name, pair) => {
  const end = name.charCodeAt(name.length - 1) - 0xac00
  return name + pair[end >= 0 && end <= 11171 && end % 28 ? 0 : 1]
}
function random(w) {
  let n = w.seed
  n ^= n << 13
  n ^= n >>> 17
  n ^= n << 5
  w.seed = n >>> 0
  return w.seed / 4294967296
}
const pick = (w, list) => list[Math.floor(random(w) * list.length)]

function log(w, type, text, personId = null) {
  w.logs.unshift({ time: w.time, year: yearOf(w.time), season: SEASONS[seasonOf(w.time)], type, text, personId })
  if (w.logs.length > 120) w.logs.length = 120
}
function remember(w, person, text) {
  person.history.unshift({ year: yearOf(w.time), text })
  if (person.history.length > 16) person.history.length = 16
}
export function getPerson(w, id) {
  return find(w.people, id) ?? find(w.dead, id)
}
function giveName(w) {
  const taken = new Set(w.people.map(p => p.name))
  const available = names.filter(name => !taken.has(name))
  return available.length ? pick(w, available) : '별아이 ' + w.nextId
}
function addPerson(w, sex, age, { name, job, trait, parents = [], origin } = {}) {
  const p = {
    id: w.nextId++, name: name ?? giveName(w), age, sex,
    bornAt: w.time - age * YEAR - (age > 0 ? Math.floor(random(w) * YEAR) : 0),
    lifespan: 70 + Math.floor(random(w) * 18),
    job: job ?? pick(w, JOBS).id, auto: true, trait: trait ?? pick(w, TRAITS).id,
    health: 100, happiness: 75 + Math.floor(random(w) * 16),
    priority: 'village', fertile: true, condition: 'none', thenJob: 'farmer',
    blessedUntil: 0, stunnedUntil: 0, partnerId: null,
    parents: parents.map(a => a.id), children: [], history: [], lastBirth: -YEAR * 2
  }
  p.baseJob = p.job
  w.people.push(p)
  remember(w, p, origin)
  for (const parent of parents) parent.children.push(p.id)
  return p
}
function marry(w, a, b, initial = false) {
  a.partnerId = b.id
  b.partnerId = a.id
  remember(w, a, particle(b.name, '과와') + ' 가족이 되었습니다.')
  remember(w, b, particle(a.name, '과와') + ' 가족이 되었습니다.')
  if (!initial) log(w, 'event', particle(a.name, '과와') + ' ' + particle(b.name, '이가') + ' 가정을 꾸렸습니다.', a.id)
}

export function createWorld(seed = Math.random() * 4294967296) {
  const w = {
    time: 0, seed: (seed >>> 0) || 1, nextId: 1, era: 0,
    faith: 125, food: 160, wood: 85, knowledge: 20, totalKnowledge: 20,
    rainUntil: 0, births: 0, deaths: 0, casts: 0, nextBirth: 24, nextEvent: 48,
    people: [], dead: [], logs: [],
    laws: Object.fromEntries(LAWS.map(law => [law.id, law.options[0].id])),
    upgrades: Object.fromEntries(UPGRADES.map(u => [u.id, 0]))
  }
  const ages = [32, 31, 29, 26, 38, 37, 46, 44, 21, 22, 54, 61, 18, 25, 23, 18, 12, 7, 9, 5]
  const jobs = [0, 2, 1, 3, 0, 4, 1, 0, 2, 0, 3, 4, 1, 0, 3, 1, 0, 3, 2, 4]
  const traits = [0, 3, 4, 2, 1, 1, 0, 4, 3, 1, 2, 0, 0, 4, 3, 2, 4, 1, 2, 0]
  for (let i = 0; i < ages.length; i++) {
    const parents = i < 16 ? [] : w.people.slice((i - 16) * 2, (i - 15) * 2)
    addPerson(w, i % 2 ? '여' : '남', ages[i], {
      name: names[i], parents, job: JOBS[jobs[i]].id, trait: TRAITS[traits[i]].id,
      origin: '첫 정착민들과 함께 섬에 도착했습니다.'
    })
  }
  for (let i = 0; i < 8; i += 2) marry(w, w.people[i], w.people[i + 1], true)
  log(w, 'event', '첫 정착민 20명이 섬에 터를 잡았습니다.')
  log(w, 'bless', '주민들이 첫 기도를 올렸습니다. 신앙 +125')
  return w
}

export function getCost(w, id) {
  const spec = find(UPGRADES, id)
  if (!spec) return null
  const scale = 1.9 ** w.upgrades[id]
  return { wood: Math.round(spec.wood * scale), knowledge: Math.round(spec.knowledge * scale) }
}
export function upgrade(w, id) {
  const spec = find(UPGRADES, id)
  if (!spec) return fail('알 수 없는 시설입니다.')
  if (w.upgrades[id] >= spec.max) return fail('이미 최고 단계입니다.')
  const cost = getCost(w, id)
  if (w.wood < cost.wood || w.knowledge < cost.knowledge) return fail('목재나 지식이 부족합니다.')
  w.wood -= cost.wood
  w.knowledge -= cost.knowledge
  w.upgrades[id]++
  const message = spec.name + ' ' + w.upgrades[id] + '단계 완공'
  log(w, 'upgrade', message)
  return ok(message)
}

export function setLaw(w, key, value) {
  const rule = find(LAWS, key)
  const option = rule && find(rule.options, value)
  if (!option) return fail('선택할 수 없는 법입니다.')
  if (w.laws[key] === value) return ok('이미 시행 중인 법입니다.')
  w.laws[key] = value
  if (key === 'birth') w.nextBirth = w.time + (value === 'encourage' ? 10 : 24)
  if (key === 'focus' || key === 'work') assignJobs(w)
  const message = rule.name + ' 정책 변경 · ' + option.name
  log(w, 'law', message)
  return ok(message)
}
const preferred = { family: 'farmer', faith: 'priest', wisdom: 'scholar', rest: 'healer' }
export function ruleActive(w, p) {
  if (!p || p.age < 16 || p.diedAt != null) return false
  switch (p.condition) {
    case 'food': return w.food < 10 * w.people.length
    case 'faith': return w.faith < 50
    case 'winter': return seasonOf(w.time) === 3
    case 'unhappy': return p.happiness < 60
    case 'children': return w.people.some(child => child.age < 16 && child.parents.includes(p.id))
    default: return false
  }
}
// Jobs in a pre-rules save are the original jobs. Keep that normal choice
// distinct from the effective job, which the renderer and economy both use.
function refreshJobs(w) {
  for (const p of w.people) {
    p.condition ??= 'none'
    p.thenJob ??= 'farmer'
    p.baseJob ??= p.job
    p.job = ruleActive(w, p) ? p.thenJob : p.baseJob
  }
}
export function editPerson(w, id, changes) {
  const p = find(w.people, id)
  if (!p) return fail('이미 세상을 떠난 주민입니다.')
  const fields = {}
  if (changes.name !== undefined) {
    if (typeof changes.name !== 'string') return fail('이름을 입력해 주세요.')
    const name = changes.name.trim().replace(/\s+/g, ' ')
    if (!name || name.length > 12 || /[<>&"']/u.test(name)) return fail('특수 기호를 빼고 12자 이내로 입력해 주세요.')
    fields.name = name
  }
  for (const [key, list] of [['job', JOBS], ['trait', TRAITS], ['priority', PRIORITIES], ['condition', CONDITIONS], ['thenJob', JOBS]]) {
    if (changes[key] === undefined) continue
    if (!find(list, changes[key])) return fail('선택할 수 없는 설정입니다.')
    fields[key === 'job' ? 'baseJob' : key] = changes[key]
  }
  if (changes.job && changes.auto === undefined) fields.auto = false
  for (const key of ['auto', 'fertile']) {
    if (changes[key] === undefined) continue
    if (typeof changes[key] !== 'boolean') return fail('설정을 확인해 주세요.')
    fields[key] = changes[key]
  }
  if (changes.sex !== undefined) {
    if (!['남', '여'].includes(changes.sex)) return fail('성별을 확인해 주세요.')
    fields.sex = changes.sex
  }
  if (Object.keys(fields).every(key => fields[key] === p[key])) return ok('이미 적용된 설정입니다.', id)
  const formerName = p.name
  Object.assign(p, fields)
  if (p.auto && preferred[p.priority]) p.baseJob = preferred[p.priority]
  if (p.auto && p.priority === 'village' && (changes.priority || changes.auto)) assignJobs(w)
  refreshJobs(w)
  const details = []
  if (formerName !== p.name) details.push(formerName + ' → ' + p.name)
  if (fields.baseJob || fields.auto !== undefined) details.push(p.auto ? '직업 자율 선택' : find(JOBS, p.baseJob).name)
  if (fields.condition || fields.thenJob) {
    details.push(p.condition === 'none' ? '행동 규칙 해제' : find(CONDITIONS, p.condition).name + ' → ' + find(JOBS, p.thenJob).name)
  }
  if (fields.priority) details.push(find(PRIORITIES, p.priority).name + ' 우선')
  if (fields.trait) details.push(find(TRAITS, p.trait).name)
  if (fields.fertile !== undefined) details.push(p.fertile ? '출산 허용' : '출산 금지')
  if (fields.sex) details.push(fields.sex)
  remember(w, p, '신의 뜻에 따라 변화했습니다. ' + details.join(' · '))
  const message = p.name + '의 운명을 바꿨습니다.'
  log(w, 'law', message, id)
  return ok(message, id)
}
function die(w, person, cause) {
  const partner = find(w.people, person.partnerId)
  if (partner) {
    partner.partnerId = null
    partner.happiness = Math.max(0, partner.happiness - 20)
    remember(w, partner, '배우자 ' + particle(person.name, '을를') + ' 떠나보냈습니다.')
  }
  for (const id of person.children) {
    const child = find(w.people, id)
    if (child) remember(w, child, '부모 ' + particle(person.name, '을를') + ' 떠나보냈습니다.')
  }
  w.deaths++
  person.health = 0
  person.diedAt = w.time
  person.cause = cause
  remember(w, person, cause + ' · ' + person.age + '세에 세상을 떠났습니다.')
  log(w, 'death', particle(person.name, '이가') + ' 세상을 떠났습니다. ' + person.age + '세 · ' + cause, person.id)
  w.people.splice(w.people.indexOf(person), 1)
  w.dead.unshift(person)
  // Keep several generations of ancestors without unbounded localStorage growth.
  if (w.dead.length > 320) w.dead.length = 320
}
export function powerCost(w, id) {
  if (id === 'life' && w.people.length < 2) return 0
  return find(POWERS, id)?.cost
}
function newSex(w) {
  const men = w.people.reduce((n, p) => n + (p.sex === '남' ? 1 : -1), 0)
  if (Math.abs(men) >= 4 || (w.people.length === 1 && men)) return men > 0 ? '여' : '남'
  return random(w) < .5 ? '여' : '남'
}
export function cast(w, id, personId = null, personIds, origin = {}) {
  const power = find(POWERS, id)
  if (!power) return fail('알 수 없는 권능입니다.')
  const person = find(w.people, personId)
  if ((id === 'bless' || id === 'bolt') && !person) return fail('먼저 주민 한 명을 선택해 주세요.')
  if (id === 'life' && w.people.length >= capacity(w)) return fail('주택을 확장해야 더 많은 주민이 살 수 있습니다.')
  if (id === 'life' && origin.name && (typeof origin.name !== 'string' || !origin.name.trim() ||
    origin.name.length > 12 || /[<>&"']/u.test(origin.name))) return fail('이름을 12자 이내로 입력하고 특수 기호를 빼 주세요.')
  const cost = powerCost(w, id)
  if (w.faith < cost) return fail('신앙이 부족합니다.')
  w.casts++
  w.faith -= cost
  let message
  if (id === 'life') {
    const created = addPerson(w, ['남','여'].includes(origin.sex) ? origin.sex : newSex(w), origin.age === 0 ? 0 : 18, {
      name: origin.name?.trim() || undefined, trait: find(TRAITS,origin.trait)?.id,
      job: find(JOBS,origin.job)?.id, origin: '신이 직접 생명을 불어넣었습니다.'
    })
    if (find(JOBS,origin.job)) created.auto = false
    else if (w.people.length < 4) created.baseJob = 'farmer'
    created.happiness = 100
    personId = created.id
    message = '새 생명 ' + particle(created.name, '이가') + ' 눈을 떴습니다.'
  } else if (id === 'bless') {
    person.health = person.happiness = 100
    person.blessedUntil = w.time + YEAR * 2
    person.stunnedUntil = 0
    message = person.name + '에게 축복을 내렸습니다.'
    remember(w, person, '신의 축복을 받았습니다.')
  } else {
    const targets = id === 'bolt' ? [person] : Array.isArray(personIds)
      ? w.people.filter(p => personIds.includes(p.id)) : person ? [person] : w.people.slice()
    if (id === 'rain') {
      w.rainUntil = w.time + 45
      for (const p of targets) {
        p.health = clamp(p.health + 35)
        p.happiness = clamp(p.happiness + 15)
        p.stunnedUntil = 0
        remember(w, p, '단비를 맞고 기운을 차렸습니다.')
      }
      message = '단비가 내립니다. 45초 동안 수확량 두 배'
    } else {
      const damage = { bolt: 65, fire: 40, meteor: 120 }[id]
      if (id === 'fire') w.wood *= .8
      if (id === 'meteor') { w.food *= .7; w.wood *= .7 }
      const before = w.deaths
      for (const p of targets) {
        const hit = damage * (p.trait === 'brave' ? .7 : 1)
        p.health = Math.max(p.blessedUntil > w.time ? 1 : 0, p.health - hit)
        p.happiness = clamp(p.happiness - hit * .6)
        p.stunnedUntil = w.time + 8
        remember(w, p, power.name + ' · 신의 분노를 겪었습니다.')
        if (!p.health) die(w, p, power.name)
      }
      message = id === 'bolt' ? person.name + '에게 벼락을 내렸습니다.'
        : power.name + ' · 피해 ' + targets.length + '명 · ' + (id === 'fire' ? '목재 −20%' : '식량·목재 −30%')
      if (w.deaths > before) message += ' · 사망 ' + (w.deaths - before) + '명'
    }
  }
  refreshJobs(w)
  log(w, id, message, personId)
  return ok(message, personId)
}

// Residents can ask the player to intervene. An unanswered prayer simply
// expires, so the time away from the game is never treated as a punishment.
export const PRAYERS = [
  { name:'작은 잔치', question:'아이들이 모처럼 배불리 먹을 수 있게 창고를 열어 주세요.',
    yes:'식량 35를 나누고 모두의 행복을 15 높입니다.', pay:'food', cost:35, gift:'joy', value:15 },
  { name:'산길의 이정표', question:'숲에서 길을 잃는 이가 많아요. 갈림길마다 이정표를 세우고 싶어요.',
    yes:'목재 25를 쓰고 숲길을 개척해 지식 18을 얻습니다.', pay:'wood', cost:25, gift:'knowledge', value:18 },
  { name:'달빛 아래의 약초', question:'오늘 밤 약초가 꽃을 피워요. 길을 비춰 주시겠어요?',
    yes:'신앙 15를 써서 모두의 건강을 25 회복합니다.', pay:'faith', cost:15, gift:'health', value:25 },
  { name:'바다 너머에서', question:'뱃사람들이 먼 나라의 씨앗을 가져왔어요. 항해 지도를 나눠 줄까요?',
    yes:'지식 12를 쓰고 식량 80을 얻습니다.', pay:'knowledge', cost:12, gift:'food', value:80 },
  { name:'나무를 심는 날', question:'민둥산에 묘목을 심고 싶어요. 하루만 햇살을 내려 주세요.',
    yes:'신앙 20을 쓰고 목재 55를 얻습니다.', pay:'faith', cost:20, gift:'wood', value:55 },
]
export function pendingPrayer(w){
  const prayer=w.prayer
  if (!prayer || !Number.isInteger(prayer.type) || !PRAYERS[prayer.type] || !(prayer.due>w.time)) return null
  const p=find(w.people,prayer.personId)
  return p ? {person:p,request:PRAYERS[prayer.type]} : null
}
function ask(w){
  if (w.time < (w.nextPrayer ?? 14)) return
  const adults=w.people.filter(p=>p.age>=16)
  if (!adults.length) return
  const p=pick(w,adults)
  const type=w.nextPrayer==null?0:Math.floor(random(w)*PRAYERS.length)
  w.prayer={personId:p.id,type,due:w.time+100}
  w.nextPrayer=w.time+115
  log(w,'prayer',p.name+'의 기도 · '+PRAYERS[type].name,p.id)
}
export function answerPrayer(w,id,kind){
  const prayer=pendingPrayer(w)
  if (!prayer || prayer.person.id!==id) return fail('이미 끝난 기도입니다.')
  const {person,request:r}=prayer
  const accept=kind==='grant'
  if (accept && w[r.pay]<r.cost) return fail('기도에 응답할 자원이 부족합니다.')
  if (accept) {
    w[r.pay]-=r.cost
    if(r.gift==='joy'||r.gift==='health'){
      const key=r.gift==='joy'?'happiness':'health'
      for (const p of w.people) p[key]=clamp(p[key]+r.value)
    } else {
      w[r.gift]+=r.value
      if (r.gift==='knowledge') w.totalKnowledge+=r.value
    }
    person.happiness=100
    w.faith+=10
    remember(w,person,'기도가 이루어졌습니다. '+r.name)
  } else {
    person.happiness=clamp(person.happiness-35)
    person.stunnedUntil=Math.max(person.stunnedUntil,w.time+10)
    w.faith+=35
    remember(w,person,'기도에 응한 신이 시련을 내렸습니다.')
  }
  w.answers=(Number.isSafeInteger(w.answers)?w.answers:0)+1
  w.prayer=null
  w.nextPrayer=w.time+50
  refreshJobs(w)
  const message=person.name+'의 기도 · '+(accept?'소원 성취 · 신앙 +10':'시련 · 신앙 +35')
  log(w,'prayer',message,id)
  return ok(message,id)
}

const workFactor = w => w.laws.work === 'hard' ? 1.45 : w.laws.work === 'festival' ? .8 : 1
const skill = { scholar: 'curious', priest: 'devout', healer: 'kind' }
const focusJob = { faith: 'priest', wisdom: 'scholar', wood: 'woodcutter' }
// Every season, fill essential jobs first. Reassign a volunteer only when
// needed, preferring a villager with the corresponding talent or experience.
function assignJobs(w) {
  const adults = w.people.filter(p => p.age >= 16)
  const volunteers = []
  const f = workFactor(w) * (1 + .25 * w.upgrades.farm) * (1 + .1 * w.era)
  const hunger = w.food < 2 * w.people.length
  const farmers = Math.min(adults.length, Math.ceil(w.people.length * (hunger ? .41 : .26) / f))
  const others = adults.length - farmers
  const demand = {
    farmer: farmers, healer: Math.round(others * .14),
    scholar: others * .29, priest: others * .27, woodcutter: others * .30
  }
  const favored = focusJob[w.laws.focus]
  if (favored) {
    for (const key of ['scholar', 'priest', 'woodcutter']) demand[key] = others * (favored === key ? .56 : .15)
  }
  for (const p of adults) {
    p.baseJob ??= p.job
    if (p.auto && preferred[p.priority]) p.baseJob = preferred[p.priority]
    // A returning volunteer gets their old role back this season.
    if (ruleActive(w, p)) demand[p.thenJob]--
    else if (p.auto && p.priority === 'village' && p.job === p.baseJob) volunteers.push(p)
    else demand[p.baseJob]--
  }
  const jobs = Object.keys(demand)
  while (volunteers.length) {
    const id = demand.farmer > 0 ? 'farmer' : jobs.reduce((a, b) => demand[a] > demand[b] ? a : b)
    let best = 0, high = -1
    for (let i = 0; i < volunteers.length; i++) {
      const p = volunteers[i]
      const score = (p.job === id ? 3 : 0) + (p.trait === skill[id] ? 2 : 0) + (p.trait === 'diligent' ? 1 : 0)
      if (score > high) { high = score; best = i }
    }
    volunteers.splice(best, 1)[0].baseJob = id
    demand[id]--
  }
  refreshJobs(w)
}

function rates(w) {
  const n = w.people.length
  let health = 0, happiness = 0, care = 0, kindness = 0
  let worship = 0, research = 0, harvest = 0, timber = 0, foodNeed = 0
  const production = (1 + w.era * .1) * workFactor(w)
  for (const p of w.people) {
    health += p.health
    happiness += p.happiness
    foodNeed += p.age < 16 ? .065 : .115
    worship += .014 + p.happiness * .00015
    if (p.trait === 'kind') kindness++
    if (p.trait === 'devout') worship += .05
    if (p.priority === 'faith') worship += .12
    if (p.priority === 'wisdom') research += .065
    if (p.age < 16 || p.stunnedUntil > w.time) continue
    let output = production * (.25 + p.health * .0035 + p.happiness * .004)
    if (p.blessedUntil > w.time) output *= 2
    if (p.priority === 'rest') output *= .75
    if (p.trait === 'diligent') output *= 1.25
    if (p.trait === skill[p.job]) output *= 1.6
    switch (p.job) {
      case 'farmer': harvest += output * .59; break
      case 'woodcutter': timber += output * .21; break
      case 'priest': worship += output * .30; break
      case 'scholar': research += output * .16; break
      case 'healer': care += output; break
    }
  }
  const seasonal = [1.1, 1, 1.3, .7][seasonOf(w.time)]
  const foodRate = harvest * seasonal * (1 + w.upgrades.farm * .25) * (w.rainUntil > w.time ? 2 : 1) - foodNeed
  return {
    health: Math.round(health / (n || 1)), happiness: Math.round(happiness / (n || 1)),
    care: care / (n || 1), kindness: Math.min(8, 30 * kindness / (n || 1)),
    foodRate, woodRate: timber,
    faithRate: worship * (1 + .25 * w.upgrades.temple),
    knowledgeRate: research * (1 + .25 * w.upgrades.library)
  }
}
export function getStats(w) {
  const current = ERAS[w.era], next = ERAS[w.era + 1]
  return {
    ...rates(w),
    year: yearOf(w.time), season: SEASONS[seasonOf(w.time)],
    population: w.people.length, capacity: capacity(w),
    nextEra: next?.name ?? null,
    progress: next ? clamp((w.totalKnowledge - current.threshold) / (next.threshold - current.threshold), 0, 1) : 1
  }
}

function related(a, b) {
  return a.parents.includes(b.id) || b.parents.includes(a.id) || a.parents.some(id => b.parents.includes(id))
}
function matchCouple(w) {
  const available = w.people.filter(p => !p.partnerId && p.age >= 18 && p.age < 60)
  for (const a of available) {
    const b = available.find(b => b.sex !== a.sex && Math.abs(a.age - b.age) < 14 && !related(a, b))
    if (b) { marry(w, a, b); return }
  }
}

function tryBirth(w) {
  w.nextBirth = w.time + 12
  if (w.laws.birth === 'forbid' || w.people.length >= capacity(w) || w.food < w.people.length * 2) return
  const fee = w.laws.birth === 'encourage' ? 15 : 5
  if (w.food < fee) return
  const couples = []
  for (const a of w.people) {
    if (a.sex !== '여' || !a.fertile || a.age < 18 || a.age > 44 || !a.partnerId || a.health < 45 || a.happiness < 30) continue
    if (w.time - a.lastBirth < YEAR) continue
    const b = find(w.people, a.partnerId)
    if (!b || !b.fertile || b.age < 18 || b.age > 59 || b.health < 45 || b.happiness < 30) continue
    couples.push([a, b])
    if (a.priority === 'family' || b.priority === 'family') couples.push([a, b])
  }
  if (!couples.length) {
    // A generation without a mate can otherwise lead to unavoidable extinction.
    // Never undo a player's deliberate empty world or a ban on births.
    if (w.people.length && w.people.length < .8 * capacity(w) && w.people.some(p => p.fertile)) {
      const singles = w.people.filter(p => !p.partnerId && p.fertile && p.age >= 18 && p.age < 40)
      const sex = singles.length ? (singles[0].sex === '남' ? '여' : '남') : newSex(w)
      const immigrant = addPerson(w, sex, 20, { origin: '바다를 건너 섬에 정착했습니다.' })
      log(w, 'life', particle(immigrant.name, '이가') + ' 바다를 건너 섬에 정착했습니다.', immigrant.id)
      w.nextBirth = w.time + YEAR
    }
    return
  }
  const [a, b] = pick(w, couples)
  const child = addPerson(w, newSex(w), 0, {
    parents: [a, b], trait: random(w) < .5 ? pick(w, [a, b]).trait : undefined,
    origin: particle(a.name, '과와') + ' ' + b.name + '의 아이로 태어났습니다.'
  })
  for (const p of [a, b]) {
    p.lastBirth = w.time
    p.happiness = clamp(p.happiness + 12)
    remember(w, p, '아이 ' + particle(child.name, '이가') + ' 태어났습니다.')
  }
  w.births++
  w.food -= fee
  log(w, 'life', particle(a.name, '과와') + ' ' + b.name + ' 사이에서 ' + particle(child.name, '이가') + ' 태어났습니다.', child.id)
  const factor = (a.priority === 'family' || b.priority === 'family' ? .5 : 1) * (fee === 15 ? .5 : 1)
  w.nextBirth = w.time + Math.round((34 + random(w) * 32) * factor)
}
function localEvent(w) {
  w.nextEvent = w.time + 65 + Math.floor(random(w) * 40)
  const p = pick(w, w.people)
  const who = particle(p.name, '이가')
  let message
  switch (Math.floor(random(w) * 5)) {
    case 0:
      w.wood += 22
      message = who + ' 해변에서 표류목을 발견했습니다. 목재 +22'
      break
    case 1:
      w.knowledge += 12
      w.totalKnowledge += 12
      message = who + ' 계절에 따라 달라지는 별자리를 기록했습니다. 지식 +12'
      break
    case 2:
      w.food += 35
      message = who + ' 숲에서 열매를 모아 나눴습니다. 식량 +35'
      break
    case 3:
      w.faith += 24
      message = who + ' 신을 기리는 노래를 지었습니다. 신앙 +24'
      break
    default:
      if (p.blessedUntil > w.time) {
        for (const person of w.people) person.happiness = clamp(person.happiness + 8)
        message = who + ' 축복을 이웃과 나눴습니다. 모두의 행복 +8'
      } else {
        p.health = Math.max(1, p.health - 24)
        p.stunnedUntil = w.time + 10
        message = who + ' 숲길에서 넘어졌습니다. 건강 −24'
      }
  }
  remember(w, p, message)
  log(w, 'event', message, p.id)
}

function step(w) {
  const r = rates(w)
  w.time++
  w.food = Math.max(0, w.food + r.foodRate)
  w.wood += r.woodRate
  w.faith += r.faithRate
  w.knowledge += r.knowledgeRate
  w.totalKnowledge += r.knowledgeRate
  const hungry = w.food === 0 && r.foodRate < 0
  const hard = w.laws.work === 'hard'
  const festival = w.laws.work === 'festival'
  const mood = (hungry ? 12 : 76) + r.kindness + (festival ? 14 : hard ? -32 : 0)
  const heal = hungry ? -.31 : .04 + .55 * r.care + .025 * w.upgrades.clinic + (festival ? .1 : hard ? -.19 : 0)
  for (let i = w.people.length - 1; i >= 0; i--) {
    const p = w.people[i]
    const wasChild = p.age < 16
    p.age = Math.floor((w.time - p.bornAt) / YEAR)
    if (wasChild && p.age >= 16) {
      remember(w, p, '어른이 되어 일을 시작했습니다.')
      log(w, 'event', particle(p.name, '이가') + ' 어른이 되었습니다.', p.id)
    }
    const blessed = p.blessedUntil > w.time
    const rest = p.priority === 'rest'
    const target = blessed ? 100 : clamp(mood + (rest ? 12 : 0) + (p.partnerId ? 3 : 0))
    p.happiness = clamp(p.happiness + (target - p.happiness) * .012)
    p.health = clamp(p.health + heal + (rest ? .08 : 0) + (blessed ? .6 : 0))
    const old = p.age >= p.lifespan + 3 * w.upgrades.clinic
    if (!blessed && (old || p.health <= 0)) die(w, p, old ? '노환' : hungry ? '굶주림' : '과로')
  }
  if (!w.people.length) return
  if (w.time % (YEAR / 4) === 0) { assignJobs(w); matchCouple(w) }
  if (w.time >= w.nextBirth) tryBirth(w)
  if (w.time >= w.nextEvent) localEvent(w)
  ask(w)
  while (ERAS[w.era + 1] && w.totalKnowledge >= ERAS[w.era + 1].threshold) {
    w.era++
    log(w, 'era', ERAS[w.era].name + '에 진입했습니다.')
  }
  refreshJobs(w)
}
export function advance(w, seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return w
  const raw = w.time + seconds
  const end = Math.abs(raw - Math.round(raw)) < 1e-9 ? Math.round(raw) : raw
  w.time = Math.floor(w.time)
  const steps = Math.floor(end)
  if (w.time < steps) refreshJobs(w)
  while (w.time < steps && w.people.length) step(w)
  w.time = end
  return w
}
