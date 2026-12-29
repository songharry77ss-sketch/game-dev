import {portraits} from './journal.js'
import {clock} from './best-time.js'

const $=id=>document.getElementById(id)

export function relayPanel(relay,people){
  const rows=relay.order.map(actor=>{
    const item=document.createElement('li')
    item.innerHTML='<img alt=""><b></b><span></span>'
    item.querySelector('img').src=portraits[people.actors.indexOf(actor)]
    item.querySelector('span').textContent=actor.name.split(' ').at(-1)
    $('relayOrder').append(item)
    return item
  })
  const counter=$('relayTimer')
  const elapsed=counter.querySelector('span'),met=counter.querySelector('b')
  const summary=$('relayScore')
  const entry=$('relayEntry').querySelector('span')
  function hud(){
    counter.hidden=!relay.running
    if(!relay.running)return
    const tag='릴레이  '+relay.count+' / '+rows.length
    if(met.textContent!==tag)met.textContent=tag
    elapsed.textContent=clock(relay.seconds)
  }
  function journal(){
    entry.textContent=relay.best?'최고 '+clock(relay.best):'기록 도전'
  }
  function open(){
    const {completed:done,running,record,best,seconds,saved}=relay
    $('relayPage').toggleAttribute('data-finish',done)
    summary.querySelector('b').textContent=done?(record?'개인 최고 기록!':'다섯 명 모두 만났어요'):running?'잠시 멈춤':'11번 출구에서 출발'
    summary.querySelector('strong').textContent=clock(seconds)
    summary.querySelector('small').textContent=best?'내 최고 기록  '+clock(best):'첫 기록에 도전하세요'
    rows.forEach((row,i)=>{
      row.classList.toggle('done',i<relay.count)
      if(i===relay.count)row.setAttribute('aria-current','step')
      else row.removeAttribute('aria-current')
      row.querySelector('b').textContent=i<relay.count?'✓':String(i+1)
    })
    const finishLine=people.lastLine(relay.order.at(-1))
    $('relayStory').textContent=done?(finishLine?'오늘의 도사  “'+finishLine+'”':'5인 릴레이를 완주했습니다.')
      :running?'다음은 '+relay.current.name+'입니다. 하늘색 화살표를 따라가세요.'
      :'골목 라이버부터 오늘의 도사까지, 다섯 명과 순서대로 대화하세요. 마지막 인물에게 말을 걸면 시간이 멈춥니다.'
    $('relayHelp').textContent=done?(saved?'최고 기록을 이 브라우저에 저장했습니다.':'이 브라우저에는 기록을 저장할 수 없습니다. 기록 사진을 남겨 보세요.')
      :running?'다른 활동을 시작하거나 강남역으로 복귀하면 이번 도전이 끝납니다.'
      :'Shift를 누르거나 달리기 버튼을 누른 채 이동하세요. 가까이서 E를 누르거나 대화하기를 탭하세요. 기존 수첩은 유지됩니다.'
    $('relayPlay').textContent=done?'다시 달리기':running?'이어서 달리기':'출발하기'
    $('relayLeave').textContent=done?'자유롭게 걷기':running?'도전 종료':'수첩으로 돌아가기'
    $('relayPhoto').hidden=!done
  }
  return {hud,journal,open}
}
