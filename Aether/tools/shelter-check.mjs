// Near and far images must agree on the roof line and touch targets.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({server:{host:'127.0.0.1',port:5455,strictPort:true,watch:null,hmr:false},logLevel:'error'})
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  await server.listen()
  browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
  const page=await browser.newPage({viewport:{width:1248,height:1512}})
  await page.route('**/study.html',route=>route.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas width=1248 height=1512></canvas></body>'}))
  await page.goto(server.resolvedUrls.local[0]+'study.html')
  const result=await page.evaluate(async()=>{
    const {homeImage,homePoint,drawSettlement}=await import('/src/settlement.js')
    const {createWorld}=await import('/src/sim.js')
    const view=document.querySelector('canvas').getContext('2d')
    view.fillStyle='#9e7855'
    view.fillRect(0,0,1248,1008)
    view.fillStyle='#68632d';view.fillRect(0,1008,1248,504)
    const saved={level:1,progress:0},times=[]
    const ref=homeImage(0,saved,0,true),original=ref.toDataURL()
    let count=0,drift=0
    for(let j=0;j<24;j++){
      const era=j<16?0:1,i=era?j%4:j%12
      const h=era?{level:j<20?1:2,progress:0}:j<12?saved:{level:0,progress:[.08,.25,.5,.75][j-12]}
      const small=homeImage(era,h,i),t=performance.now(),large=homeImage(era,h,i,true)
      times.push(performance.now()-t)
      if(small.width!==320||large.width!==1008||small.cover!==large.cover||
          small.cover.length!==23040||homeImage(era,h,i,true)!==large)throw Error('cache or mask '+j)
      const a=large.getContext('2d').getImageData(0,0,1008,large.height).data
      let mismatch=0
      for(let y=0;y<144;y++)for(let x=0;x<160;x++){
        const u=(x-16)*7+3,v=(y-(era?32:44))*7+3
        const opaque=u>=0&&v>=0&&v<large.height&&a[(u+v*1008)*4+3]>225
        mismatch+=Number(opaque!==!!small.cover[x+y*160])
      }
      drift=Math.max(drift,mismatch/23040)
      const z=era?2.42:2.65
      view.drawImage(large,312*(j%4)+156-64*z,252*Math.floor(j/4)+214-(era?88:76)*z,144*z,large.height*z/7)
      count++
    }
    for(let era=2;era<10;era++)if(homeImage(era,saved,0,true)!==homeImage(era,saved,0))throw Error('changed age '+era)
    const next=homeImage(0,saved,0,true)
    const w=createWorld(277),h=w.homes[0]
    Object.assign(h,saved)
    const {x,y,s}=homePoint(w,h.id)
    const area=document.createElement('canvas')
    area.width=880;area.height=640
    const c=area.getContext('2d')
    let drawn=[]
    const draw=c.drawImage.bind(c)
    c.drawImage=(image,...args)=>{if(image.cover)drawn.push(image.width);draw(image,...args)}
    const scan=(scale,focused)=>{
      c.setTransform(scale,0,0,scale,440-scale*x,480-scale*y)
      drawn=[]
      const paint=drawSettlement(c,0,w,null,focused?[{x,y:y-31*s}]:[])
      paint.drawTo(Infinity)
      return [drawn,paint.occludes(y-31*s,x,y-23*s)]
    }
    return {count,evicted:ref!==next,stable:original===next.toDataURL(),drift,
      far:scan(2,false),near:scan(6,false),inside:scan(6,true),
      medianMs:times.sort((a,b)=>a-b)[12]}
  })
  console.log(result)
  assert.equal(result.count,24)
  assert.ok(result.evicted&&result.stable)
  assert.ok(result.drift<.025)
  assert.ok(result.far[0].includes(320)&&!result.far[0].includes(1008))
  assert.ok(result.near[0].includes(1008))
  assert.deepEqual([result.far[1],result.near[1],result.inside[1]],[true,true,false])
  mkdirSync('studio/turns',{recursive:true})
  await page.screenshot({path:'studio/turns/two-ages.jpg',type:'jpeg',quality:96})
}finally{await browser?.close();await server.close()}
