import test from 'node:test'
import assert from 'node:assert/strict'
import {roadStory} from '../src/roadStories.js'

const world=Object.freeze({time:8,era:0,rainUntil:0,food:10})
const a=Object.freeze({id:1,age:36,name:'미르',health:90,energy:75,hunger:20})
const b=Object.freeze({...a,id:2,name:'아린'})
const meet=(serial,previous=null)=>roadStory(world,a,b,serial,previous)
const deck=Array.from({length:14},(_,i)=>i)

test('a meeting is repeatable and its four lines belong to the caller',()=>{
  const once=meet(0)
  const again=meet(0)
  assert.deepEqual(once,again)
  assert.equal(once.lines[0],'아린아, 불이 꺼져!')
  once.lines[0]=''
  assert.deepEqual(meet(0),again)
  assert.equal(new Set(deck.map(i=>meet(i).id)).size,14)
  assert.notEqual(meet(14).id,meet(0).id)
  assert.match(meet(4).lines[1],/^미르야, /)
  const sol='솔'.normalize('NFD')
  assert.ok(roadStory(world,a,{...b,name:sol},0).lines[0].startsWith(sol+'아, '))
  assert.ok(roadStory(world,a,{...b,name:'Luna✨'},0).lines[0].startsWith('Luna✨, '))
})

test('a shared incident is remembered when the speakers swap places',()=>{
  for(const rainUntil of [0,25]){
    const w={...world,rainUntil}
    for(const serial of deck){
      const old=roadStory(w,a,b,serial)
      const next=roadStory(w,b,a,serial,old.id)
      assert.notEqual(old.id,next.id)
      if(old.effect==='argue'){
        assert.equal(next.effect,'reconcile')
        assert.ok(next.lines.some(line=>line.includes('미안')))
      }
    }
  }
  assert.equal(meet(1,'ember').id,'cinder')
  assert.equal(meet(13,'bead').id,'knot')
  assert.equal(meet(0,'echo').id,'duet')
  assert.equal(meet(0,'constructor').id,'ember')
})

test('respond to the person who needs a hand and never promise missing food',()=>{
  const weak={...a,health:43}
  assert.match(roadStory(world,weak,b,0).lines[0],/힘들어/)
  assert.match(roadStory(world,b,weak,0).lines[0],/^미르야, 잠깐 쉬자/)
  assert.equal(roadStory(world,{...a,energy:12},b,0).effect,'cheer')
  assert.equal(roadStory(world,a,{...b,griefUntil:9},0).id,'miss')
  assert.equal(roadStory(world,a,{...b,griefUntil:8},0).id,'ember')
  assert.equal(roadStory(world,{...a,hunger:80},b,0).effect,'share')
  assert.equal(roadStory(world,a,{...b,hunger:80},0).effect,'share')
  for(const food of [0,.99])for(const serial of deck)for(const hunger of [20,90]){
    assert.notEqual(roadStory({...world,food},{...a,hunger},b,serial).effect,'share')
  }
})

test('all eras, seasons and follow-ups fit four short turns with 12-character names',()=>{
  const x={...a,name:'가'.repeat(12)},y={...b,name:'솔'.repeat(12)}
  const all=new Map(),effects=new Set()
  function check(w,first=x,second=y){
    for(const serial of deck){
      const story=roadStory(w,first,second,serial)
      const after=roadStory(w,second,first,serial+1,story.id)
      for(const [s,neighbors] of [[story,[second,first]],[after,[first,second]]]){
        assert.match(s.id,/^[a-z]+$/)
        assert.ok(s.title.trim()&&s.title.length<=10,s.title)
        assert.equal(s.lines.length,4)
        for(const line of s.lines)assert.ok(line.trim()&&!line.includes('@')&&line.length<=22,line)
        assert.ok(s.lines.some((line,i)=>line.startsWith(neighbors[i%2].name)),s.id)
        if(all.has(s.id))assert.equal(all.get(s.id),s.title)
        all.set(s.id,s.title)
        effects.add(s.effect)
      }
    }
  }
  for(let era=0;era<10;era++)check({...world,era})
  for(const time of [0,15,30,45])check({...world,time})
  check({...world,rainUntil:55})
  check({...world,food:0})
  for(const state of [{hunger:82},{health:44},{griefUntil:37}]){
    check(world,{...x,...state},y)
    check(world,x,{...y,...state})
  }
  assert.deepEqual([...effects].sort(),['argue','cheer','help','reconcile','share','wonder'])
  assert.ok(all.size>=36)
  assert.equal(new Set(all.values()).size,all.size)
})
