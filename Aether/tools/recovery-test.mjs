// Run with no arguments for isolated Vite, or pass "portable" or a base URL.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {SAVE_KEY,unpack} from '../src/save.js'

const source=process.argv[2]
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let server,browser
try {
  if(!source){
    server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5481,strictPort:true,
      hmr:false,watch:{ignored:['**/studio/**','**/publish**/**']}}})
    await server.listen()
  }
  const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    deviceScaleFactor:1,acceptDownloads:true})
  const page=await context.newPage()
  page.setDefaultTimeout(15000)
  page.setDefaultNavigationTimeout(75000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const action=id=>page.locator('[data-act="'+id+'"]').first()
  const tap=id=>action(id).tap()
  const ready=()=>action('settings').waitFor({state:'visible'})
  const raw=()=>page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)
  const download=async id=>{
    const [file]=await Promise.all([page.waitForEvent('download'),tap(id)])
    const buffer=await readFile(await file.path())
    return {name:file.suggestedFilename(),mimeType:'application/json',buffer}
  }
  const select=async file=>{
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap('import')])
    await picker.setFiles(file)
  }
  const confirmFile=async(file,accept)=>{
    const confirmation=page.waitForEvent('dialog').then(async dialog=>{
      const type=dialog.type()
      if(accept)await dialog.accept()
      else await dialog.dismiss()
      return type
    })
    await select(file)
    assert.equal(await confirmation,'confirm')
  }
  const inputCleared=()=>page.waitForFunction(()=>{
    const input=document.querySelector('#restore')
    return input && !input.value && !input.files.length
  })
  // Cross the eight-second wall-clock save boundary without stalling the test.
  // Let the game's own animation loop perform all writes.
  const autosaveTick=()=>page.evaluate(async()=>{
    const original=Date.now
    Date.now=()=>original()+9000
    for(let i=0;i<5;i++)await new Promise(resolve=>requestAnimationFrame(resolve))
  })

  // Export a real, recognizable paused world before corrupting this profile.
  await page.goto(url)
  await ready()
  await tap('pause')
  await tap('settings')
  await page.locator('#worldName').fill('복구 시험섬')
  await page.locator('#worldName').blur()
  const file=await download('export')
  const good=unpack(file.buffer.toString('utf8'))
  assert.equal(good.prefs.name,'복구 시험섬')
  assert.equal(good.prefs.paused,true)
  const broken=file.buffer.toString('utf8').trimEnd().slice(0,-1)
  assert.throws(()=>unpack(broken))
  const protectedAt=async stage=>assert.ok(await raw()===broken,'Original save overwritten during '+stage)

  // Inject once, after the healthy page's unload handler. A second injection
  // would conceal data loss during navigation or a later reload.
  await page.addInitScript(key=>{
    if(location.protocol==='about:')return
    const value=sessionStorage.getItem('damageOnce')
    if(value===null)return
    sessionStorage.removeItem('damageOnce')
    localStorage.setItem(key,value)
  },SAVE_KEY)
  await page.evaluate(value=>sessionStorage.setItem('damageOnce',value),broken)
  await page.reload()
  await ready()
  await protectedAt('startup')
  await autosaveTick()
  await protectedAt('periodic save')
  await tap('pause')
  await protectedAt('pause')
  await page.reload()
  await ready()
  await protectedAt('reload')
  await page.goto('about:blank')
  await page.goto(url)
  await ready()
  await protectedAt('navigation')

  await tap('settings')
  const rescue=await download('rescue')
  assert.ok(rescue.buffer.equals(Buffer.from(broken)),'Rescue must preserve every byte of the damaged file')
  await protectedAt('rescue download')
  await select({...file,buffer:rescue.buffer})
  await inputCleared()
  await protectedAt('invalid import')
  await confirmFile(file,false)
  await inputCleared()
  await protectedAt('cancel')
  await confirmFile(file,true)
  await page.waitForFunction(([key,old])=>localStorage.getItem(key)!==old,[SAVE_KEY,broken])
  const restored=unpack(await raw())
  assert.deepEqual(restored.w,good.w)
  assert.deepEqual(restored.prefs,good.prefs)
  await autosaveTick()
  await page.waitForFunction(([key,at])=>JSON.parse(localStorage.getItem(key)).at>at,[SAVE_KEY,restored.at])
  await page.reload()
  await ready()
  const reopened=unpack(await raw())
  assert.deepEqual(reopened.w,good.w)
  assert.deepEqual(reopened.prefs,good.prefs)
  await tap('settings')
  assert.equal(await action('rescue').isVisible(),false)
  assert.deepEqual(errors,[])
  console.log('Mobile recovery OK: protected on timer, pause, reload and exit. Exact rescue, reject, cancel, retry and autosave verified.')
} finally {
  await browser?.close()
  await server?.close()
}
