// Real browser, real model. Isolated profile and a new island. No player saves.
import {chromium} from 'playwright'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
import {createWorld} from '../src/sim.js'
const base='studio/turns/ai-integration/'
mkdirSync(base,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
let url=process.argv[2]||'',child
const mobile=process.argv.includes('--mobile')
const speed=process.argv.includes('--fast')?2:1
const timeout=Number(process.env.AETHER_PLAY_SECONDS||45)
const events=[],errors=[],answers=[]
try{
  if(!url.startsWith('http')){
    process.env.AETHER_SCOPED_SERVER='1'
    child=spawn(process.execPath,['tools/serve.mjs','--ai'],{windowsHide:true,stdio:['pipe','pipe','inherit']})
    child.stdout.on('data',block=>{
      const text=String(block)
      const host=text.match(/http:\/\/127\.0\.0\.1:\d+\//)
      if(host)url=host[0]
    })
    for(let n=0;n<20&&!url.startsWith('http');n++)await delay(400)
  }
  for(let n=0;n<100;n++){
    const r=await fetch(url,{method:'HEAD',headers:{'x-island-check':'1'}})
    const token=r.headers.get('x-island-model')
    if(token&&token!=='starting')break
    if(n===99)throw Error('Local model unavailable')
    await delay(750)
  }
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1248,height:822},isMobile:mobile,hasTouch:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',async res=>{
    if(!res.url().endsWith('/think'))return
    const r=await res.json().catch(()=>({}))
    const info={status:res.status(),...r}
    console.log('answer',JSON.stringify(info))
    answers.push(info)
  })
  await page.addInitScript(([key,save])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,save)
  },[SAVE_KEY,pack(createWorld(277),{...defaults,offline:false,speed,sfx:false,music:false})])
  await page.goto(url)
  await page.waitForTimeout(550)
  await page.locator('.watchStory').tap({timeout:6500})
  for(let i=0;i<timeout;i++){
    await delay(1000)
    const caption=await page.locator('#witness .speech').innerText({timeout:2000}).catch(()=>'')
    if(caption!==events.at(-1)?.caption)events.push({second:i+1,caption})
    if([6,12,20,32].includes(i))await page.screenshot({path:base+(mobile?'touch':'pc')+i+'.png'})
  }
  const raw=await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)
  const {w}=unpack(raw)
  const witnesses=w.people.flatMap(p=>(p.experience?.memories||[]).filter(m=>m.seen).map(m=>({name:p.name,...m})))
  const summary={time:w.time,serial:w.road?.serial,witnesses,first:events.slice(0,12),choices:w.people.filter(p=>p.reverie).map(p=>[p.name,p.reverie]),logs:w.logs.filter(l=>/“/.test(l.text)).map(l=>l.text),errors}
  console.log(JSON.stringify(summary))
  writeFileSync(base+(mobile?'mobile':'desktop')+'.json',JSON.stringify({summary,answers,events},null,2))
  assert.deepEqual(errors,[])
  assert.ok(answers.some(r=>r.line&&events.some(e=>e.caption.includes(r.line))),'no live generated line')
  assert.ok(summary.logs.length||summary.choices.length,'no personal action')
}finally{
  if(child)child.stdin.end()
  await browser.close()
}
