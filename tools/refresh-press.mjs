// Validate the latest two gameplay recordings and screenshots before
// copying them locally. Does not render, build the ZIP or publish anything.
import {readFileSync,copyFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const root=new URL('../',import.meta.url)
const source=new URL('강남 드라이브.html',root)
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const build=hash(source)
const checked=[]
function collect(folder,file,target,expected){
  const path=new URL('tools/'+folder+'/'+file,root)
  const dest=new URL('marketing/gangnam/'+target,root)
  if(expected)assert.equal(hash(path),expected,'Recording mismatch '+file)
  else{
    assert.ok(statSync(path).mtimeMs>statSync(source).mtimeMs,'Recapture '+path.pathname)
    const data=readFileSync(path)
    assert.ok(data.length>20000&&data[0]===255&&data[1]===216&&data.at(-1)===217,'Incomplete JPEG '+file)
  }
  checked.push({path,dest})
}
const capture='five-walks/offline-high'
const proof=JSON.parse(readFileSync(new URL('tools/'+capture+'/guide.json',root),'utf8'))
assert.equal(proof.game,build,'Refresh the five walks and guide before packaging')
for(const [file,digest] of Object.entries(proof.stills)){
  assert.equal(hash(new URL('tools/'+capture+'/'+file+'.jpg',root)),digest)
}
collect(capture,'fortune-guide.jpg','fortune-guide.jpg',proof.poster)
for(const [folder,name,frames] of [['company/reel','walk',360],['stories','stories',1440]]){
  const rec=JSON.parse(readFileSync(new URL('tools/'+folder+'/recording.json',root),'utf8'))
  assert.equal(rec.game,build,'Recapture '+name+'.mp4 with the current standalone build')
  assert.deepEqual([rec.fps,rec.total??rec.frames],[24,frames])
  const hashes=rec.hashes??{'walk.mp4':rec.mp4,'walk-cover.jpg':rec.poster}
  for(const file of [name+'.mp4',name+'-cover.jpg',...(name==='stories'?['stories.ko.srt','earned-pass.jpg']:[])]){
    assert.match(hashes[file],/^[a-f0-9]{64}$/)
    collect(folder,file,file,hashes[file])
  }
}
for(const [folder,file,target=file] of [
  ['acting/web-phone','encore','first-show'],['acting/after','debut','street-beat'],
  ['photo-light/offline','exit','time-split'],['company/offline','bus'],
  ['greetings/offline','day-four','greetings'],['greetings/offline','night-split','greetings-night'],
  ['company/offline','pair5','companions'],['company/offline-front','portrait','twilight'],
  ['company/offline-story','memory','walk-yeoul'],['company/web-phone-story','memory','walk-manbok'],
  ...['sidewalk','flute','danbi','after-dark'].map(name=>['press-preview',name])
])collect(folder,file+'.jpg','images/'+target+'.jpg')
const write=process.argv.includes('--copy')
for(const {path,dest} of checked){
  if(write)copyFileSync(path,dest)
  assert.equal(hash(path),hash(dest),'Press file needs updating '+dest.pathname)
}
console.log(checked.length+' files '+(write?'copied and ':'')+'verified for '+build.slice(0,12))
