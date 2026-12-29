import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {plan} from './plan.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const here=fileURLToPath(new URL('./',import.meta.url))
const ms=90
const blocked=process.env.RACE_STORAGE==='blocked'
const press=process.env.RACE_PRESS==='1'

function webURL(input){
  assert.ok(input,'Pass the local host and port after --web')
  const url=new URL(input.includes('://')?input:'http://'+input)
  assert.ok(['http:','https:'].includes(url.protocol))
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Only loopback hosts are supported')
  return url.href
}

// Freeze between frames while the race dialog is open. Only the timestamp
// schedule changes. The renderer, traffic, inputs and game logic all run.
async function setClock(page){
  await page.evaluate(async()=>{
    const raf=window.requestAnimationFrame.bind(window)
    const pending=[]
    window.requestAnimationFrame=fn=>pending.push(fn)
    await new Promise(done=>raf(()=>raf(done)))
    let now=Math.ceil(performance.now())
    window.raceTestFrame=elapsed=>{
      now+=elapsed
      if(!pending.length)throw Error('Animation loop stopped')
      for(const callback of pending.splice(0))callback(now)
    }
    window.raceTestFrame(0)
  })
}
async function advance(page,n){
  return page.evaluate(({n,ms})=>{
    const text=id=>document.getElementById(id).textContent.trim()
    const passed=new Set()
    for(let i=0;i<n;i++){
      window.raceTestFrame(ms)
      const mark=/^(\d+)\s*\/\s*8/.exec(text('eventLabel'))
      if(mark)passed.add(+mark[1])
    }
    return {
      passed:[...passed],hud:text('eventLabel'),note:text('notification'),
      destination:text('waypoint'),onFoot:document.getElementById('gauge').hidden
    }
  },{n,ms})
}

async function exercise(page,expected){
  const key=page.keyboard
  const waitForGame=()=>page.waitForSelector('#loader',{state:'hidden'})
  const record=()=>page.locator('#record').textContent()
  async function start(){
    await page.locator('#startRace').focus()
    await key.press('Enter')
    assert.equal(await page.locator('#racePage').isVisible(),false)
  }
  await waitForGame()
  await key.press('Escape')
  await page.locator('#quality').selectOption('low')
  await key.press('Escape')
  await key.press('KeyT')
  await page.waitForSelector('#startRace')
  assert.match(await record(),/기록 없음/)
  await setClock(page)
  await start()

  let held=[],frame=0,last
  const seen=new Set()
  for(const [count,keys] of plan(ms)){
    for(const code of held)if(!keys.includes(code))await key.up(code)
    for(const code of keys)if(!held.includes(code))await key.down(code)
    held=keys
    // Short batches let Chrome service the compositor and Playwright.
    for(let left=count;left>0;){
      if(press&&frame===960){
        await key.press('Escape')
        await page.locator('#quality').selectOption('high')
        await key.press('Escape')
        // Opening the menu clears held controls. Release and re-press.
        await key.up('KeyW')
        await key.down('KeyW')
      }
      const batch=Math.min(12,left,press&&frame<960?960-frame:Infinity)
      last=await advance(page,batch)
      for(const n of last.passed)seen.add(n)
      frame+=batch
      left-=batch
    }
    console.log(frame,held.join('+'),last.hud,last.destination)
  }
  for(const code of held)await key.up(code)
  assert.deepEqual([...seen],[1,2,3,4,5,6,7,8])
  await page.waitForSelector('#raceFinish')
  const note=await page.innerText('#raceTime')
  assert.match(note,/최고 기록!/)
  assert.ok(note.includes(expected),note)
  assert.match(note,blocked?/이번 실행에만/:/저장했습니다/)
  const times=await page.locator('#raceSplits b').allTextContents()
  const seconds=text=>{const [m,s]=text.split(':');return Number(m)*60+Number(s)}
  assert.equal(times.length,3)
  assert.ok(Math.abs(times.reduce((t,v)=>t+seconds(v),0)-seconds(expected))<.02)
  console.log('Finish:',note,times)
  assert.equal(await record(),expected+(blocked?' · 이번 실행만':''))
  await page.screenshot({path:join(here,'finish.png')})
  await page.locator('#racePhoto').focus()
  await key.press('Enter')
  await page.waitForSelector('#photoPage')
  const pending=page.waitForEvent('download')
  await page.locator('#photoSave').focus()
  await key.press('Enter')
  const download=await pending
  const target=join(here,press?'challenge.jpg':'test-record.jpg')
  await download.saveAs(target)
  assert.ok(statSync(target).size>13000)
  if(press)assert.match(await page.innerText('#photoInfo'),/1920 × 1080/)
  await key.press('Escape')
  await page.waitForSelector('#raceFinish')
  await start()
  const restart=await advance(page,1)
  assert.match(restart.hud,/1\s*\/\s*8.*0:00\.09/)
  assert.ok(!restart.onFoot)
  await key.press('KeyT')
  assert.doesNotMatch((await advance(page,1)).hud,/\/\s*8/)
  await key.press('KeyR')
  assert.ok((await advance(page,1)).onFoot)
  await page.reload({waitUntil:'domcontentloaded'})
  await waitForGame()
  await key.press('KeyT')
  await page.waitForSelector('#startRace')
  assert.equal(await record(),blocked?'기록 없음':expected)
  console.log('Restart, cancel, walk reset and reload passed. Saved best:',await record())
  await page.screenshot({path:join(here,'record.png')})
}

export async function checkBrowser(mode,target,expected){
  let server,browser,cache
  try{
    let url
    if(mode==='--vite'){
      const {createServer}=await import('vite')
      cache=mkdtempSync(join(here,'.vite-route-'))
      server=await createServer({root,cacheDir:cache,logLevel:'error',
        server:{host:'127.0.0.1',port:5214,strictPort:true,hmr:false,watch:null}})
      await server.listen()
      url='http://127.0.0.1:5214/'
    }else if(mode==='--web')url=webURL(target)
    else url=pathToFileURL(resolve(root,target||'강남 드라이브.html')).href
    browser=await chromium.launch({channel:'chrome',headless:true,timeout:120000,
      args:['--mute-audio']})
    const page=await browser.newPage({viewport:press?{width:1920,height:1080}:{width:800,height:480},reducedMotion:'reduce'})
    if(blocked)await page.addInitScript(()=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key==='gangnam:record')throw new DOMException('Blocked','QuotaExceededError')
        return write.call(this,key,value)
      }
    })
    page.setDefaultTimeout(120000)
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    if(mode==='--offline')await page.context().setOffline(true)
    await page.route(/^https?:\/\//,route=>new URL(route.request().url()).origin===new URL(url).origin?
      route.continue():route.abort())
    console.log('Browser target:',url)
    await page.goto(url,{waitUntil:'domcontentloaded'})
    await exercise(page,expected)
    assert.deepEqual(errors,[])
  }finally{
    await browser?.close()
    await server?.close()
    if(cache)rmSync(cache,{recursive:true,force:true})
  }
}
