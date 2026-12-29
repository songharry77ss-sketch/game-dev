// Make portable Korean captions from the local player's timed scene text.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const duration=Number(execFileSync('ffprobe',['-loglevel','error','-show_entries','format=duration','-of','default=nw=1:nk=1','publish02/두세대.mp4'],{encoding:'utf8'}))
assert.equal(duration,200)
const data=readFileSync('publish02/index.html','utf8').split('const scenes=[')[1].split('].reverse()')[0]
const rows=[...data.matchAll(/\[([\d.]+),'([^']+)'\]/g)].map(([,t,line])=>[Number(t),line])
assert.equal(rows.length,41)
// The first instrumental passage joins the child scene, and the second
// enters as the choice switches to a song in the other village.
rows.push([106.3,'[피리와 손북 연주]'])
rows.push([185,'신석기 시대가 열리고 움집이 들어섭니다.'])
rows.sort(([t],[q])=>t-q)
function stamp(t){
  const part=new Date(t*1000).toISOString().slice(11,23)
  return part.replace('.',',')
}
function wrap(line){
  if(line.length<=22)return line
  const spaces=[...line.matchAll(/ /g)].map(m=>m.index)
  const score=i=>Math.abs(i-line.length/2)-(/[,.]/.test(line[i-1])?3:0)
  const i=spaces.sort((a,b)=>score(a)-score(b))[0]
  assert.ok(i&&i<=22&&line.length-i-1<=22)
  return line.slice(0,i)+'\n'+line.slice(i+1)
}
const result=rows.map(([start,line],i)=>{
  const end=rows[i+1]?.[0]??duration
  assert.ok(end>start&&end<=duration)
  return [i+1,stamp(start)+' --> '+stamp(end),wrap(line)].join('\n')
}).join('\n\n')+'\n'
const path='publish02/두세대.srt'
if(process.argv.includes('--write'))writeFileSync(path,result)
assert.equal(readFileSync(path,'utf8').replaceAll('\r',''),result)
console.log(rows.length,'captions ·',duration,'seconds · at most 22 characters per line')
