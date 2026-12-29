// Navigate the real era banner and its persistent equivalent in the timeline.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createWorld,advance,getPerson,ERAS} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
import {eraScene} from '../src/eraScene.js'
import {readSlot} from './read-slot.mjs'
const mode=process.argv[2]||'web'
const url=mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:mode==='dev'?'http://127.0.0.1:5478/':'http://127.0.0.1:5275/'
const ages=process.argv.slice(3).map(Number)
const dir='studio/turns/age-'+mode
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const errors=[]
const times=[0,122,357,737,1293,2094,3286,5031,8869,15222]
const seed=createWorld(277)
try{
  for(const n of (ages.length?ages:[1,2,9])){
    const t=times[n]
    advance(seed,t-1-seed.time)
    assert.equal(seed.era,n-1)
    const touch=n!==2
    const page=await browser.newPage({viewport:touch?{width:375,height:812}:{width:1440,height:900},
      hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
    page.setDefaultTimeout(10000)
    page.setDefaultNavigationTimeout(75000)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,160))})
    await page.addInitScript(([key,save])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,save)
      let now=1000,seq=0
      const jobs=new Map()
      performance.now=()=>now
      requestAnimationFrame=f=>{jobs.set(++seq,f);return seq}
      cancelAnimationFrame=i=>jobs.delete(i)
      window.tick=n=>{for(let i=0;i<n;i++){
        now+=125
        const pending=Array.from(jobs.values());jobs.clear()
        pending.forEach(f=>f(now))
      }}
    },[SAVE_KEY,pack(seed,{...defaults,paused:true,offline:false,music:false,sfx:false})])
    const tap=el=>touch?el.tap():el.click()
    const step=n=>page.evaluate(n=>tick(n),n)
    const save=async()=>unpack(await readSlot(page)).w
    const act=id=>page.locator('[data-act="'+id+'"]:visible').first()
    const hit=async id=>{await tap(act(id));await step(2)}
    const play=async count=>{await tap(act('pause'));await step(count);await hit('pause')}
    const snap=async name=>{await page.waitForTimeout(120);await page.screenshot({path:dir+'/'+n+'-'+name+'.png'})}
    const ready=async()=>{await page.evaluate(()=>document.fonts.ready.then(()=>null));await page.waitForTimeout(450);await step(5)}
    const box=page.locator('.century')
    await page.goto(url);await ready()
    assert.equal((await save()).era,n-1)
    if(n===1)await snap('before')
    await play(10)
    await step(6)
    await page.waitForTimeout(540)
    const w=await save()
    assert.equal(w.era,n)
    const target=eraScene(w)
    if((await box.locator('b').innerText())!==ERAS[n].name){
      console.log('Unexpected arrival',w.time,w.era,await page.locator('#era').innerText(),errors)
      await snap('unexpected')
    }
    assert.equal(await box.locator('b').innerText(),ERAS[n].name)
    assert.equal(await box.locator('button').getAttribute('data-act'),target.act)
    console.log(n,w.time,target.label,target.act)
    await snap('after')
    // Keyboard focus holds a timed announcement while testing rotations.
    await box.locator('button').focus()
    const failed=[]
    for(const [width,height] of [[320,568],[360,640],[390,844],[430,932],[568,320],[667,375],[844,390],[768,1024],[900,700],[1024,768],[1200,710],[1280,720],[1440,900],[375,812]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(55);await step(1)
      const issues=await box.evaluate(el=>{
        const r=el.getBoundingClientRect(),b=el.querySelector('button').getBoundingClientRect()
        const problems=[]
        if(r.width<100||r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1)problems.push('bounds')
        if(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('button')!==el.querySelector('button'))problems.push('tap')
        for(const node of document.querySelectorAll('#hud button')){
          if(!node.offsetWidth||el.contains(node)||getComputedStyle(node).visibility!=='visible')continue
          const q=node.getBoundingClientRect()
          if(q.right>r.left+1&&q.left<r.right-1&&q.top<r.bottom-1&&q.bottom>r.top+1)problems.push(node.dataset.act)
        }
        return problems
      })
      if(issues.length){failed.push([width,issues]);await snap('problem-'+width)}
    }
    if(failed.length)console.log('collisions',JSON.stringify(failed))
    await tap(box.locator('button'));await step(5)
    if(n!==1&&await page.locator('#witness').isHidden()){
      await snap('tap-failure')
      console.log('Missed visit',await page.locator('#hud').getAttribute('class'),errors)
    }
    assert.ok(await box.isHidden())
    assert.deepEqual(await save(),w)
    if(n===1){
      assert.equal(await page.locator('#tracker .fieldNext').getAttribute('data-act'),'fieldOrder:5:3:sow')
      await snap('field')
      await hit('fieldOrder:5:3:sow')
      await play(88)
      assert.equal((await save()).homes[2].plot.stage,'seed')
      await snap('sprouts')
    }else{
      assert.equal(await page.locator('#witness .fateGate').getAttribute('data-target'),String(target.resident))
      await snap('person')
    }
    const before=await save()
    await page.reload();await ready()
    assert.deepEqual(await save(),before)
    assert.ok(await box.isHidden())
    await hit('eras')
    const savedScene=page.locator('.ageNode.current .eraVisit')
    assert.equal(await savedScene.getAttribute('data-act'),eraScene(before).act)
    await snap('panel')
    await tap(savedScene);await step(4)
    assert.ok(await page.locator(n===1?'#tracker .fieldWatch':'#witness').isVisible())
    assert.deepEqual(await save(),before)
    await page.close()
    assert.deepEqual(failed,[])
    assert.deepEqual(errors,[])
    console.log(ERAS[n].name,'14 sizes, journey and restore passed')
  }
}finally{await browser.close()}
