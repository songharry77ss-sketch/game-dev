// Find an unattended conversation which turns into a real decision, then
// replay the actual save at the start of that conversation in a fresh profile.
// node tools/observe-choice.mjs --scan --seeds=3 --seconds=300
// Pick the index in choices.json after scanning. Ranks can change across builds.
// node tools/observe-choice.mjs --replay --choice=3 --duration=28 [--film] [--portable]
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createWorld,advance} from '../src/sim.js'
import {defaults,pack,unpack,SAVE_KEY} from '../src/save.js'
import {readSlot} from './read-slot.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const folder=root+'studio/turns/choices/'
const work=folder+'tmp/'
mkdirSync(work,{recursive:true})
process.env.TEMP=process.env.TMP=work
const args=process.argv.slice(2),fps=24
const film=args.includes('--film'),portable=args.includes('--portable')
const option=(name,defaultValue)=>Number(args.find(arg=>arg.startsWith('--'+name+'='))?.split('=')[1]??defaultValue)
const at=option('choice',0)
const find=(w,id)=>w.people.find(p=>p.id===id)
const dump=(name,data)=>writeFileSync(folder+name,JSON.stringify(data,null,2))

// No actor state, economic values, jobs, relationships or events are injected.
// Reuse the full village simulation and the same walk/arrival clocks as the game.
async function scan(){
  const hook=registerHooks({load:(url,c,n)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:n(url,c)})
  const canvas=new Proxy(function(){},{apply(){return canvas},get(){return canvas}})
  globalThis.Image=class{}
  globalThis.document={baseURI:'http://localhost/',createElement:()=>canvas}
  const {Island}=await import('../src/map.js').finally(()=>hook.deregister())
  const originalRandom=Math.random,candidates=[]
  try{
    for(const seed of [277,9,228,132,540,62,2285,1].slice(0,option('seeds',5))){
      let rng=514
      Math.random=()=>((rng=Math.imul(1664525,rng)+1013904223>>>0)/4294967296)
      const w=createWorld(seed)
      const map=Object.assign(Object.create(Island.prototype),{people:new Map(),reduce:true,el:{classList:{remove(){}}}})
      map.sync(w,false)
      map.movePeople(w,0,0)
      const pending=[]
      let since=null
      const dt=1/8
      for(let i=0;i<option('seconds',270)*8;i++){
        advance(w,dt,map.people)
        if(Number.isInteger(w.time))map.sync(w,false,true)
        map.movePeople(w,dt,dt)
        const s=w.road?.active
        if(s?.dynamic&&s.at!=null&&s.since!==since){
          since=s.since
          const raw=pack(w,{...defaults,music:false,sfx:false,paused:true,speed:1,offline:false})
          const saved=unpack(raw)
          assert.equal(saved.w.time,s.at)
          assert.equal(saved.w.casts,0)
          assert.equal(saved.w.answers||0,0)
          pending.push({raw,s})
        }
        if(!Number.isInteger(w.time))continue
        for(const c of candidates){
          if(c.seed!==seed||c.arrived!=null||w.time-c.at>45)continue
          const person=map.people.get(c.id)
          if(person&&person.p.experience?.plan?.started===c.plan.started&&person.action!=='walk'&&!person.pivot){
            c.arrived=w.time-c.at
            c.doing=person.activity
          }
        }
        for(const [index,item] of pending.entries()){
          const {s:scene,raw}=item
          const elapsed=w.time-scene.at
          if(elapsed<16)continue
          if(elapsed>23||!scene.result){pending.splice(index,1);continue}
          item.found??=new Set()
          for(const id of [scene.a,scene.b]){
            if(item.found.has(id))continue
            const actor=find(w,id),plan=actor?.experience?.plan
            if(!actor||!plan||plan.started==null||plan.started<scene.at||plan.started>w.time||actor.ordered)continue
            if(plan.target!==scene.a&&plan.target!==scene.b)continue
            item.found.add(id)
            const person=map.people.get(id)
            const history=actor.experience.memories||[]
            const followOn=scene.depth>0&&scene.root<scene.at
            const score=(followOn?20:0)+(id===scene.a?4:0)+(person.action==='walk'?4:0)+Math.min(5,history.length)
              +(['build','sing','sow','harvest','ritual','forage'].includes(actor.activity)?7:0)
            candidates.push({seed,at:scene.at,title:scene.title,topic:scene.topic,root:scene.root,depth:scene.depth,oldTopic:scene.oldTopic,
              source:find(w,scene.sourceId)?.name,lines:[...scene.lines],result:scene.result,
              id,name:actor.name,neighbor:find(w,id===scene.a?scene.b:scene.a)?.name,trait:actor.trait,when:elapsed,
              plan:{...plan},activity:actor.activity,score,raw})
          }
        }
      }
    }
  }finally{
    Math.random=originalRandom
    delete globalThis.Image
    delete globalThis.document
  }
  candidates.sort((a,b)=>b.score-a.score||a.when-b.when)
  const details=candidates.map(({raw,...rest},i)=>{
    writeFileSync(work+'candidate-'+i+'.json',raw)
    return rest
  })
  dump('choices.json',details)
  console.log('Found',details.length,'decisions.')
  for(const [i,d] of details.slice(0,12).entries())console.log(i,d.seed,d.at,d.title,d.name,d.activity,d.plan.reason)
}
if(!args.includes('--replay'))await scan()
if(args.includes('--scan'))process.exit(0)

