// node tools/grain-capture.mjs [loopback URL] [--record] [--only=sow|harvest]
// By default encode six test frames per shot, verify and discard them.
// --record saves two uninterrupted, silent six-second gameplay takes.
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,renameSync,unlinkSync} from 'node:fs'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {readSlot} from './read-slot.mjs'
import {advance,createWorld,getPerson} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'

const args=process.argv.slice(2)
const record=args.includes('--record')
const url=new URL(args.find(a=>!a.startsWith('--'))||'http://127.0.0.1:5275/')
assert.equal(url.protocol,'http:')
assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
const out=fileURLToPath(new URL('../studio/grain/motion/',import.meta.url))
const fps=24,count=record?6*fps:6
const shots=[
  {key:'sow',id:12,who:'하늘',from:814,start:818,check:822,atWork:'씨를 뿌리는 중',
    words:'이제 비가 오면 좋겠어.',feeling:'차분함'},
  {key:'harvest',id:11,who:'서진',from:951,start:955,check:958,atWork:'수확하는 중',
    words:'하늘아, 네가 심은 게 다 익었어.',feeling:'슬픔'}
]
const only=args.find(arg=>arg.startsWith('--only='))?.slice(7)
if(only!==undefined)assert.ok(shots.some(s=>s.key===only),'Choose --only=sow or --only=harvest')
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const invoke=(cmd,args)=>execFileSync(cmd,args,{windowsHide:true,maxBuffer:20*1024*1024})
const started=performance.now()
const seconds=t=>((performance.now()-t)/1000).toFixed(2)

function encode(path){
  const child=spawn('ffmpeg',['-hide_banner','-v','error','-n','-nostdin','-xerror',
    '-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-threads','1','-i','pipe:0',
    '-filter_threads','1','-vf','scale=iw:ih:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','14','-movflags','+faststart',path],
    {windowsHide:true,stdio:['pipe','ignore','pipe']})
  let error=''
  child.stderr.on('data',s=>error+=s)
  child.stdin.on('error',e=>error+=e.message)
  const done=once(child,'close')
  return {
    async send(image){
      if(error)throw Error(error)
      if(!child.stdin.write(image))await once(child.stdin,'drain')
    },
    async finish(){
      child.stdin.end()
      const [code]=await done
      assert.equal(code,0,error)
    }
  }
}

function verify(path){
  const info=JSON.parse(invoke('ffprobe',['-v','error','-show_streams','-of','json',path]))
  assert.equal(info.streams.length,1)
  const v=info.streams[0]
  assert.deepEqual([v.codec_name,v.pix_fmt,v.width,v.height,v.avg_frame_rate,+v.nb_frames],
    ['h264','yuv420p',1080,1920,'24/1',count])
  assert.ok(Math.abs(+v.duration-count/fps)<.001)
  // Decode every frame. Check actual motion near the worker, away from HUD and text.
  const raw=invoke('ffmpeg',['-v','error','-xerror','-nostdin','-threads','2','-i',path,
    '-filter_threads','1','-vf','crop=480:640:300:460,scale=240:320,format=gray','-f','rawvideo','pipe:1'])
  const stride=240*320
  assert.equal(raw.length,count*stride)
  let peak=0,moving=0,hold=0,longest=0
  for(let i=1;i<count;i++){
    let changed=0
    for(let j=i*stride;j<(i+1)*stride;j++)if(Math.abs(raw[j]-raw[j-stride])>12)changed++
    if(changed>20){moving++;hold=0}
    else longest=Math.max(longest,++hold)
    peak=Math.max(peak,changed/stride)
  }
  console.log('Verified',count,'frames,',v.duration+'s,',moving,'moving intervals, longest hold',longest,'frames, peak',Math.round(peak*100)+'%')
  // The game holds individual drawing poses across multiple screen updates.
  // Retain its exact cadence and reject stationary footage or long freezes.
  assert.ok(moving>=(count-1)*.25&&peak>.01&&longest<fps,'Check worker motion')
  if(args.includes('--preview')){
    const jpeg=invoke('ffmpeg',['-v','error','-nostdin','-i',path,'-vf','scale=324:576','-frames:v','1',
      '-c:v','mjpeg','-q:v','3','-f','image2pipe','pipe:1'])
    console.log('preview='+jpeg.toString('base64'))
  }
}

