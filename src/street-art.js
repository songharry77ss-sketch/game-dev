import {LoadingManager,TextureLoader} from 'three'

export class ArrivalError extends Error{
  constructor(code,message,cause){
    super(message,{cause})
    this.code=code
  }
}

// Only the street textures share this manager. The sky has a solid-colour
// fallback. A missing street atlas would leave people or roads untextured.
export const streetArt=new LoadingManager()
export const textures=new TextureLoader(streetArt)
export function streetReady(){
  const ready=new Promise((resolve,reject)=>{
    let timer
    function finish(error){
      clearTimeout(timer)
      streetArt.onLoad=streetArt.onProgress=streetArt.onError=undefined
      if(error)reject(error)
      else resolve()
    }
    function watch(){
      clearTimeout(timer)
      timer=setTimeout(()=>finish(new ArrivalError('art-timeout','거리 이미지 로딩이 지연되고 있습니다. 연결을 확인해 주세요.')),45_000)
    }
    streetArt.onProgress=watch
    streetArt.onLoad=()=>finish()
    streetArt.onError=url=>{
      if(/\.hdr(?:$|[?#])/i.test(url)||url.startsWith('data:application/octet-stream'))return
      finish(new ArrivalError('art','거리 이미지를 불러오지 못했습니다. 연결을 확인해 주세요.'))
    }
    watch()
  })
  // Images can fail before prepare() starts awaiting this promise.
  ready.catch(()=>{})
  return ready
}
