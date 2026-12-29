// The clock and RNG are part of the save. Offline play advances the same
// one-second steps as live play, independent of display refresh rate.
import { chooseTalk, resolveTalk, observeMind, isCloseFamily, areFriends, rememberVisit, keepingPromise, visitArrival, buildingAdviser } from './minds.js'
import { recordBond } from './bonds.js'
import {liveWalkers} from './footprints.js'
import {agency} from './agency.js'
import {launchReverie,fulfillReverie} from './reverie.js'
import {pursue,cooperate,completePlan,kindness} from './experience.js'
import {activePlan} from './choices.js'
import {occupied,roadside} from './roadLife.js'
import {appointments,arrived,proximity,travelling} from './appointments.js'
export { isCloseFamily }
export const YEAR = 60
export const SEASONS = ['봄', '여름', '가을', '겨울']
export const POWERS = [
  { id: 'life', name: '생명 창조', cost: 20, radius: 0, desc: '아이나 성인을 빚어냅니다. 탄생 전에 이름과 성격을 정할 수 있어요. 주민이 2명 미만이면 무료입니다.' },
  { id: 'bless', name: '축복', cost: 10, radius: 0, desc: '한 사람의 건강과 행복을 채웁니다. 2년 동안 생산량이 두 배가 되고 죽음을 피합니다.' },
  { id: 'rain', name: '단비', cost: 18, radius: 110, desc: '범위 안의 주민을 치료합니다. 45초 동안 주민의 지속 식량 생산은 2배, 밭의 성장 속도는 1.75배가 됩니다. 한 번에 거두는 양은 그대로입니다.' },
  { id: 'bolt', name: '벼락', cost: 12, radius: 0, desc: '한 사람에게 피해 65를 줍니다. 축복을 받아도 숨지거나 치료를 위해 입원합니다.' },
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
  { id: 'curious', name: '호기심', desc: '탐구를 맡으면 지식을 60% 더 얻습니다.' },
  { id: 'devout', name: '독실함', desc: '언제나 기도하며 제의를 맡으면 신앙을 60% 더 얻습니다.' },
  { id: 'brave', name: '용감함', desc: '재앙으로 받는 피해와 행복 감소가 30% 줄어듭니다.' }
]
export const PRIORITIES = [
  { id: 'village', name: '공동체', desc: '마을의 필요에 맞춰 일합니다.' },
  { id: 'family', name: '가족', desc: '식량을 마련하는 일을 선호하고 자녀를 두 배 자주 얻습니다.' },
  { id: 'faith', name: '신앙', desc: '제의를 맡고 싶어 하며 날마다 기도로 신앙을 더합니다.' },
  { id: 'wisdom', name: '탐구', desc: '연구를 선호하고 여가에도 지식을 쌓습니다.' },
  { id: 'rest', name: '안식', desc: '이웃을 돌보는 일을 선호합니다. 일은 25% 줄이고 건강과 행복을 돌봅니다.' }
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
      { id: 'faith', name: '숭배', desc: '식량을 확보한 뒤 신앙을 모으는 일을 권합니다.' },
      { id: 'wisdom', name: '학문', desc: '식량을 확보한 뒤 지식을 쌓는 일을 권합니다.' },
      { id: 'wood', name: '개척', desc: '식량을 확보한 뒤 목재를 모으는 일을 권합니다.' }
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
  { id: 'paleolithic', name: '구석기 시대', threshold: 0, tech: '뗀석기와 불',
    desc: '사냥꾼들이 짐승의 발자국을 좇습니다. 해가 지면 불가에 모여 하루의 사냥감을 나눕니다.',
    perks: '공동 화덕으로 겨울 식량 소비 10% 감소' },
  { id: 'neolithic', name: '신석기 시대', threshold: 72, tech: '간석기와 농경',
    desc: '강가에 뿌린 씨앗이 싹을 틔웠습니다. 곡식을 토기에 저장하고 움집 곁에서 가축을 기릅니다.',
    perks: '농경으로 식량 생산 25% 증가' },
  { id: 'bronze', name: '청동기 시대', threshold: 230, tech: '청동 주조',
    desc: '먼 곳에서 들여온 주석을 구리와 섞습니다. 거푸집에서 꺼낸 도끼날이 나무를 깊이 파고듭니다.',
    perks: '청동 도끼로 목재 생산 30% 증가' },
  { id: 'iron', name: '철기 시대', threshold: 510, tech: '철제 농기구',
    desc: '대장간의 풀무 소리가 들판까지 울립니다. 단단한 보습으로 돌이 많은 땅도 일굴 수 있습니다.',
    perks: '식량 생산 20% 증가 · 겨울 수확량 70%에서 85%로 증가' },
  { id: 'classical', name: '고전 시대', threshold: 1100, tech: '도시와 상수도',
    desc: '석공들이 수로를 놓아 먼 샘의 물을 광장까지 끌어옵니다. 우물 곁에 시장과 학당이 들어섭니다.',
    perks: '식량이 충분하면 매초 건강 0.04 추가 회복 · 수명 3년 연장' },
  { id: 'medieval', name: '중세 시대', threshold: 2450, tech: '수차와 제분',
    desc: '물레방아가 곡식을 빻는 동안 수도원에서는 필경사들이 오래된 책을 한 자씩 옮겨 적습니다.',
    perks: '식량 소비 12% 감소 · 신앙 생산 25% 증가' },
  { id: 'earlyModern', name: '근세', threshold: 5400, tech: '활판 인쇄',
    desc: '인쇄소에서 찍어 낸 책이 돛배에 실립니다. 항해사가 돌아올 때마다 지도에 새 해안선이 그려집니다.',
    perks: '인쇄술로 지식 생산 40% 증가' },
  { id: 'industrial', name: '산업 시대', threshold: 12500, tech: '증기 기관',
    desc: '증기 기관이 제재소의 톱날을 돌립니다. 철길을 따라 자재가 항구에서 공장까지 곧장 도착합니다.',
    perks: '목재 생산 2배 · 건설에 드는 목재 20% 감소' },
  { id: 'modern', name: '현대', threshold: 26000, tech: '전력망과 백신',
    desc: '병원에 불이 켜지고 보건소마다 백신이 도착합니다. 멀리 떨어진 연구소도 통신망으로 이어집니다.',
    perks: '의료진의 치료 효과 2배 · 수명 8년 연장' },
  { id: 'future', name: '미래 시대', threshold: 52000, tech: '자율 생산과 우주 항해',
    desc: '기계가 도시의 농장을 관리합니다. 주민들은 밤하늘을 향해 새 보금자리를 찾는 탐사선을 쏘아 올립니다.',
    perks: '겨울 수확량 100% · 주민이 있는 동안 자동 생산으로 매초 식량 4, 지식 2 추가' }
]

const roles = [
  ['수렵채집인', '나무꾼', '주술사', '석기 장인', '약초꾼'],
  ['경작인', '목수', '제사장', '토기 장인', '약초꾼'],
  ['농부', '벌목꾼', '제관', '주조 장인', '약초사'],
  ['농부', '목수', '제사장', '대장장이', '치유사'],
  ['농민', '목공', '사제', '철학자', '의사'],
  ['농부', '나무꾼', '성직자', '필경사', '약제사'],
  ['소작농', '조선공', '목회자', '자연학자', '외과의'],
  ['농장주', '제재공', '성직자', '기술자', '의사'],
  ['농업인', '산림 기사', '종교인', '과학자', '의료인'],
  ['생태 농부', '생체 소재공', '명상 지도자', '우주 연구원', '재생 의사']
]
const facilities = [
  ['가죽 천막', '사냥터', '제의 동굴', '석기 제작터', '약초 움막'],
  ['움집', '곡물밭', '돌 제단', '토기 가마', '약초밭'],
  ['마을 주택', '관개 수로', '신전', '주조 공방', '약초 창고'],
  ['목조 가옥', '개간지', '성소', '대장간', '치유소'],
  ['석조 주택', '곡물 창고', '대신전', '학당', '진료소'],
  ['목골 가옥', '물레방앗간', '성당', '수도원 서고', '약방'],
  ['연립 주택', '방앗간', '예배당', '인쇄소', '의학교'],
  ['노동자 주택', '기계식 농장', '대성당', '공과 학교', '시립 병원'],
  ['아파트', '온실 농장', '종교 회관', '과학 연구소', '종합 병원'],
  ['자급형 주거탑', '수직 농장', '명상 정원', '궤도 연구소', '재생 의료원']
]
const professionTasks = [
  '식량을 마련합니다.', '건설용 목재를 모읍니다.', '주민들의 신앙을 모읍니다.',
  '새로운 지식을 쌓습니다.', '주민들의 건강 회복을 돕습니다.'
]
const jobLists = roles.map(names => JOBS.map((j,i) => ({...j, name:names[i], desc:professionTasks[i]})))
const upgradeLists = facilities.map(names => UPGRADES.map((u,i) => ({...u, name:names[i]})))
export const eraJobs = w => jobLists[w.era]
export const eraUpgrades = w => upgradeLists[w.era]

const names = ('하람 소라 다온 나래 가온 아린 시온 루나 이안 미르 서진 하늘 단우 별하 라온 여울 태오 도아 은우 이슬 ' +
  '온유 가람 찬솔 윤슬 다솜 이든 아라 한결 지유 우진 새봄 진우 보람 산들 누리 호수 단비 해솔 솔비 서우 ' +
  '시우 다인 재하 동하 윤재 서아 여름 로운 아윤 하랑 채원 하늬 유진 다혜 리안 신우 리아 선유 우림 유나 ' +
  '이수 다해 소담 하온 서준 설아 가을 소율 다현 우주 담이 유하 연우 예나 은호 윤서 시아 예준 태양 예솔 ' +
  '은별 해준 채윤 새벽 지안 민호 다희 은찬 하루 아람 겨울 하진 지오 호연 나봄 해나 고운 이솔 채아 윤호').split(' ')
const clamp = (n, min = 0, max = 100) => Math.min(max, Math.max(min, n))
const find = (items, id) => items.find(item => item.id === id)
export const yearOf = time => Math.floor(time / YEAR) + 1
export const seasonOf = time => Math.floor(time / (YEAR / 4)) % 4
const housing = [28, 34, 40, 46, 52, 60, 62, 64, 66, 70]
const capacity = w => housing[w.era] + 6 * w.upgrades.house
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
  return w.logs[0]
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
  if (w.homes) initCitizen(w,p)
  w.people.push(p)
  remember(w, p, origin)
  for (const parent of parents) parent.children.push(p.id)
  return p
}
function marry(w, a, b, initial = false) {
  recordBond(w,'marry',a,b)
  a.partnerId = b.id
  b.partnerId = a.id
  remember(w, a, particle(b.name, '과와') + ' 가족이 되었습니다.')
  remember(w, b, particle(a.name, '과와') + ' 가족이 되었습니다.')
  if (!initial) log(w, 'event', particle(a.name, '과와') + ' ' + particle(b.name, '이가') + ' 가정을 꾸렸습니다.', a.id)
}

export function createWorld(seed = Math.random() * 4294967296) {
  const w = {
    time: 0, seed: (seed >>> 0) || 1, nextId: 1, era: 0,
    faith: 125, food: 160, wood: 85, knowledge: 0, totalKnowledge: 0,
    projects: ERAS.map(() => 0),
    rainUntil: 0, births: 0, deaths: 0, casts: 0, nextBirth: 24, nextEvent: 48,
    people: [], dead: [], logs: [], talk:null,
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
      origin: '첫 무리와 함께 섬에 불씨를 가져왔습니다.'
    })
  }
  for (let i = 0; i < 8; i += 2) marry(w, w.people[i], w.people[i + 1], true)
  log(w, 'event', '수렵채집인 20명이 물가에 첫 모닥불을 피웠습니다.')
  log(w, 'bless', '주민들이 첫 기도를 올렸습니다. 신앙 +125')
  return prepareLife(w)
}

