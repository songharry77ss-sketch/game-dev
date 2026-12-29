// Only the hosted release has a cacheable manifest. The single HTML file
// already contains the game, and local Wi-Fi over HTTP cannot run a worker.
const release=document.querySelector('meta[name="aether-release"]')
const single=location.protocol==='file:'
const secure=!single&&window.isSecureContext&&'serviceWorker' in navigator
const supported=secure&&!!release
const root=new URL('./',location.href).href
const worker=new URL('aether-sw.js',root).href
let mode=supported?'checking':'unsupported', prompt=null, installed=false
let running=null,downloadSize=0

function display(next){
  mode=next
  const target=document.getElementById('appMode')
  if(target)target.innerHTML=appMode()
}

const standalone=()=>installed||matchMedia('(display-mode: standalone)').matches||navigator.standalone
const control=(id,label)=>'<button type="button" class="wide action" data-act="'+id+'">'+label+'</button>'
export function appMode(){
  if(single)return '<h3>오프라인 실행</h3><p>이 파일에는 게임과 음악이 들어 있습니다. 파일을 옮기기 전에 섬의 기록도 따로 저장해 주세요.</p>'
  if(!release)return ''
  let msg,button=''
  if(mode==='unsupported'){
    msg='이 주소에서는 연결이 끊기면 게임을 다시 열 수 없습니다.'
    if(downloadSize){
      msg+=' HTML 파일을 열 수 있는 브라우저라면 아래 파일로 계속할 수 있습니다. 이 섬은 위에서 파일로 저장한 뒤 따로 불러오세요.'
      button='<a class="action wide" style="display:flex;justify-content:center;align-items:center;text-decoration:none" href="./aether-portable.html" download>게임 파일 받기 · '+downloadSize+' MB</a>'
    }else msg+=' 앱으로 보관하려면 HTTPS 주소에서 접속하세요.'
  }else if(mode==='ready'){
    msg='이 기기에 열 시대의 풍경과 소리를 모두 보관했습니다. 연결이 끊겨도 같은 브라우저에서 이 주소를 다시 열 수 있습니다.'
    if(!standalone()&&!prompt)msg+=' 홈 화면에 두려면 브라우저 메뉴에서 설치 또는 홈 화면 추가를 찾아보세요.'
  }else if(mode==='changed'){
    msg='다른 버전의 게임이 이 기기에 보관되어 있습니다. 섬의 기록을 저장한 뒤 이 창을 다시 열어 주세요.'
  }else if(mode==='checking'||mode==='saving'){
    msg=mode==='saving'?'열 시대의 풍경과 소리를 받는 중입니다. 완료될 때까지 창을 열어 두세요.':'기기에 보관한 게임을 확인하고 있습니다.'
  }else if(mode==='occupied'){
    msg='이 주소에 다른 앱이 설치되어 있어 게임을 보관하지 않았습니다.'
  }else{
    msg=mode==='error'?'다운로드가 끝나지 않았습니다. 섬의 기록은 그대로입니다. 연결과 저장 공간을 확인한 뒤 다시 시도해 주세요.':
      '풍경과 소리를 이 기기에 보관하면 연결이 끊겨도 게임을 열 수 있습니다. 섬의 기록은 별도로 저장됩니다.'
    button=control('offlineInstall',(mode==='error'?'다시 받기':'오프라인용 게임 받기')+' · 약 '+Number(release.dataset.size)+' MB')
  }
  const install=!standalone()&&prompt?control('installGame','이 기기에 앱 설치'):''
  if(install&&mode==='available')msg+=' 앱을 설치한 뒤에도 오프라인으로 열려면 게임을 따로 받아 주세요.'
  return '<h3>오프라인 실행</h3><p role="status">'+msg+'</p>'+button+install
}

// Check the active cache itself. A registration alone is not sufficient
// after the browser has reclaimed storage space.
function status(active){
  return new Promise(resolve=>{
    const channel=new MessageChannel()
    const done=value=>{clearTimeout(timer);channel.port1.close();resolve(value)}
    const timer=setTimeout(()=>done(null),3500)
    channel.port1.onmessage=e=>done(e.data)
    active.postMessage('aether-status',[channel.port2])
  })
}

async function inspect(start=false,changed=false){
  if(!supported)return
  const sw=navigator.serviceWorker
  const reg=await sw.getRegistration(root)
  if(reg&&reg.scope===root){
    const own=[reg.active,reg.installing,reg.waiting].filter(Boolean)
    if(own.some(script=>script.scriptURL!==worker))return display('occupied')
    if(reg.active){
      const info=await status(reg.active)
      if(info?.id===release.content&&info.complete)return display('ready')
      // A different tab just finished an upgrade. Its complete cache is
      // not a failed download. Do not start another install in this tab.
      if(info?.complete&&(changed||navigator.onLine===false))return display('changed')
      if(!start&&navigator.onLine===false)return display('error')
      // Reinstall only when the existing worker has lost files and an
      // explicit request to repair it has been made.
      if(info?.id===release.content&&!info.complete){
        if(!start)return display('error')
        await reg.unregister()
      }
    }
  }else if(!start)return display('available')
  display('saving')
  const registration=await sw.register(worker,{scope:root,updateViaCache:'none'})
  if(!registration.installing&&!registration.waiting&&registration.active)await registration.update()
  const candidate=registration.installing||registration.waiting||registration.active
  if(!candidate)return display('error')
  if(candidate.state!=='activated'){
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>done(false),120000)
      function done(ok){
        clearTimeout(timer)
        candidate.removeEventListener('statechange',check)
        if(ok)resolve()
        else reject(Error('offline installation interrupted'))
      }
      function check(){
        if(candidate.state==='activated')done(true)
        if(candidate.state==='redundant')done(false)
      }
      candidate.addEventListener('statechange',check)
      check()
    })
  }
  const info=await status(candidate)
  display(!info?.complete?'error':info.id===release.content?'ready':'changed')
}
export function saveOffline(start=true,changed=false){
  if(running)return running
  if(start)display('saving')
  running=inspect(start,changed).catch(()=>display('error')).finally(()=>{running=null})
  return running
}
export async function installGame(){
  const offer=prompt
  if(!offer)return
  prompt=null
  try{
    await offer.prompt()
    installed=(await offer.userChoice).outcome==='accepted'
  }catch{}
  display(mode)
}
if(supported){
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;display(mode)})
  window.addEventListener('appinstalled',()=>{prompt=null;installed=true;display(mode)})
  navigator.serviceWorker.addEventListener('controllerchange',()=>saveOffline(false,true))
  saveOffline(false)
}else if(release&&!single&&Number(location.port)>=5275&&Number(location.port)<=5295){
  fetch('./aether-portable.html',{method:'HEAD'}).then(r=>{
    if(!r.ok||!r.headers.get('content-disposition')?.startsWith('attachment;'))return
    downloadSize=Math.ceil(Number(r.headers.get('content-length'))/1e6)
    display('unsupported')
  }).catch(()=>{})
}
