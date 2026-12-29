import {chromium} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {ERAS} from '../src/sim.js'
import {unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const home=new URL('../시작하기.html',import.meta.url).href
const out='studio/turns/start-screen/'
const images='studio/turns/carry/20261226234139/'
const record=JSON.parse(readFileSync(images+'comparison.json','utf8'))
mkdirSync(out,{recursive:true})
try{
  const errors=[]
  const launch=async touch=>{
    const page=await browser.newPage({offline:true,viewport:touch?{width:360,height:740}:{width:1366,height:768},acceptDownloads:true,isMobile:touch,hasTouch:touch})
    page.setDefaultTimeout(18000)
    page.setDefaultNavigationTimeout(65000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network request')})
    page.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ABORTED'))errors.push(r.url().slice(0,144))})
    await page.goto(home)
    return page
  }
  const pc=await launch(false)
  const shot=(page,name)=>page.screenshot({path:out+name+'.png'})
  const picture=(page,id)=>page.locator(id).evaluate(img=>img.decode())
  await picture(pc,'#scene')
  await shot(pc,'pc')
  const links=await pc.evaluate(()=>[...document.links].map(a=>a.href))
  for(const url of links){
    if(url.startsWith('file:'))assert.ok(existsSync(fileURLToPath(url)),url)
    else if(!url.startsWith('blob:'))assert.equal(url,'http://127.0.0.1:5275/join')
  }
  await pc.locator('#prev').click()
  await picture(pc,'#scene')
  await shot(pc,'future')
  assert.equal(await pc.locator('#era').innerText(),ERAS.at(-1).name)
  for(let i=0;i<ERAS.length;i++){
    await pc.keyboard.press('ArrowRight')
    const [e,t]=await pc.evaluate(()=>['era','tech'].map(id=>document.getElementById(id).textContent))
    assert.deepEqual([e,t],[ERAS[i].name,ERAS[i].tech])
    await picture(pc,'#scene')
    const name=i===5?'valley':'epoch'+i
    assert.equal(await pc.locator('#scene').getAttribute('src'),'dist/'+name+'.webp')
  }
  console.log('All ten eras and local launch links verified')
  const videos=await pc.locator('.files a[href$=".mp4"]').evaluateAll(elements=>elements.map(a=>a.href))
  const expectedMedia=[220,200,34,35,26]
  assert.equal(videos.length,expectedMedia.length)
  const media=await browser.newPage({offline:true})
  media.setDefaultTimeout(12500)
  for(const [index,url] of videos.entries()){
    await media.goto(url,{waitUntil:'domcontentloaded'})
    const v=media.locator('video').first()
    await v.waitFor({state:'attached'})
    await media.waitForFunction(()=>document.querySelector('video')?.readyState>=1)
    const info=await v.evaluate(async el=>{
      el.muted=true
      await el.play()
      return [Math.round(el.duration),el.videoWidth,el.videoHeight]
    })
    assert.deepEqual(info,[expectedMedia[index],...(index<2?[1920,1080]:[1080,1920])])
    await media.waitForFunction(()=>document.querySelector('video')?.currentTime>.2)
    await v.evaluate(el=>el.pause())
    console.log(decodeURIComponent(url.split('/').at(-1)),info.join(' '))
  }
  await media.close()
  const phone=await launch(true)
  for(const [width,height] of [[320,568],[360,740],[390,844],[667,375],[768,1024],[820,1180]]){
    await phone.setViewportSize({width,height})
    await phone.waitForTimeout(100)
    const trouble=await phone.evaluate(()=>{
      const bad=[...document.querySelectorAll('button,a')].flatMap(b=>{
        const r=b.getBoundingClientRect()
        return r.left<-.5||r.right>innerWidth+1||r.height<44||b.id==='play'&&r.bottom>innerHeight?[b.id||b.innerText]:[]
      })
      if(document.documentElement.scrollWidth>innerWidth)bad.push('document')
      return bad
    })
    await shot(phone,'mobile-'+width)
    assert.deepEqual(trouble,[],width+' '+trouble.join(','))
  }
  await phone.setViewportSize({width:390,height:844})
  await phone.locator('a[href="#prayer"]').tap()
  for(const id of ['trial','grant']){
    await phone.locator('#'+id).tap()
    await picture(phone,'#letter')
    assert.equal(await phone.locator('#'+id).getAttribute('aria-pressed'),'true')
    const text=await phone.locator('#result').innerText()
    assert.ok(text.includes(record[id].words)&&text.includes(String(Math.floor(record[id].food)))&&text.includes('+'+Math.round(record[id].faith-record.start.faith)))
    await shot(phone,id)
    const [d]=await Promise.all([phone.waitForEvent('download'),phone.locator('#download').tap()])
    assert.ok(readFileSync(await d.path()).equals(readFileSync(images+id+'.png')))
  }
  const [zip]=await Promise.all([phone.waitForEvent('download'),phone.locator('#poll').tap()])
  assert.ok(readFileSync(await zip.path()).equals(readFileSync('나래의 기도 - 엽서와 투표.zip')))
  await phone.locator('#collection').tap()
  await phone.locator('h1').waitFor()
  assert.ok(decodeURIComponent(phone.url()).endsWith('게시용 안내.html'))
  await phone.close()
  assert.deepEqual(errors,[])
  console.log('Responsive page, both real PNG downloads and media navigation verified')
  await pc.locator('#play').click()
  const act=id=>pc.locator('[data-act="'+id+'"]:visible').first().click()
  await act('pause')
  await act('people');await act('person:1')
  await act('direct:bless:1')
  const s=unpack(await readSlot(pc))
  assert.equal(s.prefs.paused,true)
  await pc.reload()
  await act('people');await act('person:1')
  assert.equal(await pc.locator('#pStatus').textContent(),'축복받음')
  assert.deepEqual(unpack(await readSlot(pc)).w,s.w)
  await shot(pc,'blessing')
  assert.deepEqual(errors,[])
  console.log('Offline play from launcher, Haram blessing and exact save after reload OK')
}finally{await browser.close()}
