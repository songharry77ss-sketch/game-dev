// Verify the ZIP itself on a fresh browser profile with the network disabled.
import {chromium} from 'playwright'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {checkGrainEdition,grainSeconds} from './grain-edition.mjs'

// --pages-only visits the publishing sources directly. No ZIP or game is opened.
const pagesOnly=process.argv.includes('--pages-only')
const root=pagesOnly?null:mkdtempSync(fileURLToPath(new URL('../studio/.test-package-',import.meta.url)))
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  execFileSync('python',['-X','utf8','tools/package-publish.py',pagesOnly?'--dry-run':'--check'],{stdio:'inherit'})
  if(root)execFileSync('python',['-X','utf8','-c',`
import sys
from pathlib import Path
from zipfile import ZipFile
root=Path(sys.argv[1]).resolve()
with ZipFile('에테르 섬 - 게시용.zip') as z:
    for item in z.infolist():
        target=(root/item.filename).resolve()
        if not target.is_relative_to(root) or target==root: raise ValueError(item.filename)
    z.extractall(root)
`,root])
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const context=await browser.newContext({offline:true,hasTouch:true,isMobile:true,viewport:{width:375,height:812}})
  const page=await context.newPage()
  page.setDefaultTimeout(20000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().split('/')[2])})
  const guide=root?pathToFileURL(join(root,'index.html')):new URL('../게시용 안내.html',import.meta.url)
  const home=()=>page.goto(guide.href)
  const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)
  await home()
  assert.ok(await fit())
  assert.match(await page.locator('body').innerText(),/영상 20편/)
  assert.equal(await page.getByText('세로 영상 15편',{exact:true}).count(),1)
  await page.getByRole('link',{name:'가온의 첫 기도 · 두 가지 대답',exact:true}).tap()
  await page.locator('#grant summary').waitFor()
  for(const [width,height] of [[320,568],[812,375],[1280,720]]){
    await page.setViewportSize({width,height})
    assert.ok(await fit())
    for(const id of ['grant','trial']){
      const box=page.locator('#'+id)
      if(!await box.evaluate(d=>d.open))await box.locator('summary').tap()
      assert.equal(await box.locator('img').count(),2)
      assert.ok(await fit())
      for(const [i,img] of (await box.locator('img').all()).entries()){
        await img.evaluate(n=>n.decode())
        assert.ok(await img.evaluate((n,i)=>n.alt.includes('가온')&&n.src===n.parentElement.href&&
          n.naturalWidth===(i?810:1080)&&n.naturalHeight===(i?1440:1350),i))
      }
    }
  }
  assert.ok(await page.evaluate(async()=>{
    const img=new Image()
    img.src=document.querySelector('a[href="question.png"]').href
    await img.decode()
    return img.naturalWidth===810&&img.naturalHeight===1440
  }))
  await page.setViewportSize({width:375,height:812})
  await home()
  for(const [id,title,name] of [
    ['rainFilm','단비','가람의 단비 · 18초 영상'],
    ['river','강변','강변 · 18초 영상'],
    ['ward','퇴원','단우가 제때 올까? · 18초 영상'],
  ]){
    const files=['.mp4','-cover.jpg','.srt','.txt'].map(suffix=>title+suffix)
    for(const file of files)assert.equal(await page.locator('a[href="publish02/'+file+'"]').count(),1)
    await page.getByRole('link',{name,exact:true}).tap()
    await page.waitForURL('**/publish02/index.html#'+id)
    const section=page.locator('#'+id)
    for(const file of files)assert.equal(await section.locator('a[href="'+file+'"]').count(),1)
    assert.ok(await fit())
    assert.ok(await section.locator('video').evaluate(async v=>{
      const img=new Image()
      img.src=v.poster
      await img.decode()
      v.muted=true
      await v.play()
      v.pause()
      await new Promise((done,fail)=>{v.onseeked=done;v.onerror=fail;v.currentTime=14})
      const r=v.getBoundingClientRect()
      return v.readyState>=2&&v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-18)<.02&&
        img.naturalWidth===1080&&img.naturalHeight===1920&&r.top>=0&&r.bottom<=innerHeight+1
    }),id+' poster, playback and 14-second seek')
    if(id==='rainFilm'){
      const rainVideo=section.locator('video')
      assert.equal(await rainVideo.getAttribute('src'),'단비.mp4')
      assert.equal(await rainVideo.getAttribute('poster'),'단비-cover.jpg')
      const path=fileURLToPath(await rainVideo.evaluate(v=>v.src))
      const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-of','json',path],{encoding:'utf8',windowsHide:true})).streams[0]
      assert.deepEqual([info.codec_name,info.width,info.height,info.avg_frame_rate,+info.nb_frames],['h264',1080,1920,'30/1',540])
      await section.locator('a[href="#rainAlbum"]').tap()
      await page.waitForURL('**/publish02/index.html#rainAlbum')
      await page.locator('#rainAlbum a[href="#rainFilm"]').tap()
      await page.waitForURL('**/publish02/index.html#rainFilm')
      assert.ok(await fit())
    }
    await home()
  }
  await page.getByRole('link',{name:'아린과 미르, 단우 · 병상 엽서 4장',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#wardCards')
  const wardCards=page.locator('#wardCards .prints img')
  assert.equal(await wardCards.count(),4)
  assert.ok(await fit())
  for(const [i,img] of (await wardCards.all()).entries()){
    await img.scrollIntoViewIfNeeded()
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate((n,word)=>n.naturalWidth===1080&&n.naturalHeight===1350&&
      n.alt.includes(word)&&n.src===n.parentElement.href,['물도','고마워','마음이 놓이네','아직 떨려'][i]))
  }
  await home()
  await page.getByRole('link',{name:'가람의 소원 · 단비 엽서 2장',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#rainAlbum')
  const rainCards=page.locator('#rainAlbum .prints img')
  assert.equal(await rainCards.count(),2)
  assert.ok(await fit())
  for(const [i,img] of (await rainCards.all()).entries()){
    await img.scrollIntoViewIfNeeded()
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate((n,word)=>n.naturalWidth===1080&&n.naturalHeight===1350&&
      n.alt.includes(word)&&n.src===n.parentElement.href,['비가 오면','때맞춰'][i]))
  }
  await home()
  const repairFiles=['나래.mp4','나래-cover.jpg','나래.txt','나래.srt']
  for(const file of repairFiles)assert.equal(await page.locator('a[href="publish02/'+file+'"]').count(),1)
  await page.getByRole('link',{name:'99%에서 멈춘 집 · 18초 영상',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#repair')
  for(const file of repairFiles)assert.equal(await page.locator('#repair a[href="'+file+'"]').count(),1)
  assert.ok(await fit())
  assert.ok(await page.locator('#repair video').evaluate(async v=>{
    const cover=new Image()
    cover.src=v.poster
    await cover.decode()
    v.muted=true
    await v.play()
    v.pause()
    await new Promise((done,fail)=>{
      v.onseeked=done
      v.onerror=fail
      v.currentTime=15.8
    })
    const rect=v.getBoundingClientRect()
    return cover.naturalWidth===1080&&cover.naturalHeight===1920&&
      v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-18)<.01&&v.readyState>=2&&
      rect.top>=0&&rect.bottom<=innerHeight+1
  }))
  await home()
  const sunFiles=['햇살.mp4','햇살-cover.jpg','햇살.txt','햇살.srt']
  for(const file of sunFiles)assert.equal(await page.locator('a[href="publish02/'+file+'"]').count(),1)
  await page.getByRole('link',{name:'햇살을 내릴까? · 12초 영상',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#sun')
  for(const file of sunFiles)assert.equal(await page.locator('#sun a[href="'+file+'"]').count(),1)
  assert.ok(await fit())
  assert.ok(await page.locator('#sun video').evaluate(async v=>{
    const cover=new Image()
    cover.src=v.poster
    await cover.decode()
    v.muted=true
    await v.play()
    v.pause()
    await new Promise((done,fail)=>{
      v.onseeked=done
      v.onerror=fail
      v.currentTime=10
    })
    return cover.naturalWidth===1080&&cover.naturalHeight===1920&&
      v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-12)<.01&&v.readyState>=2
  }))
  await home()
  const shelterFiles=['첫집.mp4','첫집-cover.jpg','첫집.srt','첫집.txt']
  for(const name of shelterFiles)assert.equal(await page.locator('a[href="publish02/'+name+'"]').count(),1)
  await page.getByRole('link',{name:'미르의 첫 집',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#shelter')
  assert.ok(await fit())
  for(const name of shelterFiles)assert.equal(await page.locator('#shelter a[href="'+name+'"]').count(),1)
  const episode=page.locator('#shelter video')
  await episode.waitFor({state:'visible'})
  assert.ok(await episode.evaluate(async v=>{
    const cover=new Image()
    cover.src=v.poster
    await cover.decode()
    v.muted=true
    await v.play()
    v.pause()
    v.currentTime=12
    const bounds=v.getBoundingClientRect()
    return bounds.top>=0&&bounds.bottom<=innerHeight+1&&
      cover.naturalWidth===1080&&cover.naturalHeight===1920&&
      v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-14.4)<.01
  }))
  await page.waitForFunction(()=>{const v=document.querySelector('#shelter video');return v.readyState>=2&&v.currentTime>=12})
  await home()
  const grainFiles=['하늘.mp4','하늘-cover.jpg','하늘.srt','하늘.txt']
  for(const name of grainFiles)assert.equal(await page.locator('a[href="publish02/'+name+'"]').count(),1)
  assert.match(await page.locator('p:has(a[href="publish02/index.html#grain"])').innerText(),/파종과 수확을 따로 녹화.*22\.5초/)
  await page.getByRole('link',{name:'하늘의 밭',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#grain')
  assert.ok(await fit())
  for(const name of grainFiles)assert.equal(await page.locator('#grain a[href="'+name+'"]').count(),1)
  const grain=page.locator('#grain video')
  assert.equal(await grain.getAttribute('src'),'하늘.mp4')
  assert.equal(await grain.getAttribute('poster'),'하늘-cover.jpg')
  checkGrainEdition(fileURLToPath(await grain.evaluate(v=>v.src)))
  assert.match(await page.locator('#grain-note').innerText(),/파종과 수확을 따로 녹화/)
  assert.ok(await grain.evaluate(async (v,seconds)=>{
    const cover=new Image()
    cover.src=v.poster
    await cover.decode()
    v.muted=true
    await v.play()
    v.pause()
    return cover.naturalWidth===1080&&cover.naturalHeight===1920&&
      v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-seconds)<.01
  },grainSeconds))
  await home()
  await page.getByRole('link',{name:'미르와 단우 · 한마디 엽서 4장',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#quotes')
  assert.ok(await fit())
  const quotes=page.locator('#quotes .prints img')
  assert.equal(await quotes.count(),4)
  await page.waitForFunction(()=>{
    const card=document.querySelector('#quotes .prints a').getBoundingClientRect()
    return card.top>=0&&card.bottom<=innerHeight+1
  })
  for(const img of await quotes.all()){
    await img.scrollIntoViewIfNeeded()
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate(n=>n.naturalWidth===1080&&n.naturalHeight===1350&&
      n.alt.length>10&&n.src===n.parentElement.href))
  }
  await home()
  assert.equal(await page.locator('a[href="publish02/가온-사진/게시문.txt"]').count(),1)
  assert.equal(await page.locator('a[href="publish02/나래-사진/게시문.txt"]').count(),1)
  await page.getByRole('link',{name:'이안과 나래 · 후속 사진 6장',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#narae')
  const repair=page.locator('#narae a[download] img')
  assert.equal(await repair.count(),6)
  for(const [i,photo] of (await repair.all()).entries()){
    await photo.scrollIntoViewIfNeeded()
    assert.ok((await photo.getAttribute('src')).startsWith('나래-사진/'+(i+1)+'-'))
    await photo.evaluate(n=>n.decode())
    assert.ok(await photo.evaluate(n=>n.naturalWidth===1080&&n.naturalHeight===1920&&n.alt&&n.src===n.parentElement.href))
  }
  assert.ok(await fit())
  await home()
  await page.getByRole('link',{name:'가온의 첫 수확 · 세로 사진 6장',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#gaon')
  assert.ok(await fit())
  assert.equal(await page.locator('#gaon a[href="가온-사진/게시문.txt"]').count(),1)
  const harvest=page.locator('#gaon a[download] img')
  assert.equal(await harvest.count(),6)
  for(const [i,img] of (await harvest.all()).entries()){
    await img.scrollIntoViewIfNeeded()
    assert.ok((await img.getAttribute('src')).startsWith('가온-사진/'+(i+1)+'-'))
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate(n=>n.naturalWidth===1080&&n.naturalHeight===1920&&!!n.alt&&n.src===n.parentElement.href))
  }
  assert.ok(await fit())
  await home()
  await page.getByRole('link',{name:'지유의 아빠 맞히기',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#quiz')
  const quiz=page.locator('#quiz video')
  assert.ok(await fit())
  assert.equal(await quiz.getAttribute('src'),'지유의 아빠.mp4')
  assert.equal(await quiz.getAttribute('poster'),'지유의 아빠-cover.jpg')
  assert.equal(await page.locator('#quiz a[href="지유의 아빠.txt"]').count(),1)
  assert.equal(await page.locator('#quiz a[href="두번째기도/index.html"]').count(),1)
  assert.equal(await page.locator('#quiz a[href="../에테르 섬.html#ian"]').count(),1)
  assert.ok(await quiz.evaluate(async v=>{
    const cover=new Image()
    cover.src=v.poster
    await cover.decode()
    v.muted=true
    await v.play()
    v.pause()
    return cover.naturalWidth===1080&&cover.naturalHeight===1920&&
      v.videoWidth===1080&&v.videoHeight===1920&&Math.abs(v.duration-16)<.1
  }))
  // These photos are loaded on demand. A static link check cannot see both branches.
  await home()
  await page.getByRole('link',{name:'이안의 두 번째 기도',exact:true}).tap()
  await page.locator('#opening').waitFor({state:'visible'})
  const shots=new Set()
  const readShot=async img=>{
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate(n=>n.naturalWidth===1080&&n.naturalHeight===1920&&!!n.alt))
    shots.add(await img.getAttribute('src'))
  }
  await readShot(page.locator('#opening img'))
  for(const [width,height,key] of [[320,568,'stall'],[568,320,'rescue'],[1366,768,'stall']]){
    await page.setViewportSize({width,height})
    assert.ok(await fit())
    await page.locator('[data-choice="'+key+'"]').tap()
    assert.equal(await page.locator('#page img').getAttribute('src'),key+'/04-result.png')
    await page.locator('#compare').tap()
    for(const time of [126,130,132]){
      await page.locator('[data-time="'+time+'"]').tap()
      const pair=page.locator('#page img')
      assert.equal(await pair.count(),2)
      for(const photo of await pair.all())await readShot(photo)
      assert.ok(await fit())
      if(time===132)assert.match(await page.locator('#page').innerText(),/지유야, 집을 넓히길 잘했어/)
    }
    await page.locator('#prayer').tap()
    await readShot(page.locator('#large'))
    assert.equal(await page.locator('#original').getAttribute('href'),'rescue/02-prayer.png')
    await page.locator('#close').tap()
    await page.locator('#reset').tap()
  }
  assert.equal(shots.size,8)
  await page.setViewportSize({width:375,height:812})
  await home()
  await page.getByRole('link',{name:'이안의 기도',exact:true}).tap()
  await page.waitForURL('**/publish02/index.html#ian')
  const ian=page.locator('#ian video')
  await ian.waitFor()
  assert.ok(await fit())
  assert.equal(await ian.getAttribute('poster'),'이안-cover.jpg')
  assert.equal(await page.locator('#ian a[href="이안.txt"]').count(),1)
  assert.equal(await page.locator('#ian a[href="../에테르 섬.html#ian"]').count(),1)
  const cards=page.locator('#ian-cards')
  await cards.locator('summary').tap()
  const prints=cards.locator('a[download] img')
  assert.equal(await prints.count(),4)
  for(const img of await prints.all()){
    await img.scrollIntoViewIfNeeded()
    await img.evaluate(n=>n.decode())
    assert.ok(await img.evaluate(n=>n.naturalWidth===1080&&n.naturalHeight===1350&&!!n.alt))
  }
  assert.ok(await fit())
  await cards.locator('summary').tap()
  assert.ok(await ian.evaluate(async v=>{
    v.muted=true
    await v.play()
    v.pause()
    return v.videoWidth/v.videoHeight===9/16&&Math.abs(v.duration-34)<0.5
  }))
  await home()
  const answer=page.getByRole('link',{name:'이안의 기도 직접 답하기',exact:true})
  assert.equal(await answer.getAttribute('href'),'에테르 섬.html#ian')
  if(!pagesOnly){
    await answer.tap()
    await page.waitForURL(url=>url.hash==='#ian'&&decodeURIComponent(url.pathname).endsWith('/에테르 섬.html'),{timeout:65000})
    const grant=page.locator('#roads[open] [data-ian="grant"]')
    await grant.waitFor({state:'visible',timeout:65000})
    assert.ok(await grant.isEnabled())
    for(const id of ['trial','two','birth'])await page.locator('#roads[open] [data-ian="'+id+'"]').tap()
    const question=page.locator('#roads[open][data-scene="ian-guess"]')
    assert.equal(await question.locator('[data-ian="hint"]').getAttribute('aria-expanded'),'false')
    assert.deepEqual(await question.locator('.roadActions b').allTextContents(),['이안','라온'])
    await page.locator('#roads[open] [data-road="leave"]:visible').first().tap()
    await page.locator('#roads').waitFor({state:'hidden'})
    await home()
  }
  await page.getByText('장편과 챕터').tap()
  await page.waitForURL('**/publish02/index.html#generations')
  await page.locator('#long-film').waitFor()
  assert.equal(await page.locator('#generations a[download][href="두세대.srt"]').count(),1)
  assert.equal(await page.locator('video').count(),16)
  await page.locator('#long-film').evaluate(v=>{v.muted=true})
  await page.locator('[data-second="164"]').tap()
  await page.waitForFunction(()=>{const v=document.getElementById('long-film');return !v.paused&&v.readyState>=2&&v.currentTime>=164&&v.currentTime<174})
  assert.ok(await fit())
  await home()
  await page.getByText('장편과 세로 영상 3편').tap()
  await page.waitForURL('**/publish/index.html')
  await page.locator('video').first().waitFor({state:'attached'})
  assert.equal(await page.locator('video').count(),4)
  assert.ok(await fit())
  if(!pagesOnly){
    await home()
    await page.getByText('은우의 갈림길 체험하기').tap()
    await page.locator('#roads[open] [data-road="watch"]').waitFor()
    await page.locator('#roads [data-road="leave"]').first().tap()
    await page.locator('[data-act="pause"]').first().tap()
    await page.locator('[data-act="settings"]').first().tap()
    await page.locator('#worldName').fill('묶음 확인')
    await page.locator('#worldName').blur()
    await home()
    await page.getByRole('link',{name:'미르의 운명 고르기',exact:true}).tap()
    await page.locator('#roads[open] [data-mir=skip]').first().tap()
    await page.locator('[data-mir=care]').tap()
    await page.locator('[data-mir=skip]').tap()
    await page.locator('[data-mir=next]').tap()
    await page.waitForSelector('[data-scene=mir-pair]')
    await page.locator('[data-mir=next]').tap()
    await page.waitForSelector('[data-scene=mir-end]')
    assert.match(await page.locator('#roads').innerText(),/다솜/)
    await page.locator('#roads [data-road=leave]').first().tap()
    await home()
    await page.getByText('섬에서 시작하기').tap()
    await page.waitForURL(url=>!url.hash&&decodeURIComponent(url.pathname).endsWith('에테르 섬.html'))
    await page.locator('[data-act="settings"]').first().tap()
    assert.equal(await page.locator('#worldName').inputValue(),'묶음 확인')
  }
  assert.deepEqual(errors,[])
  console.log(pagesOnly?'Offline source pages passed without ZIP or game launch.':'Extracted offline ZIP, three stories and mobile save recovery passed.',
    '20 videos, Gaon’s two prayer outcomes and five pictures, rain playback and two rain cards, river and ward visit and four ward cards, Mir epilogue, Haneul, Ian, quiz, sun and repair playback, four quotes, four Ian cards, six Gaon photos, six Narae photos, eight timber story photos and chapter seek.')
} finally {
  await browser?.close()
  if(root)rmSync(root,{recursive:true,force:true,maxRetries:3})
}
