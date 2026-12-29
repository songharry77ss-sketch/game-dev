// Real touch drag across the game's lighting editor, including narrow landscape screens.
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const dev=process.argv.includes('--dev')?await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5223,watch:null,hmr:false}}):null
const strip=process.argv.includes('--strip')
await dev?.listen()
mkdirSync("tools/photo-light",{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:360,height:740}})
if(!dev)await p.context().setOffline(true)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.addInitScript(()=>{localStorage.setItem('gangnam:mute','1');localStorage.setItem('gangnam:quality','low')})
await p.goto(dev?dev.resolvedUrls.local[0]:pathToFileURL('강남 드라이브.html').href)
await p.waitForSelector('#loader',{state:'hidden',timeout:70000})
await p.keyboard.press('r')
const cdp=await p.context().newCDPSession(p)
for(const [width,height] of [[320,580],[360,655],[390,844],[412,915],[470,820],[471,770],[480,320],[568,320],[667,375],[844,390],[932,430]]){
await p.setViewportSize({width,height});await p.waitForTimeout(250)
const limits=await p.evaluate(()=>{
 const b=document.querySelector('.brand').getBoundingClientRect()
 const nav=document.querySelector('nav').getBoundingClientRect()
 return [Math.round(nav.x-b.right),Math.round(innerWidth-nav.right),Math.round(b.height)]
})
if(strip){
  await p.keyboard.press('p')
  await p.tap('#greet')
  await p.waitForTimeout(710)
}
await p.tap('#snap',{timeout:9000})
await p.waitForSelector('#photoPage')
if(strip){
  await p.tap('#fourCuts')
  assert.equal(await p.getAttribute('#fourCuts','aria-pressed'),'true')
  assert.deepEqual(await p.locator('#postcard').evaluate(c=>[c.width,c.height]),[1080,1920])
}
await p.tap('#photoMix')
const slider=await p.locator('#splitAmount').boundingBox()
const y=slider.y+slider.height/2
const touch=(type,f)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x:slider.x+f*slider.width,y}]})
await touch('touchStart',.5)
await touch('touchMove',.6)
await touch('touchMove',.86)
await touch('touchEnd',.86)
const value=await p.inputValue('#splitAmount')
const view=await p.evaluate(()=>{
const b=document.querySelector('#photoSave').getBoundingClientRect(),panel=document.querySelector('#panel')
return [Math.round(innerHeight-b.bottom),panel.scrollHeight-panel.clientHeight,Math.round(document.querySelector('#postcard').getBoundingClientRect().height)]})
console.log(width,height,limits,view,value)
if([568,360,844].includes(width))await p.screenshot({path:'tools/photo-light/qa-'+(strip?'four-':'')+width+'.jpg'})
assert.ok(+value>=75)
assert.ok(limits[0]>=0&&limits[1]>=0&&limits[2]<37)
assert.ok(view[0]>=0&&view[1]===0)
if(height<500)assert.ok(view[2]>height*.46)
if(strip){
  assert(await p.evaluate(()=>['fourCuts','photoSave','close','photoMix'].every(id=>{
    const el=document.getElementById(id),box=el.getBoundingClientRect()
    return box.left>=0&&box.right<=innerWidth&&box.height>=37&&el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
  })))
  if(width===390){
    await p.setViewportSize({width:height,height:width})
    await p.tap('#fourCuts')
    assert.equal(await p.getAttribute('#fourCuts','aria-pressed'),'false')
    assert.equal(await p.getAttribute('#photoMix','aria-pressed'),'false')
    await p.tap('#fourCuts')
    assert.equal(await p.getAttribute('#fourCuts','aria-pressed'),'true')
    await p.setViewportSize({width,height})
  }
}
await p.tap('#photoBack')
await p.waitForSelector('#screen',{state:'hidden'})
if(strip)await p.keyboard.press('r')
}
assert.deepEqual(errors,[])
}finally{await browser.close();await dev?.close()}
