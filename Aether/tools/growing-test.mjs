import {readSlot} from './read-slot.mjs'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import * as simulation from '../src/sim.js'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
const {createWorld,advance,getPerson,lifeView,cast}=simulation
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const source=process.argv[2],baseline=process.argv.includes('baseline')
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5455,watch:null,hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
const out='studio/observe/'
mkdirSync(out,{recursive:true})
const w=createWorld(277)
advance(w,17);cast(w,'bolt',10);advance(w,282)
const id=23
assert.equal(getPerson(w,id).name,'다솜')
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(50000)
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))})
  const frozen=(world=w)=>pack(world,{...defaults,music:false,sfx:false,paused:true,offline:false})
  await page.addInitScript(([key,data])=>{
    if(sessionStorage.fixture){localStorage.setItem(key,sessionStorage.fixture);sessionStorage.removeItem('fixture')}
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.001){
      const d=Math.min(.18,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,frozen()])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const store=async()=>unpack(await readSlot(page)).w
  const snap=async name=>{await page.waitForTimeout(300);await page.screenshot({path:out+(baseline?'old-':'')+name+'.png'})}
  const hit=act=>page.evaluate(a=>{
    const el=document.querySelector('[data-act="'+a+'"]')
    if(!el)throw Error('Missing '+a)
    el.click()
  },act)
  await page.goto(url,{timeout:75000})
  const load=async(world=w)=>{
    await page.evaluate(v=>sessionStorage.fixture=v,frozen(world))
    await page.reload({timeout:75000})
    await tick(.4)
  }
  const daily=async()=>{
    await tick(.4);await hit('people');await hit('person:23');await hit('daily:23');await tick(.3)
  }
  const play=async secs=>{await hit('pause');await tick(secs);await hit('pause');await tick(.3)}
  const title=()=>page.locator('.profile.intimate small').innerText()
  const sing=page.locator('[data-act="doLife:23:sing"]')
  const work=page.locator('[data-act="doLife:23:work"]')
  const clean=async()=>assert.ok(await page.locator('.content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await daily()
  console.log('Before',await title(),await sing.isVisible())
  await play(4)
  console.log('After',await title(),await sing.isVisible(),getPerson(await store(),id).age)
  await snap('third-birthday')
  if(!baseline){
    assert.match(await title(),/^3세/)
    assert.ok(await sing.isEnabled()&&await sing.isVisible()&&await work.isDisabled())
    await clean()
    await hit('doLife:23:sing')
    await play(3.6)
    await page.reload({timeout:75000});await tick(.3)
    assert.equal(getPerson(await store(),id).activity,'sing')
    const fresh=createWorld(277)
    await load(fresh);await hit('people');await hit('person:19');await hit('witness:19')
    await play(4.05);await snap('lesson')
    const reel=()=>page.locator('#witness .reel').innerText()
    console.log('Child',await reel())
    await play(1.64);await snap('mentor')
    console.log('Mentor',await reel())
    await play(3.5)
    await page.reload({timeout:75000});await tick(.5)
    const saved=await store()
    assert.ok(simulation.lessonView(saved,getPerson(saved,19)).lessons>0)
    await hit('people');await hit('person:19');await hit('daily:19');await tick(.4);await snap('lesson-daily')
    await clean()
    console.log(await page.locator('#apprentice').innerText())
    assert.match(await page.locator('#apprentice').innerText(),/석기 장인 · 1/)
    await hit('career:19')
    assert.ok(await page.locator('[data-edit="job"]').evaluate(el=>el===document.activeElement))
    await page.locator('[data-edit="job"]').selectOption('healer')
    assert.equal(getPerson(await store(),19).baseJob,'healer')
    await page.setViewportSize({width:1340,height:820})
    advance(w,780)
    await load();await daily()
    assert.match(await title(),/^15세/)
    await play(4);await snap('first-job')
    assert.match(await title(),/^16세/)
    assert.ok(await work.isEnabled())
    const grown=await store()
    console.log('16',getPerson(grown,id).job,getPerson(grown,id).history.slice(0,2))
    await load();await hit('people');await hit('person:23')
    await play(4)
    assert.ok(await page.locator('#careerStart').isHidden())
    assert.match(await page.locator('[data-edit="job"]').locator('..').locator('span').innerText(),/기본 직업/)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
