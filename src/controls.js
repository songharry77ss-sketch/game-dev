// A finger and a physical key can hold the same action independently.
// Treat the deploy button as one more source, never as a delayed key-up.
export function controls(){
  const keyboard=new Set(), touches=new Map(),forward=new Map(),sprint=new Set()
  let pulse=null,timer
  return {
    down(code){keyboard.add(code)},
    up(code){keyboard.delete(code)},
    press(id,code,y){
      touches.set(id,code)
      if(code==='KeyW'&&Number.isFinite(y))forward.set(id,y)
    },
    slide(id,y){
      if(!forward.has(id))return
      const rise=forward.get(id)-y
      if(rise>=31)sprint.add(id)
      if(rise<18)sprint.delete(id)
    },
    release(id){touches.delete(id);forward.delete(id);sprint.delete(id)},
    pulse(code,ms){
      clearTimeout(timer)
      pulse=code
      timer=setTimeout(()=>{pulse=null},ms)
    },
    has(code){
      if(code===pulse||keyboard.has(code))return true
      if(code==='ShiftLeft'&&sprint.size)return true
      for(const value of touches.values())if(value===code)return true
      return false
    },
    clear(){
      keyboard.clear()
      touches.clear()
      forward.clear()
      sprint.clear()
      clearTimeout(timer)
      pulse=null
    }
  }
}
