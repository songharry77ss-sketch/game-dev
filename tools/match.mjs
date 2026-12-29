// Print five shareable cards with the journal's actual in-game portraits.
// The companion picker is one self-contained file with no network or storage.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const root='marketing/gangnam/',out=root+'11m.html',dir='tools/match/'
const text=file=>readFileSync(file,'utf8')
const image=file=>'data:image/jpeg;base64,'+readFileSync(file).toString('base64')
const type='@font-face{font-family:Barlow;font-style:italic;font-weight:800;src:url(data:font/woff2;base64,'+
  readFileSync('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2').toString('base64')+') format("woff2")}'
const people=[
  ['manbok','단소 연주자 만복','#ff9e49','어이, 잠깐! 거기 누구십니까! 아까부터 자꾸 눈이 마주치잖아요!','긴장한 사람에게 먼저 미소 짓는 당신. 만복의 첫 관객이 되어 주세요.'],
  ['fortune','오늘의 도사','#dbaaff','세 장 중에 한 장을 마음으로 고르세요. 골랐죠? 제가 먼저 맞혀 볼게요.','별일 아닌 우연도 그냥 지나치지 않는 당신. 도사와 카드 한 장을 골라 보세요.'],
  ['streamer','골목 라이버','#bbdf80','와, 방금 시청자 두 배 됐어! 어머니가 태블릿까지 켜셨네.','평범한 골목에서도 웃을 거리를 찾는 당신. 라이버의 방송을 구경해 보세요.'],
  ['yeoul','래퍼 여울','#60ded0','잠깐, 발소리 좀 내 봐요. 저 횡단보도 신호음이랑 박자가 딱 맞네.','도시의 소리에 귀가 먼저 가는 당신. 여울의 첫 공연에 발소리를 보태 주세요.'],
  ['danbi','캐스터 단비','#ff90ae','오늘 중계의 승부처는 저 벤치예요. 한 자리 남았습니다. 앉을 수 있을까요?','작은 승부도 끝까지 지켜보는 당신. 단비와 함께 강남스퀘어 한 바퀴 어때요?']
].map(([key,name,color,quote,tip])=>({key,name,color,quote,tip}))
mkdirSync(dir,{recursive:true})
mkdirSync(root+'cards',{recursive:true})
const lines=text('src/encounters.js')
const errors=[]
const browser=await chromium.launch({channel:'chrome',timeout:120000})
try{
  const page=await browser.newPage({viewport:{width:1080,height:1920},offline:true})
  page.on('pageerror',e=>errors.push(e.message.slice(0,350)))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
  for(const [i,who] of people.entries()){
    const start=lines.indexOf("id:'"+who.key+"', name:'"+who.name+"'")
    assert.ok(start>0&&lines.slice(start,start+500).includes(who.quote),'Check the dialogue for '+who.key)
    const card=root+'cards/'+who.key+'.jpg'
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>
      ${type}
      *{box-sizing:border-box}body{margin:0;width:1080px;height:1920px;background:#101b30;color:#f7f9ff;--accent:${who.color};font:700 38px "Malgun Gothic",sans-serif}
      header,footer,.detail,nav{display:flex;align-items:center;justify-content:space-between}
      header{padding:0 76px;height:202px}header b{font:italic 800 65px/1 Barlow;letter-spacing:-1px}i{color:#ffd139}
      header span{font-size:31px;letter-spacing:2px}
      main{position:relative;overflow:hidden;border-radius:36px;margin:0 66px;background:#f7f6ef;color:#101b30}
      section{margin:43px 43px 0;position:relative}
      img{display:block;width:100%;aspect-ratio:1;border-radius:10px}
      .number{position:absolute;bottom:-2px;left:-1px;background:var(--accent);padding:19px 31px 20px 26px;border-radius:0 18px 0 8px;display:flex;align-items:center;gap:17px;letter-spacing:-2px;font-size:35px}
      .number b{font:italic 800 48px/1 Barlow;letter-spacing:0}
      .detail{padding:39px 51px 0;gap:26px;font-size:32px;letter-spacing:-1.5px}
      .detail small{font:italic 800 39px Barlow;letter-spacing:1px}
      h1{margin:10px 50px 0;font-size:90px;line-height:1.3;font-weight:900;letter-spacing:-6px}
      p{margin:19px 51px 38px;height:171px;font-size:38px;font-weight:600;line-height:1.5;letter-spacing:-1.5px;word-break:keep-all;text-wrap:pretty;color:#303c55}
      nav{height:142px;background:var(--accent);padding:0 54px;border-top:4px dashed #101b30;font-size:42px;letter-spacing:-2px;position:relative}
      nav:before,nav:after{content:'';position:absolute;top:-31px;border-radius:50%;background:#101b30;width:56px;height:56px}
      nav:before{left:-28px}nav:after{right:-28px}nav span{font:italic 800 56px/1 Barlow;letter-spacing:0}
      footer{padding:40px 72px 0;color:#bbcbde;font-size:25px;font-weight:500}
    </style><header><b>GANGNAM <i>CITY</i></b><span>11m 산책 친구 찾기</span></header>
    <main><section><img src="${image('src/journal/'+i+'.jpg')}"><div class="number"><b>11</b>강남역</div></section>
    <div class="detail">오늘 나의 산책 친구<small>0${i+1} / 05</small></div>
    <h1>${who.name}</h1><p>“${who.quote}”</p>
    <nav>너는 누구랑 걸을래?<span>11 m →</span></nav></main>
    <footer><span>게임 화면 · 창작 인물</span><span>지도 © OpenStreetMap 기여자</span></footer></html>`)
    const fit=await page.evaluate(async()=>{
      await document.fonts.ready
      await document.images[0].decode()
      const p=document.querySelector('p'),h=document.querySelector('h1')
      return [p.scrollHeight<=p.clientHeight,h.clientHeight<125,document.querySelector('footer').getBoundingClientRect().bottom<1910]
    })
    assert.deepEqual(fit,[true,true,true],who.name+' '+fit)
    if(!process.argv.includes('--check'))await page.screenshot({path:card,quality:94})
    who.card=image(card)
  }
  const game=text('public/notices.txt')
  const html=text('tools/match-page.html').replace('@@type@@',type)
    .replace('@@street@@',image('public/arrival.jpg')).replace('@@people@@',JSON.stringify(people))
    .replace('</head>','<!--\n'+game.replaceAll('--','- -')+'\n-->\n</head>')
  if(!process.argv.includes('--check'))writeFileSync(out,html)
  assert.equal(text(out)===html,true,'Refresh 11m.html using node tools/match.mjs')
  await page.goto(pathToFileURL(out).href)
  const tally=await page.evaluate(()=>{
    const get=s=>document.querySelector(s),pick=i=>get('#choices').children[i].click()
    const counts={}
    for(let i=0;i<5;i++)for(let j=0;j<5;j++)for(let k=0;k<5;k++){
      pick(i);pick(j);pick(k)
      const name=get('#name').textContent
      counts[name]=(counts[name]||0)+1
      get('#again').click()
    }
    return counts
  })
  assert.deepEqual(tally,Object.fromEntries(people.map(w=>[w.name,25])))
  for(const [width,height] of [[320,568],[360,780],[390,844],[545,800],[768,1024],[816,680],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height})
    async function check(name){
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+name)
      if([320,390,1440].includes(width))await page.screenshot({path:dir+width+'-'+name+'.jpg',quality:90,fullPage:true})
    }
    const pick=i=>page.locator('#choices button').nth(i).click()
    await check('intro');await pick(4)
    await page.locator('#previous').click()
    assert.equal(await page.locator('#step').innerText(),'01 / 03')
    await pick(2);await pick(0);await check('final');await pick(2)
    await page.locator('#photo').evaluate(el=>el.decode())
    assert.equal(await page.locator('#name').innerText(),'래퍼 여울')
    await check('result')
    await page.locator('#again').click()
  }
  for(const [i,w] of people.entries()){
    await page.evaluate(id=>{
      for(const [,options] of questions)document.getElementById('choices').children[options.findIndex(a=>a[0]===id)].click()
    },i)
    assert.equal(await page.locator('#name').innerText(),w.name)
    const wait=page.waitForEvent('download')
    await page.locator('#save').click()
    const file=await wait
    assert.equal(file.suggestedFilename(),'gangnam-11m-'+w.key+'.jpg')
    assert.ok(readFileSync(await file.path()).equals(readFileSync(root+'cards/'+w.key+'.jpg')))
    await page.locator('#again').click()
  }
  assert.deepEqual(errors,[])
  console.log('PASS 125 routes, 8 sizes, back, retry, 5 offline JPGs, 0 network requests',tally)
}finally{await browser.close()}
