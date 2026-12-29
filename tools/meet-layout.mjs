// Static HUD check. No development server, game script, WebGL or screenshots.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const project = path => new URL('../'+path,import.meta.url)
const files = new Map([['/g.svg',project('public/g.svg')]])
const css = readFileSync(project('src/style.css'),'utf8').replace(/@import '([^']+)';/g,(_,name)=>{
  const sheet = import.meta.resolve(name)
  return readFileSync(new URL(sheet),'utf8').replace(/url\(([^)]+)\)/g,(_,src)=>{
    const path = '/'+src.split('/').at(-1)
    files.set(path,new URL(src,sheet))
    return 'url('+path+')'
  })
})
const html = readFileSync(project('index.html'),'utf8')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace('</head>','<style>'+css+'</style></head>')

const phones = [[320,320],[320,480],[320,568],[360,640],[375,667],[390,844],[400,780],[412,915],
  [430,932],[470,820],[471,780],[474,320],[480,320],[512,384],[540,720],[560,320],[568,320],[600,360],
  [640,360],[641,521],[667,375],[740,360],[812,375],[844,320],[844,390],[932,430],[768,1024],[1024,768]]
const desktops = [[320,568],[390,844],[568,320],[640,480],[641,320],[641,700],[720,405],
  [800,600],[841,480],[960,540],[1024,768],[1280,720],[1440,900],[1920,1080]]
const states = ['first','invite','repeat','walking','relay','stopped']

async function mount() {
  const get = id=>document.getElementById(id)
  for(const id of ['loader','gauge','race'])get(id).hidden=true
  // Match the first successful game frame after the loader releases focus.
  get('hud').inert=false
  for(const id of ['waypoint','bearing','talk','together','dialogue'])get(id).hidden=false
  get('waypoint').querySelector('span').textContent='단소 연주자 만복 · 1234 m'
  get('movement').textContent='이동'
  get('brakeKey').textContent='SHIFT'
  get('brakeText').textContent='달리기'
  get('district').textContent='11번 출구'
  get('found').textContent='5 / 5'
  get('relayTimer').querySelector('b').textContent='3 / 5'
  get('relayTimer').querySelector('span').textContent='00:42.1'
  get('locals').querySelector('span').textContent='이번 플레이에만 기록'
  // Combine the longest name, action and speech, even across characters.
  get('talk').querySelector('strong').textContent=get('dialogue').querySelector('b').textContent='단소 연주자 만복'
  get('talkAction').textContent='처음부터 보기'
  get('together').querySelector('span').textContent='동행 마치기'
  get('walkGoal').textContent='산책 10/11 m'
  get('lineCount').textContent='4 / 4'
  get('dialogue').querySelector('span').textContent='복채는 됐어요. 대신 저기 단소 든 분한테 박수 한 번만 쳐 줘요. 아까부터 연습만 하시더라고.'
  get('notification').textContent='동행 시작 · 걸음을 맞춰 인도를 걸어 보세요.'
  await document.fonts.ready
  if([...document.fonts].some(face=>face.status==='error'))throw Error('HUD fonts failed to load')
}

function check(states) {
  const issues=new Set()
  const get=id=>document.getElementById(id)
  const box=el=>el.getBoundingClientRect()
  const name=el=>el.id||el.dataset.key||el.className||el.tagName
  const visible=el=>box(el).height>0
  function overlap(a,b){
    const x=box(a),y=box(b)
    if(x.left<y.right && x.right>y.left && x.top<y.bottom && x.bottom>y.top)
      issues.add(name(a)+' × '+name(b))
  }
  for(const mode of states){
    const speaking=mode==='invite'||mode==='repeat'||mode==='relay'
    const paired=mode==='repeat'||mode==='walking'||mode==='stopped'
    get('relayTimer').hidden=mode!=='relay'
    get('locals').hidden=get('touchF').hidden=mode==='relay'
    get('talk').hidden=mode==='walking'
    get('together').hidden=mode==='first'||mode==='relay'
    get('together').toggleAttribute('data-walking',paired)
    get('together').querySelector('span').textContent=paired?'동행 마치기':'같이 걷기'
    get('talkAction').textContent=speaking?(paired?'처음부터 보기':'다음 이야기'):'대화하기'
    get('lineCount').textContent=mode==='repeat'?'11 m 산책 · 수첩에 기록':'4 / 4'
    get('dialogue').hidden=!speaking
    get('notification').classList.toggle('active',mode==='walking')
    const controls=[...document.querySelectorAll('.brand,nav,#locals,#relayTimer,#waypoint,#mapPanel,.location,#tips,#onFoot button,#touch button,#notification.active')].filter(visible)
    const buttons=['talk','together'].map(get).filter(el=>!el.hidden)
    for(const el of controls){
      if(mode==='walking'&&el!==get('notification'))overlap(el,get('notification'))
      if(el!==get('mapPanel')&&!get('mapPanel').contains(el))overlap(el,get('mapPanel'))
    }
    if(!get('talk').hidden&&!visible(get('talkAction')))issues.add('missing action')
    for(const el of [...buttons,get('meet'),get('dialogue')].filter(el=>!el.hidden)){
      const rect=box(el)
      if(!rect.height||rect.left<0||rect.right>innerWidth||rect.top<0||rect.bottom>innerHeight)issues.add(name(el)+' clipped')
      if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)issues.add(name(el)+' overflow')
      if(el.id==='talk'||el.id==='together'){
        if(!el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))issues.add(name(el)+' blocked')
      }else for(const other of controls)overlap(el,other)
    }
    if(speaking)overlap(get('meet'),get('dialogue'))
    if(buttons.length===2)overlap(...buttons)
    if(innerWidth===390&&innerHeight===844&&box(get('meet')).top<.70*innerHeight)issues.add('feet covered')
  }
  return {issues:[...issues],top:Math.round(box(get('meet')).top)}
}

const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-webgl']})
let count=0
try {
  for(const [hasTouch,viewports] of [[true,phones],[false,desktops]]){
    const page=await browser.newPage({isMobile:hasTouch,hasTouch,offline:true})
    await page.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(files.has(path))return route.fulfill({path:fileURLToPath(files.get(path))})
      return route.abort()
    })
    await page.goto('http://layout.invalid/')
    await page.evaluate(mount)
    for(const [width,height] of viewports){
      await page.setViewportSize({width,height})
      const {issues,top}=await page.evaluate(check,states)
      if(issues.length||width===390||process.argv.includes('--verbose'))console.log(hasTouch?'touch':'mouse',width,height,top,issues.join(', '))
      if(issues.length)process.exitCode=1
      count++
    }
    await page.close()
  }
} finally {
  await browser.close()
}
console.log(process.exitCode?'FAIL':'PASS',count,'viewports ×',states.length,'meeting states')
