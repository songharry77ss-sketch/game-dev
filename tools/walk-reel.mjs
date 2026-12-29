// Create a 15 s vertical social cut directly from the offline player's framebuffer.
// Keyboard inputs are timed at 24 frames/s. No publicity stills or music.
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const render=process.argv.includes('--render')
const src='강남 드라이브.html',out='tools/company/reel/'
const movie=out+'walk.mp4',staged=out+'walk.next.mp4'
const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const sha=digest(src)
const marks=[9,39,67,78,104,133,152,177,201,251,279,311,344]
const total=360
mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:110000})
let encoder,finished
try{
  const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1,
    reducedMotion:'reduce',offline:true})
  p.setDefaultTimeout(66000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,240)))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('HTTP request')})
  await p.addInitScript(()=>{
    for(const [key,value] of Object.entries({quality:'high',mute:1,night:0}))localStorage.setItem('gangnam:'+key,value)
    let frame,t=1000,frozen=false
    const request=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(!frozen)return request(()=>fn(t));frame=fn;return 1}
    window.freeze=async()=>{frozen=true;await new Promise(r=>request(()=>request(r)))}
    window.advance=()=>frame(t+=1000/24)
  })
  await p.goto(pathToFileURL(src).href)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1650)
  await p.evaluate(()=>freeze())
  await p.evaluate(async()=>{
    const kr='"Noto Sans KR Variable"',en='"Barlow Condensed"'
    const words='강남역에서 약속이 생겼다. 두 사람 앞에서 동행 정면 강남대로 인도에 발소리 좀 내 봐요. 저 횡단보도 신호음이랑 박자가 딱 맞네. 래퍼 여울에게 다가가기 이야기 시작 같이 걷기 밤 산책 다음은 누구랑 걸을까요? 실제 게임 화면 편집 지도 기여자 11번 출구'
    for(const w of [500,700,900])await document.fonts.load(w+' 60px '+kr,words)
    await document.fonts.load('italic 800 84px '+en,'GANGNAM CITY W E Q C N')
    await document.fonts.ready
    const scene=document.querySelector('#world')
    if(scene.width!==1080||scene.height!==1920)throw Error('Wrong buffer size')
    const canvas=document.createElement('canvas')
    canvas.width=1080;canvas.height=1920
    const c=canvas.getContext('2d',{alpha:false})
    const white='#fffefa',gold='#ffcf42',ink='#0b121d'
    function text(s,x,y,size=66,weight=900,color=white,latin=false,align='left'){
      c.save()
      c.font=(latin?'italic ':'')+weight+' '+size+'px '+(latin?en:kr)
      c.letterSpacing=(latin?0:-size*.047)+'px'
      c.fillStyle=color;c.textAlign=align
      if(color!==ink){c.shadowColor='#07131d94';c.shadowBlur=13;c.shadowOffsetY=4}
      c.fillText(s,x,y)
      const w=c.measureText(s).width
      c.restore()
      return w
    }
    function rect(x,y,w,h,color,r=0){
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
    }
    function gradient(y,stop,alpha){
      const g=c.createLinearGradient(0,y,0,stop)
      g.addColorStop(0,'rgba(7,13,21,'+alpha+')')
      g.addColorStop(1,'rgba(7,13,21,0)')
      rect(0,Math.min(y,stop),1080,Math.abs(y-stop),g)
    }
    const keycap=(letter,msg)=>{
      rect(78,1397,92,92,gold,16)
      text(letter,122,1468,71,800,ink,true,'center')
      text(msg,196,1471,65)
    }
    const compose=(n,cover=false)=>{
      c.drawImage(scene,0,0,1080,1920)
      gradient(0,524,.76)
      gradient(1920,1248,.88)
      const w=text('GANGNAM',77,180,60,800,white,true)
      text('CITY',w+91,180,60,800,gold,true)
      text('강남역 11번 출구',955,178,34,700,white,false,'right')
      if(cover||n<66){
        text('강남역에서',74,330,88)
        text('약속이 생겼다',73,445,104,900,gold)
        if(!cover)text('래퍼 여울과 걷는 길',78,1491,55,700)
        else text('여울과 같이 걷기',78,1491,58,900)
      }else if(n<89)keycap('W','여울에게 다가가기')
      else if(n<157){
        rect(79,1272,65,65,gold,10)
        text('E',110,1323,50,800,ink,true,'center')
        text('래퍼 여울',168,1324,47,900,gold)
        text('잠깐, 발소리 좀 내 봐요.',76,1426,67)
        text('저 횡단보도 신호음이랑 박자가 딱 맞네.',78,1501,43,700)
      }else if(n<220)keycap('Q','같이 걷기')
      else if(n<280)keycap('C','두 사람 앞에서')
      else if(n<317)keycap('N','밤 산책')
      else text('다음은 누구랑 걸을까요?',79,1490,69)
      if(!cover){
        rect(80,1615,876,5,'#ffffff55')
        rect(80,1615,876*(n+1)/360,5,gold)
      }
      text('실제 게임 화면 편집   ·   지도 © OpenStreetMap 기여자',79,1684,30,500,'#e4e7ec')
      return canvas.toDataURL('image/jpeg',.963).split(',')[1]
    }
    window.renderWalk=([n,save])=>{
      advance()
      if(save)return [compose(n),n===254?compose(n,true):null]
    }
  })
  if(render){
    encoder=spawn('ffmpeg',['-v','error','-nostdin','-y','-threads','1','-filter_threads','1','-f','image2pipe',
      '-framerate','24','-c:v','mjpeg','-i','pipe:0','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-an','-threads','3','-c:v','libx264','-preset','veryfast','-crf','17','-g','48','-movflags','+faststart',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',staged],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    finished=once(encoder,'exit')
  }
  const key=k=>p.keyboard.press(k)
  await key('p')
  for(let n=0;n<total;n++){
    if(n===33)await key('2')
    if(n===66)await p.keyboard.down('w')
    if(n===82)await p.keyboard.up('w')
    if(n===89){
      assert.ok(await p.isVisible('#talk'))
      assert.equal(await p.innerText('#talk strong'),'래퍼 여울')
      await key('e')
    }
    if(n===157){
      assert.ok(await p.isVisible('#together'))
      await key('q')
    }
    if(n===172)await p.keyboard.down('w')
    if(n===220){
      await key('c')
      assert.match(await p.innerText('#notification'),/동행 정면/)
    }
    if(n===280)await key('n')
    const result=await p.evaluate(args=>renderWalk(args),[n,render||marks.includes(n)||n===254])
    if(n===101){
      const line=await p.innerText('#dialogue span')
      assert.equal(line,'잠깐, 발소리 좀 내 봐요. 저 횡단보도 신호음이랑 박자가 딱 맞네.')
    }
    if(n===317)assert.ok(await p.evaluate(()=>document.body.classList.contains('night')))
    if(n%60===59){
      if(n>=170)assert.notEqual(await p.getAttribute('#together','data-walking'),null)
      console.log('walk',n+1,total)
    }
    if(!result)continue
    const [image,cover]=result
    const data=Buffer.from(image,'base64')
    if(marks.includes(n))writeFileSync(out+n+'.jpg',data)
    if(cover)writeFileSync(out+'walk-cover.jpg',Buffer.from(cover,'base64'))
    if(render&&!encoder.stdin.write(data))await once(encoder.stdin,'drain')
  }
  await p.keyboard.up('w')
  await key('q')
  await p.evaluate(()=>advance())
  assert.equal(await p.getAttribute('#together','data-walking'),null)
  assert.deepEqual(errors,[])
  if(render){
    encoder.stdin.end()
    assert.equal((await finished)[0],0)
    const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',staged],{windowsHide:true}))
    assert.equal(streams.length,1)
    const [v]=streams
    assert.deepEqual([v.codec_name,v.width,v.height,v.pix_fmt,v.avg_frame_rate,+v.nb_frames,+v.duration],['h264',1080,1920,'yuv420p','24/1',total,15])
    assert.equal(digest(src),sha)
    renameSync(staged,movie)
    writeFileSync(out+'recording.json',JSON.stringify({game:sha,mp4:digest(movie),poster:digest(out+'walk-cover.jpg'),frames:total,fps:24},null,2))
  }
  console.log('PASS',render?'vertical edit':'storyboard',sha)
}finally{
  if(encoder?.exitCode===null)encoder.kill()
  await b.close()
}
