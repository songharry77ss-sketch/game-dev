// Verify the menu and the death/retry loop through real browser input.
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:650}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const state=(mode,timeout=9000)=>page.waitForSelector('body[data-mode='+mode+']',{timeout});
  const press=k=>page.keyboard.press(k);
  await page.goto(pathToFileURL(resolve(__dirname,'../Troy-3D.html')).href,{timeout:90000});
  await state('ready',30000);
  await press('v');
  assert.equal(await page.getAttribute('#expert','aria-pressed'),'true');
  await page.click('#enter');await state('play');
  assert.match(await page.innerText('#goal'),/강공격/);
  await press('F2');await press('F3');await press('Tab');
  await press('p');await state('pause');
  assert.match(await page.innerText('#quality'),/고화질/);
  assert.match(await page.innerText('#lock'),/끔/);
  await page.click('#shake');await page.click('#quality');
  assert.match(await page.innerText('#shake'),/끔/);
  assert.match(await page.innerText('#quality'),/성능/);
  await press('m');await page.click('#continue');await state('play');
  assert.match(await page.innerText('#sound'),/끔/);
  await press('m');
  await page.mouse.move(522,333);
  await page.mouse.down({button:'right'});await page.waitForTimeout(400);
  await page.mouse.up({button:'right'});
  await page.mouse.click(559,335);
  await page.waitForTimeout(300);
  await press('Space');
  await state('lost',48000);
  console.log('Veteran, lock, pause, sound, performance preset, defeat OK');
  await press('r');await state('play');
  await page.waitForFunction(()=>document.getElementById('hp').style.transform==='scaleX(1)');
  assert.match(await page.innerText('#goal'),/강공격/);
  await press('p');await page.click('#restart');await state('ready');
  await page.click('#expert');assert.equal(await page.getAttribute('#expert','aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  console.log('Retry, health reset, normal difficulty OK');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
