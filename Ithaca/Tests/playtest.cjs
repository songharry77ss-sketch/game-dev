const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:1440,height:820}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 page.setDefaultTimeout(3500);
 const snap=async name=>{await page.waitForTimeout(760);await page.screenshot({path:resolve(process.env.TEMP,'ithaca-'+name+'.jpg'),quality:85})};
 const key=k=>page.keyboard.press(k);
 const scene=async n=>{const actual=await page.locator('#game').getAttribute('data-scene');assert.equal(actual,n)};
 const next=()=>page.locator('[data-go=next]').click();
 await page.goto(pathToFileURL(resolve(__dirname,'../Ithaca.html')).href);
 await scene('home');assert.equal(await page.locator('#art img').evaluateAll(img=>img.every(i=>i.naturalWidth>1100)),true);
 await snap('home');await next();await snap('intro');await key('Enter');await key('Space');await scene('search');
 await snap('search');await page.mouse.click(100,300);await scene('search');await page.mouse.click(1210,440);await scene('reply');
 await next();await scene('signal');await page.locator('[data-go=action]').click();await key('KeyE');await scene('friend');await next();await scene('cut');await snap('cut');
 await page.keyboard.down('KeyE');await page.waitForTimeout(340);await page.keyboard.up('KeyE');await page.waitForTimeout(400);await scene('cut');
 const box=await page.locator('.act').boundingBox();await page.mouse.move(box.x+50,box.y+20);await page.mouse.down();await page.waitForSelector('[data-scene=saved]');await page.mouse.up();
 await key('Enter');await key('Enter');await scene('moor');await key('Escape');await page.locator('#tap').check();await page.locator('#resume').click();
 await page.locator('.act').click();await page.waitForSelector('[data-scene=helm]');await next();await scene('chart');await snap('chart');
 await page.keyboard.down('KeyD');await page.waitForTimeout(500);await page.keyboard.up('KeyD');
 await key('Escape');await page.waitForTimeout(100);const before=await page.locator('#bar').getAttribute('style');await page.waitForTimeout(300);assert.equal(await page.locator('#bar').getAttribute('style'),before);await key('Escape');
 console.log('Desktop: search, signal, rescue, release and chart pause OK',errors);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await mobile.goto(page.url());mobile.setDefaultTimeout(4000);await mobile.waitForTimeout(800);
 await mobile.screenshot({path:resolve(process.env.TEMP,'ithaca-phone.jpg')});
 for(let j=0;j<3;j++)await mobile.locator('[data-go=next]').tap();
 await mobile.locator('[data-go=hint]').tap();await mobile.locator('[data-go=action]').tap();await mobile.locator('[data-go=next]').tap();
 for(let j=0;j<2;j++)await mobile.locator('[data-go=action]').tap();
 await mobile.locator('[data-go=next]').tap();await mobile.waitForSelector('[data-scene=cut]');
 await mobile.locator('#pause').tap();await mobile.locator('#tap').check();await mobile.locator('#resume').tap();await mobile.locator('.act').tap();
 await mobile.waitForSelector('[data-scene=saved]');console.log('Touch: search, signal and single-tap OK');await mobile.close();
 await page.bringToFront();
 if(process.argv.includes('--all')){
 for(let i=0;i<80;i++){
   if(await page.locator('#game').getAttribute('data-scene')!=='chart')break;
   const k=i%2?'KeyA':'KeyD';await page.keyboard.down(k);await page.waitForTimeout(620);await page.keyboard.up(k);
 }
 await scene('final');await next();await next();await scene('done');await snap('done');await next();await scene('home');console.log('End and replay OK');
 }
 assert.deepEqual(errors,[]);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
