// A minute from the shipped file. Render only the marked frames for an
// editorial check, then --render to capture the full film and game audio.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'

const render=process.argv.includes('--render'),out='tools/stories/'
mkdirSync(out,{recursive:true})
const file='강남 드라이브.html',video=out+'picture.mp4',tmp=out+'render.mp4'
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const build=digest(file)
const marks=[9,41,85,132,170,226,272,319,367,420,443,506,550,620,725,804,886,962,1031,1060,1156,1270,1370]
const fps=24,total=fps*60
const cues=[
  [0,'강남역 11번 출구','같이 11m를 걸으면'],
  [62,'래퍼 여울','첫 공연을 앞둔 사람'],
  [114,'W','다가가기'],
  [150,'래퍼 여울','잠깐, 발소리 좀 내 봐요.\n저 횡단보도 신호음이랑 박자가 딱 맞네.'],
  [234,'Q','같이 걷기'],
  [298,'C','두 사람 앞에서 보기'],
  [359,'11 m 산책','보폭을 맞춰요'],
  [428,'래퍼 여울','첫 소절 정했어요.\n열한 번 출구, 두 사람 발소리로 시작할게요.'],
  [525,'K','낮과 밤을 한 장에'],
  [598,'단소 연주자 만복','밤에 다시 찾은 11번 출구'],
  [672,'W','인도를 따라 만복에게'],
  [766,'단소 연주자 만복','어이, 잠깐! 거기 누구십니까!\n아까부터 자꾸 눈이 마주치잖아요!'],
  [850,'Q','이번엔 만복과 같이'],
  [920,'C','나란히 밤 산책'],
  [992,'11 m 산책','조금만 더 걸어 볼까요?'],
  [1050,'단소 연주자 만복','이상하네. 같이 걸으니까 손이 안 떨려요.\n첫 곡은 그쪽 보고 불게요.'],
  [1148,'K','이야기와 사진 저장'],
  [1218,'J','산책 이야기 두 편이 수첩에 남았어요.'],
  [1330,'강남 시티','다음 11m는 누구와 걸을까요?']
]
function stamp(n){
  const ms=Math.round(n*1000/fps)
  return new Date(ms).toISOString().slice(11,23).replace('.',',')
}
const subs=cues.map(([start,who,line],i)=>[i+1,stamp(start)+' --> '+stamp(cues[i+1]?.[0]??total),
  '['+who+'] '+line].join('\n')).join('\n\n')+'\n'
