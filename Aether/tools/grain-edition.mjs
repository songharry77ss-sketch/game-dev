// Check the same motion edit in the gallery, the extracted package and the media QA report.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

export const grainFPS=24
export const grainFrames=540
export const grainSeconds=grainFrames/grainFPS
const cuts=[0,78,204,306,360,432,grainFrames]

export function checkGrainEdition(file,video){
  // Offline pages do not expose a reliable frame count via HTMLVideoElement.
  if(!video){
    const raw=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-of','json',file],{encoding:'utf8',windowsHide:true})
    video=JSON.parse(raw).streams[0]
  }
  assert.deepEqual([video.width,video.height,+video.duration,+video.nb_frames],[1080,1920,grainSeconds,grainFrames])
  assert.equal(video.avg_frame_rate,grainFPS+'/1')
  assert.equal(video.r_frame_rate,grainFPS+'/1')
  const cues=readFileSync(file.replace(/\.mp4$/,'.srt'),'utf8').trim().split(/\r?\n\r?\n/)
  assert.equal(cues.length,cuts.length-1)
  for(const [i,block] of cues.entries()){
    const [number,range,...caption]=block.split(/\r?\n/)
    assert.equal(Number(number),i+1)
    const times=range.split(' --> ').map(t=>Number(t.replace(/^00:00:/,'').replace(',','.')))
    assert.deepEqual(times,[cuts[i]/grainFPS,cuts[i+1]/grainFPS])
    assert.ok(caption.join('').trim())
  }
  const post=readFileSync(file.replace(/\.mp4$/,'.txt'),'utf8')
  for(const label of ['YouTube Shorts','Instagram 릴스','TikTok','커뮤니티','대체 텍스트','22.5초','이 밭에 오니 더 그리워.','하늘아, 네가 심은 게 다 익었어.']){
    assert.ok(post.includes(label),'하늘 게시 문구 누락 · '+label)
  }
  assert.doesNotMatch(post,/22\.4초|사진 (네 장|4장)/)
}
