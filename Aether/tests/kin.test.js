import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, advance } from '../src/sim.js'
import { kinPage } from '../src/kin.js'

test('Founders and newborns use recorded IDs even when parent order and names differ',()=>{
  const w=createWorld(45)
  const founder=kinPage(w,w.people[16])
  assert.deepEqual(founder.parents.map(q=>[q.id,q.role]),[[2,'mother'],[1,'father']])
  advance(w,24)
  const baby=w.people.find(q=>q.age===0)
  const [a,b]=baby.parents.map(id=>w.people.find(q=>q.id===id))
  a.name=b.name=baby.name='지유'
  const family=kinPage(w,baby)
  assert.equal(family.self.person.age,0)
  assert.deepEqual(family.parents.map(q=>[q.id,q.role,q.duplicate]),[[a.id,'mother',true],[b.id,'father',true]])
  assert.equal(kinPage(w,b).children[0].id,baby.id)
  b.sex='여'
  assert.deepEqual(kinPage(w,baby).parents.map(q=>q.role),['mother','mother'])
})

test('A lost record cannot become another resident or the current spouse',()=>{
  const w=createWorld(12)
  const child=w.people[16],parent=w.people.shift()
  parent.diedAt=0
  w.dead=[parent]
  const current=w.people[0]
  current.partnerId=9
  assert.deepEqual(kinPage(w,child).parents.map(q=>q.id),[2,1])
  assert.equal(kinPage(w,child).parents[1].person.diedAt,0)
  w.dead=[]
  current.name=parent.name
  assert.equal(kinPage(w,child).parents[1].person,undefined)
  assert.equal(kinPage(w,current).partner.id,9)
  assert.equal(kinPage(w,current).parents.length,0)
})

test('All 320 child links remain reachable at four per page without changing the save',()=>{
  const w=createWorld(123),p=w.people[0]
  p.children=Array.from({length:320},(_,i)=>i+21)
  const links=[...p.children]
  const all=[]
  for(let i=0;i<80;i++){
    const family=kinPage(w,p,i)
    assert.equal(family.children.length,4)
    all.push(...family.children.map(q=>q.id))
  }
  assert.equal(kinPage(w,p,99).page,79)
  assert.deepEqual(all.reverse(),links)
  assert.deepEqual(p.children,links)
})
