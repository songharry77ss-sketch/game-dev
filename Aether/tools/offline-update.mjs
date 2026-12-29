// Run after the hosted build. Simulate three deployments in memory. Nothing
// is written to dist, and only this temporary browser profile sees the worker.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {existsSync,readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {extname} from 'node:path'
import {chromium} from 'playwright'

const root='http://127.0.0.1:5471/sub/'
const dist=new URL('../dist/',import.meta.url)
const worker='aether-sw.js'
const script=readFileSync(new URL(worker,dist),'utf8')
const header=/^const releaseId="([0-9a-f]+)",shellFiles=(\[.*\]);\r?\n/.exec(script)
assert.ok(header,'Expected a generated worker in dist')
const entries=JSON.parse(header[2])
const integrity=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64')
const published={id:header[1],files:new Map([[worker,Buffer.from(script)]])}
for(const [path,hash] of entries){
  const url=new URL(path,dist)
  assert.ok(url.href.startsWith(dist.href)&&!published.files.has(path),'Unexpected build asset '+path)
  const data=readFileSync(url)
  assert.equal(integrity(data),hash,'Build changed during snapshot '+path)
  published.files.set(path,data)
}
const stylesheet=entries.find(([path])=>path.endsWith('.css'))?.[0]
assert.ok(stylesheet,'No CSS entry in the cache manifest')

function variant(label){
  const id=createHash('sha256').update(published.id+label).digest('hex').slice(0,published.id.length)
  const files=new Map(published.files)
  const html=files.get('index.html').toString()
  assert.ok(html.includes('name="aether-release" content="'+published.id+'"'))
  files.set('index.html',Buffer.from(html.replace(published.id,id)))
  // Same resource path, different content. Stale reads cannot pass merely by
  // reporting the expected release number or cache key.
  files.set(stylesheet,Buffer.concat([files.get(stylesheet),Buffer.from('\n/* '+label+' */')]))
  const hashes=entries.map(([path])=>[path,integrity(files.get(path))])
  const constants='const releaseId='+JSON.stringify(id)+',shellFiles='+JSON.stringify(hashes)+';\n'
  files.set(worker,Buffer.from(constants+script.slice(header[0].length)))
  return {id,files}
}
const previous=variant('previous')
const broken=variant('interrupted')
// Return HTTP 200 with the wrong bytes. This must fail integrity validation
// rather than relying on a 404 or a network error to abort installation.
broken.files.set(stylesheet,previous.files.get(stylesheet))
const types={
  '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.woff2':'font/woff2','.mp3':'audio/mpeg','.png':'image/png','.webp':'image/webp',
  '.svg':'image/svg+xml','.txt':'text/plain','.webmanifest':'application/manifest+json'
}
let deployment=previous,disconnected=false,wrongBytesServed=0
const server=createServer((req,res)=>{
  if(disconnected){res.writeHead(503).end();return}
  const path=new URL(req.url,root).pathname
  const key=path.startsWith('/sub/')?path.slice(5)||'index.html':null
  const body=deployment.files.get(key)
  if(!body){res.writeHead(404).end();return}
  if(deployment===broken&&key===stylesheet)wrongBytesServed++
  res.writeHead(200,{'Content-Type':types[extname(key)]||'application/octet-stream',
    'Cache-Control':'no-store','Content-Length':body.length})
  res.end(body)
})

