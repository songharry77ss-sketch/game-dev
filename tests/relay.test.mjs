import test from 'node:test'
import assert from 'node:assert/strict'
import {makeRelay} from '../src/relay.js'

const key='gangnam:relay:v1'
const actors=['단소 연주자 만복','오늘의 도사','골목 라이버','래퍼 여울','캐스터 단비']
  .map((name,x)=>({name,x}))
const route=[actors[2],actors[0],actors[3],actors[4],actors[1]]

function memory(initial=null){
  let value=initial
  const writes=[]
  return {
    writes,
    getItem(k){assert.equal(k,key);return value},
    setItem(k,v){assert.equal(k,key);writes.push(v);value=v}
  }
}
function finish(relay,time){
  relay.tick(time)
  for(const {name} of route)assert.equal(relay.meet(name),true)
  assert.equal(relay.completed,true)
  assert.equal(relay.running,false)
  assert.equal(relay.current,null)
}

test('Follows the verified route, counts only the target and stops on the fifth conversation',()=>{
  const store=memory()
  const relay=makeRelay(actors,store)
  assert.deepEqual(relay.order,route)
  assert.equal(relay.running,false)
  assert.equal(relay.completed,false)
  assert.equal(relay.current,null)
  assert.equal(relay.best,null)
  assert.equal(relay.saved,true)
  assert.equal(relay.meet(route[0].name),false)
  relay.tick(9)
  assert.equal(relay.seconds,0)
  relay.start()
  for(const [i,person] of route.entries()){
    assert.equal(relay.running,true)
    assert.equal(relay.current,person)
    assert.equal(relay.count,i)
    assert.equal(relay.meet(route[(i+4)%5].name),false)
    assert.equal(relay.meet('다른 사람'),false)
    assert.equal(relay.count,i)
    relay.tick(7.25)
    assert.deepEqual(store.writes,[])
    assert.equal(relay.meet(person.name),true)
    assert.equal(relay.meet(person.name),false)
  }
  relay.tick(8)
  assert.equal(relay.count,5)
  assert.equal(relay.seconds,36.25)
  assert.equal(relay.completed,true)
  assert.equal(relay.running,false)
  assert.equal(relay.current,null)
  assert.equal(relay.best,36.25)
  assert.equal(relay.record,true)
  assert.equal(relay.saved,true)
  assert.deepEqual(store.writes,['36.25'])
  assert.equal(makeRelay(actors,store).best,36.25)
})

test('Restart and cancel discard partial runs without losing the personal best',()=>{
  const store=memory('45.5')
  const r=makeRelay(actors,store)
  r.start()
  r.tick(4)
  r.meet(route[0].name)
  r.start()
  assert.equal(r.current,route[0])
  assert.equal(r.seconds,0)
  assert.equal(r.count,0)
  finish(r,40)
  assert.equal(r.record,true)
  r.cancel()
  assert.equal(r.current,null)
  assert.equal(r.count,0)
  assert.equal(r.seconds,0)
  assert.equal(r.completed,false)
  assert.equal(r.running,false)
  assert.equal(r.record,false)
  assert.equal(r.best,40)
  r.start()
  r.tick(3)
  r.meet(route[0].name)
  r.cancel()
  assert.equal(r.meet(route[1].name),false)
  assert.equal(r.count,0)
  assert.equal(r.seconds,0)
  for(const time of [40,42]){
    r.start()
    finish(r,time)
    assert.equal(r.record,false)
    assert.equal(r.best,40)
  }
  assert.deepEqual(store.writes,['40'])
})

test('A tab finishing later rechecks the record before writing',()=>{
  const store=memory('50'),one=makeRelay(actors,store),two=makeRelay(actors,store)
  one.start()
  two.start()
  finish(two,33)
  finish(one,36)
  assert.equal(one.best,33)
  assert.equal(one.saved,true)
  assert.equal(one.record,false)
  assert.deepEqual(store.writes,['33'])
  one.start()
  finish(one,32.25)
  two.start()
  assert.equal(two.best,32.25)
  assert.equal(two.record,false)
  assert.deepEqual(store.writes,['33','32.25'])
})

test('Only finite positive times qualify, including after damaged storage',()=>{
  for(const value of ['','  ','null','0','-2','NaN','Infinity','1e500','0x20','[]','12s']){
    const store=memory(value),r=makeRelay(actors,store)
    assert.equal(r.best,null)
    r.start()
    for(const dt of [0,-1,null,undefined,NaN,Infinity,'45'])r.tick(dt)
    finish(r,0)
    assert.equal(r.seconds,0)
    assert.equal(r.record,false)
    assert.equal(r.best,null)
    assert.deepEqual(store.writes,[])
    r.start()
    finish(r,31.25)
    assert.deepEqual(store.writes,['31.25'])
  }
  assert.equal(makeRelay(actors,memory('3.4e1')).best,34)
})

test('Blocked storage keeps session records and never overwrites an unreadable result',()=>{
  const denied=()=>{throw new Error('denied')}
  const store=memory('38')
  const r=makeRelay(actors,store)
  r.start()
  store.getItem=denied
  finish(r,35)
  assert.equal(r.record,true)
  assert.equal(r.best,35)
  assert.equal(r.saved,false)
  assert.deepEqual(store.writes,[])
  for(const storage of [null,{getItem:()=>null,setItem:denied}]){
    const local=makeRelay(actors,storage)
    local.start()
    finish(local,36)
    assert.equal(local.record,true)
    assert.equal(local.saved,false)
    local.start()
    finish(local,39)
    assert.equal(local.best,36)
    assert.equal(local.record,false)
    assert.equal(local.saved,false)
  }
})

test('Default storage handles a throwing window.localStorage getter',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    const window={get localStorage(){throw new Error('restricted origin')}}
    Object.defineProperty(globalThis,'window',{configurable:true,value:window})
    const r=makeRelay(actors)
    assert.equal(r.saved,false)
    r.start()
    finish(r,32)
    assert.equal(r.best,32)
    assert.equal(r.saved,false)
  }finally{
    if(previous)Object.defineProperty(globalThis,'window',previous)
    else delete globalThis.window
  }
})
