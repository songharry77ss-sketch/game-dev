import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const browser=await chromium.launch({channel:'chrome',timeout:120000,args:['--mute-audio']})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1366,height:850}})
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>{if(!r.url().includes('.mp4'))errors.push(r.url())})
  await page.goto(pathToFileURL('게임 개발실.html').href)
  const movie=page.locator('video')
  await movie.evaluate(el=>el.muted=true)
  for(const i of [0,1,2]){
    await page.locator('nav button').nth(i).click()
    await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
    const links=await page.locator('article a').evaluateAll(list=>list.map(el=>el.href))
    assert.equal(links.length,3)
    for(const link of links)assert.ok(existsSync(new URL(link)),link)
    await page.screenshot({path:'tools/room-'+i+'.jpg',quality:92})
    await page.click('#watch')
    await page.waitForFunction(()=>document.querySelector('video').currentTime>0.15)
    console.log(await page.innerText('h1'),await movie.evaluate(el=>[el.videoWidth,el.videoHeight,el.duration]))
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog',{state:'hidden'})
    if(process.argv.includes('--play')){
      const [game]=await Promise.all([page.context().waitForEvent('page',{timeout:110000}),page.click('#play')])
      game.setDefaultTimeout(110000)
      game.on('pageerror',e=>errors.push(e.message))
      const press=k=>game.keyboard.press(k)
      if(i===0){
        await game.waitForSelector('#loader',{state:'hidden'})
        await press('r')
        await game.keyboard.down('w')
        await game.waitForSelector('#talk')
        await game.keyboard.up('w')
        await press('e')
        await game.waitForSelector('#dialogue')
        assert.equal(await game.innerText('#found'),'1 / 5')
        console.log('강남 대화',await game.innerText('#dialogue'))
      }else if(i===1){
        const act=s=>game.locator('[data-act="'+s+'"]').first().click()
        await act('pause')
        await act('people')
        await act('person:1')
        await act('daily:1')
        await act('mood:1:low')
        const mood=await game.evaluate(()=>JSON.parse(localStorage.getItem('aether.island.v2')).w.people[0].mood)
        assert.equal(mood,'low')
        console.log('에테르 주민 상태 저장',mood)
      }else{
        const mode=state=>game.waitForSelector('body[data-mode="'+state+'"]')
        await mode('ready')
        await game.click('#enter')
        await mode('play')
        await game.keyboard.down('w')
        await game.waitForTimeout(560)
        await game.keyboard.up('w')
        await game.keyboard.down('l')
        await game.waitForTimeout(275)
        await game.keyboard.up('l')
        await press('q')
        await game.waitForTimeout(200)
        await press('p')
        await mode('pause')
        await game.click('#continue')
        await mode('play')
        console.log('이타카 이동, 방어, 강공격, 일시정지와 재개')
      }
      await game.waitForTimeout(210)
      await game.screenshot({path:'tools/room-play-'+i+'.jpg',quality:94})
      await game.close()
    }
  }
  for(const width of [320,390,820]){
    await page.setViewportSize({width,height:844})
    for(const i of [2,1,0]){
      await page.locator('nav button').nth(i).click()
      await page.evaluate(()=>document.getElementById('hero').decode())
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    }
    if(width===390)await page.screenshot({path:'tools/room-phone.jpg',quality:94})
  }
  assert.deepEqual(errors,[])
  console.log('PASS 3 games, 9 links, 3 videos, offline layouts')
}finally{await browser.close()}
