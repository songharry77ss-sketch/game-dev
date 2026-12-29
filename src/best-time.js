export function clock(seconds){
  const ticks=Math.round(seconds*100)
  return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0')
}

function browserStorage(){
  try{return globalThis.window?.localStorage??null}
  catch{return null}
}

function readSeconds(value){
  if(typeof value==='string'){
    const text=value.trim()
    if(!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text))return null
    value=Number(text)
  }
  return Number.isFinite(value)&&value>0 ? value : null
}

export function bestTime(key,storage=browserStorage()){
  let best=null,saved=false
  function refresh(){
    saved=false
    if(!storage)return false
    let stored
    try{stored=readSeconds(storage.getItem(key))}
    catch{return false}
    if(stored!==null&&(best===null||stored<best))best=stored
    saved=stored===best
    return true
  }
  function submit(seconds){
    // A second tab may have finished since the race started. Do not
    // overwrite a result that cannot be read, even if writes are allowed.
    const readable=refresh(),time=readSeconds(seconds)
    if(time===null||best!==null&&time>=best)return false
    best=time
    if(readable){
      try{storage.setItem(key,String(best));saved=true}
      catch{saved=false}
    }
    return true
  }
  refresh()
  return {refresh,submit,get best(){return best},get saved(){return saved}}
}
