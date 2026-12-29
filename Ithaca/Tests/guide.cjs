// Offline play guide, tested independently of the game's frame measurements.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']})
 try{
  const page=await browser.newPage({offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const dir=process.argv.includes('--windows')?'Windows':'Design'
  await page.goto(pathToFileURL(resolve(__dirname,'..',dir,'Play-Guide.html')).href)
  const controls=await page.locator('footer a').evaluate(a=>a.href)
  assert(require('node:fs').statSync(new URL(controls)).size>0)
  const frames=new Set()
  for (const [width,height] of [[1400,830],[390,844],[320,680]]) {
   await page.setViewportSize({width,height})
   for(const [id,guard] of [['keysMode','우클릭'],['padMode','LB']]){
    await page.locator('#'+id).click()
    assert.equal(await page.locator('nav button').count(),14)
    for(const item of await page.locator('nav button').all()){
     await item.click()
     const img=await page.locator('img').evaluate(async el=>{
      await el.decode()
      return [el.src,el.naturalWidth,el.naturalHeight]
     })
     frames.add(img[0])
     assert.deepEqual(img.slice(1),[1920,1080])
     assert.equal(await page.locator('#full').evaluate(el=>el.href),img[0])
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
     assert.equal(await page.locator('nav [aria-pressed=true]').count(),1)
     if(await item.innerText()==='쳐내기')assert.equal(await page.locator('kbd').innerText(),guard)
     if(await item.innerText()==='길 찾기')assert.match(img[0],/Guide\/TurnBack\.png$/)
     if(await item.innerText()==='신호'){
       assert.match(img[0],/Guide\/OneKnock\.png$/)
       assert.deepEqual(await page.locator('kbd').allTextContents(),id==='keysMode'?['E','E']:['A','A'])
     }
     if(await item.innerText()==='반격'&&width!==320&&id==='keysMode')
       await page.screenshot({path:resolve(process.env.TEMP,'guide-ithaca-'+width+'.jpg'),quality:86,fullPage:true})
    }
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#step').innerText(),'다몬을 찾아 해변으로')
    await page.locator('#left').click()
    assert.equal(await page.locator('nav [aria-pressed=true]').innerText(),'이어하기')
   }
   console.log(width,'both input guides checked')
  }
  assert.equal(frames.size,16)
  assert.deepEqual(errors,[])
  console.log('Guide OK',frames.size,'images')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
