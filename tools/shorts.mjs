// node tools/shorts.mjs
// Vertical, silent edit of tools/reel.mjs. The source and still are never
// rewritten. Requires the project's Playwright, local Chrome, FFmpeg + ffprobe.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const video = join(root, '강남 시티 그래픽 데모.mp4')
const still = join(root, 'tools/canopy.jpg')
const destination = join(root, 'marketing/gangnam')
const tmp = mkdtempSync(join(tmpdir(), 'gangnam-11-'))
const width = 1080, height = 1920, fps = 24, reelStart = -430
const cutName = 'exit11-short.mp4', coverName = 'exit11-cover.jpg'
const options = { cwd: tmp, windowsHide: true, encoding: 'utf8' }
function ff(...args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-filter_threads', '1', '-filter_complex_threads', '1', '-threads', '1', ...args],
  { ...options, stdio: ['ignore', 'inherit', 'inherit'] })
}
function probe(file) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-threads', '1',
    '-show_streams', '-of', 'json', file], options)).streams
}

// in: source frame number in reel.mjs. count: frames at 24 fps in the cut.
// The focus is the x coordinate in the 1440px recording, before scaling.
const shots = [
  { in: -302, count: 48, focus: 592, span: 560, top: 206, cue: 'question' },
  { in: 266, count: 89, focus: 720, span: 656, top: 244, cue: 'answer' },
  { in: 355, count: 56, step: 3, focus: 720, span: 656, top: 244, cue: 'canopy' },
  { in: 523, count: 24, step: 2, focus: 720, span: 656, top: 244, cue: 'canopy' },
  { in: 571, count: 24, focus: 618, span: 660, top: 210, cue: 'landing' },
  { in: 21, count: 32, focus: 598, span: 656, top: 210, cue: 'landing' },
  { in: 616, count: 40, focus: 636, span: 656, top: 210, cue: 'night' },
  { in: 803, count: 54, focus: 588, span: 560, top: 206, cue: 'outro' }
]
const cover = { span: 690, top: 282, focus: 720, cue: 'cover' }
for (const shot of [...shots, cover]) {
  shot.h = Math.round((width * 810 / shot.span) / 2) * 2
}

// Only local font files and text are sent to this offline typesetter. Neither
// the game nor any site is opened. Gameplay pixels stay in the FFmpeg pipeline.
async function plates() {
  const fonts = join(root, 'node_modules/@fontsource-variable/noto-sans-kr')
  const latin = join(root, 'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2')
  const inline = file => 'url(data:font/woff2;base64,' + readFileSync(file).toString('base64') + ')'
  const css = readFileSync(join(fonts, 'index.css'), 'utf8')
    .replace(/url\(([^)]*)\)/g, (_, file) => inline(join(fonts, file)))
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 120000 })
  try {
    const page = await browser.newPage({ offline: true, viewport: { width, height } })
    await page.setContent('<style>' + css + '@font-face{font-family:Display;font-weight:800;font-style:italic;src:' +
      inline(latin) + '}</style><canvas width="1080" height="1920"></canvas>')
    await page.evaluate(async () => {
      const kr = '"Noto Sans KR Variable"'
      const words = '강남역 11번 출구야. 넌 어디쯤이야? 나 지금 내리는 중! 지하철 말고 낙하산으로 약속 장소에 착지 완료 벌써 밤이라고 강남 시티 다음엔 몇 번 출구에서 볼까 지도 © OpenStreetMap 기여자 실제 플레이'
      for (const w of [500, 700, 900]) await document.fonts.load(w+' 48px '+kr, words)
      await document.fonts.load('italic 800 56px Display','GANGNAM CITY 11')
      await document.fonts.ready
      const ctx = document.querySelector('canvas').getContext('2d')
      const white='#fffefa', yellow='#ffda32', ink='#07101d'
      function label(value, x, y, px, weight, color, spacing=0, family=kr) {
        ctx.font=(family==='Display'?'italic ':'')+weight+' '+px+'px '+family
        ctx.letterSpacing=spacing+'px'
        ctx.fillStyle=color
        ctx.fillText(value,x,y)
        return ctx.measureText(value).width
      }
      function shadow(size) {
        ctx.shadowColor='rgba(1,6,17,.55)'
        ctx.shadowBlur=size
        ctx.shadowOffsetY=size*.22
      }
      function line(tokens, y, px, weight=900) {
        let x=81
        for (const [text,color] of tokens)
          x+=label(text,x,y,px,weight,color||white,-px*.034)
        if (x>925) throw Error('Outside caption-safe area: '+tokens[0][0]+' '+x)
      }
      function gradient(start, end, stops) {
        const fill=ctx.createLinearGradient(0,start,0,end)
        for(const [p,a] of stops) fill.addColorStop(p,'rgba(5,12,24,'+a+')')
        ctx.fillStyle=fill
        ctx.fillRect(0,0,1080,1920)
      }
      function station(x,y) {
        ctx.fillStyle=yellow
        ctx.beginPath()
        ctx.roundRect(x,y-60,72,72,8)
        ctx.fill()
        label('11',x+9,y-3,61,800,ink,-1,'Display')
        label('강남역',x+90,y,60,900,white,-3)
      }
      window.plate=({top,h,cue},layer)=>{
        ctx.clearRect(0,0,1080,1920)
        ctx.save()
        if(layer==='mask'){
          const alpha=ctx.createLinearGradient(0,0,0,1920)
          for(const [pos,col] of [[top,'#000'],[top+96,'#fff'],[top+h-260,'#fff'],[top+h,'#000']])
            alpha.addColorStop(pos/1920,col)
          ctx.fillStyle=alpha
          ctx.fillRect(0,0,1080,1920)
        } else if (layer==='frame') {
          gradient(top-144,top+160,[[0,.84],[.46,.72],[.78,.19],[1,0]])
          gradient(965,Math.min(top+h+90,1760),[[0,0],[.22,.12],[.51,.68],[.8,.86],[1,.91]])
          shadow(9)
          const w=label('GANGNAM',84,212,51,800,white,.7,'Display')
          label('CITY',94+w,212,51,800,yellow,.7,'Display')
          label('실제 플레이',755,210,30,700,white,-1.2)
          label('지도 © OpenStreetMap 기여자',86,1529,27,500,'#c7d1e0',-.2)
        } else {
          shadow(14)
          if(cue==='question'){
            line([['강남역 '],['11번 출구',yellow],['야.']],1288,68,700)
            line([['넌 어디쯤이야?']],1430,124)
          } else if(cue==='answer'){
            line([['나 지금']],1288,76,700)
            line([['내리는 중',yellow],['!']],1430,135)
          } else if(cue==='canopy'){
            line([['지하철 말고']],1288,73,700)
            line([['낙하산',yellow],['으로.']],1430,130)
          } else if(cue==='landing'){
            line([['약속 장소에']],1288,70,700)
            line([['착지 완료',yellow],['!']],1430,132)
          } else if(cue==='night'){
            line([['근데 벌써']],1288,75,700)
            line([['밤',yellow],['이라고?']],1430,132)
          } else if(cue==='outro'){
            line([['강남 ',white],['시티',yellow]],1350,174)
            line([['다음엔 몇 번 출구에서 볼까?']],1443,57,700)
          } else if(cue==='cover'){
            station(86,1197)
            line([['낙하산',yellow],['으로']],1330,121)
            line([['내린다고?']],1457,130)
          }
        }
        ctx.restore()
        return ctx.canvas.toDataURL().split(',')[1]
      }
    })
    const drawn=new Set()
    for (const shot of [...shots,cover]) {
      for (const layer of ['mask','frame','caption']) {
        const name = layer==='caption' ? shot.cue : layer+'-'+shot.h+'-'+shot.top
        if(!drawn.has(name)){
          const png = await page.evaluate(([s,l])=>window.plate(s,l),[shot,layer])
          writeFileSync(join(tmp,name+'.png'),Buffer.from(png,'base64'))
          drawn.add(name)
        }
        shot[layer]=name+'.png'
      }
    }
  } finally { await browser.close() }
}

