import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {checkGrainEdition,grainSeconds} from './grain-edition.mjs'
// --pages-only stays in the offline viewer, without game launches or screenshots.
const pagesOnly=process.argv.includes('--pages-only')
const capture=!pagesOnly&&!process.argv.includes('--no-screenshots')
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
try {
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().split('/')[2])})
  await page.goto(new URL('../publish02/index.html',import.meta.url).href)
  const links=await page.evaluate(()=>[...document.querySelectorAll('a[href],video[src],img[src]')].flatMap(n=>[n.href||n.src,n.poster].filter(Boolean)))
  for(const url of links)assert.ok(existsSync(fileURLToPath(url)),url)
  const videos=await page.locator('video').count()
  assert.equal(videos,16)
  const rainFilm=page.locator('#rainFilm video')
  assert.equal(await rainFilm.getAttribute('src'),'단비.mp4')
  assert.equal(await rainFilm.getAttribute('poster'),'단비-cover.jpg')
  for(const asset of ['단비.mp4','단비-cover.jpg','단비.srt']){
    assert.equal(await page.locator('#rainFilm a[download][href="'+asset+'"]').count(),1)
  }
  assert.equal(await page.locator('#rainFilm a[href="단비.txt"]').count(),1)
  assert.match(await page.locator('#rain-film-note').innerText(),/실제 플레이.*느리게.*멈췄/)
  assert.equal(await page.locator('#rainFilm a[href="#rainAlbum"]').count(),1)
  assert.equal(await page.locator('#rainAlbum a[href="#rainFilm"]').count(),1)
  const rainSrt=readFileSync(new URL('../publish02/단비.srt',import.meta.url),'utf8')
  const cues=rainSrt.trim().split(/\r?\n(?:[ \t]*\r?\n)+/)
  assert.equal(cues.length,6,'단비 자막 구간 수')
  let lastEnd=0
  for(const [i,cue] of cues.entries()){
    const [index,range,...body]=cue.split(/\r?\n/)
    assert.equal(index.trim(),String(i+1))
    assert.match(range.trim(),/^00:00:\d\d,\d{3}\s+-->\s+00:00:\d\d,\d{3}$/)
    const [start,end]=range.trim().split(/\s+-->\s+/).map(s=>Number(s.slice(6).replace(',','')))
    assert.ok(lastEnd<=start&&start<end&&end<=18000,'단비 자막 시간 '+range)
    assert.ok(body.join('').trim(),'단비 자막 본문 '+index)
    lastEnd=end
  }
  const river=page.locator('#river video')
  assert.equal(await river.getAttribute('src'),'강변.mp4')
  assert.equal(await river.getAttribute('poster'),'강변-cover.jpg')
  for(const asset of ['강변.mp4','강변-cover.jpg','강변.srt'])assert.equal(await page.locator('#river a[download][href="'+asset+'"]').count(),1)
  assert.equal(await page.locator('#river a[href="강변.txt"]').count(),1)
  assert.match(await page.locator('#river article').innerText(),/시대와 연구 → 둘러보기 → 강가 보기 → 좌우 화살표/)
  const riverSrt=readFileSync(new URL('../publish02/강변.srt',import.meta.url),'utf8')
  assert.equal(riverSrt.match(/ --> /g)?.length,8)
  assert.equal(riverSrt.match(/시대 미리보기/g)?.length,7)
  assert.match(riverSrt,/00:00:12,000 --> 00:00:16,000\s+실제 플레이\s+·\s+뼈바늘 연구 완료/)
  const wardSrt=readFileSync(new URL('../publish02/퇴원.srt',import.meta.url),'utf8')
  assert.equal(wardSrt.match(/ --> /g)?.length,8)
  assert.match(wardSrt,/이제야 마음이 놓이네/)
  assert.match(wardSrt,/00:00:18,000/)
  const epilogue=page.locator('#epilogue')
  const shelter=epilogue.locator('video')
  assert.equal(await shelter.isVisible(),false)
  await epilogue.locator('summary').tap()
  assert.ok(await shelter.evaluate(async v=>{
    v.muted=true
    await v.play()
    return v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-14.4)<.01
  }))
  await epilogue.locator('summary').tap()
  await page.waitForFunction(()=>document.querySelector('#shelter video').paused)
  assert.equal(await shelter.isVisible(),false)
  const grain=page.locator('#grain video')
  assert.equal(await grain.getAttribute('src'),'하늘.mp4')
  assert.equal(await grain.getAttribute('poster'),'하늘-cover.jpg')
  for(const asset of ['하늘.mp4','하늘-cover.jpg','하늘.srt']){
    assert.equal(await page.locator('#grain a[download][href="'+asset+'"]').count(),1)
  }
  assert.equal(await page.locator('#grain a[href="하늘.txt"]').count(),1)
  assert.match(await page.locator('#grain-note').innerText(),/파종과 수확을 따로 녹화/)
  assert.match(await page.locator('header a[href="#grain"]').innerText(),/22\.5초/)
  assert.match(await page.locator('#grain small').innerText(),/22\.5초/)
  checkGrainEdition(fileURLToPath(await grain.evaluate(v=>v.src)))
  const quiz=page.locator('#quiz video')
  assert.equal(await quiz.getAttribute('src'),'지유의 아빠.mp4')
  assert.equal(await quiz.getAttribute('poster'),'지유의 아빠-cover.jpg')
  assert.equal(await page.locator('#quiz a[href="지유의 아빠.txt"]').count(),1)
  assert.equal(await page.locator('#quiz a[href="../에테르 섬.html#ian"]').count(),1)
  assert.match(await page.locator('#quiz article').innerText(),/시련을 내린다/)
  const ian=page.locator('#ian video')
  const answer=page.locator('#ian').getByRole('link',{name:'이안의 기도 직접 답하기',exact:true})
  assert.equal(await answer.getAttribute('href'),'../에테르 섬.html#ian')
  assert.equal(await ian.getAttribute('src'),'이안.mp4')
  assert.equal(await ian.getAttribute('poster'),'이안-cover.jpg')
  assert.equal(await page.locator('#ian a[href="이안.txt"]').count(),1)
  const gaon=page.locator('#gaon')
  assert.equal(await gaon.locator('a[href="가온-사진/게시문.txt"]').count(),1)
  const notes=readFileSync(new URL('../publish02/가온-사진/게시문.txt',import.meta.url),'utf8')
  const descriptions=[...notes.split('대체 텍스트').at(-1).matchAll(/^\d\. (.+)$/gm)].map(m=>m[1])
  assert.equal(descriptions.length,6)
  for(const [width,height] of [[320,568],[375,812],[568,320],[1280,812]]){
    await page.setViewportSize({width,height})
    await page.locator('header a[href="#rainFilm"]').tap()
    await page.waitForFunction(()=>location.hash==='#rainFilm')
    assert.ok(await rainFilm.evaluate(v=>{
      const title=document.getElementById('rain-film-title').getBoundingClientRect()
      const box=v.getBoundingClientRect()
      return title.top>=0&&title.bottom<=innerHeight+1&&box.left>=0&&box.right<=innerWidth+1&&box.top>=0&&box.bottom<=innerHeight+1
    }),width+'×'+height+' 가람의 단비')
    await page.locator('header a[href="#river"]').tap()
    await page.waitForFunction(()=>location.hash==='#river')
    for(const selector of ['#river video','#river-title','#ward video','#wardCards .prints a']){
      const bounds=await page.evaluate(selector=>{
        const n=document.querySelector(selector)
        if(!selector.startsWith('#river'))n.closest('section').scrollIntoView()
        const r=n.getBoundingClientRect()
        return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]
      },selector)
      const [left,top,right,bottom]=bounds
      assert.ok(left>=0&&top>=0&&right<=width+1&&bottom<=height+1,width+'×'+height+' '+selector+' '+bounds)
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await page.locator('header a[href="#grain"]').tap()
    await page.waitForFunction(()=>location.hash==='#grain')
    assert.ok(await grain.evaluate(v=>{
      const title=document.getElementById('grain-title').getBoundingClientRect()
      const box=v.getBoundingClientRect()
      return title.top>=0&&title.bottom<=innerHeight&&box.top>=0&&box.bottom<=innerHeight+1
    }))
    await page.locator('header a[href="#quiz"]').click()
    await page.waitForFunction(()=>{
      const r=document.getElementById('quiz-title').getBoundingClientRect()
      return location.hash==='#quiz'&&r.top>=0&&r.bottom<=innerHeight
    })
    await page.locator('header a[href="#ian"]').click()
    await page.waitForFunction(()=>{
      const r=document.getElementById('ian-title').getBoundingClientRect()
      return location.hash==='#ian'&&r.top>=0&&r.bottom<=innerHeight
    })
    assert.ok(await answer.isVisible())
    const cards=page.locator('#ian-cards')
    await cards.locator('summary').click()
    const prints=cards.locator('a[download] img')
    assert.equal(await prints.count(),4)
    for(const image of await prints.all()){
      await image.scrollIntoViewIfNeeded()
      assert.ok(await image.evaluate(async n=>{
        n.loading='eager'
        await n.decode()
        return n.naturalWidth===1080&&n.naturalHeight===1350&&!!n.alt&&n.src===n.parentElement.href
      }))
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    await cards.locator('summary').click()
    await page.locator('header a[href="#gaon"]').click()
    await page.waitForFunction(()=>location.hash==='#gaon'&&document.getElementById('gaon-title').getBoundingClientRect().bottom<=innerHeight)
    const shots=gaon.locator('a[download] img')
    assert.equal(await shots.count(),6)
    assert.ok(await gaon.locator('.photos').evaluate(n=>(n.scrollWidth>n.clientWidth)===(innerWidth<=655)))
    for(const [i,img] of (await shots.all()).entries()){
      await img.scrollIntoViewIfNeeded()
      assert.equal(await img.getAttribute('alt'),descriptions[i])
      assert.ok((await img.getAttribute('src')).startsWith('가온-사진/'+(i+1)+'-'))
      assert.ok(await img.evaluate(async n=>{
        await n.decode()
        return n.naturalWidth===1080&&n.naturalHeight===1920&&n.src===n.parentElement.href
      }))
    }
    await gaon.locator('#gaon-compare').check()
    const pair=gaon.locator('a[download] img:visible')
    assert.deepEqual(await pair.evaluateAll(list=>list.map(n=>n.alt)),[descriptions[1],descriptions[3]])
    assert.ok(await pair.evaluateAll(([a,b])=>a.getBoundingClientRect().top===b.getBoundingClientRect().top&&a.getBoundingClientRect().right<=b.getBoundingClientRect().left))
    await gaon.locator('#gaon-compare').uncheck()
    assert.equal(await pair.count(),6)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
    for(const which of ['이전','요람','걸음마']){
      await page.locator('[data-shot="'+which+'"]').click()
      await page.locator('.still img').evaluate(img=>img.decode())
      assert.ok((await page.locator('#saveShot').getAttribute('href')).includes(which))
    }
  }
  for(const [clip,seconds] of [[ian,34],[quiz,16],[grain,grainSeconds],[rainFilm,18],[river,18],[page.locator('#repair video'),18]]){
    await clip.scrollIntoViewIfNeeded()
    const details=await clip.evaluate(async video=>{
      const poster=new Image()
      poster.src=video.poster
      await poster.decode()
      video.muted=true
      await video.play()
      video.pause()
      return {width:video.videoWidth,height:video.videoHeight,duration:video.duration,ratio:poster.naturalWidth/poster.naturalHeight}
    })
    assert.equal(details.width/details.height,9/16)
    assert.equal(details.ratio,9/16)
    assert.ok(Math.abs(details.duration-seconds)<(clip===grain||clip===river||clip===rainFilm ? .01 : .5))
    if(clip===quiz||clip===grain||clip===river||clip===rainFilm)assert.deepEqual([details.width,details.height],[1080,1920])
  }
  await page.locator('a[href="#first-steps"]').click()
  const preview=page.locator('#first-steps video')
  await preview.scrollIntoViewIfNeeded()
  await page.waitForFunction(()=>document.querySelector('#first-steps video').poster.length>0)
  if(pagesOnly){
    assert.deepEqual(errors,[])
    console.log(videos,'stories,',links.length,'links/assets, rain, river and Haneul playback and SRT, Ian cards, Gaon photos and mobile viewer passed')
  }else{
    if(capture)await page.screenshot({path:'studio/observe/episode-4.png'})
    await page.locator('#eunwoo video').scrollIntoViewIfNeeded()
    if(capture)await page.screenshot({path:'studio/observe/episode-5.png'})
    await page.locator('#eunwoo a[href$="#eunwoo"]').click()
    await page.locator('#roads[open] [data-road="watch"]').waitFor({timeout:65000})
    await page.locator('#roads [data-road="leave"]').first().click()
    assert.ok(await page.locator('#roads').isHidden())
    await page.goto(new URL('../publish02/index.html#mir',import.meta.url).href)
    await page.locator('#mir video').scrollIntoViewIfNeeded()
    await page.locator('#mir video').evaluate(async video=>{
      video.muted=true
      await video.play()
      video.pause()
    })
    await page.locator('#mir a[href$="#mir"]').click()
    await page.waitForSelector('#roads[data-story=mir][open]',{timeout:65000})
    await page.locator('#roads [data-mir=skip]').first().click()
    await page.waitForSelector('#roads[data-scene=mir-choice]')
    await page.locator('#roads [data-road=leave]').first().click()
    assert.ok(await page.locator('#roads').isHidden())
    await page.goto(new URL('../publish02/index.html#ian',import.meta.url).href)
    await answer.click()
    await page.waitForURL(url=>url.hash==='#ian'&&decodeURIComponent(url.pathname).endsWith('/에테르 섬.html'),{timeout:65000})
    const grant=page.locator('#roads[open] [data-ian="grant"]')
    await grant.waitFor({state:'visible',timeout:65000})
    assert.ok(await grant.isEnabled())
    for(const id of ['trial','two','birth'])await page.locator('#roads[open] [data-ian="'+id+'"]').click()
    const question=page.locator('#roads[open][data-scene="ian-guess"]')
    assert.equal(await question.locator('[data-ian="hint"]').getAttribute('aria-expanded'),'false')
    assert.deepEqual(await question.locator('.roadActions b').allTextContents(),['이안','라온'])
    await page.locator('#roads[open] [data-road="leave"]:visible').first().click()
    await page.locator('#roads').waitFor({state:'hidden'})
    assert.deepEqual(errors,[])
    console.log(videos,'stories,',links.length,'links/assets, rain, river and Haneul motion playback and SRT, Ian prayer and quiz, Gaon photos, mobile and desktop comparisons passed')
  }
}finally{await browser.close()}
