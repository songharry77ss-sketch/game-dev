// Local photo epilogue. No browser, generated assets or intermediate files.
// node tools/shelter-journal.mjs --draft   (test against the earlier release)
// node tools/shelter-journal.mjs           (use the new mobile playthrough)
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

const args = process.argv.slice(2)
assert(args.length === 0 || (args.length === 1 && args[0] === '--draft'))
const draft = args.includes('--draft')
const root = fileURLToPath(new URL('../', import.meta.url))
const src = join(root, 'studio/turns', draft ? 'timber-release' : 'shelter-journal/photos')
const out = join(root, 'studio/turns', draft ? 'shelter-draft' : 'shelter-journal/rebuilt')
const music = join(root, 'public/music.mp3')
const title = '첫집'
const movie = title + '.mp4'
const poster = title + '-cover.jpg'
const font = 'C:/Windows/Fonts/malgunbd.ttf'
const fps = 30
// The two photographs of the hammer share one line and one subtitle cue.
const cues = [
  {words:['단우가 모아 둔 나무,', '미르는 어디에 썼을까?'], size:67, photos:[['02-advice',78]]},
  {words:['집터로 가는 길에', '저장하고 다시 열었더니…'], size:62, photos:[['04-walk',84]]},
  {words:['“단우 말대로 곧네.', '기둥으로 딱 좋아.”'], size:71, photos:[['05-timber',42],['05-hammer',60]]},
  {words:['“오늘은 따뜻하게', '자겠어.”'], size:72, photos:[['06-shelter',78]]},
  {words:['미르의 집 1단계 완공', '가족의 행복 +8 (최대 100)'], size:60, photos:[['07-complete',90]]},
]
const shots = cues.flatMap((cue, index) => cue.photos.map(([name, frames]) => ({
  // Impact followed by the next raised hammer, in actual capture order.
  index, frames, name, path:join(src,(!draft&&name==='05-timber'?'swing2':name)+'.png')
})))
const frames = shots.reduce((n, shot) => n+shot.frames,0)
const seconds = frames / fps
assert(seconds <= 15)
for (const {path} of shots) {
  const png = readFileSync(path)
  assert.equal(png.toString('ascii',1,4),'PNG',path)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1080,1920],path)
}
assert(existsSync(font) && existsSync(music))
mkdirSync(out,{recursive:true})
const run = (bin,params) => execFileSync(bin,params,{
  cwd:out,encoding:'utf8',windowsHide:true,timeout:120000
})
const ff = (...params) => run('ffmpeg',[
  '-nostdin','-hide_banner','-loglevel','error','-xerror','-y',
  '-filter_complex_threads','2','-filter_threads','2','-threads','2',...params
])
const box = (x,y,w,h,color) =>
  'drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color=0x'+color+':t=fill'
const label = (words, size, y, color) =>
  "drawtext=fontfile='"+font.replace(':','\\:')+"':text='"+words+
  "':fontsize="+size+":fontcolor=0x"+color+":x=(w-tw)/2:y="+y+
  '-th/2:shadowcolor=0x061918@0.45:shadowy=3'

