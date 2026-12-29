// Produce a single coded frame per pair. This keeps the blink and hand
// gestures in sync even while seeking on a phone or dragging the divider.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,renameSync} from 'node:fs'
const dir='tools/acting',fps=24,count=204
const opts={windowsHide:true,encoding:'utf8'}
const inputs=['tools/checkpoints/20261227-0342/강남 드라이브.html','강남 드라이브.html']
const browser=await chromium.launch({channel:'chrome',timeout:120000})
async function shoot(file,tag){
  const dest=dir+'/'+tag+'-frames'
  mkdirSync(dest,{recursive:true})
  const page=await browser.newPage({viewport:{width:1280,height:720},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,120))})
  await page.addInitScript(()=>{
    for(const [k,v] of Object.entries({mute:1,night:0,quality:'high'}))localStorage.setItem('gangnam:'+k,v)
    const raf=requestAnimationFrame.bind(window)
    let next,paused=false,time=1000
    window.requestAnimationFrame=fn=>{if(!paused)return raf(()=>fn(time));next=fn;return 1}
    window.freeze=async()=>{paused=true;await new Promise(r=>raf(()=>raf(r)))}
    window.tick=(n,save=false)=>{
      for(let i=0;i<n;i++)next(time+=1000/24)
      if(save)return document.querySelector('#world').toDataURL('image/jpeg',.972).split(',')[1]
    }
  })
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('#loader',{state:'hidden',timeout:100000})
  await page.waitForTimeout(1800)
  await page.evaluate(()=>freeze())
  const press=k=>page.keyboard.press(k)
  const advance=n=>page.evaluate(n=>tick(n),n)
  let index=0
  async function sequence(name,n){
    for(let j=0;j<n;j++){
      const frame=Buffer.from(await page.evaluate(()=>tick(1,true)),'base64')
      assert.ok(frame.length>45000)
      writeFileSync(dest+'/'+String(index++).padStart(3,'0')+'.jpg',frame)
    }
    console.log(tag,name,index)
  }
  await press('p')
  await advance(10)
  for(const [lens,name] of [[0,'전체'],[1,'만복'],[3,'단비'],[2,'여울']]){
    await press(String(lens))
    if(lens===1||lens===2){
      await press('q')
      if(tag==='after')assert.equal(await page.isDisabled('#greet'),true)
    }
    assert.match(await page.textContent('#lenses [aria-pressed=true]'),new RegExp(name))
    await sequence(name,36)
  }
  await press('p')
  await advance(52)
  await page.keyboard.down('w')
  // The new opening starts 3.65 metres closer to the plaza. Use a fixed
  // 125 ms input in both recordings, even if the prompt appears earlier.
  await advance(3)
  assert.ok(await page.isVisible('#talk'),tag+' should reach the speaker after 125 ms')
  assert.equal(await page.innerText('#talk strong'),'래퍼 여울')
  await page.keyboard.up('w')
  await advance(6)
  await press('e')
  await advance(1)
  assert.equal(await page.innerText('#dialogue b'),'래퍼 여울')
  await sequence('대화',60)
  assert.equal(index,count)
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  await shoot(inputs[0],'before')
  await shoot(inputs[1],'after')
}finally{await browser.close()}
const staged=dir+'/comparison.tmp.mp4'
const rolls=['before','after'].flatMap(tag=>['-threads','1','-framerate',String(fps),'-i',dir+'/'+tag+'-frames/%03d.jpg'])
execFileSync('ffmpeg',['-v','error','-nostdin','-y','-filter_complex_threads','1',...rolls,
  '-filter_complex','[0:v][1:v]vstack=inputs=2,scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
  '-an','-frames:v',String(count),'-threads','3','-c:v','libx264','-crf','17','-preset','veryfast','-g','24',
  '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',staged],opts)
const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',staged],opts))
assert.equal(streams.length,1)
const [v]=streams
assert.deepEqual([v.codec_name,v.width,v.height,v.pix_fmt,v.avg_frame_rate,+v.nb_frames,+v.duration],['h264',1280,1440,'yuv420p','24/1',204,8.5])
renameSync(staged,dir+'/comparison.mp4')
console.log('PASS 204 paired frames, 1280 x 720 per build')
