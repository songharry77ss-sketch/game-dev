// From the first conversation through a prayer, without leaving the close camera.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {createWorld,advance,pendingPrayer} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'studio/turns/qa/watched-prayer')
mkdirSync(out,{recursive:true})
const temp=mkdtempSync(join(out,'temp-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=temp
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const {createServer}=await import('vite')
const {chromium}=await import('playwright')
const host='127.0.0.1',port=5489,url='http://'+host+':'+port+'/'
const server=await createServer({root,configFile:false,cacheDir:join(temp,'vite'),server:{host,port,strictPort:true,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  for(const [width,height,answer,auto] of [[320,568,'grant',true],[568,320,'trial',false],[1280,720,'trial',true]]){
    const phone=width<900
    const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block'})
    page.setDefaultTimeout(7000)
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
    const world=createWorld(228)
    advance(world,13)
    const seed=pack(world,{...defaults,music:false,sfx:false,offline:false,paused:true})
    advance(world,1)
    const {person,request}=pendingPrayer(world)
    await page.addInitScript(([key,seed])=>{
      localStorage.setItem(key,seed)
      let now=1000
      const queue=[]
      performance.now=()=>now
      window.requestAnimationFrame=f=>queue.push(f)
      window.step=frames=>{
        for(let i=0;i<frames;i++){
          now+=125
          queue.splice(0).forEach(f=>f(now))
        }
      }
    },[SAVE_KEY,seed])
    const tick=n=>page.evaluate(n=>window.step(n),n)
    const tap=act=>{
      const button=page.locator('[data-act="'+act+'"]:visible').last()
      return phone?button.tap():button.click()
    }
    const snap=async label=>{
      if(process.argv.includes('--screens'))await page.screenshot({path:join(out,width+'-'+label+'.png')})
    }
    await page.goto(url,{timeout:30000})
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(330)
    await tick(4)
    const prompt=page.locator('#witness .watchPrayer')
    const autoBtn=page.locator('#witness [data-act=autoview]')
    await tap('witness')
    await tick(3)
    if(!auto){await tap('autoview');await tick(2)}
    assert.equal(await prompt.isVisible(),false)
    await tap('pause')
    await tick(12)
    await snap('prompt')
    assert.equal(await prompt.isVisible(),true)
    assert.equal(await prompt.getAttribute('data-act'),'hear:'+person.id)
    assert.equal(await prompt.locator('b').innerText(),person.name+'의 기도')
    const issues=await prompt.evaluate(btn=>{
      const r=btn.getBoundingClientRect()
      const others=document.querySelectorAll('#witness button,#witness .sceneNews,.clock')
      const problems=[...others].filter(el=>{
        const a=el.getBoundingClientRect()
        return el!==btn&&a.height>0&&a.width>0&&a.top<r.bottom&&a.bottom>r.top&&a.left<r.right&&a.right>r.left
      }).map(el=>el.dataset.act||el.className)
      if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||r.height<44)problems.push('bounds')
      if(!btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push('obscured')
      return problems
    })
    assert.deepEqual(issues,[])
    const open=()=>phone?tap('hear:'+person.id):page.keyboard.press('p')
    await open()
    await tick(14)
    assert.ok((await page.locator('#layer').innerText()).includes(request.question))
    await snap('reading')
    const clipped=await page.locator('#layer .answers button').evaluateAll(nodes=>nodes.filter(el=>{
      const button=el.getBoundingClientRect(),view=el.closest('.content').getBoundingClientRect()
      return button.top<view.top||button.bottom>view.bottom||button.right>view.right||button.left<view.left
    }).map(el=>el.dataset.act))
    assert.deepEqual(clipped,[])
    const before=await page.locator('#witness .byline b').innerText()
    if(phone)await page.locator('#layer .answers [data-act=close]').tap()
    else await page.keyboard.press('Escape')
    await tick(1)
    assert.equal(await page.locator('#witness .byline b').innerText(),before)
    assert.equal(await autoBtn.getAttribute('aria-pressed'),String(auto))
    assert.equal(await prompt.isVisible(),true)
    await open()
    await tick(6)
    await tap('answer:'+answer+':'+person.id)
    await tick(4)
    await snap('reply')
    const w=unpack(await readSlot(page)).w
    assert.equal(w.answers,1)
    assert.equal(w.prayerResponse.at,14.625,'time advanced while reading')
    assert.equal(await prompt.isVisible(),false)
    assert.equal(await autoBtn.getAttribute('aria-pressed'),String(auto))
    await tick(39)
    assert.equal(await page.locator('#witness .byline b').innerText(),person.name)
    assert.equal(await page.locator('#witness .words').innerText(),request[answer])
    await tick(7)
    assert.notEqual(await page.locator('#witness .words').innerText(),request[answer])
    assert.deepEqual(errors,[])
    console.log(width,height,person.name,answer,'OK')
    await page.close()
  }
}finally{
  await browser?.close()
  await server.close()
}
