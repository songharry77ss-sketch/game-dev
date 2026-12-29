import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
const baseline=process.argv.includes('baseline')
const out='studio/homes/'+(baseline?'before-':'')
mkdirSync('studio/homes',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,90))})
  await page.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.00001){
      const d=Math.min(.125,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,pack(createWorld(277),{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  // Walks can span several shifts. Stop on the displayed event, not a
  // nominal construction deadline, even when the order starts mid-second.
  async function until(el,pattern,limit=90){
    for(let i=0;i<limit*2;i++){
      if(pattern.test(await el.innerText()))return
      await tick(.5)
    }
    assert.match(await el.innerText(),pattern)
  }
  const btn=id=>page.locator('[data-act="'+id+'"]').first()
  const click=async id=>{await btn(id).click();await tick(.25)}
  const snap=async name=>{await page.waitForTimeout(200);await tick(.25);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const home=page.locator('#household')
  const visit=async(id,key)=>{await click('people');await click('person:'+id);await click('home:'+key)}
  await page.goto(url,{timeout:60000});await page.waitForTimeout(360);await tick(.4)
  await click('people');await click('person:10')
  const input=page.locator('[data-edit="name"]')
  await input.fill('별님')
  await input.press('Tab');await tick(.35)
  await click('home:6');await snap('rename')
  console.log('renamed',await home.innerText())
  await click('locate:6');await tick(2.5);await snap('site')
  await visit(5,3);await snap('three')
  console.log('family',await home.innerText())
  if(baseline){
    await click('person:5');await click('daily:5');await click('doLife:5:build')
    await click('pause')
    await until(page.locator('#tracker'),/집을 둘러보는 중/)
    await click('pause')
    await snap('builder');await visit(5,3);await snap('built')
    console.log('after',await home.innerText())
  }else{
    const tracker=page.locator('#tracker')
    assert.match(await home.innerText(),/새집 35%/)
    assert.equal((await state()).homes[5].name,'별님의 집')
    await click('homeBuild:5:3')
    assert.match(await tracker.innerText(),/가온 · 집터로 오는 중/)
    await click('pause')
    await until(tracker,/가온 · \d+초 남음/)
    await tick(6.75)
    await snap('hammer')
    console.log('building',await tracker.innerText())
    await click('home:3')
    await btn('locate:3').focus()
    await tick(4)
    await until(home,/마무리 99%/)
    assert(await btn('locate:3').evaluate(el=>el===document.activeElement))
    assert.match(await home.innerText(),/마무리 99%/)
    await snap('finish')
    await click('locate:3')
    await tick(1.75);await snap('child-line')
    await until(tracker,/1단계 완공/)
    await click('pause')
    console.log('built',await tracker.innerText())
    assert.match(await tracker.innerText(),/1단계 완공/)
    await snap('builder')
    await click('home:3');await snap('built')
    assert.match(await home.innerText(),/증축 0%/)
    assert.match(await home.innerText(),/목재 −8/)
    await click('close');await click('stopWatch')
    assert(await tracker.isHidden())
    const saved=await state()
    const finish=saved.logs.find(e=>e.personId===5&&e.type==='upgrade'&&e.text.includes('1단계 완공'))
    assert.ok(finish&&finish.time>17)
    assert(saved.time>=finish.time&&saved.time<finish.time+1)
    await page.reload();await page.waitForTimeout(340);await tick(.3)
    const loaded=await state()
    assert.equal(loaded.homes[2].level,1)
    assert.equal(loaded.homes[5].name,'별님의 집')
    assert.equal(loaded.time,saved.time)
    await page.setViewportSize({width:320,height:568})
    await tick(.4);await click('tool:bolt')
    assert.equal(await btn('tool:bolt').getAttribute('aria-pressed'),'true')
    await visit(10,6);await snap('small')
    const inside=async locator=>assert(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await inside(home)
    const builder=getPerson(loaded,10)
    assert.equal(builder.activity,'build')
    assert.ok((await home.innerText()).includes('별님 · '+Math.ceil(builder.activityUntil-loaded.time)+'초 남음'))
    assert.equal(await btn('homeBuild:10:6').count(),0)
    await btn('locate:6').tap()
    assert.equal(await btn('tool:observe').getAttribute('aria-pressed'),'true')
    assert.equal(await btn('tool:bolt').getAttribute('aria-pressed'),'false')
    await tick(.4);await snap('small-tracker')
    await inside(tracker)
    await page.setViewportSize({width:568,height:320})
    await tick(.4);await snap('landscape')
    await inside(tracker)
    await page.setViewportSize({width:390,height:844})
    await tick(.4);await snap('mobile')
    await btn('home:6').tap()
    await tick(.3);await snap('mobile-sheet')
    await inside(home)
    await click('close');await click('center')
    assert(await tracker.isHidden())
    await visit(5,3)
    // By the time the first roof is up, Gaon can be caring for a baby.
    // Use the free adult offered for this same household's extension.
    const offer=home.locator('[data-act^="homeBuild:"]')
    const act=await offer.getAttribute('data-act')
    assert.match(act,/^homeBuild:(5|6):3$/)
    const worker=getPerson(loaded,Number(act.split(':')[1]))
    assert.equal(worker.homeId,3)
    assert.ok((await offer.innerText()).includes(worker.name))
    await offer.tap();await tick(.4)
    const assigned=getPerson(await state(),worker.id)
    assert.ok(assigned.ordered&&assigned.activity==='build')
    assert.match(await tracker.innerText(),/증축/)
    await click('pause')
    await until(tracker,new RegExp(worker.name+' · \\d+초 남음'))
    await tick(6.2);await snap('mobile-work')
    await tick(6.4);await snap('mobile-line')
    await until(tracker,/2단계 완공/)
    await click('pause')
    await snap('mobile-done')
    assert.equal((await state()).homes[2].level,2)
    assert.match(await tracker.innerText(),/2단계 완공/)
    assert.deepEqual(errors,[])
    console.log('Renaming, PC construction, keyboard focus, reload and touch tracking passed')
  }
}finally{await browser.close()}
