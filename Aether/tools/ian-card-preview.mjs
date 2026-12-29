// Standalone, offline proof of the card renderer. No game instance or save.
// Run node tools/ian-card-preview.mjs in a checkout with the local reel notes.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'studio/ian-cards/검수')
mkdirSync(out,{recursive:true})
process.env.TEMP=process.env.TMP=out
const {chromium}=await import('playwright')
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const notes=JSON.parse(readFileSync(join(root,'studio/ian-work/take/live.json'),'utf8'))
function sample(route){
  const {family,record,response}=notes[route]
  const role=(role,sex)=>{
    const item=family.roles.find(r=>r.role===role)
    const [,name,age]=item.name.split('\n')
    return {id:item.id,name,sex,age:parseInt(age)}
  }
  const child=role('self','남'),mother=role('mother','여'),father=role('father','남')
  return {child,mother,father,route,era:1,reply:response.line,birthAt:record.birth,
    foodDelta:response.food,faithDelta:response.faith,happinessDelta:route==='trial'?-35:13,
    caregiver:[mother,father].find(p=>p.name===record.carer)}
}
const cases=[sample('grant'),sample('trial')]
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
try{
  // Intercept every request in memory. Only the renderer and its dependencies
  // can load; the local origin needs neither a running server nor a network.
  const origin='http://127.0.0.1:5497'
  const page=await browser.newPage({offline:true})
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.origin!==origin)return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'})
    if(!/^\/src\/(ianCard|sim|minds|bonds|villagers)\.js$/.test(u.pathname))return route.abort()
    return route.fulfill({contentType:'text/javascript',body:readFileSync(join(root,u.pathname))})
  })
  await page.goto(origin)
  const results=await page.evaluate(async records=>{
    const {drawIanCard}=await import('/src/ianCard.js')
    const canvas=document.querySelector('canvas')
    const target=canvas.getContext('2d')
    const label=target.fillText,paint=target.drawImage
    const rows=[]
    let faces=0
    target.fillText=function(s,x,y,limit){
      const m=this.measureText(s)
      if(x-m.actualBoundingBoxLeft<45||x+m.actualBoundingBoxRight>1035||
        y-m.actualBoundingBoxAscent<40||y+m.actualBoundingBoxDescent>1310)
        throw Error('Type outside page margin '+s)
      rows.push({s,x,y})
      return label.call(this,s,x,y,limit)
    }
    target.drawImage=function(...args){faces++;return paint.apply(this,args)}
    const freeze=o=>{if(o&&typeof o==='object'){Object.freeze(o);Object.values(o).forEach(freeze)}}
    freeze(records)
    const proof=document.createElement('canvas')
    proof.width=720;proof.height=450
    const ctx=proof.getContext('2d')
    ctx.imageSmoothingQuality='high'
    const outputs=[],renders=[]
    const start=performance.now()
    for(const [a,b] of [records,[records[1],records[0]]]){
      rows.length=faces=0
      const before=performance.now()
      if(drawIanCard(canvas,a,b)!==canvas)throw Error('Expected the same canvas')
      renders.push(Math.round(performance.now()-before))
      const titles={grant:'소원 성취',trial:'시련 내리기'}
      if(faces!==6)throw Error('Expected six portraits')
      for(const [i,r] of [a,b].entries()){
        const block=rows.filter(({x})=>i?x>540:x<540).map(({s})=>s).join(' ')
        for(const name of [titles[r.route],r.mother.name,r.father.name,
          i?'두 번째 선택':'나의 첫 선택','신앙 +'+r.faithDelta]){
          if(!block.includes(name))throw Error('Missing from this column '+name)
        }
      }
      const img=new Image()
      img.src=canvas.toDataURL('image/png')
      await img.decode()
      ctx.drawImage(img,outputs.length*360,0,360,450)
      outputs.push({name:a.route,png:img.src})
    }
    const ms=performance.now()-start
    drawIanCard(canvas,...records)
    if(canvas.toDataURL()!==outputs[0].png)throw Error('Non-repeatable result')
    let blocked=false
    try{drawIanCard(canvas,records[0],records[0])}catch{blocked=true}
    if(!blocked)throw Error('One route must not be enough')
    return {outputs,ms,renders,small:proof.toDataURL()}
  },cases)
  for(const {name,png} of results.outputs){
    const b=Buffer.from(png.split(',')[1],'base64')
    assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[1080,1350])
    writeFileSync(join(out,'기도-'+name+'.png'),b)
  }
  writeFileSync(join(out,'기도-비교.png'),Buffer.from(results.small.split(',')[1],'base64'))
  console.log('Draw times in ms',results.renders,'including both PNG round trips',Math.round(results.ms),'ms')
}finally{await browser.close()}
