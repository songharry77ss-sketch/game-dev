import {readSlot} from './read-slot.mjs'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import * as simulation from '../src/sim.js'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
const {createWorld,advance,getPerson,lifeView,cast}=simulation
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const source=process.argv[2],baseline=process.argv.includes('baseline')
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5457,watch:{ignored:["**/studio/**","**/publish**/**"]},hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
const out='studio/observe/'
mkdirSync(out,{recursive:true})
const w=createWorld(277)
advance(w,17);cast(w,'bolt',10);advance(w,282)
const id=23
assert.equal(getPerson(w,id).name,'다솜')
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(50000)
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))})
  const frozen=()=>pack(w,{...defaults,music:false,sfx:false,paused:true,offline:false})
  await page.addInitScript(([key,data])=>{
    if(location.protocol==='about:')return
    if(sessionStorage.fixture){localStorage.setItem(key,sessionStorage.fixture);sessionStorage.removeItem('fixture')}
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.001){
      const d=Math.min(.18,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,frozen()])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const store=async()=>unpack(await readSlot(page)).w
  const snap=async name=>{await page.waitForTimeout(300);await page.screenshot({path:out+(baseline?'old-':'')+name+'.png'})}
  const hit=act=>page.evaluate(a=>{
    const el=document.querySelector('[data-act="'+a+'"]')
    if(!el)throw Error('Missing '+a)
    el.click()
  },act)

  await page.goto(url,{timeout:75000})
  await tick(.55);await snap('entrance')
  const root=page.locator('#roads')
  const phase=()=>root.getAttribute('data-scene')
  const button=async key=>{await page.locator('#roads [data-road="'+key+'"]').first().click();await tick(.3)}
  const show=async name=>{
    await snap('paths-'+name)
    console.log(name,(await root.innerText()).replaceAll('\n',' / ').slice(0,180))
    assert.ok(await root.evaluate(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1))
  }
  const enter=async()=>{await page.locator('.storyLinks button').click();await page.locator('.pathGate').click();await tick(.3);await page.waitForTimeout(320);await tick(.2)}
  const saved=await store()
  await enter();await show('first')
  assert.equal(await phase(),'choice')
  await button('watch');await tick(1.3);await show('watch')
  await tick(3.4);await show('lesson')
  assert.equal(await phase(),'news')
  await button('grow');await tick(.45);await show('artisan')
  assert.match(await root.innerText(),/주조 장인/)
  await button('other');await tick(4.2);await show('song')
  await tick(8.1);await show('listeners')
  assert.match(await root.innerText(),/5명/)
  await button('grow');await tick(.4);await show('both')
  assert.match(await root.innerText(),/농부/)
  assert.match(await root.innerText(),/주조 장인/)
  await button('again')
  await page.setViewportSize({width:760,height:360});await tick(.25);await show('landscape')
  await page.keyboard.press('Escape');await tick(.15)
  assert.ok(await root.isHidden())
  await page.setViewportSize({width:1300,height:790})
  await tick(.33);await snap('entrance-wide')
  await enter();await show('desktop')
  await button('sing');await button('skip');await button('grow');await tick(.2)
  assert.match(await root.innerText(),/농부/)
  await button('leave')
  await page.reload({timeout:75000});await tick(.65)
  assert.deepEqual(await store(),saved)
  await hit('pause');await tick(2);await hit('pause');await tick(.2)
  assert.ok((await store()).time>=saved.time+1)
  await page.goto('about:blank')
  await page.goto(url.split('#')[0]+'#eunwoo',{timeout:75000})
  await tick(.3)
  assert.ok(await root.isVisible())
  await button('leave')
  assert.ok(await root.isHidden())
  console.log('Both timelines, mobile and desktop, reload and resume OK')
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
