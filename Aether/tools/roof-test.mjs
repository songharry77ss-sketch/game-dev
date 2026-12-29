import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({server:{host:'127.0.0.1',port:5461,watch:{ignored:['**/studio/**','**/publish**/**']},hmr:false},logLevel:'error'})
await server.listen()
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
try{
  const page=await browser.newPage({viewport:{width:1200,height:800}})
  page.setDefaultTimeout(60000)
  await page.goto(server.resolvedUrls.local[0],{timeout:60000})
  const trials=await page.evaluate(async()=>{
    const {drawSettlement,homePoint}=await import('/src/settlement.js')
    const {createWorld}=await import('/src/sim.js')
    const w=createWorld(277),tile=document.createElement('canvas')
    tile.width=1586;tile.height=992
    const c=tile.getContext('2d',{willReadFrequently:true})
    const checks=[]
    for(let era=0;era<10;era++){
      w.era=era
      const h=w.homes[0]
      h.level=1;h.progress=0
      const {x,y,s}=homePoint(w,h.id)
      const behind={x,y:y-26*s}
      const point=(f,y)=>f.occludes(behind.y,x,y)
      const probe=(feet,subjects)=>{
        c.clearRect(0,0,1586,992)
        const paint=drawSettlement(c,0,w,null,subjects)
        paint.drawTo(feet)
        c.fillStyle='#00ff00'
        c.fillRect(x-12,y-54*s,24,40*s)
        paint.drawTo(Infinity)
        const pixels=c.getImageData(x-7,y-43*s,14,18*s).data
        let covered=0
        for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]<235)covered++
        return [covered,point(paint,y-31*s),paint.occludes(y+4,x,y-31*s)]
      }
      checks.push([era,probe(behind.y,[]),probe(y+4,[]),probe(behind.y,[behind])])
    }
    return checks
  })
  console.log(JSON.stringify(trials))
  for(const [era,behind,front,focus] of trials){
    assert.ok(behind[0]>front[0]+5,'depth '+era)
    assert.ok(!front[2]&&!focus[1],'hit '+era)
  }
  assert.ok(trials.filter(t=>t[1][1]).length>=7)
  console.log('Ten eras, house cover, cutaway and target checks passed.')
  const shared=await page.evaluate(async()=>{
    const {drawSettlement,homePoint,fieldPoint,homeImage,fieldImage,lotAt}=await import('/src/settlement.js')
    const {createWorld}=await import('/src/sim.js')
    const canvas=document.createElement('canvas')
    canvas.width=1586;canvas.height=992
    const c=canvas.getContext('2d')
    const draws=new Set()
    const original=c.drawImage.bind(c)
    c.drawImage=(img,...args)=>{draws.add(img);original(img,...args)}
    const out=[]
    for(let era=0;era<10;era++){
      for(const field of [false,true]){
        if(!era&&field)continue
        const w=createWorld(277);w.era=era
        const point=field?fieldPoint:homePoint
        const first=w.homes[0],pt=point(w,1)
        let other=2
        while(other<30&&point(w,other).i!==pt.i)other++
        while(w.homes.length<other)w.homes.push({...structuredClone(first),id:w.homes.length+1})
        const second=w.homes[other-1]
        first.level=5;first.plot={stage:'ripe',progress:1}
        second.level=0;second.progress=0;second.plot={stage:'fallow',progress:0}
        const hit=lotAt(w,pt.x,pt.y)
        const checks=[hit?.homes.some(h=>h.id===other)]
        const imageFor=h=>field?fieldImage(h,pt.i,era,false,[second,first]):homeImage(era,h,pt.i)
        for(const home of [first,second]){
          draws.clear()
          const img=imageFor(home)
          const view=drawSettlement(c,0,w,null,[],{field,id:home.id})
          view.drawTo(Infinity)
          const tap=lotAt(w,pt.x,pt.y,view.viewed)
          checks.push(draws.has(img),tap?.home.id===home.id)
        }
        if(field){
          const split=imageFor(second)
          checks.push(split===imageFor(first),split!==fieldImage(first,pt.i,era),split!==fieldImage(second,pt.i,era))
          const pixels=split.getContext('2d').getImageData(0,0,200,160).data
          let left=0,right=0
          for(let y=57;y<115;y++)for(let x=45;x<155;x++){
            const k=(y*200+x)*4
            if(pixels[k]>194&&pixels[k+1]>134&&pixels[k+2]<160&&pixels[k+3]>120){
              if(x<90)left++
              if(x>110)right++
            }
          }
          checks.push(right>left+75)
          draws.clear()
          const active=drawSettlement(c,0,w,null,[{p:{homeId:second.id},action:'sow'}],null)
          checks.push(draws.has(imageFor(second)),lotAt(w,pt.x,pt.y,active.viewed)?.home?.id===other)
        }
        out.push({era,field,other,checks})
      }
    }
    return out
  })
  assert.equal(shared.length,19)
  for(const row of shared)assert(row.checks.every(Boolean),JSON.stringify(row))
  console.log('Shared plot and home selection passed for 19 layouts')
  const result=await page.evaluate(async()=>{
    const {drawSettlement,fieldPoint}=await import('/src/settlement.js')
    const {createWorld,advance}=await import('/src/sim.js')
    const w=advance(createWorld(228),1950)
    const canvas=document.createElement('canvas')
    canvas.width=500;canvas.height=400
    const c=canvas.getContext('2d',{willReadFrequently:true})
    const pt=fieldPoint(w,15)
    const measure=wet=>{
      w.rainUntil=wet?w.time+10:0
      w.homes[14].plot={stage:'ripe',progress:1}
      w.homes[2].plot={stage:'fallow',progress:0}
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,500,400)
      c.setTransform(7,0,0,7,250-pt.x*7,200-pt.y*7)
      const view=drawSettlement(c,0,w,null,[],{field:true,id:15})
      // A walker behind the final row is still visible through the heads.
      // A walker on the near path is drawn entirely in front of them.
      c.fillStyle='#8555ee';c.fillRect(pt.x-35,pt.y-17,70,40)
      const pixels=()=>new Uint32Array(c.getImageData(0,0,500,400).data.buffer)
      const diff=(a,b,lo=0,hi=500)=>a.reduce((n,x,i)=>n+(x!==b[i]&&i%500>=lo&&i%500<hi?1:0),0)
      const start=pixels()
      view.drawFront(false,pt.y)
      const behind=pixels()
      view.drawFront(false,pt.y+22)
      const front=pixels()
      c.fillStyle='#885907';c.fillRect(pt.x-35,pt.y-17,70,40)
      const passerBy=pixels()
      view.drawFront(false)
      return [diff(start,behind),diff(behind,front,0,250),diff(behind,front,308,500),diff(passerBy,pixels())]
    }
    return [measure(false),measure(true)]
  })
  for(const [early,left,right,repaint] of result){
    assert(early===0&&left>50&&right===0&&repaint===0,JSON.stringify(result))
  }
  console.log('Foot depth and mixed foreground, dry and wet',result)
}finally{await browser.close();await server.close()}
