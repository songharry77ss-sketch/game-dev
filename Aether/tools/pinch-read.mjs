// Use the same two-finger gesture on the world and on the help text.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const out='studio/turns/read-zoom/'
mkdirSync(out,{recursive:true})
try{
  const start=new URL('../에테르 섬.html',import.meta.url).href
  for(const url of [start,...process.argv.slice(2)]){
    const id=url===start?'portable':'web'
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
    const session=await page.context().newCDPSession(page)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const scale=()=>page.evaluate(()=>visualViewport.scale)
    const wait=ms=>page.waitForTimeout(ms)
    const gesture=async(start,end)=>{
      const touch=async(type,distance)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:distance?
        [{x:195-distance,y:378,id:0},{x:195+distance,y:378,id:1}]:[]})
      await touch('touchStart',start)
      for(let n=1;n<=10;n++){await wait(28);await touch('touchMove',start+(end-start)*n/10)}
      await touch('touchEnd',0)
      await wait(450)
    }
    await page.goto(url)

    await page.locator('[data-act=pause]').first().tap()
    await wait(250)
    await gesture(44,145)
    assert.equal(await scale(),1,'Game map must handle its own gestures')
    await page.keyboard.press('?')
    await page.locator('#layer .content').waitFor({state:'visible'})
    await wait(300)
    assert.ok(await page.evaluate(()=>!!document.elementFromPoint(195,378)?.closest('#layer .content')))
    await gesture(50,92)
    const zoom=await scale()
    console.log(id,'help zoom',zoom)
    await page.screenshot({path:out+id+'-help.png'})
    assert.ok(zoom>1.4,'Pinch must enlarge help text')
    const offset=()=>page.evaluate(()=>visualViewport.offsetLeft)
    const left=await offset()
    const dir=left>120?1:-1
    for(let i=0;i<10;i++){
      await session.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':'touchMove',
        touchPoints:[{x:195+dir*(i*27-121),y:378,id:0}]})
      await wait(42)
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await wait(440)
    const after=await offset()
    console.log(id,'horizontal reading position',left,after)
    assert.ok(Math.abs(after-left)>8,'Zoomed text must pan horizontally')
    await gesture(150,24)
    assert.ok(await scale()<1.05,'Zooming back out must restore the original scale')
    await page.locator('#layer [data-act=close]').first().tap()
    await page.locator('[data-act=people]').first().tap()
    await page.locator('#search').fill('하람')
    assert.equal(await page.locator('.member:visible').count(),1)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(id,'map, zoom out, resident search OK')
  }
}finally{await browser.close()}
