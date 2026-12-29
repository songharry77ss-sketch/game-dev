import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {ERAS} from '../src/sim.js'
import {unpack} from '../src/save.js'
import {readSlot} from './read-slot.mjs'
import assert from 'node:assert/strict'
const mode=process.argv[2]||'web'
const root=mode==='portable'?new URL('../에테르 섬.html',import.meta.url).href:mode==='dev'?'http://127.0.0.1:5478/':'http://127.0.0.1:5275/'
const dir='studio/turns/river-test-'+mode+'/'
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(9500)
 page.setDefaultNavigationTimeout(75000)
 const hit=k=>page.locator('[data-act="'+k+'"]:visible').first().tap()
 const save=async()=>unpack(await readSlot(page)).w
 const snap=async name=>{await page.waitForTimeout(740);await page.screenshot({path:dir+name+'.png'})}
 await page.goto(root)
 await hit('pause')
 await hit('people');await hit('person:1');await hit('follow:1')
 const before=await save()
 await hit('eras');await hit('preview:0')
 const ctl=page.locator('.riverLook')
 assert.match(await ctl.innerText(),/강가 보기/)
 await hit('riverLook');await snap('ford')
 assert.match(await ctl.innerText(),/마을 보기/)
 for(let i=1;i<10;i++){
   await hit('nextAge')
   assert.equal(await page.locator('#demoName').innerText(),ERAS[i].name)
   if([1,4,7,8,9].includes(i))await snap('bridge-'+i)
 }
 for(const [width,height] of [[320,568],[568,320],[844,390],[1280,800],[375,812]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(160)
   const fail=await page.evaluate(()=>{
     const nodes=[...document.querySelectorAll('.eraPreview button,.eraPreview .demoTag')]
     const rects=nodes.map(n=>n.getBoundingClientRect())
     return nodes.filter((n,i)=>{
       const r=rects[i]
       return r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top<0||
        (n.tagName==='BUTTON'&&document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)?.closest('button')!==n)||
        rects.slice(i+1).some(q=>q.right>r.left&&q.left<r.right&&q.bottom>r.top&&q.top<r.bottom)
     }).map(n=>n.dataset.act||'title')
   })
   if(fail.length||[568,1280].includes(width))await snap('size-'+width)
   assert.deepEqual(fail,[])
 }
 await page.keyboard.press('ArrowRight')
 assert.equal(await page.locator('#demoName').innerText(),ERAS[0].name)
 await hit('riverLook');await snap('village')
 await page.keyboard.press('Escape')
 assert.match(await page.locator('#tracker').innerText(),/하람/)
 assert.deepEqual(await save(),before)
 await hit('eras');await hit('preview:0')
 assert.match(await ctl.innerText(),/강가 보기/)
 await hit('leavePreview')
 await page.reload()
 await page.locator('#era').waitFor()
 assert.deepEqual(await save(),before)
 assert.deepEqual(errors,[])
 console.log('Ten river previews, five sizes, keyboard, return to Haram and restore OK')
}finally{await browser.close()}
