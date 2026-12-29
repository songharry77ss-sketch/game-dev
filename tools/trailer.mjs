// Rebuild using the game only. Run road-clip.mjs, journal-test.mjs and reel.mjs first.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const work='tools/.trailer',dest='marketing/gangnam'
const master='강남 시티 그래픽 데모.mp4'
const speeds=JSON.parse(readFileSync(work+'/speeds.json','utf8'))
mkdirSync(dest,{recursive:true})
const fps=24
// First column follows reel.mjs's signed frame numbers. No change to playback speed.
const clips=[
  [239,84,'air','강남역에서 내립니다','210 M    /    SEOUL'],
  [373,60,'glide','11번 출구 쪽으로요.','GANGNAM STATION'],
  [543,48,'land','',''],
  [22,82,'walk','약속 장소까지 걸어가다','01    /    ON FOOT'],
  [-378,111,'walk','누구한테 먼저 말을 걸까?','EXIT 11'],
  [-217,45,'talk','단소 연주자 만복','01    /    MANBOK'],
  [-158,46,'talk','캐스터 단비','02    /    DANBI'],
  [-96,47,'talk','래퍼 여울','03    /    YEOUL'],
  [-31,30,'talk','',''],
  [0,64,'journal','다섯 명을 찾아보세요','J    /    JOURNAL'],
  [1,109,'drive','강남대로를 2.6 km 달리면','T    /    TIME ATTACK'],
  [114,78,'drive','내 기록은 몇 초일까?','C    /    DRIVER VIEW'],
  [608,108,'walk','같은 길을 밤에 걸으면','N    /    NIGHT WALK'],
  [737,65,'walk','낮에 본 얼굴이 보인다.','EXIT 11'],
  [802,62,'end','강남 시티','GANGNAM CITY']
]
const total=clips.reduce((sum,row)=>sum+row[1],0)
const ff=(...args)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-filter_threads','1','-filter_complex_threads','1',...args],{windowsHide:true,stdio:['ignore','inherit','inherit']})
const family='node_modules/@fontsource-variable/noto-sans-kr/'
const face=src=>'url(data:font/woff2;base64,'+readFileSync(src).toString('base64')+')'
const sheet=readFileSync(family+'index.css','utf8').replace(/url\(([^)]*)\)/g,(_,file)=>face(family+file))
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await browser.newPage({offline:true})
  await page.setContent('<style>'+sheet+'@font-face{font-family:Title;src:'+face('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2')+';font-weight:800;font-style:italic}</style><canvas width="1440" height="810"></canvas>')
  await page.evaluate(async clips=>{
    await document.fonts.load('italic 800 72px Title')
    for(const weight of [500,800,900])await document.fonts.load(weight+' 48px "Noto Sans KR Variable"',clips.flat().join('')+'지도 © OpenStreetMap 기여자 실제 플레이 싱글 플레이 체험판')
    await document.fonts.ready
  },clips)
  for(const [i,clip] of clips.entries()){
    const png=await page.evaluate(([,frames,kind,korean,en])=>{
      const canvas=document.querySelector('canvas'),c=canvas.getContext('2d')
      const gold='#ffda32',kr='"Noto Sans KR Variable"',white='#fff'
      c.clearRect(0,0,1440,810)
      const gradient=c.createLinearGradient(0,kind==='end'?200:475,0,810)
      gradient.addColorStop(0,'#030b1800');gradient.addColorStop(1,'#030b18da')
      c.fillStyle=gradient;c.fillRect(0,0,1440,810)
      c.shadowColor='#050b16ad';c.shadowBlur=12;c.shadowOffsetY=3
      const label=(font,color,s,x,y)=>{c.fillStyle=color;c.font=font;c.fillText(s,x,y);return c.measureText(s).width}
      c.textAlign='right'
      label('500 15px '+kr,white,'실제 플레이   /   지도 © OpenStreetMap 기여자',1380,768)
      c.textAlign='left'
      if(kind==='end'){
        const font='italic 800 138px Title'
        const w=label(font,white,'GANGNAM',64,667)
        label(font,gold,'CITY',64+w+22,667)
        label('800 32px '+kr,white,korean+'    /    싱글 플레이 체험판',72,732)
      }else if(kind==='journal'){
        label('italic 800 31px Title',gold,en,68,601)
        label('900 50px '+kr,white,'다섯 명을',68,670)
        label('900 50px '+kr,white,'찾아보세요',68,732)
      }else if(korean){
        c.fillStyle=gold;c.fillRect(68,638,41,5)
        label('italic 800 30px Title',gold,en,66,683)
        c.letterSpacing='-1.5px'
        label('900 55px '+kr,white,korean,64,751)
      }
      return canvas.toDataURL().split(',')[1]
    },clip)
    writeFileSync(work+'/title-'+i+'.png',Buffer.from(png,'base64'))
  }
  // Recreate the traffic, footsteps, landing and engine effects with the same
  // Web Audio graph as the game, timed to this edit. No music or live-device audio.
  const graph=readFileSync('src/audio.js','utf8').replace('export class Sound','window.GameSound=class Sound')
  await page.addScriptTag({content:graph})
  const pcm=await page.evaluate(async({clips,speeds,total,fps})=>{
    const raw=new OfflineAudioContext(2,total*48000/fps,48000)
    let offset=0,time=0
    const ctx=new Proxy(raw,{get(o,k){if(k==='currentTime')return time;const x=o[k];return typeof x==='function'?x.bind(o):x}})
    const env=new window.GameSound()
    env.ctx=ctx;env.init();env.volume()
    for(const [start,frames,kind] of clips){
      for(let i=0;i<frames;i++){
        time=(offset+i)/fps
        const airborne=kind==='air'||kind==='glide'||(kind==='land'&&i<27)
        const car=kind==='drive',walk=kind==='walk'||kind==='end'
        const p={x:21,z:0,mode:car?'car':'walk',yaw:0,grounded:!airborne,
          vy:kind==='air'?-Math.min(43,22+i*.32):airborne?-4.65:0,
          speed:car?speeds[start+i]/3.6:walk?1.55:0,gas:car}
        const passing=[{width:2.25,x:15,z:time*10%66-33,yaw:Math.PI,speed:10},{width:1.88,x:13,z:34-time*14%68,yaw:0,speed:14}]
        if(i===0&&kind==='drive'&&start===1)env.door()
        if(i===0&&kind==='journal')env.goal()
        env.update(1/fps,p,airborne?[]:passing)
      }
      offset+=frames
    }
    const result=await raw.startRendering()
    const data=new Int16Array(result.length*2)
    for(let j=0;j<2;j++){
      const ch=result.getChannelData(j)
      for(let i=0;i<result.length;i++)data[i*2+j]=Math.round(Math.tanh(ch[i]*2.65)*31700)
    }
    let s=''
    const bytes=new Uint8Array(data.buffer)
    for(let k=0;k<bytes.length;k+=16384)s+=String.fromCharCode(...bytes.subarray(k,k+16384))
    return btoa(s)
  },{clips,speeds,total,fps})
  const bytes=Buffer.from(pcm,'base64')
  assert.equal(bytes.length,total*48000/fps*4)
  writeFileSync(work+'/fx.pcm',bytes)
  console.log('Typeset',clips.length,'shots and mixed game ambience for',total/fps,'seconds')
}finally{await browser.close()}
for(const [i,[start,n,kind]] of clips.entries()){
  const source=kind==='journal'?['-loop','1','-framerate','24','-i','tools/book-pc.jpg']:
    ['-ss',String((kind==='drive'?start:430+start)/fps),'-i',kind==='drive'?work+'/time-attack.mp4':master]
  const tail=kind==='end'?',fade=out:st=2.14:d=0.42':''
  const graph='[1:v]format=rgba,fade=t=in:st=0:d=0.15:alpha=1[cap];[0:v][cap]overlay=0:0,format=yuv420p'+tail
  ff(...source,'-threads','1','-loop','1','-framerate','24','-i',work+'/title-'+i+'.png','-filter_complex',graph,
    '-frames:v',String(n),'-an','-c:v','libx264','-threads','2','-preset','veryfast','-crf','17','-r','24',work+'/scene-'+i+'.mp4')
  console.log(i,kind,n)
}
writeFileSync(work+'/cuts.txt',clips.map((_,i)=>"file 'scene-"+i+".mp4'").join('\n'))
const out=work+'/gangnam-city-trailer.mp4'
ff('-f','concat','-safe','0','-i',work+'/cuts.txt','-f','s16le','-ar','48000','-ac','2','-i',work+'/fx.pcm',
  '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=in:d=0.14,afade=out:st='+(total/fps-.55)+':d=0.55','-movflags','+faststart',out)
const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',out],{windowsHide:true})).streams
assert.equal(Number(meta[0].nb_frames),total)
assert.equal(meta[1].codec_name,'aac')
assert.ok(Math.abs(meta[0].duration-meta[1].duration)<.08)
copyFileSync(out,resolve(dest,'gangnam-city-trailer.mp4'))
console.log('Trailer ready',total,'frames',meta[0].duration,'seconds')