const browser=await chromium.launch({channel:'chrome',timeout:120000,args:['--mute-audio']})
let enc,finished
try{
  const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,
    offline:true,reducedMotion:'reduce',acceptDownloads:true})
  p.setDefaultTimeout(95000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,220)))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
  await p.addInitScript(({render,total,fps})=>{
    for(const [k,v] of Object.entries({mute:render?0:1,quality:'high',night:0}))localStorage.setItem('gangnam:'+k,v)
    let held=false,frame,time=1000
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=cb=>{if(!held)return raf(()=>cb(time));frame=cb;return 1}
    window.freeze=async()=>{held=true;await new Promise(r=>raf(()=>raf(r)))}
    window.advance=n=>{window.sample=n/fps;frame(time+=1000/fps)}
    // Route the actual game's local effects graph to a file. No microphone,
    // external sound, OS mixer or live playback is used.
    if(render){
      window.sample=0
      window.AudioContext=class{
        constructor(){
          const raw=window.mix=new OfflineAudioContext(2,total*48000/fps,48000)
          return new Proxy(raw,{get(o,k){
            if(k==='currentTime')return window.sample
            if(k==='state')return 'running'
            const v=o[k];return typeof v==='function'?v.bind(o):v
          }})
        }
      }
    }
  },{total,render,fps})
  await p.goto(pathToFileURL(file).href)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1400)
  await p.evaluate(()=>freeze())
  await p.evaluate(async cues=>{
    const kr='"Noto Sans KR Variable"',en='"Barlow Condensed"'
    const chars=cues.flat().join('')+'11번 출구에서 함께 걸은 거리 실제 게임 화면 편집 지도 © OpenStreetMap 기여자 산책 이야기 다음 서울'
    for(const w of [500,700,900])await document.fonts.load(w+' 56px '+kr,chars)
    await document.fonts.load('italic 800 94px '+en,'GANGNAM CITY Q W E C K J 11 m')
    await document.fonts.ready
    const canvas=document.createElement('canvas')
    canvas.width=1920;canvas.height=1080
    const c=canvas.getContext('2d',{alpha:false})
    const world=document.querySelector('#world')
    if(world.width!==1920||world.height!==1080)throw Error('Render size')
    const white='#fffdf6',gold='#ffce3b',navy='#0c141f'
    function txt(s,x,y,size,w=900,color=white,enFace=false,align='left'){
      c.save()
      c.font=(enFace?'italic ':'')+w+' '+size+'px '+(enFace?en:kr)
      c.letterSpacing=(enFace?0:-size*.043)+'px'
      c.fillStyle=color;c.textAlign=align
      if(color!==navy){c.shadowColor='#0a0c13ab';c.shadowBlur=9;c.shadowOffsetY=3}
      const width=c.measureText(s).width
      if((align==='left'&&x+width>1908)||(align==='right'&&x-width<10))throw Error('Outside frame '+s)
      c.fillText(s,x,y)
      c.restore()
      return width
    }
    function rect(x,y,w,h,fill,r=0){c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
    function gradient(a,b,horizon=false,opacity=.94){
      const grad=horizon?c.createLinearGradient(a,0,b,0):c.createLinearGradient(0,a,0,b)
      grad.addColorStop(0,'rgba(5,12,22,'+opacity+')');grad.addColorStop(1,'rgba(5,12,22,0)')
      rect(0,0,1920,1080,grad)
    }
    function brand(x=80,y=91){
      const w=txt('GANGNAM',x,y,56,800,white,true)
      txt('CITY',x+w+11,y,56,800,gold,true)
    }
    function attribution(){
      txt('실제 게임 화면 편집',1843,970,24,700,white,false,'right')
      txt('지도 © OpenStreetMap 기여자',1843,1005,23,500,white,false,'right')
    }
    function key(k,label){
      rect(81,883,100,100,gold,18)
      txt(k,131,961,78,800,navy,true,'center')
      txt(label,211,965,68)
    }
    const result=()=>canvas.toDataURL('image/jpeg',.96).split(',')[1]
    window.loadJournal=async ([screen,card])=>{
      for(const [name,bytes] of [['book',screen],['pass',card]]){
        const im=window[name]=new Image()
        im.src='data:image/jpeg;base64,'+bytes;await im.decode()
      }
    }
    window.playFrame=([n,take,poster])=>{
      advance(n)
      if(!take)return
      const [at,who,line]=cues.findLast(([t])=>n>=t)
      const picture=(n>=455&&n<598)||(n>=1089&&n<1218)
      if(picture){
        c.drawImage(document.querySelector('#postcard'),0,0,1920,1080)
        gradient(0,215,false,.67)
        if(who==='K'){
          rect(78,54,58,58,gold,12)
          txt('K',106,99,47,800,navy,true,'center')
          txt(line,160,99,39)
        }
        txt('실제 게임 화면 편집',1840,91,25,700,white,false,'right')
      }else if(n>=1218&&n<1330){
        c.drawImage(window.book,0,0)
        brand(76,264)
        rect(78,405,86,86,gold,15);txt('J',119,473,71,800,navy,true,'center')
        txt('산책 이야기',73,602,75)
        txt('두 편이 수첩에 남았어요.',76,685,44,700,gold)
        c.save()
        c.shadowColor='#02071199';c.shadowBlur=42;c.shadowOffsetY=12
        c.drawImage(window.pass,1342,80,468,832)
        c.restore()
        attribution()
      }else{
        c.drawImage(world,0,0)
        gradient(1080,644)
        gradient(0,228,false,.64)
        brand();attribution()
        if(who.length===1)key(who,line)
        else if(line.includes('\n')){
          const [a,b]=line.split('\n')
          rect(80,791,7,43,gold)
          txt(at===150||at===766?'E  ·  '+who:who,111,828,42,900,gold)
          txt(a,78,913,58);txt(b,78,994,58)
        }else{
          txt(who,81,887,39,900,gold)
          txt(line,77,987,n<62?89:72)
        }
        if(n>=298&&n<455||n>=920&&n<1089){
          const distance=parseInt(document.querySelector('#walkGoal').innerText.match(/\d+/)?.[0]??'11',10)
          const x=1517
          txt('함께 걸은 거리',x,90,28,700,white)
          txt(distance+' / 11 m',1844,94,42,800,gold,true,'right')
          rect(x,116,325,6,'#ffffff66');rect(x,116,325*distance/11,6,gold)
        }
      }
      const bytes=result()
      if(!poster)return [bytes]
      rect(0,0,1920,1080,navy)
      c.drawImage(world,380,0,1920,1080)
      gradient(394,1100,true,1)
      gradient(1080,765,false,.76)
      brand(78,144)
      txt('11번 출구에서',69,458,106)
      txt('11',48,831,427,800,gold,true)
      txt('m',340,827,237,800,gold,true)
      txt('여울과 만복의 산책 이야기',78,942,48,700)
      attribution()
      return [bytes,result()]
    }
  },cues)
  if(render){
    enc=spawn('ffmpeg',['-y','-v','error','-nostdin','-threads','1','-filter_threads','1',
      '-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','pipe:0','-vf',
      'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-an','-threads','3','-c:v','libx264','-preset','veryfast','-crf','18','-g','48',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',video],
      {windowsHide:true,stdio:['pipe','ignore','inherit']})
    finished=once(enc,'exit')
  }
  const press=k=>p.keyboard.press(k)
  let approaching=false
  async function save(id){
    const pending=p.waitForEvent('download')
    await p.click('#photoSave')
    await (await pending).saveAs(out+id+'.jpg')
  }
  for(let n=0;n<total;n++){
    if(n===0||n===598||n===1330){
      if(n===598){await press('k');await press('n')}
      if(n===1330){await press('j');await press('n')}
      await press('p')
    }
    if(n===17||n===613||n===1342)await press('q')
    if(n===62)await press('2')
    if(n===606)await press('1')
    if(n===114||n===672){
      if(n===672)await press('r')
      await p.keyboard.down('w');approaching=true
    }
    if(approaching&&n>=123&&n%3===0&&await p.isVisible('#talk')){
      await p.keyboard.up('w');approaching=false
      console.log('meet',n,await p.innerText('#talk strong'))
    }
    if(n===150||n===766){
      assert.equal(approaching,false,'never reached '+n)
      await press('e')
    }
    if(n===234||n===850){
      assert.ok(await p.isVisible('#together'));await press('q')
    }
    if(n===246||n===866)await p.keyboard.down('w')
    if(n===298||n===920){
      await press('c')
      assert.match(await p.innerText('#notification'),/동행 정면/)
    }
    if(n===454||n===1088)await press('k')
    if(n===455||n===1089){
      await p.keyboard.up('w')
      assert.equal(await p.getAttribute('#quote','aria-pressed'),'true')
      await p.click('#photoMix')
    }
    if(n>=455&&n<598||n>=1089&&n<1218){
      const f=n<598?n-455:n-1089
      const ease=t=>(1-Math.cos(Math.PI*Math.min(1,Math.max(0,t))))*.5
      const value=n<598?100-85*ease(f/67)+35*ease((f-67)/39):86*ease(f/65)-36*ease((f-65)/38)
      await p.locator('#splitAmount').evaluate((el,x)=>{
        el.value=x;el.dispatchEvent(new Event('input',{bubbles:true}))
      },Math.round(value))
      if(n===594||n===1214)await save(n===594?'yeoul':'manbok')
    }
    if(n===1218){
      await press('k');await press('j')
      assert.match(await p.innerText('#walkTally strong'),/2 \/ 5/)
      await p.waitForTimeout(280)
      const journal=await p.screenshot({type:'jpeg',quality:97})
      const pending=p.waitForEvent('download')
      await p.click('#walkPass')
      const card=await pending
      assert.equal(card.suggestedFilename(),'Gangnam-11m-2-of-5.jpg')
      await card.saveAs(out+'earned-pass.jpg')
      await p.evaluate(data=>loadJournal(data),[journal.toString('base64'),readFileSync(out+'earned-pass.jpg','base64')])
    }
    const pair=await p.evaluate(args=>playFrame(args),[n,render||marks.includes(n),n===443])
    if([150,428,766,1050].includes(n)){
      const [,who,line]=cues.find(row=>row[0]===n)
      assert.ok(await p.isVisible('#dialogue'),'no line at '+n)
      assert.equal(await p.innerText('#dialogue b'),who)
      assert.equal(await p.innerText('#dialogue span'),line.replace('\n',' '))
      console.log(n,who,line.replace('\n',' '))
    }
    if(n%120===119)console.log('frames',n+1)
    if(!pair)continue
    const data=Buffer.from(pair[0],'base64')
    if(marks.includes(n))writeFileSync(out+n+'.jpg',data)
    if(pair[1])writeFileSync(out+'stories-cover.jpg',Buffer.from(pair[1],'base64'))
    if(render&&!enc.stdin.write(data))await once(enc.stdin,'drain')
  }
  assert.deepEqual(errors,[])
  assert.equal(build,digest(file))
  writeFileSync(out+'stories.ko.srt',subs)
  if(render){
    enc.stdin.end()
    assert.equal((await finished)[0],0)
    const audio=await p.evaluate(async()=>{
      const pcm=await window.mix.startRendering()
      const data=new Int16Array(pcm.length*2)
      for(let ch=0;ch<2;ch++){
        const samples=pcm.getChannelData(ch)
        for(let i=0;i<samples.length;i++)data[i*2+ch]=Math.round(31700*Math.tanh(2.65*samples[i]))
      }
      const bytes=new Uint8Array(data.buffer)
      let str=''
      for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384))
      return btoa(str)
    })
    const track=Buffer.from(audio,'base64')
    assert.equal(track.length,60*48000*4)
    assert.ok(track.some(n=>n!==0),'empty sound track')
    writeFileSync(out+'game.pcm',track)
    execFileSync('ffmpeg',['-y','-v','error','-nostdin','-i',video,'-f','s16le','-ar','48000','-ac','2',
      '-i',out+'game.pcm','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k',
      '-af','afade=in:d=0.22,afade=out:st=59:d=1','-movflags','+faststart',tmp],{windowsHide:true})
    const {streams:[v,a]}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',tmp],{windowsHide:true}))
    assert.deepEqual([v.width,v.height,+v.nb_frames,+v.duration,a.codec_name,+a.duration],[1920,1080,total,60,'aac',60])
    renameSync(tmp,out+'stories.mp4')
    const hashes=Object.fromEntries(['stories.mp4','stories-cover.jpg','stories.ko.srt','earned-pass.jpg'].map(name=>[name,digest(out+name)]))
    writeFileSync(out+'recording.json',JSON.stringify({game:build,total,fps,hashes},null,2))
  }
  console.log('PASS',render?'stories-film':'storyboard',build)
}finally{
  if(enc?.exitCode===null)enc.kill()
  await browser.close()
}
