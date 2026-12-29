import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {makeEncounterProgress} from '../src/encounter-progress.js'
import {makeEncounters} from '../src/encounters.js'
import {startStory} from '../src/walk-stories.js'

const a={name:'A',id:'a',lines:['hello','again']},b={name:'B',id:'b',lines:['hey']}
function storage(value){
  return {
    getItem(){return value??null},
    setItem(k,s){if(this.full)throw Error('quota');value=s},
    removeItem(){value=null}
  }
}
test('Eleven traversed metres unlock a single line, postponed during another conversation',()=>{
  const p={x:0,z:0,y:.15,mode:'walk',speed:1.5},f={x:0,z:1}
  const story=startStory(p)
  for(let i=0;i<110;i++){
    f.x=p.x+=.1
    assert.equal(story.step(p,f,.07,false),false)
  }
  assert.equal(story.step(p,f,.07,true),true)
  assert.equal(story.meters,11)
  assert.equal(story.step(p,f,.07,true),false)
})
test('No credit for waiting, walking against a wall, a detached companion or a jump cut',()=>{
  const p={x:0,z:0,y:.15,mode:'walk',speed:1.5},f={x:0,z:1}
  const s=startStory(p)
  for(let i=0;i<400;i++)s.step(p,f,.05,true)
  p.x=60;s.step(p,f,.05,true)
  p.x=0;s.step(p,f,.05,true)
  p.grounded=false;p.x=.1;s.step(p,f,.05,true)
  p.grounded=true;p.x=.2;f.z=5;s.step(p,f,.05,true)
  assert.equal(s.meters,0)
  assert.equal(s.done,false)
})
test('An old save, two tabs, repeat walks, a dialogue and a reset share one journal',()=>{
  const store=storage('{"a":0,"b":0}')
  const left=makeEncounterProgress([a,b],store),right=makeEncounterProgress([a,b],store)
  assert.equal(left.completeWalk(a),true)
  assert.equal(right.refresh(),true)
  assert.deepEqual([...right.walked],['a'])
  assert.equal(right.advance(a),1)
  assert.equal(right.completeWalk(b),true)
  assert.equal(left.completeWalk(a),true)
  assert.equal(left.lastLine(a),'again')
  assert.deepEqual([...left.walked],['a','b'])
  assert.equal(right.reset(),true)
  assert.equal(left.completeWalk(a),false)
  assert.equal(store.getItem(),null)
  assert.equal(left.walked.size,0)
})
test('No false awards from imported IDs, pending memories survive quota errors and retry on dialogue',()=>{
  const store=storage('{"a":0,"_walks":["b","unknown"]}')
  const progress=makeEncounterProgress([a,b],store)
  assert.equal(progress.walked.size,0)
  store.full=true
  assert.equal(progress.completeWalk(a),true)
  assert.equal(progress.saved,false)
  progress.refresh()
  assert.equal(progress.walked.has(a.id),true)
  store.full=false
  progress.advance(b)
  assert.equal(progress.saved,true)
  assert.deepEqual([...makeEncounterProgress([b,a],store).walked],['a'])
})
test('All five stories leave the four original dialogue bookmarks and actors intact',()=>{
  const cast=makeEncounters(new Scene(),storage())
  const lines=new Set()
  for(const actor of cast.actors){
    cast.resetRoutes()
    const p={x:actor.x+.9,z:actor.z,y:.15,mode:'walk',speed:1.5}
    const greeting=cast.interact(p)
    assert.ok(cast.invite(actor,p))
    let result
    for(let i=0;i<125;i++){
      p.z+=i%20<10?.1:-.1
      result??=cast.shareStory(p,.07,true)
    }
    assert.equal(result.name,actor.name)
    assert.equal(cast.memory(actor),result.text)
    assert.equal(cast.lastLine(actor),greeting.text)
    assert.equal(cast.interact(p).index,1)
    lines.add(result.text)
    assert.equal(cast.companion,actor)
  }
  assert.equal(lines.size,5)
  assert.equal(cast.walked,5)
  cast.resetProgress()
  assert.equal(cast.walked,0)
})
