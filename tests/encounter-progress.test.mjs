import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {makeEncounters} from '../src/encounters.js'
import {makeEncounterProgress} from '../src/encounter-progress.js'

const key='gangnam:encounters:v1'
const a={id:'a',name:'가',lines:['첫째','둘째','셋째']}
const b={id:'b',name:'나',lines:['하나','둘']}
const cast=[a,b]

function memory(raw){
  const values=new Map([['gangnam:color','#123456']])
  if(raw!==undefined)values.set(key,raw)
  return {
    getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,String(v)),
    removeItem:k=>values.delete(k)
  }
}

test('Only a successful conversation counts, and reload resumes each speaker independently',()=>{
  const store=memory()
  const first=makeEncounters(new Scene(),store)
  const here=({x,z})=>({x,z,y:.15,mode:'walk'})
  const start=here(first.actors[0])
  assert.equal(first.met.size,0)
  assert.equal(first.lastLine(first.actors[0]),null)
  assert.equal(first.lastLine(null),null)
  assert.equal(first.interact({...start,mode:'car'}),null)
  assert.equal(first.interact({...start,y:20}),null)
  assert.equal(first.interact({...start,x:-100}),null)
  assert.equal(store.getItem(key),null)

  const opening=first.actors.map(actor=>first.interact(here(actor)))
  assert.deepEqual(first.actors.map(first.lastLine),opening.map(line=>line.text))
  assert.deepEqual(opening.map(line=>line.name),first.actors.map(actor=>actor.name))
  assert.equal(first.met.size,first.actors.length)
  const second=first.interact(start)
  assert.notEqual(second.text,opening[0].text)
  assert.equal(first.lastLine(first.actors[0]),second.text)
  assert.equal(first.met.size,first.actors.length)
  assert.equal(Object.keys(JSON.parse(store.getItem(key))).length,first.actors.length)

  const next=makeEncounters(new Scene(),store)
  const {met}=next
  assert.deepEqual(met,first.met)
  assert.equal(next.saved,true)
  assert.equal(next.lastLine(next.actors[0]),second.text)
  assert.equal(next.lastLine(next.actors[1]),opening[1].text)
  next.resetRoutes(true)
  next.resetRoutes()
  assert.equal(met.size,next.actors.length)
  assert.equal(next.lastLine(next.actors[1]),opening[1].text)
  const third=next.interact(start),fourth=next.interact(start)
  assert.equal(new Set([opening[0].text,second.text,third.text,fourth.text]).size,4)
  assert.deepEqual(next.interact(start),opening[0])
  assert.equal(next.lastLine(next.actors[0]),opening[0].text)
  assert.notEqual(next.interact(here(next.actors[1])).text,opening[1].text)

  assert.equal(next.resetProgress(),true)
  assert.equal(met.size,0)
  assert.ok(next.actors.every(actor=>next.lastLine(actor)===null))
  assert.equal(store.getItem(key),null)
  assert.equal(store.getItem('gangnam:color'),'#123456')
  assert.deepEqual(next.interact(start),opening[0])
  assert.equal(next.lastLine(next.actors[0]),opening[0].text)
  assert.equal(met.size,1)
})

test('Stable IDs preserve the last line after reordering and renaming',()=>{
  const store=memory()
  const first=makeEncounterProgress(cast,store)
  assert.equal(first.advance(a),0)
  assert.equal(first.advance(a),1)
  assert.equal(first.advance(b),0)
  const renamed={...a,name:'새 이름'}
  const next=makeEncounterProgress([b,renamed],store)
  assert.deepEqual(next.met,new Set([renamed.name,b.name]))
  assert.equal(next.advance(renamed),2)
  assert.equal(next.advance(b),1)
  const last=makeEncounterProgress([renamed,b],store)
  assert.equal(last.advance(renamed),0)
  assert.equal(last.advance(b),0)
  assert.equal(last.met.size,2)
})

test('Tabs merge independent meetings and continue a shared speaker from the latest line',()=>{
  const store=memory()
  const left=makeEncounterProgress(cast,store),right=makeEncounterProgress(cast,store)
  const {met}=left
  assert.equal(left.advance(a),0)
  assert.equal(right.advance(b),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:0,b:0})
  assert.equal(right.lastLine(a),a.lines[0])
  assert.equal(left.refresh(),true)
  assert.equal(left.met,met)
  assert.deepEqual(met,new Set([a.name,b.name]))
  assert.equal(left.lastLine(b),b.lines[0])
  assert.equal(left.refresh(),false)
  assert.equal(right.advance(a),1)
  assert.equal(left.advance(a),2)
  assert.equal(right.advance(a),0)
  assert.equal(left.advance(b),1)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:0,b:1})
  assert.equal(left.lastLine(a),a.lines[0])
})

test('An explicit reset in another tab wins over cached bookmarks, even without an event',()=>{
  const store=memory('{"a":1,"b":1}')
  const first=makeEncounterProgress(cast,store),second=makeEncounterProgress(cast,store)
  const stale=makeEncounterProgress(cast,store)
  assert.equal(first.reset(),true)
  assert.equal(second.refresh(),true)
  assert.equal(second.met.size,0)
  assert.equal(second.lastLine(a),null)
  assert.equal(store.getItem(key),null)
  assert.equal(stale.advance(b),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{b:0})
  assert.equal(first.advance(a),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:0,b:0})
})

