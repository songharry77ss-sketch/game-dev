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
const out='studio/observe/'+(baseline?'before-':'')+'fork-'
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
  const snap=async name=>{await page.waitForTimeout(180);await tick(.075);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const text=()=>page.locator('#witness').innerText()
  await page.goto(url+'#ian',{timeout:60000})
  await page.waitForTimeout(380);await tick(.6)
  const stages=page.locator('#roads')
  if(baseline){
    const gates=await page.locator('.storyLinks button').allInnerTexts()
    console.log('Available stories via #ian:',gates,'opened',await stages.isVisible())
    await snap('main')
    await click('speed:5');await tick(2.8);await click('pause')
    await click('people');await click('person:9')
    await snap('choose')
    await click('answer:trial:9');await tick(.4);await snap('trial')
    await click('speed:5');await tick(4.4);await click('pause')
    await page.locator('#witness .speech').tap()
    await snap('daily')
    const w=await state()
    console.log('Trial minute',w.time, w.answers, getPerson(w,9).partnerId, 'reverse option',await page.locator('[data-act="answer:grant:9"]').count())
    assert.equal(w.answers,1)
    await page.reload();await tick(.4)
    assert.equal((await state()).answers,1)
    assert.deepEqual(failures,[])
  }
  else{
    const paused=await readSlot(page)
    const b=id=>stages.locator('[data-ian="'+id+'"]')
    const go=async id=>{await b(id).tap();await tick(.25)}
    const shape=async (width,height)=>{
      await page.setViewportSize({width,height})
      await page.waitForTimeout(170)
      await tick(.25)
    }
    const inspect=async (phase,name)=>{
      await snap(name)
      const actual=await stages.getAttribute('data-scene')
      console.log(name,actual,(await stages.innerText()).split('\n').join(' ').slice(0,100))
      assert.equal(actual,'ian-'+phase)
      // Rotation must not leave a paused decision on a cleared canvas.
      assert.ok(await stages.locator('canvas.stage').evaluate(c=>{
        const ctx=c.getContext('2d')
        const pixels=ctx.getImageData(c.width/2-25,c.height/2-25,50,50).data
        return pixels.some((v,i)=>i%4!==3&&v>30)
      }),name+' has a black stage')
      assert.deepEqual(await stages.evaluate(el=>[...el.querySelectorAll('button,.roadScene')].filter(v=>{
        const r=v.getBoundingClientRect()
        return r.width&&(r.left<-.5||r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1||v.scrollWidth>v.clientWidth+2||v.scrollHeight>v.clientHeight+2)
      }).map(v=>v.innerText)),[])
      assert.deepEqual(failures,[])
    }
    await inspect('choice','choice')
    const branch=async (id,reverse=false)=>{
      await go(reverse?'reverse':id)
      await tick(.55)
      await inspect('answer',id+'-reply')
      assert.match(await stages.innerText(),id==='grant'?/같이 먹자/:/남기고 싶었는데/)
      await go('two');await tick(.4)
      await inspect('two',id+'-couple')
      await go('birth');await page.waitForTimeout(360);await tick(.25)
      await inspect('guess',id+'-birth')
      const initial=await stages.locator('.roadNote').innerText()
      assert.doesNotMatch(initial,/이안|별하|여울|라온/)
      await go('hint')
      assert.match(await stages.innerText(),id==='grant'?/기도를 신에게/:/그릇을 만들어요/)
      await inspect('guess',id+'-hint')
      await go('hint')
      assert.equal(await stages.locator('.roadNote').innerText(),initial)
      assert.equal(await stages.locator('[data-ian=hint]').getAttribute('aria-expanded'),'false')
      await go(id==='grant'?'ian':'other')
      await tick(3.4)
      await inspect('cradle',id+'-cradle')
      await tick(3.3)
      await inspect(reverse?'end':'family',id+'-family')
      const parents=stages.locator('[data-family='+id+'] b')
      assert.deepEqual(await parents.allTextContents(),id==='grant'?['별하','이안']:['여울','라온'])
    }
    await branch('grant');await branch('trial',true)
    assert.match(await stages.innerText(),/2 \/ 2/)
    const card=async()=>{
      const [download]=await Promise.all([page.waitForEvent('download'),go('share')])
      assert.equal(download.suggestedFilename(),'에테르 섬 - 이안의 기도.png')
      const filename=out+'postcard.png'
      await download.saveAs(filename)
      const {readFileSync}=await import('node:fs')
      const bytes=readFileSync(filename)
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1080,1350])
    }
    await card()
    for(const [width,height] of [[320,568],[568,320],[1366,768]]){
      await shape(width,height)
      await inspect('end','both-'+width)
    }
    await go('again');await inspect('choice','again')
    await page.keyboard.press('Escape');await tick(.3)
    assert(await stages.isHidden())
    assert.equal(await readSlot(page),paused)
    for(const [width,height] of [[1366,768],[320,568],[390,844],[568,320]]){
      await shape(width,height)
      const gate=page.locator('.storyLinks button')
      const pos=await gate.boundingBox(),rail=await page.locator('.rail').boundingBox()
      assert(pos.x+pos.width<=(rail?.x||width)+1,'overlap '+width)
      await snap('hud-'+width)
      await gate.tap()
      const shelf=page.locator('#tales')
      await shelf.waitFor()
      await snap('shelf-'+width)
      assert.equal(await shelf.locator('[data-tale]').count(),3)
      assert.ok(await shelf.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
      if(width!==568){await page.keyboard.press('Escape');await tick(.2)}
    }
    await page.locator('.ianGate').tap();await tick(.3)
    await inspect('choice','narrow-choice')
    await go('trial');await go('two');await go('birth');await tick(.4)
    await go('hint')
    await inspect('guess','narrow-guess')
    await go('ian');await go('reveal')
    await inspect('family','narrow-family')
    await go('reverse');await go('two');await go('birth');await go('other');await go('reveal')
    assert.match(await stages.innerText(),/0 \/ 2/)
    await inspect('end','reversed')
    await stages.locator('[data-road=leave]').first().tap();await tick(.25)
    assert(await stages.isHidden())
    assert.equal(await readSlot(page),paused)
    await page.goto(url);await page.waitForTimeout(260);await tick(.4)
    assert.equal(await readSlot(page),paused)
    assert.deepEqual(failures,[])
    console.log('Both answers, both orders, guesses, download, three story links, no save writes and reload passed')
  }
} finally {await browser.close()}