const choices=JSON.parse(readFileSync(folder+'choices.json','utf8'))
const choice=choices[at]
assert.ok(choice,'No recorded encounter in this selection')
const raw=readFileSync(work+'candidate-'+at+'.json','utf8')
const starting=unpack(raw).w,scene=starting.road.active
assert.equal(starting.time,choice.at)
const duration=option('duration',Math.max((choice.arrived||26)+3,choice.when+6))
const prefix=film?'choice-':'tmp/preview-'
const video=folder+'마음이 움직인 날.mp4'
const pendingFilm='pending.mp4'
let server,browser,encoder,encoded
const errors=[],timeline=[]
try{
  const url=portable?new URL('../에테르 섬.html',import.meta.url).href:'http://127.0.0.1:5491/'
  if(!portable){
    const {createServer}=await import('vite')
    server=await createServer({root,cacheDir:work+'vite',configFile:false,logLevel:'error',
      server:{host:'127.0.0.1',port:5491,strictPort:true,watch:null,hmr:false}})
    await server.listen()
  }
  const {chromium}=await import('playwright')
  const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
  browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
  const page=await browser.newPage({viewport:{width:432,height:768},isMobile:true,hasTouch:true,deviceScaleFactor:film?2.5:1,serviceWorkers:'block'})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(16000)
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  await page.addInitScript(([key,seed,fps])=>{
    if(localStorage.getItem(key)==null)localStorage.setItem(key,seed)
    let frame=0
    const q=[]
    performance.now=()=>1000+frame*1000/fps
    window.requestAnimationFrame=f=>q.push(f)
    window.tick=n=>{while(n-->0){frame++;q.splice(0).forEach(f=>f(performance.now()))}}
  },[SAVE_KEY,raw,fps])
  const tick=(n=1)=>page.evaluate(count=>window.tick(count),n)
  const tap=key=>page.locator('[data-act="'+key+'"]:visible').last().tap()
  const snap=tag=>page.screenshot({path:folder+prefix+tag+'.png'})
  await page.goto(url,{timeout:60000})
  await page.evaluate(()=>document.fonts.ready.then(()=>null))
  await page.waitForTimeout(280)
  await tick(8)
  await page.locator('.watchStory').tap()
  await tick(6)
  // Pin the subject via camera controls while paused. Choosing the second
  // participant uses the same arrows as a human observer.
  await tap('autoview')
  await tick(4)
  const index=id=>starting.people.findIndex(p=>p.id===id)
  const count=starting.people.length,direct=index(choice.id)-index(scene.a)
  const offset=Math.abs(direct)<=count/2?direct:direct-Math.sign(direct)*count
  for(let i=0;i<Math.abs(offset);i++){
    await tap('neighbor:'+Math.sign(offset))
    await tick(2)
  }
  await tick(12)
  await page.waitForTimeout(200)
  assert.equal(await page.locator('#witness .fateGate').getAttribute('data-target'),String(choice.id))
  assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'false')
  if(film){
    encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-c:v','libx264','-threads','3','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','-an',pendingFilm],
      {cwd:work,stdio:['pipe','ignore','inherit']})
    encoded=once(encoder,'close')
  }
  await tap('pause')
  let frame=0
  const checks=new Map([[.5,'opening'],[3.5,'reply'],[6.5,'response'],[9.5,'conclusion'],[12.5,'result'],[choice.when+.5,'action'],[duration-1,'later']])
  for(const [sec,tag] of [...checks,[duration,'end']].sort(([a],[b])=>a-b)){
    const boundary=Math.round(sec*fps)
    if(!film){await tick(boundary-frame);frame=boundary}
    while(frame<boundary){
      await tick()
      const image=await page.screenshot({type:'jpeg',quality:93})
      if(!encoder.stdin.write(image))await once(encoder.stdin,'drain')
      frame++
    }
    const point=await page.locator('#witness').evaluate(el=>({
      name:el.querySelector('.byline b').innerText,emotion:el.querySelector('.byline i').innerText,
      label:el.querySelector('.byline span').innerText,line:el.querySelector('.words').innerText,
      fits:[...el.querySelectorAll('.byline,.words')].every(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1)
    }))
    console.log(sec,tag,point.name,point.label,point.line,point.fits?'':'CLIPPED')
    timeline.push({sec,tag,...point})
    if(tag!=='end')await snap(tag)
    if(sec<12)assert.equal(point.line,choice.lines[Math.floor(sec/3)])
    if(tag==='result')assert.equal(point.line,choice.result)
  }
  if(film){
    encoder.stdin.end()
    assert.equal((await encoded)[0],0)
    const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,duration,nb_frames,avg_frame_rate','-of','json',pendingFilm],{encoding:'utf8',cwd:work})
    assert.equal(probe.status,0,probe.stderr)
    const {streams}=JSON.parse(probe.stdout)
    assert.equal(streams.length,1)
    const {width,height,nb_frames,codec_name,avg_frame_rate}=streams[0]
    assert.deepEqual([width,height,+nb_frames,codec_name,avg_frame_rate],[1080,1920,frame,'h264',fps+'/1'])
    const decode=spawnSync('ffmpeg',['-v','error','-xerror','-threads','2','-i',pendingFilm,'-f','null','-'],{cwd:work,encoding:'utf8'})
    assert.equal(decode.status,0,decode.stderr)
    console.log('H264 verified',frame,'frames')
  }
  await tap('pause')
  await tick(3)
  const saved=unpack(await readSlot(page))
  const after=find(saved.w,choice.id)
  const prior=find(starting,scene.a).experience?.memories?.find(m=>m.root===scene.root&&m.depth<scene.depth)
  const earlier=prior&&choices.find(c=>c.seed===choice.seed&&c.at===scene.root&&c.title===prior.title)
  const report={choice,prior,earlier,timeline,seconds:duration,speed:saved.prefs.speed,film:film?{width:1080,height:1920,frames:frame,fps,audio:false}:null,after:{time:saved.w.time,casts:saved.w.casts,answers:saved.w.answers||0,name:after.name,activity:after.activity,
    plan:after.experience?.plan,memories:after.experience?.memories?.slice(0,3)}}
  dump(prefix+'report.json',report)
  assert.equal(saved.prefs.speed,1)
  assert.equal(saved.prefs.paused,true)
  assert.equal(saved.w.casts,0)
  assert.equal(saved.w.answers||0,0)
  assert.equal(after.ordered,false)
  assert.equal(after.activity,choice.activity)
  if(scene.depth>0)assert.ok(prior,'Expected previous memory for this scene')
  assert.ok(after.experience?.memories?.some(m=>m.id===choice.plan.target&&m.root===scene.root&&m.depth===scene.depth&&m.at>=scene.at+12))
  assert.equal(after.experience?.plan?.started,choice.plan.started)
  assert.equal(after.experience?.plan?.task,choice.plan.task)
  assert.equal(timeline.find(t=>t.tag==='action').name,choice.name)
  assert.ok(timeline.every(t=>t.fits),'A caption may be clipped')
  assert.deepEqual(errors,[])
  if(film)renameSync(work+pendingFilm,video)
  console.log('Verified',JSON.stringify(report.after))
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await browser?.close()
  await server?.close()
}