export function getCost(w, id) {
  const spec = find(eraUpgrades(w), id)
  if (!spec) return null
  const scale = 1.9 ** w.upgrades[id]
  const firstShelter = id === 'house' && w.upgrades.house === 0
  return {
    wood: Math.round(spec.wood * scale * (w.era >= 7 ? .8 : 1)),
    knowledge: firstShelter ? 0 : Math.round(spec.knowledge * scale)
  }
}
export function upgrade(w, id) {
  const spec = find(eraUpgrades(w), id)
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

// Active projects are optional. Discoveries remain available after an age
// passes so an idle player can still earn every permanent research benefit.
const studies = [
  ['돌날 떼기', '뼈바늘', '창던지개'],
  ['돌괭이', '토기 굽기', '가축 길들이기'],
  ['청동 거푸집', '수레바퀴', '점토판 문자'],
  ['숯가마와 풀무', '철제 보습', '주화 주조'],
  ['기하학', '아치형 수로', '포장도로'],
  ['수차 제분', '삼포식 농업', '기계식 시계'],
  ['활판 인쇄', '망원경', '증기 펌프'],
  ['기계식 방적기', '증기 기관차', '전신'],
  ['항생제', '반도체', '인공위성'],
  ['궤도 망원경', '달 기지', '화성 온실', '항성 간 탐사선', '두 번째 고향']
]
const studyFaith = [50, 100, 160, 275, 530, 980, 1820, 3150, 4700]
const studyGain = [24, 50, 90, 190, 430, 940, 2250, 4300, 8300]
const missions = [
  '먼 별의 빛을 관측합니다. 신앙 생산 20% 증가',
  '달에 자원 기지를 세웁니다. 목재 생산 20% 증가',
  '붉은 모래 위에 첫 온실을 엽니다. 식량 생산 20% 증가',
  '기나긴 항해를 위해 노화를 늦춥니다. 수명 6년 연장',
  '다른 행성에 첫 정착지를 엽니다. 식량·목재·신앙·지식 생산 50% 증가'
]
export const projectLimit = index => studies[index].length
const researchBonus = w => 4 * (w.projects.reduce((a,b) => a+b, 0) - w.projects[9])
function checkEra(w) {
  while (ERAS[w.era+1] && w.totalKnowledge >= ERAS[w.era+1].threshold) {
    w.era++
    if(w.era===1)for(const h of w.homes)h.plot=newPlot(w)
    const era = ERAS[w.era]
    log(w, 'era', era.name + '에 진입했습니다. ' + era.tech)
    // Keep any outstanding request in reach until the resident's deadline.
    if (!pendingPrayer(w)) w.nextPrayer = w.time + 5
  }
}
export function researchInfo(w, index=w.era) {
  if (!Number.isInteger(index) || !ERAS[index]) return null
  const level = w.projects[index], max = projectLimit(index)
  const future = index === 9
  if (level === max) return {
    level, max, complete:true, available:false, cost:{}, gain:0,
    name:future ? '두 번째 고향' : ERAS[index].name + ' 연구 완료',
    desc:future ? '새 행성에도 도시가 자랍니다. 우주 탐사 임무 5개를 모두 마쳤습니다.' : '지식 생산이 영구적으로 12% 늘었습니다.'
  }
  const material = (index + level) % 2 ? 'food' : 'wood'
  const faith = future ? [6800,9800,14200,22500,34000][level] : Math.round(studyFaith[index]*(1+level*.4))
  const need = Math.round(faith*(material==='food' ? .77 : .5))
  return {
    name:studies[index][level], level, max, complete:false,
    available:index<=w.era && w.people.length>0 && w.faith>=faith && w[material]>=need,
    cost:{faith,[material]:need}, gain:future ? 10000+level*4000 : studyGain[index],
    desc:future ? missions[level] : '지식 생산이 영구적으로 4% 늘어납니다.'
  }
}
export const TREAT_WALK=4, TREAT_DURATION=10
const healerFor=(w,p)=>w.people.find(q=>q.treatId===p.id)
const bedsideAt=p=>Math.ceil(p.activityStart+TREAT_WALK)
// The shortlist is a pure preview. Rotate specialists by project, never by
// opening the panel or consuming a random draw from the village simulation.
export function researchLeads(w, index=w.era) {
  const r = researchInfo(w,index)
  if (!r || r.complete || index>w.era) return []
  const carers = new Set(nursery(w).values())
  const adults = w.people.filter(p => p.age>=18 && p.health>=45 && !p.ordered &&
    !admitted(w,p) && p.stunnedUntil<=w.time && !p.talkId && !p.visitId && !p.treatId &&
    !p.companionId && !carers.has(p.id) && !['care','rest','eat'].includes(p.activity))
  const patient = w.people.filter(p => p.health<=95 && !(admitted(w,p)&&healerFor(w,p))).sort((a,b)=>a.health-b.health)[0]
  const turn = index+r.level
  const trades = ['farmer','woodcutter','priest']
  const roles = ['scholar', ...(patient ? ['healer'] : []),
    ...trades.slice(turn%3), ...trades.slice(0,turn%3)]
  const picks = []
  for (const role of roles) {
    const peers = adults.filter(p => p.job===role && !(role==='healer' && p===patient))
    if (peers.length) picks.push(peers[turn%peers.length])
    if (picks.length===3) break
  }
  // Small settlements can nominate a second resident of the same trade.
  for (const p of adults) {
    if (picks.length===3) break
    if (!picks.includes(p)) picks.push(p)
  }
  const jobs = eraJobs(w)
  return picks.map(p => {
    const target = p.job==='healer' && p!==patient ? patient : null
    const treatment = !!target && target.activity==='hospital' && Math.ceil(w.time+TREAT_WALK)<target.admittedUntil
    const rewards = {
      scholar:['knowledge','지식',Math.round(r.gain*.25),'발견한 원리를 이웃에게 가르칩니다.'],
      farmer:['food','식량',Math.round(r.cost.faith*.48),'연구에 쓸 먹거리를 넉넉히 마련해 나눕니다.'],
      woodcutter:['wood','목재',Math.round(r.cost.faith*.32),'남은 재료를 손질해 건축에 보탭니다.'],
      priest:['faith','신앙',Math.round(r.cost.faith*.2),'연구를 마친 기쁨을 온 마을과 나눕니다.'],
      healer:target
        ? ['health','건강',Math.min(20,Math.floor(100-target.health)),treatment
          ? target.name+'의 병상을 찾아 직접 돌봅니다.' : target.name+'의 회복을 돕습니다.']
        : ['food','식량',Math.round(r.cost.faith*.36),'마을의 비상 식량을 마련합니다.']
    }
    const [kind,title,amount,detail] = rewards[p.job]
    const token = [w.era,index,r.level,p.id,p.job,kind,target?.id||0,amount].join('-')+(treatment?'-treat':'')
    return {id:p.id,name:p.name,jobId:p.job,job:find(jobs,p.job).name,kind,amount,detail,treatment,
      label:title+' +'+amount.toLocaleString('ko-KR'),targetId:target?.id??null,targetName:target?.name??null,token}
  })
}
export function research(w, index=w.era, leaderId, token) {
  const r = researchInfo(w,index)
  if (!r || index>w.era) return fail('아직 도달하지 않은 시대입니다.')
  if (r.complete) return fail('이 시대의 연구를 모두 마쳤습니다.')
  if (!w.people.length) return fail('연구를 이어 갈 주민을 창조해 주세요.')
  let lead
  if (leaderId!=null || token!=null) {
    lead = find(researchLeads(w,index),leaderId)
    if (!lead || (token!=null && token!==lead.token)) return fail('연구 계획이 달라졌습니다. 책임자를 다시 선택해 주세요.')
  }
  if (!r.available) return fail('연구에 필요한 자원이 부족합니다.')
  for (const [id,cost] of Object.entries(r.cost)) w[id]-=cost
  w.projects[index]++
  w.knowledge+=r.gain
  w.totalKnowledge+=r.gain
  let message = r.name + ' 연구 완료 · 지식 +' + r.gain.toLocaleString('ko-KR')
  if (lead) {
    const leader = find(w.people,lead.id)
    const patient = find(w.people,lead.targetId)
    if (patient) {
      patient.health+=lead.amount
      remember(w,patient,lead.name+'의 '+r.name+' 연구 덕에 기운을 되찾았습니다. '+lead.label)
      if (lead.treatment) {
        begin(w,leader,'treat')
        leader.treatId=patient.id
        leader.activityUntil=Math.min(leader.activityUntil,patient.admittedUntil)
      }
    } else {
      w[lead.kind]+=lead.amount
      if (lead.kind==='knowledge') w.totalKnowledge+=lead.amount
    }
    const prize = (patient ? patient.name+' ' : '')+lead.label
    remember(w,leader,r.name+' 연구를 이끌었습니다. '+prize)
    message+=' · '+lead.name+'의 기여 · '+prize
  }
  log(w,'research',message,lead?.id)
  checkEra(w)
  refreshJobs(w)
  return lead ? {...ok(message,lead.id),lead} : ok(message)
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
  if(formerName!==p.name&&w.homes)syncHomeName(w,homeOf(w,p),p,formerName)
  if (p.auto && preferred[p.priority]) p.baseJob = preferred[p.priority]
  if (p.auto && p.priority === 'village' && (changes.priority || changes.auto)) assignJobs(w)
  refreshJobs(w)
  const details = []
  if (formerName !== p.name) details.push(formerName + ' → ' + p.name)
  if (fields.baseJob || fields.auto !== undefined) details.push(p.auto ? '직업 자율 선택' : find(eraJobs(w), p.baseJob).name)
  if (fields.condition || fields.thenJob) {
    details.push(p.condition === 'none' ? '행동 규칙 해제' : find(CONDITIONS, p.condition).name + ' → ' + find(eraJobs(w), p.thenJob).name)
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
  release(w,person)
  person.admittedUntil=0
  for(const loved of w.people){
    if(loved.lesson?.[0]===person.id)delete loved.lesson
    if(loved.partnerId!==person.id && loved.crushId!==person.id &&
      !loved.parents.includes(person.id) && !person.parents.includes(loved.id)){
      if(!areFriends(loved,person))continue
      recordBond(w,'death',person,loved)
      person.friendIds??=[]
      person.friendIds.push(loved.id)
      const bond=loved.links.find(f=>f.id===person.id)
      delete bond.thanks
      const sorrow=1+Math.floor(bond.affinity/12)
      const until=w.time+6+2*sorrow
      // A friend never supplants active grief for a family member.
      if(loved.griefUntil<=w.time||loved.missingFriend&&loved.griefUntil<until){
        loved.griefUntil=until
        loved.griefId=person.id
        loved.missingFriend=true
      }
      // A brief acquaintance leaves a memory. The loss of an established
      // friendship weighs more heavily, without stopping ordinary social life.
      if(sorrow>=4)loved.happiness=clamp(loved.happiness-sorrow)
      remember(w,loved,'친구 '+particle(person.name,'과와')+' 나눈 이야기를 그리워합니다.')
      continue
    }
    recordBond(w,'death',person,loved)
    loved.griefUntil=w.time+48
    loved.griefId=person.id
    delete loved.missingFriend
    emotion(loved,'low')
    if(loved.crushId===person.id||loved.partnerId===person.id){
      loved.crushId=null
      loved.affinity=0
    }
    remember(w,loved,person.name+'의 빈자리를 그리워합니다.')
  }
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
  if(person.experience){
    person.experience.thread=null
    person.experience.recent=[]
  }
  person.diedAt = w.time
    person.diedEra = w.era
  person.cause = cause
  remember(w, person, cause + ' · ' + person.age + '세에 세상을 떠났습니다.')
  log(w, 'death', particle(person.name, '이가') + ' 세상을 떠났습니다. ' + person.age + '세 · ' + cause, person.id)
  w.people.splice(w.people.indexOf(person), 1)
  syncHomeName(w,homeOf(w,person))
  // Archive memories and relationships, not a paused movement/work timer.
  if(person.baseJob===person.job)delete person.baseJob
  // The archive already reads missing rule fields as these defaults.
  if(person.condition==='none')delete person.condition
  if(person.thenJob==='farmer')delete person.thenJob
  for (const field of ['activity','activityStart','activityUntil','ordered','homeId','energy','hunger','lesson','study','firstTrade',
    'stress','rounds','careUntil','admittedUntil','griefUntil','griefId','missingFriend','companionId','visitId','talkId','links','recovery'])delete person[field]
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
  if (!w.homes) prepareLife(w)
  const power = find(POWERS, id)
  if (!power) return fail('알 수 없는 권능입니다.')
  const person = find(w.people, personId)
  if ((id === 'bless' || id === 'bolt') && !person) return fail('먼저 주민 한 명을 선택해 주세요.')
  if (id === 'life' && w.people.length >= capacity(w)) return fail(particle(eraUpgrades(w)[0].name,'을를') + ' 확장해 주민이 살 곳을 마련해 주세요.')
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
    if(admitted(w,person)){
      person.admittedUntil=person.activityUntil=Math.min(person.admittedUntil,Math.ceil(w.time+5))
      syncVisit(w,person)
    }
    person.stunnedUntil = person.admittedUntil
    person.stress=clamp(person.stress-30)
    person.energy=100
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
        p.stunnedUntil = p.admittedUntil
        remember(w, p, '단비를 맞고 기운을 차렸습니다.')
      }
      message = '단비 45초 · 지속 식량 생산 2배 · 밭 성장 속도 1.75배 · 개별 수확량 유지'
    } else {
      const damage = { bolt: 65, fire: 40, meteor: 120 }[id]
      if (id === 'fire') w.wood *= .8
      if (id === 'meteor') { w.food *= .7; w.wood *= .7 }
      const before = w.deaths
      for (const p of targets) {
        const hit = damage * (p.trait === 'brave' ? .7 : 1)
        p.health = Math.max(id!=='bolt' && p.blessedUntil > w.time ? 1 : 0, p.health - hit)
        p.happiness = clamp(p.happiness - hit * .6)
        p.stunnedUntil = Math.max(p.admittedUntil,w.time + 8)
        remember(w, p, power.name + ' · 신의 분노를 겪었습니다.')
        if (!p.health) die(w, p, power.name)
        else if(id==='bolt')message=admit(w,p)
        else {
          interruptVisitOrTalk(w,p)
          emotion(p,'trauma')
        }
      }
      message = id === 'bolt' ? message??person.name + '에게 벼락을 내렸습니다.'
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
    grant:'얘들아, 한 그릇씩 더 먹자!', trial:'아이들이 벌써 줄을 섰는데…',
    yes:'식량 35를 나누고 모두의 행복을 15 높입니다.', pay:'food', cost:35, gift:'joy', value:15 },
  { name:'산길의 이정표', question:'숲에서 길을 잃는 이가 많아요. 갈림길마다 이정표를 세우고 싶어요.',
    grant:'이제 숲에서 헤매지 않겠어.', trial:'저 갈림길이 또 걱정이야.',
    yes:'목재 25를 쓰고 숲길을 개척해 지식 18을 얻습니다.', pay:'wood', cost:25, gift:'knowledge', value:18 },
  { name:'달빛 아래의 약초', question:'오늘 밤 약초가 꽃을 피워요. 길을 비춰 주시겠어요?',
    grant:'달빛에 약초 꽃이 다 보여!', trial:'어두워서 꽃을 찾을 수가 없어.',
    yes:'신앙 15를 써서 모두의 건강을 25 회복합니다.', pay:'faith', cost:15, gift:'health', value:25 },
  { name:'바다 너머에서', question:'뱃사람들이 먼 나라의 씨앗을 가져왔어요. 항해 지도를 나눠 줄까요?',
    grant:'이게 바다 건너온 씨앗이구나!', trial:'씨앗을 받아 올 수 있을까…',
    yes:'지식 12를 쓰고 식량 80을 얻습니다.', pay:'knowledge', cost:12, gift:'food', value:80 },
  { name:'나무를 심는 날', question:'민둥산에 묘목을 심고 싶어요. 하루만 햇살을 내려 주세요.',
    grant:'저 어린나무에 햇살이 닿았어.', trial:'저 작은 나무가 버틸까…',
    yes:'신앙 20을 쓰고 목재 55를 얻습니다.', pay:'faith', cost:20, gift:'wood', value:55 },
  // Keep the five original request IDs stable for older saves. Each age
  // opens with its own request, followed by a mix of daily and period needs.
  { name:'모닥불 곁에서', question:'사냥감이 귀해요. 불가에 둘러앉은 아이들에게 우리 몫을 나눠 주실래요?',
    grant:'얘들아, 불가로 와. 같이 먹자!', trial:'아이들 몫은 남기고 싶었는데…',
    yes:'식량 35를 나눠 모두의 행복을 15 높입니다.', pay:'food', cost:35, gift:'joy', value:15 },
  { name:'첫 파종', question:'강가에 곡식을 심었어요. 새들이 낟알을 먹지 못하게 울타리를 칠까요?',
    grant:'이젠 새들이 와도 안심이야.', trial:'또 낟알을 쪼아 먹으면 어쩌지?',
    yes:'목재 35로 울타리를 쳐서 식량 95를 얻습니다.', pay:'wood', cost:35, gift:'food', value:95 },
  { name:'주석을 실은 배', question:'뱃사람들이 주석을 가져왔어요. 곡식을 대접하고 합금 비법을 배워도 될까요?',
    grant:'주석을 이만큼만 섞는구나!', trial:'주석 다루는 법이 궁금했는데…',
    yes:'식량 65로 손님을 대접해 지식 50을 얻습니다.', pay:'food', cost:65, gift:'knowledge', value:50 },
  { name:'붉게 달아오른 쇠', question:'쇳덩이를 벼릴 숯이 모자라요. 나무를 내주시면 튼튼한 보습을 만들게요.',
    grant:'이 보습이면 굳은 땅도 갈겠어!', trial:'숯 없이는 쇠를 못 벼리는데…',
    yes:'목재 90을 숯으로 구워 새 보습을 만듭니다. 식량 260을 얻습니다.', pay:'wood', cost:90, gift:'food', value:260 },
  { name:'광장의 분수', question:'물이 새는 수로를 고치고 싶어요. 석공들이 쓸 비계를 세워 주시겠어요?',
    grant:'봐, 분수에 다시 물이 솟아!', trial:'새는 물을 어떻게 막지?',
    yes:'목재 120으로 수로를 수리해 모두의 건강을 40 회복합니다.', pay:'wood', cost:120, gift:'health', value:40 },
  { name:'수도원의 필사본', question:'습기가 오래된 책으로 번지고 있어요. 글이 사라지기 전에 옮겨 적을 수 있게 해 주세요.',
    grant:'휴, 마지막 줄까지 옮겼어.', trial:'잉크가 더 번지면 안 되는데…',
    yes:'신앙 180을 써서 필경사들을 돕고 지식 160을 얻습니다.', pay:'faith', cost:180, gift:'knowledge', value:160 },
  { name:'수평선 너머', question:'거센 바람에도 견딜 새 배를 설계했어요. 건조를 허락하시면 바닷길을 지도에 담아 올게요.',
    grant:'새 바닷길을 지도에 그렸어!', trial:'저 너머까지 가 보고 싶었어.',
    yes:'목재 320으로 탐사선을 만들고 지식 420을 얻습니다.', pay:'wood', cost:320, gift:'knowledge', value:420 },
  { name:'교대 종소리', question:'공장에서 밤을 새운 이들이 늘었어요. 따뜻한 식사와 하루의 휴식을 주세요.',
    grant:'따뜻한 한 끼가 얼마 만이야!', trial:'오늘도 밤을 새울 수 있을까?',
    yes:'식량 420을 나누고 모두의 행복을 35 높입니다.', pay:'food', cost:420, gift:'joy', value:35 },
  { name:'도서관의 전산화', question:'종이 기록을 온 마을이 함께 읽도록 디지털 자료실을 열고 싶어요.',
    grant:'이제 집에서도 옛 기록을 읽겠네!', trial:'이 기록을 다 같이 읽고 싶었는데…',
    yes:'신앙 850으로 자료를 정리해 지식 1,200을 얻습니다.', pay:'faith', cost:850, gift:'knowledge', value:1200 },
  { name:'궤도에서 온 신호', question:'관측소에 낯선 신호가 잡혔어요. 탐사 대원에게 식량을 보내 주시겠어요?',
    grant:'들려? 신호에 규칙이 있어!', trial:'대원들 먹을 게 모자랄 텐데…',
    yes:'식량 1,600을 보내 신호를 분석하고 지식 3,200을 얻습니다.', pay:'food', cost:1600, gift:'knowledge', value:3200 }
]
// Keep just the last response, separate from activities and conversations.
// Dialogue comes from the original request, never from imported free text.
const replyDuration=6
export function prayerReply(w,p){
  const reply=w.prayerResponse
  if(!reply||!p||reply.personId!==p.id||p.age<16||p.health<=0||p.diedAt!=null||
    p.activity==='hospital'||admitted(w,p))return null
  const {type,kind,at}=reply
  if(!Number.isInteger(type)||!PRAYERS[type]||(kind!=='grant'&&kind!=='trial')||
    !Number.isFinite(at)||at<0||at>w.time||w.time>=at+replyDuration)return null
  return {line:PRAYERS[type][kind],kind,title:PRAYERS[type].name,at,until:at+replyDuration}
}
export function pendingPrayer(w){
  const prayer=w.prayer
  if (!prayer || !Number.isInteger(prayer.type) || !PRAYERS[prayer.type] || !(prayer.due>w.time)) return null
  const p=find(w.people,prayer.personId)
  return p && !admitted(w,p) ? {person:p,request:PRAYERS[prayer.type]} : null
}
// The flat reward is credited after payment. A prayer paid in faith
// has a different net cost from the amount required to offer it.
export function prayerSummary(type,kind){
  if(kind==='trial')return '시련 · 신앙 +35'
  const r=PRAYERS[type]
  if(r?.pay!=='faith')return '소원 성취 · 신앙 +10'
  const gain=r.gift==='wood'?'목재 +'+r.value:'소원 성취'
  return gain+' · 신앙 '+(r.cost>10?'−'+(r.cost-10):'+'+(10-r.cost))
}
export function timberPrayer(w,p){
  if(!p||p.id!==w.prayer?.personId||p.stunnedUntil>w.time)return null
  const r=pendingPrayer(w)?.request
  if(r?.gift!=='wood'||r.pay!=='faith')return null
  const h=w.homes[p.homeId-1]
  if(!h||h.level>=5||w.wood>=buildCost(h))return null
  const active=p.activity==='build'&&p.activityUntil>w.time
  if(!active&&h.progress<.98)return null
  return {r,h,cost:buildCost(h),active}
}
function ask(w){
  if (w.time < (w.nextPrayer ?? 14)) return
  const adults=w.people.filter(p=>p.age>=16&&!admitted(w,p))
  if (!adults.length) return
  const p=pick(w,adults)
  const type=w.prayerEra!==w.era || random(w)<.33 ? 5+w.era : Math.floor(random(w)*5)
  w.prayerEra=w.era
  w.prayer={personId:p.id,type,due:w.time+100}
  w.nextPrayer=w.time+115
  log(w,'prayer',p.name+'의 기도 · '+PRAYERS[type].name,p.id)
}
export function answerPrayer(w,id,kind){
  const prayer=pendingPrayer(w)
  if (!prayer || prayer.person.id!==id) return fail('이미 끝난 기도입니다.')
  const {person,request:r}=prayer
  const type=w.prayer.type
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
    interruptVisitOrTalk(w,person)
    person.happiness=clamp(person.happiness-35)
    person.stunnedUntil=Math.max(person.stunnedUntil,w.time+10)
    w.faith+=35
    remember(w,person,'기도에 응한 신이 시련을 내렸습니다.')
  }
  w.answers=(Number.isSafeInteger(w.answers)?w.answers:0)+1
  if(person.age>=16&&person.health>0&&person.activity!=='hospital'){
    w.prayerResponse={personId:id,type:w.prayer.type,kind:accept?'grant':'trial',at:w.time}
  }
  w.prayer=null
  w.nextPrayer=w.time+50
  refreshJobs(w)
  const message=person.name+'의 기도 · '+prayerSummary(type,accept?'grant':'trial')
  log(w,'prayer',message,id)
  checkEra(w)
  return ok(message,id)
}

