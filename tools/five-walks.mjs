// Play through all five stories using the live journal arrow. Only the
// animation clock is controlled. No fixture, warp or progress injection.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {stories} from '../src/walk-stories.js'
const opts=process.argv.slice(2),high=opts.includes('--high'),zip=opts.includes('--zip'),web=zip||opts.includes('--web')
const port=zip?Number(process.env.GANGNAM_ZIP_PORT):3000
assert.ok(Number.isInteger(port)&&port>0&&port<=65535)
assert.ok(!web||!opts.includes('--dev'))
const dev=opts.includes('--dev')?await (await import('vite')).createServer({logLevel:'error',server:{
  host:'127.0.0.1',port:5253,strictPort:true,watch:null,hmr:false}}):null
if(dev)await dev.listen()
const src=dev?dev.resolvedUrls.local[0]:web?'http://127.0.0.1:'+port+'/':pathToFileURL('강남 드라이브.html').href
const curb=opts.includes('--curb')
const storage=opts.includes('--blocked')?'blocked':opts.includes('--quota')?'quota':''
assert.ok(!storage||(!curb&&!zip))
const edge=opts.includes('--edge')
const dir='tools/five-walks/'+(dev?'dev':zip?'zip':web?'web':'offline')+(high?'-high':'')+(curb?'-curb':'')+(storage?'-'+storage:'')+(edge?'-edge':'')
mkdirSync(dir,{recursive:true})
const ids=['manbok','fortune','streamer','yeoul','danbi']
const names=['단소 연주자 만복','오늘의 도사','골목 라이버','래퍼 여울','캐스터 단비']
const route=[3,0,2,4,1]
const keys=['w','wd','d','sd','s','sa','a','wa']
const errors=[],log=[]
const browser=await chromium.launch({channel:edge?'msedge':'chrome',timeout:120000})
const edition=(edge?'Edge ':'Chrome ')+browser.version()
console.log(edition,dir)
const p=await browser.newPage({offline:!web&&!dev,viewport:high?{width:1920,height:1080}:{width:1056,height:594},
  reducedMotion:'reduce',acceptDownloads:true})
