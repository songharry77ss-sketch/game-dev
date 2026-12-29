// Meet, invite, take a postcard and part ways on a real keyboard or touch screen.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const flag=name=>process.argv.includes('--'+name)
const phone=flag('phone'),dev=flag('dev'),web=flag('web')
const story=flag('story')
const front=flag('front')||story
const out='tools/company/'+(dev?'dev':web?'web':'offline')+(phone?'-phone':'')+(story?'-story':front?'-front':'')
mkdirSync(out,{recursive:true})
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5254,hmr:false,watch:null}}):null
await server?.listen()
const url=server?.resolvedUrls.local[0]??(web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href)
const b=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1920,height:1080},
    isMobile:phone,hasTouch:phone,offline:!dev&&!web,deviceScaleFactor:phone?2:1})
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
  const invite=()=>phone?click('together'):key('q')
  const screen=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:95})
  const visible=id=>page.isVisible('#'+id)
  const describe=async()=>console.log(await page.evaluate(()=>['talk','together','found','dialogue','street'].map(id=>{
    const el=document.getElementById(id);return el.offsetHeight?el.innerText.replaceAll('\n',' '):'-'
  })))
  page.setDefaultTimeout(16000)
  const paired=async()=>await page.getAttribute('#together','data-walking')!==null
  const touch=phone?await page.context().newCDPSession(page):null
  async function forward(held){
    if(!phone)return held?page.keyboard.down('w'):page.keyboard.up('w')
    const {x,y,width,height}=await page.locator('[data-key="KeyW"]').boundingBox()
    await touch.send('Input.dispatchTouchEvent',{type:held?'touchStart':'touchEnd',
      touchPoints:held?[{id:7,x:x+width*.5,y:y+height*.5}]:[]})
  }
  const meet=async()=>{
    await forward(true)
    for(let i=0;i<36;i++){
      await step(5)
      if(await visible('talk'))break
    }
    await forward(false)
    await step(5)
    await describe()
    assert.ok(await visible('talk'),'meet on foot')
    const name=await page.innerText('#talk strong')
    assert.equal(await visible('together'),false,'only after a conversation')
    if(phone)await click('talk')
    else await key('e')
    await step(15)
    await describe()
    await screen('talk-'+name)
    assert.ok(await visible('together'),'can invite '+name)
    await invite();await step(12)
    assert.equal(await paired(),true)
    assert.equal(await visible('dialogue'),false)
    return name
  }
  if(flag('intro')){
    let prev=0
    for(const n of [1,11,19,24,30,36,42,48,60,73,82,95,113,138,171,201]){
      await step(n-prev,'take'+n)
      prev=n
    }
    assert.deepEqual(errors,[])
    console.log('Checked tracking and traffic')
  }else{
  await key('p')
  await step(20,'bus')
  if(!flag('reset')){
    await step(61,'taxi')
    await step(33,'rail')
  }
  if(flag('reset'))await key('r')
  const friend=await meet()
  assert.equal(friend,flag('reset')?'단소 연주자 만복':'래퍼 여울')
  const count=await page.innerText('#found')
  console.log('invited',friend,count)
  const camera=()=>phone?click('cam'):key('c')
  if(front){
    await camera();await step(2,'switch')
    assert.match(await page.innerText('#notification'),/동행 정면/)
  }
  await forward(true)
  for(let i=1;i<=5;i++){
    await step(24,'pair'+i)
    await describe()
    assert.equal(await paired(),true,'friend walks with you '+i)
  }
  await screen('active')
  if(story){
    assert.ok((await page.innerText('#walkGoal')).includes('/11 m'))
    assert.ok(!await visible('dialogue'))
    for(let i=0;i<30&&!await visible('dialogue');i++)await step(6)
    const quote=await page.innerText('#dialogue span')
    console.log('walk',await page.innerText('#walkGoal'),quote)
    assert.equal(await page.innerText('#walkGoal'),'산책 완료')
    assert.equal(await page.innerText('#dialogue b'),friend)
    assert.match(await page.innerText('#lineCount'),/11 m 산책 · 수첩에 기록/)
    await step(16,'reaction')
    await screen('quote')
    if(phone)await click('snap')
    else await key('k')
    await step(2)
    await forward(false)
    assert.ok(await visible('quote'))
    assert.equal(await page.getAttribute('#quote','aria-pressed'),'true')
    await click('photoMix')
    const shot=page.waitForEvent('download')
    await click('photoSave')
    await (await shot).saveAs(out+'/memory.jpg')
    await click('photoBack')
    await step(6)
    assert.ok(await paired())
    await invite()
    await step(4)
    assert.ok(!await visible('dialogue'))
    if(phone)await click('locals')
    else await key('j')
    const card=page.locator('#residents .visited em')
    assert.ok((await card.innerText()).includes(quote))
    assert.match(await page.innerText('#walkTally strong'),/1 \/ 5/)
    assert.equal(await page.innerText('#found'),count)
    await screen('journal')
    async function savePass(n,target){
      const pending=page.waitForEvent('download')
      await click('walkPass')
      const file=await pending
      assert.equal(file.suggestedFilename(),'Gangnam-11m-'+n+'-of-5.jpg')
      await file.saveAs(out+'/'+target+'.jpg')
      const blobURL=await page.locator('#walkPass').evaluate(async(_,src)=>{
        const img=new Image()
        img.src=src
        await img.decode()
        return [img.naturalWidth,img.naturalHeight]
      },file.url())
      assert.deepEqual(blobURL,[1080,1920])
    }
    await savePass(1,'pass')
    await page.reload()
    await page.waitForSelector('#loader',{state:'hidden',timeout:90000})
    await page.evaluate(()=>freeze())
    await key('j')
    assert.ok((await card.innerText()).includes(quote))
    assert.ok(await visible('walkPass'))
    assert.ok(!(await page.innerText('#residents .visited small')).includes(quote))
    await click('clearBook')
    await click('keepBook')
    assert.ok((await card.innerText()).includes(quote))
    await click('clearBook')
    await click('confirmClear')
    assert.ok(!await visible('walkTally'))
    assert.ok(!await visible('walkPass'))
    assert.equal(await page.locator('#residents em:visible').count(),0)
    assert.equal(await page.evaluate(()=>localStorage.getItem('gangnam:encounters:v1')),null)
    assert.deepEqual(errors,[])
    // Complete-book layout fixture in this disposable profile only.
    // It is deliberately separate from the earned pass above.
    if(dev){
      await page.evaluate(()=>{
        const ids=['manbok','fortune','streamer','yeoul','danbi']
        localStorage.setItem('gangnam:encounters:v1',JSON.stringify({
          ...Object.fromEntries(ids.map(name=>[name,1])),_walks:ids
        }))
      })
      await page.reload()
      await page.waitForSelector('#loader',{state:'hidden',timeout:90000})
      await key('j')
      assert.equal(await page.locator('#residents em:visible').count(),5)
      await savePass(5,'fixture-complete')
    }
    assert.deepEqual(errors,[])
    console.log('PASS',out,'11 m story, quote, 1080x1920 walk pass, journal, reload, cancel and clear')
  }else{
  await forward(false)
  await step(28,'pause')
  await screen('paused')
  if(front){
    if(phone)await page.evaluate(()=>{
      window.shutterCount=0
      document.querySelector('#snap').addEventListener('click',()=>shutterCount++)
    })
    const move=async length=>{
      const {width,height}=page.viewportSize()
      const x=width*.5,y=height*.47
      if(phone){
        const drag=(type,dx)=>touch.send('Input.dispatchTouchEvent',{type,
          touchPoints:dx===undefined?[]:[{id:3,x:x+dx,y}]})
        await drag('touchStart',0)
        for(let i=1;i<=6;i++)await drag('touchMove',length*i/6)
        await drag('touchEnd')
      }else{
        await page.mouse.move(x,y);await page.mouse.down()
        await page.mouse.move(x+length,y,{steps:6});await page.mouse.up()
      }
    }
    await move(-75)
    await step(8,'turn')
    await move(75)
    await step(8,'center')
  }
  if(phone)await click('snap')
  else await key('k')
  await step(2)
  await screen('photo')
  if(front&&phone)assert.equal(await page.evaluate(()=>shutterCount),1)
  assert.ok(await visible('photoPage'))
  assert.ok(!await visible('fourCuts'))
  if(front){
    const start=performance.now()
    await click('photoMix')
    console.log('first light split',Math.round(performance.now()-start),'ms')
    assert.equal(await page.getAttribute('#photoMix','aria-pressed'),'true')
    await screen('split')
  }
  const download=page.waitForEvent('download')
  await click('photoSave')
  await (await download).saveAs(out+'/portrait.jpg')
  await click('photoBack')
  if(phone)await click('time')
  else await key('n')
  await forward(true)
  await step(44,'night')
  await forward(false)
  await step(24)
  await describe()
  assert.ok(await paired())
  if(front){
    for(const [name,label] of [['wide','넓은'],['eyes','1인칭'],['chase','추적'],['return','동행 정면']]){
      await camera();await step(4,name)
      assert.ok((await page.innerText('#notification')).includes(label))
      assert.ok(await paired())
    }
  }
  await invite();await step(15,'goodbye')
  assert.ok(!await paired())
  await step(24)
  assert.equal(await page.innerText('#found'),count)
  await key('p');await step(4)
  assert.ok(!await visible('together'))
  assert.deepEqual(errors,[])
  console.log('PASS',out,'E + Q, walk, pause, single postcard, night, goodbye, journal, exit')
  }
  }
}finally{await b.close();await server?.close()}
