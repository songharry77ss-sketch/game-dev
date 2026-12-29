import test from 'node:test'
import assert from 'node:assert/strict'
import {shareMirCard} from '../src/mirCard.js'

const scene={width:390,height:844}
const bless={route:'bless',dischargeAt:23,marryAt:66,partnerName:'단우',childAt:121,childName:'다솜'}
const care={...bless,route:'care',visitorAt:24,careAt:40,dischargeAt:49,marryAt:81}
const bolt={route:'bolt',deathAt:18,danwooPartnerName:'여울',danwooChildAt:159,danwooChildName:'은별'}

// Record drawing commands and intercept both delivery paths without opening
// a share sheet, saving a file or booting the game.
function harness(t){
  const log={text:[],downloads:[],shares:[],frames:0}
  const browser={
    canShare:({files})=>files.length===1&&files[0].type==='image/png',
    share:async data=>{log.shares.push(data)}
  }
  const noop=()=>{}
  const document={
    body:{append:noop},
    createElement(tag){
      if(tag==='a')return {remove:noop,click(){log.downloads.push(this.download)}}
      assert.equal(tag,'canvas')
      const canvas={ownerDocument:document,getContext:()=>ctx,
        toBlob(done,type){
          assert.deepEqual([canvas.width,canvas.height,type],[1080,1920,'image/png'])
          done(new Blob(['postcard'],{type}))
        }}
      const ctx={canvas,createLinearGradient:()=>({addColorStop:noop}),
        drawImage(source){if(source===scene)log.frames++},
        fillText(line){log.text.push(line)},measureText:()=>({width:200}),
        fillRect:noop,strokeRect:noop,save:noop,restore:noop,beginPath:noop,
        closePath:noop,lineTo:noop,arc:noop,clip:noop,fill:noop,stroke:noop,
        putImageData:noop,setTransform:noop,clearRect:noop}
      return canvas
    }
  }
  class ImageData{
    constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}
  }
  for(const [key,value] of Object.entries({document,ImageData,navigator:browser})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  return {browser,log}
}

test('미르 엽서는 보지 않은 결말과 그 가족을 담지 않는다',async t=>{
  const {log}=harness(t)
  const results={bless,bolt:{route:'bolt',deathAt:null},care:null}
  await assert.rejects(shareMirCard(scene,results,'bolt'))
  assert.equal(await shareMirCard(scene,results,'bless'),'shared')
  assert.equal(log.frames,1)
  assert.equal(log.shares.length,1)
  const [file]=log.shares[0].files
  assert.equal(file.type,'image/png')
  assert.match(file.name,/미르.*.png$/)
  const text=log.text.join(' ')
  assert.match(text,/1년 여름.*축복.*퇴원.*3년 봄.*다솜/)
  assert.doesNotMatch(text,/아린|치료|벼락|여울|은별/)
})

test('현재 결말이 첫 줄이며 두 가족의 날짜와 이름을 구분한다',async t=>{
  const {log}=harness(t)
  assert.equal(await shareMirCard(scene,{care,bless,bolt},'bolt'),'shared')
  const text=log.text.join(' ')
  assert.match(text,/1년 여름.*두 번째 벼락.*3년 가을.*단우와 여울의 아이, 은별.*축복/)
  assert.match(text,/2년 봄 단우와 결혼.*1년 가을.*아린과 단우.*2년 여름 단우와 결혼/)
  assert.equal(log.downloads.length,0)
})

test('공유 취소는 다운로드하지 않고, 오류는 호출자에게 전달한다',async t=>{
  const {browser,log}=harness(t)
  browser.share=async()=>{throw new DOMException('취소','AbortError')}
  assert.equal(await shareMirCard(scene,{care},'care'),'cancelled')
  browser.share=async()=>{throw new Error('공유 실패')}
  await assert.rejects(shareMirCard(scene,{care},'care'),/공유 실패/)
  assert.equal(log.downloads.length,0)
})

test('모바일 파일 공유를 지원하지 않으면 PNG를 한 번만 내려받는다',async t=>{
  const {browser,log}=harness(t)
  browser.canShare=()=>false
  t.mock.method(globalThis,'setTimeout',fn=>fn())
  assert.equal(await shareMirCard(scene,{bolt},'bolt'),'downloaded')
  assert.equal(log.downloads.length,1)
  assert.match(log.downloads[0],/.png$/)
  assert.equal(log.shares.length,0)
})
