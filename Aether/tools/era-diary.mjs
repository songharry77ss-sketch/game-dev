// Real UI on a seeded island. No changes to villagers or their decisions.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createWorld,advance,getPerson} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const portable=process.argv.includes('portable')
const url=portable?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/'
const dir='studio/turns/farmer-'+(portable?'local':'web')+'/'
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const errors=[]
const save=createWorld(277)
try{
  for(const at of [117,122,357,737]){
    advance(save,at-save.time)
    const focus=at===117?getPerson(save,1):save.people.find(p=>p.job==='farmer'&&p.activity==='work'&&p.age>=16&&p.activityUntil>=save.time+7)
    assert.ok(focus)
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
    page.setDefaultNavigationTimeout(70000)
    page.setDefaultTimeout(14000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(([key,state])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,state)
      let now=1000,id=0
      const next=new Map()
      performance.now=()=>now
      requestAnimationFrame=f=>{next.set(++id,f);return id}
      cancelAnimationFrame=i=>next.delete(i)
      window.go=n=>{for(let i=0;i<n;i++){
        now+=125
        const jobs=[...next.values()]
        next.clear()
        jobs.forEach(f=>f(now))
      }}
    },[SAVE_KEY,pack(save,{...defaults,paused:true,offline:false,music:false,sfx:false})])
    const step=t=>page.evaluate(t=>go(t),t)
    const tap=a=>page.locator('[data-act="'+a+'"]:visible').first().tap()
    const nav=async a=>{await tap(a);await step(2)}
    const load=async()=>unpack(await readSlot(page)).w
    const ready=async()=>{await page.waitForTimeout(350);await step(4)}
    const observe=async()=>{await nav('people');await nav('person:'+focus.id);await nav('witness:'+focus.id)}
    const watch=async(to,part)=>{
      const t=(await load()).time
      await tap('pause');await step(Math.round((to-t)*8));await nav('pause')
      assert.equal((await load()).time,to)
      await page.waitForTimeout(100)
      await page.screenshot({path:dir+at+'-'+part+'.png'})
      const words=(await page.locator('#witness .speech').innerText()).replaceAll('\n',' ')
      console.log(to,words)
      return words
    }
    await page.goto(url);await ready();await observe()
    if(at===117){
      await watch(121.75,'before')
      assert.match(await watch(123.5,'woods'),/빈 가지만/)
      assert.match(await watch(126.5,'answer'),/비탈/)
      assert.match(await watch(128.75,'promise'),/밭에서 길러/)
      const w=await load()
      assert.equal(w.era,1)
      await page.reload();await ready();await observe()
      assert.deepEqual(await load(),w)
      await watch(131.5,'sow')
      assert.equal(getPerson(await load(),1).activity,'sow')
      await watch(139,'field')
      await watch(142.25,'sprout')
      assert.equal((await load()).homes[0].plot.farmerId,1)
    }else{
      const end=focus.activityUntil
      const moment=at+Math.floor((end-at)*.7)
      const words=await watch(moment,'a')
      assert.match(words,at===122?/씨앗을 뿌리는/:at===357?/수확하는/:/밭을 돌보는/)
      await watch(moment+.5,'b')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
