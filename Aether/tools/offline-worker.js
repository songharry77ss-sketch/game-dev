// Generated release constants are prepended by web-build.mjs.
// Cache only the static files belonging to this particular game and scope.
const base=self.registration.scope
const prefix='aether-shell:'+encodeURIComponent(base)+':'
const cacheName=prefix+releaseId
const entry=new URL('index.html',base).href
const resources=new Map(shellFiles.map(([path,integrity])=>[new URL(path,base).href,integrity]))

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // Integrity prevents a mixed release if a deployment changes mid-download.
    const cache=await caches.open(cacheName)
    try{
      await cache.addAll([...resources].map(([url,integrity])=>
        new Request(url,{cache:'reload',credentials:'same-origin',integrity,redirect:'error'})))
    }catch(error){
      await caches.delete(cacheName)
      throw error
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys()
    await Promise.all(names.filter(name=>name.startsWith(prefix)&&name!==cacheName).map(name=>caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('message',event=>{
  if(event.data!=='aether-status'||!event.ports[0])return
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    const files=new Set((await cache.keys()).map(r=>r.url))
    event.ports[0].postMessage({id:releaseId,complete:[...resources.keys()].every(k=>files.has(k))})
  })())
})

self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||req.headers.has('Range'))return
  const url=new URL(req.url)
  if(url.origin!==self.location.origin)return
  // Navigation can have campaign query parameters. Never turn other routes,
  // the LAN pairing page or arbitrary HTML into launch pages.
  const path=url.origin+url.pathname
  const home=req.mode==='navigate'&&(path===base||path===entry)
  if(!home&&!resources.has(req.url))return
  event.respondWith((async()=>{
    if(home){
      try{
        const res=await fetch(req,{cache:'no-store'})
        if(res.status<500)return res
      }catch{}
    }
    const stored=await caches.match(home?entry:req.url,{cacheName})
    if(stored)return stored
    // A cleared cache or a new asset must still be playable online.
    const fresh=await fetch(req)
    if(!home&&fresh.ok&&resources.has(req.url)){
      try{
        const cache=await caches.open(cacheName)
        await cache.add(new Request(req.url,{integrity:resources.get(req.url),cache:'reload'}))
      }catch{}
    }
    return fresh
  })())
})
