// Preview each conversation in the actual world. The position fixture exists
// only in this isolated local test page. No debug interface ships with the game.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const preview=process.argv.includes('--preview')
const journal=preview||process.argv.includes('--journal')
const folder=preview?'tools/portrait-preview':'src/journal'
if(journal)mkdirSync(folder,{recursive:true})
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5181,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({channel:'chrome',timeout:120000})
const faults=[]
try{
  const page=await browser.newPage({viewport:{width:1080,height:675}})
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,350))})
  await page.route('**/src/main.js',async route=>{
    const src=readFileSync('src/main.js','utf8').replace('let prior=0',`
      window.fixture=i=>{
        const who=actors[i]
        drive.syncLanding(who.x+.4,who.z-2.7,Math.PI)
        game.resetView()
        speak()
        window.isBlinking=()=>people.blinking(who)
        return who.name
      }
      let prior=0`)
    await route.fulfill({contentType:'text/javascript',body:src})
  })
  await page.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    const raf=requestAnimationFrame.bind(window)
    let next,time=1000,held=false
    window.requestAnimationFrame=cb=>{if(!held)return raf(()=>cb(time));next=cb;return 1}
    window.hold=async()=>{held=true;await new Promise(r=>raf(()=>raf(r)))}
    window.advance=n=>{for(let i=0;i<n;i++)next(time+=1000/24)}
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1250)
  await page.evaluate(()=>hold())
  await page.keyboard.press('r')
  await page.keyboard.press('h')
  for(const [step,id] of [0,1,2,3,4,0].entries()){
    if(step===5&&journal)break
    if(step===5)await page.keyboard.press('n')
    const name=await page.evaluate(i=>window.fixture(i),id)
    await page.evaluate(n=>{
      advance(n)
      for(let i=0;i<8&&isBlinking();i++)advance(1)
    },[35,41,29,27,37,30][step])
    console.log(name)
    assert.equal(await page.locator('#dialogue b').textContent(),name)
    if(journal){
      await page.screenshot({path:folder+'/'+id+'.jpg',quality:91,clip:{x:384,y:30,width:440,height:440}})
    }else await page.screenshot({path:'tools/character-'+step+'.jpg',quality:95})
  }
  assert.deepEqual(faults,[])
}finally{
  console.log('browser errors',faults)
  await browser.close()
  await server.close()
}
