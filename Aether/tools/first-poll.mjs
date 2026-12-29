import {chromium} from 'playwright'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {SAVE_KEY,unpack,defaults,pack} from '../src/save.js'
import {getPerson,advance,createWorld,research,cast,answerPrayer} from '../src/sim.js'
const mode='web'
const out='studio/turns/first-poll/'
mkdirSync(out,{recursive:true})
const url=mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:'+(mode==='dev'?5478:5275)+'/'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const errors=[]
try{
  const fresh=async(mobile=false,raw=null)=>{
    const page=await browser.newPage({viewport:mobile?{width:405,height:720}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:2,acceptDownloads:true,serviceWorkers:'block'})
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12500)
    page.setDefaultNavigationTimeout(55000)
    await page.addInitScript(([key,raw])=>{
      if(raw&&!localStorage.getItem(key))localStorage.setItem(key,raw)
      Object.defineProperty(navigator,"share",{value:undefined})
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
  const raw=pack(advance(createWorld(77),15),{...defaults,offline:false,music:false,sfx:false})
  for(const branch of ['grant','trial']){
    const {page,ticks,tap,snap,state,start}=await fresh(true,raw)
    const dry=advance((await state()).w,.5),p=getPerson(dry,5)
    assert.equal(dry.prayer.personId,5)
    assert.equal(p.name,'가온')
    await tap('hear:5')
    if(branch==='grant')await snap('question')
    await tap('answer:'+branch+':5')
    const w=(await state()).w
    assert.equal(w.food,dry.food-(branch==='grant'?35:0))
    assert.equal(w.faith-dry.faith,branch==='grant'?10:35)
    assert.equal(w.time,dry.time)
    await ticks(6)
    console.log(branch,Math.floor(dry.food),Math.floor(w.food),Math.round(p.happiness),Math.round(getPerson(w,5).happiness),await page.locator('#witness .speech').innerText())
    await snap(branch)
    await tap('readLines')
    const row=page.locator('#lines .entry').filter({hasText:branch==='grant'?'같이 먹자':'남기고 싶었'}).last()
    await row.locator('[data-reader=card]').tap()
    const download=page.waitForEvent('download')
    await page.locator('[data-reader=save]').tap()
    await (await download).saveAs(out+branch+'-print.png')
    await page.locator('[data-reader=back]').tap()
    await page.locator('[data-reader=close]').tap()
    await tap('pause')
    const saved=(await state()).w
    await start(true)
    assert.deepEqual((await state()).w,saved)
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
