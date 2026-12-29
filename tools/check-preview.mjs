// Offline QA for the two local review pages, including the actual video.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {existsSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

function probe(path,width,height,frames){
 const {streams}=JSON.parse(execFileSync('ffprobe',[
   '-v','error','-show_entries','stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,duration',
   '-of','json',path
 ],{encoding:'utf8',windowsHide:true}))
 assert.equal(streams.length,1)
 const [video]=streams
 assert.equal(video.codec_type,'video')
 assert.equal(video.width,width)
 assert.equal(video.height,height)
 assert.equal(video.r_frame_rate,'24/1')
 assert.equal(Number(video.nb_frames),frames)
 console.log(path,video)
 return video
}
const video=probe('강남 시티 그래픽 데모.mp4',1440,810,1295)
const clipPath='tools/acting/comparison.mp4'
const clip=probe(clipPath,1280,1440,204)
assert.equal(clip.codec_name,'h264')
assert.equal(Number(clip.duration),8.5)
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
 await page.context().setOffline(true)
 page.setDefaultTimeout(90000)
 const faults=[]
 page.on('pageerror',e=>faults.push(e.message))
 page.on('request',r=>{if(r.url().startsWith('http'))faults.push(r.url())})
 await page.goto(pathToFileURL('concepts/index.html').href)
 const urls=await page.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.href))
 for(const url of urls)assert.ok(existsSync(new URL(url)),url)
 await page.waitForFunction(()=>document.querySelector('video').readyState>0)
 assert.ok(Math.abs(await page.locator('video').evaluate(v=>v.duration)-60)<.1)
 assert.equal(await page.locator('video').getAttribute('src'),'../marketing/gangnam/stories.mp4')
 for(const width of [1440,1024,820,700,390,320]){
   await page.setViewportSize({width,height:880})
   for(const time of ['night','day']){
     await page.locator('button[data-time="'+time+'"]').click()
     const result=await page.evaluate(async()=>{
       const images=[...document.querySelectorAll('.compare img')]
       await Promise.all(images.map(i=>i.decode()))
       return [document.documentElement.scrollWidth===innerWidth,...images.map(i=>[i.naturalWidth,i.naturalHeight]),
         images[1].parentElement.href===images[1].src,images[1].src.split('/').pop()]
     })
     assert.deepEqual(result,[true,[1672,941],[1440,810],true,time==='day'?'exit.jpg':'evening.jpg'])
   }
   if(width===1440||width===390)await page.screenshot({path:'tools/acting/study-'+width+'.jpg',quality:93})
 }
 await page.setViewportSize({width:1440,height:900})
 await page.goto(pathToFileURL('강남 그래픽 비교.html').href)
 await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
 const stage=page.locator('#stage'), tabs=page.locator('#scenes button')
 assert.equal(await tabs.count(),8)
 assert.equal(await tabs.nth(3).getAttribute('aria-pressed'),'true')
 await stage.press('End')
 assert.equal(await stage.getAttribute('aria-valuenow'),'100')
 await stage.press('Enter')
 assert.equal(await stage.getAttribute('aria-valuenow'),'50')
 for(const i of [0,1,2,3,4,5,6,7]){
   await tabs.nth(i).click()
   assert.equal(await page.locator('.pair:not([hidden]) img').count(),2)
   if(i>=6)assert.deepEqual(await page.locator('.pair:not([hidden]) img').evaluateAll(els=>els.map(e=>[e.naturalWidth,e.naturalHeight])),[[1440,810],[1440,810]])
 }
 const exitTime=page.locator('#exitTime')
 assert.ok(await exitTime.isVisible())
 for(const state of ['day','night']){
   await exitTime.selectOption(state)
   const frames=await page.locator('.pair:not([hidden]) img').evaluateAll(async nodes=>{
     await Promise.all(nodes.map(img=>img.decode()))
     return nodes.map(img=>[img.naturalWidth,img.naturalHeight,img.src===img.dataset.day])
   })
   assert.deepEqual(frames,[[1440,810,state==='day'],[1440,810,state==='day']])
 }
 await page.locator('#info').click()
 assert.equal(await page.locator('tbody tr').count(),5)
 if(await page.locator('#openingWalk').count()){
   await page.locator('#openingWalk summary').click()
   const rails=page.locator('#startup .start-run')
   if(await rails.count()){
     assert.ok(await rails.count()>=2)
     for(const rail of await rails.all()){
       const label=await rail.locator('b').innerText()
       const n=Number(label.match(/· (\d+)회$/)?.[1])
       const ticks=await rail.locator('path').getAttribute('d')
       assert.equal((ticks.match(/M/g)??[]).length,n)
       assert.doesNotMatch(await rail.innerText(),/NaN|undefined/)
       console.log(label)
     }
     await page.locator('#startup').screenshot({path:'tools/arrival/comparison.png'})
   }
   const samples=await page.locator('#openingWalk li').allTextContents()
   assert.ok(samples.length)
   for(const line of samples){
     assert.match(line,/동행 \d+\.\d+ FPS · p95 \d+\.\d+ms/)
     assert.match(line,/초에 11m 이야기 도착/)
     assert.doesNotMatch(line,/NaN|undefined|–/)
   }
   await page.locator('#openingWalk summary').click()
 }
 if(await page.locator('#nightWalk').count()){
   await page.locator('#nightWalk summary').click()
   assert.ok(await page.locator('#nightWalk li').count()>=2)
   for(const line of await page.locator('#nightWalk li').allTextContents()){
     assert.match(line,/\d+\.\d+ FPS · p95 \d+\.\d+ms/)
     assert.match(line,/100ms 초과 \d+회/)
   }
   await page.locator('#nightWalk summary').click()
 }
 await page.locator('#close').click()
 const motion=page.locator('#motion'),source=page.locator('#source')
 const seek=page.locator('#seek'),play=page.locator('#play')
 async function layouts(moving){
   for(const [width,height] of [[1440,900],[1261,720],[1080,720],[961,600],[800,600],[844,390],[650,360],[568,320],[490,320],[390,844],[360,720],[320,655]]){
     await page.setViewportSize({width,height})
     const problems=await page.evaluate(moving=>{
       const problems=[]
       if(document.documentElement.scrollWidth!==innerWidth)problems.push('horizontal scroll')
       const rect=selector=>document.querySelector(selector).getBoundingClientRect()
       // In full-bleed photo mode the controls intentionally float over the image.
       const controls=['#scenes','#motion','#info','#mode']
       if(moving)controls.push('#stage','#jumps','#play','#seek','#stamp')
       else{
         if(getComputedStyle(document.querySelector('header')).position==='static')controls.push('#stage')
         const parent=rect('#mode'),child=rect('#exitTime')
         if(!child.width||child.left<parent.left||child.right>parent.right)problems.push('exit time clipped')
         for(const b of document.querySelectorAll('#mode button')){
           const r=b.getBoundingClientRect()
           if(Math.min(r.right,child.right)>Math.max(r.left,child.left))problems.push('exit time overlaps button')
         }
       }
       for(const [i,id] of controls.entries()){
         const a=rect(id)
         if(!a.width||!a.height||a.left<-.5||a.right>innerWidth+.5)problems.push('bounds '+id)
         for(const prev of controls.slice(0,i)){
           const b=rect(prev)
           if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&
              Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5)problems.push(id+' overlaps '+prev)
         }
       }
       const {width,height}=rect('#stage')
       if(Math.abs(width-height*16/9)>1)problems.push('stage aspect')
       return problems
     },moving)
     assert.deepEqual(problems,[],(moving?'Video ':'Photos ')+width+' × '+height+': '+problems.join(', '))
   }
 }
 async function frame(number){
   await page.waitForFunction(n=>{
     const v=document.querySelector('#source')
     return v.paused&&!v.seeking&&v.readyState>=2&&
       document.querySelector('#film').dataset.frame===String(n)&&
       document.querySelector('#seek').value===String(n)
   },number)
 }
 // Read the actual pixels on both sides of the divider against one decoded
 // source frame, independently of the viewer's cache or its playback state.
 async function compareCrop(percent){
   assert.equal(await stage.getAttribute('aria-valuenow'),String(percent))
   const error=await page.evaluate(percent=>{
     const film=document.querySelector('#film'),source=document.querySelector('#source')
     const w=film.width,h=film.height,cut=Math.round(w*percent/100)
     const reference=document.createElement('canvas')
     reference.width=w;reference.height=h*2
     const ctx=reference.getContext('2d')
     ctx.drawImage(source,0,0)
     const src=ctx.getImageData(0,0,w,h*2).data
     const actual=film.getContext('2d').getImageData(0,0,w,h).data
     let distance=0,samples=0
     for(let y=3;y<h;y+=9)for(let x=3;x<w;x+=11){
       const i=4*(y*w+x),j=i+(x>=cut?4*w*h:0)
       for(let c=0;c<3;c++){distance+=Math.abs(src[j+c]-actual[i+c]);samples++}
     }
     return distance/samples
   },percent)
   assert(error<2,'Frame mismatch at '+percent+'%, mean RGB error '+error)
 }
 await layouts(false)
 await page.setViewportSize({width:1440,height:900})
 assert(await page.locator('#transport').isHidden())
 assert.equal(await source.evaluate(v=>v.getAttribute('src').length),'data:video/mp4;base64,'.length+4*Math.ceil(statSync(clipPath).size/3))
 await motion.click()
 await page.waitForFunction(()=>{
   const v=document.querySelector('#source')
   if(v.error)throw Error(v.error.message)
   return !v.paused&&Number(document.querySelector('#film').dataset.frame)>0
 })
 assert.equal(await motion.getAttribute('aria-pressed'),'true')
 assert.equal(await page.locator('.pair:not([hidden])').count(),0)
 assert.equal(await page.locator('.stat.plain').count(),2)
 assert.deepEqual(await source.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,v.muted,v.loop]),[1280,1440,8.5,true,true])
 await play.click()
 await page.waitForFunction(()=>document.querySelector('#source').paused)
 for(const [i,n] of [0,36,72,108,144].entries()){
   const jump=page.locator('#jumps button').nth(i)
   await jump.click()
   await frame(n)
   assert.equal(await jump.getAttribute('aria-current'),'true')
   if(n===36)assert.match(await page.innerText('#motionTitle span'),/인사하는 손/)
   if(n===108)assert.match(await page.innerText('#motionTitle span'),/눈웃음과 손목/)
 }
 await seek.press('ArrowRight')
 await frame(145)
 await stage.press('Shift+ArrowLeft')
 await compareCrop(40)
 await stage.press('Home')
 await compareCrop(0)
 await stage.press('End')
 await compareCrop(100)
 await stage.press('Enter')
 await compareCrop(50)
 const box=await stage.boundingBox()
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
 await page.mouse.down()
 await page.mouse.move(box.x+box.width/4,box.y+box.height/2)
 await page.mouse.up()
 assert.equal(await stage.getAttribute('aria-valuenow'),'25')
 await seek.press('End')
 await frame(203)
 assert.match(await page.innerText('#motionTitle span'),/대화 중 시점 유지/)
 await seek.press('Home')
 await frame(0)
 assert.match(await page.innerText('#motionTitle span'),/보폭과 낙엽/)
 await stage.press('Space')
 await page.waitForFunction(()=>!document.querySelector('#source').paused&&Number(document.querySelector('#film').dataset.frame)>0)
 await stage.press('Space')
 await page.waitForFunction(()=>document.querySelector('#source').paused)
 await layouts(true)
 await stage.scrollIntoViewIfNeeded()
 const small=await stage.boundingBox()
 await page.touchscreen.tap(small.x+.75*small.width,small.y+small.height*.5)
 assert.equal(await stage.getAttribute('aria-valuenow'),'75')
 await page.locator('#jumps button').nth(1).tap()
 await frame(36)
 await seek.tap()
 await page.waitForFunction(()=>{
   const n=Number(document.querySelector('#seek').value)
   return n>90&&n<115&&document.querySelector('#film').dataset.frame===String(n)
 })
 await play.tap()
 await page.waitForFunction(()=>!document.querySelector('#source').paused)
 await motion.tap()
 assert(await source.evaluate(v=>v.paused))
 assert(await page.locator('#film').isHidden())
 assert.equal(await tabs.nth(7).getAttribute('aria-pressed'),'true')
 await motion.tap()
 await page.keyboard.press('Escape')
 assert.equal(await motion.getAttribute('aria-pressed'),'false')
 await motion.tap()
 await tabs.first().tap()
 assert(await source.evaluate(v=>v.paused))
 assert.equal(await page.locator('.stat.plain').count(),0)
 assert.equal(await page.locator('.pair:not([hidden]) img').count(),2)
 assert.deepEqual(faults,[])
 console.log('Offline videos, gallery links, eight photos, synchronized motion crops, seeking, touch and keyboard controls, benchmarks and layouts passed')
}finally{await browser.close()}