test('Read failures prevent overwrites and recovery merges unsaved conversations with other tabs',()=>{
  const store=memory('{"a":0}')
  const flaky={...store}
  const left=makeEncounterProgress(cast,flaky),right=makeEncounterProgress(cast,store)
  const blocked=()=>{throw Error('blocked')}
  flaky.getItem=blocked
  assert.equal(right.advance(a),1)
  assert.equal(left.advance(b),0)
  assert.equal(left.saved,false)
  assert.equal(left.lastLine(a),a.lines[0])
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:1})
  flaky.getItem=store.getItem
  flaky.setItem=blocked
  assert.equal(left.refresh(),true)
  assert.equal(left.lastLine(a),a.lines[1])
  assert.equal(left.lastLine(b),b.lines[0])
  assert.equal(left.saved,false)
  assert.equal(left.advance(b),1)
  assert.equal(right.advance(a),2)
  flaky.setItem=store.setItem
  assert.equal(left.advance(b),0)
  assert.equal(left.saved,true)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:2,b:0})
})

test('Refreshing damaged storage is read-only and a failed reset never restores stale lines',()=>{
  const store=memory('{"a":1,"b":0}')
  const partial={...store,removeItem(){throw Error('blocked')}}
  const tab=makeEncounterProgress(cast,partial)
  store.setItem(key,'{')
  assert.equal(tab.refresh(),true)
  assert.equal(tab.saved,false)
  assert.equal(tab.lastLine(a),a.lines[1])
  assert.equal(store.getItem(key),'{')
  assert.equal(tab.advance(b),1)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:1,b:1})
  assert.equal(tab.reset(),false)
  tab.refresh()
  assert.equal(tab.met.size,0)
  assert.equal(tab.advance(b),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{b:0})
  assert.equal(tab.saved,true)
})

test('A failed reset hides old records without swallowing new conversations from a second tab',()=>{
  const store=memory('{"a":1}')
  const first=makeEncounterProgress(cast,{...store,removeItem(){throw Error('blocked')}})
  const second=makeEncounterProgress(cast,store)
  assert.equal(first.reset(),false)
  assert.equal(second.advance(b),0)
  assert.equal(first.refresh(),true)
  assert.equal(first.lastLine(a),null)
  assert.equal(first.lastLine(b),b.lines[0])
  assert.equal(first.saved,false)
  assert.equal(first.advance(a),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:0,b:0})
})

test('Quota errors on a new save preserve local lines until the first successful write',()=>{
  const store=memory()
  const limited={...store,setItem(){throw Error('quota')}}
  const tab=makeEncounterProgress(cast,limited)
  assert.equal(tab.advance(a),0)
  assert.equal(tab.advance(a),1)
  assert.equal(tab.refresh(),false)
  assert.equal(tab.saved,false)
  limited.setItem=store.setItem
  assert.equal(tab.advance(b),0)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:1,b:0})
})

test('Malformed documents recover on interaction without counting unknown people or invalid lines',()=>{
  for(const raw of ['{','null','[]','false','42','"invalid"']){
    const store=memory(raw),progress=makeEncounterProgress(cast,store)
    assert.equal(progress.met.size,0)
    assert.equal(progress.saved,false)
    assert.equal(progress.advance(a),0)
    assert.equal(progress.saved,true)
    assert.equal(makeEncounterProgress(cast,store).advance(a),1)
  }
  for(const index of [-1,3,.5,'1',false,null,{},[]]){
    const store=memory(JSON.stringify({a:index,b:0,unknown:1}))
    const progress=makeEncounterProgress(cast,store)
    assert.deepEqual(progress.met,new Set([b.name]))
    assert.equal(progress.lastLine(a),null)
    assert.equal(progress.lastLine(b),b.lines[0])
    assert.equal(progress.advance(a),0)
    assert.deepEqual(JSON.parse(store.getItem(key)),{a:0,b:0})
  }
})

test('Denied browser storage, failed reads and quota errors leave dialogue playable',()=>{
  const deny=()=>{throw new Error('blocked')}
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window')
  try {
    Object.defineProperty(globalThis,'window',{configurable:true,value:{get localStorage(){return deny()}}})
    const local=makeEncounterProgress(cast)
    assert.equal(local.advance(a),0)
    assert.equal(local.advance(a),1)
    assert.equal(local.met.size,1)
    assert.equal(local.lastLine(a),a.lines[1])
    assert.equal(local.saved,false)
    assert.equal(local.reset(),false)
    assert.equal(local.met.size,0)
    assert.equal(local.lastLine(a),null)
  } finally {
    if(previous)Object.defineProperty(globalThis,'window',previous)
    else delete globalThis.window
  }
  const store=memory('{"a":1}')
  const unreadable=makeEncounterProgress(cast,{...store,getItem:deny})
  unreadable.advance(b)
  assert.equal(unreadable.saved,false)
  assert.equal(store.getItem(key),'{"a":1}')

  const quota={...store,setItem:deny,removeItem:deny}
  const progress=makeEncounterProgress(cast,quota)
  assert.equal(progress.advance(a),2)
  assert.equal(progress.saved,false)
  quota.setItem=store.setItem
  assert.equal(progress.advance(b),0)
  assert.equal(progress.saved,true)
  assert.deepEqual(JSON.parse(store.getItem(key)),{a:2,b:0})
  assert.equal(progress.reset(),false)
  assert.equal(progress.saved,false)
  assert.equal(progress.met.size,0)
  assert.equal(progress.advance(a),0)
})
