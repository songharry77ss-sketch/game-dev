// Reply to the same quarrel, discovered during an unattended seed-9 run.
// Use the two actual autosave-format snapshots recorded by road-test --replay.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {unpack,SAVE_KEY} from '../src/save.js'
const path='studio/turns/road/',folder=path+'pair/'
mkdirSync(folder,{recursive:true})
const preview=process.argv.includes('--preview')
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const options={viewport:{width:432,height:768},deviceScaleFactor:preview?1:2.5,hasTouch:true,isMobile:true}
let index=0,first
const file=()=>folder+String(index++).padStart(4,'0')+'.jpg'
try{
  for(const key of ['argue','reconcile']){
    const raw=readFileSync(path+key+'.json','utf8'),w=unpack(raw).w
    const s=w.road.active
    assert.equal(s.effect,key)
    if(first){
      assert.equal(first.a,s.b);assert.equal(first.b,s.a)
      assert.equal(s.at-first.at,90)
      const card=await browser.newPage(options)
      await card.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
       <style>body{margin:0;display:grid;place-items:center;height:100vh;color:#fff6dc;background:radial-gradient(ellipse at 52% 43%,#283b34,#101b1a 73%);font-family:"Malgun Gothic",sans-serif}main{text-align:center;margin-top:-48px}small{font-size:15px;color:#f3c880;letter-spacing:1px}h1{font-size:26px;line-height:1.5;letter-spacing:-1.1px;margin:19px auto}span{font:15px Georgia;letter-spacing:4px;color:#cfba91}i{display:block;width:1px;height:32px;margin:18px auto;background:#a99a77;transform:rotate(22deg);box-shadow:6px -3px #a99a77}</style>
       <main><i></i><small>게임 속 90초 뒤</small><h1>두 사람이 다시 만났다</h1><span>02 / 02</span></main>`)
      const base=preview?path+'bridge.jpg':file()
      await card.screenshot({path:base,type:'jpeg',quality:96})
      if(!preview)for(let i=1;i<48;i++)copyFileSync(base,file())
      await card.close()
    }
    first=s
    const page=await browser.newPage(options),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(([k,d])=>{
      localStorage.setItem(k,d)
      const frames=[]
      let now=1000
      performance.now=()=>now
      window.requestAnimationFrame=f=>frames.push(f)
      window.tick=n=>{while(n-->0){now+=1000/24;frames.splice(0).forEach(f=>f(now))}}
    },[SAVE_KEY,raw])
    const tick=n=>page.evaluate(n=>window.tick(n),n)
    await page.goto(new URL('../에테르 섬.html',import.meta.url).href,{timeout:60000})
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(280)
    await tick(6)
    await page.locator('.watchStory').tap()
    await tick(12)
    await page.waitForTimeout(260)
    await page.locator('[data-act=pause]:visible').first().tap()
    for(let k=0;k<24*14;k++){
      await tick(1)
      if(k%72===12){
        const line=await page.locator('#witness .words').innerText()
        const beat=Math.floor(k/72)
        console.log(key,beat,line)
        if(beat<4)assert.equal(line,s.lines[beat])
        else assert.match(line,key==='argue'?/행복 −4/:/행복 \+8/)
        if(preview)await page.screenshot({path:path+key+beat+'.jpg',type:'jpeg',quality:92})
      }
      if(!preview)await page.screenshot({path:file(),type:'jpeg',quality:93})
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
if(!preview){
  assert.equal(index,720)
  const enc=spawnSync('ffmpeg',['-loglevel','error','-y','-framerate','24','-i',folder+'%04d.jpg','-frames:v',String(index),'-c:v','libx264','-crf','17','-threads','4','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','-an',path+'같은 나무 두 사람.mp4'],{stdio:'inherit'})
  assert.equal(enc.status,0)
}
