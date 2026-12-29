import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  advance, cast, createWorld, getStats, getPerson, prepareLife, lifeView,
  orderLife, courtOptions, setMood, MOODS, ERAS, eraUpgrades, YEAR
} from '../src/sim.js'
import { pack, unpack, defaults } from '../src/save.js'

const copy = w => unpack(pack(w,defaults)).w
const fields = ['homeId','energy','hunger','stress','mood','recovery','crushId','affinity',
  'activity','activityStart','activityUntil','admittedUntil','companionId','visitId','ordered','rounds',
  'griefUntil','careUntil']

test('old v2 residents retain their identities and households immediately, with deterministic plots and no RNG change', () => {
  const w = createWorld(277)
  const seed = w.seed
  assert.deepEqual(w.people.map(p => p.name), '하람 소라 다온 나래 가온 아린 시온 루나 이안 미르 서진 하늘 단우 별하 라온 여울 태오 도아 은우 이슬'.split(' '))
  assert.deepEqual(w.people.map(p=>p.id),Array.from({length:20},(_,i)=>i+1))
  assert.deepEqual(w.people.slice(0,8).map(p=>p.partnerId),[2,1,4,3,6,5,8,7])
  const old = structuredClone(w)
  delete old.homes
  for (const p of old.people) for (const key of fields) delete p[key]
  const migrated = copy(old)
  assert.equal(migrated.seed,seed)
  assert.deepEqual(migrated,w)
  assert.deepEqual(prepareLife(migrated),w)
  assert.equal(migrated.homes.length,12)
  assert.ok(migrated.homes.some(h=>h.progress>0))
  for(const child of migrated.people.slice(16)){
    for(const pid of child.parents) assert.equal(getPerson(migrated,pid).homeId,child.homeId)
  }
  old.era=5
  old.totalKnowledge=ERAS[5].threshold
  const later=copy(old)
  assert.ok(later.homes.every(h=>h.plot.stage==='fallow'))
  assert.equal(lifeView(later,later.people[0]).home.name,'하람·소라의 집')
  assert.deepEqual(copy(later),later)
})

test('an injured resident goes to the correct clinic, cannot walk or work, and is discharged', () => {
  for(const era of [0,5,8,9]){
    const w=createWorld(277), p=w.people[0]
    w.era=era;w.totalKnowledge=ERAS[era].threshold
    const food=getStats(w).foodRate
    const result=cast(w,'bolt',p.id)
    assert.ok(result.ok && result.message.includes('입원'))
    assert.equal(p.health,35)
    assert.equal(p.stunnedUntil,p.admittedUntil)
    assert.ok(getStats(w).foodRate<food)
    const v=lifeView(w,p)
    assert.equal(v.activity,'hospital')
    assert.equal(v.place,'clinic')
    assert.equal(v.clinic,eraUpgrades(w)[4].name)
    assert.equal(v.mood,'trauma')
    assert.equal(orderLife(w,p.id,'work').ok,false)
    assert.ok(orderLife(w,p.id,'care').ok)
    advance(w,4)
    assert.ok(p.health>35 && p.stress<55)
    const reloaded=copy(w)
    advance(w,v.until-4)
    advance(reloaded,v.until-4)
    assert.deepEqual(w,reloaded)
    assert.ok(!lifeView(w,p).admitted && p.health>=65)
    assert.ok(p.history.some(l=>l.text.includes('퇴원')))
    assert.ok(w.logs.some(l=>l.type==='care' && l.personId===p.id))
  }
})

test('two immediate strikes kill a resident with 35 health even under a divine blessing', () => {
  const w=createWorld(277),p=w.people[0]
  cast(w,'bless',p.id)
  cast(w,'bolt',p.id)
  assert.equal(p.health,35)
  assert.equal(p.activity,'hospital')
  const restored=copy(w)
  const result=cast(restored,'bolt',p.id)
  assert.ok(result.ok && result.message.includes('사망'))
  assert.equal(restored.deaths,1)
  assert.ok(!restored.people.some(q=>q.id===p.id))
  const archive=copy(restored)
  const departed=getPerson(archive,p.id)
  assert.equal(departed.cause,'벼락')
  assert.equal(departed.health,0)
  assert.ok(departed.history.some(l=>l.text.includes('입원')))
  assert.ok(departed.history.some(l=>l.text.includes('세상을 떠났습니다')))
  assert.ok(archive.logs.some(l=>l.type==='death' && l.personId===p.id))
  assert.equal(getPerson(archive,2).partnerId,null)
  assert.equal(getPerson(archive,2).mood,'low')
})

