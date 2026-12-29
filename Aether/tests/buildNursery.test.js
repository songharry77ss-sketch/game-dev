import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,createWorld,getPerson,orderLife,upgrade} from '../src/sim.js'
import {arrangeCare} from '../src/childhood.js'
import {activityPoint,homePoint} from '../src/settlement.js'
import {scenes} from '../src/epochs.js'

function beforeBirth(){
  const w=advance(createWorld(228),14)
  assert.ok(answerPrayer(w,9,'grant').ok)
  return advance(w,107)
}

function family(builder=9){
  const w=beforeBirth()
  assert.ok(upgrade(w,'clinic').ok)
  advance(w,12)
  assert.equal(w.time,133)
  assert.ok(answerPrayer(w,9,'grant').ok)
  assert.ok(orderLife(w,builder,'build').ok)
  const baby=getPerson(w,23)
  assert.equal(baby.name,'지유')
  assert.equal(baby.bornAt,132)
  assert.equal(baby.homeId,getPerson(w,9).homeId)
  return w
}

function carePositions(w){
  const actors=new Map(w.people.map(p=>[p.id,{id:p.id,p}]))
  arrangeCare(w,actors)
  return actors
}

function nurserySeats(w,child=23){
  const actors=carePositions(w)
  const baby=actors.get(child).careSeat
  const carer=actors.get(baby.other)?.careSeat
  if(child===23){
    const {x,y}=homePoint(w,getPerson(w,child).homeId)
    assert.deepEqual([baby.x,baby.y],[x+9,y+14])
    assert.deepEqual([carer.x,carer.y],[x-9,y+5])
  }
  return {baby,carer}
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function checkBuilder(w,id,{baby,carer}){
  const point=activityPoint(w,getPerson(w,id))
  assert.equal(point.action,'build')
  assert.ok(distance(point,baby)>=42,`era ${w.era}, builder ${id} overlaps the cradle`)
  if(carer)assert.ok(distance(point,carer)>=38,`era ${w.era}, builder ${id} overlaps the caregiver`)
  return point
}

test('Ian can build beside Jiyu and Byeolha without displacing either across all eras',()=>{
  const w=family()
  for(let era=0;era<scenes.length;era++){
    w.era=era
    const before=structuredClone(w)
    const seats=nurserySeats(w)
    assert.equal(seats.baby.other,14)
    checkBuilder(w,9,seats)
    assert.deepEqual(w,before)
  }
})

test('asking Byeolha instead leaves Ian at the cradle and uses the opposite side',()=>{
  const w=family(14),other=family(9)
  for(let era=0;era<scenes.length;era++){
    w.era=other.era=era
    const seats=nurserySeats(w)
    assert.equal(seats.baby.other,9)
    const a=checkBuilder(other,9,nurserySeats(other)),b=checkBuilder(w,14,seats)
    const {x,i}=homePoint(w,getPerson(w,9).homeId)
    assert.ok((a.x-x)*(b.x-x)<0,`era ${era}: both builders on the same side`)
    for(const child of w.people){
      if(child.age>=3||child.id===23||homePoint(w,child.homeId).i!==i)continue
      checkBuilder(w,14,nurserySeats(w,child.id))
      checkBuilder(other,9,nurserySeats(other,child.id))
    }
  }
})

test('before Jiyu is born only a shared nursery can change the original work positions',()=>{
  const w=beforeBirth()
  assert.ok(orderLife(w,14,'build').ok)
  for(let era=0;era<scenes.length;era++){
    w.era=era
    for(const id of [9,14]){
      const p=getPerson(w,id),{x,y,s,i}=homePoint(w,p.homeId)
      // In the early modern scene, homes 2 and 6 share this physical door.
      const shared=w.people.filter(q=>q.age<3&&homePoint(w,q.homeId).i===i)
      if(shared.length){
        for(const child of shared)checkBuilder(w,id,nurserySeats(w,child.id))
        continue
      }
      const side=id%2?1:-1
      assert.deepEqual(activityPoint(w,p),{
        action:'build',x:x+side*23*s,y:y+5*s,face:[x+side*6*s,y+14*s]
      })
    }
  }
})

test('two families at one early modern address have separate cradles and room for care',()=>{
  const w=beforeBirth()
  w.era=6
  const a=getPerson(w,21),b=getPerson(w,22)
  assert.notEqual(a.homeId,b.homeId)
  assert.deepEqual(homePoint(w,a.homeId),homePoint(w,b.homeId))
  const actors=carePositions(w)
  const first=actors.get(a.id).careSeat,second=actors.get(b.id).careSeat
  assert.equal(first.y,second.y)
  assert.equal(Math.abs(first.x-second.x),44)
  const carer=actors.get(second.other).careSeat
  assert.deepEqual([carer.x,carer.y],[second.x-18,second.y-9])
})
