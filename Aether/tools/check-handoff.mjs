// Local-only final handoff. No persistent browser or public URL.
import {chromium} from 'playwright'
import QRCode from 'qrcode'
import {existsSync,readFileSync,createReadStream,statSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import assert from 'node:assert/strict'
import {networkInterfaces} from 'node:os'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'

const docs=['출시 점검.md','홍보 순서.md','README.md','배포 에셋.md','studio/README.md','기기를 바꿀 때.md','이어하기.md']
let links=0
for(const doc of docs){
  const text=readFileSync(doc,'utf8')
  for(const [,href] of text.matchAll(/\]\(([^)]+)\)/g)){
    if(/^https?:|^#/.test(href))continue
    const name=join(dirname(doc),decodeURIComponent(href.split('#')[0]))
    assert.ok(existsSync(name),name)
    links++
  }
}
const guide=readFileSync(docs[0],'utf8')
const release=readFileSync('dist/aether-sw.js','utf8').match(/^const releaseId="(\w+)"/)[1]
assert.ok(guide.includes(release),'Update the release number in the handoff guide')
const listed=[...guide.matchAll(/^([a-f0-9]{64})  (.+)$/gm)]
assert.deepEqual(listed.map(m=>m[2]),['에테르 섬.html','에테르 섬 - 웹 배포.zip','에테르 섬 - 게시용.zip','나래의 기도 - 엽서와 투표.zip'])
for(const [,expected,name] of listed){
  const hash=createHash('sha256')
  for await (const chunk of createReadStream(name))hash.update(chunk)
  assert.equal(hash.digest('hex'),expected,name)
  assert.ok(guide.includes(statSync(name).size.toLocaleString('en-US')+'바이트'),name)
}
console.log('Verified release, four hashes, lengths and local file targets:',release,links)
if(process.argv.includes('--files-only'))process.exit(0)

const port=Number(process.argv[2]||5275)
assert.ok(Number.isInteger(port)&&port>=5275&&port<=5295)
const base='http://127.0.0.1:'+port+'/'
const localIPs=Object.values(networkInterfaces()).flat().filter(row=>row.family==='IPv4'&&!row.internal).map(row=>row.address)
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const out='studio/turns/handoff/'
mkdirSync(out,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(18000)
  const res=await page.goto(base+'join')
  assert.equal(res.status(),200)
  const address=await page.locator('aside a').getAttribute('href')
  assert.ok(localIPs.includes(new URL(address).hostname))
  assert.equal(address,'http://'+new URL(address).hostname+':'+port+'/')
  const qr=await QRCode.toString(address,{type:'svg',margin:4,errorCorrectionLevel:'M',color:{dark:'#09152a'}})
  const paths=await page.locator('aside svg path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d')))
  assert.ok(paths.length>=2)
  assert.deepEqual(paths,[...qr.matchAll(/ d="([^"]+)"/g)].map(m=>m[1]))
  await page.screenshot({path:out+'join.png'})
  await page.locator('a.play').click()
  await page.locator('[data-act=pause]').first().click()
  assert.equal(await page.locator('meta[name=aether-release]').getAttribute('content'),release)
  const act=id=>page.locator('[data-act="'+id+'"]').first().click()
  await act('settings')
  await page.locator('#worldName').fill('마지막 불씨')
  await page.locator('#worldName').blur()
  await act('close')
  await act('speed:5')
  await page.waitForTimeout(1240)
  await act('pause')
  const saved=unpack(await readSlot(page))
  assert.equal(saved.prefs.name,'마지막 불씨')
  assert.ok(saved.w.time>0&&saved.prefs.paused)
  await page.reload()
  await page.locator('#n-people').waitFor()
  await act('settings')
  assert.equal(await page.locator('#worldName').inputValue(),'마지막 불씨')
  assert.deepEqual(unpack(await readSlot(page)).w,saved.w)
  assert.deepEqual(errors,[])
  console.log('QR matches local address. PC launch, fast-forward, pause and exact save reload passed.')
}finally{await browser.close()}
