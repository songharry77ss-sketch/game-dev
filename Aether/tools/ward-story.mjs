// Recreate the original #277 choice with real controls in a temporary context.
import {chromium} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {createWorld,advance,getPerson} from '../src/sim.js'
import {SAVE_KEY,pack,unpack,defaults} from '../src/save.js'
const portable=process.argv.includes('portable'),dev=process.argv.includes('dev'),desktop=process.argv.includes('pc')
const root=portable?new URL('../에테르 섬.html',import.meta.url).href:dev?'http://127.0.0.1:5478/':'http://127.0.0.1:5275/'
const interrupt=process.argv.includes('interrupt')
const dir='studio/turns/ward-'+(dev?'dev':portable?'local':'web')+(desktop?'-pc':'')+(interrupt?'-interrupt':'')
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
async function journey(){
  const page=await browser.newPage({viewport:desktop?{width:1390,height:840}:{width:390,height:844},
    hasTouch:!desktop,isMobile:!desktop,acceptDownloads:true,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.setDefaultTimeout(8500)
  page.setDefaultNavigationTimeout(75000)
  const initial=pack(advance(createWorld(277),17),{...defaults,offline:false,paused:true,music:false,sfx:false})
  await page.addInitScript(([key,data])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,data)
    let t=1000,id=0
    const jobs=new Map()
    performance.now=()=>t
    requestAnimationFrame=f=>{jobs.set(++id,f);return id}
    cancelAnimationFrame=i=>jobs.delete(i)
    window.advanceFrames=n=>{
      for(let i=0;i<n;i++){
        t+=125
        const pending=[...jobs.values()]
        jobs.clear()
        for(const job of pending)job(t)
      }
    }
    Object.defineProperty(navigator,'share',{value:undefined})
  },[SAVE_KEY,initial])
  const step=n=>page.evaluate(n=>advanceFrames(n),n)
  const tap=async el=>{if(desktop)await el.click();else await el.tap()}
  const hit=k=>tap(page.locator('[data-act="'+k+'"]:visible').last())
  const nav=async k=>{await hit(k);await step(2)}
  const reader=k=>page.locator('#lines [data-reader="'+k+'"]').first()
  const save=async()=>unpack(await readSlot(page)).w
  const words=()=>page.locator('#witness .speech').innerText()
  const snap=async n=>{await page.waitForTimeout(110);await page.screenshot({path:join(dir,n+'.png')})}
  const ready=async()=>{await page.evaluate(()=>document.fonts.ready.then(()=>null));await page.waitForTimeout(460);await step(5)}
  const view=async()=>{await nav('people');await nav('person:10');await nav('witness:10')}
  const go=async (target,name,match)=>{
    const before=(await save()).time
    await hit('pause');await step(Math.round((target-before)*8));await hit('pause');await step(2)
    const w=await save()
    assert.equal(w.time,target)
    const text=await words()
    console.log(target,text.replaceAll('\n',' '))
    if(name)await snap(name)
    if(match)assert.match(text,match)
  }
  await page.goto(root);await ready()
  await view();await nav('foresight');await nav('enact:bolt:10');await step(4)
  assert.equal(getPerson(await save(),10).admittedUntil,49)
  await go(22,'22',/단우 얼굴을 얼른 보고 싶어/)
  if(interrupt){
    await nav('depart');await nav('people');await nav('person:13');await nav('daily:13')
    await nav('doLife:13:rest')
    assert.equal(getPerson(await save(),13).activity,'rest')
    await view()
    await go(24.625,'24')
    assert.doesNotMatch(await words(),/단우/)
    await go(36)
    await nav('depart');await nav('eras');await nav('lead:0:6');await nav('research:0')
    await go(40.5,'40',/아린[\s\S]*물도/)
    await go(49.5,'49',/바깥 공기다/)
    const news=page.locator('#witness .sceneNews')
    assert.match(await news.innerText(),/미르 퇴원/)
    assert.ok(await news.locator('button').isHidden())
    const after=await save()
    assert.ok(!after.bonds.some(row=>row[1]===1&&row[2]===13&&row[3]===10))
    assert.ok(!getPerson(after,10).history.some(h=>h.text.includes('손을 잡아')))
    await page.reload();await ready();await view()
    assert.deepEqual(await save(),after)
    assert.match(await words(),/바깥 공기다/)
    assert.deepEqual(errors,[])
    console.log('Cancelled at 22s, healer only, no invented arrival or visitor link after restore')
    return
  }
  await go(24.625,'24',/단우[\s\S]*많이 아파/)
  await go(27.5,'27',/미르[\s\S]*옆에 있어 줄래/)
  const reply=await page.locator('#witness .words').innerText()
  await go(29.5,'29',/미르[\s\S]*옆에 있어 줄래/)
  assert.equal(await page.locator('#witness .words').innerText(),reply)
  await go(36)
  await nav('depart');await nav('eras');await nav('lead:0:6');await nav('research:0')
  await go(40.5,'40',/아린[\s\S]*물도/)
  await go(42.5,'42',/미르[\s\S]*고마워/)
  await go(44.5,'44',/단우[\s\S]*마음이 놓이네/)
  await go(49.5,'49',/미르[\s\S]*단우 얼굴 한 번 더/)
  const before=await save()
  const news=page.locator('#witness .sceneNews')
  assert.match(await news.innerText(),/미르 퇴원[\s\S]*건강 100[\s\S]*단우 보기/)
  await nav('readLines')
  const list=page.locator('#lines ol')
  await snap('diary')
  assert.equal(await list.locator('.news').filter({hasText:'미르 퇴원'}).count(),1)
  for(const [id,name,phrase] of [['1','아린','물도'],['2','미르','고마워'],['3','단우','마음이 놓이네'],['4','미르','단우 얼굴 한 번 더']]){
    const row=list.locator('.entry').filter({hasText:phrase})
    assert.equal(await row.count(),1)
    assert.match(await row.locator('[data-reader=follow]').innerText(),new RegExp(name))
    await tap(row.locator('[data-reader=card]'))
    const canvas=page.locator('#lines canvas')
    const alt=await canvas.getAttribute('aria-label')
    assert.ok(alt.includes(name)&&alt.includes(phrase))
    const png=await canvas.evaluate(c=>c.toDataURL().split(',')[1])
    const dl=page.waitForEvent('download')
    await tap(reader('save'))
    const path=join(dir,id+'-'+name+'.png')
    await (await dl).saveAs(path)
    assert.ok(readFileSync(path).equals(Buffer.from(png,'base64')))
    await tap(reader('back'))
    console.log(id,alt)
  }
  await tap(reader('close'));await step(2)
  await nav('pair:13:10')
  assert.equal(await page.locator('.fateGate').getAttribute('data-target'),'13')
  await nav('neighbor:1')
  assert.equal(await page.locator('.fateGate').getAttribute('data-target'),'10')
  assert.deepEqual(await save(),before)
  await page.reload();await ready();await view()
  assert.deepEqual(await save(),before)
  assert.match(await words(),/단우 얼굴 한 번 더/)
  assert.ok(await news.isHidden())
  await go(52.125,'52')
  assert.doesNotMatch(await words(),/단우 얼굴 한 번 더/)
  assert.deepEqual(errors,[])
  console.log('Ward play, four cards, return link and restore OK')
}
try{await journey()}finally{await browser.close()}
