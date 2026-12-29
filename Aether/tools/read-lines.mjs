// A clean, isolated profile. Exercise the same buttons used during a visit.
// Never opens the OS sharing sheet: verify download or a mock cancellation.
import {chromium} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'
const arg=k=>process.argv.includes('--'+k)
const desktop=arg('pc'),local=arg('portable'),cancel=arg('cancel'),paused=arg('paused')
const wide=arg('wide'),small=arg('small'),dev=arg('dev')
const size=desktop?[1366,768]:wide?[568,320]:small?[320,568]:[390,844]
const viewport={width:size[0],height:size[1]}
const source=local?new URL('../에테르 섬.html',import.meta.url).href:dev?'http://127.0.0.1:5478/':'http://127.0.0.1:5275/'
const dir=fileURLToPath(new URL('../studio/turns/seen-'+(dev?'dev':local?'local':'web')+'-'+size[0]+'/',import.meta.url))
mkdirSync(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
try{
  const page=await browser.newPage({viewport,hasTouch:!desktop,isMobile:!desktop,serviceWorkers:'block',acceptDownloads:true})
  const errors=[],downloads=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('download',e=>downloads.push(e))
  page.setDefaultTimeout(10000)
  page.setDefaultNavigationTimeout(60000)
  await page.route('**/*',r=>r.request().url().startsWith(source)?r.continue():r.abort())
  await page.addInitScript(cancel=>{
    let t=1000,id=0
    const jobs=new Map()
    performance.now=()=>t
    requestAnimationFrame=f=>{jobs.set(++id,f);return id}
    cancelAnimationFrame=i=>jobs.delete(i)
    window.advanceFrames=n=>{
      for(let i=0;i<n;i++){
        t+=125
        const pending=[...jobs.values()]
        jobs.clear()
        for(const job of pending)job(t)
      }
    }
    Object.defineProperty(navigator,'share',{value:cancel?async data=>{
      window.shared={m:data.files[0].type,n:data.files.length,keys:Object.keys(data)}
      throw new DOMException('cancel','AbortError')
    }:undefined})
    Object.defineProperty(navigator,'canShare',{value:()=>true})
  },cancel)
  const step=n=>page.evaluate(n=>advanceFrames(n),n)
  const tap=async el=>{if(desktop)await el.click();else await el.tap()}
  const act=k=>tap(page.locator('[data-act="'+k+'"]:visible').last())
  const button=k=>page.locator('#lines [data-reader="'+k+'"]').first()
  const shot=async n=>{await page.waitForTimeout(75);await page.screenshot({path:join(dir,n+'.png')})}
  const resize=async (width,height)=>{
    await page.setViewportSize({width,height})
    await page.waitForTimeout(190)
    await step(1)
  }
  const ready=async()=>{
    await page.evaluate(()=>document.fonts.ready.then(()=>null))
    await page.waitForTimeout(470)
  }
  const save=async()=>unpack(await readSlot(page))
  const dialog=page.locator('#lines'),rows=dialog.locator('ol')
  await page.goto(source);await ready();await step(67)
  await act('witness');await step(2)
  await shot('first')
  const nav=async()=>page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('#witness nav button,#witness .sceneActions button,#hud .clock .frame button')].filter(el=>!!el.offsetWidth)
    const rects=buttons.map(el=>el.getBoundingClientRect())
    return buttons.flatMap((b,i)=>{
      const r=rects[i],missing=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b
      return (r.left<0||r.right>innerWidth||missing||rects.slice(i+1).some(q=>q.left<r.right-1&&q.right>r.left+1&&q.top<r.bottom-2&&q.bottom>r.top+2))?[b.dataset.act]:[]
    })
  })
  assert.deepEqual(await nav(),[])
  if(arg('range')){
    await act('pause')
    for(const [w,h] of [[320,568],[360,640],[375,667],[568,320],[720,360],[815,650],[816,700],[855,460],[900,640],[1024,738],[1280,700]]){
      await resize(w,h)
      const fail=await nav()
      if(fail.length)await shot('layout-'+w)
      console.log(w,fail)
    }
    await resize(...size)
    await act('pause')
  }
  await act('speed:5');await step(96)
  const beforeName=await page.locator('#witness .fateGate').getAttribute('data-target')
  assert.notEqual(beforeName,'10')
  if(paused)await act('pause')
  if(desktop)await page.keyboard.press('r')
  else await act('readLines')
  assert.ok(await dialog.isVisible())
  await shot('last')
  const first=rows.locator('.entry').first()
  assert.match(await first.innerText(),/미르.*|오늘은 어디서/)
  assert.equal(await first.locator('p').innerText(),'오늘은 어디서 자야 할지 걱정이야.')
  assert.equal(await rows.locator('.news').filter({hasText:'집 1단계 완공'}).count(),1)
  assert.equal(await rows.getByText('내가 모은 나무 중에 곧은 게 있어.',{exact:true}).count(),1)
  const length=await rows.locator('.entry').count()
  console.log('lines',length,'latest subject',beforeName)
  assert.ok(length>=18)
  await rows.evaluate(el=>el.scrollTop=0)
  await shot('beginning')
  await step(105)
  // Do not press Space on the focused close button: its native action
  // closes the dialog. On the reading pane it must only scroll.
  await rows.focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(320)
  await rows.evaluate(el=>el.scrollTop=0)
  assert.ok(await dialog.isVisible())
  await tap(first.locator('[data-reader=card]'))
  const canvas=dialog.locator('canvas')
  assert.match(await canvas.getAttribute('aria-label'),/미르.*걱정/)
  await shot('card')
  const preview=await canvas.evaluate(c=>({w:c.width,h:c.height,src:c.toDataURL('image/png')}))
  assert.equal(preview.w,1080);assert.equal(preview.h,1350)
  if(arg('rotate'))await resize(size[1],size[0])
  const fit=await dialog.evaluate(e=>e.scrollHeight<=e.clientHeight+2&&e.scrollWidth<=e.clientWidth+2&&
    [...e.querySelectorAll('section button,canvas')].every(x=>{let r=x.getBoundingClientRect();return r.height>40&&r.top>=0&&r.bottom<=innerHeight+1}))
  if(!fit)await shot('size')
  assert.ok(fit)
  await tap(button('save'))
  if(cancel){
    await dialog.getByText('공유를 취소했어요.').waitFor()
    assert.deepEqual(await page.evaluate(()=>window.shared),{m:'image/png',n:1,keys:['files']})
    assert.equal(downloads.length,0)
  }else{
    await dialog.getByText('PNG 다운로드를 요청했어요.').waitFor()
    await page.waitForTimeout(300)
    assert.equal(downloads.length,1)
    const path=join(dir,'mir.png')
    await downloads[0].saveAs(path)
    assert.ok(readFileSync(path).equals(Buffer.from(preview.src.split(',')[1],'base64')))
    console.log('PNG matches preview',readFileSync(path).length)
  }
  if(arg('rotate'))await resize(...size)
  await page.keyboard.press('Escape')
  assert.ok(await rows.isVisible())
  assert.ok(await first.locator('[data-reader=card]').evaluate(el=>document.activeElement===el))
  if(arg('photos')){
    for(const [what,file] of [['내가 모은 나무','danu'],['단우한테 우리 집','home'],['네 얘기를 더 듣고','tomorrow']]){
      const row=rows.locator('.entry').filter({hasText:what}).first()
      await tap(row.locator('[data-reader=card]'))
      const next=page.waitForEvent('download')
      await tap(button('save'))
      await (await next).saveAs(join(dir,file+'.png'))
      await tap(button('back'))
    }
  }
  await tap(first.locator('[data-reader=follow]'))
  await page.waitForTimeout(90)
  if(!paused)await act('pause')
  await step(3)
  assert.equal(await dialog.isVisible(),false)
  assert.equal(await page.locator('#witness .fateGate').getAttribute('data-target'),'10')
  assert.equal(await page.locator('#witness [data-act=autoview]').getAttribute('aria-pressed'),'false')
  const real=await save()
  assert.ok(real.prefs.paused)
  assert.equal(real.prefs.speed,5)
  assert.ok(Math.abs(real.w.time-68.625)<.01,'no time lost while reading: '+real.w.time)
  assert.equal(JSON.stringify(real).includes('오늘은 어디서 자야 할지 걱정이야.'),false)
  await act('readLines');await step(12)
  assert.ok(await rows.locator('.entry').count()>=length)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(95)
  assert.ok(!await dialog.isVisible())
  await act('depart');await step(3)
  await act('witness');await step(2)
  await act('readLines')
  assert.equal(await rows.locator('.entry').count(),1)
  await tap(button('close'))
  await page.reload()
  await ready();await step(5)
  assert.deepEqual((await save()).w,real.w)
  assert.deepEqual(errors,[])
  console.log('Read, pause, postcard, follow, reset on leaving and save/reload passed',size,real.w.time)
}finally{await browser.close()}
