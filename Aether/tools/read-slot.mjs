import {SAVE_KEY} from '../src/save.js'

// Read behind any commit that a click just queued. Avoid timeouts tied to
// the frame rate, and never write to the player's slot from this helper.
export function readSlot(page){
  return page.evaluate(key=>{
    const read=()=>localStorage.getItem(key)
    return navigator.locks?navigator.locks.request(key,{mode:'shared'},read):read()
  },SAVE_KEY)
}
