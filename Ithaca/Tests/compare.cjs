const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:840}});
  await page.goto(pathToFileURL(resolve(__dirname,'../Design/Compare.html')).href,{timeout:90000});
  const options=page.locator('nav button');
  const range=page.locator('#wipe');
  await range.focus();await page.keyboard.press('End');
  assert.equal(await range.inputValue(),'100');
  await page.keyboard.press('Home');
  assert.equal(await range.inputValue(),'0');
  await range.click({position:{x:411,y:185}});
  assert.ok(Math.abs(Number(await range.inputValue())-40)<1);
  await page.screenshot({path:resolve(process.env.TEMP,'ithaca-compare.jpg'),quality:92});
  for(let i=1;i<=4;i++){
   await options.nth(i).click();
   if(i===2)await page.waitForFunction(()=>document.querySelector('video').currentTime>0.05);
   else await page.locator(i===1?'#left':'#solo').evaluate(img=>img.decode());
  }
  await options.nth(5).click();
  await page.locator('#stage img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  assert.deepEqual(await page.locator('#stage img').evaluateAll(images=>images.map(img=>[img.naturalWidth,img.naturalHeight])),[[1920,1080],[1920,1080]]);
  assert.equal(await page.locator('#original').getAttribute('href'),'HD-Rescue.png');
  assert(await page.locator('#stage').isVisible());
  assert(await page.locator('#solo').isHidden());
  await range.focus();await page.keyboard.press('Home');
  assert.equal(await range.inputValue(),'0');
  await options.first().click();
  assert.equal(await page.locator('#original').getAttribute('href'),'HD-Duel.png');
  await page.setViewportSize({width:395,height:820});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log('Preview, slider, inline clip, escort, sail, crew comparison and mobile width OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
