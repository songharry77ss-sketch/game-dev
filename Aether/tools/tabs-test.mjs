// node tools/tabs-test.mjs [portable|http://127.0.0.1:5275/] [baseline]
// Both tabs share one disposable profile. Never inject a save or access a real profile.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {SAVE_KEY,unpack} from '../src/save.js'

const source=process.argv[2], baseline=process.argv.includes('baseline')
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser,server
try{
  if(!source){
    server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5482,strictPort:true,
      hmr:false,watch:{ignored:['**/studio/**','**/publish**/**']}}})
    await server.listen()
  }
  const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const context=await browser.newContext({viewport:{width:1360,height:840},hasTouch:true,acceptDownloads:true})
  context.setDefaultTimeout(15000)
  context.setDefaultNavigationTimeout(75000)
  const errors=[]
  async function openTab(mobile=false){
    const page=await context.newPage()
    page.on('pageerror',error=>errors.push(error.message))
    if(mobile)await page.setViewportSize({width:390,height:844})
    const button=id=>page.locator('[data-act="'+id+'"]').first()
    const press=id=>mobile?button(id).tap():button(id).click()
    const field=page.locator('#worldName')
    const raw=()=>page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)
    // Web Locks commits after the input change event has returned.
    const saved=async name=>{
      await page.waitForFunction(([key,name])=>{
        const value=localStorage.getItem(key)
        return value && JSON.parse(value).prefs.name===name
      },[SAVE_KEY,name],{timeout:3000})
      return raw()
    }
    const settings=async()=>{
      await page.bringToFront()
      if(!await field.isVisible())await press('settings')
      await field.waitFor({state:'visible'})
    }
    const rename=async name=>{
      await settings()
      await field.fill(name)
      await field.blur()
    }
    const verifyConflict=async()=>{
      await settings()
      if(!await button('reloadLatest').isVisible()){
        await press('close')
        await settings()
      }
      await button('reloadLatest').waitFor({state:'visible'})
    }
    const capture=async name=>{
      await mkdir('studio/observe',{recursive:true})
      await page.waitForTimeout(250)
      await page.screenshot({path:'studio/observe/slot-'+name+'.png'})
    }
    // Cross the real periodic save threshold while the simulation stays paused.
    let offset=0
    const autosave=async()=>{
      await page.bringToFront()
      await page.evaluate(async ms=>{
        const now=Date.now
        Date.now=()=>now()+ms
        try{
          const start=performance.now()
          do{await new Promise(resolve=>requestAnimationFrame(resolve))}while(performance.now()-start<150)
        }finally{Date.now=now}
      },offset+=9500)
    }
    const close=()=>Promise.all([page.waitForEvent('close'),page.close({runBeforeUnload:true})])
    await page.goto(url)
    await button('settings').waitFor({state:'visible'})
    return {page,button,press,field,raw,saved,settings,rename,verifyConflict,capture,autosave,close}
  }
  const A=await openTab()
  await A.press('pause')
  await A.rename('우리 섬')
  const first=await A.saved('우리 섬'), start=unpack(first)
  assert.equal(start.prefs.paused,true)
  assert.equal(start.prefs.name,'우리 섬')
  const B=await openTab(true)
  assert.equal(unpack(await B.raw()).prefs.name,'우리 섬')
  if(!baseline){
    assert.ok(await B.raw()===first,'Opening the second tab rewrote the paused island')
    await B.autosave()
    assert.ok(await A.raw()===first,'An idle tab claimed the save on a timer')
  }
  await A.rename('아침 섬')
  const newest=await A.saved('아침 섬'), latest=unpack(newest)
  assert.equal(latest.prefs.name,'아침 섬','The original tab lost write access just by opening B')
  assert.deepEqual(latest.w,start.w)
  await B.rename('별빛 섬')
  const shared=unpack(await A.raw())
  console.log('Paused at',shared.w.time,'A saved',latest.prefs.name,'B edited 별빛 섬, A now reads',shared.prefs.name)
  if(baseline){
    assert.equal(shared.prefs.name,'별빛 섬','Expected the pre-fix overwrite')
    console.log('Reproduced the stale-tab overwrite')
  }else{
    assert.ok(await A.raw()===newest,'A stale name edit overwrote the latest save')
    await B.verifyConflict()
    await B.button('reloadLatest').scrollIntoViewIfNeeded()
    await B.capture('conflict')
    await B.autosave()
    assert.ok(await A.raw()===newest,'A stale timer overwrote the latest save')
    const [download]=await Promise.all([B.page.waitForEvent('download'),B.press('export')])
    const local=unpack(await readFile(await download.path(),'utf8'))
    assert.equal(local.prefs.name,'별빛 섬','Export must preserve the unsaved local branch')
    assert.deepEqual(local.w,start.w)
    assert.ok(await A.raw()===newest,'Download changed the shared slot')

    const reloadLatest=async accept=>{
      const [type]=await Promise.all([
        B.page.waitForEvent('dialog').then(async dialog=>{
          if(accept)await dialog.accept()
          else await dialog.dismiss()
          return dialog.type()
        }),
        B.press('reloadLatest')
      ])
      assert.equal(type,'confirm')
    }
    await reloadLatest(false)
    assert.equal(await B.field.inputValue(),'별빛 섬')
    assert.ok(await A.raw()===newest,'Cancelling replacement changed the shared slot')
    await reloadLatest(true)
    await B.field.waitFor({state:'hidden'})
    await B.settings()
    assert.equal(await B.field.inputValue(),'아침 섬')
    assert.equal(await B.button('reloadLatest').isVisible(),false)
    await B.field.scrollIntoViewIfNeeded()
    await B.capture('reloaded')
    assert.deepEqual(unpack(await B.raw()).w,start.w)

    // The refreshed tab can now write. Close the owner first and stale A last.
    await B.rename('새벽 섬')
    const final=await B.saved('새벽 섬')
    assert.equal(unpack(final).prefs.name,'새벽 섬')
    await A.rename('오래된 섬')
    await A.verifyConflict()
    assert.ok(await B.raw()===final,'The roles did not reverse after reloadLatest')
    await B.close()
    await A.close()
    const reopened=await openTab()
    const saved=unpack(await reopened.raw())
    assert.deepEqual(saved.w,start.w)
    assert.equal(saved.prefs.paused,true)
    assert.equal(saved.prefs.name,'새벽 섬','Closing a stale tab overwrote the newer world')
    await reopened.settings()
    assert.equal(await reopened.field.inputValue(),'새벽 섬')
    console.log('Two-tab protection, local download, cancel, reload, role reversal and close/reopen passed')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server?.close()
}