p.setDefaultTimeout(85000)
p.on('pageerror',e=>errors.push(e.message.slice(0,360)))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))})
p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(src))errors.push('network')})
if(zip){
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  await p.route('**/*',route=>route.request().url().startsWith(src)?route.continue():route.abort())
}
await p.addInitScript(({high,storage})=>{
  localStorage.setItem('gangnam:mute','1')
  localStorage.setItem('gangnam:quality',high?'high':'low')
  if(storage==='blocked')Object.defineProperty(window,'localStorage',{get(){
    throw new DOMException('Storage access denied','SecurityError')
  }})
  if(storage==='quota'){
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k==='gangnam:encounters:v1')throw new DOMException('Storage full','QuotaExceededError')
      return write.call(this,k,v)
    }
  }
  const raf=requestAnimationFrame.bind(window)
  let frozen=false,draw,now=500
  window.requestAnimationFrame=fn=>{if(!frozen)return raf(()=>fn(now));draw=fn;return 1}
  window.stopTime=async()=>{frozen=true;await new Promise(ok=>raf(()=>raf(ok)))}
  window.step=n=>{for(let i=0;i<n;i++)draw(now+=1000/15)}
},{high,storage})
const capture=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:96})
const step=n=>p.evaluate(n=>step(n),n)
const key=k=>p.keyboard.press(k)
async function cleanShot(name){
  await key('h')
  assert.equal(await p.isVisible('#hud'),false)
  await capture(name)
  await key('h')
}
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const storedBuild=storage&&!dev?(web?'dist/index.html':'강남 드라이브.html'):null
const buildHash=storedBuild?hash(storedBuild):null
const load=async()=>{
  const response=await p.goto(src)
  if(storedBuild&&web){
    assert.ok(response?.ok())
    assert.equal(createHash('sha256').update(await response.body()).digest('hex'),buildHash)
  }
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.evaluate(()=>stopTime())
}
const held=new Set()
async function move(chars='',frames=1,run=false){
  const want=new Set([...chars,...run?['Shift']:[]])
  for(const k of held)if(!want.has(k)){held.delete(k);await p.keyboard.up(k)}
  for(const k of want)if(!held.has(k)){held.add(k);await p.keyboard.down(k)}
  await step(frames)
}
const status=()=>p.evaluate(()=>{
  const el=q=>document.querySelector(q)
  const matched=el('#waypoint').innerText.match(/(\d+) m/)
  const angle=parseFloat(el('#bearing').style.transform.slice(7))
  return {dist:matched?+matched[1]:null,angle:Number.isFinite(angle)?Math.round(angle*100)/100:null,
    turn:!el('#walkTurn').hidden,notice:el('#notification').textContent,
    who:el('#talk').hidden?'':el('#talk strong').textContent,goal:el('#walkGoal').textContent,
    together:el('#together').hasAttribute('data-walking'),speaker:el('#dialogue').hidden?'':el('#dialogue b').textContent}
})
try{
  await load()
  for(const [index,id] of route.entries()){
    const name=names[id],note={name,approach:[],walk:[]}
    log.push(note)
    await key('r');await step(2)
    if(index===2||index===4){await key('n');await step(2)}
    await key('j')
    assert.equal(await p.isVisible('#walkPass'),index>0)
    await p.locator('#residents button').nth(id).click()
    await step(3)
    const dirIndex=a=>(Math.round(a*4/Math.PI)+8)%8
    let prev=999,stuck=0
    for(let i=0;i<82;i++){
      const a=await status()
      note.approach.push([a.dist,a.angle,a.who,a.turn])
      if(a.turn&&!note.turnSeen){
        assert.equal(id,1)
        note.turnSeen=true
        await capture('corner')
      }
      if(a.who===name)break
      assert.ok(a.dist!==null&&a.angle!==null,'No bearing for '+name)
      if(a.dist===prev)stuck++
      else stuck=0
      prev=a.dist
      // The arrow rounds to whole metres. Allow enough time for a
      // moving target to stop before treating a plateau as an obstacle.
      const avoid=stuck>=10
      const k=keys[(dirIndex(a.angle)+(avoid?2:0))%8]
      if(avoid)stuck=0
      await move(k,avoid?13:id===1?4:a.dist>11?8:a.dist>6?4:3,a.dist>=5&&(id!==1||a.dist>24))
    }
    await move('',9)
    let a=await status()
    if(a.who!==name)console.log(note.approach.slice(-10),a)
    assert.equal(a.who,name)
    if(id===1)assert.ok(note.turnSeen,'No visible corner guide on the way to the square')
    await key('e');await step(10)
    assert.equal((await status()).turn,false)
    assert.equal((await status()).speaker,name)
    await capture(ids[id]+'-talk')
    if(id===1)await cleanShot('fortune-portrait')
    await key('q');await step(6)
    assert.equal((await status()).together,true)
    await key('c');await step(4)
    if(curb&&id===1){
      let warned=false
      for(let t=0;t<57;t++){
        await move('w',3)
        a=await status()
        if(!a.together)break
        if(!warned&&a.notice.includes('인도에서 함께')){
          warned=true
          await capture('last-turn')
        }
      }
      await move('',2)
      assert.ok(warned)
      assert.equal(a.together,false)
      assert.match(a.notice,/인도를 벗어나/)
      await capture('goodbye')
      break
    }
    let back=[4,6,0,4,4][id],goal='',pause=0
    for(let t=0;t<44;t++){
      await move(keys[back],6)
      a=await status()
      if(!a.together)console.log(note)
      assert.equal(a.together,true)
      note.walk.push([keys[back],a.goal])
      if(id===1&&!curb&&/^산책 [5-7]\//.test(a.goal)&&!note.still){
        await cleanShot('fortune-walk')
        note.still=true
      }
      if(a.speaker===name&&a.goal==='산책 완료')break
      if(goal===a.goal)pause++
      else pause=0
      goal=a.goal
      if(pause>=3){back=(back+2)%8;pause=0}
    }
    await move('',4)
    assert.equal((await status()).goal,'산책 완료')
    const memory=stories[ids[id]]
    assert.equal(await p.innerText('#dialogue span'),memory)
    await capture(ids[id]+'-story')
    console.log(name,index+1,'/ 5',memory)
    await key('j')
    assert.equal(await p.locator('#residents em:visible').count(),index+1)
    assert.ok((await p.locator('#residents em').nth(id).innerText()).includes(memory))
    if(storage)break
    await key('j');await step(1);await key('q');await step(2)
  }
  if(storage){
    const notice=await p.innerText('#saveState')
    assert.match(notice,/이번 플레이에만/)
    const state=p.locator('#saveState')
    await state.scrollIntoViewIfNeeded()
    assert.ok(await state.isVisible())
    assert.ok(await state.evaluate(node=>{
      const box=node.getBoundingClientRect()
      return box.top>=0&&box.bottom<=innerHeight&&box.left>=0&&box.right<=innerWidth&&
        node.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
    }),'The storage notice must be readable after scrolling the journal')
    await capture('warning')
    const wait=p.waitForEvent('download')
    await p.click('#walkPass')
    const card=await wait
    assert.equal(card.suggestedFilename(),'Gangnam-11m-1-of-5.jpg')
    await card.saveAs(dir+'/temporary.jpg')
    const dimensions=await p.evaluate(async encoded=>{
      const photo=new Image()
      photo.src='data:image/jpeg;base64,'+encoded
      await photo.decode()
      return [photo.naturalWidth,photo.naturalHeight]
    },readFileSync(dir+'/temporary.jpg').toString('base64'))
    assert.deepEqual(dimensions,[1080,1920])
    await load();await key('j')
    assert.equal(await p.locator('#residents em:visible').count(),0)
    assert.equal(await p.isVisible('#walkPass'),false)
    assert.deepEqual(errors,[])
    if(storedBuild){
      assert.equal(hash(storedBuild),buildHash)
      const images=Object.fromEntries(['temporary','warning','yeoul-story'].map(k=>[k,hash(dir+'/'+k+'.jpg')]))
      writeFileSync(dir+'/save-check.json',JSON.stringify({storage,edition,buildHash,notice,dimensions,images,log},null,2))
    }
    console.log('PASS session-only notice, story, export, reload',storage)
  }else if(curb){
    await key('j')
    assert.equal(await p.locator('#residents em:visible').count(),4)
    assert.deepEqual(errors,[])
    console.log('PASS advance kerb warning, walk stopped, unfinished story not credited',dir)
  }else{
    await load()
    await key('j')
    assert.equal(await p.locator('#residents em:visible').count(),5)
    assert.match(await p.innerText('#walkTally'),/5 \/ 5/)
    await capture('restored')
    const wait=p.waitForEvent('download')
    await p.click('#walkPass')
    const file=await wait
    assert.equal(file.suggestedFilename(),'Gangnam-11m-5-of-5.jpg')
    await file.saveAs(dir+'/five.jpg')
    await p.click('#clearBook');await p.click('#keepBook')
    assert.equal(await p.locator('#residents em:visible').count(),5)
    await p.click('#clearBook');await p.click('#confirmClear')
    await load();await key('j')
    assert.equal(await p.locator('#residents em:visible').count(),0)
    assert.equal(await p.isVisible('#walkPass'),false)
    assert.deepEqual(errors,[])
    if(!web&&!dev){
      const stills=Object.fromEntries(['corner','fortune-portrait','fortune-walk'].map(k=>[k,hash(dir+'/'+k+'.jpg')]))
      writeFileSync(dir+'/proof.json',JSON.stringify({game:hash('강남 드라이브.html'),edition,file:hash(dir+'/five.jpg'),stills,log},null,2))
    }
    console.log('PASS 5 unique walks, restored JPG, cancel and clear',dir)
  }
}catch(e){
  console.error('Last state',await status().catch(()=>null),errors)
  await capture('failure').catch(()=>{})
  throw e
}finally{
  writeFileSync(dir+'/directions.json',JSON.stringify(log,null,2))
  await browser.close()
  if(dev)await dev.close()
}