const prefix='aether-shell:'+encodeURIComponent(root)+':'
const sentinels=['other-game-cache','aether-shell:'+encodeURIComponent(new URL('/other/',root).href)+':keep']
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  server.listen(5471,'127.0.0.1')
  await once(server,'listening')
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    serviceWorkers:'allow'})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(20000)
  page.setDefaultNavigationTimeout(60000)
  const tap=id=>page.locator('[data-act="'+id+'"]').first().tap()
  async function open(path,release,offline=false){
    const response=await page.goto(new URL(path,root).href)
    assert.equal(response.status(),200)
    if(offline)assert.ok(response.fromServiceWorker(),'Offline page did not come from the worker')
    assert.equal(await page.locator('meta[name="aether-release"]').getAttribute('content'),release.id)
    await page.locator('[data-act="settings"]').first().waitFor({state:'visible'})
  }
  async function verify(release){
    const deadline=Date.now()+60000
    while(true){
      const status=await page.evaluate(async root=>{
        const reg=await navigator.serviceWorker.getRegistration(root)
        if(reg?.active?.state!=='activated'||!navigator.serviceWorker.controller)return null
        return new Promise(resolve=>{
          const {port1,port2}=new MessageChannel()
          const done=value=>{clearTimeout(timer);port1.close();resolve(value)}
          const timer=setTimeout(()=>done(null),2500)
          port1.onmessage=e=>done(e.data)
          reg.active.postMessage('aether-status',[port2])
        })
      },root)
      if(status?.id===release.id&&status.complete)break
      if(Date.now()>deadline)throw Error('Waiting for release '+release.id+' got '+JSON.stringify(status))
      await page.waitForTimeout(150)
    }
    const checks=await page.evaluate(async({root,prefix,sentinels,id,stylesheet})=>{
      const reg=await navigator.serviceWorker.getRegistration(root)
      const keys=await caches.keys()
      const other=[]
      for(const key of sentinels){
        const response=await caches.match(root+'index.html',{cacheName:key})
        other.push(response?await response.text():null)
      }
      const own=await caches.open(prefix+id)
      const hash=async response=>{
        const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer())
        return 'sha256-'+btoa(String.fromCharCode(...new Uint8Array(digest)))
      }
      return {scope:reg.scope,script:navigator.serviceWorker.controller.scriptURL,
        keys:keys.filter(key=>key.startsWith(prefix)),other,count:(await own.keys()).length,
        home:await hash(await own.match(root+'index.html')),css:await hash(await fetch(root+stylesheet))}
    },{root,prefix,sentinels,id:release.id,stylesheet})
    assert.equal(checks.scope,root)
    assert.equal(checks.script,root+worker)
    assert.deepEqual(checks.keys,[prefix+release.id])
    assert.deepEqual(checks.other,sentinels)
    assert.equal(checks.count,entries.length)
    assert.equal(checks.home,integrity(release.files.get('index.html')))
    assert.equal(checks.css,integrity(release.files.get(stylesheet)))
  }

  await open('./',previous)
  await page.evaluate(async({root,sentinels})=>{
    // A global caches.match() would accidentally read one of these pages.
    for(const name of sentinels){
      const cache=await caches.open(name)
      await cache.put(root+'index.html',new Response(name))
    }
  },{root,sentinels})
  await tap('settings')
  await tap('offlineInstall')
  await verify(previous)
  console.log('Installed previous release under /sub/',previous.id)

  const oldTab=await context.newPage()
  oldTab.on('pageerror',error=>errors.push(error.message))
  await oldTab.goto(root)
  await oldTab.locator('[data-act="settings"]').first().tap()
  await oldTab.locator('#appMode').getByText(/모두 보관했습니다/).waitFor({timeout:25000})
  deployment=published
  await open('?version=updated',published)
  // The changed online entry point is responsible for discovering the update.
  await verify(published)
  await oldTab.locator('#appMode').getByText(/다른 버전의 게임/).waitFor({timeout:20000})
  assert.equal(await oldTab.locator('[data-act="offlineInstall"]').count(),0)
  await oldTab.close()
  console.log('Existing tab recognized the new cache and offered no repair download')
  console.log('Automatic update replaced the earlier shell',published.id,entries.length,'files')

  deployment=broken
  const state=await page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.getRegistration()
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No terminal state for broken update')),90000)
      reg.addEventListener('updatefound',()=>{
        const candidate=reg.installing
        const check=()=>{
          if(['activated','redundant'].includes(candidate.state)){
            clearTimeout(timer)
            resolve(candidate.state)
          }
        }
        candidate.addEventListener('statechange',check)
        check()
      },{once:true})
      reg.update().catch(reject)
    })
  })
  assert.ok(wrongBytesServed>0,'The mismatched stylesheet was never requested')
  assert.equal(state,'redundant','A mixed release became active')
  await verify(published)
  console.log('Rejected corrupt HTTP 200, removed partial cache and kept both unrelated caches')

  disconnected=true
  await context.setOffline(true)
  for(const path of ['index.html?source=offline','?source=offline']){
    await open(path,published,true)
    await verify(published)
  }
  assert.deepEqual(errors,[])
  console.log('Offline launch from /sub/ and /sub/index.html retained the last complete release')
}finally{
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
