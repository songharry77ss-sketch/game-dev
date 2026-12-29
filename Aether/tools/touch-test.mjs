// Exercise the self-contained HTML in an isolated, touch-enabled browser.
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const chrome = process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser = await chromium.launch(existsSync(chrome) ? { executablePath:chrome } : {})
const url = process.argv[2] || new URL('../에테르 섬.html', import.meta.url).href
const out = join(tmpdir(),'aether-touch')
mkdirSync(out,{recursive:true})
console.log(out)
const errors = []
const context = await browser.newContext({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:1})
const page = await context.newPage()
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8000)
const el = id => page.locator('[data-act="'+id+'"]').first()
const tap = async id => el(id).tap()
const snap = async name => page.screenshot({path:join(out,name+'.png')})
const settle = () => page.waitForTimeout(190)
const audit = async label => {
  const issues = await page.evaluate(() => {
    const problems = []
    const open = !document.querySelector('#layer').hidden
    const root = document.querySelector(open ? '#layer' : '#hud')
    const checks = open ? '.panel,.content,.actions,.row,.segments' : '.realm,.stocks,.clock,.rail,.feed,.view,.dock,#tip,#status,#evolution'
    const boxes = [...root.querySelectorAll(checks)].filter(el=>el.getClientRects().length)
    for(const [i,el] of boxes.entries()){
      const key = el.id || el.className
      const a = el.getBoundingClientRect()
      if(el.scrollWidth-el.clientWidth > 2) problems.push([key,'content overflow',el.scrollWidth-el.clientWidth])
      if(a.left<-.1 || a.right>innerWidth+.1 || !open && (a.top<0 || a.bottom>innerHeight+.1)) problems.push([key,'offscreen'])
      if(open) continue
      for(const other of boxes.slice(i+1)){
        const b = other.getBoundingClientRect()
        const dx = Math.min(a.right,b.right)-Math.max(a.left,b.left)
        const dy = Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
        if(dx>1 && dy>1) problems.push([key,other.id||other.className,'overlap',Math.round(dx),Math.round(dy)])
      }
    }
    if(!open) for(const b of root.querySelectorAll('button')){
      if(!b.getClientRects().length) continue
      const {x,y,width,height}=b.getBoundingClientRect()
      if(!b.contains(document.elementFromPoint(x+width/2,y+height/2))) problems.push([b.dataset.act,'blocked center'])
    }
    return problems
  })
  if(issues.length)console.log(label,JSON.stringify(issues))
}

try {
  await page.goto(url)
  await page.waitForSelector('#n-people')
  await page.evaluate(()=>document.fonts.ready)
  await tap('pause')
  for(const [width,height] of process.env.SKIP_LAYOUT?[]:[[320,568],[375,667],[390,844],[568,320],[667,375],[844,390],[768,1024],[896,574],[360,702],[414,896]]){
    await page.setViewportSize({width,height})
    const key=width+'x'+height
    await settle()
    await audit(key)
    await snap(key)
    await tap('tool:life')
    await audit(key+' +life')
    await snap(key+'-life')
    await tap('tool:observe')
    if(width===320 || width===568 || width===390){
      for(const part of ['people','person:1','civ','laws','settings']){
        await tap(part)
        await settle()
        await audit(key+' '+part)
        await snap(key+'-'+part.replace(':',''))
        if(part!=='people') await tap('close')
      }
    }
  }
  if(!process.env.SKIP_LAYOUT) console.log('layout pass complete')
  await page.setViewportSize({width:390,height:844})
  await settle()
  await tap('tool:life')
  await tap('design')
  await page.locator('#blueprint [name=name]').fill('새봄')
  await page.locator('#blueprint [name=age]').selectOption('0')
  await page.locator('#blueprint [name=job]').selectOption('healer')
  await page.locator('#blueprint [type=submit]').tap()
  await page.touchscreen.tap(195,422)
  assert.equal(await page.locator('#n-people').textContent(),'21')
  await tap('people')
  await page.locator('#search').fill('새봄')
  assert.match(await page.locator('.member:visible').innerText(),/0세/)
  await page.locator('.member:visible').tap()
  assert.equal(await page.locator('[data-edit=job]').inputValue(),'healer')
  await tap('back')
  await page.locator('#search').fill('하람')
  assert.equal(await page.locator('.member:visible').count(),1)
  await tap('person:1')
  await page.locator('[data-edit=job]').selectOption('priest')
  assert.equal(await page.locator('[data-edit=job]').inputValue(),'priest')
  await tap('direct:bless:1')
  assert.equal(await page.locator('#layer').isVisible(),false)
  await tap('people')
  await tap('person:1')
  assert.equal(await page.locator('#pStatus').textContent(),'축복받음')
  await tap('follow:1')
  await settle()
  const client = await context.newCDPSession(page)
  const touch = (type,...points) => client.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  await touch('touchStart',[195,435])
  await page.waitForTimeout(440)
  assert.ok(await page.locator('#world.holding').count())
  await touch('touchMove',[127,460])
  await touch('touchEnd')
  await tap('people')
  await tap('person:1')
  assert.equal(await page.locator('#vital1').textContent(),'96')
  await tap('close')
  await tap('center')
  await settle()
  await snap('prePinch')
  await touch('touchStart',[145,422],[245,422])
  await touch('touchMove',[104,422],[286,422])
  await touch('touchMove',[60,422],[330,422])
  await touch('touchEnd')
  await settle()
  await snap('postPinch')
  await touch('touchStart',[180,400])
  for(let i=1;i<=7;i++){
    await touch('touchMove',[180+12*i,400+20*i])
    await page.waitForTimeout(26)
  }
  await page.waitForTimeout(100)
  await touch('touchEnd')
  await settle()
  await snap('postDrag')
  assert.equal(await page.locator('#layer').isVisible(),false)
  await tap('tool:rain')
  assert.equal(await el('tool:rain').getAttribute('aria-pressed'),'true')
  await page.touchscreen.tap(184,452)
  await settle()
  await snap('rain')
  assert.match(await page.locator('#status').textContent(),/단비/)
  await tap('speed:5')
  assert.equal(await el('speed:5').getAttribute('aria-pressed'),'true')
  console.log('touch interaction pass complete')
  // A single touch of a building must not also click the new dialog overlay.
  // Aim at the large foreground roof in both orientations, clear of the villagers on the path.
  for(const [width,height,x,y] of [[390,844,100,521],[844,390,349,263]]){
    const clean=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true})
    const p=await clean.newPage()
    await p.goto(url)
    await p.locator('[data-act=pause]').tap()
    await p.touchscreen.tap(x,y)
    await p.waitForTimeout(220)
    const title=await p.locator('#dialogTitle').allTextContents()
    if(title[0]!=='문명')errors.push('single tap '+width+'x'+height+' produced '+JSON.stringify(title))
    await clean.close()
  }
  assert.deepEqual(errors,[])
} finally {
  console.log('browser errors',errors)
  await context.close()
  await browser.close()
}
