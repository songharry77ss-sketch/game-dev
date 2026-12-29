import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createWorld} from '../src/sim.js'
import {pack,defaults,SAVE_KEY} from '../src/save.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const qa=fileURLToPath(new URL('../studio/turns/qa/',import.meta.url))
mkdirSync(qa,{recursive:true})
process.env.TEMP=process.env.TMP=qa
const {createServer}=await import('vite')
const {chromium}=await import('playwright')
const url='http://127.0.0.1:5488/'
const server=await createServer({root,configFile:false,cacheDir:qa+'builder-vite',logLevel:'error',
  server:{host:'127.0.0.1',port:5488,strictPort:true,watch:null,hmr:false}})
let browser
try{
  await server.listen()
  const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  await page.addInitScript(([key,data])=>{
    localStorage.setItem(key,data)
    let now=1000
    const frames=[]
    window.requestAnimationFrame=fn=>frames.push(fn)
    performance.now=()=>now
    window.tick=steps=>{
      while(steps-->0){
        now+=125
        for(const run of frames.splice(0))run(now)
      }
    }
  },[SAVE_KEY,pack(createWorld(277),{...defaults,offline:false,paused:true,sfx:false,music:false})])
  page.setDefaultTimeout(8000)
  await page.goto(url)
  const tick=(n=1)=>page.evaluate(t=>window.tick(t),n)
  const button=act=>page.locator('[data-act="'+act+'"]').first()
  const tracker=page.locator('#tracker')
  const follow=tracker.locator('[data-act="witness:5"]')
  await tick(2)
  for(const key of ['people','person:5','home:3','homeBuild:5:3','pause']){
    await button(key).click()
    await tick()
    if(key==='homeBuild:5:3')console.log('Paused order:',await tracker.innerText())
  }
  await tick(8)
  await button('pause').click()
  await tick()
  assert.match(await tracker.innerText(),/가온 · 집터로 오는 중/)
  assert.match(await tracker.innerText(),/새집 35%/)
  assert.doesNotMatch(await tracker.innerText(),/초 남음/)
  assert.equal(await follow.textContent(),'따라가기')
  for(const [width,height] of [[1366,768],[568,320],[320,568],[390,844]]){
    await page.setViewportSize({width,height})
    await tick(2)
    const fits=await tracker.evaluate(el=>[el,el.querySelector('.lotWatch small'),el.querySelector('.followBuilder')].every(n=>
      n.clientWidth&&n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().right<=innerWidth))
    assert.ok(fits,'tracker clipped at '+width)
  }
  await follow.tap()
  await tick(2)
  assert.equal(await page.locator('#witness .byline b').innerText(),'가온')
  await button('depart').tap()
  await tick(2)
  assert.ok(await follow.isVisible())
  await button('pause').tap()
  // The journey depends on the starting position. Allow a long approach
  // independently of the work shift, checking the tracker after every tick.
  for(let n=0;n<60&&await follow.isVisible();n++)await tick(8)
  assert.equal(await follow.count(),0)
  assert.match(await tracker.innerText(),/가온 · \d+초 남음/)
  for(let n=0;n<60&&!/1단계 완공/.test(await tracker.innerText());n++)await tick(8)
  assert.match(await tracker.innerText(),/1단계 완공/)
  assert.equal(await follow.count(),0)
  // A shock may arrive before the next walker frame updates its action.
  const interrupted=await page.evaluate(async()=>{
    const {trackHome}=await import('/src/homeView.js')
    const {createWorld,orderLife,cast}=await import('/src/sim.js')
    const w=createWorld(277),el=document.createElement('div')
    const map={lot:{id:3,level:0},people:new Map([[5,{action:'walk'}]])}
    orderLife(w,5,'build')
    trackHome(el,map,w)
    const before=el.querySelector('.followBuilder')?.dataset.act
    cast(w,'fire',5)
    trackHome(el,map,w)
    return [before,!!el.querySelector('.followBuilder'),el.textContent]
  })
  assert.deepEqual(interrupted.slice(0,2),['witness:5',false])
  assert.match(interrupted[2],/가온 · 회복 중/)
  assert.deepEqual(errors,[])
  console.log('Builder follow, touch, return, arrival and completion passed at four viewport sizes.')
}finally{
  try{await browser?.close()}finally{await server.close()}
}
