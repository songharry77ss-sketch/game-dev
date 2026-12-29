// Copy exact game downloads from the most recent 11번 출구 사진관 capture.
// Build the source with node tools/studio.mjs --render. No repainting here.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,statSync,copyFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const dir='tools/studio/',dest='marketing/gangnam/'
const manifest=JSON.parse(readFileSync(dir+'recording.json','utf8'))
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const build='강남 드라이브.html'
assert.equal(sha(build),manifest.game,'Re-record the current standalone game')
assert.equal(sha(dir+'studio.mp4'),manifest.mp4)
const files=[['day.jpg','images/greetings.jpg',1080,1920],['split.jpg','images/greetings-night.jpg',1080,1920],
             ['studio-cover.jpg','studio-cover.jpg',1920,1080],['studio.mp4','studio.mp4',1920,1080]]
const sources=files.map(([source,name,w,h])=>{
  const input=dir+source
  assert.ok(statSync(input).mtimeMs>=statSync(build).mtimeMs)
  const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',input],{windowsHide:true}))
  const [stream]=streams
  assert.deepEqual([streams.length,stream.width,stream.height],[1,w,h])
  if(source.endsWith('mp4')){
    assert.deepEqual([stream.codec_name,stream.pix_fmt,stream.avg_frame_rate,+stream.duration,+stream.nb_frames],
                     ['h264','yuv420p','24/1',24,576])
  }else assert.equal(stream.codec_name,'mjpeg')
  return {input,path:dest+name,sha256:sha(input)}
})
for(const {input,path,sha256} of sources){
  copyFileSync(input,path)
  assert.equal(sha(path),sha256)
}
writeFileSync(dir+'published-locally.json',JSON.stringify({game:manifest.game,sources},null,2))
console.log('PASS',sources.length,'verified studio files for',manifest.game)