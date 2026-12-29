import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {planLine,sampleLine,replySeconds} from '../src/articulation.js'
import {makeEncounters} from '../src/encounters.js'

const at=(plan,t)=>sampleLine(plan,(t+.41)/plan.rate,{})
const first=word=>{
  const plan=planLine(word)
  return at(plan,plan.keys[0].t)
}
test('Korean vowels, lip closures and pauses have distinct poses',()=>{
  assert.ok(first('아').open>first('이').open+.4)
  assert.ok(first('우').round>first('아').round+.85)
  for(const letter of ['마','바','파','빠']){
    const p=planLine(letter)
    const {t,length}=p.keys[0]
    const close=at(p,t-.44*length)
    assert.ok(close.seal>.95&&close.open<.1)
  }
  const gap=planLine('봐요! 안녕')
  const middle=(gap.keys[1].t+gap.keys[2].t)/2
  assert.equal(at(gap,middle).open,0)
  const rest={open:0,seal:0,round:0,accent:0}
  for(const time of [-1,0,replySeconds,5]){
    assert.deepEqual(sampleLine(gap,time,{}),rest)
  }
  for(const text of ['','…!','ㄱ','11','힣','안녕하십니까?','삼십 번이나 했어.']){
    const plan=planLine(text)
    for(let i=0;i<180;i++)for(const value of Object.values(sampleLine(plan,i/60,{}))){
      assert.ok(Number.isFinite(value)&&value>=0&&value<=1)
    }
  }
})

test('A moving companion cannot interrupt the remaining subtitle or take the next line',()=>{
  const scene=new Scene(), people=makeEncounters(scene)
  people.resetRoutes(true)
  const {actors}=people
  const player={x:actors[3].x,z:actors[3].z+3,y:.15,mode:'walk'}
  const first=people.interact(player)
  assert.equal(first.name,actors[3].name)
  assert.equal(first.index,0)
  let closer=false
  for(let frame=1;frame<first.duration*30;frame++){
    const target=people.update(1/30,frame/30,player)
    assert.equal(target,actors[3])
    if(Math.hypot(player.x-actors[0].x,player.z-actors[0].z)<2.4)closer=true
  }
  assert.ok(closer)
  const next=people.interact(player)
  assert.equal(next.name,first.name)
  assert.equal(next.index,1)
  assert.notEqual(next.text,first.text)
  const other={...player,x:actors[2].x,z:actors[2].z+1}
  assert.equal(people.update(.05,4.15,other),actors[2])
  assert.equal(people.interact(other).name,actors[2].name)
  people.resetRoutes()
  assert.equal(people.interact(player),null)
})

test('Every authored line changes the jaw without losing finite morph weights',()=>{
  const scene=new Scene(),people=makeEncounters(scene)
  for(const actor of people.actors){
    const p={mode:'walk',x:actor.x,z:actor.z+1,y:.15}
    const face=scene.getObjectByName(actor.name).getObjectByName('facial-surface')
    for(let k=0;k<4;k++){
      const line=people.interact(p)
      assert.equal(line.index,k)
      let peak=0
      for(let i=0;i<90;i++){
        people.update(1/30,i/30,p)
        const weights=face.morphTargetInfluences
        for(const weight of weights)assert.ok(weight>=0&&weight<=1)
        peak=Math.max(peak,weights[0])
      }
      assert.ok(peak>.35,line.text)
      for(const index of [0,4,5])assert.equal(face.morphTargetInfluences[index],0)
    }
  }
})
