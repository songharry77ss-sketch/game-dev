import {readSlot} from './read-slot.mjs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createWorld,advance,cast} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const server=process.argv[2]?null:await createServer({server:{host:'127.0.0.1',port:5437,watch:null,hmr:false},logLevel:'error'})
if(server)await server.listen()
const b=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||server.resolvedUrls.local[0]
const folder='studio/observe/'
mkdirSync(folder,{recursive:true})
const w=createWorld(277)
advance(w,17)
cast(w,'bolt',10)
advance(w,129)
assert.equal(w.people.find(q=>q.id===10).partnerId,13)
const errors=[]
try{
  const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  p.setDefaultTimeout(40000)
  p.setDefaultNavigationTimeout(75000)
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message.slice(0,140))})
  await p.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    const jobs=[]
    let now=1000
    performance.now=()=>now
    window.requestAnimationFrame=cb=>jobs.push(cb)
    window.step=dt=>{while(dt>.001){
      const d=Math.min(dt,.18)
      now+=d*1000
      for(const job of jobs.splice(0))job(now)
      dt-=d
    }}
  },[SAVE_KEY,pack(w,{...defaults,paused:true,sfx:false,music:false})])
  const next=dt=>p.evaluate(t=>window.step(t),dt)
  const press=async action=>{await p.evaluate(a=>{
    const el=document.querySelector('[data-act="'+a+'"]')
    if(!el)throw Error('Missing action '+a)
    el.click()
  },action)}
  const snap=async n=>{await p.waitForTimeout(245);await p.screenshot({path:folder+n+'.png'})}
  const state=async()=>unpack(await readSlot(p)).w
  await p.goto(url)
  await next(.28)
  await press('people');await press('person:13');await press('witness:13')
  await next(.4)
  await press('foresight');await snap('duo-choice')
  await press('enact:bolt:13')
  await next(.5);await press('pause')
  await next(7.9)
  const script=['이번엔 내가 왔어.','그때 한 말, 기억하고 있었어?','네가 내 손을 잡아 줬잖아.','그럼 오늘은 내 손 좀 잡아 줘.']
  for(let j=0;j<script.length;j++){
    if(j)await next(3)
    const line=await p.locator('.words').textContent()
    console.log('line',j,line)
    await snap('promise-'+j)
    assert.equal(line,script[j])
  }
  await press('pause');await next(.16)
  const saved=await state()
  assert.equal(saved.people.find(q=>q.id===10).links.find(l=>l.id===13).keptAt,153)
  if(!process.argv.includes('baseline')){
    assert.ok(await p.evaluate(()=>{
      const a=document.querySelector('.fateGate').getBoundingClientRect()
      const b=document.querySelector('.storyGate').getBoundingClientRect()
      return a.right<b.left&&b.right<=innerWidth&&a.left>=0
    }),'the two closeup actions must not overlap')
    await press('story:13:10')
    await next(.3);await snap('joint')
    assert.match(await p.locator('#shared').innerText(),/미르/)
    assert.match(await p.locator('#shared').innerText(),/단우/)
    assert.ok(await p.locator('#shared [data-kind=kept]').count())
    assert.ok(await p.locator('#shared [data-kind=marry]').count())
    assert.ok(await p.locator('#shared [data-kind=promise]').count())
    assert.equal(await p.locator('#shared .nextGeneration').textContent(),'다솜의 삶 보기 ')
    await press('person:23')
    assert.match(await p.locator('.profile').innerText(),/다솜/)
    await press('back');await next(.3)
    await p.evaluate(()=>{
      const select=document.querySelector('#chooseStory')
      select.value='23'
      select.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await next(.3);await snap('child-bond')
    assert.match(await p.locator('#shared .pairHeads').innerText(),/다솜/)
    await p.evaluate(()=>{
      const select=document.querySelector('#chooseStory')
      select.value='10'
      select.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await next(.25)
    assert.ok(await p.locator('.content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await press('pair:13:10');await next(.3)
    await press('neighbor:1');await next(.3)
    await snap('together')
    assert.equal(await p.locator('[data-act=foresight]').getAttribute('data-target'),'10')
    await press('depart');await next(.2)
    await p.reload()
    await next(.35)
    await press('people');await press('person:13')
    await press('story:13:10')
    await next(.4)
    assert.ok(await p.locator('#shared [data-kind=marry]').count())
    await p.setViewportSize({width:1440,height:900})
    await p.evaluate(()=>dispatchEvent(new Event('resize')))
    await next(.45)
    await snap('joint-pc')
  }
  assert.deepEqual(errors,[])
  console.log('Verified reciprocal visit and saved state')
}finally{await b.close();await server?.close()}
