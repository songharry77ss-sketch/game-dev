import {readSlot} from './read-slot.mjs'
// End-to-end checks using fresh, isolated browser storage. Also collect the
// in-game controls shown in the Korean development journal.
import { chromium } from 'playwright'
import { existsSync,mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import {SAVE_KEY,defaults,pack} from '../src/save.js'
import {createWorld} from '../src/sim.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const b=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
mkdirSync('studio/shots',{recursive:true})
let errors=[]
try{
 for(const mobile of [true,false]){
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
  p.setDefaultTimeout(22000)
  // At t=7 the autonomous couple may have already left on a date.
  // Start paused, but keep the admission state on the subsequent reload.
  await p.addInitScript(([key,data])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
  },[SAVE_KEY,pack(createWorld(277),{...defaults,paused:true})])
  p.setDefaultNavigationTimeout(75000)
  await p.goto(url)
  const el=id=>p.locator('[data-act="'+id+'"]').first()
  const click=async id=>mobile?el(id).tap():el(id).click()
  const snap=async name=>{await p.waitForTimeout(275);await p.screenshot({path:'studio/shots/'+name+(mobile?'-phone':'-pc')+'.png'})}
  const state=async()=>JSON.parse(await readSlot(p)).w
  const person=async n=>{await click('people');await click('person:'+n)}
  assert.equal((await state()).time,0);await snap('start')
  await person(1);await snap('haram')
  await click('daily:1')
  for(const mood of ['sleepless','trauma','low','anxious']){
    await click('mood:1:'+mood)
    assert.equal((await state()).people[0].mood,mood)
  }
  await snap('mind')
  assert.ok(!await p.locator('.panel .content').evaluate(el=>el.scrollWidth>el.clientWidth+2))
  await click('mood:1:steady')
  await click('back');await click('home:1');await snap('home')
  await click('locate:1');await click('center')
  await person(1);await click('direct:bolt:1')
  let w=await state()
  assert.equal(w.people[0].activity,'hospital')
  assert.equal(w.people[0].health,35)
  await p.waitForTimeout(1350);await snap('bed')
  await click('watch:1');await click('daily:1')
  assert.ok(await el('doLife:1:build').isDisabled())
  await click('doLife:1:care');await p.reload()
  assert.ok((await state()).people[0].admittedUntil>0)
  await person(1);await click('direct:bolt:1')
  w=await state()
  assert.equal(w.dead[0].cause,'벼락')
  assert.equal(w.people.find(q=>q.id===2).mood,'low')
  await person(2);await click('daily:2')
  await p.locator('#memories').scrollIntoViewIfNeeded()
  await p.locator('#toast').waitFor({state:'hidden'})
  await snap('memory')
  assert.match(await p.locator('#memories').innerText(),/하람/)
  await click('close')
  for(const [id,action,expected] of [[6,'ritual','ritual'],[5,'build','build'],[3,'sing','sing'],[4,'farm','forage'],[9,'court','court']]){
    await person(id);await click('daily:'+id)
    if(action==='court')await p.locator('#crush').selectOption('10')
    await click('doLife:'+id+':'+action)
    assert.equal((await state()).people.find(q=>q.id===id).activity,expected)
    await click('center')
  }
  await click('speed:2')
  await p.locator('#toast').waitFor({state:'hidden'});await snap('alive')
  await p.close()
  console.log(mobile?'Phone':'PC','admission, archive, affection, roles and controls passed')
 }
 assert.deepEqual(errors,[])
}finally{if(errors.length)console.log(errors);await b.close()}
