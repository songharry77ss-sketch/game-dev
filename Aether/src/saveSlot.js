import { SAVE_KEY } from './save.js'

function unchangedPause(a,b){
  if(!a||!b)return false
  try{
    const left=JSON.parse(a),right=JSON.parse(b)
    if(left?.prefs?.paused!==true||right?.prefs?.paused!==true||
      !Number.isFinite(left.at)||!Number.isFinite(right.at))return false
    right.at=left.at
    return JSON.stringify(left)===JSON.stringify(right)
  }catch{return false}
}

// Compare the entire snapshot. Two tabs can save in the same millisecond,
// and imported saves can predate the world that they replace.
export function createSaveSlot(expected,notify,locks=globalThis.navigator?.locks){
  let pending=null,waiting=false,owned=false
  function state(){
    try{
      const stored=localStorage.getItem(SAVE_KEY)??null
      if(stored===expected)return 'current'
      // A paused owner's periodic timestamp alone is not another move.
      if(!unchangedPause(expected,stored))return 'conflict'
      expected=stored
      return 'current'
    }catch{return 'unavailable'}
  }
  function flush(){
    if(pending===null)return
    const next=pending
    pending=null
    const result=state()
    if(result!=='current'){notify(result);return}
    try{
      localStorage.setItem(SAVE_KEY,next)
      expected=next
      owned=true
    }catch{notify('unavailable');return}
    notify('saved')
  }
  function write(raw,closing=false){
    pending=raw
    // Page dismissal cannot wait for another task to run.
    if(closing||!locks){flush();return}
    if(waiting)return
    waiting=true
    // Serialize the re-read and commit across tabs when Web Locks exists.
    const commit=()=>{waiting=false;flush()}
    try{locks.request(SAVE_KEY,commit).catch(()=>{if(waiting)commit()})}
    catch{commit()}
  }
  return {
    state,write,
    get active(){return owned||pending!==null},
    reset(raw){pending=null;owned=false;expected=raw}
  }
}
