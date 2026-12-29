// Package one legal game save as an ephemeral, offline, interactive replay.
// Private in-memory slots are scoped to this file's game module. Even two
// file: URLs sharing one browser origin cannot overwrite the player's island.
import {existsSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {SAVE_KEY,unpack} from '../src/save.js'
import assert from 'node:assert/strict'
const folder=new URL('../studio/turns/choices/',import.meta.url)
const replay=new URL('이안의 한 끼.html',folder)
const seedFile=new URL('이안의 한 끼.json',folder)
const record=JSON.parse(readFileSync(new URL('choices.json',folder),'utf8'))
const index=record.findIndex(q=>q.seed===9&&q.at===235&&q.id===9)
if(!existsSync(seedFile))copyFileSync(new URL('tmp/candidate-'+index+'.json',folder),seedFile)
const raw=readFileSync(seedFile,'utf8')
const {w,prefs}=unpack(raw)
assert.equal(w.road.active.a,9)
assert.equal(w.road.active.topic,'pass')
assert.ok(prefs.paused&&!prefs.offline&&prefs.speed===1)
const source=readFileSync(new URL('../에테르 섬.html',import.meta.url),'utf8')
const tag='<script type="module">'
assert.equal(source.split(tag).length,2)
assert.doesNotMatch(source,/(?:window|globalThis)\.localStorage/)
const scoped=`
const localStorage=(()=>{
  const data=new Map([[${JSON.stringify(SAVE_KEY)},${JSON.stringify(raw).replaceAll('<','\\u003c')}]])
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)}
})()
window.addEventListener('storage',event=>event.stopImmediatePropagation(),true)
`
function enter(){
  document.title='이안의 한 끼 · 에테르 섬 체험'
  const button=document.createElement('button')
  button.type='button'
  button.id='startEncounter'
  button.style.cssText='position:fixed;z-index:9999;left:50%;top:23%;transform:translate(-50%,-50%);padding:14px 18px;border:1px solid #f4dca778;border-radius:6px;box-shadow:0 4px 32px #0006;background:#16241ff5;color:#ffe6ae;text-align:center;line-height:1.65;width:max-content;max-width:94vw;font-size:16px;font-weight:700;'
  button.innerHTML='▷　이안의 한 끼 시작하기<br><span style="font-weight:400;font-size:12px;color:#ecede3">체험용 섬 · 새로고침하면 이 순간으로 돌아와요</span>'
  const story=document.querySelector('.watchStory')
  story.click()
  const toggle=document.querySelector('#witness [data-act="autoview"]')
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(toggle?.getAttribute('aria-pressed')==='true')toggle.click()
  }))
  document.body.appendChild(button)
  const play=document.querySelector('[data-act="pause"]')
  play.addEventListener('click',()=>button.remove(),{once:true})
  button.addEventListener('click',()=>{
    button.remove()
    play.click()
  })
}
const html=source.replace(tag,()=>tag+'\n'+scoped+';\n').replace('</body>',()=>'<script>addEventListener("load",()=>requestAnimationFrame(()=>requestAnimationFrame('+enter.toString()+')))</script></body>')
writeFileSync(replay,html)
console.log(fileURLToPath(replay))
if(process.argv.includes('--test')){
  const {chromium}=await import('playwright')
  const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
  const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
    page.setDefaultTimeout(8500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(key=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,'original')
    },SAVE_KEY)
    await page.goto(replay.href)
    const start=page.locator('#startEncounter')
    await start.waitFor()
    await page.waitForTimeout(800)
    await page.screenshot({path:fileURLToPath(new URL('../motives/start.png',folder))})
    const words=page.locator('#witness .words')
    console.log('before',await words.innerText())
    assert.match(await words.innerText(),/별하/)
    await start.tap()
    await page.waitForFunction(()=>document.querySelector('#witness .words')?.innerText.includes('다리'),null,{timeout:10000})
    await page.waitForFunction(()=>document.querySelector('#witness .words')?.innerText.includes('나눈 만큼'),null,{timeout:21000})
    console.log('after',await words.innerText())
    await page.reload()
    await start.waitFor()
    await page.waitForTimeout(600)
    assert.match(await words.innerText(),/별하/)
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),'original')
    assert.deepEqual(errors,[])
    console.log('Start, response, choice, reset and isolated storage OK')
  }finally{await browser.close()}
}
