// Optional build preparation. Source RGBA remains in public for art review.
// Run this when a source sheet changes. Vite ships only the verified WebP.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const folder=fileURLToPath(new URL('../public/',import.meta.url))
const run=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],{windowsHide:true,maxBuffer:20e6,cwd:folder})
const raw=file=>run('-i',file,'-pix_fmt','rgba','-f','rawvideo','pipe:1')
for(const id of ['valley','relics','cottages']){
  const png=id+'.png',webp=id+'.webp'
  const source=raw(png)
  const data=process.argv.includes('--check')?readFileSync(folder+webp):
    run('-i',png,'-c:v','libwebp','-lossless','1','-compression_level','6','-frames:v','1','-f','webp','pipe:1')
  const rgba=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-pix_fmt','rgba','-f','rawvideo','pipe:1'],{input:data,windowsHide:true,maxBuffer:20e6})
  assert.equal(source.length,rgba.length)
  // WebP can discard RGB only where alpha was and remains exactly zero.
  for(let i=0;i<rgba.length;i+=4){
    if(source[i+3]!==rgba[i+3]||source[i+3]&&(source[i]!==rgba[i]||source[i+1]!==rgba[i+1]||source[i+2]!==rgba[i+2]))throw Error(id+' color changed at '+i/4)
  }
  if(!process.argv.includes('--check'))writeFileSync(folder+webp,data)
  console.log(id,data.length,'bytes, all alpha and visible RGB unchanged')
}
