// Record the shipping walk with enough temporal resolution for a 1/3-speed
// insert. The game has no hooks for resetting or moving individual leaves.
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const source='강남 드라이브.html'
const out='tools/autumn',full=process.argv.includes('--full')
mkdirSync(out+'/raw',{recursive:true})
const browser=await chromium.launch({channel:'chrome',timeout:110000})
try{
  const page=await browser.newPage({offline:true,viewport:{width:2304,height:1296},deviceScaleFactor:1})
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,155))})
  page.on('pageerror',e=>errors.push(e.message.slice(0,225)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
  await page.addInitScript(()=>{
    for(const [name,v] of Object.entries({mute:1,night:0,quality:'high'}))localStorage.setItem('gangnam:'+name,v)
    let t=0,clock=1000,step,hold=false
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(!hold)return raf(()=>fn(clock));step=fn;return 1}
    window.stopClock=async()=>{hold=true;await new Promise(r=>raf(()=>raf(r)))}
    window.capture=n=>{
      while(t<n){step(clock+=1000/72);t++}
      const canvas=document.querySelector('#world')
      if(canvas.width!==2304||canvas.height!==1296)throw Error('Recording size changed')
      return canvas.toDataURL('image/jpeg',.983).split(',')[1]
    }
  })
  await page.goto(pathToFileURL(source).href)
  await page.waitForSelector('#loader',{state:'hidden',timeout:90000})
  await page.waitForTimeout(1650)
  await page.evaluate(()=>stopClock())
  await page.keyboard.press('p')
  const picks=[12,25,30,45,81,93,117,125,154,178,189,219,259,274,324,331,335,339,343,376,387,438,442,450,494,520,526,537,546,590]
  const frames=full?Array.from({length:600},(_,i)=>i+1):picks
  for(const n of frames){
    const bytes=Buffer.from(await page.evaluate(n=>capture(n),n),'base64')
    assert(bytes.length>115000)
    writeFileSync(out+'/raw/'+String(n).padStart(3,'0')+'.jpg',bytes)
    if(n%60===0)console.log(n)
  }
  assert.equal(await page.textContent('#lenses button[aria-pressed=true]'),'0전체')
  assert.deepEqual(errors,[])
  writeFileSync(out+'/'+(full?'recording':'survey')+'.json',JSON.stringify({
    frames,stepHz:72,width:2304,height:1296,
    sha256:createHash('sha256').update(readFileSync(source)).digest('hex')
  }))
  console.log('Verified',frames.length,'frames')
}finally{await browser.close()}