const workFactor = w => w.laws.work === 'hard' ? 1.45 : w.laws.work === 'festival' ? .8 : 1
const skill = { scholar: 'curious', priest: 'devout', healer: 'kind' }
const focusJob = { faith: 'priest', wisdom: 'scholar', wood: 'woodcutter' }
const harvestFactor = w => (1+.25*w.upgrades.farm)*(w.era>=1?1.25:1)*(w.era>=3?1.2:1)
  *(w.projects[9]>=3?1.2:1)*(w.projects[9]>=5?1.5:1)
// Every season, fill essential jobs first. Reassign a volunteer only when
// needed, preferring a villager with the corresponding talent or experience.
function assignJobs(w,walkers) {
  const adults = w.people.filter(p => p.age >= 16)
  const volunteers = []
  const f = workFactor(w) * harvestFactor(w)
  const hunger = w.food < 2 * w.people.length
  // When reserves fall, fill the gathering shift with people already
  // available locally. A farmer halfway to a distant field cannot bring
  // food back in time for today's meal.
  const low=walkers&&w.food<3*w.people.length
  const farmers = Math.min(adults.length, Math.ceil(w.people.length * (low ? .44 : hunger ? .41 : .26) / f))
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
    else if (p.auto && p.priority === 'village' && p.job === p.baseJob && !p.firstTrade) volunteers.push(p)
    else demand[p.baseJob]--
  }
  const jobs = Object.keys(demand)
  while (volunteers.length) {
    const id = demand.farmer > 0 ? 'farmer' : jobs.reduce((a, b) => demand[a] > demand[b] ? a : b)
    let best = 0, high = -1
    for (let i = 0; i < volunteers.length; i++) {
      const p = volunteers[i]
      const here=low&&id==='farmer'&&p.activity==='work'&&!occupied(w,p)&&p.stunnedUntil<=w.time&&p.energy>14
      const score = (here?6:0)+(p.job === id ? 3 : 0) + (p.trait === skill[id] ? 2 : 0) + (p.trait === 'diligent' ? 1 : 0)
      if (score > high) { high = score; best = i }
    }
    volunteers.splice(best, 1)[0].baseJob = id
    demand[id]--
  }
  refreshJobs(w)
}

