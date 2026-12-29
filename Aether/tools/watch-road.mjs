// Only the camera is used. No god powers, scheduling or actor movement.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {pack,defaults,unpack,SAVE_KEY} from '../src/save.js'
import {createWorld} from '../src/sim.js'
import {readSlot} from './read-slot.mjs'
const out='studio/turns/road/'
const film=process.argv.includes('--film')
const fps=24
mkdirSync(out+'embers',{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const b=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
try{
  for(const [width,height] of film?[[432,768]]:[[390,844],[1280,720],[568,320]]){
    const phone=width<700
    const page=await b.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,deviceScaleFactor:film?2.5:1,serviceWorkers:'block'})
    page.setDefaultTimeout(18000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(([key,data])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,data)
      let now=1000,seed=514
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
      performance.now=()=>now
      const queue=[]
      window.requestAnimationFrame=f=>queue.push(f)
      window.tick=(n,ms)=>{while(n-->0){now+=ms;queue.splice(0).forEach(f=>f(now))}}
    },[SAVE_KEY,pack(createWorld(277),{...defaults,paused:true,music:false,sfx:false,offline:false})])
    const go=(n=1,ms=125)=>page.evaluate(([n,ms])=>window.tick(n,ms),[n,ms])
    const act=key=>{
      const button=page.locator('[data-act="'+key+'"]:visible').last()
      return phone?button.tap():button.click()
    }
    const snap=async tag=>{await page.waitForTimeout(240);await page.screenshot({path:out+width+'-'+tag+'.png'})}
    await page.goto(new URL('../에테르 섬.html',import.meta.url).href,{timeout:60000})
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(250)
    await go(3)
    await act('pause')
    if(film){
      await go(8)
      await act('witness')
      await page.waitForTimeout(260)
      const count=fps*18
      for(let k=0;k<count;k++){
        await go(1,1000/fps)
        if(k%48===0)console.log(k/fps,await page.locator('.words').last().innerText())
        await page.screenshot({path:out+'embers/'+String(k).padStart(4,'0')+'.jpg',type:'jpeg',quality:93})
      }
      const enc=spawnSync('ffmpeg',['-y','-loglevel','error','-framerate',String(fps),'-i',out+'embers/%04d.jpg','-frames:v',String(count),'-c:v','libx264','-threads','4','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','-an',out+'마지막 불씨.mp4'],{stdio:'inherit'})
      assert.equal(enc.status,0)
    }else{
      await go(35)
      for(let n=0;n<6&&!/마지막 불씨/.test(await page.locator('.watchStory').innerText());n++)await go(4)
      await snap('map')
      assert.match(await page.locator('.watchStory').innerText(),/마지막 불씨/)
      await act('witness')
      const lines=[]
      for(let i=0;i<28;i++){
        await go(4)
        const words=await page.locator('#witness .words').innerText()
        if(lines.at(-1)!==words)lines.push(words)
        if([0,6,13,19,24].includes(i))await snap('scene'+i)
      }
      console.log(width,lines)
      assert.ok(lines.some(l=>l.includes('불이 꺼져')))
      assert.ok(lines.some(l=>l.includes('빨간 점')))
      assert.ok(lines.some(l=>l.includes('살살 불어')))
      assert.ok(lines.some(l=>l.includes('손 좀 녹이자')))
      assert.ok(lines.some(l=>l.includes('행복 +4')))
      await go(136)
      await snap('next')
      await act('pause')
      await go(2)
      const raw=await readSlot(page),s=unpack(raw)
      assert.ok(s.w.road.serial>=1)
      assert.ok(s.w.logs.some(l=>l.text.includes('마지막 불씨')))
      assert.equal(s.w.casts,0)
      assert.equal(s.w.answers||0,0)
      assert.ok(JSON.parse(raw).positions[2].length>=20)
      await page.reload({timeout:60000})
      await go(3)
      assert.deepEqual(unpack(await readSlot(page)).w,s.w)
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await b.close()}
