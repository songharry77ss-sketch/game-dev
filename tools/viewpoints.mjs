// Compare candidate lens angles from identical simulation steps. No test
// controls are included in the portable edition or the local game server.
import {build,preview} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='tools/views'
mkdirSync(out,{recursive:true})
const config={
  logLevel:'error',build:{outDir:'tools/.view',minify:false,reportCompressedSize:false},
  preview:{host:'127.0.0.1',port:5291},
  plugins:[{name:'angle-preview',transform(src,path){
    if(!path.endsWith('/src/world.js'))return
    return src.replace('if(subject){',`
      if(window.dx){
        const camX=p.x+window.dx,camZ=p.z+.22
        const center=Math.atan2(camX-a.x,camZ-a.z)
        const l=Math.atan2(camX-flute.x+.37,camZ-flute.z)
        const r=Math.atan2(camX-caster.x-.39,camZ-caster.z)
        const yaw=Math.min(center-.02,(l+r)/2+.073)
        const depth=Math.hypot(camX-a.x,camZ-a.z)
        const h=1.43
        const fy=max(1.074/depth,1.04*Math.tan(max(l-yaw,yaw-r))/camera.aspect)
        camera.position.set(camX,h,camZ)
        camera.rotation.set(-Math.atan2(h-1.06,depth),yaw,0,'YXZ')
        camera.fov=2*Math.atan(fy)*180/PI
        camera.updateProjectionMatrix()
      }
      if(subject){`)
  }}]
}
await build(config)
const engine=await preview(config)
const b=await chromium.launch({channel:'chrome',timeout:120000})
try{
 const w=await b.newPage({viewport:{width:960,height:540}})
 w.setDefaultTimeout(110000)
 const errors=[]
 w.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,140))})
 await w.addInitScript(()=>{
   localStorage.setItem('gangnam:mute','1')
   localStorage.setItem('gangnam:quality','high')
   const frame=requestAnimationFrame.bind(window)
   let now=0,frozen=false,fn
   window.requestAnimationFrame=cb=>{
     if(!frozen)return frame(t=>{now=t;cb(t)})
     fn=cb;return 1
   }
   window.freeze=async()=>{frozen=true;await new Promise(r=>frame(()=>frame(r)))}
   window.step=(n,x)=>{
     window.dx=x
     if(!n)fn(now)
     for(let i=0;i<n;i++)fn(now+=62.5)
     return document.querySelector('#world').toDataURL('image/jpeg',.92).split(',')[1]
   }
 })
 await w.goto(engine.resolvedUrls.local[0])
 await w.waitForSelector('#loader',{state:'hidden'})
 await w.waitForTimeout(2000)
 await w.evaluate(()=>window.freeze())
 await w.keyboard.press('p')
 let prev=0
 for(const i of [5,36,64,93,124,134]){
   for(const x of [0,2.3,3.3,4.2]){
     const bytes=await w.evaluate(([n,x])=>step(n,x),[i-prev,x])
     writeFileSync(out+'/'+i+'-'+x+'.jpg',Buffer.from(bytes,'base64'))
     prev=i
   }
   console.log('Pose',i)
 }
 assert.deepEqual(errors,[])
}finally{await b.close();await engine.close()}
