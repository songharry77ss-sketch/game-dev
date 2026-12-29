import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson,pendingPrayer,advance} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
const baseline=process.argv.includes('baseline')
const out='studio/observe/'+(baseline?'before-':'')+'ian-'
mkdirSync('studio/observe',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  page.setDefaultTimeout(25000)
  const failures=[]
  page.on('pageerror',e=>{failures.push(e.message);console.log(e.message.slice(0,90))})
  await page.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    if(sessionStorage.reset){localStorage.setItem(key,sessionStorage.reset);sessionStorage.removeItem('reset')}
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
  },[SAVE_KEY,pack(createWorld(228),{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const click=id=>page.locator('[data-act="'+id+'"]').first().click()
  const snap=async name=>{await page.waitForTimeout(210);await tick(.5);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const text=()=>page.locator('#witness').innerText()
  await page.goto(url,{timeout:60000});await page.waitForTimeout(310);await tick(.4)
  await click('speed:5');await tick(2.8);await click('pause')
  await click('people');await click('person:9');await click('answer:grant:9');await tick(.45)
  await click('speed:5');await tick(27);await click('pause');await tick(1.4)
  await click('speed:1')
  for(let i=150;i<=162;i++){
    await tick(1)
    if([156,158,160].includes(i)){
      const line=await text()
      console.log(i,line.split('\n').join(' / '))
      if(!baseline)assert.match(line,i===160?/지유야, 여기 있어/:/지유가 깼을까/)
      await page.screenshot({path:out+i+'.png'})
      if(i===156&&!baseline){
        await page.locator('#witness .speech').tap()
        assert.match(await page.locator('#soulDetails').innerText(),/지유가 깼을까/)
        assert.match(await page.locator('#motive').innerText(),/요람으로 가고 있어요/)
        await click('close')
      }
    }
  }
  await click('pause');await snap('father')
  console.log('final', (await state()).time, (await state()).era)
  if(!baseline){
    const head=page.locator('#witness .familyGate')
    const view=async id=>page.locator('#familyTree[data-kin-root="'+id+'"]').waitFor()
    const relative=(id,role)=>page.locator('#familyTree [data-kin-role="'+role+'"][data-kin-id="'+id+'"]')
    const verifyBounds=async()=>{
      const row=await page.locator('#witness .sceneActions').boundingBox()
      assert(row.x+row.width<=page.viewportSize().width&&row.x>=0,JSON.stringify(row))
    }
    await verifyBounds()
    await head.tap()
    await view(9);await snap('family')
    assert(await page.locator('[data-edit="fertile"]').isVisible())
    await relative(23,'son').tap()
    await view(23);await tick(.12)
    assert(await page.locator('[data-edit="fertile"]').isHidden())
    await page.locator('#familyTitle').scrollIntoViewIfNeeded()
    await snap('parents')
    assert.match(await relative(9,'father').innerText(),/이안/)
    await page.locator('#layer [data-act="witness:23"]').tap()
    await tick(1);await snap('cradle')
    assert.match(await text(),/아빠 이안|지유야|지유의 요람/)
    await page.setViewportSize({width:320,height:568})
    await page.waitForTimeout(250);await tick(1);await verifyBounds();await snap('narrow')
    const title=page.locator('#witness .byline span')
    assert(await title.evaluate(n=>n.clientWidth>=n.scrollWidth))
    await head.tap()
    await view(23);await snap('narrow-family')
    await relative(9,'father').tap()
    await view(9)
    await click('back');await view(23);await click('close');await tick(.2)
    await page.reload();await page.waitForTimeout(390);await tick(.5)
    const loaded=await state()
    assert.equal(loaded.answers,1)
    assert(getPerson(loaded,23).parents.includes(9))
    assert(getPerson(loaded,9).children.includes(23))
    assert.equal(loaded.time,162)
    await page.setViewportSize({width:1366,height:768})
    await page.waitForTimeout(200);await tick(.4)
    await click('people');await click('person:23')
    await page.locator('#layer [data-act="witness:23"]').click()
    await tick(.35);await verifyBounds();await head.click();await view(23)
    await snap('reload')
    assert.match(await relative(9,'father').innerText(),/이안/)
    assert.equal(await page.locator('#familyTree canvas').count(),3)
    console.log('Family ties and navigation OK after reload',await page.locator('#familyTree').innerText())
  }
  assert.deepEqual(failures,[])
} finally {await browser.close()}
