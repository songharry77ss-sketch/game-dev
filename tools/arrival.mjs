// Observe the actual first playable frame. On the local development
// server, hold the sky file while trying to interact with the covered HUD.
// --no-shots skips JPEG output. --retry-only runs just the dev fault cases.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const flag=s=>process.argv.includes('--'+s)
const build=flag('offline')?'offline':flag('web')?'web':'dev'
const dir='tools/arrival/'+build
const retryOnly=flag('retry-only')
if(retryOnly&&build!=='dev')throw Error('Retry tests require the local development server.')
const capture=!retryOnly&&!flag('no-shots')
if(capture)mkdirSync(dir,{recursive:true})
const server=build==='dev'?await createServer({logLevel:'error',server:{
  host:'127.0.0.1',port:5262,strictPort:true,hmr:false,watch:null}}):null
await server?.listen()
const url=server?.resolvedUrls.local[0]??(build==='web'?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href)
const browser=await chromium.launch({channel:'chrome',timeout:120000})
// Exercise the real retry button across successive failures, then let the
// same tab enter the game. Only the two network timers are shortened.
async function recovery(){
  const page=await browser.newPage({viewport:{width:480,height:320},reducedMotion:'reduce'})
  page.setDefaultTimeout(90000)
  const errors=[],held=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,240)))
  const cases=[
    ['map-http','HTTP 503'],['map-network','연결'],['map-data','데이터'],
    ['map-timeout','응답 시간'],['art','거리 이미지'],['art-timeout','지연'],['frame','첫 게임 화면']
  ]
  let fault=cases[0][0]
  await page.addInitScript(()=>{
    const fault=sessionStorage.getItem('fault')
    if(!fault){
      localStorage.setItem('gangnam:mute','1')
      localStorage.setItem('gangnam:quality','low')
      localStorage.setItem('gangnam:night','1')
    }
    const limit={'map-timeout':20_000,'art-timeout':45_000}[fault]
    if(limit){
      const delay=window.setTimeout.bind(window)
      window.setTimeout=(fn,ms,...args)=>delay(fn,ms===limit?750:ms,...args)
    }
    if(fault==='frame')addEventListener('DOMContentLoaded',()=>{
      Object.defineProperty(document.getElementById('jump'),'textContent',{
        set(){throw new Error('Injected first-frame HUD error')}
      })
    })
  })
  await page.route('**/seoul.json',r=>{
    if(fault==='map-http')return r.fulfill({status:503,body:'temporarily unavailable'})
    if(fault==='map-network')return r.abort('failed')
    if(fault==='map-data')return r.fulfill({contentType:'application/json',body:'{}'})
    if(fault==='map-timeout'){held.push(r);return}
    return r.continue()
  })
  await page.route('**/shops.png',r=>{
    if(fault==='art')return r.abort('failed')
    if(fault==='art-timeout'){held.push(r);return}
    return r.continue()
  })
  try{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    for(const [index,[kind,message]] of cases.entries()){
      await page.waitForSelector('#loader[data-stage="error"]')
      const result=await page.evaluate(()=>{
        const retry=document.getElementById('retry')
        const box=retry.getBoundingClientRect()
        return {
          code:document.getElementById('loader').dataset.error,
          message:document.getElementById('progress').textContent,
          inert:document.getElementById('hud').inert,
          focused:document.activeElement===retry,
          fits:box.width>0&&box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight
        }
      })
      assert.equal(result.code,kind)
      assert.ok(result.message.includes(message)&&result.inert&&result.focused&&result.fits,JSON.stringify(result))
      if(kind.endsWith('timeout'))assert.equal(held.length,1)
      for(const r of held.splice(0))await r.abort().catch(()=>{})
      fault=cases[index+1]?.[0]??'ready'
      await page.evaluate(next=>sessionStorage.setItem('fault',next),fault)
      await Promise.all([page.waitForEvent('domcontentloaded'),
        index===0?page.keyboard.press('Enter'):page.locator('#retry').click()])
    }
    await page.waitForSelector('#loader',{state:'hidden'})
    assert.ok(await page.evaluate(()=>document.body.classList.contains('night')&&
      document.querySelector('#quality').value==='low'&&!document.querySelector('#hud').inert))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#settings')
    assert.deepEqual(errors,[])
    console.log('dev retry',cases.map(([name])=>name).join(' → '),'→ ready')
  }finally{await page.close()}
}
try{
  for(const touch of retryOnly?[]:[false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1536,height:864},
      hasTouch:touch,isMobile:touch,offline:build==='offline',reducedMotion:touch?'reduce':'no-preference'})
    page.setDefaultTimeout(90000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message.slice(0,440)))
    page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push('external request')})
    page.on('console',m=>{
      if(m.type()==='error'&&!(server&&touch&&m.text().includes('404')))errors.push(m.text().slice(0,440))
    })
    await page.addInitScript(touch=>{
      localStorage.setItem('gangnam:mute','1')
      localStorage.setItem('gangnam:quality',touch?'low':'auto')
      localStorage.setItem('gangnam:night',touch?'1':'0')
      const events=window.stages=[]
      new MutationObserver(records=>{
        for(const m of records){
          if(m.target.id!=='loader'||!(m.target.dataset.stage||m.target.hidden))continue
          events.push([m.target.hidden?'ready':m.target.dataset.stage,Math.round(performance.now())])
        }
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-stage','hidden']})
    },touch)
    let release
    if(server){
      const hold=new Promise(resolve=>release=resolve)
      await page.route('**/sky.hdr',async r=>{
        await hold
        if(touch)await r.fulfill({status:404,body:''})
        else await r.continue()
      })
    }
    try{
      await page.goto(url,{waitUntil:'domcontentloaded'})
      if(server){
        await page.waitForSelector('#loader[data-stage="light"]')
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
        await page.keyboard.press('Escape')
        await page.keyboard.press('p')
        assert.ok(await page.evaluate(()=>document.querySelector('#hud').inert&&document.querySelector('#screen').hidden))
        const frames=touch?[[390,844],[320,568],[844,390],[667,375],[568,320],[480,320],[768,1024]]:
          [[1536,864],[1280,720],[1024,490],[851,460],[764,428],[640,360],[360,640]]
        for(const [width,height] of frames){
          await page.setViewportSize({width,height})
          await page.evaluate(async()=>{
            await document.fonts.ready
            await document.querySelector('.arrival').decode()
          })
          const layout=await page.evaluate(()=>{
            const loader=document.querySelector('#loader')
            const items=[...loader.children].filter(e=>e.clientWidth&&!e.matches('img'))
            const issues=[]
            for(const [i,el] of items.entries()){
              const a=el.getBoundingClientRect()
              if(a.left<0||a.top<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)issues.push('outside '+el.outerHTML.slice(0,50))
              for(const next of items.slice(i+1)){
                const b=next.getBoundingClientRect()
                if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5)
                  issues.push('overlap '+el.outerHTML.slice(0,50)+' '+next.outerHTML.slice(0,50))
              }
            }
            return issues
          })
          if(capture)await page.screenshot({path:dir+'/'+(touch?'touch-':'pc-')+width+'.jpg',quality:88})
          assert.deepEqual(layout,[],width+'x'+height+' '+layout)
        }
        await page.setViewportSize({width:frames[0][0],height:frames[0][1]})
        release()
      }
      await page.waitForSelector('#loader',{state:'hidden'})
      const opening=await page.evaluate(()=>({
        stages,tracking:document.querySelector('#hud').classList.contains('tracking'),
        inert:document.querySelector('#hud').inert,art:document.querySelector('.arrival').naturalWidth
      }))
      assert.deepEqual(opening.stages.map(a=>a[0]),['street','light','walk','ready'])
      assert.equal(opening.inert,false)
      assert.equal(opening.tracking,!touch)
      assert.ok(opening.art>0)
      if(touch)await page.locator('#pause').tap()
      else await page.keyboard.press('Escape')
      await page.waitForSelector('#settings')
      await page.locator('#resume').click()
      await page.waitForSelector('#screen',{state:'hidden'})
      await page.keyboard.press('n')
      await page.keyboard.press('r')
      await page.waitForTimeout(370)
      if(capture)await page.screenshot({path:dir+'/'+(touch?'low':'auto')+'.jpg',quality:90})
      assert.deepEqual(errors,[])
      console.log(build,touch?'low, reduced motion':'auto',JSON.stringify(opening))
    }finally{release?.();await page.close()}
  }
  if(server)await recovery()
}finally{await browser.close();await server?.close()}
