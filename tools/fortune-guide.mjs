// A story-sized walkthrough, using only the three recorded gameplay frames.
// The two clean frames use the same H toggle that's available to any player.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'

const low=process.argv.includes('--preview')
const root='tools/five-walks/offline'+(low?'':'-high')+'/'
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const proof=JSON.parse(readFileSync(root+'proof.json','utf8'))
assert.equal(hash('강남 드라이브.html'),proof.game)
assert.ok(proof.log.at(-1).turnSeen&&proof.log.at(-1).still)
for(const [name,sha] of Object.entries(proof.stills))assert.equal(hash(root+name+'.jpg'),sha)
const sheet=root+'guide.html'
const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><title>강남 시티 · 11번 출구에서 도사 찾기</title>
<link rel="stylesheet" href="../../../node_modules/@fontsource-variable/noto-sans-kr/index.css">
<style>
@font-face{font-family:Barlow;src:url(../../../node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2);font-weight:800;font-style:italic}
*{box-sizing:border-box;margin:0}
body{--ink:#101829;--gold:#ffda52;--mint:#81f3ee;--lav:#eddbff;background:var(--ink);width:1080px;color:white;font-family:"Noto Sans KR Variable",sans-serif;letter-spacing:-1.6px;-webkit-font-smoothing:antialiased}
header,footer{display:flex;align-items:center;justify-content:space-between;padding:0 58px}
header{height:123px;border-bottom:2px solid #ffffff36}
.brand{font:italic 800 58px/.92 Barlow;letter-spacing:-.4px}.brand b{color:var(--gold);font-weight:800}
.station{display:flex;align-items:center;gap:18px;font-size:31px;font-weight:750}
.station b{background:var(--gold);color:var(--ink);padding:0 14px 2px;font:italic 800 44px/1.25 Barlow;border-radius:6px}
section{position:relative;overflow:hidden}
img{display:block;width:100%;height:100%;object-fit:cover}
.hero{height:548px}
.hero figure{position:absolute;inset:0;overflow:hidden}
.hero img{position:absolute;left:0;top:-55px;width:129%;height:auto}
.hero:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#081225ed 0%,#0a1527a8 33%,transparent 72%),linear-gradient(transparent 70%,#081223d9)}
.hero div{position:absolute;z-index:1;left:58px;top:83px}
em{font-style:normal;color:var(--lav);font-weight:800;font-size:35px}
h1{font-size:91px;line-height:1.17;letter-spacing:-6.2px;font-weight:950;margin-top:19px}
h1 span{color:var(--gold)}
.route{display:flex;align-items:center;gap:26px;background:var(--lav);color:var(--ink);height:173px;padding:0 58px}
.num{font:italic 800 70px/.96 Barlow;letter-spacing:0}
h2{font-size:42px;line-height:1.28;font-weight:900;letter-spacing:-2px}
p{font-size:32px;font-weight:580;line-height:1.46;letter-spacing:-1.3px;margin-top:7px}
kbd{font:italic 800 34px/1 Barlow;display:inline-block;vertical-align:1px;color:var(--ink);padding:3px 11px 6px;border:2px solid currentColor;border-radius:7px}
.find{height:332px;display:grid;grid-template-columns:463px auto;align-items:center;padding:0 58px;gap:42px}
.find figure{height:253px;border-radius:15px;position:relative;overflow:hidden}
.find img{position:absolute;width:257%;height:auto;top:-179px;left:-396px}
.find figure:after{content:'';position:absolute;width:65px;height:65px;left:214px;top:77px;border-radius:50%;border:3px dashed var(--mint);filter:drop-shadow(0 1px 3px #0f1b27)}
.find div{padding-bottom:8px}
.find h2{margin:12px 0 9px;color:var(--mint);font-size:39px}
.find .num{font-size:53px;color:var(--mint)}
.find kbd{color:var(--mint);font-size:30px}
.pair{height:446px}.pair img{object-position:50% 37%}
.end{height:190px;background:var(--gold)}
footer{height:108px;font-size:24px;font-weight:550;color:#c1d0e6;letter-spacing:-.4px}
</style>
<header><div class="brand">GANGNAM <b>CITY</b></div><div class="station"><b>11</b>강남역 11번 출구</div></header>
<section class="hero"><figure><img src="fortune-portrait.jpg"></figure><div><em>강남스퀘어에서</em><h1>오늘의 도사<span>를</span><br>찾아라<span>!</span></h1></div></section>
<section class="route"><span class="num">01</span><div><h2>11번 출구에서 출발</h2>
<p><kbd>R</kbd> 로 돌아와 <kbd>J</kbd> 를 누르고 ‘오늘의 도사’를 고르세요.</p></div></section>
<section class="find"><figure><img src="corner.jpg"></figure><div><span class="num">02</span><h2>하늘색 고리 따라가기</h2>
<p>화단 옆을 돌아 도사에게<br>다가가 <kbd>E</kbd> 로 인사하세요.</p></div></section>
<section class="pair"><img src="fortune-walk.jpg"></section>
<section class="route end"><span class="num">03</span><div><h2>광장 안쪽으로 나란히 11m</h2>
<p><kbd>Q</kbd> 로 함께 걸어요. <kbd>C</kbd> 를 누르면 두 얼굴이 보여요.</p></div></section>
<footer><span>PC 체험판 실제 화면 · 창작 인물</span><span>지도 © OpenStreetMap 기여자</span></footer></html>`
writeFileSync(sheet,html)
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1080,height:1920}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.goto(pathToFileURL(sheet).href)
  const problems=await page.evaluate(async width=>{
    await document.fonts.ready
    const problems=[]
    for(const el of document.images){
      await el.decode()
      if(el.naturalWidth!==width)problems.push(el.src)
    }
    if([...document.fonts].some(font=>font.status==='error'))problems.push('fonts')
    for(const el of document.querySelectorAll('section,footer,header,body')){
      if(el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight)problems.push(el.className)
    }
    for(const p of document.querySelectorAll('.route p'))if(p.offsetHeight>64)problems.push(p.textContent)
    if(document.body.offsetHeight!==1920)problems.push('height')
    return problems
  },low?1056:1920)
  assert.deepEqual([...errors,...problems],[])
  const file=root+'fortune-guide.jpg'
  await page.screenshot({path:file,quality:96})
  if(!low&&process.argv.includes('--copy')){
    const out='marketing/gangnam/fortune-guide.jpg'
    copyFileSync(file,out)
    writeFileSync(root+'guide.json',JSON.stringify({game:proof.game,stills:proof.stills,poster:hash(out)},null,2))
  }
  console.log('PASS 3 in-game frames, 1080 x 1920',file,proof.game.slice(0,12))
}finally{await browser.close()}
