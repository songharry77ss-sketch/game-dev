import {chromium} from 'playwright'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {SAVE_KEY,unpack,defaults,pack} from '../src/save.js'
import {getPerson,advance,createWorld,research,cast,answerPrayer} from '../src/sim.js'
const mode=process.argv[2]||'portable',before=process.argv.includes('before')
const out='studio/turns/early-'+mode+(before?'-before':'')+'/'
mkdirSync(out,{recursive:true})
const url=mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:'+(mode==='dev'?5478:5275)+'/'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const errors=[]
try{
  const fresh=async(mobile=false,raw=null)=>{
    const page=await browser.newPage({viewport:mobile?{width:320,height:568}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'})
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12500)
    page.setDefaultNavigationTimeout(55000)
    await page.addInitScript(([key,raw])=>{
      if(raw&&!localStorage.getItem(key))localStorage.setItem(key,raw)
      let tm=1000,n=0
      const jobs=new Map()
      performance.now=()=>tm
      window.requestAnimationFrame=f=>{jobs.set(++n,f);return n}
      window.cancelAnimationFrame=i=>jobs.delete(i)
      window.step=c=>{
        for(let i=0;i<c;i++){
          tm+=125
          const batch=[...jobs.values()];jobs.clear()
          batch.forEach(f=>f(tm))
        }
      }
    },[SAVE_KEY,raw])
    const ticks=n=>page.evaluate(n=>step(n),n)
    const btn=k=>page.locator('[data-act="'+k+'"]:visible').first()
    const tap=async k=>{if(mobile)await btn(k).tap();else await btn(k).click();await ticks(2)}
    const snap=async n=>{await page.waitForTimeout(170);await page.screenshot({path:out+n+'.png'})}
    const state=async()=>unpack(await readSlot(page))
    const start=async reload=>{
      if(reload)await page.reload()
      else await page.goto(url)
      await btn('pause').waitFor()
      await page.evaluate(()=>document.fonts.ready.then(()=>null));await page.waitForTimeout(330)
      await ticks(4)
    }
    const current=()=>page.evaluate(()=>document.activeElement.dataset.act||document.activeElement.dataset.road||document.activeElement.tagName)
    const key=async code=>{await page.keyboard.press(code);await ticks(1)}
    await start()
    return {page,ticks,btn,tap,snap,state,start,current,key}
  }
  {
    const {page,ticks,btn,tap,snap,state,start,current,key}=await fresh()
    await key('Space')
    assert.equal((await state()).prefs.paused,true)
    await key('Tab')
    const first=await current()
    console.log('Focus',first)
    assert.equal(first,'civ')
    await key('Space')
    console.log('Space after Tab, active',await current(),'panel',await page.locator('#layer').isVisible(),'paused',(await state()).prefs.paused)
    await snap('first-space')
    if(!before)assert.ok(await page.locator('#layer').isVisible())
    await key('Escape')
    console.log('returned to',await current())
    if(!before)assert.equal(await current(),'civ')
    if(!(await state()).prefs.paused)await key('Space')
    await key('c')
    await ticks(2)
    const order=[]
    for(let i=0;i<18;i++){
      await key('Tab')
      const a=await current()
      if(order.includes(a))break
      order.push(a)
    }
    console.log('Observer',order)
    await snap('tabs')
    await key('Escape')
    await key('?')
    console.log('Help',(await page.locator('#layer').innerText()).slice(0,137))
    await key('Escape')
    await page.close()
  }
  {
    const {page,ticks,btn,tap,snap,state,start,current,key}=await fresh(true)
    await ticks(120)
    await tap('pause');await snap('first-prayer')
    const w=(await state()).w
    console.log('First decision',w.time,w.prayer,w.people[0].name)
    await tap('people');await snap('people')
    console.log((await page.locator('#layer').innerText()).slice(0,166))
    await tap('person:'+w.prayer.personId);await snap('choice')
    console.log((await page.locator('#layer').innerText()).slice(0,196))
    await page.close()
  }
  if(!before){
    for(const grant of [true,false]){
      const {page,ticks,btn,tap,snap,state,start,current,key}=await fresh(grant)
      const small=grant?'touch':'pc'
      await ticks(114)
      const action=page.locator('.prayerCall')
      await snap(small+'-news')
      const id=+(await action.getAttribute('data-act')).split(':')[1]
      assert.ok(id)
      const name=(await action.locator('b').textContent()).split('의 기도')[0]
      console.log('Invitation',name,id)
      if(grant){
        for(const [width,height] of [[320,568],[360,650],[390,844],[768,1024],[844,390],[896,574],[1041,700],[320,568]]){
          await page.setViewportSize({width,height})
          await page.waitForTimeout(110)
          await ticks(1)
          const hit=await action.evaluate(b=>{
            const r=b.getBoundingClientRect()
            return {h:r.height,w:r.width,x:r.left,y:r.top,hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}
          })
          if(hit.h<44||!hit.hit)await snap('hit-'+width)
          assert.ok(hit.h>=44&&hit.hit,width+' '+JSON.stringify(hit))
        }
        await action.tap()
      }else await key('p')
      await ticks(10)
      await snap(small+'-petition')
      assert.match(await page.locator('#dialogTitle').innerText(),/기도/)
      for(const line of await page.locator('.answers .primary :is(b,small)').all()){
        assert.ok(await line.evaluate(n=>{
          const [r,g,b]=getComputedStyle(n).color.match(/[0-9]+/g).map(Number)
          return r+g+b<240&&n.scrollWidth<=n.clientWidth+1
        }),'Grant text must fit and remain dark on the gold surface')
      }
      await key('Escape')
      await key('p')
      const answer='answer:'+(grant?'grant':'trial')+':'+id
      if(grant)await tap(answer)
      else {await key('Tab');await key('Tab');assert.equal(await current(),answer);await key('Space')}
      await ticks(1)
      await snap(small+'-reply')
      const choice=(await state()).w
      assert.ok(choice.prayerResponse.at<16,'No time should elapse while reading')
      assert.equal(choice.answers,1)
      assert.equal(choice.prayerResponse.kind,grant?'grant':'trial')
      const line=await page.locator('#witness .speech').innerText()
      console.log('Answer',choice.time,choice.prayerResponse,line)
      assert.ok(line.includes(name))
      assert.match(line,grant?/같이 먹자/:/남기고 싶었/)
      await tap('pause')
      const saved=await state()
      assert.equal(saved.prefs.paused,true)
      await start(true)
      assert.deepEqual((await state()).w,saved.w)
      await page.close()
    }
    for(const delay of [0,7]){
      const w=advance(createWorld(9),17)
      cast(w,'bolt',10);advance(w,19);research(w,0,6)
      const p=getPerson(w,6)
      const original={activity:p.activity,activityStart:p.activityStart,activityUntil:p.activityUntil,treatId:p.treatId}
      answerPrayer(w,6,'trial')
      Object.assign(p,original)
      advance(w,delay)
      const {page,ticks,tap,snap,state,start}=await fresh(true,pack(w,{...defaults,paused:true,offline:false,name:'아린의 섬'}))
      await tap('people');await tap('person:6')
      await snap('healer-'+delay)
      assert.match(await page.locator('#layer').innerText(),/아린/)
      await tap('close');await tap('pause');await ticks(5);await tap('pause')
      const fixed=await state()
      assert.equal(fixed.prefs.name,'아린의 섬')
      assert.equal(fixed.w.answers,1)
      assert.equal(getPerson(fixed.w,6).activity,'rest')
      assert.equal(getPerson(fixed.w,6).treatId,undefined)
      assert.equal(getPerson(fixed.w,10).admittedUntil,49)
      await start(true)
      assert.deepEqual((await state()).w,fixed.w)
      console.log('Restored old trial and saved again',delay)
      await page.close()
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
