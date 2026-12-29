// Two ordinary browser tabs share the same origin and a disposable profile.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser=await chromium.launch({channel:'chrome',timeout:110000})
const baseline=process.argv.includes('--before')
const url='http://127.0.0.1:3000/'
try{
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:890,height:560}})
  await context.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','low')
    localStorage.setItem('gangnam:mute','1')
  })
  const errors=[]
  const open=async()=>{
    const p=await context.newPage()
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,240))})
    p.setDefaultTimeout(90000)
    await p.goto(url)
    await p.waitForSelector('#loader',{state:'hidden'})
    await p.keyboard.press('j')
    await p.waitForSelector('#journalPage')
    return p
  }
  const a=await open(),b=await open()
  const talk=async p=>{
    await p.bringToFront()
    await p.keyboard.press('j')
    await p.keyboard.press('r')
    await p.keyboard.down('w')
    await p.waitForSelector('#talk')
    await p.keyboard.up('w')
    await p.keyboard.press('e')
    await p.waitForSelector('#dialogue')
    const line=await p.innerText('#dialogue span')
    await p.keyboard.press('j')
    return line
  }
  const one=await talk(a)
  await b.bringToFront()
  await b.waitForTimeout(340)
  console.log('Tab A/B after meeting',await a.textContent('#found'),await b.textContent('#found'))
  if(baseline)assert.equal(await b.textContent('#found'),'0 / 5')
  else{
    await b.waitForSelector('#residents .visited',{timeout:8000})
    assert.equal(await b.innerText('#residents .visited small'),'“'+one+'”')
    const two=await talk(b)
    assert.notEqual(one,two)
    await a.bringToFront()
    await a.waitForFunction(text=>Array.from(document.querySelectorAll('#residents .visited small')).some(el=>el.textContent.includes(text)),two,{timeout:8000})
    await a.click('#clearBook')
    await a.click('#confirmClear')
    await b.bringToFront()
    await b.waitForFunction(()=>document.querySelector('#found').textContent==='0 / 5',null,{timeout:8000})
    assert.equal(await b.locator('#residents .visited').count(),0)
    assert.deepEqual(errors,[])
    console.log('PASS two-way conversation sync and explicit reset')
  }
}finally{await browser.close()}
