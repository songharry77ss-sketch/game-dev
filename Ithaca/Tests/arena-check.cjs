const {chromium}=require('playwright');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true,args:process.argv.includes('--cpu')?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]});
try{
 const page=await browser.newPage({viewport:{width:1300,height:740}});
 const errors=[];
 page.on('pageerror',err=>{console.error(err.message);errors.push(err.message)});
 page.on('console',c=>{if(c.type()==='error'||c.type()==='warning')console.log(c.text().slice(0,850))});
 const snap=async name=>{await page.screenshot({path:resolve(process.env.TEMP,'troy-'+name+'.jpg'),quality:89,timeout:22000});console.log(name,await page.locator('body').getAttribute('data-mode'),await page.locator('#performance').textContent())};
 await page.goto(pathToFileURL(resolve(__dirname,'../Troy-3D.html')).href);
 await page.waitForTimeout(2600);await snap('title');await page.locator('[data-mode=ready]').waitFor({timeout:18000});
 await page.keyboard.press('Enter');await page.keyboard.press('F3');
 await page.waitForTimeout(1900);await snap('field');
 await page.keyboard.down('w');await page.waitForTimeout(650);await page.keyboard.up('w');await page.keyboard.down('l');
 await page.waitForTimeout(1600);await snap('guard');
 await page.keyboard.up('l');
 for(let j=0;j<24;j++){
   await page.keyboard.press(j%5===3?'q':'j');
   await page.waitForTimeout(220);
   if(j===6)await snap('fight');
   if((await page.locator('#goal').innerText()).includes('다몬'))break;
 }
 await snap('result');
 await page.keyboard.press('Escape');await page.locator('[data-mode=pause]').waitFor({timeout:3500});
 await page.locator('#quality').click();await page.locator('#restart').click();
 await page.locator('[data-mode=ready]').waitFor({timeout:3500});
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