function compose(shot,i) {
  const portrait=shot===cover
  const step=shot.step||1
  const start=portrait?[]:['-ss',String((shot.in-reelStart)/fps)]
  const cropX=shot.focus-shot.span/2
  const animate=i>0 && shots[i-1].cue!==shot.cue
  const y=animate ? 'round(36*pow(max(0,1-n/7),3))':'0'
  const filters=[
    (step>1?"select='not(mod(n,"+step+"))',":'')+'setpts=N/('+fps+'*TB)',
    'crop='+shot.span+':810:'+cropX+':0',
    'scale='+width+':'+shot.h+':flags=lanczos:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709',
    'setsar=1','format=yuv420p','split'
  ]
  // Carry the shot's own ambient colour through the app's top and bottom
  // button zones. Only the defocused bleed changes aspect ratio.
  const graph='[0:v]'+filters.join(',')+'[scene][colour];'+
    '[colour]scale=144:256,gblur=sigma=11,scale=1080:1920,setsar=1[bleed];'+
    '[scene]pad='+width+':'+height+':0:'+shot.top+'[inset];'+
    '[3:v]format=gray[mask];[inset][mask]alphamerge[sharp];'+
    '[bleed][sharp]overlay[plate];[plate][1:v]overlay[bed];[bed][2:v]overlay=y=\''+y+'\''
  const encode=portrait?['-q:v','1','-pix_fmt','yuvj444p',coverName]:
    ['-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',
     '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
     '-r',String(fps),'-video_track_timescale','12288',i+'.mp4']
  ff(...start,'-i',portrait?still:video,'-threads','1','-i',shot.frame,
    '-threads','1','-i',shot.caption,'-threads','1','-i',shot.mask,'-filter_complex',graph,
    '-frames:v',String(shot.count||1),'-an','-threads','2',...encode)
}

try {
  const [src]=probe(video)
  assert.equal(src.width,1440)
  assert.equal(src.height,810)
  assert.equal(src.avg_frame_rate,'24/1')
  assert.equal(+src.nb_frames,1295)
  await plates()
  compose(cover,-1)
  for(const [i,s] of shots.entries()){
    console.log('Shot',i+1,s.cue)
    compose(s,i)
  }
  writeFileSync(join(tmp,'cuts.txt'),shots.map((_,i)=>'file '+i+'.mp4').join('\n'))
  ff('-f','concat','-safe','0','-i','cuts.txt','-an','-c:v','copy','-movflags','+faststart',cutName)
  const streams=probe(cutName)
  assert.equal(streams.length,1)
  const [result]=streams
  assert.equal(result.width,width)
  assert.equal(result.height,height)
  assert.equal(result.avg_frame_rate,'24/1')
  assert.equal(result.pix_fmt,'yuv420p')
  assert.equal(+result.nb_frames,shots.reduce((total,s)=>total+s.count,0))
  mkdirSync(destination,{recursive:true})
  for (const file of [cutName,coverName]) copyFileSync(join(tmp,file),join(destination,file))
  console.log(cutName,coverName,result.width,result.height,result.duration,'s',result.nb_frames,'frames')
} finally {
  rmSync(tmp,{recursive:true,force:true})
}
