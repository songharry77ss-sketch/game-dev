import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,answerPrayer,createWorld} from '../src/sim.js'
import {scenes} from '../src/epochs.js'
import {newWalker,setRoutes,step,changeRoads} from '../src/paths.js'
import {arrangeCare,stayAtHome} from '../src/childhood.js'
import {careView} from '../src/careView.js'

// Exercise the real family roster and path follower with a fixed approach.
// The game's random animation phases have no bearing on these observations.
function scene(branch,at=156,distance=0){
  const w=createWorld(228)
  advance(w,14)
  assert.ok(answerPrayer(w,9,branch).ok)
  advance(w,at-w.time)
  setRoutes(w.era,scenes[w.era])
  const people=new Map(w.people.map((p,i)=>[p.id,newWalker(p,i,{x:500,y:440})]))
  arrangeCare(w,people)
  const child=people.get(23),adult=people.get(child.careSeat.other)
  if(adult){
    adult.x=adult.careSeat.x+distance
    adult.y=adult.careSeat.y
  }
  function move(dt){
    advance(w,dt)
    arrangeCare(w,people)
    stayAtHome(child,w,dt)
    if(adult)step(adult,dt,w.time,people,w,scenes[w.era])
  }
  move(0)
  return {w,people,child,adult,move,view:a=>careView(w,a,people)}
}

test('an assigned father has travel thoughts until the kneeling pose really starts',()=>{
  const {w,child,adult,move,view}=scene('grant',156,25)
  assert.equal(adult.id,9)
  assert.equal(adult.action,'walk')
  assert.ok(Math.hypot(child.x-adult.x,child.y-adult.y)<20)
  const before=structuredClone(w)
  const father=view(adult),baby=view(child)
  assert.deepEqual([father.arrived,father.role,father.childName,father.adultName],[false,'아빠','지유','이안'])
  assert.match(father.thought,/지유/)
  assert.doesNotMatch(father.thought,/쉬렴/)
  assert.equal(baby.arrived,false)
  assert.match(baby.detail,/아빠 이안이.+오고 있어요/)
  assert.equal(baby.thought,'새근새근…')
  assert.deepEqual(w,before)
  move(.7)
  assert.equal(adult.action,'tendBaby')
  assert.equal(view(adult).arrived,true)
  assert.equal(view(child).arrived,true)
  assert.equal(view(adult).thought,'아가야, 편히 쉬렴.')
  assert.equal(view(child).thought,'옹알옹알…')
})

test('a new era reroutes both the cradle and the caregiver from their actual positions',()=>{
  for(const distance of [0,420]){
    const {w,child,adult,move,view}=scene('grant',162,distance)
    assert.equal(view(adult).arrived,distance===0)
    const pair=[adult,child]
    const positions=()=>pair.map(a=>[a.x,a.y])
    const before=positions()
    w.era++
    setRoutes(w.era,scenes[w.era])
    for(const a of pair){
      changeRoads(a)
      assert.equal(a.trip,null)
    }
    assert.deepEqual(positions(),before)
    move(0)
    assert.deepEqual(positions(),before)
    const remaining=pair.map(a=>a.trip.left)
    move(.01)
    assert.equal(adult.action,'walk')
    assert.equal(child.action,'cradle')
    pair.forEach((a,i)=>{
      const d=Math.hypot(a.x-before[i][0],a.y-before[i][1])
      assert.ok(d>0&&d<=a.trip.speed*.01+1e-7)
      assert.ok(a.trip.left>0&&a.trip.left<remaining[i])
      assert.equal(view(a).arrived,false)
    })
  }
})

test('the two outcomes for 지유 use the actual mother, father or neighbor',()=>{
  const grant=scene('grant',162),trial=scene('trial',162)
  assert.equal(grant.view(grant.child).adultId,9)
  assert.deepEqual(trial.child.p.parents,[16,15])
  assert.equal(trial.view(trial.child).role,'엄마')
  assert.equal(trial.view(trial.child).adultName,'여울')
  assert.equal(trial.view(trial.people.get(9)),null)
  const neighbor=scene('trial',197)
  assert.equal(neighbor.view(neighbor.adult).role,'이웃')
  assert.equal(neighbor.view(neighbor.child).adultName,'아린')
  assert.match(neighbor.view(neighbor.child).detail,/이웃 아린과/)
  assert.match(neighbor.view(neighbor.adult).detail,/걸음마/)
  assert.equal(neighbor.view(neighbor.child).thought,'아장아장…')
  neighbor.adult.p.children.push(neighbor.child.id)
  neighbor.adult.p.homeId=neighbor.child.p.homeId
  assert.equal(neighbor.view(neighbor.child).role,'이웃')
})

test('the two-year-old can take steps, eat or ask for comfort',()=>{
  const {child,adult,view}=scene('grant',162)
  child.p.age=2
  child.action='walk'
  child.x+=14
  assert.ok(view(child).arrived)
  assert.equal(view(child).thought,'한 번 더!')
  assert.match(view(adult).thought,/한 걸음/)
  child.p.activity='eat'
  assert.match(view(child).detail,/식사/)
  assert.match(view(adult).thought,/먹어/)
  assert.equal(view(child).thought,'냠냠.')
  child.p.activity='care'
  assert.equal(view(child).thought,'안아 줘…')
  assert.match(view(adult).detail,/달래고/)
})

test('distance, stale assignments, interruptions and empty seats never appear as a reunion',()=>{
  const {w,child,adult,view}=scene('grant',162)
  for(const change of [{atCradle:null},{atCradle:w.time+1},{caringFor:999},
    {x:child.x+100},{action:'walk'},{scared:1},{strike:1}]){
    const original={...adult}
    Object.assign(adult,change)
    assert.equal(view(child).arrived,false)
    assert.equal(view(adult).arrived,false)
    Object.assign(adult,original)
    delete adult.strike
  }
  adult.p.admittedUntil=w.time+1
  assert.equal(view(child),null)
  adult.p.admittedUntil=0
  adult.careSeat.other=12
  assert.equal(view(child),null)
  const alone=scene('grant',150)
  assert.equal(alone.view(alone.child),null)
  assert.equal(alone.view(null),null)
})
