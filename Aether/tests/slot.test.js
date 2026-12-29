import test from 'node:test'
import assert from 'node:assert/strict'
import { SAVE_KEY } from '../src/save.js'
import { createSaveSlot } from '../src/saveSlot.js'

function browser(t){
  let value='first'
  const storage={
    getItem(key){assert.equal(key,SAVE_KEY);return value},
    setItem(key,next){assert.equal(key,SAVE_KEY);value=next}
  }
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  const tasks=[]
  const locks={request(key,run){assert.equal(key,SAVE_KEY);tasks.push(run);return Promise.resolve()}}
  const tab=(mutex=locks)=>{
    const results=[]
    return {slot:createSaveSlot(value,s=>results.push(s),mutex),results}
  }
  return {tab,storage,drain(){while(tasks.length)tasks.shift()()},read:()=>value}
}

test('two simultaneous commits compare the stored snapshot inside the lock',t=>{
  const store=browser(t),a=store.tab(),b=store.tab()
  a.slot.write('A1')
  b.slot.write('B')
  a.slot.write('A2')
  assert.equal(store.read(),'first')
  store.drain()
  assert.equal(store.read(),'A2')
  assert.deepEqual(a.results,['saved'])
  assert.deepEqual(b.results,['conflict'])
  b.slot.reset(store.read())
  b.slot.write('B2')
  store.drain()
  assert.equal(a.slot.state(),'conflict')
  assert.equal(store.read(),'B2')
})

test('page dismissal flushes the last pending action but cannot overwrite a different tab',t=>{
  const store=browser(t),a=store.tab(),b=store.tab()
  a.slot.write('A')
  b.slot.write('B')
  b.slot.write('B saved on exit',true)
  a.slot.write('A stale on exit',true)
  store.drain()
  assert.equal(store.read(),'B saved on exit')
  assert.deepEqual(a.results,['conflict'])
  assert.deepEqual(b.results,['saved'])
})

test('deletion, blocked storage and quota errors never advance the saved snapshot',t=>{
  const store=browser(t),a=store.tab(null)
  const {setItem,getItem}=store.storage
  store.storage.setItem=()=>{throw Error('quota')}
  a.slot.write('A')
  store.storage.setItem=setItem
  assert.equal(a.slot.state(),'current')
  store.storage.getItem=()=>{throw Error('blocked')}
  a.slot.write('B')
  store.storage.getItem=getItem
  assert.equal(store.read(),'first')
  setItem(SAVE_KEY,null)
  a.slot.write('C')
  assert.equal(store.read(),null)
  assert.deepEqual(a.results,['unavailable','unavailable','conflict'])
})

test('reopening the latest world discards any queued save from the previous one',t=>{
  const store=browser(t),a=store.tab()
  a.slot.write('old')
  store.storage.setItem(SAVE_KEY,'new')
  a.slot.reset(store.read())
  store.drain()
  assert.equal(store.read(),'new')
  assert.equal(a.slot.active,false)
})

test('only timestamp changes in an identical paused world can be ignored',t=>{
  const store=browser(t)
  const snapshot=(at,name,paused=true)=>JSON.stringify({version:2,at,w:{time:127},prefs:{name,paused}})
  store.storage.setItem(SAVE_KEY,snapshot(12,'아침 섬'))
  const a=store.tab()
  store.storage.setItem(SAVE_KEY,snapshot(21,'아침 섬'))
  assert.equal(a.slot.state(),'current')
  store.storage.setItem(SAVE_KEY,snapshot(21,'새벽 섬'))
  assert.equal(a.slot.state(),'conflict')
  store.storage.setItem(SAVE_KEY,snapshot(20,'새벽 섬',false))
  a.slot.reset(store.read())
  store.storage.setItem(SAVE_KEY,snapshot(22,'새벽 섬',false))
  assert.equal(a.slot.state(),'conflict')
})
