// Lens and illumination checks, with zero-time redraws of the very same
// stride in each column. Experimental offsets live only in this Vite test.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const tag=process.argv.find(x=>x.startsWith('--tag='))?.slice(6)||'exit'
const scan=process.argv.includes('--scan')
const offline=process.argv.includes('--offline')
assert.ok(!scan||!offline,'Lens tuning needs the development server')
const game='강남 드라이브.html'
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const fingerprint=offline?digest(game):null
const dir='tools/exit-light/'+tag
mkdirSync(dir,{recursive:true})
const server=offline?null:await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5258,hmr:false,watch:null},
  plugins:[{name:'explore-exit',enforce:'pre',transform(src,path){
    if(!path.endsWith('/src/world.js'))return
    return src.replace('const x=p.x+T.MathUtils.lerp','const x=p.x+window.shift+T.MathUtils.lerp')
      .replace('const height=1.43+','const height=1.43+window.lift+')
  }}]})
await server?.listen()
const browser=await chromium.launch({channel:'chrome',timeout:100000})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce',offline})
  page.setDefaultTimeout(90000)
  const errors=[]
  if(offline)page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request')})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,340))})
  await page.addInitScript(()=>{
    localStorage.setItem('gangnam:quality','high')
    localStorage.setItem('gangnam:mute','1')
    let now=500,held=false,step
    const raf=requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>{if(!held)return raf(()=>fn(now));step=fn;return 1}
    window.freeze=async()=>{held=true;await new Promise(resolve=>raf(()=>raf(resolve)))}
    window.shift=window.lift=0
    window.go=n=>{for(let i=0;i<n;i++)step(now+=1000/16)}
    window.shot=([x,y])=>{
      window.shift=x;window.lift=y;step(now)
      return document.querySelector('#world').toDataURL('image/jpeg',.956).split(',')[1]
    }
  })
  await page.goto(offline?pathToFileURL(game).href:server.resolvedUrls.local[0])
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.evaluate(()=>freeze())
  await page.keyboard.press('h')
  await page.keyboard.press('p')
  let previous=0
  const views=scan?[[0,0],[-.67,.07],[-1.36,.07],[.57,.1]]:[[0,0]]
  const times=[2,25,45,64,82,104,130]
  for(const f of times){
    await page.evaluate(n=>go(n),f-previous);previous=f
    for(const [i,v] of views.entries()){
      const b64=await page.evaluate(v=>shot(v),v)
      writeFileSync(dir+'/'+f+'-'+i+'.jpg',Buffer.from(b64,'base64'))
    }
    if(!scan){
      await page.keyboard.press('n')
      const b64=await page.evaluate(()=>shot([0,0]))
      writeFileSync(dir+'/'+f+'-n.jpg',Buffer.from(b64,'base64'))
      await page.keyboard.press('n')
    }
  }
  assert.deepEqual(errors,[])
  if(offline){
    assert.equal(fingerprint,digest(game))
    const samples={}
    for(const t of times)for(const suffix of ['0','n']){
      const file=t+'-'+suffix+'.jpg'
      samples[file]=digest(dir+'/'+file)
    }
    assert.equal(new Set(Object.values(samples)).size,14)
    writeFileSync(dir+'/frames.json',JSON.stringify({game:fingerprint,samples},null,2))
  }
  console.log('PASS street tracking shots',dir)
}finally{await browser.close();await server?.close()}
