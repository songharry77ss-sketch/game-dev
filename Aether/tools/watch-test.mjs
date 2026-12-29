import {readSlot} from './read-slot.mjs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {SAVE_KEY} from '../src/save.js'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const server=process.argv[2]?null:await createServer({server:{host:'127.0.0.1',port:5395,watch:null,hmr:false},logLevel:'error'})
if(server)await server.listen()
const b=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||server.resolvedUrls.local[0]
const out='studio/observe/'
mkdirSync(out,{recursive:true})
try{
  const errors=[]
  const page=await b.newPage({viewport:{width:1440,height:900},hasTouch:true})
  page.on('pageerror',e=>{errors.push(String(e).slice(0,150));console.log('Error',e.stack?.slice(0,550)||errors.at(-1))})
  await page.addInitScript(()=>{
    const q=[]
    let now=900
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.step=dt=>{
      now+=dt*1000
      const jobs=q.splice(0)
      for(const f of jobs)f(now)
    }
  })
  await page.goto(url,{timeout:75000})
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(380)
  const step=secs=>page.evaluate(dt=>{let left=dt;while(left>.001){const d=Math.min(.125,left);window.step(d);left-=d}},secs)
  const snap=async n=>{await page.waitForTimeout(90);await page.screenshot({path:out+n+'.png',timeout:35000})}
  const hit=act=>page.evaluate(id=>{const el=document.querySelector('[data-act="'+id+'"]');if(!el)throw Error('No action '+id);el.click()},act)
  const resize=async(w,h)=>{await page.setViewportSize({width:w,height:h});await page.waitForTimeout(80);await page.evaluate(()=>dispatchEvent(new Event('resize')));await step(.48)}
  const words=()=>page.locator('.words').textContent()
  const state=async()=>JSON.parse(await readSlot(page)).w
  await step(8.375)
  await snap('square')
  await hit('witness')
  await step(.375)
  await snap('first')
  assert.match(await words(),/./)
  const first=await words()
  console.log('Speaker A',first)
  await step(2.75)
  await snap('reply')
  assert.notEqual(await words(),first)
  console.log('Speaker B',await words())
  await hit('pause');await step(.125)
  const w=await state()
  assert.ok(w.talk)
  const who=w.talk.b
  assert.equal(await page.locator('.speech').getAttribute('data-act'),'daily:'+who)
  await resize(390,844);await snap('phone')
  await hit('foresight')
  assert.ok(await page.locator('#fates').isVisible())
  assert.ok(await page.locator('#fates canvas').evaluateAll(list=>list.length===2&&list.every(c=>
    c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((b,i)=>i%4===3&&b>0))))
  await snap('fate')
  await step(1.5)
  assert.deepEqual(await state(),w)
  await hit('dismissFates')
  await resize(568,320);await snap('wide')
  await hit('foresight');await snap('wide-fate');await page.keyboard.press('Escape')
  assert.ok(await page.locator('#fates').isHidden())
  await resize(320,568);await snap('small')
  await resize(390,844)
  await page.evaluate(()=>document.querySelector('.speech').click())
  await page.waitForTimeout(230)
  await snap('mind')
  assert.ok((await page.locator('.dialogue li').count())>=2)
  await hit('close')
  await hit('pause')
  await step(3.5);await snap('thanks')
  await step(3);await snap('decision')
  console.log('Decision',await words())
  await hit('foresight');await snap('friends')
  await hit('dismissFates')
  await step(6);await snap('next')
  assert.ok(await page.locator('#witness').isVisible())
  await hit('neighbor:1');await step(.25)
  assert.equal(await page.locator('[data-act=autoview]').getAttribute('aria-pressed'),'false')
  await hit('depart');await step(.125)
  await hit('people');await hit('person:1');await hit('witness:1');await step(.25)
  await snap('solo')
  await page.keyboard.press('Escape');await step(.125)
  assert.ok(await page.locator('#witness').isHidden())
  await resize(1440,900)
  for(let n=0;n<20;n++)await hit('zoomIn')
  await step(.3);await snap('full')
  await hit('center')
  await page.keyboard.press('c');await step(.125)
  assert.ok(await page.locator('#witness').isVisible())
  await hit('depart');await step(.125)
  await page.keyboard.press('h');await step(.125)
  assert.ok(!await page.locator('.watchStory').isVisible())
  await page.keyboard.press('h');await step(.125)
  await hit('people');await hit('person:10');await hit('witness:10');await step(.25);await hit('foresight')
  await hit('enact:bolt:10');await step(.75)
  const hitWorld=await state()
  assert.ok(hitWorld.people.find(p=>p.id===10)?.admittedUntil>hitWorld.time)
  await step(7);await snap('hospital')
  assert.deepEqual(errors,[])
  console.log('Observation passed')
}finally{await b.close();await server?.close()}
