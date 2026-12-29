// Make a silent, 24 second 16:9 gameplay edit. No remote or concept assets.
// Without --render, exercise all controls but save only the proof frames.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const render=process.argv.includes('--render'),out='tools/studio/'
const file='강남 드라이브.html',dest=out+'studio.mp4',tmp=out+'studio.next.mp4'
const digest=data=>createHash('sha256').update(data).digest('hex')
const sha=digest(readFileSync(file))
const fps=24,total=24*fps,shots=[0,51,100,153,209,274,298,340,379,415,482,530]
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
let encoder,finished
try{
  const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,
    offline:true,acceptDownloads:true,reducedMotion:'reduce'})
  const faults=[]
  p.on('pageerror',e=>faults.push(e.message.slice(0,360)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))faults.push('external request')})
  p.on('console',e=>{if(e.type()==='error')faults.push(e.text().slice(0,380))})
  p.setDefaultTimeout(90000)
  await p.addInitScript(()=>{
    for(const [k,v] of Object.entries({quality:'high',mute:1,night:0}))localStorage.setItem('gangnam:'+k,v)
    const raf=requestAnimationFrame.bind(window)
    let next,t=1000,hold=false
    window.requestAnimationFrame=cb=>{if(!hold)return raf(()=>cb(t));next=cb;return 1}
    window.stopScene=async()=>{hold=true;await new Promise(r=>raf(()=>raf(r)))}
    window.stepScene=()=>next(t+=1000/24)
  })
  await p.goto(pathToFileURL(file).href)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1800)
  await p.evaluate(()=>stopScene())
  await p.evaluate(async()=>{
    const kr='"Noto Sans KR Variable"',en='"Barlow Condensed"'
    const words='강남역 11번 출구에서 여기 봐요! 단소 연주자 만복 래퍼 여울 캐스터 단비 다 같이 웃는 순간 여행 사진 한 번에 네 컷 낮과 밤 산책 네 컷 사진 저장 시간대 경계 움직이기 한 장의 사진에 담은 네 시점 실제 게임 화면 편집 지도 © OpenStreetMap 기여자'
    for(const w of [500,700,900])await document.fonts.load(w+' 64px '+kr,words)
    await document.fonts.load('italic 800 92px '+en,'GANGNAM CITY 11 EXIT P Q 1 2 3 K')
    await document.fonts.ready
    const canvas=document.createElement('canvas')
    canvas.width=1920;canvas.height=1080
    const c=canvas.getContext('2d',{alpha:false})
    c.imageSmoothingQuality='high'
    const white='#fffdf6',yellow='#ffcf44',dark='#0c141e'
    const assets={}
    window.putImage=async([key,data])=>{
      const im=new Image()
      im.src='data:image/jpeg;base64,'+data
      await im.decode()
      if(['day','night','split'].includes(key)&&(im.width!==1080||im.height!==1920))throw Error(key+' size')
      assets[key]=im
    }
    function box(x,y,w,h,color,r=0){
      c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
    }
    function txt(str,x,y,size=48,weight=900,color=white,latin=false,align='left'){
      c.save()
      c.fillStyle=color;c.textAlign=align
      c.font=(latin?'italic ':'')+weight+' '+size+'px '+(latin?en:kr)
      c.letterSpacing=(latin?0:-size*.04)+'px'
      if(color!==dark){c.shadowBlur=9;c.shadowColor='#02060b92';c.shadowOffsetY=3}
      c.fillText(str,x,y)
      const w=c.measureText(str).width
      c.restore()
      return w
    }
    function shade(y,end,alpha){
      const g=c.createLinearGradient(0,y,0,end)
      g.addColorStop(0,'rgba(3,10,18,'+alpha+')')
      g.addColorStop(1,'rgba(3,10,18,0)')
      box(0,Math.min(y,end),1920,Math.abs(end-y),g)
    }
    function brand(x=86,y=91){
      const w=txt('GANGNAM',x,y,53,800,white,true)
      txt('CITY',x+w+9,y,53,800,yellow,true)
    }
    function key(letter,caption,sub){
      box(85,872,89,90,yellow,15)
      txt(letter,128,943,74,800,dark,true,'center')
      txt(sub,202,896,32,700,yellow)
      txt(caption,200,965,62)
    }
    const stamp=()=>{
      txt('실제 게임 화면 편집',1838,964,26,700,white,false,'right')
      txt('지도 © OpenStreetMap 기여자',1838,1004,23,500,'#d2dce8',false,'right')
    }
    window.paint=([n,take,focus])=>{
      if(n>=0&&n<276){
        stepScene()
        if(!take)return
        const world=document.getElementById('world')
        c.drawImage(world,0,0)
        if(n===50||n===262){
          const group=document.createElement('canvas')
          group.width=1920;group.height=1080;group.getContext('2d').drawImage(world,0,0)
          assets.group=group
        }
        shade(1080,679,.93)
        if(n<72)key('Q','여기 봐요!','강남역 11번 출구에서')
        else if(n<126)key('1','만복','단소 연주자')
        else if(n<180)key('2','여울','래퍼')
        else if(n<234)key('3','단비','캐스터')
        else key('K','여행 사진','다 같이 웃는 순간')
        stamp()
      }else if(n===-1){
        box(0,0,1920,1080,dark)
        c.drawImage(assets.group,0,0,1308,736)
        shade(736,508,1)
        brand(78,773)
        txt('한 번에',68,974,164)
        txt('네 컷',594,974,191,900,yellow)
        c.drawImage(assets.split,1310,14,592,1052)
        txt('지도 © OpenStreetMap 기여자',1260,1025,23,500,white,false,'right')
        txt('실제 게임 화면 편집',1260,976,25,700,white,false,'right')
      }else if(n<372||n>=462&&n<504){
        c.drawImage(assets.panel,0,0)
        const {x,y,width:w,height:h}=focus
        c.beginPath();c.roundRect(x-5,y-5,w+10,h+10,15)
        c.strokeStyle=yellow;c.lineWidth=5;c.stroke()
        const right=n>=462,tx=right?1360:78
        brand(tx,213)
        txt(n<324?'산책 네 컷':right?'사진 저장':'낮과 밤',tx,485,70,900,yellow)
        txt(n<324?'한 번에 네 시점':right?'내 기기에 간직하기':'경계 움직이기',tx,567,46,700)
        stamp()
      }else if(n<462){
        box(0,0,1920,1080,dark)
        const print=document.getElementById('postcard')
        c.drawImage(print,138,0,607.5,1080)
        brand(899,227)
        txt('낮과 밤',892,420,109,900,yellow)
        txt('경계 움직이기',896,511,58)
        // Enlarge the real range control under the time-of-day label.
        const bar=assets.bar
        c.drawImage(bar,898,604,828,828*bar.height/bar.width)
        stamp()
      }else{
        box(0,0,1920,1080,'#060d12')
        for(const [i,k] of ['day','split','night'].entries()){
          const x=72+i*609
          c.drawImage(assets[k],x,41,558,992)
        }
        if(n<509)box(0,0,1920,1080,'rgba(255,255,255,'+(.55*(509-n)/5)+')')
      }
      return canvas.toDataURL('image/jpeg',.968).split(',')[1]
    }
  })
  if(render){
    encoder=spawn('ffmpeg',['-v','error','-nostdin','-y','-threads','1','-filter_threads','1','-f','image2pipe',
      '-framerate','24','-c:v','mjpeg','-i','pipe:0','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-an','-threads','3','-c:v','libx264','-preset','veryfast','-crf','17','-g','48','-movflags','+faststart',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',tmp],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    finished=once(encoder,'exit')
  }
  const put=(key,bytes)=>p.evaluate(arg=>putImage(arg),[key,bytes.toString('base64')])
  const frame=async(n,focus,count=1)=>{
    const take=render||n<0||shots.some(s=>s>=n&&s<n+count)||n===50||n===262
    if(!take&&n>=276)return
    const raw=await p.evaluate(args=>paint(args),[n,take,focus])
    if(!take)return
    const data=Buffer.from(raw,'base64')
    if(n<0){writeFileSync(out+'studio-cover.jpg',data);return}
    for(let j=n;j<n+count;j++){
      if(shots.includes(j))writeFileSync(out+j+'.jpg',data)
      if(render&&!encoder.stdin.write(data))await once(encoder.stdin,'drain')
    }
  }
  const press=k=>p.keyboard.press(k)
  for(const [from,to,lens] of [[0,72,0],[72,126,1],[126,180,2],[180,234,3],[234,276,0]]){
    await press('p')
    await p.evaluate(n=>{for(let i=0;i<n;i++)stepScene()},lens?30:15)
    await press(String(lens))
    for(let n=from;n<to;n++){
      if(n===from+(from?7:24))await press('q')
      await frame(n)
    }
    console.log('studio',to)
  }
  await press('k')
  await p.evaluate(()=>stepScene())
  await p.waitForSelector('#fourCuts')
  const box=async id=>{
    const b=await p.locator('#'+id).boundingBox()
    assert.ok(b&&b.y>=0&&b.y+b.height<=1080,id)
    return b
  }
  const still=async(id,n,count)=>{
    await put('panel',await p.screenshot({type:'jpeg',quality:98}))
    await frame(n,await box(id),count)
  }
  const save=async name=>{
    const pending=p.waitForEvent('download')
    await p.click('#photoSave')
    const jpg=await pending
    assert.match(jpg.suggestedFilename(),/^Gangnam-City-Four-/)
    const bytes=readFileSync(await jpg.path())
    await put(name,bytes)
    writeFileSync(out+name+'.jpg',bytes)
    await jpg.delete()
  }
  await still('fourCuts',276,48)
  await p.click('#fourCuts')
  assert.equal(await p.getAttribute('#fourCuts','aria-pressed'),'true')
  await still('photoMix',324,48)
  await save('day')
  await p.click('#photoMix')
  const rail=await box('splitAmount'),clip=await box('lightSplit')
  const move=v=>p.mouse.move(rail.x+8+v*(rail.width-16),rail.y+rail.height/2)
  await move(.5);await p.mouse.down()
  const points=[[372,.50],[391,.89],[428,.00],[435,0],[455,.40],[461,.40]]
  let prev=''
  for(let n=372;n<462;n++){
    const j=points.findIndex(([at],i)=>i>0&&at>=n)
    const [from,a]=points[j-1],[to,b]=points[j]
    await move(a+(b-a)*(.5-.5*Math.cos(Math.PI*(n-from)/(to-from))))
    const value=await p.inputValue('#splitAmount')
    if((render||shots.includes(n))&&value!==prev){
      await put('bar',await p.screenshot({type:'jpeg',quality:98,clip}))
      prev=value
    }
    if(n===430)assert.equal(+value,0)
    await frame(n)
  }
  await p.mouse.up()
  assert.ok(Math.abs(Number(await p.inputValue('#splitAmount'))-40)<=1)
  await still('photoSave',462,42)
  await save('split')
  await p.locator('#splitAmount').press('Home')
  assert.equal(await p.inputValue('#splitAmount'),'0')
  await save('night')
  for(let n=504;n<509;n++)await frame(n)
  await frame(509,null,67)
  await frame(-1)
  await p.click('#photoBack')
  assert.ok(await p.isVisible('#lenses'))
  assert.deepEqual(faults,[])
  if(render){
    encoder.stdin.end()
    assert.equal((await finished)[0],0)
    const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',tmp],{windowsHide:true}))
    assert.equal(streams.length,1)
    const [v]=streams
    assert.deepEqual([v.codec_name,v.width,v.height,v.pix_fmt,v.avg_frame_rate,+v.nb_frames,+v.duration],['h264',1920,1080,'yuv420p','24/1',total,24])
    assert.equal(sha,digest(readFileSync(file)))
    renameSync(tmp,dest)
    writeFileSync(out+'recording.json',JSON.stringify({game:sha,mp4:digest(readFileSync(dest)),frames:total,fps},null,2))
  }
  console.log('PASS studio',render?'movie':'proof',sha)
}finally{
  if(encoder?.exitCode===null)encoder.kill()
  await browser.close()
}