test('family visits pause work, bring comfort, survive saves and finish on discharge', () => {
  const w=createWorld(277), [patient,visitor]=w.people
  cast(w,'bolt',patient.id)
  advance(w,3)
  assert.equal(visitor.visitId,0)
  const legacy=structuredClone(w)
  for(const p of legacy.people)delete p.visitId // already-admitted residents in a previous save
  const old=copy(legacy)
  advance(old,1)
  assert.equal(old.people[1].visitId,patient.id)
  advance(w,1)
  assert.equal(lifeView(w,patient).visitorId,visitor.id)
  assert.equal(lifeView(w,visitor).place,'clinic')
  assert.equal(visitor.activity,'visit')
  assert.equal(visitor.visitId,patient.id)
  assert.equal(visitor.companionId,null)
  assert.ok([patient,visitor].every(p=>p.history.some(x=>x.text.includes('병문안'))))
  const restored=copy(w), ordered=copy(w)
  assert.ok(orderLife(ordered,visitor.id,'work').ok)
  assert.equal(ordered.people[1].visitId,0)
  assert.ok(getStats(ordered).faithRate>getStats(w).faithRate)
  advance(w,10)
  advance(ordered,10)
  assert.ok(patient.recovery>ordered.people[0].recovery)
  assert.ok(patient.stress<ordered.people[0].stress)
  assert.equal(lifeView(ordered,ordered.people[0]).visitorId,0)
  advance(restored,10)
  assert.deepEqual(restored,w)
  cast(w,'bless',patient.id)
  assert.equal(visitor.activityUntil,patient.admittedUntil)
  advance(w,5)
  assert.equal(patient.admittedUntil,0)
  assert.equal(visitor.visitId,0)
  assert.notEqual(visitor.activity,'visit')
  assert.deepEqual(w,copy(w))
})

test('only one available adult relative visits, respecting orders, dates and hospitalization', () => {
  const w=createWorld(277)
  assert.ok(orderLife(w,1,'rest').ok)
  cast(w,'bolt',17)
  advance(w,4)
  assert.deepEqual(w.people.filter(p=>p.visitId===17).map(p=>p.id),[2])
  assert.equal(getPerson(w,1).activity,'rest')
  const bad=structuredClone(w)
  Object.assign(bad.people[0],{activity:'visit',visitId:17,activityUntil:getPerson(w,17).admittedUntil,ordered:false})
  assert.throws(()=>copy(bad))
  cast(w,'bolt',2)
  assert.equal(getPerson(w,2).activity,'hospital')
  assert.equal(getPerson(w,2).visitId,0)
  assert.deepEqual(w,copy(w))
  const coupled=createWorld(277)
  assert.ok(orderLife(coupled,1,'court',2).ok)
  cast(coupled,'bolt',17)
  advance(coupled,5)
  assert.equal(getPerson(coupled,2).companionId,1)
  assert.equal(lifeView(coupled,getPerson(coupled,17)).visitorId,0)
  const adult=createWorld(277)
  getPerson(adult,17).bornAt=-20*YEAR
  cast(adult,'bolt',1)
  cast(adult,'bolt',2)
  advance(adult,4)
  assert.ok([1,2].includes(getPerson(adult,17).visitId))
  assert.equal(adult.people.filter(p=>p.visitId).length,1)
})

test('loss of either relative ends the visit immediately without undoing the death', () => {
  for(const id of [1,2]){
    const w=createWorld(277)
    cast(w,'bolt',1)
    advance(w,4)
    assert.equal(getPerson(w,2).visitId,1)
    cast(w,'meteor',id)
    assert.equal(getPerson(w,id).health,0)
    assert.ok(!w.people.some(p=>p.visitId||p.activity==='visit'))
    const restored=copy(w)
    advance(restored,40)
    assert.equal(getPerson(restored,id).health,0)
    assert.equal(restored.deaths,1)
  }
})

test('each emotional state can be supported and recovered without charging resources', () => {
  for(const mood of MOODS.filter(m=>m.id!=='steady')){
    const w=createWorld(4),p=w.people[0]
    const before=w.faith
    assert.ok(setMood(w,p.id,mood.id).ok)
    assert.equal(lifeView(w,p).moodName,mood.name)
    assert.equal(p.recovery,0)
    assert.ok(orderLife(w,p.id,'care').ok)
    assert.equal(w.faith,before)
    advance(w,14)
    assert.ok(p.recovery>=50)
    assert.ok(orderLife(w,p.id,'care').ok)
    advance(w,14)
    assert.equal(p.mood,'steady')
    assert.ok(p.history.some(l=>l.text.includes('안정')))
    const original=structuredClone(w)
    assert.equal(setMood(w,p.id,'unknown').ok,false)
    assert.deepEqual(w,original)
  }
})

