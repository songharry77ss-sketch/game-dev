import test from 'node:test'
import assert from 'node:assert/strict'
import {say} from '../src/voices.js'

const w={time:22,era:1,food:60,people:[{},{}],rainUntil:0}
const a={id:1,name:'하람',trait:'curious',job:'farmer',energy:83,health:88,stress:4,hunger:15}
const b={...a,id:2,name:'소라',trait:'kind'}
const topics=['meal','shelter','song','craft','care','ritual','grudge','pass','thanks']
const outcomes=['agree','promise','refuse','clash','peace','compromise']
const answers=['yes','later','no','snap']

test('proposal and reply work before a decision exists and do not borrow its outcome',()=>{
  for(const topic of topics){
    const proposal=say(w,a,b,0,{topic})
    for(const reply of answers){
      const response=say(w,b,a,1,{topic,reply})
      for(const outcome of outcomes){
        const ctx={topic,reply,outcome}
        assert.equal(say(w,a,b,0,ctx),proposal)
        assert.equal(say(w,b,a,1,ctx),response)
      }
    }
  }
})

test('traits, health, rain, family and the season change an otherwise identical encounter',()=>{
  const offer=(p,topic,world=w)=>say(world,p,b,0,{topic})
  assert.match(offer(a,'craft'),/씨앗이 왜/)
  assert.match(offer(a,'craft',{...w,era:2}),/청동 거울.*흐릴까/)
  assert.match(say(w,a,b,0,{topic:'craft',subject:'전구'}),/전구가 왜/)
  assert.match(offer({...a,trait:'brave'},'meal'),/소라야,/)
  assert.match(say(w,b,a,0,{topic:'meal'}),/하람아,/)
  assert.match(offer({...a,trait:'kind',partnerId:b.id},'meal'),/^여보,/)
  assert.match(offer({...a,energy:8},'care'),/기대/)
  assert.match(offer({...a,health:30},'care'),/아파/)
  assert.match(offer(a,'song'),/매미/)
  assert.match(offer(a,'song',{...w,rainUntil:33}),/빗소리/)
  assert.match(offer({...a,trait:'brave'},'grudge'),/먼저/)
  assert.match(offer({...a,trait:'kind'},'grudge'),/마음/)
})

test('the current gift is for the recipient and independent of the earlier favour',()=>{
  for(const topic of ['pass','thanks']){
    const ctx={topic,oldTopic:'care',sourceName:'미르',reply:'yes',outcome:'agree'}
    const hungry={...b,hunger:43}
    const offer=(food,hunger)=>say({...w,food},a,{...b,hunger},0,ctx)
    assert.match(offer(1,43),topic==='pass'?/미르가 옆에 있어 줬어.*먹을래/:/네가 옆에 있어 줬어.*먹을래/)
    assert.match(offer(1,42),/곁에 있을까/)
    assert.match(offer(.99,98),/곁에 있을까/)
    assert.match(say(w,hungry,a,1,ctx),/한입|배고픈/)
    assert.match(say(w,a,hungry,2,ctx),/끼니|먹어/)
    const recent=[]
    for(let variation=0;variation<8;variation++){
      const reply=say(w,hungry,a,1,{...ctx,recent,variation})
      assert.match(reply,/한입|배고픈|배에서|침이/)
      recent.unshift(reply)
      assert.doesNotMatch(say({...w,food:0},hungry,a,1,{...ctx,variation}),/먹|끼니|배고|한입|손이 모자라/)
    }
  }
})

test('an experiment connects a specific observation to a test and a result in all ten eras',()=>{
  const findings=[/깨진/,/촉촉/,/잔금/,/흠/,/짧아/,/새네/,/김이/,/꺼져/,/햇빛/,/간격/]
  for(let era=0;era<findings.length;era++){
    const ctx={topic:'craft',outcome:'agree'}
    const origin={...w,era}
    const proposal=say(origin,a,b,0,ctx)
    assert.doesNotMatch(proposal,/저럴까|이상해/)
    assert.match(say(origin,b,a,3,ctx),findings[era])
    if(era===0){
      assert.match(proposal,/돌날.*깨질까/)
      assert.match(say(origin,a,b,2,ctx),/두께/)
    }
  }
})

test('newest-first village history ignores names and reuses the least recently spoken option',()=>{
  const c={topic:'meal',recent:[]}
  const actor={...a,trait:'brave'}
  const speak=()=>say(w,actor,b,0,c)
  const first=speak()
  c.recent.unshift(first.replace('소라야','하람아'))
  const second=speak()
  assert.notEqual(second,first)
  c.recent.unshift(second)
  const third=speak()
  assert.ok(![first,second].includes(third))
  c.recent.unshift(third,second)
  assert.equal(speak(),first)
  c.recent.unshift(first)
  assert.equal(speak(),second)
  const pass={topic:'pass',oldTopic:'meal',sourceName:'미르'}
  const original=say(w,a,b,0,pass)
  const reply=say(w,a,b,0,{...pass,sourceName:'하늘',recent:[original]})
  assert.notEqual(reply,original.replace('미르가','하늘이'))
})

test('a favour can be recalled by its nature or passed to someone else by name',()=>{
  const pass={topic:'pass',oldTopic:'meal',sourceName:'하늘'}
  assert.match(say(w,a,b,0,pass),/하늘이 먹을 걸 나눠/)
  assert.match(say(w,a,b,0,{...pass,sourceName:'라온'}),/라온이/)
  assert.match(say(w,a,b,0,{...pass,sourceName:'미르'}),/미르가/)
  assert.match(say(w,a,b,0,{topic:'thanks',oldTopic:'shelter'}),/집 짓는 걸/)
  assert.match(say(w,b,a,3,{...pass,outcome:'agree'}),/하늘을 만나면/)
  assert.notEqual(say(w,a,b,2,{topic:'grudge',outcome:'clash'}),say(w,a,b,2,{topic:'grudge',outcome:'peace'}))
})

test('the current speaker avoids recent repeats across listener changes with no mutable global state',()=>{
  const ctx={topic:'meal',variation:0,recent:[]}
  const actor={...a,trait:'brave'}
  const first=say(w,actor,b,0,ctx)
  ctx.recent.push(first)
  const second=say(w,actor,{...b,name:'봄'},0,ctx)
  assert.doesNotMatch(second,/같이 한 끼|한 끼 마련/)
  ctx.recent.push(second)
  const before=structuredClone({w,actor,b,ctx})
  assert.ok(!ctx.recent.includes(say(w,actor,b,0,ctx)))
  assert.equal(say(w,actor,b,0,ctx),say(w,actor,b,0,ctx))
  assert.deepEqual({w,actor,b,ctx},before)
})

test('all beats have a short, readable, deterministic line for every decision and maximum-length names',()=>{
  const long={...b,name:'아름다운바닷가에사는사람'}
  for(const topic of topics)for(const reply of answers)for(const outcome of outcomes){
    for(let beat=0;beat<4;beat++){
      const pool=new Set()
      for(let variation=0;variation<9;variation++){
        const ctx={topic,reply,outcome,variation,sourceName:long.name,oldTopic:'shelter',subject:'태양 전지',recent:[...pool]}
        const text=say(w,a,long,beat,ctx)
        assert.ok(text.length>2&&text.length<=26,text)
        assert.doesNotMatch(text,/undefined|null|@|\n|^잠깐, 다시 얘기해 볼까\?$/)
        pool.add(text)
      }
      assert.ok(pool.size>1,topic+' '+reply+' '+outcome+' '+beat)
    }
  }
})
