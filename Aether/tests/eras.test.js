import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  createWorld, advance, getStats, getCost, upgrade, ERAS, JOBS, UPGRADES,
  eraJobs, eraUpgrades, research, researchInfo, pendingPrayer, answerPrayer
} from '../src/sim.js'
import {pack, unpack, save, load, loadLegacy, SAVE_KEY, defaults} from '../src/save.js'

function atAge(i) {
  const w=createWorld(5432)
  w.era=i
  w.totalKnowledge=ERAS[i].threshold
  return w
}

test('a new community has basic shelter and discovers all ten ages in order without input', () => {
  const w=createWorld(418)
  assert.equal(w.knowledge,0)
  assert.equal(w.totalKnowledge,0)
  assert.equal(upgrade(w,'house').ok,true)
  const names=[ERAS[0].name], transitions=[]
  for(let s=0;s<8*3600 && w.era<9;s+=5) {
    const previous=w.era
    advance(w,5)
    if (previous===w.era) continue
    assert.equal(w.era,previous+1)
    assert.ok(w.logs.some(l=>l.type==='era' && l.text.includes(ERAS[w.era].name)))
    transitions.push(w.time)
    names.push(ERAS[w.era].name)
  }
  assert.deepEqual(names,[
    '구석기 시대','신석기 시대','청동기 시대','철기 시대','고전 시대',
    '중세 시대','근세','산업 시대','현대','미래 시대'
  ])
  assert.ok(transitions[0]>=90 && transitions[0]<=145)
  assert.ok(w.time<8*3600 && w.people.length>0)
  assert.equal(getStats(w).nextEra,null)
  assert.ok(w.projects.every(n=>n===0))
  assert.equal(researchInfo(w,0).available,true)
  assert.equal(research(w,0).ok,true)
  assert.equal(w.era,9)
  assert.deepEqual(unpack(pack(w,defaults)).w,w)
})

test('age-specific roles and buildings keep stable job and upgrade IDs', () => {
  const allNames=new Set()
  for (const [i,era] of ERAS.entries()) {
    const w=atAge(i)
    assert.ok(era.tech && era.desc && era.perks)
    assert.ok(!i || era.threshold>ERAS[i-1].threshold)
    assert.deepEqual(eraJobs(w).map(j=>j.id),JOBS.map(j=>j.id))
    assert.deepEqual(eraUpgrades(w).map(j=>j.id),UPGRADES.map(j=>j.id))
    const tools=[...eraJobs(w),...eraUpgrades(w)]
    assert.ok(tools.every(tool=>tool.name && tool.desc))
    allNames.add(tools.map(tool=>tool.name).join(' '))
    assert.equal(upgrade(w,'house').ok,true)
    assert.ok(w.logs[0].text.includes(eraUpgrades(w)[0].name))
  }
  assert.equal(allNames.size,10)
})

test('every historical transition has a material effect on citizens or production', () => {
  const ages=ERAS.map((_,i)=>atAge(i))
  const stats=ages.map(getStats)
  assert.ok(stats[1].foodRate>stats[0].foodRate)
  assert.ok(stats[2].woodRate>stats[1].woodRate)
  assert.ok(stats[3].foodRate>stats[2].foodRate)
  for(const i of [3,4]) {
    ages[i].people[0].health=55
    advance(ages[i],1)
  }
  assert.ok(ages[4].people[0].health>ages[3].people[0].health)
  assert.ok(stats[5].faithRate>stats[4].faithRate && stats[5].foodRate>stats[4].foodRate)
  assert.ok(stats[6].knowledgeRate>stats[5].knowledgeRate)
  assert.equal(stats[7].woodRate,stats[6].woodRate*2)
  assert.ok(getCost(ages[7],'farm').wood<getCost(ages[6],'farm').wood)
  assert.equal(stats[8].care,stats[7].care*2)
  assert.equal(stats[9].knowledgeRate,stats[8].knowledgeRate+2)
  assert.ok(Math.abs(stats[9].foodRate-stats[8].foodRate-4)<1e-10)
  assert.ok(stats.every((s,i)=>!i || s.capacity>stats[i-1].capacity))
})

test('each age brings a different opening request with a working reward', () => {
  const titles=new Set()
  for(let i=0;i<ERAS.length;i++) {
    const w=atAge(i)
    advance(w,14)
    const {person,request}=pendingPrayer(w)
    titles.add(request.name)
    const key=request.pay
    w[key]=request.cost
    assert.equal(answerPrayer(w,person.id,'grant').ok,true)
    assert.equal(w[key],key==='faith'?10:0)
    assert.equal(w.answers,1)
    assert.ok(!pendingPrayer(w))
  }
  assert.equal(titles.size,10)
})

