// Repeat a walking route with normal keys and pointer drags at a fixed
// time step. The development server and the shipped game take the same path.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {pathToFileURL} from 'node:url'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const flag=name=>process.argv.includes('--'+name)
const before=flag('before'),offline=flag('offline'),web=flag('web')
const root='tools/checkpoints/20261227-0318'
const out='tools/urban/'+(before?'before':offline?'offline':web?'web':'after')
mkdirSync(out,{recursive:true})
const dev=offline||web?null:await createServer({logLevel:'error',
 server:{host:'127.0.0.1',port:5216,watch:null,hmr:false},
 plugins:[{name:'urban-checkpoint',enforce:'pre',
  transformIndexHtml:{order:'pre',handler(html){return before?readFileSync(root+'/index.html','utf8'):html}},
  transform(src,path){
    const file=path.match(/\/src\/([\w-]+\.(?:js|css))$/)
    if(before&&file&&!path.includes('/node_modules/')&&existsSync(root+'/src/'+file[1]))
      return readFileSync(root+'/src/'+file[1],'utf8')
  }}]})
await dev?.listen()
const url=offline?pathToFileURL('강남 드라이브.html').href:web?'http://127.0.0.1:3000/':dev.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const p=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'})
  p.setDefaultTimeout(85000)
  if(offline)await p.context().setOffline(true)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,480))})
  p.on('console',m=>{if(m.type()==='error'){
    errors.push(m.text());console.error(m.text().slice(0,1220))
  }})
  p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push(r.url())})
  await p.addInitScript(()=>{
    localStorage.setItem('gangnam:mute','1')
    localStorage.setItem('gangnam:quality','high')
    let clock=1000,render,paused=false
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(!paused)return raf(()=>fn(clock));render=fn;return 1}
    window.hold=async()=>{paused=true;await new Promise(r=>raf(()=>raf(r)))}
    window.tick=n=>{
      if(n===0)render(clock)
      for(let i=0;i<n;i++)render(clock+=1000/16)
    }
    window.photo=n=>{
      tick(n)
      return document.querySelector('#world').toDataURL('image/jpeg',.965).split(',')[1]
    }
  })
  await p.goto(url)
  await p.waitForFunction(()=>document.querySelector('#loader').hidden||document.querySelector('#progress').textContent.includes('가속'))
  assert.deepEqual(errors,[])
  await p.waitForTimeout(1550)
  await p.evaluate(()=>hold())
  const press=k=>p.keyboard.press(k)
  const advance=n=>p.evaluate(n=>tick(n),n)
  const turn=async(x,y=0)=>{
    await p.mouse.move(730,398)
    await p.mouse.down()
    await p.mouse.move(730+x,398+y,{steps:3})
    await p.mouse.up()
  }
  const shot=async(name,n=0)=>{
    const data=Buffer.from(await p.evaluate(n=>photo(n),n),'base64')
    assert.ok(data.length>55000)
    writeFileSync(out+'/'+name+'.jpg',data)
    console.log(name,data.length)
  }
  await press('h')
  await press('r')
  await shot('square',3)
  await turn(-294,-46)
  await shot('shops',8)
  await turn(-70,-115)
  await shot('glass',1)
  await press('n')
  await shot('office')
  await turn(70,115)
  await shot('windows')
  await press('n')
  await press('r')
  await p.keyboard.down('Shift')
  await p.keyboard.down('s')
  await advance(81)
  await p.keyboard.up('Shift')
  await p.keyboard.up('s')
  await advance(16)
  await turn(-217,-42)
  await shot('cafe',1)
  await press('n')
  await shot('night')
  await press('n')
  await press('p')
  await shot('exit',64)
  await press('n')
  await shot('evening')
  await press('n')
  await press('t')
  await p.focus('#startRace')
  await press('Enter')
  await shot('crossing',4)
  await p.keyboard.down('w')
  await shot('drive',24)
  await p.keyboard.up('w')
  assert.deepEqual(errors,[])
}finally{await browser.close();await dev?.close()}
