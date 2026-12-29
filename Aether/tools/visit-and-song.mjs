import { chromium } from 'playwright'
import { existsSync,mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const b=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
mkdirSync('studio/shots',{recursive:true})
let errors=[]
try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  p.on('pageerror',e=>errors.push(String(e.message).slice(0,160)))
  p.setDefaultTimeout(24000)
  await p.addInitScript(()=>{
    const orig=AudioBufferSourceNode.prototype.start
    const stop=AudioBufferSourceNode.prototype.stop
    window.takes=[]
    window.ended=[]
    AudioBufferSourceNode.prototype.start=function(...args){
      window.takes.push(this.buffer?.duration||0)
      return orig.apply(this,args)
    }
    AudioBufferSourceNode.prototype.stop=function(...args){
      window.ended.push(this.buffer?.duration||0)
      return stop.apply(this,args)
    }
  })
  await p.goto(url)
  const tap=async id=>p.locator('[data-act="'+id+'"]').first().tap()
  const snap=async n=>p.screenshot({path:'studio/shots/'+n+'.png'})
  await tap('pause')
  await tap('people');await tap('person:1');await tap('direct:bolt:1')
  await tap('speed:1')
  await p.locator('#tracker').getByText(/병문안 .*곁을 지키는 중/).waitFor({state:'visible'})
  await snap('visit')
  await tap('pause')
  await tap('center')
  await tap('people');await tap('person:3');await tap('daily:3')
  await tap('doLife:3:sing')
  await tap('speed:1')
  await p.waitForFunction(()=>window.takes.some(s=>Math.abs(s-12)<.1))
  await p.locator('#tracker').getByText('노래하는 중').waitFor({state:'visible'})
  await p.waitForTimeout(950)
  await snap('solo')
  await tap('pause')
  await p.waitForFunction(()=>window.ended.some(s=>Math.abs(s-12)<.1))
  const result=await p.evaluate(()=>({takes:window.takes.filter(x=>x>6),stops:window.ended}))
  console.log(result)
  assert.deepEqual(errors,[])
}finally{await b.close()}
