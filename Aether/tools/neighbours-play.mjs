// Save a self-contained development journal in studio only. Revisit both
// households through the tracker; do not seed a field, shortcut an order or
// synthesize a harvest. A new browser context owns the single test save.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {advance,createWorld} from '../src/sim.js'
import {pack,unpack,defaults,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const world=advance(createWorld(228),1950)
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const before=process.argv.includes('--baseline')
const desktop=process.argv.includes('--pc')
const address=process.argv.find(v=>v.startsWith('http://127.0.0.1:'))||(process.argv.includes('portable')?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5275/')
const folder='studio/turns/split-'+(before?'old-':'')+(desktop?'pc/':'mobile/')
mkdirSync(folder,{recursive:true})
try{
  const page=await browser.newPage(desktop?{viewport:{width:1366,height:768}}:{viewport:{width:432,height:768},deviceScaleFactor:2.5,isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(9000)
  const raw=pack(world,{...defaults,paused:true,music:false,sfx:false,offline:false})
  await page.addInitScript(([key,save])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,save)
    const q=[]
    let t=1000
    performance.now=()=>t
    window.requestAnimationFrame=f=>q.push(f)
    window.step=n=>{for(let i=0;i<n;i++){t+=125;q.splice(0).forEach(f=>f(t))}}
  },[SAVE_KEY,raw])
  const tick=async n=>page.evaluate(n=>window.step(n),n)
  const press=async button=>desktop?button.click():button.tap()
  const tap=async id=>{await press(page.locator('[data-act="'+id+'"]:visible').last());await tick(2)}
  const shot=async name=>{
    await page.waitForTimeout(350);await tick(2)
    await page.screenshot({path:folder+name+'.png',animations:'disabled'})
  }
  const tracker=page.locator('#tracker .fieldWatch')
  const neighbour=async id=>{await press(page.locator('.homeChoices [data-act="home:'+id+'"]'));await tick(2)}
  const order=async(id,task)=>{
    const button=page.locator('#household .plantOrder')
    const command=await button.getAttribute('data-act')
    assert(command.endsWith(':'+id+':'+task),command)
    console.log(command,await button.innerText())
    await press(button);await tick(2)
  }
  await page.goto(address,{timeout:60000})
  await tick(4)
  for(const id of ['people','person:29','home:15','plot:15','home:15'])await tap(id)
  await shot('1-연우')
  await neighbour(3)
  await shot('2-가온')
  await order(3,'sow')
  await press(tracker);await tick(2);await neighbour(15)
  await order(15,'tend')
  await tap('pause')
  await tick(8*5-2)
  await shot('밭에서')
  console.log('At five seconds',await tracker.innerText())
  await tick(8*7-2)
  await tap('pause')
  const result=unpack(await readSlot(page))
  assert.equal(result.w.time,1962)
  const plots=w=>[w.homes[2].plot,w.homes[14].plot]
  console.log('After 12 seconds',plots(result.w))
  await shot('연우네')
  await press(tracker);await tick(2)
  await shot('3-두집')
  await neighbour(3);await tap('plot:3');await shot('가온네')
  await page.reload({timeout:60000});await tick(4)
  const saved=unpack(await readSlot(page))
  assert.deepEqual(plots(saved.w),plots(result.w))
  assert.equal(saved.w.homes[2].plot.farmerId,5)
  assert.equal(saved.w.homes[14].plot.farmerId,29)
  assert(saved.w.homes[14].plot.progress>world.homes[14].plot.progress)
  assert.deepEqual(errors,[])
  console.log('Two orders and reload passed')
}finally{await browser.close()}
