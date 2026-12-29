// Eight uncropped screenshots from the release, with the island score.
// Render at one still per cut, then expand to 30 fps for phone playback.
import {execFileSync} from 'node:child_process'
import {writeFileSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const cwd=fileURLToPath(new URL('../studio/turns/timber-release/',import.meta.url))
const run=(bin,args)=>execFileSync(bin,args,{cwd,encoding:'utf8',windowsHide:true,timeout:90000})
const files=['01-worry','02-advice','03-thanks','04-walk','05-timber','05-hammer','06-shelter','07-complete']
const captions=['오늘은 어디서 자야 할지 걱정이야.','내가 모은 나무 중에 곧은 게 있어.','고마워. 그럼 집터부터 다져 볼게.',
  '단우 덕에 잠자리 걱정은 덜었어.','단우 말대로 곧네. 기둥으로 딱 좋아.','오늘은 따뜻하게 자겠어.','미르의 집 1단계 완공 · 행복 +8']
const cuts=[0,3,6,9,12,17,20,24],show=[3,3,3,3,2,3,3,4]
for(const f of files){
  const raw=readFileSync(cwd+f+'.png')
  assert.deepEqual([raw.readUInt32BE(16),raw.readUInt32BE(20)],[1080,1920])
}
const concat=files.map((f,i)=>'file '+f+'.png\nduration '+show[i]+'\n').join('')+'file 07-complete.png\n'
writeFileSync(cwd+'timber.ffconcat',concat)
const stamp=n=>'00:00:'+String(n).padStart(2,'0')+',000'
writeFileSync(cwd+'미르의-첫집.srt',captions.map((line,i)=>[i+1,stamp(cuts[i])+' --> '+stamp(cuts[i+1]),line,''].join('\n')).join('\n'))
const font="drawtext=fontfile='C\\:/Windows/Fonts/malgunbd.ttf':"
const vf=['scale=918:1632:flags=lanczos','pad=1080:1920:81:97:0x132923',
  font+"text='에테르 섬    /    미르의 첫 집':x=81:y=32:fontsize=37:fontcolor=0xF6E9CC",
  font+"text='게임 사진 일지':x=w-text_w-81:y=40:fontsize=24:fontcolor=0xD9C299",
  'fps=30','format=yuv420p'].join(',')
const movie='미르의-첫집.mp4'
const args=['-nostdin','-hide_banner','-loglevel','error','-y','-threads','2','-filter_threads','2']
run('ffmpeg',[...args,'-f','concat','-i','timber.ffconcat','-i','../../../public/music.mp3','-t','24','-vf',vf,
  '-af','volume=3dB,afade=t=in:d=0.35,afade=t=out:st=22.5:d=1.5','-ar','48000','-ac','2','-c:a','aac','-b:a','160k',
  '-c:v','libx264','-preset','veryfast','-threads','3','-crf','16','-movflags','+faststart',movie])
const {streams:[v,a]}=JSON.parse(run('ffprobe',['-v','error','-show_streams','-of','json',movie]))
assert.deepEqual([v.width,v.height,+v.nb_frames,v.avg_frame_rate,a.codec_name,a.sample_rate,a.channels],[1080,1920,720,'30/1','aac','48000',2])
run('ffmpeg',[...args,'-ss','15','-i',movie,'-frames:v','1','-q:v','2','미르의-첫집-cover.jpg'])
run('ffmpeg',[...args,'-xerror','-i',movie,'-vf','fps=1/3,scale=243:432,tile=4x2','-frames:v','1','-q:v','2','검수.jpg'])
console.log('Eight native game screenshots. 720 frames, 24 seconds, 30 fps, AAC stereo.')
