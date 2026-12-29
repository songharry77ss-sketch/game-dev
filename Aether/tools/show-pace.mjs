// Capture the portable game's real frames at normal playback speed, in a fresh browser.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createWorld} from '../src/sim.js'
import {pack,defaults,SAVE_KEY} from '../src/save.js'
const out='studio/turns/pace'
const frames=join(out,'frames')
mkdirSync(frames,{recursive:true})
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const preview=process.argv.includes('--preview')
const id=Number(process.argv[2])||3
const fps=24
const seconds=Number(process.argv[3])||7
const jpg=(k)=>join(frames,'f'+String(k).padStart(4,'0')+'.jpg')
try{
  const page=await browser.newPage({viewport:{width:960,height:540},serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(20000)
  await page.addInitScript(([key,seed])=>{
    localStorage.setItem(key,seed)
    let now=1000,r=514
    Math.random=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296)
    const q=[]
    window.requestAnimationFrame=f=>q.push(f)
    performance.now=()=>now
    window.frame=ms=>{now+=ms;q.splice(0).forEach(f=>f(now))}
  },[SAVE_KEY,pack(createWorld(277),{...defaults,music:false,sfx:false,paused:true,offline:false,speed:1})])
  await page.goto(new URL('../에테르 섬.html',import.meta.url).href,{timeout:60000})
  const tick=(dt=125)=>page.evaluate(t=>window.frame(t),dt)
  const act=async key=>{await page.locator('[data-act="'+key+'"]:visible').last().click();await tick()}
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  await page.waitForTimeout(390)
  await tick()
  await act('people')
  await act('person:'+id)
  await act('witness:'+id)
  for(let i=0;i<10;i++)await tick()
  await page.waitForTimeout(240)
  await page.locator('[data-act="pause"]:visible').first().click()
  const witness=page.locator('#witness')
  for(let k=0;k<fps*seconds;k++){
    await tick(1000/fps)
    if(k%fps===0)console.log(k/fps,(await witness.innerText()).split('\n').slice(-5))
    if(!preview||k%fps===0)await page.screenshot({path:preview?join(out,'sample-'+id+'-'+k/fps+'.jpg'):jpg(k),type:'jpeg',quality:94})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
if(!preview){
  const result=spawnSync('ffmpeg',['-loglevel','error','-y','-framerate',String(fps),'-i',join(frames,'f%04d.jpg'),'-frames:v',String(fps*seconds),'-c:v','libx264','-threads','3','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','-an',join(out,'섬의 걸음.mp4')],{stdio:'inherit'})
  assert.equal(result.status,0)
}
