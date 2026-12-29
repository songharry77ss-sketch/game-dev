import {readSlot} from './read-slot.mjs'
import {chromium} from 'playwright'
import {existsSync, mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
const out=join(tmpdir(),'aether-pc')
mkdirSync(out,{recursive:true})
const page=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,400))})
page.setDefaultTimeout(8500)
const at=id=>page.locator('[data-act="'+id+'"]').first()
const click=id=>at(id).click()
const snap=async id=>{await page.waitForTimeout(250);await page.screenshot({path:join(out,id+'.png')})}
const saved=async()=>JSON.parse(await readSlot(page))
const pick=(name,val)=>page.locator('[data-edit="'+name+'"]').selectOption(val)
try{
  await page.goto(url);await click('pause')
  await page.keyboard.press('h')
  assert.equal(await page.locator('.dock').isVisible(),false)
  await page.locator('.exitTour').click()
  await click('tool:life');await click('design')
  await page.locator('[name=name]').fill('별사탕')
  await page.locator('[name=age]').selectOption('0')
  await page.locator('[name=trait]').selectOption('devout')
  await snap('design')
  await page.locator('#blueprint button').click()
  await page.mouse.click(730,432)
  assert.equal((await saved()).w.people.at(-1).name,'별사탕')
  assert.equal((await saved()).w.people.at(-1).age,0)
  await click('people');await click('person:21')
  await pick('condition','winter');await pick('thenJob','scholar')
  assert(await page.locator('[data-edit=fertile]').isHidden())
  await click('close');await click('people');await click('person:1')
  await pick('fertile','no')
  await click('close');await click('laws')
  await click('law:birth:encourage');await click('close')
  await click('civ');await click('build:house')
  await snap('construction');await click('center')
  let w=(await saved()).w
  assert.equal(w.upgrades.house,1)
  assert.equal(w.laws.birth,'encourage')
  assert.equal(w.people.at(-1).thenJob,'scholar')
  assert.equal(w.people.find(p=>p.id===1).fertile,false)
  await page.reload()
  assert.equal(await page.locator('#n-people').textContent(),'21')
  await click('speed:5')
  await page.waitForSelector('.hasPrayer')
  await click('pause')
  await click('people');await page.locator('.member').first().click()
  await snap('prayer')
  await page.locator('[data-act^="answer:grant"]').click()
  assert.equal((await saved()).w.answers,1)
  if(await page.locator('#witness').isVisible())await click('depart')
  await click('center');await click('tool:fire')
  await page.mouse.click(655,450)
  assert.ok((await saved()).w.wood<w.wood+20)
  await click('tool:meteor')
  await page.mouse.click(667,426);await snap('meteor')
  await click('settings');await click('toggle:music')
  await click('toggle:names');await click('close')
  await snap('names')
  await click('zoomOut');await page.locator('#overview').click()
  await click('center')
  await page.addInitScript(()=>{
    const key='aether.island.v2',p=JSON.parse(localStorage.getItem(key))
    p.at-=8*60*60*1000;p.prefs.paused=false
    localStorage.setItem(key,JSON.stringify(p))
  })
  await page.reload();await page.waitForSelector('#dialogTitle',{timeout:30000})
  assert.equal(await page.locator('#dialogTitle').textContent(),'다시 만난 세계')
  await snap('offline')
  await click('close')
  await click('settings');await click('toggle:names');await click('close')
  await click('speed:1')
  for(const id of ['house','farm','temple','library','clinic']){
    await click('civ');await click('build:'+id)
  }
  await click('center');await page.waitForTimeout(1900)
  await snap('late')
  const s=await saved()
  assert.ok(s.w.time>28800)
  assert.deepEqual(errors,[])
  console.log('Desktop OK.',s.w.people.length,'residents, era',s.w.era,'screenshots in',out)
} finally {
  if(errors.length)console.error(errors)
  await browser.close()
}
