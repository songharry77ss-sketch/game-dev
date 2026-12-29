import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { createServer as createProbe } from 'node:net'
import { networkInterfaces } from 'node:os'
import { extname } from 'node:path'
import QRCode from 'qrcode'

const dist = new URL('../dist/', import.meta.url)
if (!existsSync(new URL('index.html', dist))) {
  console.error('게임 파일을 찾을 수 없습니다. 먼저 프로젝트 폴더에서 npm run build를 실행해 주세요.')
  process.exit(1)
}

// Snapshot the game build. Request URLs only address exact keys in this map.
const types = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest':'application/manifest+json; charset=utf-8',
}))
const files = new Map()
function collect(directory, prefix) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const { name } = entry
    const url = new URL(encodeURIComponent(name), directory)
    if (entry.isDirectory() && prefix === '/' && name === 'assets') {
      collect(new URL('assets/', directory), '/assets/')
      continue
    }
    if (!entry.isFile() || name.startsWith('.')) continue
    const ext = extname(name)
    if (!types.has(ext) || (ext === '.txt' && name !== 'Galmuri-LICENSE.txt')) continue
    files.set(prefix + name, { type: types.get(ext), data: readFileSync(url) })
  }
}
collect(dist, '/')
files.set('/', files.get('/index.html'))
// The LAN page cannot install a worker over HTTP. Offer the self-contained
// game as a download, never the user's local browser data.
const portable=new URL('../에테르 섬.html',import.meta.url)
if(existsSync(portable)){
  files.set('/aether-portable.html',{
    type:types.get('.html'),data:readFileSync(portable),
    attachment:"attachment; filename=\"Aether-Island.html\"; filename*=UTF-8''"+encodeURIComponent('에테르 섬.html')
  })
}

function mobileAddress() {
  const candidates = []
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    if (/WSL|vEthernet|virtual|docker|vpn|wireguard|tailscale|hyper-v|zerotier|VMware|tunnel/i.test(name)) continue
    for (const { family, internal, address } of entries) {
      if (family !== 'IPv4' || internal || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) continue
      const wifi = /wi[- ]?fi|wlan|wireless|무선|와이파이/i.test(name)
      const rank = (wifi ? 2 : 0) + (address.startsWith('192.168.') ? 1 : 0)
      candidates.push({ address, rank })
    }
  }
  return candidates.sort((a, b) => b.rank - a.rank)[0]?.address
}

