import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  advance, cast, createWorld, eraJobs, ERAS, getPerson, orderLife,
  research, researchInfo, researchLeads
} from '../src/sim.js'
import {defaults, pack, unpack} from '../src/save.js'

test('previewing a project does not reroll residents or change the unattended seed', () => {
  const w=createWorld(277), other=structuredClone(w)
  const list=researchLeads(w)
  assert.deepEqual(list.map(p=>p.kind),['knowledge','food','wood'])
  assert.equal(new Set(list.map(p=>p.id)).size,3)
  for (const lead of list) {
    const p=getPerson(w,lead.id)
    assert.equal(p.name,lead.name)
    assert.equal(eraJobs(w).find(job=>job.id===p.job).name,lead.job)
    assert.ok(p.age>=18)
  }
  for (let i=0;i<40;i++) {
    researchLeads(w)
    advance(w,1)
  }
  advance(other,40)
  assert.deepEqual(w,other)
})

test('named specialists pay the full price then earn exactly the previewed extra resources', () => {
  const kinds=new Set()
  for (const index of [0,1,9]) {
    const initial=createWorld(277)
    initial.era=index
    initial.totalKnowledge=ERAS[index].threshold
    initial.faith=initial.food=initial.wood=1e6
    const project=researchInfo(initial)
    const plain=structuredClone(initial)
    assert.ok(research(plain).ok)
    for (const lead of researchLeads(initial)) {
      const w=structuredClone(initial)
      const result=research(w,index,lead.id,lead.token)
      assert.equal(result.personId,lead.id)
      assert.deepEqual(result.lead,lead)
      assert.ok(result.message.includes(lead.name) && result.message.includes(lead.label))
      assert.ok(getPerson(w,lead.id).history[0].text.includes(project.name))
      assert.equal(w.logs.find(log=>log.type==='research').personId,lead.id)
      for (const key of ['wood','faith','food','knowledge','totalKnowledge']) {
        const extra=(key===lead.kind || (key==='totalKnowledge' && lead.kind==='knowledge'))
        assert.equal(w[key],plain[key]+(extra?lead.amount:0))
      }
      assert.deepEqual(unpack(pack(w,defaults)).w,w)
      kinds.add(lead.kind)
    }
  }
  assert.equal(kinds.size,4)
})

test('a scholar can close the last gap to an era with their own contribution', () => {
  const w=createWorld(277)
  const lead=researchLeads(w).find(l=>l.kind==='knowledge')
  w.totalKnowledge=ERAS[1].threshold-researchInfo(w).gain-lead.amount
  assert.ok(research(w,0,lead.id).ok)
  assert.equal(w.era,1)
  assert.equal(w.totalKnowledge,ERAS[1].threshold)
})

test('a healer helps the named patient and both remember it without skipping admission', () => {
  const w=createWorld(277)
  w.faith=1000
  assert.ok(cast(w,'bolt',10).ok)
  const lead=researchLeads(w).find(l=>l.kind==='health')
  const patient=getPerson(w,10), before=patient.health
  assert.equal(lead.targetId,10)
  assert.ok(lead.detail.includes(patient.name))
  assert.ok(research(w,0,lead.id,lead.token).ok)
  assert.equal(patient.health,before+lead.amount)
  assert.equal(patient.activity,'hospital')
  assert.ok(patient.history[0].text.includes(lead.name))
  assert.ok(getPerson(w,lead.id).history[0].text.includes(patient.name))
  assert.deepEqual(unpack(pack(w,defaults)).w,w)
})

test('stale choices, invalid leaders and unaffordable projects have no side effects', () => {
  const w=createWorld(277)
  const lead=researchLeads(w)[0]
  function reject(id,token) {
    const snapshot=structuredClone(w)
    assert.equal(research(w,0,id,token).ok,false)
    assert.deepEqual(w,snapshot)
  }
  assert.deepEqual(researchLeads(w,1),[])
  reject(19)
  reject(12345)
  reject(lead.id,'expired')
  assert.ok(orderLife(w,lead.id,'rest').ok)
  reject(lead.id)
  w.faith=0
  const other=researchLeads(w)[0]
  reject(other.id,other.token)
  w.faith=w.food=w.wood=1000
  assert.ok(research(w,0,other.id,other.token).ok)
  reject(other.id,other.token)
  assert.ok(research(w,0).ok)
  assert.ok(research(w,0).ok)
  assert.deepEqual(researchLeads(w,0),[])
})

test('a changed patient invalidates the offer before spending anything', () => {
  const w=createWorld(277)
  getPerson(w,1).health=94.5
  const lead=researchLeads(w).find(l=>l.kind==='health')
  assert.equal(lead.amount,5)
  getPerson(w,2).health=66
  const before=structuredClone(w)
  assert.equal(research(w,0,lead.id,lead.token).ok,false)
  assert.deepEqual(w,before)
})
