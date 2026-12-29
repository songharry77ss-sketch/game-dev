import {readSlot} from './read-slot.mjs'
// Exercise the actual portable file and the LAN build with a clean browser profile.
import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { ERAS } from '../src/sim.js'
import { SAVE_KEY } from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
const errors=[]
mkdirSync('preview',{recursive:true})
try{
  for(const touch of process.argv.includes('--touch')?[true]:[false,true]){
    const viewport=touch?{width:375,height:812}:{width:1440,height:900}
    const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,300))})
    p.on('response',r=>{if(!r.ok())errors.push([r.url().slice(0,90),r.status()])})
    p.setDefaultTimeout(10000)
    const act=id=>p.locator('[data-act="'+id+'"]').first()
    const click=id=>touch?act(id).tap():act(id).click()
    const snap=async name=>{await p.waitForTimeout(570);await p.screenshot({path:'preview/'+name+(touch?'-mobile':'')+'.png'})}
    const world=async()=>JSON.parse(await readSlot(p)).w
    const start=Date.now()
    await p.goto(url)
    const loaded=Date.now()
    await click('pause')
    console.log(touch?'Touch':'PC','navigation ms',loaded-start,'first pause ms',Date.now()-loaded)
    assert.equal((await world()).era,0)
    await snap('origin')
    await click('eras')
    await p.locator('.ageLine img').evaluateAll(images=>Promise.all(images.map(i=>{i.loading='eager';return i.decode()})))
    assert.equal(await p.locator('.ageNode').count(),10)
    await snap('timeline')
    await click('research:0');const after=await world()
    assert.equal(after.projects[0],1)
    assert.ok(after.totalKnowledge>=24)
    await click('preview:0')
    for(let i=0;i<10;i++){
      if(i)await click('nextAge')
      assert.equal(await p.locator('#demoName').textContent(),ERAS[i].name)
      if(touch?[4,8,9].includes(i):true)await snap('demo'+i)
    }
    await click('leavePreview')
    assert.equal((await world()).totalKnowledge,after.totalKnowledge)
    assert.equal(await p.locator('#era').textContent(),ERAS[0].name)
    await click('people');await click('person:1');await click('follow:1')
    await click('zoomIn');await click('zoomIn');await click('zoomIn')
    await snap('watch')
    await click('center')
    // Wait at 5x until the next project pushes cumulative knowledge over the boundary.
    await click('speed:5');await click('eras')
    await p.waitForFunction(()=>parseInt(document.querySelector('#percent').textContent)>=68)
    await click('research:0')
    await p.waitForSelector('.century:not([hidden])')
    assert.equal((await world()).era,1)
    await click('pause');await snap('transition')
    await p.reload()
    await p.waitForSelector('#era')
    assert.equal(await p.locator('#era').textContent(),ERAS[1].name)
    assert.equal((await world()).projects[0],2)
    await p.close()
    console.log(touch?'Touch':'PC','all ages, preview, research and reload OK')
  }
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
