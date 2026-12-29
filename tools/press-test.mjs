import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {createReadStream,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'

async function digest(file){
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(file))hash.update(chunk)
  return hash.digest('hex')
}

// On file: the kit opens MP4s in the native video player to avoid embedding
// a second copy. Check the original download link over loopback as well.
async function checkVideoDownloads(browser,save){
  const files=['walk.mp4','stories.mp4']
  const markup=readFileSync('marketing/gangnam/index.html','utf8')
  const anchors=markup.match(/<a\b[^>]*href="(?:walk|stories)\.mp4"[^>]*>[\s\S]*?<\/a>/g)??[]
  for(const file of files)assert(anchors.some(a=>a.includes('href="'+file+'"')&&a.includes('download')),file)
  const server=createServer((req,res)=>{
    if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(anchors.join('\n'))
    const file=files.find(name=>req.url==='/'+name)
    if(file){
      res.writeHead(200,{'Content-Type':'video/mp4'})
      return createReadStream('marketing/gangnam/'+file).pipe(res)
    }
    res.writeHead(404).end()
  })
  const tab=await browser.newPage()
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    await tab.goto('http://127.0.0.1:'+server.address().port+'/')
    for(const file of files)await save('a[href="'+file+'"][download]','marketing/gangnam/'+file,tab)
  }finally{
    server.close()
    await tab.close()
  }
}

