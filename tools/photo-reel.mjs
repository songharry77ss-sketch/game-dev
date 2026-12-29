// node tools/photo-reel.mjs           -> cover and control check
// node tools/photo-reel.mjs --render  -> also encode a 13 s silent short
// Operate only the standalone game. Capture the editor's real controls as a
// separate crop so they remain legible when the postcard fills the frame.
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const render=process.argv.includes('--render')
const file=name=>fileURLToPath(new URL('./photo-reel/'+name,import.meta.url))
const movie=file('photo-reel.mp4'),cover=file('photo-cover.jpg')
const source=new URL('../강남 드라이브.html',import.meta.url)
const fps=24,frames=13*fps
mkdirSync(file(''),{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
let encoder,exited
try{
  const context=await browser.newContext({
    offline:true,acceptDownloads:true,viewport:{width:720,height:1280},
    deviceScaleFactor:1.5,isMobile:true,hasTouch:true,reducedMotion:'reduce'
  })
  const page=await context.newPage(),faults=[]
  page.setDefaultTimeout(90000)
  page.on('request',r=>{if(/^https?:/.test(r.url()))faults.push(r.url().slice(0,150))})
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,400))})
  await page.addInitScript(()=>{
    for(const [k,v] of Object.entries({quality:'high',night:0,mute:1}))localStorage.setItem('gangnam:'+k,v)
    const raf=requestAnimationFrame.bind(window)
    let clock=1000,frozen=false,draw
    window.requestAnimationFrame=fn=>{
      if(!frozen)return raf(()=>fn(clock))
      draw=fn
      return 1
    }
    window.freezeGame=async()=>{frozen=true;await new Promise(done=>raf(()=>raf(done)))}
    window.advanceGame=()=>draw(clock+=1000/24)
  })
  await page.goto(source.href)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.waitForTimeout(1600)
  await page.evaluate(()=>freezeGame())
  await page.evaluate(async()=>{
    const kr='"Noto Sans KR Variable", sans-serif',en='"Barlow Condensed", sans-serif'
    const words='실제 게임 화면 지도 © OpenStreetMap 기여자 강남역의 낮과 밤 한 장에 담을까? 거리 산책 여행 사진 찍기 낮과 밤을 선택해요 경계를 움직여요 사진 저장 강남역 11번 출구에서 야간 산책 한 장에 담은 낮과 밤 저장한 여행 사진으로 돌아가기'
    for(const weight of [500,700,900])await document.fonts.load(weight+' 42px '+kr,words)
    await document.fonts.load('italic 800 64px '+en,'GANGNAM CITY P K N')
    await document.fonts.ready
    const canvas=document.createElement('canvas')
    canvas.width=1080;canvas.height=1920
    const c=canvas.getContext('2d',{alpha:false})
    const white='#fffef9',gold='#ffda37',blue='#abd5ff',ink='#09131e'
    const assets={}
    window.reelImage=async(key,src)=>{
      const image=new Image()
      image.src=src
      await image.decode()
      if(key==='download'){
        const card=document.getElementById('postcard')
        if(card.width!==image.width||card.height!==image.height||image.width!==1080||image.height!==1920)throw Error('JPEG dimensions changed')
      }
      assets[key]=image
    }
    function rect(x,y,w,h,r,color){
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
    }
    function text(str,x,y,size,weight=900,color=white,latin=false,align='left'){
      c.save()
      c.textAlign=align
      c.font=(latin?'italic ':'')+weight+' '+size+'px '+(latin?en:kr)
      c.letterSpacing=latin?'0px':(-.031*size)+'px'
      c.fillStyle=color
      if(color!==ink){c.shadowColor='#040e1aba';c.shadowBlur=14;c.shadowOffsetY=3}
      c.fillText(str,x,y,862)
      const w=c.measureText(str).width
      c.restore()
      return w
    }
    function key(letter,action,y){
      rect(78,y-56,73,72,14,gold)
      text(letter,114,y,53,800,ink,true,'center')
      text(action,174,y,47,700)
    }
    function fade(a,b,dark){
      const g=c.createLinearGradient(0,a,0,b)
      g.addColorStop(0,'rgba(4,10,22,'+dark+')')
      g.addColorStop(1,'rgba(4,10,22,0)')
      c.fillStyle=g;c.fillRect(0,a,1080,b-a)
    }
    window.reelFrame=(n,focus=null)=>{
      const cover=n===-1,editor=n>=66&&n<192,saved=n>=192&&n<240
      // Draw WebGL immediately after the game callback, before Chrome releases
      // the buffer. Editor frames come from its own 2D canvas until download.
      if(!cover&&!editor&&!saved)advanceGame()
      const image=cover||saved?assets.download:document.getElementById(editor?'postcard':'world')
      c.imageSmoothingQuality='high'
      c.drawImage(image,0,0,1080,1920)
      fade(0,418,.84)
      fade(1760,editor?960:1070,1)
      rect(0,1760,1080,160,0,'#040a16')
      const title=text('GANGNAM',77,166,55,800,white,true)
      text('CITY',87+title,166,55,800,gold,true)
      text('실제 게임 화면',933,162,32,700,white,false,'right')
      text('지도 © OpenStreetMap 기여자',80,1560,28,500,'#dce4ef')
      if(cover){
        text('한 장에 담은',74,1306,83)
        text('강남역의 낮과 밤',72,1440,111,900,gold)
      }else if(n<66){
        key('P','거리 산책',1232)
        text('강남역의 낮과 밤',74,1358,89,900,gold)
        text('한 장에 담을까?',74,1470,92)
      }else if(editor){
        if(n<102){
          key('K','여행 사진 찍기',1222)
          text('‘낮과 밤’을 선택해요',75,1346,75)
        }else text(n<168?'경계를 움직여요':'사진 저장',75,1248,78,900,n<168?white:gold)
        const bar=assets.controls,w=844,h=bar.height/bar.width*w,x=80,y=1501-h
        rect(x-13,y-12,w+26,h+24,23,'#101820')
        c.drawImage(bar,x,y,w,h)
        if(focus){
          c.strokeStyle=gold;c.lineWidth=5;c.beginPath()
          c.roundRect(x+w*focus.x-3,y+h*focus.y-3,w*focus.w+6,h*focus.h+6,22)
          c.stroke()
        }
        if(n<72)rect(0,0,1080,1920,0,'rgba(255,255,255,'+(.72*(72-n)/6)+')')
      }else if(saved){
        text('저장한 여행 사진',78,1322,52,700)
        text('한 장에 담은 낮과 밤',73,1450,88,900,gold)
      }else{
        key('N','밤으로 전환',1310)
        text('11번 출구에서 야간 산책',75,1439,76,900,blue)
      }
      return canvas.toDataURL('image/jpeg',cover?.98:.955).split(',')[1]
    }
  })
  const press=key=>page.keyboard.press(key)
  const box=async id=>{
    const r=await page.locator('#'+id).boundingBox()
    assert.ok(r&&r.y>=0&&r.y+r.height<=1280,id+' outside viewport')
    return r
  }
  const click=async id=>{
    const r=await box(id)
    await page.mouse.click(r.x+r.width/2,r.y+r.height/2)
  }
  const image=(name,mime,bytes)=>page.evaluate(args=>reelImage(...args),[name,'data:image/'+mime+';base64,'+bytes.toString('base64')])
  const controls=async(mixed,highlight)=>{
    const row=await box('photoBack'),last=await box('photoSave')
    const top=mixed?await box('lightSplit'):row
    const x=Math.floor(row.x)-3,y=Math.floor(top.y)-3
    const width=Math.ceil(last.x+last.width)-x+3,height=Math.ceil(row.y+row.height)-y+3
    const png=await page.screenshot({clip:{x,y,width,height}})
    await image('controls','png',png)
    if(!highlight)return null
    const a=await box(highlight)
    return {x:(a.x-x)/width,y:(a.y-y)/height,w:a.width/width,h:a.height/height}
  }
  const frame=async(n,focus=null)=>{
    if(!render)return
    const bytes=Buffer.from(await page.evaluate(args=>reelFrame(...args),[n,focus]),'base64')
    if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain')
  }
  if(render){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-threads','2','-filter_threads','1',
      '-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an',
      '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-c:v','libx264','-threads','3','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',
      '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-movflags','+faststart',movie],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    await once(encoder,'spawn')
    exited=once(encoder,'exit')
  }
  await press('p')
  for(let n=0;n<66;n++){
    if(render)await frame(n)
    else await page.evaluate(()=>advanceGame())
  }
  await press('k')
  await page.evaluate(()=>advanceGame())
  await page.waitForSelector('#photoMix')
  const mix=render?await controls(false,'photoMix'):null
  for(let n=66;n<102;n++)await frame(n,mix)
  await click('photoMix')
  await page.waitForSelector('#lightSplit')
  const slider=await box('splitAmount')
  const y=slider.y+slider.height/2
  const at=v=>slider.x+slider.width/2+(v-.5)*(slider.width-16)
  await page.mouse.move(at(.5),y)
  await page.mouse.down()
  let previous='',low=100,high=0
  // Sweep the genuine range thumb both ways and settle between walkers.
  const stops=[[102,.5],[110,.5],[127,.83],[149,.18],[167,.62]]
  for(let n=102;n<168;n++){
    const i=stops.findIndex(([t],i)=>i>0&&n<=t)
    const [start,a]=stops[i-1],[end,b]=stops[i]
    const ease=.5-.5*Math.cos(Math.PI*(n-start)/(end-start))
    await page.mouse.move(at(a+(b-a)*ease),y)
    const value=await page.inputValue('#splitAmount')
    low=Math.min(low,+value);high=Math.max(high,+value)
    if(render&&previous!==value)await controls(true)
    previous=value
    await frame(n)
  }
  await page.mouse.up()
  assert.ok(low<25&&high>75&&Math.abs(+previous-62)<3,'Slider did not follow the drag')
  const save=render?await controls(true,'photoSave'):null
  for(let n=168;n<192;n++)await frame(n,save)
  const pending=page.waitForEvent('download')
  await click('photoSave')
  const jpg=await pending
  assert.match(jpg.suggestedFilename(),/^Gangnam-City-\d+\.jpg$/)
  const bytes=readFileSync(await jpg.path())
  assert.ok(bytes.length>25000)
  await image('download','jpeg',bytes)
  await jpg.delete()
  writeFileSync(cover,Buffer.from(await page.evaluate(()=>reelFrame(-1)),'base64'))
  for(let n=192;n<240;n++)await frame(n)
  await click('photoBack')
  assert.equal(await page.isVisible('#screen'),false)
  await press('n')
  assert.equal(await page.evaluate(()=>localStorage.getItem('gangnam:night')),'1')
  for(let n=240;n<frames;n++)await frame(n)
  if(render){
    encoder.stdin.end()
    assert.equal((await exited)[0],0)
    const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',movie],
      {encoding:'utf8',windowsHide:true}))
    assert.equal(streams.length,1)
    const [v]=streams
    assert.deepEqual([v.width,v.height,v.avg_frame_rate,+v.nb_frames,v.pix_fmt],[1080,1920,'24/1',frames,'yuv420p'])
    console.log(movie,v.duration+' seconds',v.nb_frames+' frames')
  }
  assert.deepEqual(faults,[])
  console.log('PASS',cover,'daylight',previous+'%')
}finally{
  if(encoder?.exitCode===null)encoder.kill()
  await browser.close()
}
