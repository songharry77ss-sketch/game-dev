// Real-time measurements. Keep headless Edge on its default graphics path.
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../Troy-3D.html')).href);
  await page.locator('body[data-mode=ready]').waitFor({timeout:30000});
  await page.keyboard.press('Enter');
  await page.keyboard.press('F3');
  const gl=await page.evaluate(()=>{
   const g=document.getElementById('view').getContext('webgl2');
   const ext=g.getExtension('WEBGL_debug_renderer_info');
   return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
  });
  console.log(gl);
  for(let i=0;i<3;i++){
    if(i)await page.keyboard.press('F2');
    await page.waitForTimeout(3600);
    await page.keyboard.down('w');
    await page.waitForTimeout(655);
    await page.keyboard.up('w');
    await page.keyboard.down('l');
    const read=async()=>{console.log((await page.locator('#performance').textContent()).replace('\n',' / '))};
    await page.waitForTimeout(1400);
    await read();
    await page.keyboard.up('l');
    for(let j=0;j<16;j++){
      await page.keyboard.press(j%6===3?'q':'j');
      await page.waitForTimeout(216);
      if(j%5===4)await read();
    }
    if(i<2){
      await page.keyboard.press('p');
      await page.locator('#restart').click();
      await page.keyboard.press('Enter');
    }
  }
  if(errors.length)throw new Error(errors.join('\n'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
