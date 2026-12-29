// node tools/lod-diff.mjs [--night] [--images]
// Repaint the same animated pose. Neither the shadow pass nor the pavement
// reflection is disabled. Only their index ranges change in this dev server.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const night=process.argv.includes('--night'),images=process.argv.includes('--images')
const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'tools','lod-diff',night?'night':'day')
const temp=realpathSync(tmpdir()),cacheDir=mkdtempSync(join(temp,'gangnam-lod-'))
const plugin={name:'lod-diff',enforce:'pre',transform(code,id){
  const file=id.split('?')[0].replaceAll('\\','/')
  if(file.endsWith('/src/auxiliary-detail.js'))return code.replace('mesh.onAfterRender=original',`
    mesh.onAfterRender=original
    const shade=mesh.onBeforeShadow,view=mesh.onBeforeRender
    mesh.onBeforeShadow=(...args)=>{
      shade(...args)
      window.checkRange?.('shadow',geo,split,size)
    }
    mesh.onBeforeRender=(...args)=>{
      view(...args)
      window.checkRange?.(args[2].userData.roadReflection?'mirror':'main',geo,split,size)
    }`)
  if(file.endsWith('/src/world.js'))return code.replace('return {draw,encounters,',`
    window.paintPose=()=>{
      if(!renderer.shadowMap.enabled||!night.wet.visible)throw Error('Auxiliary pass disabled')
      renderer.shadowMap.needsUpdate=true
      if(composite)composite(scene,quality,portrait,focusDepth)
      else renderer.render(scene,camera)
    }
    return {draw,encounters,`)
}}

let server,browser
try{
  server=await createServer({root,configFile:false,cacheDir,plugins:[plugin],logLevel:'error',
    optimizeDeps:{entries:['index.html']},server:{host:'127.0.0.1',port:5257,watch:null,hmr:false}})
  await server.listen()
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
  const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,350))})
  await page.route(/^https?:/,r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
  await page.addInitScript(night=>{
    for(const [k,v] of Object.entries({mute:1,quality:'high',night:+night}))localStorage.setItem('gangnam:'+k,v)
    const raf=requestAnimationFrame.bind(window)
    let clock=1000,frozen=false,frame
    window.requestAnimationFrame=fn=>{if(!frozen)return raf(()=>fn(clock));frame=fn;return 1}
    window.hold=async()=>{frozen=true;await new Promise(r=>raf(()=>raf(r)))}
    window.step=n=>{while(n--)frame(clock+=1000/24)}
  },night)
  await page.goto(url,{timeout:120000})
  await page.waitForSelector('#loader',{state:'hidden',timeout:120000})
  await page.waitForTimeout(1600)
  await page.evaluate(()=>hold())
  await page.keyboard.press('p')
  await page.evaluate(()=>step(36))
  await page.keyboard.press('q')
  const {png,...report}=await page.evaluate(images=>{
    step(21)
    // The scene clock is paused here. Keep the real wall clock running so
    // the full-detail repeat can detect effects that drift between views.
    const world=document.querySelector('#world'),{width,height}=world,n=width*height
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    const ctx=canvas.getContext('2d',{willReadFrequently:true}),png={},triangles={}
    function capture(label,shadow,mirror){
      const count=triangles[label]={main:0,shadow:0,mirror:0}
      window.checkRange=(pass,geo,split,size)=>{
        const {start,count:indices}=geo.drawRange
        const main=pass==='main'
        if(start!==(main?0:split)||indices!==(main?split:size))throw Error('Incorrect range in '+pass)
        if(pass==='shadow'&&!shadow||pass==='mirror'&&!mirror)geo.setDrawRange(0,split)
        count[pass]+=geo.drawRange.count/3
      }
      paintPose()
      ctx.drawImage(world,0,0)
      if(images&&(label==='full'||label==='lod'))png[label]=canvas.toDataURL()
      return ctx.getImageData(0,0,width,height).data
    }
    const ref=capture('full',false,false)
    function diff(bytes,heat=false){
      let sum=0,squares=0,peak=0,changed=0,over8=0,over32=0
      const map=heat&&images?ctx.createImageData(width,height):null
      for(let i=0;i<bytes.length;i+=4){
        let max=0
        for(let j=i;j<i+3;j++){
          const d=Math.abs(bytes[j]-ref[j])
          max=Math.max(max,d);sum+=d;squares+=d*d
          if(map)map.data[j]=d*8
        }
        if(map)map.data[i+3]=255
        peak=Math.max(peak,max);changed+=max>0;over8+=max>8;over32+=max>32
      }
      if(map){ctx.putImageData(map,0,0);png.diff8x=canvas.toDataURL()}
      return {mae:sum/(n*3),rmse:Math.sqrt(squares/(n*3)),peak,changed,over8,over32}
    }
    const lod=diff(capture('lod',true,true),true)
    const control=diff(capture('fullAgain',false,false))
    const shadowOnly=diff(capture('shadowOnly',true,false))
    const mirrorOnly=diff(capture('mirrorOnly',false,true))
    delete window.checkRange
    return {width,height,png,triangles,lod,control,shadowOnly,mirrorOnly,
      glError:world.getContext('webgl2').getError(),night:document.body.classList.contains('night')}
  },images)
  mkdirSync(out,{recursive:true})
  for(const [name,src] of Object.entries(png))writeFileSync(join(out,name+'.png'),Buffer.from(src.split(',')[1],'base64'))
  writeFileSync(join(out,'report.json'),JSON.stringify({...report,errors},null,2))
  console.log(out,report)
  assert.deepEqual(errors,[])
  assert.equal(report.glError,0)
  assert.deepEqual([report.width,report.height,report.night],[1920,1080,night])
  const {full,lod}=report.triangles
  assert.ok(full.main>0&&full.main===lod.main,'Main geometry changed')
  for(const pass of ['shadow','mirror'])assert.ok(lod[pass]>0&&lod[pass]<full[pass],pass+' not exercised')
  assert.equal(report.control.changed,0,'Two identical full-detail draws differed')
}finally{
  await browser?.close()
  await server?.close()
  if(dirname(realpathSync(cacheDir))===temp)rmSync(cacheDir,{recursive:true,force:true})
}
