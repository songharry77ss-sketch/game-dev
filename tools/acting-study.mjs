// Capture the same route from last night's checkpoint, Vite or the portable file.
// Chrome receives only ordinary key presses. No scene or actor is repositioned.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
const flag=n=>process.argv.includes('--'+n)
const dev=flag('dev'),old=flag('before'),web=flag('web'),phone=flag('phone')
const out='tools/acting/'+(old?'before':dev?'dev':web?'web':'after')+(phone?'-phone':'')
const source=pathToFileURL((old?'tools/checkpoints/20261227-0342/':'')+'강남 드라이브.html').href
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5258,hmr:false,watch:null}}):null
await server?.listen()
const url=dev?server.resolvedUrls.local[0]:web?'http://127.0.0.1:3000/':source
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await browser.newPage({viewport:phone?{width:720,height:1280}:{width:1440,height:810},
    deviceScaleFactor:phone?1.5:1,isMobile:phone,hasTouch:phone,offline:!dev&&!web})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,250))})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,620))}})
  await page.addInitScript(()=>{
    for(const [k,v] of Object.entries({mute:1,quality:'high',night:0}))localStorage.setItem('gangnam:'+k,v)
    const raf=window.requestAnimationFrame.bind(window)
    let next,clock=1000,still=false
    window.requestAnimationFrame=fn=>{if(!still)return raf(()=>fn(clock));next=fn;return 1}
    window.hold=async()=>{still=true;await new Promise(r=>raf(()=>raf(r)))}
    window.play=(steps,capture)=>{
      for(let i=0;i<steps;i++)next(clock+=1000/24)
      if(capture)return document.querySelector('#world').toDataURL('image/jpeg',.968).split(',')[1]
    }
  })
  await page.goto(url)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1650)
  await page.evaluate(()=>hold())
  const press=k=>page.keyboard.press(k)
  const step=n=>page.evaluate(n=>play(n,false),n)
  const activate=async id=>{
    if(phone)return page.tap('#'+id,{timeout:8000})
    await page.focus('#'+id)
    await press('Enter')
  }
  const card=async(name,show=false)=>{
    const title=await page.innerText('#dialogue span')
    await (phone?activate('snap'):press('k'))
    await step(1)
    assert.equal(await page.isVisible('#quote'),true)
    assert.equal(await page.innerText('#heading'),'인물 사진')
    assert.equal(await page.getAttribute('#quote','aria-pressed'),'true')
    const signature=()=>page.evaluate(()=>{
      const el=document.querySelector('#postcard'),c=el.getContext('2d')
      const data=c.getImageData(0,Math.floor(el.height*.6),el.width,Math.floor(el.height*.33)).data
      let h=0;for(let i=0;i<data.length;i+=24)h=Math.imul(h,31)+data[i]|0
      return h
    })
    const original=await signature()
    await activate('quote')
    assert.notEqual(await signature(),original)
    await activate('quote')
    assert.equal(await signature(),original)
    if(show)await page.screenshot({path:out+'/editor.jpg',quality:95})
    const saving=page.waitForEvent('download')
    await activate('photoSave')
    await (await saving).saveAs(out+'/'+name+'.jpg')
    if(show){
      await activate('photoMix')
      assert.notEqual(await signature(),original)
      await activate('photoMix')
      assert.equal(await signature(),original)
    }
    await activate('photoBack')
    assert.equal(await page.innerText('#dialogue span'),title)
    assert.equal(await page.isVisible('#quote'),false)
    console.log('PASS quote',name,title)
  }
  const shot=async(name,n)=>{
    const bytes=Buffer.from(await page.evaluate(n=>play(n,true),n),'base64')
    assert.ok(bytes.length>40000)
    writeFileSync(out+'/'+name+'.jpg',bytes)
    console.log(name,bytes.length)
  }
  await press('p')
  await shot('in-step',57)
  await press('1')
  await shot('manbok',11)
  await press('2')
  await shot('yeoul',42)
  await press('3')
  await shot('danbi',44)
  await press('p')
  await step(52)
  await page.keyboard.down('w')
  for(let n=0;n<85;n++){
    await step(1)
    if(await page.isVisible('#talk'))break
  }
  await page.keyboard.up('w')
  assert.ok(await page.isVisible('#talk'))
  await step(6)
  await press('e')
  await shot('greeting',13)
  assert.ok(await page.isVisible('#dialogue'))
  const actor=await page.innerText('#dialogue b')
  console.log(await page.innerText('#dialogue'))
  await shot('voice',9)
  await shot('thought',19)
  if(!old)await card('debut',true)
  await shot('rest',old?39:38)
  if(!old){
    assert.ok(await page.isVisible('#dialogue'))
    assert.equal(await page.innerText('#talk strong'),actor)
    assert.equal(await page.innerText('#lineCount'),'1 / 4')
    await page.screenshot({path:out+'/dialogue.jpg',quality:95})
  }
  await press('e')
  await shot('reply',21)
  if(!old){
    assert.equal(await page.innerText('#dialogue b'),actor)
    assert.equal(await page.innerText('#lineCount'),'2 / 4')
  }
  await press('n')
  await shot('streetlamps',11)
  if(!old){
    await card('encore')
    for(const [i,key] of [[3,'last-bus'],[4,'duet']]){
      if(phone)await activate('talk')
      else await press('e')
      await step(19)
      assert.equal(await page.innerText('#dialogue b'),actor)
      assert.equal(await page.innerText('#lineCount'),i+' / 4')
      await card(key)
    }
    assert.equal(await page.innerText('#talkAction'),'처음부터 보기')
    await press('e')
    await step(3)
    assert.equal(await page.innerText('#lineCount'),'1 / 4')
  }
  await press('r')
  await press('n')
  await page.keyboard.down('w')
  await step(68)
  await page.keyboard.up('w')
  await shot('passers',14)
  if(!old){
    await press('k')
    await step(1)
    assert.ok(!await page.isVisible('#quote'))
    assert.equal(await page.innerText('#heading'),'여행 사진')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await server?.close()}