function rates(w,walkers) {
  const n = w.people.length
  let health = 0, happiness = 0, care = 0, kindness = 0
  let worship = 0, research = 0, harvest = 0, timber = 0, foodNeed = 0
  const production = workFactor(w)
  for (const p of w.people) {
    health += p.health
    happiness += p.happiness
    foodNeed += p.age < 16 ? .065 : .115
    if(admitted(w,p)||p.visitId||p.treatId)continue
    worship += .014 + p.happiness * .00015
    if (p.trait === 'kind') kindness++
    if (p.trait === 'devout') worship += .05
    if (p.priority === 'faith') worship += .12
    if (p.priority === 'wisdom') research += .065
    if (p.age < 16 || p.stunnedUntil > w.time || occupied(w,p)||travelling(w,p,walkers)||p.activity==='work'&&activePlan(p)) continue
    // Work shifts are interleaved with meals, rest and personal projects.
    if(p.activity!=='work' && !(p.job==='farmer'&&['forage','sow','tend','harvest'].includes(p.activity)))continue
    let output = production * (.25 + p.health * .0035 + p.happiness * .004) *
      (p.activity==='work'?1.44:.65) * (.86+p.energy*.002-p.stress*.001)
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
  const season = seasonOf(w.time)
  const winter = w.era>=9 ? 1 : w.era>=3 ? .85 : .7
  const seasonal = [1.1, 1, 1.3, winter][season]
  const automated = w.era===9 && n>0
  const missions = w.projects[9], colony = missions>=5 ? 1.5 : 1
  if (season === 3) foodNeed*=.9
  if (w.era>=5) foodNeed*=.88
  const foodRate = harvest * seasonal * harvestFactor(w) * (w.rainUntil > w.time ? 2 : 1) + (automated?4*colony:0) - foodNeed
  const woodRate = timber * (w.era>=2?1.3:1) * (w.era>=7?2:1) * (missions>=2?1.2:1) * colony
  const faithRate = worship * (1+.25*w.upgrades.temple) * (w.era>=5?1.25:1) * (missions>=1?1.2:1) * colony
  const knowledgeRate = (research * (1+.25*w.upgrades.library) * (w.era>=6?1.4:1)
    * (1+researchBonus(w)/100) + (automated?2:0)) * colony
  return {
    health: Math.round(health / (n || 1)), happiness: Math.round(happiness / (n || 1)),
    care: care / (n || 1) * (w.era>=8?2:1), kindness: Math.min(8, 30 * kindness / (n || 1)),
    foodRate, woodRate, faithRate, knowledgeRate
  }
}
export function getStats(w) {
  const current = ERAS[w.era], next = ERAS[w.era + 1]
  return {
    ...rates(w,liveWalkers(w)),
    year: yearOf(w.time), season: SEASONS[seasonOf(w.time)],
    population: w.people.length, capacity: capacity(w), researchBonus:researchBonus(w),
    nextEra: next?.name ?? null,
    progress: next ? clamp((w.totalKnowledge - current.threshold) / (next.threshold - current.threshold), 0, 1) : 1
  }
}

export const MOODS = [
  {id:'steady',name:'안정',desc:'마음에 여유가 있어 일상을 이어갑니다.'},
  {id:'low',name:'우울감',desc:'기운이 가라앉았습니다. 곁에서 이야기를 들어 주세요.'},
  {id:'anxious',name:'불안',desc:'걱정이 잦아졌습니다. 익숙한 곳에서 함께 쉬어 보세요.'},
  {id:'sleepless',name:'불면',desc:'잠을 이루기 어렵습니다. 일할 시간을 줄이고 휴식을 늘려 주세요.'},
  {id:'trauma',name:'외상 반응',desc:'두려운 기억이 떠오릅니다. 안전한 곳에서 회복할 시간을 주세요.'}
]
export const LIFE_ORDERS = [
  {id:'rest',name:'휴식',desc:'집에서 기운을 되찾고 긴장을 풉니다.'},
  {id:'care',name:'돌봄',desc:'이웃의 보살핌으로 몸과 마음을 돌봅니다.'},
  {id:'court',name:'마음 전하기',desc:'두 사람이 원할 때만 만납니다. 서로 호감을 쌓으면 연인이 됩니다.'},
  {id:'build',name:'집 짓기',desc:'가족과 쓸 집을 짓거나 고칩니다. 완공하면 목재가 듭니다.'},
  {id:'farm',name:'식량 마련',desc:'구석기에는 채집하고 이후에는 씨를 뿌리고 가꾸고 거둡니다.'},
  {id:'sing',name:'노래하기',desc:'이웃과 노래하며 기분을 풀고 신앙을 얻습니다.'},
  {id:'ritual',name:'제의',desc:'식량 6을 바치면 신앙을 얻습니다.'},
  {id:'work',name:'일하기',desc:'지금 맡은 직업에 집중합니다.'}
]
export const REST_DURATION=15
const routines={
  work:['일하는 중','job',24],eat:['식사 중','home',8],rest:['쉬는 중','home',REST_DURATION],
  care:['돌봄을 받는 중','clinic',14],hospital:['입원 치료 중','clinic',28],
  treat:['환자를 돌보는 중','clinic',TREAT_DURATION],
  court:['마음을 나누는 중','plaza',14],build:['집을 짓는 중','home',17],
  sow:['씨 뿌리는 중','farm',10],tend:['작물을 돌보는 중','farm',12],
  harvest:['수확하는 중','farm',11],forage:['열매를 따는 중','forest',12],
  sing:['노래하는 중','plaza',12],ritual:['제의를 올리는 중','temple',15],
  social:['이웃과 이야기 중','plaza',11],visit:['가족 병문안 중','clinic',14],
  talk:['이웃과 대화 중','plaza',14]
}
export const LIFE_ACTIVITIES=Object.keys(routines)
const stages={wild:'채집지',fallow:'빈 밭',seed:'새싹',green:'자라는 중',ripe:'수확 가능'}
const newPlot=w=>({stage:w.era?'fallow':'wild',progress:0})
const homeOf=(w,p)=>w.homes[p.homeId-1]
const buildCost=h=>4+4*h.level
const admitted=(w,p)=>p.admittedUntil>w.time
// Titles describe the present household. Earlier names in memories and
// construction records remain a part of the history of the house.
function syncHomeName(w,h,renamed,formerName){
  const members=w.people.filter(p=>p.homeId===h.id)
  if(!members.length){
    h.name=(h.level?'빈집 #':'빈 집터 #')+h.id
    return
  }
  const prior=p=>p===renamed?formerName:p.name
  const first=members.find(p=>p.partnerId&&find(members,p.partnerId))
  if(!first){
    const owner=members.find(p=>h.name===prior(p)+'의 집')??members.find(p=>p.age>=18)??members[0]
    h.name=owner.name+'의 집'
    return
  }
  const second=find(members,first.partnerId)
  // A couple may have moved in the opposite order to their resident IDs.
  // An older save can also have one spouse's previous name on the door.
  const reverse=h.name!==prior(first)+'·'+prior(second)+'의 집'&&
    (h.name.startsWith(prior(second)+'·')||h.name.endsWith('·'+prior(first)+'의 집'))
  h.name=(reverse?second.name+'·'+first.name:first.name+'·'+second.name)+'의 집'
}
export function syncHomeNames(w){
  for(const h of w.homes)syncHomeName(w,h)
  return w
}
function claimHome(w,p){
  let h=w.homes.find(h=>!w.people.some(q=>q.homeId===h.id))
  if(!h){
    const id=w.homes.length+1
    h={id,level:id%3?1:0,progress:id===3?.35:id===6?.65:0,plot:newPlot(w)}
    w.homes.push(h)
  }
  h.name=p.name+'의 집'
  return h
}
function initCitizen(w,p){
  const family=[p.partnerId,...p.parents].map(id=>find(w.people,id)).find(q=>q?.homeId)
  const h=family?homeOf(w,family):claimHome(w,p)
  if (family&&p.partnerId===family.id) h.name=family.name+'·'+p.name+'의 집'
  Object.assign(p,{
    homeId:h.id,activity:p.age<16?'social':'work',activityStart:w.time,activityUntil:w.time+4+(p.id*7%17),
    ordered:false,admittedUntil:0,energy:66+(p.id*13%34),hunger:8+(p.id*19%31),stress:6+p.id%16,
    mood:'steady',recovery:100,crushId:null,affinity:p.partnerId?80:0,
    companionId:null,visitId:0,talkId:0,links:[],griefUntil:0,careUntil:0,rounds:0
  })
}
export function prepareLife(w){
  if(!w.homes){
    w.homes=[]
    for(const p of w.people)delete p.homeId
  }
  w.talk??=null
  for(const p of w.people){
    if(!p.homeId)initCitizen(w,p)
    p.talkId??=0
    p.links??=[]
  }
  return syncHomeNames(w)
}
// A short care break can overlap a voluntary shift. Deriving it from the
// child's age keeps every view, replay and offline step on the same schedule.
export function nursery(w){
  const result=new Map(),used=new Set()
  const children=w.people.filter(p=>p.age<3&&p.activity!=='hospital'&&!admitted(w,p))
  if(!children.length)return result
  const requested=p=>p.ordered&&p.activity==='care'
  children.sort((a,b)=>Number(requested(b))-Number(requested(a))||b.bornAt-a.bornAt||a.id-b.id)
  const adults=w.people.filter(q=>!occupied(w,q)&&!activePlan(q)&&q.age>=18&&q.health>=50&&q.energy>=15&&q.hunger<85&&
    !q.ordered&&!q.companionId&&!q.visitId&&!q.talkId&&!admitted(w,q)&&q.stunnedUntil<=w.time&&
    ['work','eat','rest','social'].includes(q.activity))
  const waiting=[]
  for(const child of children){
    const elapsed=Math.max(0,w.time-child.bornAt),phase=elapsed%YEAR%24
    result.set(child.id,0)
    if(child.ordered&&child.activity==='rest')continue
    if(phase>=12&&!requested(child)&&child.activity!=='eat')continue
    const parents=child.parents
    const first=Math.floor(elapsed/24)%2
    const free=id=>adults.find(q=>q.id===id&&!used.has(q.id))
    const parent=free(parents[first])??free(parents[1-first])
    if(parent){
      result.set(child.id,parent.id)
      used.add(parent.id)
    }else waiting.push(child)
  }
  // Reserve each parent for their own child before assigning neighbors.
  for(const child of waiting){
    const free=adults.filter(q=>!used.has(q.id))
    const helper=free.find(q=>q.homeId===child.homeId)??free.find(q=>q.job==='healer')??
      free.find(q=>q.trait==='kind')??free[0]
    if(helper){
      result.set(child.id,helper.id)
      used.add(helper.id)
    }
  }
  return result
}
// Lessons use otherwise free social time. A pupil observes a real working
// adult and contributes no labor. Each row holds [mentor, occupation, start].
const duration=7,needed=3
const interests={brave:'farmer',diligent:'woodcutter',devout:'priest',curious:'scholar',kind:'healer'}
function interestOf(p){
  const favorite=!p.auto?(p.baseJob??p.job):preferred[p.priority]??interests[p.trait]
  if(!p.study)return favorite
  let best=JOBS.findIndex(j=>j.id===favorite)
  for(let i=0;i<JOBS.length;i++)if(p.study[i]>p.study[best])best=i
  return JOBS[best].id
}
const canWatch=(w,p)=>p.age>=3&&p.age<16&&p.activity==='social'&&!p.ordered&&
  p.health>=45&&p.energy>=19&&p.hunger<68&&p.stunnedUntil<=w.time&&!admitted(w,p)
const canGuide=(w,q,carers)=>q&&!occupied(w,q)&&!activePlan(q)&&q.age>=18&&q.activity==='work'&&q.health>=50&&
  q.stunnedUntil<=w.time&&!admitted(w,q)&&!q.ordered&&!carers.has(q.id)
function mentorFor(w,p,carers){
  if(!p.lesson||!canWatch(w,p))return
  const [id,job]=p.lesson,q=find(w.people,id)
  if(canGuide(w,q,carers)&&q.job===JOBS[job].id)return q
}
export function learning(w){
  const pupils=new Map(),carers=new Set(nursery(w).values())
  for(const p of w.people)if(p.lesson){
    const q=mentorFor(w,p,carers)
    if(q)pupils.set(p.id,q.id)
  }
  return pupils
}
export function lessonView(w,p){
  const q=p.lesson&&mentorFor(w,p,new Set(nursery(w).values()))
  const interest=p.age>=3&&p.age<16&&p.diedAt==null?interestOf(p):null
  const jobs=eraJobs(w),interestName=find(jobs,interest)?.name??''
  const studied=p.study?.[JOBS.findIndex(j=>j.id===interest)]??0
  const mentorJobName=q?find(jobs,q.job).name:''
  const lessons=p.study?.slice(0,JOBS.length).reduce((n,v)=>n+v,0)??0
  const goal=interestName?interestName+' 일 배우기':''
  const detail=q?mentorJobName+' '+particle(q.name,'이가')+' 일하는 모습을 가까이에서 지켜봐요.':
    !interest?'':studied>=needed?interestName+' 일을 익혀 첫 진로로 삼을 수 있어요.':
      interestName+' 일에 관심이 생겨 어른이 일하는 모습을 보고 싶어 해요.'
  return {mentorId:q?.id??0,mentorName:q?.name??'',mentorJob:q?.job??null,mentorJobName,
    interest,interestName,studied,needed,lessons,progress:Math.min(100,Math.round(studied*100/needed)),
    goal,detail,lastMentorId:p.study?.[JOBS.length]??0,until:q?p.lesson[2]+duration:0,
    sessionProgress:q?Math.round(clamp((w.time-p.lesson[2])*100/duration)):0}
}
function teach(w,walkers){
  const pupils=w.people.filter(p=>p.lesson||canWatch(w,p)&&p.activityUntil-w.time>duration)
  if(!pupils.length)return
  const carers=new Set(nursery(w).values()),used=new Set()
  for(const p of pupils)if(p.lesson){
    const q=mentorFor(w,p,carers)
    if(!q){delete p.lesson;continue}
    used.add(q.id)
    if(w.time-p.lesson[2]<duration)continue
    const i=p.lesson[1],name=eraJobs(w)[i].name
    p.study??=Array(JOBS.length+1).fill(0)
    p.study[JOBS.length]=q.id
    const count=++p.study[i]
    if(count===1||count===needed){
      const text=q.name+'에게 '+name+' 일을 '+(count===1?'처음 배웠습니다.':'세 번 배웠습니다.')
      remember(w,p,text)
      log(w,'event',p.name+' · '+text,p.id)
    }
    delete p.lesson
  }
  for(const p of pupils){
    if(p.lesson||!canWatch(w,p)||p.activityUntil-w.time<=duration)continue
    const interest=interestOf(p)
    let best,score=-1
    for(const q of w.people){
      if(used.has(q.id)||!canGuide(w,q,carers)||q.activityUntil-w.time<=duration)continue
      const value=(q.job===interest?100:0)+(p.parents.includes(q.id)?10:0)+(p.study?.[JOBS.length]===q.id?6:0)-proximity(walkers,p,q)*.48
      if(value>score){best=q;score=value}
    }
    if(best){
      p.lesson=[best.id,JOBS.findIndex(j=>j.id===best.job),w.time]
      used.add(best.id)
    }
  }
}
function careRole(w,p){
  if(p.diedAt!=null||p.age>=3&&p.age<18)return {}
  const care=nursery(w)
  if(p.age<3)return {carer:find(w.people,care.get(p.id))}
  for(const [id,helper] of care)if(helper===p.id)return {child:find(w.people,id)}
  return {}
}
function treatmentView(w,p){
  const healer=p.treatId?p:p.activity==='hospital'?healerFor(w,p):null
  return {healer,atBedside:!!healer&&w.time>=bedsideAt(healer)}
}
export function mindView(w,p,role=careRole(w,p)){
  const lesson=p.age>=3&&p.age<16?lessonView(w,p):null
  return {...observeMind(w,p,find(eraJobs(w),p.job)?.name,routines[p.activity]?.[0],ruleActive(w,p),{...role,lesson,fieldWork:fieldWork(w,p),...treatmentView(w,p)}),
    carerId:role.carer?.id??0,childId:role.child?.id??0,mentorId:lesson?.mentorId??0}
}
function mealDetail(w,p){
  const simple='끼니를 챙길 시간입니다.'
  if(!w.food)return '먹을 것이 더 필요합니다.'
  if(p.stunnedUntil>w.time||!homeOf(w,p))return simple
  const others=w.people.filter(q=>q.id!==p.id&&q.homeId===p.homeId&&q.activity==='eat')
  if(!others.length)return '혼자 끼니를 챙깁니다.'
  // A carer can still have an eating shift while looking after a baby.
  // A shared address alone also does not prove a family relationship.
  const carers=new Set(nursery(w).values())
  const family=others.some(q=>q.age>=3&&!admitted(w,q)&&q.stunnedUntil<=w.time&&!carers.has(q.id)&&
    (isCloseFamily(p,q)||p.parents.some(id=>q.parents.includes(id))))
  return family?'가족과 함께 끼니를 챙깁니다.':simple
}
export function lifeView(w,p){
  const home=homeOf(w,p)??null,plot=home?.plot??newPlot(w)
  const clinic=eraUpgrades(w)[4].name, ill=admitted(w,p)
  const {carer,child}=careRole(w,p)
  const {healer,atBedside}=treatmentView(w,p)
  const lesson=p.lesson&&lessonView(w,p)
  const little=p.age<3&&!ill&&p.diedAt==null
  const activity=ill?'hospital':little?p.age===0?'cradle':'toddle':lesson?.mentorId?'learn':p.activity??'rest'
  const pausedBuild=activity==='build'&&p.stunnedUntil>w.time
  const farm=fieldWork(w,p),paused=pausedBuild||farm==='paused'
  const helper=farm==='help'?fieldHelp(p,plot):null
  const [routine,where]=routines[ill?'hospital':p.activity]??routines.rest
  const place=activity==='learn'?'job':little||child?'home':where
  const patient=activity==='visit'&&find(w.people,p.visitId)
  const travelling=patient&&w.time<visitArrival(p)
  const label=activity==='learn'?'어른의 일을 배우는 중':child?'아이를 돌보는 중':little?
    (p.activity==='eat'?'먹는 중':p.activity==='care'?'돌봄을 받는 중':
      p.age===0?'요람에서 쉬는 중':carer?'걸음마 연습 중':'집에서 쉬는 중'):
    pausedBuild?'집짓기 잠시 중단':farm==='paused'?(activity==='forage'?'채집 잠시 중단':'농사 잠시 중단'):
    helper?helper[0]:activity==='treat'&&!atBedside?'환자에게 가는 중':
    patient?(isCloseFamily(patient,p)?'가족':'친구')+(travelling?' 병문안 가는 중':' 병문안 중'):routine
  const mood=find(MOODS,p.mood)??MOODS[0]
  const until=lesson?.until||p.activityUntil||w.time, start=lesson?.mentorId?p.lesson[2]:(p.activityStart??w.time)+(p.walkDelay||0)
  const elapsedAt=paused?Math.floor(w.time):w.time
  const delay=paused?Math.floor(p.stunnedUntil)-elapsedAt:0
  const companion=find(w.people,p.companionId)
  const visitor=ill&&visitorFor(w,p)
  const detail=farm==='paused'?'기운을 되찾으면 하던 일을 이어갑니다.':helper?helper[1]:child||little?mindView(w,p,{carer,child}).reason:{
    learn:lesson?.detail,
    talk:p.talkId?mindView(w,p).reason:'',
    hospital:clinic+'에서 치료를 받고 있습니다. '+(visitor?particle(visitor.name,'이가')+
      (w.time<visitArrival(visitor)?' 병문안을 오고 있습니다.':' 병문안을 왔습니다.'):'퇴원할 때까지 일을 쉽니다.')+
      (healer?' '+particle(healer.name,'이가')+(atBedside?' 곁에서 돌봅니다.':' 돌보러 오고 있습니다.'):''),
    treat:p.treatId?mindView(w,p).reason:'',
    visit:travelling?clinic+'에 있는 '+patient.name+'에게 병문안을 갑니다.':
      clinic+'에서 '+(patient?.name??'가족')+'의 곁을 지키며 위로합니다.',
    work:find(eraJobs(w),p.job).desc, court:(companion?.name??'이웃')+'에게 마음을 표현합니다.',
    build:pausedBuild?'기운을 되찾으면 하던 공사를 이어갑니다.':home?home.name+' · 완공 시 목재 '+buildCost(home):'',
    eat:activity==='eat'&&mealDetail(w,p),social:'이웃과 이야기를 나누며 긴장을 풉니다.',
    sow:'빈 밭에 씨앗을 뿌립니다.',tend:'물을 대어 작물의 성장을 돕습니다.',
    harvest:'익은 작물을 거두어 이웃과 나눕니다.',forage:'숲에서 먹을 수 있는 열매를 모읍니다.'
  }[activity]??find(LIFE_ORDERS,activity)?.desc
  const actor=liveWalkers(w)?.get(p.id)
  const going=actor?.action==='walk'&&actor.trip?.start===p.activityStart&&!paused
  const incident=occupied(w,p)&&actor?.road
  const status=going?actor.activity:incident?.title||(activePlan(p)?.started!=null?activePlan(p).label:label)
  const context=incident?.result||(incident&&actor.quote)||detail
  return {activity,label:status,place,detail:context,carerId:carer?.id??0,childId:child?.id??0,mentorId:lesson?.mentorId??0,
    until:until+delay,progress:going?0:clip01((elapsedAt-start)/Math.max(1,until-start)),
    admitted:ill,clinic,mood:mood.id,moodName:mood.id==='steady'&&p.griefUntil>w.time?'애도 중':mood.name,recovery:Math.round(p.recovery??100),
    hunger:Math.round(p.hunger??0),energy:Math.round(p.energy??0),stress:Math.round(p.stress??0),
    home,plot,plotName:stages[plot.stage],buildCost:home?buildCost(home):0,
    talkId:p.talkId??0,visitId:p.visitId??0,visitorId:visitor?.id??0,
    treatId:p.treatId??0,healerId:ill&&healer?healer.id:0,atBedside,
    companionId:p.companionId,crushId:p.crushId,affinity:Math.round(p.affinity??0)}
}
const clip01=n=>clamp(n,0,1)
function emotion(p,id){
  p.mood=id
  p.recovery=id==='steady'?100:0
  p.stress=id==='steady'?12:Math.max(55,p.stress)
}
export function setMood(w,id,mood){
  const p=find(w.people,id), state=find(MOODS,mood)
  if(!p||!state)return fail('주민과 마음 상태를 확인해 주세요.')
  if(p.mood===mood)return ok('이미 같은 마음 상태입니다.',id)
  emotion(p,mood)
  const message=p.name+'의 마음 · '+state.name
  remember(w,p,'마음의 변화 · '+state.name)
  log(w,'mood',message,id)
  return ok(message,id)
}
function cancelTalk(w,p){
  const q=find(w.people,p.talkId)
  p.talkId=0
  w.talk=null
  if(q?.talkId===p.id){
    q.talkId=0
    begin(w,q,'work')
  }
}
function begin(w,p,activity,ordered=false,duration=routines[activity][2]){
  if(p.reverie)delete p.reverie
  if(activePlan(p)&&(ordered||activePlan(p).started!=null))p.experience.plan=null
  if(p.walkDelay)delete p.walkDelay
  if(p.lesson)delete p.lesson
  if(p.treatId)delete p.treatId
  if(p.talkId)cancelTalk(w,p)
  p.activity=activity
  p.activityStart=w.time
  p.activityUntil=Math.ceil(w.time+duration)
  p.ordered=ordered
  p.companionId=null
  p.visitId=0
}
// A shock stops the trip before another bedside tick can record an arrival.
// The patient's stay and any other visitor keep their original schedules.
function interruptVisitOrTalk(w,p){
  if(p.visitId||p.talkId||p.treatId)begin(w,p,'rest')
}
function release(w,p){
  if(p.reverie)delete p.reverie
  if(activePlan(p))p.experience.plan=null
  if(w.prayerResponse?.personId===p.id)delete w.prayerResponse
  if(p.talkId)cancelTalk(w,p)
  if(p.treatId)delete p.treatId
  if(p.visited||p.activity==='hospital')syncVisit(w,p,true)
  const q=find(w.people,p.companionId)
  if(q?.companionId===p.id)begin(w,q,'work')
  p.companionId=null
}
function admit(w,p){
  release(w,p)
  const duration=Math.max(14,32-Math.floor(w.era*1.4)-w.upgrades.clinic*2)
  begin(w,p,'hospital',false,duration)
  p.admittedUntil=p.stunnedUntil=p.activityUntil
  emotion(p,'trauma')
  const clinic=eraUpgrades(w)[4].name
  const message=p.name+' · 벼락으로 '+clinic+'에 입원했습니다.'
  remember(w,p,'벼락을 맞아 '+clinic+'에 입원했습니다. 일은 잠시 쉬기로 했습니다.')
  return message
}
// One visitor per admission, independent of the reciprocal courtship link.
// The admission remembers an interrupted visit so a new order always sticks.
const visitorFor=(w,p)=>p.visited&&w.people.find(q=>q.visitId===p.id)
function syncVisit(w,p,end=false){
  const healer=healerFor(w,p)
  if(healer){
    if(end)begin(w,healer,chooseActivity(w,healer,homeOf(w,healer)))
    else healer.activityUntil=Math.min(healer.activityUntil,p.admittedUntil)
  }
  const visitor=visitorFor(w,p)
  if(end)delete p.visited
  if(!visitor)return
  if(end)begin(w,visitor,chooseActivity(w,visitor,homeOf(w,visitor)))
  else visitor.activityUntil=p.admittedUntil
}
function hospitalVisit(w,p){
  if(p.visited){
    const visitor=visitorFor(w,p)
    // An interrupted trip to the clinic is not a visit to remember.
    if(visitor&&w.time===visitArrival(visitor)){
      recordBond(w,'visit',visitor,p)
      if(!isCloseFamily(p,visitor)||keepingPromise(visitor)){
        if(rememberVisit(p,visitor)){
          recordBond(w,'kept',visitor,p)
          remember(w,visitor,p.name+'의 곁을 지키겠다던 약속을 지켰습니다.')
          remember(w,p,particle(visitor.name,'이가')+' 약속을 잊지 않고 병문안을 왔습니다.')
          log(w,'care',particle(visitor.name,'이가')+' 지난번 약속대로 '+p.name+'의 곁을 지켰습니다.',visitor.id)
        }else remember(w,p,'친구 '+particle(visitor.name,'이가')+' 손을 잡아 주니 마음이 놓였습니다.')
      }else remember(w,p,particle(visitor.name,'이가')+' 병문안을 와 주었습니다.')
    }
    return visitor && w.time>=visitArrival(visitor)
  }
  if(w.time-p.activityStart<4||p.admittedUntil-w.time<=3)return false
  const friends=(p.links??[]).slice().sort((a,b)=>b.affinity-a.affinity||b.at-a.at)
  for(const id of [p.partnerId,...p.parents,...p.children,...friends.map(f=>f.id)]){
    const q=find(w.people,id)
    if(!q||q.age<18||q.health<65||q.energy<20||q.hunger>=85||q.stunnedUntil>w.time||
      q.ordered||occupied(w,q)||activePlan(q)||q.visitId||q.treatId||q.companionId||q.activity==='care'||q.activity==='hospital')continue
    const friend=!isCloseFamily(p,q)
    if(friend&&(!areFriends(p,q)||q.talkId||
      w.people.some(r=>admitted(w,r)&&!r.visited&&isCloseFamily(r,q))))continue
    begin(w,q,'visit',false,p.admittedUntil-w.time)
    q.visitId=p.id
    p.visited=true
    remember(w,q,(friend?'친구 ':'')+p.name+'의 병문안을 위해 하던 일을 잠시 멈췄습니다.')
    remember(w,p,(friend?'친구 ':'')+particle(q.name,'이가')+' 병문안을 오려고 길을 나섰습니다.')
    log(w,'care',particle(q.name,'이가')+' 입원한 '+(friend?'친구 ':'')+p.name+'에게 병문안을 갑니다.',p.id)
    break
  }
  return false
}
function familyIds(w,p){
  const ids=new Set([p.id,...p.parents])
  for(const id of p.parents)for(const ancestor of getPerson(w,id)?.parents??[])ids.add(ancestor)
  return ids
}
function openToLove(w,p){
  return p.age>=18 && !p.treatId && p.diedAt==null && p.health>40 && p.happiness>=35 && p.energy>=15 &&
    p.stress<80 && p.stunnedUntil<=w.time && (p.griefUntil<=w.time||p.missingFriend) && !p.companionId
}
export function courtOptions(w,p){
  if(!p||!openToLove(w,p))return []
  const kin=familyIds(w,p)
  return w.people.filter(q=>{
    if(q.id===p.id||q.ordered||q.visitId||!openToLove(w,q))return false
    if(p.partnerId||q.partnerId)return p.partnerId===q.id && q.partnerId===p.id
    if((p.crushId&&p.crushId!==q.id)||(q.crushId&&q.crushId!==p.id))return false
    if(Math.abs(p.age-q.age)>18)return false
    for(const id of familyIds(w,q))if(kin.has(id))return false
    return true
  })
}
function date(w,a,b,ordered){
  recordBond(w,'court',a,b)
  for(const [p,q] of [[a,b],[b,a]]){
    begin(w,p,'court',ordered)
    p.companionId=q.id
    if(!p.partnerId)p.crushId=q.id
    remember(w,p,particle(q.name,'과와')+' 함께 시간을 보내기로 했습니다.')
  }
}
function commit(w,a,b){
  recordBond(w,'love',a,b)
  const allied=a.partnerId===b.id
  for(const [p,q] of [[a,b],[b,a]]){
    p.affinity=clamp(p.affinity+35+(p.trait===q.trait?5:0)+(q.trait==='kind'?4:0))
    p.happiness=clamp(p.happiness+9)
    p.stress=clamp(p.stress-15)
    remember(w,p,q.name+'에게 '+(allied?'고마운 마음':'호감')+'을 전했습니다.')
    begin(w,p,'work')
  }
  if(!allied && Math.min(a.affinity,b.affinity)>=70){
    const from=homeOf(w,a),to=homeOf(w,b)
    const shared=h=>w.people.some(p=>p.age>=18&&p!==a&&p!==b&&p.homeId===h.id)
    const h=shared(from)&&shared(to)?claimHome(w,a):shared(from)?to:shared(to)?from:from.level>=to.level?from:to
    a.homeId=b.homeId=h.id
    h.name=a.name+'·'+b.name+'의 집'
    a.crushId=b.crushId=null
    for(const p of w.people)if(p.age<16&&p.parents.some(id=>id===a.id||id===b.id))p.homeId=h.id
    marry(w,a,b)
    syncHomeNames(w)
  } else log(w,'love',particle(a.name,'과와')+' '+particle(b.name,'이가')+' 마음을 나눴습니다.',a.id)
}
function matchCouple(w,walkers){
  const finishing=p=>walkers&&p.activity==='build'&&(p.walkDelay||homeOf(w,p)?.progress>=.7)
  for(const a of w.people){
    if(finishing(a)||activePlan(a)||occupied(w,a)||a.partnerId||a.ordered||a.visitId||a.talkId||!openToLove(w,a))continue
    const choices=courtOptions(w,a).filter(q=>!q.talkId&&!activePlan(q)&&!occupied(w,q)&&!finishing(q))
    const b=choices.find(q=>q.sex!==a.sex)??choices[0]
    if(b){date(w,a,b,false);return}
  }
}
function farmTask(w,h){
  if(!w.era)return 'forage'
  if(h.plot.stage==='ripe')return 'harvest'
  return ['seed','green'].includes(h.plot.stage)?'tend':'sow'
}
const farmActivities=['sow','tend','harvest','forage']
// Keep the original shift and its end time. Another family member or the
// weather can finish its purpose while the resident is still in the field.
export function fieldWork(w,p){
  if(!p||!farmActivities.includes(p.activity)||p.diedAt!=null)return null
  if(p.stunnedUntil>w.time)return 'paused'
  if(p.activity==='forage')return 'forage'
  const h=homeOf(w,p)
  if(!h)return null
  return farmTask(w,h)===p.activity?p.activity:'help'
}
function fieldHelp(p,plot){
  if(p.activity==='harvest')return ['수확물 정리 중','가족이 거둔 곡식을 모아 정리합니다.','가족이 거둔 곡식을 정리했습니다.']
  if(plot.stage==='ripe')return ['수확 준비 중','다 자란 곡식을 담을 자리를 마련합니다.','곡식을 거둘 준비를 마쳤습니다.']
  if(plot.stage==='fallow')return ['밭 정리 중','수확을 마친 자리를 정돈합니다.','수확을 마친 밭을 정돈했습니다.']
  return ['물 주는 중','씨를 뿌린 자리에 물을 나눠 줍니다.','가족이 씨를 뿌린 자리에 물을 줬습니다.']
}
function meetNeighbors(w,walkers){
  if(w.talk){
    const a=find(w.people,w.talk.a)
    if(a.activityUntil>w.time)return
    const b=find(w.people,w.talk.b)
    const field=farmTask(w,homeOf(w,a))
    const {next,affinity,insight,text}=resolveTalk(w,a,b,w.talk,field)
    kindness(w,a,b,w.talk.topic)
    if(w.talk.topic==='thanks'){
      recordBond(w,'thanks',a,b)
      if(!w.talk.telling)recordBond(w,'promise',a,b)
    }else recordBond(w,'talk',a,b,a.links[0].topic)
    a.talkId=b.talkId=0
    w.talk=null
    for(const [p,q] of [[a,b],[b,a]])remember(w,p,particle(q.name,'과와')+' '+text)
    log(w,'talk',particle(a.name,'과와')+' '+particle(b.name,'이가')+' '+text+' 친밀도 '+affinity+
      (insight?' · 지식 +'+insight:''),a.id)
    begin(w,a,next==='farm'?field:next)
    begin(w,b,'work')
  }
  if(w.time%3!==0)return
  const t=chooseTalk(w,walkers)
  if(!t)return
  const a=find(w.people,t.a),b=find(w.people,t.b)
  begin(w,a,'talk')
  begin(w,b,'talk')
  a.talkId=b.id
  b.talkId=a.id
  w.talk=t
}
export function orderLife(w,id,action,otherId=null){
  const p=find(w.people,id),order=find(LIFE_ORDERS,action)
  if(!p||!order)return fail('주민과 행동을 확인해 주세요.')
  if(admitted(w,p)){
    if(action!=='care')return fail('입원 중에는 치료에 집중합니다.')
    if(p.careUntil>w.time)return fail('이미 곁에서 돌보고 있습니다.')
    p.careUntil=w.time+14
    remember(w,p,'입원 중에 추가 돌봄을 받기 시작했습니다.')
    return ok(p.name+' 곁에서 치료와 회복을 돕습니다.',id)
  }
  if(p.age<16&&['work','farm','build','ritual'].includes(action))return fail('16세부터 맡을 수 있는 일입니다.')
  if(p.age<3&&action==='sing')return fail('세 살이 되면 노래를 부를 수 있습니다.')
  if(p.stunnedUntil>w.time&&!['care','rest'].includes(action))return fail('기운을 차릴 때까지 잠시 기다려 주세요.')
  if(p.companionId)return fail('두 사람의 만남이 끝날 때까지 기다려 주세요.')
  const h=homeOf(w,p)
  const task=action==='farm'?farmTask(w,h):action
  if(action==='farm'){
    if(p.activity===task)return fail('이미 '+routines[task][0]+'입니다.')
    const other=task!=='forage'&&w.people.find(q=>q.homeId===p.homeId&&q.activity===task&&fieldWork(w,q)===task)
    if(other)return fail(particle(other.name,'이가')+' 이미 '+routines[task][0]+'입니다.')
  }
  if(action==='build'&&p.activity==='build'&&p.ordered)return fail('이미 부탁한 집을 짓고 있습니다.')
  if(action==='build'&&h.level>=5)return fail('이미 최고 단계의 집입니다.')
  if(action==='build'&&h.progress>=.98&&w.people.some(q=>q.homeId===h.id&&q.activity==='build')){
    return fail('식구가 집을 마무리하고 있습니다.')
  }
  if(action==='build'&&w.wood<buildCost(h))return fail('집을 지을 목재가 부족합니다.')
  if(action==='ritual'&&w.food<6)return fail('제의에 바칠 식량 6이 필요합니다.')
  if(action==='court'){
    const choices=courtOptions(w,p)
    const other=otherId==null?choices[0]:find(choices,otherId)
    if(!other)return fail('두 사람 모두 만날 준비가 되었을 때만 가능합니다.')
    date(w,p,other,true)
  } else {
    begin(w,p,task,true)
    remember(w,p,p.age<3?(action==='care'?'집에서 돌봄을 받기 시작했습니다.':'집에서 잠시 쉬기로 했습니다.'):'신의 뜻을 따르기로 했습니다. '+order.name)
  }
  const message=p.name+' · '+routines[p.activity][0]
  log(w,'event',message,id)
  return ok(message,id)
}

function tendPlots(w){
  if(!w.era)return
  // Growth is applied after the clock ticks, including the final wet second.
  const speed=(w.rainUntil>=w.time?1.75:1)*(seasonOf(w.time)===3&&w.era<9?.5:1)*(1+.11*w.upgrades.farm)
  for(const h of w.homes){
    const plot=h.plot
    if(plot.stage==='wild')plot.stage='fallow'
    if(plot.stage!=='green'&&plot.stage!=='seed')continue
    plot.progress=clip01(plot.progress+speed/54)
    if(plot.progress>=1)plot.stage='ripe'
    else if(plot.progress>=.32)plot.stage='green'
  }
}
function chooseActivity(w,p,h){
  // A short personal routine alternates with longer shifts. Staggered
  // schedules keep the village running while one household is asleep.
  const previous=p.activity
  const round=p.rounds++
  const chance=((Math.imul(round+3,2654435761)^Math.imul(p.id,2246822519))>>>0)/4294967296
  if(p.hunger>=68&&w.food>0)return 'eat'
  if(p.energy<19||(p.priority==='rest'&&p.energy<40))return 'rest'
  if(p.health<47||p.mood!=='steady'&&(p.stress>47||chance<.38))return 'care'
  if(p.age<3)return chance<.4?'social':'rest'
  if(p.age<16)return chance<.45?'social':chance<.7?'sing':'rest'
  if(previous!=='work')return 'work'
  if(w.food<2*w.people.length)return p.job==='farmer'?'work':farmTask(w,h)
  if(!round){
    const first=['','forage','ritual','build','sing','work','care','build','social']
    if(first[p.id])return first[p.id]==='forage'?farmTask(w,h):first[p.id]
  }
  if(p.job==='farmer'||p.priority==='family'&&chance<.58||h.plot.stage==='ripe'&&chance<.45)return farmTask(w,h)
  if(h.level<5&&w.wood>=buildCost(h)+30&&chance<(p.job==='woodcutter'?.62:.14))return 'build'
  if(w.food>3*w.people.length && (p.job==='priest'||p.trait==='devout'||p.priority==='faith')&&chance<.7)return 'ritual'
  if(p.stress>50)return 'rest'
  if(chance>.88)return 'sing'
  if(chance>.7||p.trait==='kind'&&chance>.48)return 'social'
  if(chance>.56)return farmTask(w,h)
  return 'work'
}
function finishActivity(w,p,h){
  const achieved=p.reverie&&fieldWork(w,p)!=='help'&&(p.activity!=='ritual'||w.food>=6)
  const plot=h.plot
  let text='',type='event',harvested=0,sower
  const wasOrdered=p.ordered
  if(fieldWork(w,p)==='help'){
    if(wasOrdered)text=fieldHelp(p,plot)[2]
  }else switch(p.activity){
    case 'hospital':
      if(p.health<65){
        p.admittedUntil=p.activityUntil=p.stunnedUntil=w.time+6
        syncVisit(w,p)
        return
      }
      syncVisit(w,p,true)
      p.admittedUntil=p.stunnedUntil=0
      p.energy=Math.max(74,p.energy)
      p.stress=clamp(p.stress-18)
      text=eraUpgrades(w)[4].name+'에서 퇴원했습니다. 건강 '+Math.round(p.health)
      type='care'
      break
    case 'court': {
      const other=find(w.people,p.companionId)
      if(other?.companionId===p.id){commit(w,p,other);return}
      break
    }
    case 'build':
      if(h.level<5&&h.progress>=.98&&w.wood>=buildCost(h)){
        const cost=buildCost(h)
        h.level++
        h.progress=0
        w.wood-=cost
        for(const member of w.people)if(member.homeId===h.id)member.happiness=clamp(member.happiness+8)
        text=h.name+' '+h.level+'단계 완공 · 목재 −'+cost
        type='upgrade'
      }else if(h.level<5)text=h.progress<.98?'가족과 함께 집을 손봤습니다.':'목재가 모자라 집 짓기를 잠시 멈췄습니다.'
      break
    case 'forage':
      w.food+=8
      w.knowledge++; w.totalKnowledge++
      text='먹을 수 있는 열매를 찾아냈습니다. 식량 +8 · 지식 +1'
      type='harvest'
      break
    case 'sow':
      if(plot.stage==='fallow'||plot.stage==='wild'){
        plot.stage='seed';plot.progress=.03;plot.farmerId=p.id
        text='가족의 밭에 씨를 뿌렸습니다.'
      }
      break
    case 'tend':
      if(plot.stage==='green'||plot.stage==='seed'){
        plot.progress=clip01(plot.progress+.35)
        plot.stage=plot.progress===1?'ripe':'green'
      }
      text='밭에 물을 대고 작물을 돌봤습니다.'
      break
    case 'harvest':
      if(plot.stage==='ripe'){
        const yieldFood=Math.round(20*harvestFactor(w)*(p.trait==='diligent'?1.25:1))
        // The sower may have moved or died since planting. Keep the plot's
        // attribution without inventing a memory for someone in the archive.
        if(plot.farmerId)sower=getPerson(w,plot.farmerId)
        if(sower&&sower!==p&&sower.diedAt==null)remember(w,sower,particle(p.name,'이가')+' 내가 뿌린 씨앗의 결실을 거뒀습니다.')
        delete plot.farmerId
        plot.stage='fallow';plot.progress=0
        w.food+=yieldFood
        harvested=yieldFood
        text='가족의 밭에서 곡식을 거뒀습니다. 식량 +'+yieldFood
        type='harvest'
      }
      break
    case 'sing': {
      const listeners=w.people.filter(q=>q.homeId===p.homeId||q.activity==='social')
      for(const q of listeners){
        q.stress=clamp(q.stress-9)
        q.happiness=clamp(q.happiness+4)
      }
      w.faith+=3
      text='노래로 '+listeners.length+'명의 마음을 달랬습니다. 신앙 +3'
      type='song'
      break
    }
    case 'ritual':
      if(w.food>=6){
        const gift=(p.trait==='devout'?24:16)+2*w.upgrades.temple
        w.food-=6
        w.faith+=gift
        text='제물을 나누며 기도했습니다. 식량 −6 · 신앙 +'+gift
        p.happiness=clamp(p.happiness+9)
      }else text='식량이 부족해 제의 대신 짧은 기도를 올렸습니다.'
      type='ritual'
      break
    case 'care':
      text='돌봄을 받았습니다. 건강 '+Math.round(p.health)+' · 긴장 '+Math.round(p.stress)
      type='care'
      break
    case 'rest':text='집에서 쉬며 기운을 되찾았습니다.';break
    case 'work':text=find(eraJobs(w),p.job).name+' 일을 마쳤습니다.';break
    case 'social':
      p.happiness=clamp(p.happiness+5)
      p.stress=clamp(p.stress-13)
      break
  }
  if(text&&(wasOrdered||type!=='event'||p.activity==='sow')){
    remember(w,p,sower&&sower!==p?particle(sower.name,'이가')+' 심은 곡식을 거뒀습니다. 식량 +'+harvested:text)
    const announce=wasOrdered||p.activity==='hospital'||p.rounds<=1||type==='upgrade'||w.time>=(w.nextLifeLog??0)
    if(announce||harvested){
      const entry=log(w,type,p.name+' · '+text,p.id)
      if(type==='upgrade'&&p.activity==='build'){
        const adviser=buildingAdviser(w,p)
        if(adviser)entry.adviserId=adviser.id
      }
      if(harvested){
        entry.homeId=h.id
        entry.food=harvested
        if(sower)entry.sowerId=sower.id
      }
      if(announce)w.nextLifeLog=w.time+14
    }
  }
  if(p.reverie)fulfillReverie(w,p,log,remember,achieved&&(p.activity!=='build'||type==='upgrade'))
  completePlan(w,p,log,remember)
  const next=chooseActivity(w,p,h)
  begin(w,p,next,false,routines[next][2]+(p.id+p.rounds)%5)
}

// Arrival happens on a single simulation tick, including on offline catch-up.
// It is independent of family visits and never alters the discharge timer.
function bedsideCare(w,healer){
  const patient=find(w.people,healer.treatId)
  if(!patient||!admitted(w,patient))return
  patient.happiness=clamp(patient.happiness+6)
  patient.stress=clamp(patient.stress-5)
  const gesture=patient.age<3?'이불을 덮어 주었습니다.':'물을 건넸습니다.'
  remember(w,healer,patient.name+'의 곁에 앉아 상처를 살피고 '+gesture)
  remember(w,patient,particle(healer.name,'이가')+' 곁에서 상처를 살펴 주니 마음이 놓였습니다.')
  log(w,'care',particle(healer.name,'이가')+' 병상에서 '+patient.name+'의 상처를 살피고 '+gesture,healer.id)
}
function individualStep(w,p,hungry,watched,walkers){
  if(p.griefId&&p.griefUntil<=w.time){
    delete p.griefId
    delete p.missingFriend
  }
  const h=homeOf(w,p)
  const activity=p.activity
  if(activity==='treat'&&w.time===bedsideAt(p))bedsideCare(w,p)
  const onRoad=travelling(w,p,walkers)
  const inWard=activity==='hospital'&&(!walkers||arrived(walkers.get(p.id),'hospital'))
  const comfort=inWard&&hospitalVisit(w,p)
  if(comfort)p.happiness=clamp(p.happiness+.35)
  const receiving=activity==='care'&&!onRoad||inWard
  const resting=activity==='rest'&&!onRoad
  const supported=receiving||resting||activity==='social'||activity==='court'||activity==='talk'
  const hard=w.laws.work==='hard'&&activity==='work'
  const homeComfort=h.level*.14
  const help=p.careUntil>w.time
  p.hunger=clamp(p.hunger+((activity==='eat'&&!onRoad||receiving)&&!hungry?-8:activity==='eat'&&onRoad?0:.60))
  p.energy=clamp(p.energy+(resting?3.8+homeComfort:receiving?1.25:activity==='eat'?.5:hard?-.91:-.46)
    -(p.mood==='sleepless'?.28:p.mood==='low'?.18:0))
  p.stress=clamp(p.stress+(supported?-1.82-homeComfort:hard?.53:.12)
    +(p.mood==='anxious'?.27:0)+(hungry?.45:0)-(help?1:0)-(comfort?.6:0))
  if(p.stress>=88&&p.mood==='steady'){
    emotion(p,p.energy<30?'sleepless':'anxious')
    remember(w,p,'긴장이 쌓여 잠시 쉬어 가기로 했습니다.')
  }
  if(p.mood!=='steady'){
    p.recovery=clamp(p.recovery+(activity==='care'?4:activity==='hospital'?1.35:supported?1.15:.24)+(help?2.5:0)+(comfort?.8:0)+(watched?.75:0))
    if(p.recovery>=100){
      emotion(p,'steady')
      remember(w,p,'이웃의 도움과 휴식으로 마음의 안정을 되찾았습니다.')
      log(w,'mood',p.name+' · 마음의 안정을 되찾았습니다.',p.id)
    }
  }
  if(watched&&!hungry)p.health=clamp(p.health+.25)
  if(receiving){
    const medical=activity==='hospital'?1.68+w.era*.17+w.upgrades.clinic*.21:.67
    p.health=clamp(p.health+medical+(help?1.45:0))
  }
  // This tick accounts for the second just elapsed. Freeze only the affected
  // person's shift. Other residents and natural crop growth continue.
  if(p.stunnedUntil>=w.time&&(activity==='build'||farmActivities.includes(activity))){
    p.activityStart++
    p.activityUntil++
    if(p.reverie)delete p.reverie
    return
  }
  if(onRoad){
    p.walkDelay=(p.walkDelay||0)+1
    p.activityUntil++
    if(p.reverie)p.reverie.until=p.activityUntil
    return
  }
  if(activity==='build'&&h.level<5)h.progress=Math.min(.99,h.progress+1/Math.max(1,p.activityUntil-p.activityStart-(p.walkDelay||0)))
  // The patient's discharge controls the end of a visit, even if treatment is extended.
  if(activity!=='visit'&&activity!=='talk'&&p.activityUntil<=w.time)finishActivity(w,p,h)
}

function tryBirth(w) {
  w.nextBirth = w.time + 12
  if (w.laws.birth === 'forbid' || w.people.length >= capacity(w) || w.food < w.people.length * 2) return
  const fee = w.laws.birth === 'encourage' ? 15 : 5
  if (w.food < fee) return
  const couples = []
  for (const a of w.people) {
    if (a.sex !== '여' || !a.fertile || a.age < 18 || a.age > 44 || !a.partnerId || a.health < 45 || a.happiness < 30 || admitted(w,a)) continue
    if (w.time - a.lastBirth < YEAR) continue
    const b = find(w.people, a.partnerId)
    if (!b || !b.fertile || b.age < 18 || b.age > 59 || b.health < 45 || b.happiness < 30 || admitted(w,b)) continue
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
  recordBond(w,'birth',a,b,child.id)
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
const discoveries = [
  '동굴 벽에 들소 떼의 이동 경로를 그렸습니다.',
  '씨앗의 싹이 잘 트는 달을 토기에 새겼습니다.',
  '주석의 양을 바꿔 더 단단한 청동을 만들었습니다.',
  '풀무질을 달리해 쇠붙이의 불순물을 줄였습니다.',
  '그림자의 길이를 재어 탑의 높이를 알아냈습니다.',
  '물레방아의 날개를 넓혀 더 많은 곡식을 빻았습니다.',
  '망원경으로 목성 곁의 작은 빛들을 관찰했습니다.',
  '증기 기관의 새 밸브로 연료를 아꼈습니다.',
  '관측 위성의 사진에서 해류의 변화를 발견했습니다.',
  '먼 항성의 빛에서 물이 있는 행성의 흔적을 읽었습니다.'
]
function localEvent(w) {
  w.nextEvent = w.time + 65 + Math.floor(random(w) * 40)
  const available=w.people.filter(p=>!admitted(w,p)&&!p.visitId&&!p.treatId&&!p.talkId)
  if(!available.length)return
  const selected=pick(w,available)
  const p=selected.age<3?available.find(q=>q.age>=16):selected
  if(!p)return
  const who = particle(p.name, '이가')
  let message
  switch (Math.floor(random(w) * 5)) {
    case 0:
      w.wood += 22
      message = who + ' 해변에서 표류목을 발견했습니다. 목재 +22'
      break
    case 1: {
      const discovery = 12 + 3*w.era*w.era
      w.knowledge += discovery
      w.totalKnowledge += discovery
      message = who + ' ' + discoveries[w.era] + ' 지식 +' + discovery
      break
    }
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

function step(w,walkers) {
  const r = rates(w,walkers)
  w.time++
  const mind=walkers&&agency(w)
  if(mind?.solo?.done){
    const choice=mind.solo,p=find(w.people,choice.id)
    mind.solo=null
    if(choice.answer&&p===choice.actor&&choice.era===w.era&&w.time-choice.at<18&&choice.start===p.activityStart&&
       launchReverie(w,p,choice.answer,begin,farmTask,log,remember))mind.visits.set(p.id,w.time)
    else mind.next=Math.min(mind.next,w.time+4)
  }
  roadside(w,walkers,log,remember)
  if(w.road){
    pursue(w,begin,farmTask)
    cooperate(w,walkers,arrived,log,remember)
  }
  appointments(w,walkers,begin)
  tendPlots(w)
  w.food = Math.max(0, w.food + r.foodRate)
  w.wood += r.woodRate
  w.faith += r.faithRate
  w.knowledge += r.knowledgeRate
  w.totalKnowledge += r.knowledgeRate
  const hungry = w.food === 0 && r.foodRate < 0
  const hard = w.laws.work === 'hard'
  const festival = w.laws.work === 'festival'
  const mood = (hungry ? 12 : 76) + r.kindness + (festival ? 14 : hard ? -32 : 0)
  const heal = hungry ? -.31 : .04 + .55 * r.care + .025 * w.upgrades.clinic + (w.era>=4?.04:0) + (festival ? .1 : hard ? -.19 : 0)
  const lifeExtension = 3*w.upgrades.clinic + (w.era>=4?3:0) + (w.era>=8?8:0) + (w.projects[9]>=4?6:0)
  const care=nursery(w)
  for (let i = w.people.length - 1; i >= 0; i--) {
    const p = w.people[i]
    const previousAge=p.age
    p.age = Math.floor((w.time - p.bornAt) / YEAR)
    if(previousAge<p.age&&p.age<=3){
      const milestone=['','첫돌을 맞았습니다.','두 돌을 맞았습니다.','세 살이 되어 노래를 배울 수 있습니다.'][p.age]
      remember(w,p,milestone)
      log(w,'life',particle(p.name,'이가')+' '+milestone,p.id)
    }
    if (previousAge<16 && p.age >= 16) {
      const interest=interestOf(p),i=JOBS.findIndex(j=>j.id===interest)
      const learned=p.auto&&p.priority==='village'&&p.study?.[i]>=needed
      if(learned){
        p.baseJob=p.job=interest
        p.firstTrade=w.time+30
      }
      delete p.study
      delete p.lesson
        const text=learned?'어른에게 배운 '+eraJobs(w)[i].name+' 일을 첫 진로로 택했습니다.':'열여섯 살이 되어 어른들과 함께 일할 수 있습니다.'
      remember(w,p,text)
      log(w,'event',particle(p.name,'이가')+' '+text,p.id)
    }
    if(p.firstTrade&&p.firstTrade<=w.time)delete p.firstTrade
    const blessed = p.blessedUntil > w.time
    const rest = p.priority === 'rest'
    const target = blessed ? 100 : clamp(mood + (rest ? 12 : 0) + (p.partnerId ? 3 : 0)
      + homeOf(w,p).level - p.stress*.12 - (p.mood==='steady'?0:12) - (p.hunger>85?10:0))
    p.happiness = clamp(p.happiness + (target - p.happiness) * .012)
    p.health = clamp(p.health + heal + (rest ? .08 : 0) + (blessed ? .6 : 0))
    const old = p.age >= p.lifespan + lifeExtension
    if (!blessed && (old || p.health <= 0)) die(w, p, old ? '노환' : hungry ? '굶주림' : '과로')
    else individualStep(w,p,hungry,p.age<3&&!!care.get(p.id)&&(!walkers||arrived(walkers.get(care.get(p.id)),'tendBaby')),walkers)
  }
  if (!w.people.length) return
  if (w.time % (YEAR / 4) === 0) assignJobs(w,walkers)
  if (w.time % (YEAR / 4) === 7) matchCouple(w,walkers)
  meetNeighbors(w,walkers)
  if (w.time >= w.nextBirth) tryBirth(w)
  if (w.time >= w.nextEvent) localEvent(w)
  checkEra(w)
  ask(w)
  refreshJobs(w)
  teach(w,walkers)
}
export function advance(w, seconds,walkers) {
  if (!Number.isFinite(seconds) || seconds <= 0) return w
  if (!w.homes) prepareLife(w)
  const raw = w.time + seconds
  const end = Math.abs(raw - Math.round(raw)) < 1e-9 ? Math.round(raw) : raw
  w.time = Math.floor(w.time)
  const steps = Math.floor(end)
  if (w.time < steps) refreshJobs(w)
  while (w.time < steps && w.people.length) step(w,walkers)
  w.time = end
  if(w.prayerResponse&&w.time>=w.prayerResponse.at+replyDuration)delete w.prayerResponse
  return w
}
