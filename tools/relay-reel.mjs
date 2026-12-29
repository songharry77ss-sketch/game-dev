// One continuous run of the delivered game, using only controls a player
// has. Keep the camera, timing, collision checks, crowd and game clock live.
// The promotional captions replace the HUD on the second canvas.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const out='tools/relay-film',render=process.argv.includes('--render')
mkdirSync(out,{recursive:true})
const fps=24,names=['골목 라이버','단소 연주자 만복','래퍼 여울','캐스터 단비','오늘의 도사']
const route=[[['W',7.3]],[['S',8.4]],[['D',3.5]],[['SD',4.8],['S',.7]],[['SA',1.7]]]
const events=[],splits=[]
for(const [i,legs] of route.entries()){
  for(const [dir,sec] of legs){
    for(let n=0;n<Math.round(sec*fps);n++)events.push({i,dir})
  }
  for(let n=0;n<fps;n++)events.push({i,dir:''})
  splits.push(events.length)
  for(let n=0;n<(i===4?fps*3:fps);n++)events.push({i,dir:'',meet:n===0})
}
const samples=new Set([47,152,...splits.map(n=>n+11),317,667,events.length-1])
const movie=out+'/relay.mp4'
const b=await chromium.launch({channel:'chrome',timeout:110000})
let output
try{
  const p=await b.newPage({viewport:{width:1080,height:1920},reducedMotion:'reduce'})
  p.setDefaultTimeout(120000)
  await p.context().setOffline(true)
  const faults=[]
  p.on('pageerror',e=>{console.log(e.message.slice(0,140));faults.push(e.message.slice(0,160))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))faults.push(r.url().slice(0,150))})
  await p.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    const raf=window.requestAnimationFrame.bind(window)
    let clock=1000,draw,paused=false
    window.requestAnimationFrame=fn=>{
      if(!paused)return raf(()=>fn(clock))
      draw=fn;return 1
    }
    window.hold=async()=>{paused=true;await new Promise(r=>raf(()=>raf(r)))}
    window.nextFrame=()=>draw(clock+=1000/24)
  })
  await p.goto(pathToFileURL('강남 드라이브.html').href)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1550)
  await p.evaluate(()=>hold())
  await p.keyboard.press('j')
  await p.click('#relayEntry')
  await p.click('#relayPlay')
  await p.evaluate(async({events,names,splits})=>{
    const $=key=>document.getElementById(key)
    const font='"Noto Sans KR Variable",sans-serif'
    const display='"Barlow Condensed",sans-serif'
    const words='강남역에서 다섯 명을 초 안에 만날까? 5인 릴레이 완료 다음 목적지 대화 기록 나의 수첩에서 도전하기 '+names.join(' ')
    for(const weight of [600,800,900])await document.fonts.load(weight+' 48px '+font,words)
    await document.fonts.load('italic 800 62px '+display,'GANGNAM CITY 0123456789:.')
    await document.fonts.ready
    const frame=document.createElement('canvas')
    frame.width=1080;frame.height=1920
    const ctx=frame.getContext('2d',{alpha:false})
    const white='#fff',gold='#ffda36',mint='#77f2cd',night='#0d1824'
    function fade(y,end,a){
      const grad=ctx.createLinearGradient(0,y,0,end)
      grad.addColorStop(0,'rgba(4,10,18,'+a+')')
      grad.addColorStop(1,'rgba(4,10,18,0)')
      ctx.fillStyle=grad
      ctx.fillRect(0,y,1080,end-y)
    }
    function label(s,x,y,size,weight=800,tint=white,latin=false,align='left'){
      ctx.save()
      ctx.textAlign=align
      ctx.textBaseline='alphabetic'
      ctx.font=(latin?'italic ':'')+weight+' '+size+'px '+(latin?display:font)
      ctx.letterSpacing=latin?'0px':'-1.6px'
      ctx.fillStyle=tint
      ctx.shadowColor='#080d1499'
      ctx.shadowOffsetY=3
      ctx.shadowBlur=12
      ctx.fillText(s,x,y,880)
      const w=ctx.measureText(s).width
      ctx.restore()
      return w
    }
    function block(x,y,w,h,r,color){
      ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
    }
    const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
    let pressed=[],elapsed='0:00.00',count=0
    window.advance=(index,encode)=>{
      const {i,dir,meet}=events[index],moving=dir?['ShiftLeft',...[...dir].map(d=>'Key'+d)]:[]
      for(const c of pressed)if(!moving.includes(c))key(c,false)
      for(const c of moving)if(!pressed.includes(c))key(c,true)
      pressed=moving
      if(meet){
        const person=$('talk').querySelector('strong').textContent
        if($('talk').hidden||person!==names[i])throw Error('Expected '+names[i]+', found '+person)
        key('KeyE',true);key('KeyE',false)
        if($('dialogue').querySelector('b').textContent!==names[i])throw Error('No reply from '+person)
        count++
      }
      nextFrame()
      const done=$('relayPage').hasAttribute('data-finish')
      if(done)elapsed=$('relayScore').querySelector('strong').textContent
      else if(!$('relayTimer').hidden)elapsed=$('relayTimer').querySelector('span').textContent
      if(!encode)return null
      ctx.drawImage(done?$('postcard'):$('world'),0,0)
      fade(0,450,.68)
      fade(1920,1110,done?.94:.8)
      const logo=label('GANGNAM',78,167,55,800,white,true)
      label('CITY',88+logo,167,55,800,gold,true)
      label('5인 릴레이',940,163,36,800,white,false,'right')
      for(let k=0;k<5;k++)block(80+175*k,207,162,11,5,k<count?mint:k===count?gold:'#ffffff66')
      if(index<83){
        label('강남역에서 다섯 명을',76,1347,80,900)
        label('40초 안에 만날까?',76,1452,91,900,gold)
      }else if(count===5){
        label('5명 모두 만났다!',76,1324,72,900,mint)
        label(elapsed,72,1486,175,800,gold,true)
        label('J  /  거리의 인물에서 도전해 보세요',80,1570,39,600)
      }else{
        const arrived=index>=splits[i]
        const tag=arrived?'대화 완료':'다음 목적지'
        block(78,1269,244,72,16,arrived?mint:gold)
        ctx.fillStyle=night
        ctx.font='800 36px '+font;ctx.textAlign='center'
        ctx.fillText(tag,200,1319)
        label(names[i],74,1459,91,900)
        label(elapsed,78,1554,73,800,white,true)
      }
      return frame.toDataURL('image/jpeg',.951).split(',')[1]
    }
  },{events,names,splits})
  let exited
  if(render){
    output=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-filter_threads','1',
      '-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','-','-an','-c:v','libx264',
      '-threads','3','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',movie],
      {windowsHide:true,stdio:['pipe','ignore','inherit']})
    exited=once(output,'exit')
  }
  for(let n=0;n<events.length;n++){
    const data=await p.evaluate(a=>advance(...a),[n,render||samples.has(n)])
    if(!data)continue
    const image=Buffer.from(data,'base64')
    if(samples.has(n)){
      writeFileSync(out+'/'+n+'.jpg',image)
      console.log('captured',n)
    }
    if(render&&!output.stdin.write(image))await once(output.stdin,'drain')
  }
  if(render){
    output.stdin.end()
    assert.equal((await exited)[0],0)
    const stats=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',movie],{encoding:'utf8',windowsHide:true})).streams
    assert.equal(stats.length,1)
    const [v]=stats
    assert.deepEqual([v.width,v.height,v.r_frame_rate,+v.nb_frames],[1080,1920,'24/1',events.length])
    console.log('MP4 duration',v.duration)
  }
  assert.deepEqual(faults,[])
  assert.equal(await p.locator('#relayOrder .done').count(),5)
  assert.equal(await p.textContent('#found'),'5 / 5')
  const result=await p.innerText('#relayScore strong')
  assert.equal(result,'0:35.42')
  console.log('PASS final score',result,events.length,'frames')
}finally{if(output?.exitCode===null)output.kill();await b.close()}
