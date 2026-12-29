import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {SAVE_KEY} from '../src/save.js'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
const page=await browser.newPage({isMobile:true,hasTouch:true})
const issues=[]
try{
  await page.goto(url);await page.locator('#era').waitFor()
  await page.addInitScript(key=>{
    const s=JSON.parse(localStorage.getItem(key))
    s.prefs={...s.prefs,paused:true,name:'아주아주오래된섬'}
    Object.assign(s.w,{era:9,time:51888,totalKnowledge:500000,food:654321,wood:654321,knowledge:200000,faith:260000})
    s.w.projects[9]=3
    localStorage.setItem(key,JSON.stringify(s))
  },SAVE_KEY)
  await page.reload();await page.locator('#era').waitFor()
  assert.equal(await page.locator('#era').textContent(),'미래 시대')
  for(const [width,height] of [[320,568],[360,740],[375,812],[390,844],[430,932],[568,320],[650,360],[711,390],[740,360],[844,390],[768,1024],[896,574],[928,550],[1024,640],[1180,820],[1232,800],[1280,720],[1440,900]]){
    await page.setViewportSize({width,height})
    const problems=await page.evaluate(()=>{
      const bad=[]
      const box=el=>el.getBoundingClientRect()
      const targets=[...document.querySelectorAll('.realm,.clock,.stocks,#evolution,.view,.rail,.dock,.feed,#status')].filter(n=>n.getClientRects().length)
      for(const [i,n] of targets.entries()){
        const r=box(n)
        const id=n.id||n.className
        if(n.scrollWidth>n.clientWidth+2)bad.push([id,'overflow',n.scrollWidth-n.clientWidth])
        for(const other of targets.slice(i+1)){
          const s=box(other)
          const dx=Math.min(r.right,s.right)-Math.max(r.left,s.left),dy=Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)
          if(dx>1&&dy>1)bad.push([id,other.className,'overlap',Math.round(dx),Math.round(dy)])
        }
      }
      for(const n of document.querySelectorAll('.stock strong,#era,#year,#project')){
        const border=box(n.closest('button'))
        if(n.scrollWidth>n.clientWidth+1||box(n).right>border.right+1)bad.push([n.id,n.scrollWidth-n.clientWidth])
      }
      return bad
    })
    if(problems.length)issues.push([width,problems])
  }
  console.log('Late-game layout',JSON.stringify(issues))
  assert.equal(issues.length,0)
}finally{await browser.close()}