async function addJoinPage(mobile) {
  const qr = mobile && await QRCode.toString(mobile, {
    type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#09152a' },
  })
  const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에테르 섬 · 모바일로 실행</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:20px;
background:linear-gradient(#21170120,#16130888),#313124 url(/epoch0.webp) center/cover;
font:16px/1.65 "Malgun Gothic",system-ui,sans-serif;color:#fff4d9;word-break:keep-all}
main{display:flex;align-items:center;gap:36px;padding:34px;background:linear-gradient(#312f26f5,#151712fc);
border:1px solid #e9bc6e;border-radius:12px;box-shadow:0 0 0 3px #151610,0 14px 52px #130f099e}
section{width:min(264px,100%)}h1{margin:0;display:flex;align-items:center;gap:10px;line-height:1;font-size:30px;text-shadow:0 3px #0d1426}
h1:before{content:"";width:60px;height:60px;background:url(/relics.webp) 66.667% 100%/400% 400%}
p{margin:14px 0}strong{color:#ffd978}small{font-size:13px;color:#bfcfe6;display:block;text-align:center;margin-top:13px}
a{color:inherit}a.play{display:block;text-align:center;font-weight:bold;text-decoration:none;
padding:10px;color:#402509;background:linear-gradient(#ffe194,#ffb748);border-radius:9px;box-shadow:inset 0 2px #fff1b5,0 3px #ad6125,0 5px #0b1426}
a.play:hover{filter:brightness(1.1)}a.play:active{transform:translateY(2px)}a.play:focus-visible{outline:3px solid white}
aside{width:244px;text-align:center}aside svg{display:block;border-radius:12px;width:100%}
aside a{display:block;text-decoration:none;color:#ffdc88;font-size:14px;margin-top:9px;overflow-wrap:anywhere}
@media(max-width:675px){body{padding:12px}main{max-width:100%;padding:24px 18px;flex-direction:column;gap:20px}
h1{justify-content:center}section{text-align:center}aside{max-width:100%;width:210px}p{font-size:15px}}
</style></head>
<body><main><section>
<h1>에테르 섬</h1>
${mobile
    ? '<p>PC와 같은 와이파이에 연결한 뒤<br><strong>휴대폰 카메라</strong>로 QR 코드를 스캔하세요.</p>'
    : '<p>휴대폰과 같은 와이파이에 PC를 연결한 뒤 모바일 실행 파일을 다시 열어 주세요.</p>'}
<a class="play" href="/">이 기기에서 플레이</a>
<small>진행 상황은 기기별로 저장됩니다.<br>QR로 연결한 동안 PC 서버를 켜 두세요.</small>
</section>
${mobile ? '<aside aria-label="휴대폰 접속 주소">' + qr + '<a href="' + mobile + '">' + mobile + '</a></aside>' : ''}
</main></body></html>`
  const page = { type: types.get('.html'), data: Buffer.from(html) }
  files.set('/join', page)
  files.set('/join/', page)
}

const bridge=process.argv.includes('--ai')?(await import('./island-bridge.mjs')).createBridge():null
if(bridge){
  if(process.env.AETHER_SCOPED_SERVER==='1'){
    process.stdin.on('end',()=>{bridge.close();process.exit(0)})
    process.stdin.resume()
  }
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{bridge.close();process.exit(0)})
}
const server = createServer((req, res) => {
  if(bridge&&(req.url==='/_island/think'||req.url==='/'&&req.method==='HEAD'&&req.headers['x-island-check']==='1')){
    bridge.handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(503);res.end()})
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  }
  let path
  try { path = decodeURIComponent(req.url.split('?')[0]) }
  catch { return res.writeHead(400).end() }
  const file = files.get(path)
  if (!file) return res.writeHead(404).end()
  if(file.attachment)res.setHeader('Content-Disposition',file.attachment)
  let body=file.data
  if(!file.attachment&&file.type.startsWith('text/')&&file.data.length>=1400){
    res.setHeader('Vary','Accept-Encoding')
    const accepts=(req.headers['accept-encoding']||'').split(',').some(part=>{
      const [name,q]=part.trim().toLowerCase().split(/\s*;\s*q\s*=\s*/)
      return name==='gzip'&&(q===undefined||Number(q)>0)
    })
    if(accepts){
      file.gzip??=gzipSync(body,{level:5})
      body=file.gzip
      res.setHeader('Content-Encoding','gzip')
    }
  }
  res.writeHead(200, {
    'Content-Type': file.type, 'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
  })
  res.end(req.method === 'HEAD' ? undefined : body)
})

let port = 5275
function listen() {
  // Windows can allow a wildcard bind even if a different app already handles
  // the loopback address opened by the launcher. Check the PC address too.
  const probe = createProbe(socket => socket.destroy())
  probe.once('error', onBindError)
  probe.listen(port, '127.0.0.1', () => probe.close(() => server.listen(port, '0.0.0.0')))
}
function onBindError(error) {
  if (['EADDRINUSE', 'EACCES'].includes(error.code) && port < 5295) {
    port++
    return listen()
  }
  console.error('게임 서버를 시작할 수 없습니다.', error.code)
  process.exitCode = 1
}
server.on('error', onBindError)
server.once('listening', async () => {
  const pc = 'http://127.0.0.1:' + port + '/'
  const address = mobileAddress()
  const mobile = address && 'http://' + address + ':' + port + '/'
  await addJoinPage(mobile)
  if(bridge)void bridge.warm()
  console.log('\n  에테르 섬 · 신의 손길\n')
  if (port !== 5275) console.log('  기본 포트를 사용할 수 없어 ' + port + '번 포트로 열었습니다.')
  console.log('  PC 게임  ' + pc)
  console.log('  QR 코드  ' + pc + 'join')
  if (mobile) console.log('  모바일   ' + mobile + '\n\n  PC와 같은 와이파이에서 휴대폰 카메라로 QR 코드를 스캔하세요.')
  else console.log('\n  PC의 네트워크 연결을 확인하고 다시 실행하면 모바일 주소가 표시됩니다.')
  console.log('  플레이하는 동안 이 창을 열어 두세요. 서버를 끄려면 Ctrl+C를 누르세요.\n')
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', pc + 'join'], { windowsHide: true }, error => {
      if (error) console.log('  브라우저 주소창에 위 QR 코드 주소를 입력해 주세요.')
    })
  }
})
listen()
