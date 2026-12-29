// Use disposable storage. Test installation, not the user's real profile.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'
const base=process.argv[2]||'http://127.0.0.1:5275/'
const wifi=process.argv[3]
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const out='studio/observe/offline-'
mkdirSync('studio/observe',{recursive:true})
try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  let page=await context.newPage()
  const bind=()=>{
    page.setDefaultTimeout(22000)
    page.on('pageerror',e=>{console.log(e.message.slice(0,130));errors.push(e.message)})
  }
  const errors=[]
  bind()
  const button=id=>page.locator('[data-act="'+id+'"]').first()
  const tap=id=>button(id).tap()
  const mode=()=>page.locator('#appMode')
  const shot=async name=>{
    await page.waitForTimeout(180)
    await page.screenshot({path:out+name+'.png'})
  }
  const ready=async()=>{
    await page.waitForFunction(()=>document.getElementById('appMode')?.innerText.includes('모두 보관했습니다'))
    await mode().scrollIntoViewIfNeeded()
  }
  await page.goto(base)
  await tap('pause')
  const info=await page.evaluate(async()=>{
    const url=document.querySelector('link[rel=manifest]').href
    const response=await fetch(url)
    const manifest=await response.json()
    const icons=await Promise.all(manifest.icons.map(async item=>{
      const i=new Image()
      i.src=new URL(item.src,url)
      await i.decode()
      return [item.sizes,i.naturalWidth+'x'+i.naturalHeight]
    }))
    return {icons,release:document.querySelector('meta[name=aether-release]').content,
      type:response.headers.get('content-type'),manifest,
      registered:!!(await navigator.serviceWorker.getRegistration()),cache:await caches.keys()}
  })
  assert.ok(!info.registered)
  assert.deepEqual(info.cache,[])
  assert.match(info.type,/manifest\+json/)
  assert.ok(info.icons.length>=3&&info.icons.every(([w,v])=>w===v))
  assert.equal(info.manifest.display,'standalone')
  await tap('settings')
  await page.fill('#worldName','어진 불씨')
  await page.locator('#worldName').blur()
  await button('offlineInstall').scrollIntoViewIfNeeded()
  await shot('before')
  await tap('offlineInstall')
  await ready();await shot('ready')
  const saved=await readSlot(page)
  const inventory=await page.evaluate(async()=>{
    const names=await caches.keys()
    const cache=await caches.open(names.find(n=>n.startsWith('aether-shell:')))
    return (await cache.keys()).map(r=>new URL(r.url).pathname)
  })
  assert.equal(inventory.filter(n=>/\.mp3$/.test(n)).length,4)
  assert.equal(inventory.filter(n=>/\.woff2$/.test(n)).length,2)
  assert.equal(inventory.filter(n=>/epoch\d\.webp|valley\.webp/.test(n)).length,10)
  assert.equal(inventory.filter(n=>/(cottages|relics)\.webp/.test(n)).length,2)
  assert.ok(inventory.every(n=>!/join|json$|\.map$/.test(n)))
  assert.ok(inventory.some(n=>n.endsWith('Galmuri-LICENSE.txt')))
  await page.close()
  await context.setOffline(true)
  page=await context.newPage()
  bind()
  const response=await page.goto(base+'?return=yes')
  assert.ok(response.fromServiceWorker())
  await tap('settings')
  assert.equal(await page.locator('#worldName').inputValue(),'어진 불씨')
  await ready();await shot('restart')
  await tap('close')
  assert.deepEqual(unpack(await readSlot(page)).w,unpack(saved).w)
  await tap('eras');await tap('preview:9')
  await page.waitForSelector('#demoName')
  assert.match(await page.locator('#demoName').innerText(),/미래/)
  await shot('future')
  await tap('leavePreview')
  await page.goto(base+'index.html#mir')
  await page.locator('[data-mir=skip]').first().tap()
  await page.locator('[data-mir=care]').tap()
  await page.locator('[data-mir=skip]').tap()
  await page.locator('[data-mir=next]').tap()
  await page.waitForSelector('[data-scene=mir-pair]')
  await page.locator('[data-mir=next]').tap()
  await page.waitForSelector('[data-scene=mir-end]')
  await shot('mir')
  assert.match(await page.locator('#roads').innerText(),/다솜/)
  await page.locator('[data-road=leave]').first().tap()
  assert.deepEqual(unpack(await readSlot(page)).w,unpack(saved).w)
  await tap('speed:5');await page.waitForTimeout(650);await tap('pause')
  assert.ok(unpack(await readSlot(page)).w.time>unpack(saved).w.time)
  console.log('Opt-in install, offline fresh tab, query + index, ten eras, story, save resume passed',info.release,inventory.length)
  if(wifi){
    await context.setOffline(false)
    await page.goto(wifi)
    await tap('settings')
    await mode().scrollIntoViewIfNeeded()
    await shot('lan')
    assert.match(await mode().innerText(),/연결이 끊기면/)
    assert.equal(await button('offlineInstall').count(),0)
    const link=page.locator('#appMode a[download]')
    const [download]=await Promise.all([page.waitForEvent('download'),link.tap()])
    assert.equal(download.suggestedFilename(),'에테르 섬.html')
    const {readFileSync}=await import('node:fs')
    assert.ok(readFileSync(await download.path()).equals(readFileSync('에테르 섬.html')))
    console.log('Wi-Fi HTTP fallback verified')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
