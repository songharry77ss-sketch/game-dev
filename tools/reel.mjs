// Offline walkthrough. Each frame is drawn by the delivered game at dt = 1/24.
// The realtime benchmark runs separately with the native animation clock.
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true,timeout:120000})
const tab=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
tab.on('pageerror',e=>errors.push(e.message))
tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
let output
try{
 await tab.context().setOffline(true)
 await tab.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    const native=requestAnimationFrame.bind(window)
    let frozen=false,frame=null,now=0
    window.requestAnimationFrame=(fn)=>{
      if(!frozen)return native(t=>{now=t;fn(t)})
      frame=fn
      return 1
    }
    window.begin=async()=>{
      frozen=true
      await new Promise(r=>native(()=>native(r)))
      if(!frame)throw new Error('No render callback')
    }
    window.drawNext=(n)=>{
      const input=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
      const tap=code=>{input(code,true);input(code,false)}
      if(n<0){
        if(n===-430)tap('KeyP')
        if(n===-238){tap('KeyP');tap('Digit1')}
        if(n===-174)tap('Digit3')
        if(n===-110)tap('Digit2')
        if(n===-45)input('KeyW',true)
        if(n===-34){input('KeyW',false);tap('KeyE')}
      }
      if(n===0)tap('KeyR')
      if(n===16)input('KeyW',true)
      if(n===120){input('KeyW',false);tap('KeyE')}
      if(n===181){tap('KeyR');tap('KeyG')}
      if(n===595){tap('KeyR');tap('KeyN')}
      if(n===604)input('KeyW',true)
      if(n===664)input('KeyW',false)
      if(n===728)tap('KeyP')
      now+=1000/24
      frame(now)
      const canvas=document.getElementById('world')
      return {image:canvas.toDataURL('image/jpeg',.933).split(',')[1],flight:document.querySelector('#flight').hidden?'':document.querySelector('#flight').textContent}
    }
 })
 await tab.goto(pathToFileURL('강남 드라이브.html').href,{timeout:120000})
 await tab.waitForSelector('#loader',{state:'hidden',timeout:120000})
 await tab.waitForTimeout(2000)
 await tab.evaluate(()=>window.begin())
 output=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-framerate','24','-i','-','-an','-threads','3','-vcodec','libx264','-pix_fmt','yuv420p','-crf','16','-preset','veryfast','-movflags','+faststart','강남 시티 그래픽 데모.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
 const ended=once(output,'exit')
 for(let i=-430;i<865;i++){
   if(i===613){await tab.mouse.move(800,400);await tab.mouse.down()}
   if(i>=613&&i<=703)await tab.mouse.move(800+179*(.5-.5*Math.cos((i-613)*Math.PI/90)),400)
   if(i===704)await tab.mouse.up()
   const frame=await tab.evaluate(n=>drawNext(n),i)
   const bytes=Buffer.from(frame.image,'base64')
   if(!output.stdin.write(bytes))await once(output.stdin,'drain')
   if(i%120===0)console.log(i,frame.flight,bytes.length)
   const still={'-400':'exit11','-324':'sidewalk','-252':'crossing','-200':'flute','-133':'caster','-68':'rapper','-11':'reply',10:'start',80:'approach',153:'meet',201:'dive',381:'canopy',630:'evening',716:'plaza',826:'after-dark'}[i]
   if(still)writeFileSync('tools/'+still+'.jpg',bytes)
   if(errors.length)throw Error(errors[0])
 }
 output.stdin.end()
 console.log('Encoded',await ended)
}finally{output?.stdin.end();await browser.close()}