test('research charges exactly the quoted price and can advance an age immediately', () => {
  const w=atAge(0)
  const info=researchInfo(w), old=structuredClone(w)
  assert.ok(info.available)
  assert.equal(research(w).ok,true)
  for(const [resource,cost] of Object.entries(info.cost)) assert.equal(w[resource],old[resource]-cost)
  assert.equal(w.knowledge,info.gain)
  assert.equal(w.totalKnowledge,info.gain)
  assert.equal(getStats(w).researchBonus,4)
  assert.ok(getStats(w).knowledgeRate>getStats(old).knowledgeRate)
  assert.equal(researchInfo(w).level,1)
  assert.notEqual(researchInfo(w).name,info.name)
  w.faith=w.food=w.wood=10000
  assert.ok(research(w).ok)
  assert.ok(research(w).ok)
  assert.equal(w.era,1)
  assert.ok(researchInfo(w,0).complete)
  assert.ok(w.logs[0].type==='era')
  assert.equal(getStats(w).researchBonus,12)
})

test('locked, unaffordable and finished projects cannot consume resources or award credit twice', () => {
  const w=atAge(2)
  w.faith=0
  let before=structuredClone(w)
  for(const i of [-1,20,1.5,3,2])assert.equal(research(w,i).ok,false)
  assert.deepEqual(w,before)
  w.faith=w.food=w.wood=10000
  for(let i=0;i<3;i++)assert.ok(research(w,0).ok)
  assert.equal(w.era,2)
  assert.equal(researchInfo(w,0).complete,true)
  before=structuredClone(w)
  assert.equal(research(w,0).ok,false)
  assert.deepEqual(w,before)
})

test('future expeditions have five distinct persistent goals and a final production boost', () => {
  const w=atAge(9)
  w.faith=w.wood=w.food=1e6
  const names=new Set()
  for (let i=0;i<5;i++) {
    const r=researchInfo(w)
    names.add(r.name)
    assert.equal(r.level,i)
    assert.equal(r.max,5)
    const before=getStats(w)
    assert.ok(research(w).ok)
    const after=getStats(w)
    if (i===0) assert.ok(after.faithRate>before.faithRate)
    if (i===1) assert.ok(after.woodRate>before.woodRate)
    if (i===2) assert.ok(after.foodRate>before.foodRate)
    if (i===4) assert.equal(after.knowledgeRate,before.knowledgeRate*1.5)
  }
  assert.equal(names.size,5)
  assert.equal(researchInfo(w).name,'두 번째 고향')
  assert.ok(researchInfo(w).complete && !researchInfo(w).available)
  assert.equal(research(w).ok,false)
  assert.deepEqual(unpack(pack(w,defaults)).w,w)
})

test('new games start in the Paleolithic until the player explicitly restores a legacy save', t => {
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const old=createWorld(8)
  delete old.projects
  old.knowledge=20
  old.totalKnowledge=20
  const raw=JSON.stringify({version:1,at:123456,w:old,prefs:defaults})
  const values=new Map([['aether.island.v1',raw]])
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,value)
  }})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  const fresh=load()
  assert.equal(fresh.w.era,0)
  assert.equal(fresh.w.totalKnowledge,0)
  assert.ok(!fresh.failed)
  const data=loadLegacy(), w=data.w
  assert.equal(values.has(SAVE_KEY),false)
  assert.equal(data.at,123456)
  assert.equal(w.era,5)
  assert.equal(w.totalKnowledge,ERAS[5].threshold+20)
  assert.equal(w.knowledge,20)
  assert.deepEqual(w.people,old.people)
  assert.deepEqual(w.logs,old.logs)
  assert.ok(save(w,data.prefs))
  assert.equal(values.get('aether.island.v1'),raw)
  assert.equal(JSON.parse(values.get(SAVE_KEY)).version,2)
  assert.deepEqual(load().w,w)
  old.era=4
  old.totalKnowledge=6000
  const advanced=unpack(JSON.stringify({version:1,at:123456,w:old,prefs:defaults})).w
  assert.ok(advanced.era>=5 && advanced.totalKnowledge>=6000)
  assert.equal(advanced.knowledge,20)
  values.set('aether.island.v1','not JSON')
  assert.equal(loadLegacy(),null)
  values.delete('aether.island.v1')
  assert.equal(loadLegacy(),null)
  assert.deepEqual(load().w,w)
})

test('malformed project state is rejected on import', () => {
  for(const value of [null, [], [1,2,3], Array(10).fill(-1), Array(10).fill(4)]) {
    const w=createWorld(42)
    w.projects=value
    assert.throws(()=>unpack(pack(w,defaults)))
  }
})
