import test from 'node:test'
import assert from 'node:assert/strict'
import {bestTime,clock} from '../src/best-time.js'

test('a damaged race time is ignored without losing the relay time',()=>{
  const db=new Map([['gangnam:record','-4'],['gangnam:relay:v1','37.5']])
  const storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
  const score=bestTime('gangnam:record',storage)
  assert.equal(score.best,null)
  assert(score.submit(86.67))
  assert.equal(clock(score.best),'1:26.67')
  assert.equal(score.saved,true)
  assert.equal(db.get('gangnam:record'),'86.67')
  assert.equal(db.get('gangnam:relay:v1'),'37.5')
  db.set('gangnam:record','82.12')
  assert(!score.submit(85.89))
  assert.equal(score.best,82.12)
})
test('blocked storage keeps the race best in memory until reload',()=>{
  const score=bestTime('gangnam:record',{getItem:()=>null,setItem:()=>{throw new Error('quota')}})
  assert(score.submit(86.67))
  assert(!score.submit(88))
  score.refresh()
  assert.equal(score.best,86.67)
  assert.equal(score.saved,false)
})
