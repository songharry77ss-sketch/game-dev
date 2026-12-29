// A local Vite session with a manual animation clock for repeatable walking
// shots. This hook is never bundled in the browser game.
import {chromium} from 'playwright'
import {build,preview} from 'vite'
import {writeFileSync} from 'node:fs'
const config={
 build:{outDir:'tools/.study',minify:false,reportCompressedSize:false},
 preview:{host:'127.0.0.1',port:5282},
 logLevel:'error',
 plugins:[{name:'study-camera',transform(code,file){
   if(file.endsWith('/src/world.js'))return code.replace('return {draw,encounters','window.study={scene,sun,night,renderer,camera};return {draw,encounters')
 }}]}
await build(config)
const engine=await preview(config)
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
 const tab=await browser.newPage({viewport:{width:1440,height:810}})
 tab.setDefaultTimeout(120000)
 const faults=[]
 tab.on('console',msg=>{if(msg.type()==='error'){faults.push(msg.text().slice(0,1600));console.error(faults.at(-1))}})
 tab.on('pageerror',e=>{faults.push(e.message);console.error(e.stack)})
 await tab.addInitScript(()=>{
   localStorage.setItem('gangnam:mute','1')
   localStorage.setItem('gangnam:quality','high')
   let time=0,step,frozen=false
   const native=window.requestAnimationFrame.bind(window)
   window.requestAnimationFrame=fn=>{
     if(frozen){step=fn;return 1}
     // Keep animation time fixed while the HDR texture and shaders load.
     return native(t=>{if(!time)time=t;fn(time)})
   }
   window.freeze=async()=>{frozen=true;await new Promise(r=>native(()=>native(r)))}
   window.sample=(n)=>{
     for(let j=0;j<n;j++)step(time+=1000/16)
     if(!n)step(time)
     return document.querySelector('#world').toDataURL('image/jpeg',.97).split(',')[1]
   }
 })
 await tab.goto(engine.resolvedUrls.local[0])
 await tab.waitForSelector('#loader',{state:'hidden'})
 await tab.waitForFunction(()=>window.study?.scene.environment)
 await tab.waitForTimeout(550)
 await tab.evaluate(()=>freeze())
 const shot=async(label,frames=0)=>{
   const data=await tab.evaluate(n=>sample(n),frames)
   writeFileSync('tools/study-'+label+'.jpg',Buffer.from(data,'base64'))
   console.log(label)
 }
 await tab.keyboard.press('p')
 await shot('early',8)
 await shot('crossing',49)
 await shot('main',7)
 if(process.argv.includes('--debug')){
   await tab.evaluate(()=>{
     const {night:{wet},scene}=study
     const stone=scene.getObjectByName('Sidewalk stone'),before=wet.onBeforeRender
     wet.onBeforeRender=function(...args){
       stone.visible=false
       try{before.apply(this,args)}finally{stone.visible=true}
     }
   })
   await shot('clear')
   await tab.evaluate(()=>{
     const surface=study.night.wet.children[0].material
     surface.fragmentShader=surface.fragmentShader.replace(/gl_FragColor=.*;/,'gl_FragColor=vec4(texture2D(tDiffuse,vUv.xy/vUv.w).rgb,1.);')
     surface.needsUpdate=true
   })
   await shot('raw')
 }else{
   await shot('bus',5)
   await shot('turn',10)
   await shot('end',44)
   await tab.keyboard.press('p')
   for(const [index,frames] of [[1,27],[2,27],[3,53]]){
     await tab.keyboard.press(String(index))
     await shot('focus'+index,frames)
   }
   if(process.argv.includes('--detail')){
     await tab.keyboard.press('2')
     await shot('grip',17)
     await tab.keyboard.down('w')
     await tab.evaluate(()=>sample(8))
     await tab.keyboard.up('w')
     await tab.keyboard.press('e')
     await shot('reply',10)
   }
   await tab.keyboard.press('n')
   await tab.keyboard.press('p')
   await shot('neon',25)
 }
 if(faults.length)throw Error(faults[0])
}finally{await browser.close();await engine.close()}
