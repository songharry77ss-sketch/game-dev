// A second family and an earlier one farm the same patch. Let at least one
// game frame pass between pointerdown and pointerup before verifying the panel.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {advance,createWorld,editPerson} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
import {fieldPoint} from '../src/settlement.js'
const w=advance(createWorld(228),1950)
const baseline=process.argv.includes('baseline')
const dev=process.argv.find(arg=>arg.startsWith('http://127.0.0.1:'))
assert.equal(w.era,4)
const pt=fieldPoint(w,15)
assert.deepEqual(fieldPoint(w,3),pt)
assert.equal(w.people.find(p=>p.id===29).homeId,15)
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const output='studio/turns/qa/'
mkdirSync(output,{recursive:true})
try{
  for(const mobile of [true,false]){
    const width=mobile?390:1366,height=mobile?844:768
    const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
    page.setDefaultTimeout(12000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(([key,save])=>{if(!localStorage.getItem(key))localStorage.setItem(key,save)},[SAVE_KEY,pack(w,{...defaults,paused:true,music:false,sfx:false,offline:false})])
    await page.goto(dev||(mobile?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/'),{timeout:60000})
    const action=id=>page.locator('[data-act="'+id+'"]:visible').last()
    const hit=id=>mobile?action(id).tap():action(id).click()
    for(const id of ['people','person:29','home:15','plot:15'])await hit(id)
    const scale=Math.min(width/118,height/174)/pt.s
    const y=Math.round(height/2+18*pt.s*scale)
    const tap=async(id)=>{
      const x=Math.round(Math.min(width/2,pt.x*scale)+(id===15?-14:14)*pt.s*scale)
      await page.waitForTimeout(440)
      if(mobile){
        const client=await page.context().newCDPSession(page)
        await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
        await page.waitForTimeout(145)
        const visible=await page.locator('#tracker').isVisible()
        console.log('While touching, tracker visible:',visible)
        if(!baseline)assert(visible)
        await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        await client.detach()
      }else await page.mouse.click(x,y,{delay:145})
    }
    for(const id of [15,3]){
      await tap(id)
      const btn=page.locator('#household [data-act^="plot:"]')
      await btn.waitFor({state:'visible'})
      await page.waitForTimeout(280)
      await page.screenshot({path:output+'plot-'+width+'-'+id+'.png'})
      assert.equal(await btn.getAttribute('data-act'),'plot:'+id)
      const local=unpack(await readSlot(page))
      assert.equal(local.w.time,1950)
      assert.deepEqual(local.w.homes[id-1].plot,w.homes[id-1].plot)
      console.log(width,id,await btn.innerText())
      if(id===15){
        await hit('home:3')
        console.log('Can switch back directly:',await action('home:15').isVisible())
        if(!baseline){
          assert.equal(await btn.getAttribute('data-act'),'plot:3')
          assert.equal(await action('home:3').getAttribute('aria-pressed'),'true')
          assert.match(await action('home:15').innerText(),/성장 56%/)
          assert(!(await action('back').isVisible()))
          await hit('home:15')
          assert.equal(await btn.getAttribute('data-act'),'plot:15')
          await hit('person:29')
          await hit('back')
          assert.equal(await action('home:15').getAttribute('aria-pressed'),'true')
          await hit('home:3')
        }
        await hit('plot:3')
      }
    }
    if(!baseline){
      // While tracking Gaon on the right, tap Yeonu's sprouts on the left.
      // This must open the actual crop under the finger, not the tracker.
      await hit('plot:3')
      await tap(15)
      assert.equal(await page.locator('#household .plotLink').getAttribute('data-act'),'plot:15')
      await hit('plot:15')
      await tap(3)
      assert.equal(await page.locator('#household .plotLink').getAttribute('data-act'),'plot:3')
      console.log('Both cross-strip selections passed at',width)
    }
    if(mobile&&!baseline){
      const longName='가온마루새벽하늘여름바다'
      const long=structuredClone(w)
      assert(editPerson(long,5,{name:longName}).ok)
      await page.setViewportSize({width:320,height:568})
      await page.addInitScript(([key,raw])=>localStorage.setItem(key,raw),[SAVE_KEY,pack(long,{...defaults,paused:true,music:false,sfx:false,offline:false})])
      await page.reload()
      for(const id of ['people','person:5','home:3','plot:3','home:3'])await hit(id)
      await page.waitForTimeout(300)
      const controls=page.locator('#household .plantOrder,#household .homeWork .action')
      assert.equal(await controls.count(),2)
      for(const control of await controls.all()){
        assert((await control.innerText()).includes(longName))
        assert(await control.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&el.clientHeight>=42))
      }
      assert(await page.locator('.content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await page.screenshot({path:output+'long-name-320.png'})
      console.log('320 long name and both request labels passed')
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
  if(!baseline){
    // More than two homes fit on this late-game block. The camera should
    // follow the same family as the sheet even after switching via keyboard.
    const late=advance(createWorld(228),8520)
    const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(10000)
    const raw=pack(late,{...defaults,paused:true,music:false,sfx:false,offline:false})
    await page.addInitScript(([key,raw])=>{if(!localStorage.getItem(key))localStorage.setItem(key,raw)},[SAVE_KEY,raw])
    await page.goto(dev||new URL('../에테르 섬.html',import.meta.url).href,{timeout:60000})
    const button=id=>page.locator('[data-act="'+id+'"]:visible').last()
    const hit=id=>button(id).tap()
    const group=page.locator('.homeChoices')
    const check=async id=>{
      const selected=group.locator('button[aria-pressed="true"]')
      await selected.waitFor({state:'visible'})
      assert.equal(await selected.getAttribute('data-act'),'home:'+id)
      assert(await selected.evaluate(el=>{
        const b=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect()
        return b.left>=p.left-1&&b.right<=p.right+1&&document.body.scrollWidth<=innerWidth
      }))
    }
    for(const id of ['people','person:72','home:28','locate:28','home:28'])await hit(id)
    await check(28)
    const first=group.locator('button').first(),count=await group.locator('button').count()
    assert(count>=3)
    const home=+(await first.getAttribute('data-act')).split(':')[1]
    await page.waitForTimeout(300)
    await page.screenshot({path:output+'shared-320.png'})
    await first.focus()
    await first.press('Enter')
    await check(home)
    assert(await first.evaluate(el=>document.activeElement===el))
    await page.keyboard.press('End')
    await check(28)
    await page.keyboard.press('ArrowLeft')
    assert.equal(await group.locator('button[aria-pressed=true]').getAttribute('data-act'),'home:23')
    await page.keyboard.press('Home')
    await check(home)
    await hit('close')
    const tracker=page.locator('#tracker .lotWatch')
    assert.equal(await tracker.getAttribute('data-act'),'home:'+home)
    await tracker.tap()
    await check(home)
    await group.locator('[data-act="home:28"]').tap()
    await check(28)
    await hit('close')
    assert.equal(await tracker.getAttribute('data-act'),'home:28')
    await page.reload()
    await button('people').waitFor({state:'visible'})
    const saved=unpack(await readSlot(page))
    assert.deepEqual(saved.w.homes,late.homes)
    assert.equal(saved.w.time,8520)
    assert.deepEqual(errors,[])
    console.log('320x568 late village:',count,'families, touch, focus, camera and reload passed')
    await page.close()
  }
}finally{await browser.close()}
