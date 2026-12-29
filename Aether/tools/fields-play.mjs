import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson,advance} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const target=process.argv.slice(2).find(arg=>arg!=='--story'&&arg!=='baseline')
const url=target==='portable'?new URL('../에테르 섬.html',import.meta.url).href:target||'http://127.0.0.1:5275/'
const baseline=process.argv.includes('baseline')
const story=process.argv.includes('--story')
const out=story?'publish02/가온-사진/':'studio/fields/'+(baseline?'before-':'')
if(story)mkdirSync(out,{recursive:true})
mkdirSync('studio/fields',{recursive:true})
try{
  const page=await browser.newPage({viewport:story?{width:432,height:768}:{width:390,height:844},deviceScaleFactor:story?2.5:1,hasTouch:true,isMobile:true})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,90))})
  const start=createWorld(277);advance(start,122);assert.equal(start.era,1)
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
  },[SAVE_KEY,pack(start,{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const btn=id=>page.locator('[data-act="'+id+'"]').first()
  const click=async id=>{await btn(id).tap();await tick(.25)}
  // A failed comparison must not leave a mix of old and new publishing stills.
  const photos=new Map()
  const snap=async name=>{
    await page.waitForTimeout(200);await tick(.25)
    if(story)photos.set(name,await page.screenshot({type:'png'}))
    else await page.screenshot({path:out+name+'.png'})
  }
  const state=async()=>unpack(await readSlot(page)).w
  const home=page.locator('#household')
  const visit=async(id,key)=>{await click('people');await click('person:'+id);await click('home:'+key)}
  await page.goto(url,{timeout:60000});await page.waitForTimeout(360);await tick(.4)
  await visit(5,3);if(!story)await snap('sheet')
  console.log('family',await home.innerText())
  if(story){
    const compare=async wet=>{
      await click('fieldOrder:5:3:sow')
      await click('zoomOut')
      await click('pause');await tick(6.25)
      if(!wet)await snap('1-가온의-부탁')
      else await tick(.25)
      await tick(4.25);await click('pause')
      assert.equal((await state()).time,133)
      if(wet)await click('plotRain:3')
      else await click('home:3')
      await click('fieldOrder:5:3:tend');await click('pause')
      await tick(9)
      if(wet)await snap('3-단비')
      else await tick(.25)
      await tick(13.5);await click('pause')
      const saved=await state()
      assert.equal(saved.time,156)
      assert.equal(saved.homes[2].plot.stage,wet?'ripe':'green')
      assert.equal(Math.floor(saved.homes[2].plot.progress*100),wet?100:82)
      await snap(wet?'4-익은-이삭':'2-물만-준-밭')
      console.log('rain',wet,'at',saved.time,'growth',saved.homes[2].plot.progress)
    }
    await compare(false)
    await page.evaluate(key=>localStorage.removeItem(key),SAVE_KEY)
    await page.reload();await page.waitForTimeout(340);await tick(.4)
    await visit(5,3);await compare(true)
    await click('fieldOrder:5:3:harvest');await click('pause')
    await tick(7.25);await snap('5-낫질');await tick(4.25);await click('pause')
    assert.equal((await state()).logs.find(e=>e.homeId===3)?.food,25)
    await snap('6-첫-수확')
    assert.deepEqual(errors,[])
    assert.equal(photos.size,6)
    for(const png of photos.values()){
      assert.equal(png.readUInt32BE(16),1080)
      assert.equal(png.readUInt32BE(20),1920)
    }
    for(const [name,png] of photos)writeFileSync(out+name+'.png',png)
  }else if(baseline){
    await click('person:5');await click('daily:5');await snap('actions')
    await click('doLife:5:farm');await click('pause');await tick(5.25);await snap('sowing')
    await tick(5.25);await click('pause');await snap('seed')
    const now=await state()
    console.log(now.time,now.homes[2].plot)
    await visit(5,3);await snap('after'); console.log('after',await home.innerText())
  }else{
    const tracker=page.locator('#tracker')
    const show=async name=>{
      await snap(name)
      console.log(name,(await tracker.innerText()).replaceAll('\n','/'))
      assert(await tracker.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    await click('fieldOrder:5:3:sow')
    assert.equal(getPerson(await state(),5).activity,'sow')
    await click('pause');await tick(6.25);await show('sowing')
    assert(await page.locator('#toast[data-until-play]').isHidden())
    await tick(4.25);await click('pause');await show('seed')
    const seeded=await state()
    assert.equal(seeded.homes[2].plot.farmerId,5)
    assert.equal(seeded.time,133)
    await click('plotRain:3')
    await show('rain')
    const rain=await state()
    assert.equal(rain.faith,seeded.faith-18)
    assert.equal(rain.rainUntil,178)
    await click('fieldOrder:5:3:tend')
    await click('pause');await tick(9);await show('tending')
    await tick(13.5);await click('pause');await show('gold')
    const ripe=await state()
    assert.equal(ripe.homes[2].plot.stage,'ripe')
    for(const [width,height] of [[320,568],[568,320],[1366,768]]){
      await page.setViewportSize({width,height});await tick(.25);await show('ripe-'+width)
    }
    await click('fieldOrder:5:3:harvest')
    await click('pause');await tick(7.25);await show('harvest')
    await tick(4.25);await click('pause');await show('done')
    const done=await state()
    const record=done.logs.find(e=>e.homeId===3)
    console.log('field log',record)
    assert.equal(record.personId,5);assert(record.food>0)
    assert.equal(done.homes[2].plot.stage,'fallow')
    assert((await tracker.innerText()).includes('식량 +'+record.food))
    await page.reload();await page.waitForTimeout(300);await tick(.5)
    assert.deepEqual((await state()).logs.find(e=>e.homeId===3),record)
    await visit(5,3);await snap('record')
    assert((await home.innerText()).includes('지난 수확 · 가온 · 식량 +'+record.food))
    await click('plot:3');await show('reload')
    await click('stopWatch')
    assert(await tracker.isHidden())
    assert.deepEqual(errors,[])
    console.log('Sow, rain, tend, ripe, harvest, gain, reload and field navigation passed')
  }
}finally{await browser.close()}
