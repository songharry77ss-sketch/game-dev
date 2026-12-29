import './style.css'
import {course as marks,roadPoint} from './course.js'
import {makeWorld} from './world.js'
import {ArrivalError} from './street-art.js'
import {makeDrive} from './drive.js'
import {makeMap} from './minimap.js'
import {plazaRoute} from './plaza-route.js'
import {Sound} from './audio.js'
import {makeJournal,printPostcard,savePostcard,photoEditor} from './journal.js'
import {makeRelay} from './relay.js'
import {relayPanel} from './relay-panel.js'
import {controls} from './controls.js'
import {bestTime,clock} from './best-time.js'
import {storyDistance} from './walk-stories.js'
const $=id=>document.getElementById(id)
const keys=controls()
const store={
  get(k,fallback){try{return localStorage.getItem('gangnam:'+k)||fallback}catch{return fallback}},
  set(k,v){try{localStorage.setItem('gangnam:'+k,v)}catch{}}
}
let toast
function notify(message,life=2200){
  clearTimeout(toast)
  $('notification').textContent=message;$('notification').classList.add('active')
  toast=setTimeout(()=>$('notification').classList.remove('active'),life)
}
async function loadMap(){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),20_000)
  try{
    const response=await fetch('/seoul.json',{signal:controller.signal})
    if(!response.ok)throw new ArrivalError('map-http','지도 서버가 오류를 반환했습니다. (HTTP '+response.status+')')
    const data=await response.json()
    if(!['blocks','buildings','roads','exits'].every(key=>Array.isArray(data?.[key])))
      throw new ArrivalError('map-data','강남역 지도 데이터를 읽을 수 없습니다.')
    return data
  }catch(error){
    if(error instanceof ArrivalError)throw error
    if(controller.signal.aborted)throw new ArrivalError('map-timeout','지도 응답 시간이 초과되었습니다. 연결을 확인해 주세요.',error)
    if(error instanceof SyntaxError)throw new ArrivalError('map-data','강남역 지도 데이터를 읽을 수 없습니다.',error)
    throw new ArrivalError('map-network','강남역 지도를 불러오지 못했습니다. 연결을 확인해 주세요.',error)
  }finally{clearTimeout(timer)}
}
async function launch(){
  async function progress(stage,text){
    $('loader').dataset.stage=stage
    $('progress').textContent=text
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  }
  const data=await loadMap()
  await progress('street','강남대로와 역 앞 거리를 만드는 중')
  const audio=new Sound(),drive=makeDrive(data,audio,notify)
  const {p}=drive
  const colors=['#ff3216','#eeeae2','#282d35','#2581ee','#f4c916','#45b691']
  const names=['레이싱 레드','펄 화이트','미드나이트','코발트 블루','옐로','민트']
  p.color=store.get('color',colors[0])
  const game=makeWorld($('world'),data,drive),drawMap=makeMap(data)
  // Begin as traffic from the previous green light reaches exit 11.
  // Replaying the walk never rewinds the street or moves existing traffic.
  let active=null,dest=null,zoomMap,trial=null,sim=11.2,muted=store.get('mute','0')==='1'
  const people=game.encounters,met=people.met
  const actors=people.actors,skydive=game.skydive
  const relay=makeRelay(actors),relayUI=relayPanel(relay,people)
  const raceScore=bestTime('gangnam:record')
  const editor=photoEditor()
  let raceResult=null
  let finishPhoto=0
  const track=actor=>({x:actor.x,z:actor.z,name:actor.name,actor})
  function guide(){
    if(!dest?.actor)return
    if(p.mode!=='walk'||relay.running||dest.actor.id!=='fortune'){
      dest.turns=null
      return
    }
    if(dest.turns&&sim>=dest.plannedAt&&sim-dest.plannedAt<.15&&
       Math.hypot(dest.fromX-p.x,dest.fromZ-p.z)<.8)return
    dest.fromX=p.x;dest.fromZ=p.z;dest.plannedAt=sim
    dest.turns=plazaRoute(p,dest,drive.canStroll)
  }
  let walkShot=null,walkEnd=8.5,greetingEnd=0
  const greeting=$('greet')
  function greetingActive(on){
    greeting.disabled=on
    greeting.querySelector('span').textContent=on?'인사 중':'여기 봐요'
  }
  function callFriends(){
    if(walkShot===null||greeting.disabled||active||finishPhoto)return
    people.greet()
    greetingEnd=walkShot+2.4
    // A call just before the cut still gets a complete reaction.
    walkEnd=Math.max(walkEnd,greetingEnd)
    greetingActive(true)
  }
  greeting.onclick=callFriends
  let subject=null
  const lenses=[...$('lenses').children]
  function selectSubject(index){
    subject=[null,actors[0],actors[3],actors[4]][index]
    lenses.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)))
  }
  lenses.forEach((button,index)=>button.onclick=()=>selectSubject(index))
  const backStep=new Set(['KeyS'])
  function joinStreet(){
    if(walkShot===null)return
    walkShot=null
    subject=null
    $('lenses').hidden=true
    greeting.hidden=true
    p.yaw=game.view()
    $('hud').classList.remove('tracking')
    $('joinWalk').hidden=true
    lastHud=-1
  }
  function promenade(){
    skydive.stop()
    cancel();panel()
    keys.clear()
    drive.spawn()
    // Start beside the exit rather than behind the glass canopy. Shift
    // both the player and the three walkers along their real routes.
    const lead=3.65
    drive.syncLanding(24.14,-76.15+lead,0)
    game.resetView(true)
    people.resetRoutes(true,lead)
    walkShot=0;closePerson=null;dialogueEnd=0
    walkEnd=8.5;greetingEnd=0
    greetingActive(false)
    greeting.hidden=false
    selectSubject(0)
    $('lenses').hidden=false
    talk.hidden=say.hidden=true
    $('hud').classList.add('tracking')
    $('joinWalk').hidden=false
  }
  $('world').addEventListener('pointerdown',joinStreet)
  $('joinWalk').onclick=joinStreet
  $('promenade').onclick=promenade
  function updateCount(){$('found').textContent=met.size+' / '+actors.length}
  let bookNotice
  function markMeeting(message){
    clearTimeout(bookNotice)
    const chip=$('locals')
    chip.classList.toggle('recorded',!!message)
    chip.querySelector('span').textContent=message||'거리의 인물'
    if(message)bookNotice=setTimeout(()=>markMeeting(),2200)
  }
  updateCount()
  function action(){
    if(skydive.active)keys.pulse('Space',200)
    else if(p.mode==='walk')drive.jump()
  }
  $('flight').onclick=action
  let closePerson=null,speakingTo=null,dialogueEnd=0,capture=false,walkLine=null
  const say=$('dialogue'),talk=$('talk')
  const together=$('together')
  function endStory(){
    if(!walkLine)return
    walkLine=null
    say.hidden=true
  }
  function storyOnScreen(){
    return walkLine&&walkLine.name===people.companion?.name&&sim<walkLine.end
  }
  function tellStory(line){
    walkLine={...line,start:sim,end:sim+5.6}
    dialogueEnd=0;speakingTo=null
    say.querySelector('b').textContent=line.name
    say.querySelector('span').textContent=line.text
    $('lineCount').textContent=people.saved?'11 m 산책 · 수첩에 기록':'11 m 산책 · 이번 플레이'
    say.hidden=false
    updateCount()
    audio.goal()
    lastHud=-1
  }
  function walkWithFriend(){
    if(walkShot!==null||trial||relay.running||skydive.active||p.mode!=='walk'||active||finishPhoto)return
    if(people.companion){
      people.leave()
      endStory()
      notify('다음에 또 만나요!',1650)
    }else if(people.invite(closePerson,p)){
      game.offerFrontView()
      dialogueEnd=0;speakingTo=null;say.hidden=true
      if(dest?.actor===closePerson)dest=null
      notify(matchMedia('(pointer:coarse)').matches?'동행 시작 · 시점 전환으로 둘을 앞에서 보세요.':'동행 시작 · C로 두 사람을 앞에서 보세요.',2450)
    }else return
    lastHud=-1
    hud()
  }
  together.onclick=walkWithFriend
  function speak(){
    const before=met.size
    const response=people.interact(p)
    if(!response)return
    endStory()
    clearTimeout(toast)
    $('notification').classList.remove('active')
    updateCount()
    if(before<met.size){
      const complete=met.size===actors.length
      if(complete&&!relay.running)audio.goal()
      markMeeting(!people.saved?'이번 플레이에만 기록':complete?'모두 만났어요!':'수첩에 기록했어요')
    }
    say.querySelector('b').textContent=response.name
    say.querySelector('span').textContent=response.text
    $('lineCount').textContent=(response.index+1)+' / '+response.total
    $('talkAction').textContent=response.index+1===response.total?'처음부터 보기':'다음 이야기'
    speakingTo=response.name
    say.hidden=false;dialogueEnd=sim+response.duration
    if(relay.running){
      if(relay.meet(response.name)){
        audio.goal()
        dest=relay.current?track(relay.current):null
        lastHud=-1
        if(relay.completed){
          // Freeze the score immediately. Give the last speaker time to
          // turn toward the camera and finish blinking before the shutter.
          finishPhoto=sim+.44
          keys.clear()
          $('hud').inert=true
          game.resetView(true)
        }
      }else notify('이번 순서는 '+relay.current.name+'입니다.',1500)
    }else if(dest?.actor?.name===response.name)dest=null
  }
  talk.onclick=speak
  $('jump').onpointerdown=e=>{e.preventDefault();action()}
  const journal=makeJournal(people,p,actor=>{
    endStory()
    dest=track(actor)
    say.hidden=true;dialogueEnd=0;speakingTo=null
    panel()
    lastHud=-1
    guide()
    notify(dest.turns?.length?'화단 옆으로 돌아 오늘의 도사를 만나세요.':actor.name+'에게 다가가 대화해 보세요.')
  },()=>{
    endStory()
    markMeeting()
    updateCount()
    if(dest?.actor)dest=null
    say.hidden=true;dialogueEnd=0;speakingTo=null
    lastHud=-1
  })
  $('locals').onclick=()=>panel('journalPage')
  $('relayEntry').onclick=$('relayTimer').onclick=()=>panel('relayPage')
  $('relayPlay').onclick=()=>{
    if(relay.running){panel();return}
    joinStreet()
    cancel()
    skydive.stop()
    drive.startRelay()
    people.resetRoutes()
    game.resetView(true)
    sim=11.2
    closePerson=speakingTo=null
    dialogueEnd=0;talk.hidden=say.hidden=true
    relay.start()
    dest=track(relay.current)
    $('hud').hidden=false
    lastHud=-1
    panel()
    notify('출발!  11번 출구를 지나 골목 라이버에게 달려가세요.',2400)
  }
  $('relayLeave').onclick=()=>{
    if(!relay.running&&!relay.completed){panel('journalPage');return}
    cancel()
    panel()
  }
  $('relayPhoto').onclick=()=>panel('photoPage')
  function syncProgress(){
    if(!people.refreshProgress())return
    if(people.companion&&!met.has(people.companion.name))people.leave()
    if(!storyOnScreen())endStory()
    updateCount()
    markMeeting()
    if(active==='journalPage')journal()
    if(speakingTo&&!met.has(speakingTo)){
      say.hidden=true;dialogueEnd=0;speakingTo=null
    }
  }
  addEventListener('storage',event=>{
    if(event.key===null||event.key==='gangnam:encounters:v1')syncProgress()
  })
  addEventListener('focus',syncProgress)
  function takePhoto(){
    if(active)panel()
    capture=true
  }
  $('snap').onclick=$('photoAction').onclick=takePhoto
  $('photoSave').onclick=savePostcard
  $('photoBack').onclick=()=>panel()
  let dark=store.get('night','0')==='1'
  function lighting(){
    game.lighting(dark)
    $('time').querySelector('use').setAttribute('href',dark?'#sun':'#moon')
    store.set('night',dark?'1':'0')
  }
  $('time').onclick=()=>{dark=!dark;lighting()}
  if(dark)lighting()
  function quality(){
    game.setQuality($('quality').value)
    store.set('quality',$('quality').value)
  }
  $('quality').value=store.get('quality','auto')
  $('quality').onchange=quality;quality()
  function sound(){
    audio.mute(muted||!!active)
    $('sound').querySelector('use').setAttribute('href',muted?'#quiet':'#volume')
    $('sound').setAttribute('aria-pressed',String(!muted))
    store.set('mute',muted?'1':'0')
  }
  sound()
  for(const [i,col] of colors.entries()){
    const el=document.createElement('button')
    el.style.setProperty('--paint',col);el.title=names[i];el.ariaLabel=names[i]
    if(p.color===col)el.classList.add('selected')
    el.onclick=()=>{
      $('colors').querySelector('.selected')?.classList.remove('selected')
      el.classList.add('selected');game.setColor(col);p.color=col;store.set('color',col)
    }
    $('colors').appendChild(el)
  }
  let samples=[],lastStamp=0,lastMeasure=0
  function toggleMeter(){
    const el=$('perf')
    el.hidden=!el.hidden
    lastStamp=lastMeasure=0;samples.length=0
    $('measure').textContent=el.hidden?'FPS 표시 · F3':'FPS 숨기기 · F3'
    $('perfRate').textContent='측정 중'
    $('perfDetail').textContent=''
  }
  $('measure').onclick=()=>{toggleMeter();panel()}
  function readMeter(now){
    if($('perf').hidden||document.hidden)return
    if(lastStamp&&now>lastStamp)samples.push(now-lastStamp)
    lastStamp=now
    if(!lastMeasure)lastMeasure=now
    if(now-lastMeasure<1200||!samples.length)return
    const n=samples.length,total=samples.reduce((a,b)=>a+b,0)
    const p95=samples.sort((a,b)=>a-b)[Math.ceil(.95*n)-1]
    $('perfRate').textContent=(n*1000/total).toFixed(1)+' FPS'
    $('perfDetail').textContent=$('world').width+' × '+$('world').height+'\nP95  '+p95.toFixed(1)+' ms'
    samples.length=0;lastMeasure=now
  }
  function panel(page=null){
    if(active==='photoPage'&&page!=='photoPage')editor.close()
    if(raceResult){
      if(active==='photoPage'&&!page)page='racePage'
      if(page!=='racePage'&&page!=='photoPage')raceResult=null
    }
    if(relay.completed&&active==='photoPage'&&!page)page='relayPage'
    if(relay.completed&&active==='relayPage'&&page!=='photoPage'&&page!=='relayPage')relay.cancel()
    lastStamp=lastMeasure=0;samples.length=0
    active=page;keys.clear();game.cancelDrag()
    $('screen').hidden=!page;sound()
    $('hud').inert=!!page||!$('loader').hidden
    if(!page){document.activeElement?.blur();return}
    $('panel').classList.toggle('wide',page==='mapPage')
    $('panel').classList.toggle('photo',page==='photoPage')
    $('panel').scrollTop=0
    const titles={settings:'일시 정지',mapPage:'강남 지도',racePage:'강남대로 타임 어택',journalPage:'거리의 인물',photoPage:relay.completed||raceResult?'완주 기념사진':'여행 사진',relayPage:'5인 릴레이'}
    if(page==='photoPage'&&!$('quote').hidden)titles.photoPage='인물 사진'
    for(const section of Object.keys(titles))$(section).hidden=section!==page
    $('heading').textContent=titles[page]
    if(page==='journalPage'){markMeeting();journal();relayUI.journal()}
    if(page==='relayPage')relayUI.open()
    $('diveAction').textContent=skydive.active?'강하 종료 · G':'스카이다이빙 · G'
    $('hideHud').textContent=$('hud').hidden?'조작 표시 · H':'조작 숨기기 · H'
    $('trialAction').lastChild.textContent=relay.running?'5인 릴레이':trial?'도전 종료':'타임 어택'
    if(page==='racePage'){
      raceScore.refresh()
      $('record').textContent=raceScore.best?clock(raceScore.best)+(raceScore.saved?'':' · 이번 실행만'):'기록 없음'
      $('raceIntro').hidden=!!raceResult
      $('raceFinish').hidden=$('raceActions').hidden=!raceResult
      $('startRace').textContent=raceResult?'다시 달리기':'출발하기'
      if(raceResult){
        const {t,record,splits}=raceResult
        const time=$('raceTime')
        time.querySelector('b').textContent=record?'개인 최고 기록!':'체크포인트 8개 통과'
        time.querySelector('strong').textContent=clock(t)
        time.querySelector('small').textContent=!raceScore.saved?'이번 실행에만 기록됩니다.':record?'최고 기록을 이 브라우저에 저장했습니다.':
          '내 최고 기록과의 차이  +'+clock(Math.max(0,t-raceScore.best))
        $('raceSplits').querySelectorAll('b').forEach((el,i)=>el.textContent=clock(splits[i]))
      }
    }
    $('mapPage').querySelector('span').textContent=relay.running?'다음 대화 상대  ·  '+relay.current.name:trial?'도전 중에는 코스가 표시됩니다.':'지도를 누르면 가까운 도로에 목적지가 표시됩니다.'
    $('clearGoal').textContent=trial||relay.running?'도전 종료':'목적지 해제'
    if(page==='mapPage'){
      guide()
      zoomMap=drawMap($('map'),p,actors,dest,true)
    }
    $('close').focus({preventScroll:true})
  }
  function nextMark(){
    const [x,z,name]=marks[trial.i]
    trial.warned=false
    dest={x,z,name}
    if(trial.i===2||trial.i===6)notify('유턴해 반대편 차로로 돌아가세요.',3500)
  }
  function cancel(){
    trial=dest=null
    relay.cancel()
    finishPhoto=0
    lastHud=-1
    $('eventLabel').textContent='타임 어택'
  }
  function launchDive(){
    joinStreet()
    people.leave()
    if(skydive.active){reset();return}
    panel();cancel();say.hidden=true;talk.hidden=true;closePerson=null
    drive.spawn();skydive.start();game.resetView()
    notify('WASD 방향 조절 · Space 낙하산 펼치기',2400)
  }
  $('diveAction').onclick=launchDive
  function reset(silent=false){
    joinStreet()
    people.resetRoutes()
    skydive.stop()
    if(silent)drive.startRace();else drive.spawn()
    game.resetView();cancel();say.hidden=true;closePerson=null;talk.hidden=true
    if(!silent)notify('강남역 11번 출구 앞으로 돌아왔습니다.')
    panel()
  }
  function race(){
    if(relay.running){panel('relayPage');return}
    if(trial){cancel();panel();notify('도전을 종료했습니다.');return}
    panel('racePage')
  }
  $('startRace').onclick=()=>{reset(true);trial={i:0,time:0,turns:[0]};sim=1.9;nextMark();notify('출발!  신논현역 방향으로 직진하세요.')}
  $('racePhoto').onclick=()=>panel('photoPage')
  $('raceResume').onclick=()=>panel()
  $('map').onclick=e=>{
    if(trial||relay.running)return
    const {width,height,left,top}=$('map').getBoundingClientRect()
    dest=roadPoint(zoomMap((e.clientX-left)*1400/width,(e.clientY-top)*1200/height),data.roads,drive.building)
    panel()
  }
  $('clearGoal').onclick=()=>{cancel();panel()}
  $('pause').onclick=()=>panel('settings')
  $('openMap').onclick=$('mapAction').onclick=$('waypoint').onclick=()=>panel('mapPage')
  // Browsers can suppress click for a second finger while the first
  // remains on the camera or forward control.
  for(const id of ['pause','openMap']){
    $(id).addEventListener('pointerdown',e=>{
      if(e.pointerType!=='touch'||e.isPrimary||active||finishPhoto)return
      e.preventDefault()
      $(id).click()
    })
  }
  $('close').onclick=$('resume').onclick=()=>panel()
  $('screen').onclick=e=>{if(e.target===$('screen'))panel()}
  $('hideHud').onclick=()=>{$('hud').hidden=!$('hud').hidden;panel()}
  $('restoreHud').onclick=()=>{$('hud').hidden=false}
  $('world').addEventListener('dblclick',$('restoreHud').onclick)
  $('race').onclick=$('trialAction').onclick=race
  $('sound').onclick=()=>{muted=!muted;sound();if(!muted)audio.enable()}
  $('fullscreen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{notify('브라우저의 전체 화면 기능을 이용하세요.')}
  }
  $('cam').onclick=()=>notify(game.cycle(),1250)
  $('resetAction').onclick=()=>reset()
  function toggle(){
    if(skydive.active)return
    if(relay.running){notify('5인 릴레이는 걸어서 진행하세요.',1400);return}
    const before=p.mode
    drive.toggle()
    if(before!==p.mode)game.resetView()
  }
  $('touchF').onclick=toggle
  // After a camera swipe, mobile Chrome can deliver touchend without
  // the subsequent click. This also happens to a second finger while
  // walking. Consume the native tap only on a release over its button.
  for(const button of [$('cam'),$('time'),$('snap'),talk,together,greeting,$('touchF'),...lenses]){
    button.addEventListener('touchend',event=>{
      if(!event.cancelable||event.defaultPrevented||active||finishPhoto)return
      const finger=event.changedTouches[0]
      if(!finger)return
      event.preventDefault()
      if(button.contains(document.elementFromPoint(finger.clientX,finger.clientY)))button.click()
    },{passive:false})
  }
  for(const el of document.querySelectorAll('[data-key]')){
    el.onpointerdown=e=>{
      if(active||finishPhoto)return
      joinStreet()
      el.setPointerCapture(e.pointerId)
      keys.press(e.pointerId,el.dataset.key,p.mode==='walk'&&!skydive.active?e.clientY:undefined)
    }
    if(el.dataset.key==='KeyW')el.onpointermove=e=>keys.slide(e.pointerId,e.clientY)
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>keys.release(e.pointerId)
  }
  addEventListener('pointerdown',()=>{if($('loader').hidden)audio.enable()},{capture:true})
  const menuActions={KeyG:'diveAction',KeyK:'photoAction',KeyP:'promenade',KeyH:'hideHud',F3:'measure'}
  addEventListener('keydown',e=>{
    // The first frame dismisses the loader. Opening a modal earlier would
    // pause that frame and leave the user behind the loading screen.
    if(!$('loader').hidden||finishPhoto||e.ctrlKey||e.altKey||e.metaKey)return
    if(!e.repeat)audio.enable()
    if(active==='settings'&&Object.hasOwn(menuActions,e.code)){
      e.preventDefault()
      if(!e.repeat)$(menuActions[e.code]).click()
      return
    }
    if(e.code==='F3'){e.preventDefault();if(!e.repeat)toggleMeter();return}
    if(e.code==='Escape'&&!e.repeat){panel(active?null:'settings');return}
    if(e.code==='KeyM'&&!e.repeat&&!relay.completed&&!raceResult){panel(active==='mapPage'?null:'mapPage');return}
    if(e.code==='KeyJ'&&!e.repeat&&(active==='journalPage'||active==='relayPage')){panel();return}
    if(e.code==='KeyK'&&!e.repeat&&active==='photoPage'){panel();return}
    if(active)return
    if(e.code==='KeyK'){if(!e.repeat)takePhoto();return}
    if(e.code==='KeyJ'&&!trial&&!skydive.active&&p.mode==='walk'){
      if(!e.repeat){joinStreet();panel(relay.running?'relayPage':'journalPage')}
      return
    }
    if(e.code==='KeyP'){if(!e.repeat)promenade();return}
    if(e.code==='KeyQ'){
      if(!e.repeat)walkShot===null?walkWithFriend():callFriends()
      return
    }
    if(walkShot!==null&&/^(Digit|Numpad)[0123]$/.test(e.code)){
      selectSubject(Number(e.code.at(-1)))
      return
    }
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    if(/^(Key[WASDEFCGTRB]|Arrow.*|Space|Shift.*)$/.test(e.code))joinStreet()
    keys.down(e.code)
    switch(e.code){
      case 'Space':action();break
      case 'KeyG':launchDive();break
      case 'KeyE':if(!skydive.active)speak();break
      case 'KeyT':race();break
      case 'KeyF':toggle();break
      case 'KeyR':reset();break
      case 'KeyC':$('cam').click();break
      case 'KeyB':if(p.mode==='car')audio.horn();break
      case 'KeyN':$('time').click();break
      case 'KeyV':$('sound').click();break
      case 'KeyH':$('hud').hidden=!$('hud').hidden;break
    }
  })
  addEventListener('keyup',e=>keys.up(e.code))
  addEventListener('blur',()=>keys.clear())
  document.addEventListener('visibilitychange',()=>{
    lastStamp=lastMeasure=0;samples.length=0
    if(!document.hidden)return
    keys.clear()
    if(!active&&(trial||relay.running))panel(relay.running?'relayPage':'settings')
  })
  $('meter').innerHTML='<i></i>'.repeat(24)
  let lastHud=-1,edgeWarning=null
  function checkPavement(partner){
    if(!partner){edgeWarning=null;return}
    // Warn before the kerb, while there is still room to turn back.
    const lead=Math.min(3.4,p.speed*1.25)
    const off=drive.height(p.x,p.z)===0
    const ahead=lead>.65&&drive.height(p.x-Math.sin(p.travelYaw)*lead,p.z-Math.cos(p.travelYaw)*lead)===0
    if(!off&&!ahead){
      edgeWarning=null
      return
    }
    if(edgeWarning!==partner&&say.hidden){
      edgeWarning=partner
      notify('인도에서 함께 걸어야 산책이 이어져요.',1750)
    }
  }
  const marker=$('personMarker')
  const turnMarker=$('walkTurn')
  function markPerson(){
    const show=dest?.actor&&p.mode==='walk'&&say.hidden
    const corner=show&&dest.turns?.[0]
    const aim=corner&&Math.hypot(corner.x-p.x,corner.z-p.z)>2&&game.projectPoint(corner.x,.38,corner.z)
    turnMarker.hidden=!aim
    if(aim)turnMarker.style.transform='translate('+((1+aim.x)*innerWidth*.5)+'px,'+((1-aim.y)*innerHeight*.5)+'px)'
    const pos=show&&game.projectActor(dest.actor)
    marker.hidden=!pos
    if(!pos)return
    marker.classList.toggle('relay',relay.running)
    marker.style.transform='translate('+((1+pos.x)*innerWidth*.5)+'px,'+((1-pos.y)*innerHeight*.5)+'px)'
  }
  function hud(){
    if(sim-lastHud>=0&&sim-lastHud<.055)return
    lastHud=sim
    const km=Math.round(Math.abs(p.speed)*3.6)
    const walking=p.mode==='walk'
    $('run').classList.toggle('running',walking&&(keys.has('ShiftLeft')||keys.has('ShiftRight')))
    $('gauge').hidden=walking
    $('locals').hidden=!walking||!!trial||skydive.active||relay.running
    relayUI.hud()
    $('flight').hidden=!skydive.active
    if(skydive.active)$('flight').textContent=(skydive.deployed?'낙하산 활공':'자유 낙하')+'  ·  '+Math.round(skydive.height)+' m  ·  '+Math.abs(p.vy).toFixed(1)+' m/s'+(skydive.deployed?'':'   |   펼치기')
    $('jump').textContent=skydive.active?'낙하산':'점프'
    $('jumpTip').lastElementChild.textContent=skydive.active?'낙하산':'점프'
    $('run').hidden=$('brakeKey').parentElement.hidden=skydive.active
    $('touchF').hidden=$('ride').parentElement.hidden=skydive.active||relay.running
    $('race').hidden=walking&&!trial
    $('jumpTip').hidden=!walking
    $('onFoot').hidden=!walking
    const partner=people.companion
    const paired=!!partner
    checkPavement(partner)
    together.hidden=walkShot!==null||!walking||skydive.active||relay.running||!!trial||
      (!partner&&!people.canInvite(closePerson,p))
    if(together.hasAttribute('data-walking')!==paired){
      together.toggleAttribute('data-walking',paired)
      together.querySelector('span').textContent=paired?'동행 마치기':'같이 걷기'
      if(!paired)$('walkGoal').textContent='11 m 이야기'
    }
    if(paired){
      const steps=Math.floor(people.walkMeters)
      const text=steps===storyDistance?'산책 완료':'산책 '+steps+'/'+storyDistance+' m'
      if($('walkGoal').textContent!==text){
        $('walkGoal').textContent=text
        together.style.setProperty('--walk-percent',steps/storyDistance*100+'%')
      }
    }
    if(!storyOnScreen())endStory()
    talk.hidden=!closePerson||closePerson===partner&&p.speed>.42&&(say.hidden||!!walkLine)
    if(closePerson)talk.querySelector('strong').textContent=closePerson.name
    if(!walkLine&&!say.hidden&&(closePerson?.name!==speakingTo||sim>=dialogueEnd))say.hidden=true
    if((say.hidden||walkLine)&&closePerson&&$('talkAction').textContent!=='대화하기')$('talkAction').textContent='대화하기'
    $('movement').textContent=walking?'이동':'운전'
    $('ride').textContent=walking?'타기':'내리기'
    $('ride').classList.toggle('ready',drive.canBoard())
    $('brakeKey').textContent=walking?'SHIFT':'SPACE'
    $('brakeText').textContent=walking?'달리기':'브레이크'
    $('speed').innerHTML='<span>'+'0'.repeat(Math.max(0,3-String(km).length))+'</span>'+km
    $('gear').textContent=km===0?'P':p.speed<0?'R':String(1+[49,85,124,166].filter(t=>km>t).length)
    const lit=km===0?3:Math.round(5+17*km/189)
    for(let i=0;i<24;i++)$('meter').children[i].classList.toggle('lit',i<lit)
    $('street').textContent=Math.abs(p.x)<26?'강남대로':Math.abs(p.z)<24?(p.x>0?'테헤란로':'서초대로'):p.z< -748?(p.x>0?'봉은사로':'사평대로'):p.z>565?(p.x>0?'역삼로':'사임당로'):(p.x>0?'역삼동':'서초동')
    $('district').textContent=walking&&p.x>15&&p.x<48&&p.z< -48&&p.z> -107?'11번 출구':walking&&p.x>17&&p.x<67&&p.z< -18&&p.z>=-48?'강남스퀘어':Math.hypot(p.x,p.z)<100?'강남역 사거리':p.z< -580?'신논현역 일대':p.x>=0?'강남구':'서초구'
    $('waypoint').hidden=!dest
    if(dest){
      guide()
      const target=dest.turns?.[0]||dest
      const dx=target.x-p.x,dz=target.z-p.z
      let remaining=Math.hypot(dx,dz)
      for(let i=0;i<(dest.turns?.length||0);i++){
        const a=dest.turns[i],b=dest.turns[i+1]||dest
        remaining+=Math.hypot(a.x-b.x,a.z-b.z)
      }
      $('waypoint').lastElementChild.textContent=dest.name+'  ·  '+Math.round(remaining)+' m'
      $('bearing').toggleAttribute('hidden',!dest.actor||!walking)
      $('bearing').style.transform='rotate('+(Math.atan2(dx,-dz)+game.view())+'rad)'
    }
    if(trial)$('eventLabel').textContent=(trial.i+1)+' / '+marks.length+'    '+clock(trial.time)
    drawMap($('mini'),p,walking?actors:[],dest)
  }
  function checkGoal(dt){
    if(trial)trial.time+=dt
    if(relay.running)relay.tick(dt)
    if(!dest)return
    if(dest.actor){dest.x=dest.actor.x;dest.z=dest.actor.z;return}
    const dist=Math.hypot(p.x-dest.x,p.z-dest.z)
    if(trial&&(trial.i===1||trial.i===5)&&dist<107&&!trial.warned){
      trial.warned=true
      notify('속도를 줄이세요. 다음 지점에서 유턴합니다.',2100)
    }
    if(dist>(trial?9:12))return
    if(!trial){dest=null;audio.goal();notify('목적지에 도착했습니다.');return}
    if(p.mode!=='car')return
    audio.goal()
    if(trial.i===1||trial.i===5||trial.i===7)trial.turns.push(trial.time)
    if(++trial.i<marks.length){nextMark();return}
    const t=trial.time,record=raceScore.submit(t)
    const splits=trial.turns.slice(1).map((time,i)=>time-trial.turns[i])
    raceResult={t,record,splits}
    clearTimeout(toast)
    $('notification').classList.remove('active')
    cancel()
  }
  let prior=0
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)promenade()
  await progress('light','빛과 그림자를 준비하는 중')
  await game.prepare(sim,walkShot,()=>progress('walk','첫 산책을 준비하는 중'))
  function frame(now){
    const dt=prior?Math.min(.09,(now-prior)*.001):1/60;prior=now
    if(!active){
      readMeter(now);sim+=dt
      if(walkShot!==null){
        walkShot+=dt
        if(walkShot>walkEnd)joinStreet()
        else if(greeting.disabled&&walkShot>=greetingEnd)greetingActive(false)
      }
      const partner=people.companion
      closePerson=people.update(dt,sim,p,walkShot!==null)
      if(partner&&!people.companion&&p.mode==='walk'&&!skydive.active){
        notify(drive.height(p.x,p.z)===0?'인도를 벗어나 동행이 끝났습니다.':'거리가 멀어져 동행을 마쳤습니다.',1950)
      }
      if(skydive.active)closePerson=null
      const nearby=game.traffic(dt,sim,p,actors,walkShot)
      if(p.mode==='walk')nearby.push(...actors)
      game.signals(sim)
      if(skydive.active){
        skydive.move(dt,keys,game.view())
        if(!skydive.active){game.resetView();keys.clear();notify('착지 완료 · 걸어서 탐험하세요')}
      }else drive.move(dt,walkShot!==null?backStep:keys,game.view(),nearby,false)
      audio.update(dt,p,nearby,game.view());checkGoal(dt)
      if(people.companion){
        const line=people.shareStory(p,dt,say.hidden&&!capture)
        if(line)tellStory(line)
      }
      const inDialogue=sim<dialogueEnd&&!say.hidden&&closePerson?.name===speakingTo
      const listening=storyOnScreen()?sim-walkLine.start:null
      game.draw(dt,sim,dest?.actor?null:dest,inDialogue?closePerson:null,walkShot,subject,listening);hud()
      if(dest?.actor||!marker.hidden||!turnMarker.hidden)markPerson()
      if(raceResult){
        // Save exactly the frame where the last checkpoint was crossed.
        // Pause before the car can run into cross traffic during review.
        capture=false
        $('racePhoto').hidden=false
        try{printPostcard($('world'),'강남대로 타임 어택   /   8개 지점 통과',dark,clock(raceResult.t))}
        catch{$('racePhoto').hidden=true}
        panel('racePage')
      }else if(finishPhoto){
        if(sim>=finishPhoto&&(!people.blinking(relay.order.at(-1))||sim>=finishPhoto+.45)){
          finishPhoto=0
          capture=false
          panel('relayPage')
          try{
            printPostcard($('world'),'강남역 11번 출구   /   5인 릴레이 완주',dark,clock(relay.seconds))
          }catch{$('relayPhoto').hidden=true}
        }
      }else if(capture){
        capture=false
        try{
          const label=walkShot!==null?'강남역 11번 출구':skydive.active?'강남 상공':$('street').textContent+' · '+$('district').textContent
          const redraw=()=>game.draw(0,sim,dest?.actor?null:dest,inDialogue?closePerson:null,walkShot,subject,listening)
          const dialogue=inDialogue?{who:speakingTo,line:say.querySelector('span').textContent}:
            storyOnScreen()?{who:walkLine.name,line:walkLine.text}:null
          editor.open($('world'),label,dark,copy=>{
            try{
              game.lighting(!dark)
              redraw()
              return copy()
            }finally{
              // Leave the clock, controls and saved time of day untouched.
              game.lighting(dark)
              redraw()
            }
          },dialogue,walkShot===null?null:{
            waving:people.greetingWeight()>.28,
            shoot:(night,consume)=>game.shootStrip(walkShot,subject,night,consume)
          })
          panel('photoPage')
        }catch{notify('이 장면을 저장할 수 없습니다. 잠시 후 다시 시도해 주세요.')}
      }
      if(!$('loader').hidden){
        $('hud').inert=false
        $('loader').hidden=true
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(now=>{
    try{frame(now)}
    catch(error){fail(new ArrivalError('frame','첫 게임 화면을 표시하지 못했습니다.',error))}
  })
}
function fail(err){
  const known=err instanceof ArrivalError
  if(!known||err.code==='frame')console.error(err.cause??err)
  const loader=$('loader'),retry=$('retry')
  $('hud').inert=true
  loader.hidden=false
  loader.dataset.stage='error'
  loader.dataset.error=known?err.code:'graphics'
  $('progress').textContent=known?err.message:'게임 화면을 준비하지 못했습니다. 브라우저의 그래픽 가속을 확인해 주세요.'
  // Start a new document so no half-loaded renderer, handlers or late
  // network callbacks survive the retry. Local game saves stay intact.
  retry.onclick=()=>location.reload()
  retry.hidden=false
  retry.focus({preventScroll:true})
}
launch().catch(fail)
