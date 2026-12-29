import {bestTime} from './best-time.js'
const key='gangnam:relay:v1'

export function makeRelay(actors,storage){
  // Keep live actor references in the route verified by tools/meet-everyone.mjs.
  const order=Object.freeze([actors[2],actors[0],actors[3],actors[4],actors[1]])
  let running=false,count=0,seconds=0,record=false
  const score=bestTime(key,storage)

  function cancel(){
    running=false
    count=seconds=0
    record=false
  }
  function start(){
    cancel()
    score.refresh()
    running=true
  }
  function tick(dt){
    if(running&&Number.isFinite(dt)&&dt>0&&Number.isFinite(seconds+dt))seconds+=dt
  }
  function meet(name){
    if(!running||order[count].name!==name)return false
    if(++count===order.length){
      running=false
      record=score.submit(seconds)
    }
    return true
  }
  return {
    get order(){return order},
    get running(){return running},
    get completed(){return count===order.length},
    get current(){return running?order[count]:null},
    get count(){return count},
    get seconds(){return seconds},
    get best(){return score.best},
    get record(){return record},
    get saved(){return score.saved},
    start,tick,meet,cancel
  }
}
