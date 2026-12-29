// node tools/photo-soak.mjs [--low]
// Three warm-ups, then 18 offline photo sessions. No files are exported.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {performance} from 'node:perf_hooks'

const start=performance.now(),warm=3,cycles=18
const seconds=()=>((performance.now()-start)/1000).toFixed(1)
const source=new URL('../강남 드라이브.html',import.meta.url)
const quality=process.argv.includes('--low')?'low':'high'
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio'],timeout:120000})
try{
  const ctx=await browser.newContext({offline:true,reducedMotion:'reduce',viewport:{width:960,height:540}})
  const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page)
  const errors=new Set(),snapshots=[]
  page.setDefaultTimeout(60000)
  page.on('pageerror',err=>errors.add(err.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.add(r.url().slice(0,140))})
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID_|GL_OUT_OF_MEMORY|WebGL:.*(?:error|lost)/i.test(m.text()))
      errors.add(m.text().slice(0,350))
  })
  await page.addInitScript(quality=>{
    for(const [k,v] of Object.entries({quality,night:0,mute:1}))localStorage.setItem('gangnam:'+k,v)
    const $=id=>document.getElementById(id)
    const raf=requestAnimationFrame.bind(window)
    let clock=1000,paused=false,pending=[]
    window.requestAnimationFrame=fn=>{
      if(!paused)return raf(()=>fn(clock))
      return pending.push(fn)
    }
    window.hold=async()=>{paused=true;await new Promise(done=>raf(()=>raf(done)))}
    window.step=n=>{
      while(n--){
        const queue=pending
        pending=[]
        clock+=1000/12
        for(const fn of queue)fn(clock)
      }
    }

    // Never hold a strong reference to a detached photo or a GL object.
    const canvases=new Set(),seen=new WeakSet()
    function watch(c){
      if(seen.has(c))return
      canvases.add(new WeakRef(c))
      seen.add(c)
    }
    for(const method of ['createElement','createElementNS']){
      const original=Document.prototype[method]
      Document.prototype[method]=function(...args){
        const result=original.apply(this,args)
        if(result instanceof HTMLCanvasElement)watch(result)
        return result
      }
    }
    const gl=WebGL2RenderingContext.prototype,resources={},ids=new WeakMap(),errors=[]
    for(const type of ['Texture','Buffer','Program','Shader','Framebuffer','Renderbuffer',
      'VertexArray','Sampler','Query','TransformFeedback']){
      const create=gl['create'+type],remove=gl['delete'+type]
      const stat=resources[type]={made:0,deleted:0,refs:new Set()}
      gl['create'+type]=function(...args){
        const object=create.apply(this,args)
        if(object){
          const ref=new WeakRef(object)
          ids.set(object,ref)
          stat.refs.add(ref)
          stat.made++
        }
        return object
      }
      gl['delete'+type]=function(object){
        const result=remove.call(this,object)
        if(stat.refs.delete(ids.get(object)))stat.deleted++
        return result
      }
    }
    addEventListener('webglcontextlost',()=>errors.push('WebGL context lost'),true)
    window.stats=()=>{
      const context=$('world').getContext('webgl2')
      if(!context||context.isContextLost())throw Error('WebGL2 not available')
      for(let i=0;i<16;i++){
        const error=context.getError()
        if(!error)break
        errors.push('GL 0x'+error.toString(16))
      }
      const gpu={}
      for(const [type,{made,deleted,refs}] of Object.entries(resources)){
        for(const ref of refs)if(!ref.deref())refs.delete(ref)
        gpu[type]={made,deleted,live:refs.size}
      }
      const attached=document.querySelectorAll('canvas')
      attached.forEach(watch)
      let detached=0,pixels=0
      for(const ref of canvases){
        const canvas=ref.deref()
        if(!canvas){canvases.delete(ref);continue}
        if(!canvas.isConnected)detached++
        pixels+=canvas.width*canvas.height
      }
      return {errors,gpu,dom:document.querySelectorAll('*').length,attached:attached.length,detached,pixels}
    }
    // Hash a thin band away from the postcard footer and the center divider.
    window.sides=()=>{
      const c=$('postcard'),w=c.width
      const data=c.getContext('2d').getImageData(0,Math.floor(c.height*.31),w,12).data
      const hashes=[7,7]
      for(let i=0;i<data.length;i+=12){
        const x=(i/4)%w
        if(Math.abs(x-w/2)<5)continue
        const k=+(x>w/2)
        hashes[k]=(Math.imul(hashes[k],31)+data[i]+data[i+1]*256+data[i+2]*65536)|0
      }
      return hashes
    }
    window.walkUntilTalk=n=>{
      let peak=0
      for(let i=0;i<n;i++){
        step(1)
        peak=Math.max(peak,Number($('speed').textContent))
        if(!$('talk').hidden)return {peak,name:$('talk').querySelector('strong').textContent}
      }
      return {peak,name:null}
    }
  },quality)
  await page.goto(source.href)
  await page.waitForSelector('#loader',{state:'hidden'})
  await page.evaluate(()=>hold())
  page.setDefaultTimeout(10000)
  const press=k=>page.keyboard.press(k)
  const button=async id=>{await page.focus('#'+id);await press('Enter')}
  const sides=()=>page.evaluate(()=>sides())
  const mib=n=>Math.round(n/104857.6)/10
  async function sample(round){
    // Use the same point after closing the editor with the same lighting.
    await cdp.send('HeapProfiler.collectGarbage')
    const heap=await cdp.send('Runtime.getHeapUsage')
    const dom=await cdp.send('Memory.getDOMCounters')
    const {gpu,errors:glErrors,...counts}=await page.evaluate(()=>stats())
    assert.deepEqual(glErrors,[])
    assert.deepEqual([...errors],[])
    const live=Object.values(gpu).reduce((s,t)=>s+t.live,0)
    const row={round,heapMiB:mib(heap.usedSize),backingMiB:heap.backingStorageSize==null?null:mib(heap.backingStorageSize),
      ...counts,nodes:dom.nodes,listeners:dom.jsEventListeners,documents:dom.documents,live}
    snapshots.push({row,gpu})
    console.log(seconds()+' s',JSON.stringify(row))
  }
  console.log('960x540',quality,warm+' warm-ups + '+cycles+' sessions')
  for(let i=1;i<=warm+cycles;i++){
    await press('p')
    await press('n')
    await page.evaluate(()=>step(1))
    await press('k')
    await page.evaluate(()=>step(1))
    const original=await sides()
    await button('photoMix')
    assert.equal(await page.inputValue('#splitAmount'),'50')
    const mixed=await sides()
    await page.focus('#splitAmount')
    await press('Home')
    const night=await sides()
    await press('End')
    const day=await sides()
    assert.notDeepEqual(day,night,'Identical day and night')
    assert.deepEqual(mixed,[day[0],night[1]])
    assert.deepEqual(original,i%2?night:day)
    await press('PageDown')
    assert.equal(await page.inputValue('#splitAmount'),'90')
    if(i%3===0){
      await button('photoMix')
      assert.deepEqual(await sides(),original)
      await button('photoMix')
    }
    if(i%3===1)await button('photoBack')
    else await press(i%3===2?'Escape':'k')
    assert.deepEqual(await page.evaluate(()=>{
      step(1)
      return [document.querySelector('#screen').hidden,document.querySelector('#lightSplit').hidden,
        document.querySelector('#photoMix').hidden,localStorage.getItem('gangnam:night')]
    }),[true,true,true,String(i%2)])
    // Even intervals keep day/night resource sets comparable.
    if(i>=warm&&(i-warm)%2===0)await sample(i-warm)
  }
  const first=snapshots[0],last=snapshots.at(-1)
  const glRows={}
  for(const kind of Object.keys(first.gpu)){
    const a=first.gpu[kind],b=last.gpu[kind]
    glRows[kind]={created:b.made-a.made,deleted:b.deleted-a.deleted,
      liveAfterGC:snapshots.map(s=>s.gpu[kind].live).join(' → ')}
  }
  console.table(glRows)
  // A high-water mark, GC noise or a shader cache is not proof of a leak.
  // Flag sustained growth in both halves, separately for each measurement.
  const review=[]
  for(const [name,threshold] of Object.entries({heapMiB:8,backingMiB:4,dom:5,nodes:30,
    attached:2,detached:2,pixels:500000,listeners:10,documents:2,live:12})){
    const series=snapshots.map(s=>s.row[name])
    if(series.some(x=>x==null))continue
    const mid=series[Math.floor(series.length/2)]
    if(series.at(-1)-series[0]>=threshold&&mid>series[0]&&series.at(-1)>mid&&
      series.filter((v,i)=>i>0&&v>series[i-1]).length>=5)review.push(name)
  }
  console.log('반복 증가 관찰 항목',review.join(', ')||'없음')
  console.log('GL live는 명시적으로 삭제되지 않은 JS 핸들 수입니다. GPU 메모리 사용량이나 누수를 단정할 수 없습니다.')

  // Leave the tracking shot using a genuine movement key. Then return to
  // the regular spawn and approach the first speaker without teleporting
  // to an actor, changing coordinates, or calling game internals.
  await page.keyboard.down('w')
  await page.evaluate(()=>step(3))
  await page.keyboard.up('w')
  assert.equal(await page.isVisible('#joinWalk'),false)
  await press('r')
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  const running=await page.evaluate(()=>walkUntilTalk(13))
  await page.keyboard.up('Shift')
  const approached=running.name?running:await page.evaluate(()=>walkUntilTalk(65))
  await page.keyboard.up('w')
  assert.ok(running.peak>0,'No movement after editor')
  assert.ok(approached.name,'No speaker reached after editor')
  await press('e')
  assert.equal(await page.isVisible('#dialogue'),true)
  assert.equal(await page.textContent('#dialogue b'),approached.name)
  await page.evaluate(()=>step(12))
  assert.equal(Number(await page.textContent('#speed')),0)
  assert.deepEqual(await page.evaluate(()=>stats().errors),[])
  assert.deepEqual([...errors],[])
  console.log('PASS',cycles,'photo sessions, controls, dialogue:',approached.name,seconds()+' s')
}finally{
  await browser.close()
}