// A softly defocused extension of each photograph sits behind a sharp inset.
// Crop out the conversation controls, keeping both hands, the timber and the
// final HUD reward. The cover never shows the line that gives away the answer.
function frame(input, shot, cover = false) {
  const index = cover ? 0 : shot.index
  const {words,size} = cues[index]
  const y = cover ? 598 : 508
  // Push in for the second tool detail, then pull back for the last line.
  // The house needs the taller crop to include the resident behind it.
  const [crop,h] = shot.name === '07-complete' ? ['1080:1296:0:404',1180]
    : shot.name === '05-hammer' ? ['970:1104:14:404',1120]
    : ['1080:1230:0:310',1120]
  const fg =  'photo'+input
  const bg = 'paper'+input
  const fgIn = fg+'In'
  const bgIn = bg+'In'
  const stamp = cover ? '첫날 그 후' : '첫날 그 후     '+String(index+1).padStart(2,'0')+' / 05'
  const draw = [
    box(48,y-2,984,2,'DAB772@0.8'), box(48,y+h,984,2,'DAB772@0.8'),
    box(124,y-301,154,2,'DCB977@0.7'), box(802,y-301,154,2,'DCB977@0.7'),
    label('에테르 섬   ·   게임 사진 일지',34,y-301,'F7D694'),
    label(words[0],size,y-195,'FFF7E6'),
    label(words[1],size,y-98,'FFDC8A'),
    label(stamp,34,y+h+69,'F4DEC0')
  ]
  if (!cover) for (let i=0; i<cues.length; i++) {
    draw.push(box(380+66*i,y+h+130,56,5,i<=index?'FFD88C':'ADC4BD@0.38'))
  }
  return [
    '['+input+':v]format=yuv444p,split['+fgIn+']['+bgIn+']',
    '['+bgIn+']scale=108:192:flags=area,gblur=sigma=8,scale=1080:1920,'+
      box(0,0,1080,1920,'082425@0.88')+'['+bg+']',
    '['+fgIn+']crop='+crop+',scale=984:'+h+':flags=lanczos,setsar=1['+fg+']',
    '['+bg+']['+fg+']overlay=48:'+y+':format=yuv444,'+draw.join(',')+',setsar=1'
  ].join(';')
}

// Style each still once, then repeat intact frames. No tweening or changes in
// game speed are implied by the gaps between photographs.
const imageArgs = path => ['-framerate',String(fps),'-i',path]
const filters = shots.map((shot,i) => frame(i,shot)+',format=yuv420p,loop=loop='+
  (shot.frames-1)+':size=1:start=0,setpts=N/('+fps+'*TB)[s'+i+']')
filters.push(shots.map((_,i)=>'[s'+i+']').join('')+'concat=n='+shots.length+':v=1:a=0[v]')
ff(...shots.flatMap(shot=>imageArgs(shot.path)), '-i',music,
  '-filter_complex',filters.join(';'),'-map','[v]','-map',shots.length+':a',
  '-t',String(seconds),'-r',String(fps),
  '-af','volume=3dB,afade=t=in:d=0.25,afade=t=out:st='+(seconds-1.4)+':d=1.4',
  '-ar','48000','-ac','2','-c:a','aac','-b:a','160k',
  '-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-threads','3',
  '-crf','16','-movflags','+faststart',movie)
const probe = file => JSON.parse(run('ffprobe',['-v','error','-show_streams','-of','json',file])).streams
const [v,a] = probe(movie)
assert.deepEqual([v.width,v.height,v.codec_name,v.pix_fmt,+v.nb_frames,v.avg_frame_rate,
  +v.duration,a.codec_name,+a.sample_rate,a.channels],
  [1080,1920,'h264','yuv420p',frames,'30/1',seconds,'aac',48000,2])
assert(Math.abs(+a.duration-seconds)<.03)

const hero = shots.find(shot => shot.name === (draft?'05-timber':'05-hammer'))
ff(...imageArgs(hero.path),'-filter_complex',frame(0,hero,true),
  '-frames:v','1','-q:v','2',poster)
const [cover] = probe(poster)
assert.deepEqual([cover.width,cover.height],[1080,1920])
let at = 0
const select = shots.map(({frames})=>{
  const sample = at+Math.floor(frames/2)
  at+=frames
  return 'eq(n,'+sample+')'
}).join('+')
ff('-i',movie,'-vf',"select='"+select+"',scale=360:640:flags=lanczos,tile=3x2",
  '-frames:v','1','-q:v','2','검수.jpg')
const stamp = n => '00:00:'+(n/fps).toFixed(3).padStart(6,'0').replace('.',',')
let cursor = 0
const subtitles = cues.map(({words,photos},i)=>{
  const start = cursor
  for (const [,length] of photos) cursor+=length
  return [i+1,stamp(start)+' --> '+stamp(cursor),...words,''].join('\n')
})
assert.equal(cursor,frames)
writeFileSync(join(out,title+'.srt'),subtitles.join('\n'),'utf8')
console.log(out, frames+' frames, '+seconds+' seconds, 30fps. '+shots.length+' game photos.')
