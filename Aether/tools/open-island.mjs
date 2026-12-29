// Reuse this island's local server and the browser's original save origin.
import {execFile} from 'node:child_process'
const home='http://127.0.0.1:5275/'
let ready=false
try{
  const probe=await fetch(home,{method:'HEAD',redirect:'error',headers:{'X-Island-Check':'1'},signal:AbortSignal.timeout(1300)})
  ready=probe.ok&&!!probe.headers.get('x-island-model')
}catch{}
if(ready){
  const target=home+(process.argv.includes('--join')?'join':'')
  console.log('이미 실행 중인 에테르 섬에 연결합니다. '+target)
  if(process.platform==='win32'&&process.argv.includes('--open')){
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',target],{windowsHide:true},error=>{
      if(error)console.log('브라우저에서 '+target+' 주소를 열어 주세요.')
    })
  }
}else{
  process.argv.push('--ai')
  await import('./serve.mjs')
}
