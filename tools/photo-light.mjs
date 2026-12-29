// Verify the daylight, night and mixed JPEGs using only normal game controls.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const flag=key=>process.argv.includes('--'+key)
const dev=flag('dev'),phone=flag('phone'),web=flag('web')
const server=dev?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5221,watch:null,hmr:false}}):null
await server?.listen()
const source=dev?server.resolvedUrls.local[0]:web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href
const out='tools/photo-light/'+(dev?'dev':web?'web':'offline')+(phone?'-phone':'')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const width=phone?390:1920,height=phone?844:1080
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce'})
  if(!web&&!dev)await ctx.setOffline(true)
  const p=await ctx.newPage(),faults=[]
  p.on('pageerror',e=>{faults.push(e.message);console.error(e.message.slice(0,170))})
  p.on('console',e=>{if(e.type()==='error'){faults.push(e.text());console.error(e.text().slice(0,420))}})
  p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(source).origin)faults.push(r.url())})
  p.setDefaultTimeout(90000)
  await p.addInitScript(()=>{
    for(const [k,v] of Object.entries({quality:'high',night:0,mute:1}))localStorage.setItem('gangnam:'+k,v)
    let frozen=false,render,clock=1000
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(!frozen)return raf(()=>fn(clock));render=fn;return 1}
    window.freeze=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.advance=n=>{for(let i=0;i<n;i++)render(clock+=1000/16)}
    // Sample away from the shared caption and the two-pixel divider.
    window.readCard=()=>{
      const el=document.querySelector('#postcard')
      const {width:w,height:h}=el,pixels=el.getContext('2d').getImageData(0,0,w,h).data
      const side=(l,r)=>{
        let hash=17,sum=0
        for(let j=0;j<h*.63;j+=3)for(let i=l;i<r;i+=3){
          const k=(w*j+i)*4
          sum+=pixels[k]+pixels[k+1]+pixels[k+2]
          hash=(Math.imul(hash,31)+pixels[k]+256*pixels[k+1]+65536*pixels[k+2])|0
        }
        return {hash,sum}
      }
      return [side(0,Math.floor(w*.49)),side(Math.ceil(w*.51),w)]
    }
    window.brandWidth=()=>{
      const canvas=document.querySelector('#postcard')
      const ctx=canvas.getContext('2d'),unit=Math.min(canvas.width,canvas.height)/720
      const width=Math.floor(140*unit),h=Math.floor(38*unit)
      const pixels=ctx.getImageData(Math.floor(34*unit),Math.floor(canvas.height-89*unit),width,h).data
      const columns=new Set()
      for(let j=0;j<h;j++)for(let i=0;i<width;i++){
        const k=(width*j+i)*4
        if(Math.min(pixels[k],pixels[k+1],pixels[k+2])>215)columns.add(i)
      }
      return columns.size / width
    }
  })
  await p.goto(source)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1600)
  await p.evaluate(()=>freeze())
  p.setDefaultTimeout(16000)
  const press=k=>p.keyboard.press(k)
  const activate=async id=>{
    if(phone)return p.tap('#'+id)
    await p.focus('#'+id)
    await press('Enter')
  }
  const move=n=>p.evaluate(n=>advance(n),n)
  const read=()=>p.evaluate(()=>readCard())
  const save=async(name)=>{
    const pending=p.waitForEvent('download')
    await activate('photoSave')
    const result=await pending
    assert.match(result.suggestedFilename(),/^Gangnam-City-\d+\.jpg$/)
    await result.saveAs(out+'/'+name+'.jpg')
    assert(statSync(out+'/'+name+'.jpg').size>25000)
  }
  const snap=async()=>{
    if(phone)await activate('snap')
    else await press('k')
    await move(1)
    await p.waitForSelector('#photoPage')
    const box=await p.locator('#photoSave').boundingBox()
    assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height)
    assert.equal(await p.isVisible('#photoMix'),true)
    assert.equal(await p.isVisible('#lightSplit'),false)
  }
  const check=async(label,isNight)=>{
    await snap()
    const original=await read()
    await activate('photoMix')
    await p.waitForSelector('#lightSplit')
    const mixed=await read()
    assert(await p.evaluate(()=>brandWidth())>.72,'Postcard title clipped on redraw')
    await p.screenshot({path:out+'/'+label+'-editor.jpg',quality:94})
    await p.focus('#splitAmount')
    await press('PageUp')
    assert.equal(await p.inputValue('#splitAmount'),'60')
    await save(label)
    await p.focus('#splitAmount')
    await press('End')
    const day=await read()
    await press('Home')
    const night=await read()
    assert.deepEqual(mixed,[day[0],night[1]])
    assert.deepEqual(original,isNight?night:day)
    assert(day[0].sum>night[0].sum*1.04,'Daylight should be brighter than night')
    await activate('photoMix')
    assert.deepEqual(await read(),original)
    assert(await p.evaluate(()=>brandWidth())>.72,'Original postcard title clipped on redraw')
    assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('gangnam:night'),document.body.classList.contains('night')]),[isNight?'1':'0',isNight])
    await activate('photoBack')
    assert.equal(await p.isVisible('#screen'),false)
    console.log('PASS',label,width,height,'original, slider endpoints, half pixels, download and time of day')
  }
  await press('p')
  await move(70)
  await check('exit',false)
  await press('r')
  await press('n')
  await move(6)
  await check('square',true)
  if(!phone){
    await press('t')
    await activate('startRace')
    await move(10)
    await snap()
    await activate('photoMix')
    await save('crossing')
    await activate('photoBack')
    await move(2)
    assert.match(await p.textContent('#eventLabel'),/1\s*\/\s*8\s+0:00.81/)
    console.log('PASS race timer paused while editing')
  }
  assert.deepEqual(faults,[])
}finally{await browser.close();await server?.close()}