test('adults meet by mutual choice, become attached, and start a shared home', () => {
  const w=createWorld(47),a=getPerson(w,9),b=getPerson(w,10)
  assert.equal(orderLife(w,a.id,'court',17).ok,false)
  assert.deepEqual(courtOptions(w,getPerson(w,17)),[])
  assert.deepEqual(courtOptions(w,getPerson(w,1)).map(p=>p.id),[2])
  assert.ok(courtOptions(w,a).includes(b))
  assert.ok(orderLife(w,a.id,'court',b.id).ok)
  assert.equal(b.companionId,a.id)
  assert.equal(orderLife(w,b.id,'court',13).ok,false)
  advance(w,14)
  assert.ok(a.affinity>0 && b.affinity>0)
  assert.equal(a.crushId,b.id)
  assert.equal(b.partnerId,null)
  assert.ok(orderLife(w,b.id,'court',a.id).ok)
  advance(w,14)
  assert.equal(a.partnerId,b.id)
  assert.equal(b.partnerId,a.id)
  assert.equal(a.homeId,b.homeId)
  assert.equal(a.crushId,null)
  assert.ok(a.history.some(l=>l.text.includes('가족')))
  assert.ok(orderLife(w,a.id,'court',b.id).ok)
  advance(w,14)
  assert.equal(a.affinity,100)
  const c=getPerson(w,15),d=getPerson(w,16)
  c.parents=[1,2];d.parents=[1,2]
  assert.ok(!courtOptions(w,c).includes(d))
})

test('household projects, sowing, tending, harvesting and offerings have real resource effects', () => {
  const w=createWorld(97),p=w.people[0],h=lifeView(w,p).home
  const prior=h.level
  orderLife(w,p.id,'build')
  advance(w,7)
  assert.ok(h.progress>0 && h.progress<1)
  const reloaded=copy(w)
  advance(w,10)
  advance(reloaded,10)
  assert.deepEqual(w,reloaded)
  assert.equal(h.level,prior+1)
  assert.equal(h.progress,0)
  assert.ok(p.history.some(l=>l.text.includes('완공')))
  assert.ok(orderLife(w,p.id,'farm').ok)
  assert.equal(p.activity,'forage')
  advance(w,12)
  assert.ok(p.history.some(l=>l.text.includes('열매')))
  w.era=1;w.totalKnowledge=ERAS[1].threshold
  assert.ok(orderLife(w,p.id,'farm').ok)
  assert.equal(p.activity,'sow')
  advance(w,10)
  assert.equal(h.plot.stage,'seed')
  assert.ok(orderLife(w,p.id,'farm').ok)
  assert.equal(p.activity,'tend')
  advance(w,12)
  assert.equal(h.plot.stage,'green')
  // Winter plots grow at half the regular rate.
  for(let s=0;s<45 && h.plot.stage!=='ripe';s++)advance(w,1)
  assert.equal(h.plot.stage,'ripe')
  assert.ok(orderLife(w,p.id,'farm').ok)
  assert.equal(p.activity,'harvest')
  advance(w,11)
  assert.ok(p.history.some(l=>l.text.includes('곡식')))
  assert.equal(h.plot.stage,'fallow')
  w.food=0
  assert.equal(orderLife(w,p.id,'ritual').ok,false)
  w.food=200
  assert.ok(orderLife(w,p.id,'ritual').ok)
  advance(w,15)
  assert.ok(p.history.some(l=>l.text.includes('식량 −6 · 신앙 +')))
})

test('a minute without player input includes meals, courtship, construction, song, ritual and gathering', () => {
  const w=createWorld(277), seen=new Set()
  const untouched=structuredClone(w)
  for(let i=0;i<60;i++){
    advance(w,1)
    for(const p of w.people)seen.add(p.activity)
  }
  for(const k of ['build','sing','ritual','forage','eat','court','work']) assert.ok(seen.has(k),k)
  for(const type of ['love','song','ritual','harvest','upgrade'])assert.ok(w.logs.some(l=>l.type===type),type)
  advance(untouched,60)
  assert.deepEqual(w,untouched)
  assert.deepEqual(copy(w),w)
})

test('invalid home and mood fields are not accepted from file imports', () => {
  const w=createWorld(7)
  for(const mutate of [
    x=>x.people[0].activity='unknown', x=>x.people[0].mood='unknown',
    x=>x.homes[0].level=10, x=>x.homes[0].plot.progress=9, x=>x.people[0].homeId=300
  ]){
    const bad=structuredClone(w)
    mutate(bad)
    assert.throws(()=>copy(bad))
  }
})
