import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,answerPrayer,advance} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const server=await createServer({server:{host:'127.0.0.1',port:5463,strictPort:true,hmr:false,watch:{ignored:['**/studio/**','**/publish**/**']}},logLevel:'error'})
await server.listen()
const url=server.resolvedUrls.local[0]
const baseline=process.argv.includes('baseline')
const out='studio/observe/'+(baseline?'before-':'')+'age-follow-'
mkdirSync('studio/observe',{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  page.setDefaultTimeout(25000)
  const failures=[]
  page.on('pageerror',e=>{failures.push(e.message);console.log(e.message.slice(0,90))})
  const w=createWorld(228)
  advance(w,14);answerPrayer(w,9,'grant');advance(w,100)
  await page.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    if(sessionStorage.reset){localStorage.setItem(key,sessionStorage.reset);sessionStorage.removeItem('reset')}
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.00001){
      const d=Math.min(.125,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,pack(w,{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const click=id=>page.locator('[data-act="'+id+'"]').first().click()
  const snap=async name=>{await page.waitForTimeout(180);await tick(.075);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const text=()=>page.locator('#witness').innerText()
  await page.goto(url);await page.waitForTimeout(350);await tick(.5)
  await page.evaluate(async()=>{
    const {Island}=await import('/src/map.js')
    const sync=Island.prototype.sync
    const frame=Island.prototype.frameScene
    window.framesHere=[]
    Island.prototype.sync=function(w,...args){
      const current=this.people.get(this.focus)
      const before=current&&{x:current.x,y:current.y,action:current.action}
      const era=this.era
      sync.call(this,w,...args)
      if(era!==this.era&&before){
        const after=this.people.get(this.focus)
        window.jump={time:w.time,from:[before.action,before.x,before.y],to:[after.action,after.x,after.y],distance:Math.hypot(after.x-before.x,after.y-before.y)}
      }
    }
    Island.prototype.frameScene=function(dt){
      frame.call(this,dt)
      const a=this.people.get(9),s=this.base*this.zoom
      window.framesHere.push([this.era,a.action,Math.round((a.x-this.x)*s+this.w/2),Math.round((a.y-this.y)*s+this.h/2)])
    }
  })
  await click('people');await click('person:9');await page.locator('#layer [data-act="witness:9"]').click()
  await tick(.5);await click('speed:1')
  await tick(7.875);await page.screenshot({path:out+'before.png'})
  for(let i=0;i<18;i++){
    await tick(.125)
    if(i===0)await page.waitForTimeout(280)
    if([1,3,6,11,17].includes(i))await page.screenshot({path:out+i+'.png'})
  }
  await click('pause')
  const track=await page.evaluate(()=>({jump:window.jump,frames:window.framesHere.slice(-21)}))
  console.log(track)
  assert(track.jump)
  if(!baseline)assert(track.frames.filter(a=>a[0]===1).every(a=>a[1]==='build'&&a[2]>=0&&a[2]<=390&&a[3]>=0&&a[3]<=844))
  assert.deepEqual(failures,[])
}finally{await browser.close();await server.close()}
