// Revisit the recorded encounter using the shipping build and the real controls.
import {chromium} from 'playwright'
import {existsSync,readFileSync} from 'node:fs'
import {SAVE_KEY} from '../src/save.js'
import assert from 'node:assert/strict'
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const folder='studio/turns/choices/'
const choices=JSON.parse(readFileSync(folder+'choices.json','utf8'))
const i=choices.findIndex(x=>x.seed===9&&x.at===235&&x.id===9)
const raw=readFileSync(folder+'tmp/candidate-'+i+'.json','utf8')
const url=new URL('../에테르 섬.html',import.meta.url).href
try{
 for(const [width,height] of [[360,780],[1280,800]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6000)
  await page.addInitScript(([key,seed])=>{
    localStorage.setItem(key,seed)
    let stamp=1000
    const queue=[]
    performance.now=()=>stamp
    window.requestAnimationFrame=cb=>queue.push(cb)
    window.tick=n=>{while(n-->0){stamp+=1000/24;queue.splice(0).forEach(f=>f(stamp))}}
  },[SAVE_KEY,raw])
  const tick=n=>page.evaluate(n=>window.tick(n),n)
  await page.goto(url)
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  await page.waitForTimeout(320)
  await tick(12)
  await page.locator('.watchStory').tap()
  await tick(8)
  const act=key=>page.locator('[data-act="'+key+'"]:visible').last().tap()
  await act('autoview');await tick(8)
  await act('pause');await tick(24*16+5)
  const caption=page.locator('#witness .speech')
  console.log(width,await caption.innerText())
  assert.match(await caption.innerText(),/나눈 만큼/)
  await caption.tap()
  await tick(12)
  await page.waitForTimeout(400)
  const panel=page.locator('#intentions:visible')
  await panel.scrollIntoViewIfNeeded()
  const text=await panel.innerText()
  console.log(width,text)
  await page.screenshot({path:'studio/turns/motives/profile-'+width+'.png'})
  assert.match(text,/실행 중[\s\S]*먹을거리[\s\S]*시온[\s\S]*이 일의 계기[\s\S]*별하/)
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
