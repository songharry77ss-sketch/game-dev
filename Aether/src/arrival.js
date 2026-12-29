import {ERAS,getStats} from './sim.js'
import {catchUpAsync} from './save.js'
import {loadPlate} from './epochs.js'
import './arrival.css'

// World mutation, the normal clock, input and save listeners must never overlap
// during this step. Startup installs those listeners only after this resolves.
export async function resumeIsland(w,prefs,at){
  let page,bar,year,period,lastYear=-1,lastUpdate=-Infinity
  function progress(fraction){
    if(!page){
      page=document.createElement('section')
      page.id='arrival'
      page.innerHTML='<div class="dawn"></div><div class="returnView">'+
        '<div class="lastSeen"></div><h1>섬을 비운 사이</h1>'+
        '<div class="returnDate" aria-hidden="true"><b></b><span></span></div>'+
        '<progress max="100" value="0" aria-label="섬에서 흐른 시간 계산"></progress></div>'
      page.querySelector('.lastSeen').textContent=prefs.name
      bar=page.querySelector('progress')
      year=page.querySelector('.returnDate b')
      period=page.querySelector('.returnDate span')
      const sky=loadPlate(w.era)
      page.querySelector('.dawn').style.backgroundImage='url("'+sky.src+'")'
      document.querySelector('#game').append(page)
    }
    const amount=Math.floor(fraction*100)
    if(bar.value!==amount)bar.value=amount
    const now=performance.now()
    if(now-lastUpdate<140&&fraction<1)return
    const current=getStats(w).year
    if(current!==lastYear){
      year.textContent=current+'년'
      period.textContent=ERAS[w.era].name
      lastYear=current
    }
    lastUpdate=now
  }
  try{return await catchUpAsync(w,prefs,at,progress)}
  finally{page?.remove()}
}
