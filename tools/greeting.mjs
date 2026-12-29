// Rehearse a walk, a camera call and a travel photo using player controls.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const flag=name=>process.argv.includes('--'+name)
const phone=flag('phone'),dev=flag('dev'),web=flag('web')
const out='tools/greetings/'+(dev?'dev':web?'web':'offline')+(phone?'-phone':'')
mkdirSync(out,{recursive:true})
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5252,hmr:false,watch:null}}):null
await server?.listen()
const url=server?.resolvedUrls.local[0]??(web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href)
const b=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await b.newPage({viewport:phone?{width:540,height:960}:{width:1600,height:900},
    isMobile:phone,hasTouch:phone,offline:!dev&&!web,deviceScaleFactor:phone?1.75:1})
  page.setDefaultTimeout(85000)
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push('external request')})
  page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,440))})
  await page.addInitScript(()=>{
    for(const [k,v] of Object.entries({mute:1,quality:'high',night:0}))localStorage.setItem('gangnam:'+k,v)
    let step,frozen=false,time=1000
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(frozen){step=fn;return 1}return raf(()=>fn(time))}
    window.freeze=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.advance=([frames,save])=>{
      for(let i=0;i<frames;i++)step(time+=1000/24)
      if(save)return document.querySelector('#world').toDataURL('image/jpeg',.976).split(',')[1]
    }
  })
  await page.goto(url)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1630)
  await page.evaluate(()=>freeze())
  const step=async(n,shot)=>{
    const raw=await page.evaluate(args=>advance(args),[n,!!shot])
    if(shot)writeFileSync(out+'/'+shot+'.jpg',Buffer.from(raw,'base64'))
  }
  const key=k=>page.keyboard.press(k)
  const click=id=>phone?page.tap('#'+id):page.click('#'+id)
  const call=()=>phone?click('greet'):key('q')
  const screen=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:95})
  async function stripTest(tag){
    const mode=id=>page.getAttribute('#'+id,'aria-pressed')
    const baseline=await page.evaluate(()=>{
      const card=document.getElementById('postcard'),scene=document.getElementById('world')
      window.originalImage=card.toDataURL('image/jpeg',.929)
      return [scene.width,scene.height,document.body.classList.contains('night')]
    })
    const save=async name=>{
      const download=page.waitForEvent('download')
      await click('photoSave')
      const file=await download
      assert.match(file.suggestedFilename(),/^Gangnam-City-Four-\d+\.jpg$/)
      await file.saveAs(out+'/'+name+'.jpg')
    }
    const sample=()=>page.evaluate(()=>{
      const card=document.getElementById('postcard'),ctx=card.getContext('2d')
      const rgb=(x,y)=>Array.from(ctx.getImageData(x,y,6,6).data)
      return [0,1,2,3].map(i=>[rgb(317,395+405*i),rgb(718,365+405*i)])
    })
    assert.equal(await mode('fourCuts'),'false')
    const start=Date.now()
    await click('fourCuts')
    assert.equal(await mode('fourCuts'),'true',await page.innerText('#photoInfo'))
    assert.deepEqual(await page.locator('#postcard').evaluate(c=>[c.width,c.height]),[1080,1920])
    const duration=Date.now()-start
    const rows=await sample()
    assert.equal(new Set(rows.map(r=>JSON.stringify(r))).size,4)
    await save(tag+'-four')
    await screen(tag+'-panel')
    await click('photoMix')
    assert.equal(await mode('photoMix'),'true',await page.innerText('#photoInfo'))
    const half=await sample()
    await save(tag+'-split')
    await screen(tag+'-mix')
    const portion=async v=>page.locator('#splitAmount').evaluate((s,v)=>{
      s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))
    },v)
    await portion(0)
    const night=await sample()
    await portion(100)
    const day=await sample()
    assert.deepEqual(rows,baseline[2]?night:day)
    for(let i=0;i<4;i++){
      assert.notDeepEqual(night[i],day[i])
      assert.deepEqual(half[i],[day[i][0],night[i][1]])
    }
    await portion(37)
    await click('fourCuts')
    assert.equal(await mode('fourCuts'),'false')
    assert.equal(await mode('photoMix'),'true')
    assert.equal(await page.inputValue('#splitAmount'),'37')
    await click('fourCuts')
    await click('photoMix')
    assert.deepEqual(await sample(),rows)
    await click('fourCuts')
    const restore=await page.evaluate(()=>{
      const card=document.getElementById('postcard'),scene=document.getElementById('world')
      const exact=window.originalImage===card.toDataURL('image/jpeg',.929)
      delete window.originalImage
      return [scene.width,scene.height,document.body.classList.contains('night'),exact,scene.getContext('webgl2').getError()]
    })
    assert.deepEqual(restore,[...baseline,true,0])
    console.log('PASS',out,tag,'4 views, lighting endpoints, slider, downloads, restore, click to preview',duration,'ms')
  }
  await key('p')
  await step(36)
  await screen('opening')
  assert.ok(await page.isEnabled('#greet'))
  const count=await page.innerText('#found')
  await call()
  await step(8,'start')
  assert.ok(await page.isDisabled('#greet'))
  await key('q')
  await step(13,'together')
  await screen('wave')
  if(phone)await click('snap')
  else await key('k')
  await step(1)
  assert.ok(await page.isVisible('#photoPage'))
  assert.equal(await page.innerText('#heading'),'여행 사진')
  await key('q')
  await step(10)
  const download=page.waitForEvent('download')
  await click('photoSave')
  await (await download).saveAs(out+'/friends.jpg')
  if(flag('strip'))await stripTest('day')
  await click('photoBack')
  for(const [id,n] of [[1,'manbok'],[2,'yeoul'],[3,'danbi'],[0,'full']]){
    if(phone)await page.locator('#lenses button').nth(id).tap()
    else await key(String(id))
    await step(4,n)
    assert.equal(await page.locator('#lenses button').nth(id).getAttribute('aria-pressed'),'true')
  }
  await step(24,'down')
  assert.ok(await page.isEnabled('#greet'))
  await step(97)
  await call()
  await step(22,'late')
  assert.ok(await page.isVisible('#greet'))
  await step(42)
  assert.ok(await page.isHidden('#greet'))
  assert.ok(await page.isHidden('#lenses'))
  await key('n')
  await key('p')
  await step(33)
  await call()
  await step(22,'streetlight')
  if(flag('strip')){
    if(phone)await page.locator('#lenses button').nth(3).tap()
    else await key('3')
    await step(2)
    await click('snap')
    await step(1)
    await stripTest('night')
    await click('photoBack')
    assert.equal(await page.locator('#lenses button').nth(3).getAttribute('aria-pressed'),'true')
  }
  await key('w')
  await step(5)
  assert.ok(await page.isHidden('#greet'))
  assert.equal(await page.innerText('#found'),count)
  if(flag('strip')){
    await click('snap')
    await step(1)
    assert.ok(await page.isVisible('#photoPage'))
    assert.ok(await page.isHidden('#fourCuts'))
    await click('photoBack')
  }
  await key('p')
  await step(2)
  assert.ok(await page.isEnabled('#greet'))
  assert.deepEqual(errors,[])
  console.log('PASS',out,'Q and touch, gestures, photo, lenses, late call, handoff, reset and journal')
}finally{await b.close();await server?.close()}
