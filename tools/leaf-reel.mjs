// Render editorial crops from one unmodified P walk. Each pair of shots is
// from the very same WebGL frame. The slow sections use every recorded step.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const out='tools/autumn/',encode=process.argv.includes('--render')
const manifest=JSON.parse(readFileSync(out+'recording.json'))
const game=readFileSync('강남 드라이브.html')
assert.equal(createHash('sha256').update(game).digest('hex'),manifest.sha256)
assert.equal(manifest.frames.length,600)
assert.equal(manifest.stepHz,72)
const samples=new Set([-1,0,33,84,96,137,146,201,212,247,287])
const browser=await chromium.launch({channel:'chrome',timeout:110000})
let codec,complete
try{
  const p=await browser.newPage({offline:true})
  const fonts=game.toString('utf8').match(/@font-face\s*\{[^}]+\}/g)
  assert.equal(fonts.length,127)
  await p.setContent('<meta charset=utf-8><style>'+fonts.join('\n')+'</style>')
  await p.evaluate(async()=>{
    const kr='"Noto Sans KR Variable"',en='"Barlow Condensed"'
    const words='강남역 11번 출구 실제 게임 화면 편집 지도 © OpenStreetMap 기여자 낙엽을 찬 사람은? 세 사람의 발끝을 보세요 모두 한 번 더 걷기 만복 단소 연주자 래퍼 여울 캐스터 단비 배속 산책 확대'
    for(const w of [500,700,900])await document.fonts.load(w+' 48px '+kr,words)
    await document.fonts.load('italic 800 60px '+en,'GANGNAM CITY EXIT 11 REPLAY 01 02 03 P')
    await document.fonts.ready
    const canvas=document.createElement('canvas')
    canvas.width=1080;canvas.height=1920
    const ctx=canvas.getContext('2d',{alpha:false}),gold='#ffcd4a',ink='#08121c',white='#fffdf6'
    ctx.imageSmoothingQuality='high'
    function text(s,x,y,size,weight=900,col=white,latin=false,right=false){
      ctx.font=(latin?'italic ':'')+weight+' '+size+'px '+(latin?en:kr)
      ctx.letterSpacing=latin?'-.3px':-size*.037+'px'
      ctx.fillStyle=col;ctx.textAlign=right?'right':'left'
      ctx.fillText(s,x,y)
      return ctx.measureText(s).width
    }
    function box(x,y,w,h,col){ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
    const trio=[
      {name:'만복',role:'단소 연주자',x:467,y:927,cx:462},
      {name:'여울',role:'래퍼',x:1068,y:1100,cx:1020},
      {name:'단비',role:'캐스터',x:1997,y:1075,cx:1990}
    ]
    window.paint=async({data,n})=>{
      const source=new Image()
      source.src='data:image/jpeg;base64,'+data
      await source.decode()
      if(source.width!==2304||source.height!==1296)throw Error('Source dimensions')
      const cover=n===-1,replay=n>=54&&n<234,closing=n>=234
      const id=replay?Math.floor((n-54)/60):cover?2:closing?1:2
      const actor=trio[id]
      const age=replay?(n-54)%60:closing?n-234:n
      ctx.drawImage(source,786,0,729,1296,0,0,1080,1920)
      box(0,0,1080,1920,'#060e18ed')
      const w=text('GANGNAM',72,173,53,800,white,true)
      text('CITY',83+w,173,53,800,gold,true)
      text('강남역 11번 출구',941,171,34,700,'#e9edea',false,true)
      if(replay){
        const l=text('0'+(id+1),70,308,88,800,gold,true)
        const a=text(actor.name,98+l,309,83)
        text(actor.role,126+l+a,306,41,700,'#dce2eb')
        text('1/3배속',937,304,42,900,gold,false,true)
      }else if(closing){
        const l=text('정답은',65,308,78)
        text('세 사람 모두!',90+l,308,78,900,gold)
      }else{
        const l=text('낙엽을',65,308,83,900,gold)
        text('찬 사람은?',90+l,308,83)
      }
      // Actor and feet come from the same instant, without interpolated frames.
      if(replay){
        const size=1170-age*1.3
        const x=Math.max(0,Math.min(source.width-size,actor.cx-size/2))
        ctx.drawImage(source,x,0,size,size*608/1080,0,365,1080,608)
      }else ctx.drawImage(source,0,0,2304,1296,0,365,1080,608)
      box(0,973,1080,7,gold)
      const sw=replay?602-age*.48:cover?586:788
      const sh=sw*552/1080
      const x=Math.min(2304-sw,Math.max(0,actor.x-sw/2))
      const y=Math.min(1296-sh,actor.y-sh/2)
      ctx.drawImage(source,x,y,sw,sh,0,980,1080,552)
      const shade=ctx.createLinearGradient(0,1395,0,1532)
      shade.addColorStop(0,'#07111b00');shade.addColorStop(1,'#07111b9a')
      box(0,1395,1080,137,shade)
      if(replay){
        text('REPLAY',75,1587,43,800,gold,true)
        for(let i=0;i<3;i++){
          const x=235+i*225
          box(x,1568,207,8,'#ffffff44')
          if(i<=id)box(x,1568,207*(i<id?1:(age+1)/60),8,gold)
        }
      }else if(closing){
        box(74,1547,56,57,gold)
        text('P',90,1593,49,800,ink,true)
        text('한 번 더 걷기',150,1592,43,900)
      }else text('세 사람의 발끝을 보세요',73,1590,46)
      text('실제 게임 화면 확대 편집',76,1667,27,500,'#bdc7d2')
      text('지도 © OpenStreetMap 기여자',939,1667,27,500,'#bdc7d2',false,true)
      return canvas.toDataURL('image/jpeg',cover?.987:.962).split(',')[1]
    }
  })
  if(encode){
    codec=spawn('ffmpeg',['-nostdin','-v','error','-y','-threads','1','-f','image2pipe','-framerate','24',
      '-c:v','mjpeg','-i','pipe:0','-an','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-threads','3','-c:v','libx264','-preset','veryfast','-crf','16','-g','24','-color_range','tv',
      '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-movflags','+faststart',out+'leaves.tmp.mp4'],
      {windowsHide:true,stdio:['pipe','ignore','inherit']})
    complete=once(codec,'close')
  }
  for(let n=-1;n<288;n++){
    if(!encode&&!samples.has(n))continue
    const frame=n<0?338:n<54?300+3*n:n<114?349+n-54:n<174?157+n-114:n<234?301+n-174:439+3*(n-234)
    const data=readFileSync(out+'raw/'+String(frame).padStart(3,'0')+'.jpg').toString('base64')
    const bytes=Buffer.from(await p.evaluate(v=>paint(v),{data,n}),'base64')
    if(samples.has(n))writeFileSync(out+(n<0?'leaves-cover':'edit-'+n)+'.jpg',bytes)
    if(encode&&n>=0&&!codec.stdin.write(bytes))await once(codec.stdin,'drain')
  }
  if(encode){
    codec.stdin.end()
    assert.equal((await complete)[0],0)
    const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',out+'leaves.tmp.mp4'],
      {windowsHide:true,encoding:'utf8'}))
    assert.equal(streams.length,1)
    const [v]=streams
    assert.deepEqual([v.codec_name,v.width,v.height,v.avg_frame_rate,+v.nb_frames,+v.duration],['h264',1080,1920,'24/1',288,12])
    renameSync(out+'leaves.tmp.mp4',out+'leaves.mp4')
  }
  console.log(encode?'Verified 288 frames':'Cover and edit samples ready')
}finally{
  if(codec&&codec.exitCode===null)codec.stdin.end()
  await browser.close()
}