async function take(browser,s){
  const target=join(out,s.key+'.mp4')
  if(record)assert.ok(!existsSync(target),'Refusing to replace an existing take: '+s.key)
  const draft=join(out,'.'+s.key+'-'+process.pid+'.mp4')
  const ctx=await browser.newContext({viewport:{width:432,height:768},isMobile:true,hasTouch:true,
    deviceScaleFactor:2.5,serviceWorkers:'block'})
  try{
    const w=advance(createWorld(228),s.from)
    assert.equal(getPerson(w,s.id).activity,s.key)
    const page=await ctx.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(30000)
    await page.addInitScript(([key,value,fps])=>{
      localStorage.setItem(key,value)
      let frame=0,id=0
      const callbacks=new Map()
      performance.now=()=>1000+frame*1000/fps
      window.requestAnimationFrame=callback=>{callbacks.set(++id,callback);return id}
      window.cancelAnimationFrame=n=>callbacks.delete(n)
      window.stepClock=frames=>{
        for(let i=0;i<frames;i++){
          frame++
          const pending=Array.from(callbacks.values())
          callbacks.clear()
          for(const callback of pending)callback(performance.now())
        }
      }
    },[SAVE_KEY,pack(w,{...defaults,paused:true,music:false,sfx:false,offline:false}),fps])
    await page.goto(url.href,{timeout:60000})
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(400)
    const tick=n=>page.evaluate(n=>window.stepClock(n),n)
    const tap=async(action,frames=6)=>{
      await page.locator('[data-act="'+action+'"]:visible').last().tap()
      if(frames)await tick(frames)
    }
    await tick(12)
    await tap('people')
    await tap('person:'+s.id)
    await tap('follow:'+s.id)
    await tap('witness:'+s.id)
    await tap('pause',0)
    // No camera or actor changes: the normal follow camera tracks the walk
    // from the restored instant to the field, one game frame at a time.
    await tick((s.start-s.from)*fps)
    const caption=async t=>{
      const [name,feeling,activity,line]=await page.locator('#witness .speech').evaluate(el=>
        ['b','i','.byline span','.words'].map(k=>el.querySelector(k).innerText.trim()))
      console.log(s.key,t,name,feeling,activity,line)
      assert.equal(name,s.who)
      assert.equal(activity,s.atWork)
      if(t===s.check||t===960){
        assert.ok(feeling.endsWith(s.feeling))
        assert.equal(line,s.words)
      }
    }
    await caption(s.start)
    const first=record?s.start:s.check
    if(!record)await tick((s.check-s.start)*fps)
    const video=encode(draft),begin=performance.now()
    try{
      for(let i=0;i<count;i++){
        if(i)await tick(1)
        const t=first+i/fps
        if(t===s.check||t===960)await caption(t)
        const frame=await page.screenshot({type:'jpeg',quality:98,scale:'device'})
        await video.send(frame)
        if((i+1)%48===0)console.log(s.key,i+1,'frames in',seconds(begin)+'s')
      }
    }finally{await video.finish()}
    console.log(s.key,'encoding',seconds(begin)+'s')
    if(!record){
      await tick((s.start+5-first)*fps-(count-1))
      await caption(s.start+5)
      await tick(fps)
    }else await tick(1)
    await tap('pause',0)
    const saved=unpack(await readSlot(page))
    assert.equal(saved.w.time,s.start+6)
    assert.equal(saved.prefs.paused,true)
    if(s.key==='sow')assert.equal(saved.w.homes[6].plot.farmerId,s.id)
    else{
      const event=saved.w.logs.find(e=>e.homeId===7)
      assert.deepEqual([event.time,event.sowerId,event.personId,event.food],[961,12,11,30])
    }
    assert.deepEqual(errors,[])
    verify(draft)
    if(record)renameSync(draft,target)
  }finally{
    await ctx.close()
    if(existsSync(draft))unlinkSync(draft)
  }
}

mkdirSync(out,{recursive:true})
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
try{
  for(const s of shots)if(!only||s.key===only)await take(browser,s)
  console.log(record?'Capture complete':'Trial only, no movies kept',seconds(started)+'s')
}finally{await browser.close()}
