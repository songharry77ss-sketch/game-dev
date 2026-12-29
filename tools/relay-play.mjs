// Drive the visible controls with a repeatable animation clock. This never
// reaches into game state. The route uses only movement, Shift and E.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {pathToFileURL} from 'node:url'
import {mkdirSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'

const opt=name=>process.argv.includes('--'+name)
const dev=opt('dev'),web=opt('web'),phone=opt('phone')
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',watch:null,hmr:false,port:5202}}):null
await server?.listen()
const url=dev?server.resolvedUrls.local[0]:web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href
const browser=await chromium.launch({channel:'chrome',timeout:120000})
const directory='tools/relay'+(phone?'-phone':'')
mkdirSync(directory,{recursive:true})
try{
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:720},
    reducedMotion:'reduce',hasTouch:phone,acceptDownloads:true})
  if(!dev&&!web)await context.setOffline(true)
  const p=await context.newPage()
  const touch=phone?await context.newCDPSession(p):null
  p.setDefaultTimeout(80000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))})
  p.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,300));console.log(errors.at(-1))}})
  p.on('request',r=>{if(!dev&&!web&&/^https?:/.test(r.url()))errors.push(r.url())})
  await p.addInitScript(hq=>{
    localStorage.setItem('gangnam:quality',hq?'high':'low')
    localStorage.setItem('gangnam:mute','1')
    const raf=window.requestAnimationFrame.bind(window)
    let time=1000,frozen=false,next
    window.requestAnimationFrame=fn=>{
      if(!frozen)return raf(()=>fn(time))
      next=fn
      return 1
    }
    window.freeze=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.run=frames=>{for(let j=0;j<frames;j++)next(time+=1000/15)}
  },opt('high'))
  const load=async()=>{
    await p.goto(url)
    await p.waitForSelector('#loader',{state:'hidden'})
    await p.waitForTimeout(700)
    await p.evaluate(()=>freeze())
  }
  const press=k=>p.keyboard.press(k)
  const shot=async name=>p.screenshot({path:directory+'/'+name+'.jpg',quality:94})
  const wait=seconds=>p.evaluate(n=>run(n),Math.round(seconds*15))
  // Deliver simultaneous fingers to the game's touch targets. The clock
  // advances only once every required pointer is actually down.
  const keys=async(chars,down)=>{
    if(!phone){
      for(const key of chars)await p.keyboard[down?'down':'up'](key)
      return
    }
    if(chars[0]==='Shift')return
    const touchPoints=[]
    if(down){
      for(const code of ['ShiftLeft',...[...chars].map(key=>'Key'+key.toUpperCase())]){
        const box=await p.locator('[data-key="'+code+'"]').boundingBox()
        assert(box,'Missing touch control '+code)
        touchPoints.push({id:touchPoints.length,x:box.x+box.width/2,y:box.y+box.height/2})
      }
    }
    await touch.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints})
  }
  const entry=async()=>{
    await p.click('#locals')
    await p.waitForSelector('#relayEntry')
    await shot('journal')
    await p.click('#relayEntry')
    await p.waitForSelector('#relayPage')
    await shot('ready')
  }
  const best=()=>p.evaluate(()=>Number(localStorage.getItem('gangnam:relay:v1')))
  await load()
  await entry()
  await p.click('#relayPlay')
  const route=[
    ['골목 라이버',['w',7.3]],['단소 연주자 만복',['s',8.4]],['래퍼 여울',['d',3.5]],
    ['캐스터 단비',['sd',4.8],['s',.7]],['오늘의 도사',['sa',1.7]]
  ]
  for(const [i,[name,...steps]] of route.entries()){
    await keys(['Shift'],true)
    for(const [chars,seconds] of steps){
      await keys(chars,true)
      if(!i){await wait(2);await shot('first')}
      await wait(seconds-(i?0:2))
      await keys(chars,false)
    }
    await keys(['Shift'],false)
    await wait(1)
    const goal=await p.innerText('#waypoint')
    const who=await p.isVisible('#talk')?await p.innerText('#talk strong'):''
    console.log('Target',goal,'Near',who)
    await shot('step'+i)
    assert.equal(who,name)
    if(phone)await p.tap('#talk')
    else await press('e')
    await wait(1)
    await shot('reply'+i)
    if(i<4){
      assert.equal(await p.innerText('#dialogue b'),name)
      assert.match(await p.innerText('#relayTimer b'),new RegExp((i+1)+' / 5'))
      assert((await p.innerText('#waypoint')).includes(route[i+1][0]))
    }
  }
  assert.equal(await p.isVisible('#relayPage[data-finish]'),true)
  assert.equal(await p.locator('#relayOrder .done').count(),5)
  assert.equal(await p.textContent('#found'),'5 / 5')
  const t=await best()
  assert(t>35&&t<36)
  console.log('Completed',t,'s')
  await p.click('#relayPhoto')
  await shot('record')
  const downloaded=p.waitForEvent('download')
  await p.click('#photoSave')
  const file=await downloaded
  await file.saveAs(directory+'/record-card.jpg')
  assert(statSync(directory+'/record-card.jpg').size>15000)
  await p.click('#photoBack')
  assert(await p.isVisible('#relayPage[data-finish]'))
  await p.click('#relayPlay')
  await wait(.5)
  assert.match(await p.innerText('#relayTimer b'),/0 \/ 5/)
  assert.equal(await p.textContent('#found'),'5 / 5')
  await press('j')
  const before=await p.innerText('#relayScore strong')
  await wait(2)
  assert.equal(await p.innerText('#relayScore strong'),before)
  await p.click('#relayPlay')
  await press('m')
  await p.click('#map')
  assert(await p.isVisible('#mapPage'))
  await p.click('#clearGoal')
  await wait(.2)
  assert.equal(await p.isVisible('#relayTimer'),false)
  assert.equal(await p.isVisible('#waypoint'),false)
  assert.equal(await p.isVisible('#locals'),true)
  await load()
  assert.equal(await best(),t)
  assert.equal(await p.textContent('#found'),'5 / 5')
  await entry()
  assert.match(await p.innerText('#relayScore small'),/0:35/)
  await p.click('#relayLeave')
  assert.equal(await p.locator('#residents .visited').count(),5)
  await p.click('#clearBook')
  await p.click('#confirmClear')
  assert.equal(await p.textContent('#found'),'0 / 5')
  assert.equal(await best(),t)
  assert.deepEqual(errors,[])
  console.log('PASS 5 meetings, score photo, restart, pause, map, best score, reload, independent reset')
}catch(err){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:directory+'/error.jpg',quality:92,timeout:8000}).catch(()=>{})
  throw err
}finally{await browser.close();await server?.close()}
