// Report the actual linked fragment shader behind each driver warning and
// compare matched game frames. Default: standalone file, --web: local preview.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
const web=process.argv.includes('--web')
const out='tools/shader-proof/'+(web?'web':'offline')+'/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const p=await browser.newPage({offline:!web,viewport:{width:1280,height:720},reducedMotion:'reduce'})
  p.setDefaultTimeout(95000)
  const errors=[]
  await p.clock.setFixedTime(new Date('2026-12-26T20:12:00Z'))
  p.on('pageerror',e=>errors.push(e.message.slice(0,400)))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,450))})
  await p.addInitScript(()=>{
    for(const [k,v] of Object.entries({quality:'high',night:0,mute:1}))localStorage.setItem('gangnam:'+k,v)
    const api=WebGL2RenderingContext.prototype,log=api.getProgramInfoLog
    window.diagnostics=[]
    api.getProgramInfoLog=function(program){
      const info=log.call(this,program)
      if(info?.trim()){
        const shader=this.getAttachedShaders(program)?.find(s=>this.getShaderParameter(s,this.SHADER_TYPE)===this.FRAGMENT_SHADER)
        const src=shader?this.getShaderSource(shader):''
        const match=['float ripple','stoneMoisture','float occlusion=0.','float subjectDepth','uniform sampler2D fieldTex','vec2 glint','float lightThrough'].find(s=>src.includes(s))
        diagnostics.push({shader:match||src.slice(-281),log:info.slice(0,465)})
      }
      return info
    }
    const raf=requestAnimationFrame.bind(window)
    let frame,now=1000,paused=false
    window.requestAnimationFrame=cb=>{
      if(document.querySelector('#loader')?.hidden)paused=true
      if(!paused)return raf(()=>cb(now))
      frame=cb;return 1
    }
    window.hold=async()=>{paused=true;await new Promise(r=>raf(()=>raf(r)))}
    window.pose=n=>{
      for(let i=0;i<n;i++)frame(now+=1000/24)
      const canvas=document.getElementById('world')
      return [canvas.toDataURL().split(',')[1],canvas.getContext('webgl2').getError()]
    }
  })
  await p.goto(web?'http://127.0.0.1:3000/':pathToFileURL('강남 드라이브.html').href)
  await p.waitForSelector('#loader',{state:'hidden'})
  await p.waitForTimeout(1700)
  await p.evaluate(()=>hold())
  const report={errors,shots:{}}
  const snap=async(n,tag)=>{
    const [image,code]=await p.evaluate(n=>pose(n),n)
    assert.equal(code,0)
    if(!tag)return
    const bytes=Buffer.from(image,'base64')
    writeFileSync(out+tag+'.png',bytes)
    const hash=createHash('sha256').update(bytes).digest('hex')
    report.shots[tag]=hash
    const ref=web?'tools/shader-proof/offline/'+tag+'.png':'tools/checkpoints/20261227-0516/shader-proof/offline/'+tag+'.png'
    console.log(tag,hash.slice(0,10),'byte match',existsSync(ref)&&bytes.equals(readFileSync(ref)))
  }
  await p.keyboard.press('p')
  await snap(36)
  await p.keyboard.press('q')
  await snap(21,'day')
  await p.keyboard.press('2')
  await snap(9,'face')
  await p.keyboard.press('n')
  await p.keyboard.press('0')
  await snap(6,'night')
  await p.keyboard.press('r')
  await snap(3,'square')
  report.diagnostics=await p.evaluate(()=>diagnostics)
  writeFileSync(out+'report.json',JSON.stringify(report,null,2))
  for(const d of report.diagnostics)console.log(d.shader,d.log.slice(0,98))
  console.log('Warnings',report.diagnostics.length,'Errors',errors.length)
  assert.deepEqual(errors,[])
  assert(!report.diagnostics.some(d=>d.log.includes('X3595')),'Implicit gradients in a non-uniform loop')
}finally{await browser.close()}
