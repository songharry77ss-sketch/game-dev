// Run from the Ithaca workspace. Exercise only file:// pages in the local press kit.
process.chdir(require('path').resolve(__dirname,'..'));
const {chromium}=require('playwright'),{pathToFileURL}=require('url'),{resolve}=require('path'),assert=require('assert').strict;
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:1240,height:780}});
  const errors=[];
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request '+r.url())});
  await page.route(/^https?:/,r=>r.abort());
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve('Press/index.html')).href,{timeout:90000});
  for(let [w,h] of [[1240,780],[390,830],[320,740]]){
   await page.setViewportSize({width:w,height:h});
   await page.evaluate(async()=>await Promise.all(Array.from(document.images,x=>x.decode())));
   assert.equal(await page.locator('figure img').count(),10);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert(await page.evaluate(()=>Array.from(document.querySelectorAll('figure img')).every(img=>img.naturalWidth===1920&&img.naturalHeight===1080)));
   await page.screenshot({path:resolve(process.env.TEMP,'ithaca-press-'+w+'.jpg'),quality:89});
   console.log('layout and images',w);
  }
  assert.equal(await page.locator('a[download][href]').count(),23);
  const toggle=page.locator('.loop button'),clip=page.locator('#counter-preview');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.match(await clip.getAttribute('src'),/Ithaca-07-Parry\.jpg$/);
  await toggle.click();
  await clip.evaluate(img=>img.decode());
  assert.deepEqual(await clip.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[640,360]);
  assert.equal(await clip.evaluate(img=>img.src),await page.locator('.loop a').evaluate(a=>a.href));
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await toggle.click();
  assert.match(await clip.getAttribute('src'),/Ithaca-07-Parry\.jpg$/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const downloads=new Set();
  for (const a of await page.locator('a[download][href]').all()) {
    const url=await a.evaluate(el=>el.href);
    downloads.add(url);
    const path=require('url').fileURLToPath(url);
    assert(require('fs').statSync(path).size>0,path);
  }
  assert.equal(await page.locator('a[download][href$=".srt"]').count(),2)
  for(let tag of ['ko','en']){
    let file=require('fs').readFileSync(resolve('Press','Ithaca-Voyage.'+tag+'.srt'),'utf8').replaceAll('\r','').trim().split('\n\n')
    assert(file.length>=10)
    file.forEach((item,k)=>{assert.equal(+item.split('\n')[0],k+1);assert(item.includes(' --> '))})
  }
  assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('.covers img'),img=>[img.naturalWidth,img.naturalHeight])),[[1920,1080],[1080,1350],[1080,1350],[1080,1350]])
  assert.equal(await page.locator('[data-src]').count(),6);
  for(let link of await page.locator('[data-src]').all()){
    await link.click();
    await page.waitForFunction(()=>document.querySelector('dialog[open] video')?.currentTime>.05);
    assert.equal(await page.locator('dialog a[download]').evaluate(a=>a.href),
                 await page.locator('dialog video').evaluate(v=>v.currentSrc));
    let data=await page.locator('video').evaluate(v=>[v.videoWidth,v.videoHeight,v.duration]);
    assert(data.every(e=>e>0)); console.log(data);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!document.querySelector('dialog').open&&document.querySelector('video').paused);
  }
  await page.locator('nav a[href="Copy.html"]').click()
  const entries=await page.locator('details').evaluateAll(rows=>rows.map(row=>({
    name:row.querySelector('summary').textContent,
    links:Array.from(row.querySelectorAll('aside a[download][href]'),a=>a.href),
    fields:Array.from(row.querySelectorAll('button[data-copy]'),button=>{
      const text=document.getElementById(button.dataset.copy)
      return text&&text.closest('section')===button.closest('section')&&text.textContent.trim().length>8 ? text.id : null
    })
  })))
  assert.equal(entries.length,14)
  assert.equal(await page.locator('[data-copy]').count(),26)
  for(const entry of entries){
    assert.equal(entry.links.length,1,'Expected one download for '+entry.name)
    assert(downloads.has(entry.links[0]),'Missing gallery asset for '+entry.name)
    assert(entry.fields.length>0,'Missing copy controls for '+entry.name)
  }
  assert.deepEqual(entries.flatMap(entry=>entry.fields),Array.from({length:26},(_,i)=>'f'+(i+1)))
  assert.equal(await page.locator('details').last().locator('a[href="Ithaca-Parry.gif"]').count(),1)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.setViewportSize({width:880,height:950})
  await page.screenshot({path:resolve(process.env.TEMP,'ithaca-press-copy.jpg'),quality:90})
  await page.locator('details').nth(5).locator('summary').click()
  await page.locator('details').nth(5).locator('section').last().waitFor()
  assert.equal(await page.locator('details').nth(5).locator('section').count(),2)
  for(let a of await page.locator('a').all())assert(require('fs').existsSync(require('url').fileURLToPath(await a.evaluate(el=>el.href))))
  console.log('Offline copy and download links verified')
  assert.equal(errors.length,0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
