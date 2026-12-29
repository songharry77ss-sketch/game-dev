// Observe a new ordinary island from an explicitly supplied local test URL.
// node tools/observe-ai.mjs --url=http://127.0.0.1:<port>/ --seed=277 [--film]
// --resume=N opens this tool's own unmodified save N (not the user's profile).
// --min=2 accepts scenes with at least two actual model-generated turns.
// A fixed capture clock controls only painting. The game and the local model
// own all requests, decisions, dialogue and walking. Never replay fake replies.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'
import {createWorld} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'

const args=process.argv.slice(2)
const opt=(name,fallback)=>args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??fallback
const num=(k,d)=>Number(opt(k,d))
const url=new URL(opt('url'))
const local=u=>['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&['http:','https:'].includes(u.protocol)
assert.ok(local(url),'A local test URL is required')
const take=opt('take','')
assert.ok(/^[a-zA-Z0-9_-]{0,40}$/.test(take))
const out=fileURLToPath(new URL('../studio/turns/generative/',import.meta.url))+(take?take+'/':'')
const scratch=out+'tmp/'
mkdirSync(scratch,{recursive:true})
process.env.TEMP=process.env.TMP=scratch
const seed=num('seed',277),resume=num('resume',-1),film=args.includes('--film'),fps=24
let seconds=num('seconds',23)
const min=num('min',2),limit=num('until',125)
assert.ok(Number.isInteger(seed)&&Number.isInteger(resume))
assert.ok(seconds>=20&&seconds<=45&&Number.isInteger(seconds))
assert.ok(Number.isInteger(min)&&min>=1&&min<=4)
const raw=resume>=0?readFileSync(scratch+'scene-'+resume+'.json','utf8'):
  pack(createWorld(seed),{...defaults,speed:1,paused:true,music:false,sfx:false,offline:false})
const init=unpack(raw)
const assertHandsOff=({w,prefs})=>{
  assert.equal(w.casts||0,0)
  assert.equal(w.answers||0,0)
  assert.equal(prefs.speed,1)
  assert.ok(w.people.every(p=>!p.ordered))
}
assertHandsOff(init)
const dir=film?out:scratch
const dump=(name,data)=>writeFileSync(dir+name+'.json',JSON.stringify(data,null,2))
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const network=[],errors=[],observed=[],dreams=new Map()
const rendered=[]
const person=(w,id)=>w.people.find(p=>p.id===id)
const noteDreams=w=>{
  for(const p of w.people)if(p.reverie?.thought){
    const key=p.id+':'+p.reverie.at
    if(!dreams.has(key))dreams.set(key,{id:p.id,name:p.name,seen:w.time,activity:p.activity,...p.reverie})
  }
}
try{
  const page=await browser.newPage({viewport:{width:432,height:768},deviceScaleFactor:film?2.5:1,isMobile:true,hasTouch:true,serviceWorkers:'block'})
  page.setDefaultTimeout(16000)
  page.on('pageerror',error=>errors.push(error.message))
  const networkRecord=(req,status)=>{
    if(!['fetch','xhr','eventsource'].includes(req.resourceType()))return
    const path=new URL(req.url()).pathname
    if(/\.(?:avif|webp|png|jpg|woff2|ogg|mp3|wav|m4a|js|css)$/i.test(path))return
    const item={path,method:req.method(),status}
    network.push(item)
    return item
  }
  page.on('response',async r=>{
    const req=r.request(),entry=networkRecord(req,r.status())
    if(entry?.path!=='/_island/think'||!r.ok())return
    try{
      const {mode,index,self}=req.postDataJSON()
      const {line,code,thought}=await r.json()
      Object.assign(entry,{mode,index,name:self?.name,code,line,thought})
    }catch{/* A cancelled inference need not have a body. */}
  })
  page.on('requestfailed',r=>networkRecord(r,r.failure()?.errorText||'failed'))
  await page.route('**/*',r=>{
    const target=new URL(r.request().url())
    return local(target)||['blob:','data:'].includes(target.protocol)?r.continue():r.abort()
  })
  await page.addInitScript(([key,save])=>{
    if(window===window.top&&localStorage.getItem(key)===null)localStorage.setItem(key,save)
    let now=1000,id=0
    const queue=new Map()
    performance.now=()=>now
    window.requestAnimationFrame=f=>{queue.set(++id,f);return id}
    window.cancelAnimationFrame=n=>queue.delete(n)
    window.paintNext=(count,dt)=>{
      while(count-->0){
        now+=dt
        const callbacks=[...queue.values()]
        queue.clear()
        callbacks.forEach(f=>f(now))
      }
    }
  },[SAVE_KEY,raw])
  const tick=(n=1,hz=fps)=>page.evaluate(([n,hz])=>window.paintNext(n,1000/hz),[n,hz])
  const tap=k=>page.locator('[data-act="'+k+'"]:visible').last().tap()
  const snap=k=>page.screenshot({path:dir+k+'.png'})
  // Re-selecting the current 1x speed persists an unmodified snapshot, even
  // when the periodic autosave would skip a short-lived meeting.
  const state=async()=>{
    await page.locator('[data-act="speed:1"]:visible').last().evaluate(b=>b.click())
    const raw=await readSlot(page)
    const saved=unpack(raw)
    assertHandsOff(saved)
    noteDreams(saved.w)
    return {raw,w:saved.w}
  }
  const witness=page.locator('#witness')
  const inspectMind=async(id,thought,key)=>{
    // This is a read-only look at "일상과 마음" between two captured frames.
    // Nothing is typed into the game. Close the sheet before the next frame.
    const speech=witness.locator('.speech[data-act="daily:'+id+'"]')
    if(!thought||!await speech.isVisible())return
    await speech.tap()
    try{
      const proof=page.locator('#layer .thoughtSource').locator('..').filter({hasText:thought}).first()
      if(!await proof.isVisible())return
      // Paint the portrait and update the sheet without advancing the scene.
      await page.evaluate(()=>window.paintNext(1,Infinity))
      await proof.evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}))
      await page.waitForTimeout(190)
      const text=await proof.innerText()
      if(!text.includes(thought)||!text.includes('로컬 AI'))return
      await snap(key)
      return {id,thought,text,image:key+'.png'}
    }finally{
      await page.locator('#layer header [data-act=close]').tap()
      await page.waitForTimeout(100)
    }
  }
  const caption=()=>witness.evaluate(el=>{
    const label=s=>el.querySelector(s)?.innerText||''
    return {id:+el.querySelector('.fateGate').dataset.target,auto:el.querySelector('[data-act=autoview]').getAttribute('aria-pressed')==='true',
      name:label('.byline b'),label:label('.byline span'),feeling:label('.byline i'),line:label('.words'),
      displayed:el.innerText.split('\n').filter(Boolean),
      fits:[...el.querySelectorAll('.byline,.words')].every(c=>c.clientWidth>=c.scrollWidth-1&&c.clientHeight>=c.scrollHeight-1)}
  })
  await page.goto(url.href,{timeout:90000})
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  await page.waitForTimeout(1000)
  await tick(7)
  if(init.prefs.paused)await tap('pause')
  let elapsed=0,chosen=null,skip=null,recheck=0
  const search=async()=>{
    // Before filming, advance at approximately wall-clock speed so a local
    // inference request can finish while the two walkers approach one another.
    while(elapsed<limit){
      const t=Date.now()
      const ready=await page.locator('.watchStory').evaluate(btn=>!btn.hidden&&btn.classList.contains('ready'))
      if(ready&&elapsed>=recheck||elapsed===0){
        const snap=await state(),scene=snap.w.road?.active
        if(scene?.dynamic&&scene.at!=null&&scene.since!==skip&&snap.w.time-scene.at<1)return snap
        if(scene?.at!=null)skip=scene.since
        recheck=elapsed+(scene?.at!=null?Math.max(1,scene.at+15-snap.w.time):1)
      }
      await tick(3,12)
      elapsed+=.25
      if(!args.includes('--fast'))await page.waitForTimeout(Math.max(0,250-(Date.now()-t)))
    }
  }
  while(elapsed<limit&&!chosen){
    const entry=await search()
    if(!entry)break
    const s=entry.w.road.active
    skip=s.since
    writeFileSync(scratch+'scene-'+s.at+'.json',entry.raw)
    console.log('Meeting',s.at,s.title,person(entry.w,s.a).name,person(entry.w,s.b).name)
    await page.locator('.watchStory').tap()
    await page.waitForTimeout(240)
    const frames=scratch+'frames-'+s.at+'/'
    if(film)mkdirSync(frames,{recursive:true})
    const timeline=[]
    seconds=num('seconds',23)
    const beats=['opening','reply','response','conclusion','result']
    const markers=new Map([...beats.map((tag,i)=>[.5+3*i,tag]),[16.5,'departure'],[seconds-1,'later']])
    const record={at:s.at,title:s.title,people:[s.a,s.b].map(id=>person(entry.w,id).name),timeline}
    observed.push(record)
    let verified=0
    for(let i=1;i<=fps*seconds;i++){
      const time=i/fps,t=Date.now()
      await tick()
      elapsed+=1/fps
      if(film){
        const frame=await page.screenshot({type:'jpeg',quality:93})
        const file=frames+String(i).padStart(4,'0')+'.jpg'
        writeFileSync(file,frame)
        rendered.push(file)
      }
      const tag=markers.get(time)
      if(tag){
        const point=await caption()
        const current=await state(),w=current.w,a=w.road?.active
        const visible=point.displayed.join(' ')
        const beat=beats.indexOf(tag)
        // A slow local model can keep the previous turn onscreen for a
        // further second. Move our checkpoints only. Never skip video frames.
        if(beat>0&&a?.since===s.since&&w.time-a.at<3*beat&&seconds<45){
          for(const [t,label] of [...markers].reverse())if(t>=time){
            markers.delete(t)
            markers.set(t+1,label)
          }
          seconds++
          continue
        }
        const gen=beat>=0&&beat<4&&a?.since===s.since&&a.generated?.[beat]===true
        const thought=gen?a?.insights?.[beat%2?'b':'a']:null
        if(gen&&point.line.includes(a.lines[beat]))verified++
        const fromResponse=!!gen&&network.some(n=>n.index===beat&&n.line===a.lines[beat]&&n.name===point.name)
        timeline.push({time,tag,...point,generated:!!gen,fromResponse,thought,thoughtVisible:!!thought&&visible.includes(thought),
          activity:person(w,point.id)?.activity,plan:person(w,point.id)?.experience?.plan,reverie:person(w,point.id)?.reverie})
        await snap('meeting-'+s.at+'-'+tag)
        console.log(time,tag,point.name,point.label,point.line,gen?'generated':'',thought||'')
        if(gen&&thought){
          const id=beat%2?a.b:a.a
          if(!record.minds?.some(proof=>proof.id===id)){
            const proof=await inspectMind(id,thought,'meeting-'+s.at+'-mind-'+id)
            if(proof){record.minds??=[];record.minds.push(proof)}
          }
        }
        if(tag==='result'){
          record.scene=a
          record.verified=verified
          record.reason=a?.since!==s.since?'Interrupted':!a.result?'Missing result':
            verified<min?'Too few generated lines':!point.line.includes(a.result)?'Result not on screen':
            timeline.some(row=>!row.auto||!row.fits)?'Caption or camera issue':null
          writeFileSync(scratch+'result-'+s.at+'.json',current.raw)
          if(record.reason){
            console.log('Rejected',s.at,record.reason)
            await tap('depart')
            await tick()
            break
          }
        }
      }
      if(!film&&!args.includes('--fast'))await page.waitForTimeout(Math.max(0,1000/fps-(Date.now()-t)))
      if(i===fps*seconds){
        const end=await state()
        writeFileSync(scratch+'end-'+s.at+'.json',end.raw)
        assert.ok(Math.abs(end.w.time-entry.w.time-seconds)<.05,'Game time drifted')
        assert.ok(timeline.every(t=>t.auto&&t.fits),'Autoview or captions changed')
        chosen={at:s.at,frames,end:end.w.time,casts:end.w.casts||0,answers:end.w.answers||0,verified}
      }
    }
    if(!chosen&&resume>=0)break
  }
  if(!chosen)await snap('no-scene')
  if(chosen){
    // Optional second shot of an independently formed goal. Leave the
    // original recording intact and move only the observation camera.
    const {w}=await state(),ids=w.people.map(p=>p.id)
    const active=w.people.filter(p=>p.reverie?.thought&&p.reverie.until>w.time+1)
    if(active.length){
      const focus=await caption()
      if(focus.auto){await tap('autoview');await tick()}
      for(const p of active.slice(0,4)){
        const start=await caption()
        const direct=ids.indexOf(p.id)-ids.indexOf(start.id)
        const offset=Math.abs(direct)<=ids.length/2?direct:direct-Math.sign(direct)*ids.length
        for(let i=0;i<Math.abs(offset);i++){await tap('neighbor:'+Math.sign(offset));await tick()}
        await tick(8)
        const point=await caption()
        if(point.id!==p.id)continue
        const proof=await inspectMind(p.id,p.reverie.thought,'reverie-'+p.id+'-mind')
        if(proof||point.displayed.join(' ').includes(p.reverie.thought)){
          await snap('reverie-'+p.id)
          chosen.reverie={id:p.id,name:p.name,generated:p.reverie,point,proof}
          break
        }
      }
    }
  }
  dump('observations',{seed:resume<0?seed:null,resume,start:init.w.time,chosen,observed,reveries:[...dreams.values()],network,errors})
  assert.ok(chosen,'No matching autonomous AI conversation. See observations.json')
  assert.deepEqual(errors,[])
  if(film){
    const cwd=chosen.frames,mp4='capture.mp4'
    const command=(exe,args)=>{const r=spawnSync(exe,args,{cwd,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout}
    command('ffmpeg',['-v','error','-y','-framerate',String(fps),'-start_number','1','-i','%04d.jpg','-frames:v',String(fps*seconds),
        '-c:v','libx264','-crf','17','-preset','veryfast','-threads','3','-pix_fmt','yuv420p','-movflags','+faststart','-an',mp4])
    const {streams}=JSON.parse(command('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames,avg_frame_rate,duration','-of','json',mp4]))
    assert.equal(streams.length,1)
    const info=streams[0]
    assert.deepEqual([info.width,info.height,info.codec_name,+info.nb_frames,info.avg_frame_rate],[1080,1920,'h264',fps*seconds,'24/1'])
    command('ffmpeg',['-v','error','-xerror','-threads','2','-i',mp4,'-f','null','-'])
    renameSync(cwd+mp4,out+'마을에서 들은 말.mp4')
    dump('media',info)
    if(!args.includes('--keep-frames'))for(const file of rendered)unlinkSync(file)
  }
  console.log('Verified',chosen.at,chosen.verified,'AI lines,',dreams.size,'life choices')
}finally{
  await browser.close()
}