// The walk reel has fixed frame cuts. The stories edit produces the captions
// with the dialogue, so it can include pauses between exchanges.
function checkSubtitles(name,frames,marks){
  const raw=readFileSync('marketing/gangnam/'+name+'.ko.srt','utf8').trim()
  assert.doesNotMatch(raw,/\uFFFD/,name+' subtitle encoding')
  if(name==='stories')assert.match(raw,/[가-힣]/u,'Expected Korean subtitles')
  const cues=raw.split(/\r?\n(?:[ \t]*\r?\n)+/)
  const toMs=s=>{
    assert.match(s,/^\d\d:[0-5]\d:[0-5]\d,\d{3}$/)
    const [h,m,sec,ms]=s.split(/[:,]/).map(Number)
    return ((h*60+m)*60+sec)*1000+ms
  }
  if(marks)assert.equal(cues.length,marks.length-1)
  let previous=0
  for(const [i,cue] of cues.entries()){
    const [id,ts,...lines]=cue.split(/\r?\n/)
    assert.match(id,/^\d+$/)
    assert.equal(+id,i+1)
    assert.ok(lines.length&&lines.every(s=>s.trim()))
    const times=ts.split(' --> ').map(toMs)
    assert.equal(times.length,2)
    const [start,end]=times
    assert.ok(start>=previous&&start<end&&end<=Math.round(frames*1000/24),name+' caption '+id)
    if(marks)assert.deepEqual(times,marks.slice(i,i+2).map(n=>Math.round(n*1000/24)))
    previous=end
  }
  console.log(name,cues.length,'Korean subtitle cues')
}
checkSubtitles('walk',360,[0,66,89,157,220,280,317,360])
checkSubtitles('stories',1440)
for(const [name,width,height,frames] of [
  ['walk',1080,1920,360],['stories',1920,1080,1440],['studio',1920,1080,576],['leaves',1080,1920,288],
  ['exit11-short',1080,1920,367],['photo-reel',1080,1920,312],
  ['relay',1080,1920,922],['gangnam-city-trailer',1440,810,1039]
]){
  const {streams}=JSON.parse(execFileSync('ffprobe',[
    '-v','error','-show_entries','stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,duration,sample_rate',
    '-of','json','marketing/gangnam/'+name+'.mp4'
  ],{encoding:'utf8',windowsHide:true}))
  const withAudio=name==='gangnam-city-trailer'||name==='stories'
  assert.deepEqual(streams.map(s=>s.codec_type).sort(),withAudio?['audio','video']:['video'],name)
  const video=streams.find(s=>s.codec_type==='video')
  if(name==='stories'){
    assert.equal(video.codec_name,'h264')
    assert.equal(streams.find(s=>s.codec_type==='audio').codec_name,'aac')
  }
  assert.deepEqual([video.codec_type,video.width,video.height,video.r_frame_rate,
    Number(video.nb_frames)],['video',width,height,'24/1',frames],name)
  for(const s of streams){
    // Allow one final AAC packet of encoder padding on the story soundtrack.
    const tolerance=name==='stories'&&s.codec_type==='audio'?1024/Number(s.sample_rate)+.001:.001
    assert.ok(Math.abs(Number(s.duration)-frames/24)<tolerance,name+' '+s.codec_type+' duration')
  }
}
const browser=await chromium.launch({channel:'chrome',timeout:90000})
try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  await page.context().setOffline(true)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,160)))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,100))})
  await page.goto(pathToFileURL('marketing/gangnam/index.html').href)
  await page.waitForFunction(()=>Array.from(document.images).every(img=>img.naturalWidth>0))
  const thumbs=page.locator('.strip button')
  assert.equal(await thumbs.count(),6)
  assert.equal(await page.locator('#press-film-layout').count(),1)
  assert.equal(await page.getAttribute('#watch','href'),'#trailer')
  assert.equal(await page.locator('.movies .landscape').count(),3)
  assert.equal(await page.locator('.movies .portrait').count(),5)
  assert.deepEqual(await page.locator('.movies video').evaluateAll(els=>els.map(e=>e.id)),
    ['walk','stories','studio','trailer','leaves','photo-short','relay','short'])
  assert.equal(await page.innerText('#films .film-note b'),'가로 3편 · 세로 5편')
  assert.match(await page.innerText('#films .film-note'),/11번 출구에서 11m’는 동행 대사/)
  assert.match(await page.innerText('#films .film-note'),/여울과 같이 걷기’는 동행 정면 시점/)
  assert.match(await page.innerText('#films .film-note'),/11번 출구 사진관’은 산책 네 컷/)
  assert.match(await page.innerText('#films .film-note'),/나머지 다섯 편은 이전 빌드/)
  assert.equal(await page.innerText('#walk + figcaption strong'),'여울과 같이 걷기')
  assert.equal(await page.getAttribute('#walk','src'),'walk.mp4')
  assert.equal(await page.getAttribute('#walk','poster'),'walk-cover.jpg')
  assert.equal(await page.innerText('#walk + figcaption p:first-of-type'),'15초 · 1080 × 1920 · 24fps · 무음')
  assert.deepEqual(await page.locator('.walk-feature .walk-keys kbd').allTextContents(),['W','E','Q','C','N'])
  assert.deepEqual(await page.locator('.walk-feature .files a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['walk.mp4','walk-cover.jpg','text/walk.txt','walk.ko.srt'])
  assert.equal(await page.innerText('#stories + figcaption strong'),'11번 출구에서 11m')
  assert.equal(await page.getAttribute('#stories','src'),'stories.mp4')
  assert.equal(await page.getAttribute('#stories','poster'),'stories-cover.jpg')
  assert.equal(await page.innerText('#stories + figcaption p:first-of-type'),'60초 · 1920 × 1080 · 24fps · 게임 효과음')
  assert.deepEqual(await page.locator('.stories-feature .walk-keys kbd').allTextContents(),['E','Q','C','K'])
  assert.deepEqual(await page.locator('.stories-feature .files a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['stories.mp4','stories-cover.jpg','text/stories.txt','stories.ko.srt'])
  assert.equal(await page.innerText('#studio + figcaption strong'),'11번 출구 사진관')
  assert.equal(await page.getAttribute('#studio','src'),'studio.mp4')
  assert.equal(await page.getAttribute('#studio','poster'),'studio-cover.jpg')
  assert.equal(await page.innerText('#studio + figcaption p:first-of-type'),'24초 · 1920 × 1080 · 24fps · 무음')
  assert.equal(await page.locator('.movies').getByText('최신',{exact:true}).count(),1)
  assert.equal(await page.innerText('#stories + figcaption .movie-title span'),'최신')
  assert.equal(await page.innerText('#leaves + figcaption strong'),'발끝의 낙엽')
  assert.match(await page.innerText('#leaves + figcaption'),/11번 출구 산책 중 신발에 낙엽이 스치는 순간을 확대하고 느리게 돌려 봅니다\./)
  assert(await page.locator('.movies video').evaluateAll(movies=>movies.every(movie=>{
    const links=Array.from(movie.closest('figure').querySelectorAll('a'),el=>el.href)
    return movie.controls&&links.includes(movie.src)&&links.includes(movie.poster)
  })),'Each movie must include its own MP4 and poster links')
  const cached=await page.locator('#pressFiles').evaluate(el=>Object.keys(JSON.parse(el.textContent)))
  assert.equal(cached.filter(key=>key.endsWith('.txt')).length,18)
  assert.deepEqual(cached.filter(key=>key.endsWith('.srt')).sort(),['stories.ko.srt','walk.ko.srt'])
  for(const file of ['stories-cover.jpg','images/walk-yeoul.jpg','images/walk-manbok.jpg','text/stories.txt']){
    assert(cached.includes(file),'Missing offline file '+file)
  }
  assert(cached.includes('walk-cover.jpg')&&cached.includes('text/walk.txt'))
  assert(cached.includes('images/bus.jpg')&&cached.includes('images/companions.jpg')&&cached.includes('text/companions.txt'))
  assert(cached.includes('images/greetings.jpg')&&cached.includes('images/greetings-night.jpg')&&cached.includes('text/greeting.txt'))
  assert(cached.includes('studio-cover.jpg')&&cached.includes('text/studio.txt'))
  assert(cached.includes('leaves-cover.jpg')&&cached.includes('text/leaves.txt'))
  assert(cached.includes('fortune-guide.jpg')&&cached.includes('text/fortune.txt'))
  assert(!cached.some(key=>key.endsWith('.mp4')))
  const posts=page.locator('#posts details')
  assert.equal(await posts.count(),18)
  const fortune=posts.nth(17)
  assert.match(await fortune.locator('summary').textContent(),/18\s*커뮤니티·인스타그램 · 11번 출구에서 도사 찾기/)
  await fortune.locator('summary').click()
  assert.equal(await fortune.locator('.text-link[download]').getAttribute('href'),'text/fortune.txt')
  assert.equal(await fortune.locator('.fortune-guide[download]').getAttribute('href'),'fortune-guide.jpg')
  assert.deepEqual(await fortune.locator('.fortune-guide img').evaluate(i=>[i.getAttribute('src'),i.naturalWidth,i.naturalHeight]),
    ['fortune-guide.jpg',1080,1920])
  // Check the actual copy handler without overwriting the tester's clipboard.
  const copied=await fortune.locator('button.copy').evaluate(button=>{
    let content
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(text){content=text}}})
    try{button.click();return content}finally{delete navigator.clipboard}
  })
  assert.equal(copied,readFileSync('marketing/gangnam/text/fortune.txt','utf8').trim().replaceAll('\r\n','\n'))
  const match=posts.nth(16)
  assert.equal(await match.locator('.reel-link').getAttribute('href'),'11m.html')
  assert.equal(await match.locator('.text-link').getAttribute('href'),'text/match.txt')
  const stories=posts.nth(15)
  assert.match(await stories.locator('summary').textContent(),/16\s*유튜브 · 11번 출구에서 11m/)
  await page.locator('.stories-feature .story-jump').click()
  assert.equal(new URL(page.url()).hash,'#stories-post')
  assert(await stories.evaluate(d=>d.open))
  assert.equal(await stories.locator('.text-link').getAttribute('href'),'text/stories.txt')
  assert.equal(await stories.locator('.stories-link').getAttribute('href'),'#stories')
  assert.equal(await stories.locator('.stories-link img').getAttribute('src'),'stories-cover.jpg')
  assert(await stories.locator('.stories-link img').evaluate(i=>i.naturalWidth===1920&&i.naturalHeight===1080))
  assert.deepEqual(await stories.locator('.story-photos a[download]').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['images/walk-yeoul.jpg','images/walk-manbok.jpg'])
  const walk=posts.nth(14)
  assert.match(await walk.locator('summary').textContent(),/15\s*인스타그램 릴스 · 여울과 같이 걷기/)
  await walk.locator('summary').click()
  assert.equal(await walk.locator('.text-link').getAttribute('href'),'text/walk.txt')
  assert.equal(await walk.locator('.walk-link').getAttribute('href'),'#walk')
  assert.equal(await walk.locator('.walk-link img').getAttribute('src'),'walk-cover.jpg')
  assert(await walk.locator('.walk-link img').evaluate(i=>i.naturalWidth===1080&&i.naturalHeight===1920))
  const companions=posts.nth(13)
  assert.match(await companions.locator('summary').textContent(),/14\s*인스타그램 · 같이 걷기/)
  await companions.locator('summary').click()
  assert.deepEqual(await companions.locator('.companion-file').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['images/bus.jpg','images/companions.jpg','images/twilight.jpg'])
  const leaves=posts.nth(10),greetings=posts.nth(11),studio=posts.nth(12)
  assert.match(await greetings.locator('summary').textContent(),/12\s*인스타그램 스토리 · 여기 봐요!/)
  assert.match(await studio.locator('summary').textContent(),/13\s*유튜브 · 11번 출구 사진관/)
  await greetings.locator('summary').click()
  await studio.locator('summary').click()
  assert.equal(await greetings.locator('.text-link').getAttribute('href'),'text/greeting.txt')
  assert.deepEqual(await greetings.locator('.greeting-file').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
    ['images/greetings.jpg','images/greetings-night.jpg'])
  assert.equal(await studio.locator('.text-link').getAttribute('href'),'text/studio.txt')
  assert.equal(await studio.locator('.studio-link').getAttribute('href'),'#studio')
  assert.equal(await studio.locator('.studio-link img').getAttribute('src'),'studio-cover.jpg')
  assert(await studio.locator('.studio-link img').evaluate(i=>i.naturalWidth*9===i.naturalHeight*16))
  for(const width of [1440,1130,1129,1051,911,910,820,741,641,610,521,390,320,360]){
    await page.setViewportSize({width,height:850})
    await thumbs.nth(2).click()
    assert.equal(await page.innerText('#current'),'03')
    assert.equal(await page.getAttribute('#shot-file','href'),pathToFileURL('marketing/gangnam/images/danbi.jpg').href)
    assert.match(await page.innerText('#shot-title'),/단비/)
    await page.click('.picture')
    await page.waitForSelector('dialog[open]')
    await page.keyboard.press('ArrowRight')
    assert.match(await page.getAttribute('#full-file','href'),/after-dark\.jpg$/)
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[open]',{state:'hidden'})
    await thumbs.last().click()
    await page.click('#next-shot')
    assert.equal(await page.innerText('#current'),'01')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    assert(await fortune.locator('.fortune-guide img').evaluate(i=>{
      const r=i.getBoundingClientRect()
      return r.left>=0&&r.right<=innerWidth&&r.width>180&&Math.abs(r.height-r.width*16/9)<1
    }),'Portrait guide at '+width)
    assert(await page.evaluate(()=>[...document.querySelectorAll('summary .kicker')].every(e=>e.offsetHeight<=parseFloat(getComputedStyle(e).lineHeight)+1)),'Wrapped section number at '+width)
    assert(await page.evaluate(()=>[...document.querySelectorAll('.movies figure')].every(f=>f.scrollWidth<=f.clientWidth+1)),'Film captions exceed column at '+width)
    const layout=await page.evaluate(()=>{
      const grid=document.querySelector('.movies').clientWidth
      const wide=Array.from(document.querySelectorAll('.movies .landscape'),el=>el.getBoundingClientRect())
      const frames=Array.from(document.querySelectorAll('.movies .landscape video'),el=>el.getBoundingClientRect())
      const feature=document.querySelector('.movies .walk-feature').getBoundingClientRect()
      const cards=Array.from(document.querySelectorAll('.movies .portrait:not(.walk-feature)'),el=>el.getBoundingClientRect())
      const clips=Array.from(document.querySelectorAll('.movies .portrait video'),el=>el.getBoundingClientRect())
      const [day,night]=Array.from(document.querySelectorAll('.greeting-pair img'),el=>el.getBoundingClientRect())
      const [yeoul,manbok]=Array.from(document.querySelectorAll('.story-photos img'),el=>el.getBoundingClientRect())
      const rows=[feature,...wide,cards[0]]
      return {
        columns:cards.filter(r=>Math.abs(r.top-cards[0].top)<1).length,
        stacked:Math.abs(feature.width-grid)<1&&rows.slice(1).every((r,i)=>rows[i].bottom<r.top),
        landscape:wide.every(r=>Math.abs(r.width-grid)<1)&&
          frames.every(r=>r.width>=grid*.55&&Math.abs(r.width*9/16-r.height)<1),
        greetings:day.right<night.left&&Math.abs(day.top-night.top)<1&&Math.abs(day.width-night.width)<1&&
          [day,night].every(r=>r.width>110&&Math.abs(r.width*16/9-r.height)<1),
        storyPhotos:yeoul.width>180&&manbok.width>65&&Math.abs(yeoul.width*9/16-yeoul.height)<1&&
          Math.abs(manbok.width*1477/682-manbok.height)<1&&
          (innerWidth<=440?yeoul.bottom<manbok.top:yeoul.right<manbok.left&&Math.abs(yeoul.top-manbok.top)<1),
        fullFrame:clips.every(r=>r.width>190&&Math.abs(r.width*16/9-r.height)<1)
      }
    })
    assert.deepEqual(layout,{columns:width>=1130?4:width>640?2:1,stacked:true,landscape:true,
      greetings:true,storyPhotos:true,fullFrame:true},'Movies and paired photos at '+width)
    console.log(width,'gallery, full screen, keyboard, wrap and overflow OK')
  }
  for(const [width,height] of [[320,480],[390,844],[520,740],[521,740],[568,320]]){
    await page.setViewportSize({width,height})
    assert(await page.evaluate(()=>{
      const card=document.querySelector('.walk-feature')
      const frame=card.querySelector('video').getBoundingClientRect()
      const text=card.querySelector('figcaption').getBoundingClientRect()
      const links=Array.from(card.querySelectorAll('.files a'),a=>a.getBoundingClientRect())
      const fits=r=>r.left>=0&&r.right<=innerWidth&&r.width>0&&r.height>0
      return document.documentElement.scrollWidth===innerWidth&&Math.abs(frame.width*16/9-frame.height)<1&&
        [frame,text,...links].every(fits)&&links.every(r=>r.height>=44)&&
        (innerWidth>520 ? frame.right<text.left : frame.bottom<text.top)
    }),'Walk preview and downloads at '+width+'×'+height)
    assert(await page.evaluate(()=>{
      const card=document.querySelector('.stories-feature')
      const frame=card.querySelector('video').getBoundingClientRect()
      const links=Array.from(card.querySelectorAll('.files a'))
      return Math.abs(frame.width*9/16-frame.height)<1&&links.every(a=>{
        const r=a.getBoundingClientRect()
        return r.left>=0&&r.right<=innerWidth&&r.height>=44&&a.scrollWidth<=a.clientWidth+1
      })
    }),'Stories preview and downloads at '+width+'×'+height)
  }
  await page.setViewportSize({width:360,height:850})
  for(const entry of await page.locator('.post').all()){
    const file=await entry.evaluate(e=>e.parentNode.querySelector('a.text-link').getAttribute('href'))
    assert.equal(await entry.textContent(),readFileSync('marketing/gangnam/'+file,'utf8').trim().replaceAll('\r\n','\n'))
  }
  assert.equal(await page.locator('.post').count(),18)
  assert.match(await leaves.locator('summary').textContent(),/11\s*인스타그램 릴스 · 발끝의 낙엽/)
  assert.equal(await leaves.locator('.text-link').getAttribute('href'),'text/leaves.txt')
  assert.equal(await leaves.locator('.reel-link').getAttribute('href'),'#leaves')
  assert(await leaves.locator('.reel-link img').evaluate(i=>i.naturalWidth*16===i.naturalHeight*9))
  const imgs=page.locator('.finish-file img')
  assert.deepEqual(await imgs.evaluateAll(els=>els.map(i=>[i.naturalWidth,i.naturalHeight])),[
    [1920,1080],[1440,810],[1080,1920],[1920,1080],[1080,1920],[1080,1920],
    [1920,1080],[1920,1080],[1920,1080],[1920,1080],[682,1477]
  ])
  let downloads=0
  const save=async(selector,ref,tab=page)=>{
    const pending=tab.waitForEvent('download',{timeout:10000})
    await tab.locator(selector).first().click()
    const download=await pending
    assert.equal(await digest(await download.path()),await digest(ref),ref)
    assert.equal(download.suggestedFilename(),ref.split('/').at(-1))
    downloads++
  }
  await save('.finish-file','tools/race-route/challenge.jpg')
  await save('a.text-link','marketing/gangnam/text/time-attack.txt')
  await page.locator('details').filter({has:page.locator('.split-file')}).locator('summary').click()
  await save('.split-file','marketing/gangnam/images/time-split.jpg')
  await save('a[href="text/time-split.txt"]','marketing/gangnam/text/time-split.txt')
  await page.locator('details').filter({has:page.locator('.quote-file')}).locator('summary').click()
  for(const file of ['images/street-beat.jpg','images/first-show.jpg','text/yeoul.txt']){
    await save('a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  await save('a[href="images/greetings.jpg"]','marketing/gangnam/images/greetings.jpg')
  await save('a[href="images/greetings-night.jpg"]','marketing/gangnam/images/greetings-night.jpg')
  await save('a[href="text/greeting.txt"]','marketing/gangnam/text/greeting.txt')
  await save('a[href="text/studio.txt"]','marketing/gangnam/text/studio.txt')
  for(const file of ['images/bus.jpg','images/companions.jpg','images/twilight.jpg','text/companions.txt']){
    await save('a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  await save('#posts a[href="text/walk.txt"]','marketing/gangnam/text/walk.txt')
  await walk.locator('.walk-link').click()
  assert.equal(new URL(page.url()).hash,'#walk')
  await save('.walk-feature a[href="walk-cover.jpg"]','marketing/gangnam/walk-cover.jpg')
  await save('.walk-feature a[href="text/walk.txt"]','marketing/gangnam/text/walk.txt')
  await save('.walk-feature a[href="walk.ko.srt"]','marketing/gangnam/walk.ko.srt')
  for(const file of ['images/walk-yeoul.jpg','images/walk-manbok.jpg','text/stories.txt','earned-pass.jpg']){
    await save('#posts a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  await stories.locator('.stories-link').click()
  assert.equal(new URL(page.url()).hash,'#stories')
  for(const file of ['stories-cover.jpg','text/stories.txt','stories.ko.srt']){
    await save('.stories-feature a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  await studio.locator('.studio-link').click()
  assert.equal(new URL(page.url()).hash,'#studio')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
  await leaves.locator('summary').click()
  await save('a[href="text/leaves.txt"]','marketing/gangnam/text/leaves.txt')
  await leaves.locator('.reel-link').click()
  assert.equal(new URL(page.url()).hash,'#leaves')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
  await save('#shot-file','marketing/gangnam/images/sidewalk.jpg')
  await page.click('.picture')
  await page.keyboard.press('ArrowRight')
  await save('#full-file','marketing/gangnam/images/flute.jpg')
  await page.keyboard.press('Escape')
  await save('a[href="relay-cover.jpg"]','marketing/gangnam/relay-cover.jpg')
  await save('a[href="photo-cover.jpg"]','marketing/gangnam/photo-cover.jpg')
  await save('a[href="leaves-cover.jpg"]','marketing/gangnam/leaves-cover.jpg')
  await save('a[href="studio-cover.jpg"]','marketing/gangnam/studio-cover.jpg')
  await match.locator('summary').click()
  for(const file of ['text/match.txt',...['manbok','fortune','streamer','yeoul','danbi'].map(k=>'cards/'+k+'.jpg')]){
    await save('a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  for(const file of ['text/fortune.txt','fortune-guide.jpg']){
    await save('#posts a[href="'+file+'"]','marketing/gangnam/'+file)
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),await page.evaluate(()=>innerWidth))
  assert.equal(downloads,41)
  assert.equal(await page.locator('a[href$=".mp4"][target="_blank"][rel="noopener"]').count(),8)
  console.log('Verified',downloads,'offline downloads and eight MP4 links')
  assert.equal(await page.locator('video').count(),8)
  for(const movie of await page.locator('video').all()){
    const result=await movie.evaluate(async video=>{
      video.muted=true
      await video.play()
      await new Promise(r=>video.requestVideoFrameCallback(r))
      video.pause()
      return [video.videoWidth,video.videoHeight,video.duration]
    })
    assert(result.every(n=>n>0))
    if(await movie.getAttribute('id')==='photo-short')assert.deepEqual(result,[1080,1920,13])
    if(await movie.getAttribute('id')==='leaves')assert.deepEqual(result,[1080,1920,12])
    if(await movie.getAttribute('id')==='studio')assert.deepEqual(result,[1920,1080,24])
    if(await movie.getAttribute('id')==='walk')assert.deepEqual(result,[1080,1920,15])
    if(await movie.getAttribute('id')==='stories'){
      assert.deepEqual(result.slice(0,2),[1920,1080])
      assert(Math.abs(result[2]-60)<1/24,'Expected a 60-second stories edit')
    }
    console.log('decoded',...result)
  }
  assert.deepEqual(errors,[])
  await checkVideoDownloads(browser,save)
  assert.equal(downloads,43)
  console.log('Verified walk.mp4 and stories.mp4 downloads on loopback')
  console.log('PASS offline press kit')
}finally{await browser.close()}
