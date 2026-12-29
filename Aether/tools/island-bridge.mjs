import {randomUUID} from 'node:crypto'
import {networkInterfaces} from 'node:os'
import {islandModel,modelName} from './local-model.mjs'
import {promptFor} from './island-prompt.mjs'

export function createBridge(model=islandModel()){
  const ticket=randomUUID()
  const local=new Set(['localhost','127.0.0.1',...Object.values(networkInterfaces()).flat()
    .filter(x=>x.family==='IPv4'&&/^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>x.address)])
  const quota=new Map()
  const open=req=>{
    const host=req.headers.host||''
    return host===host.split(':')[0]+':'+req.socket.localPort&&local.has(host.split(':')[0])&&
      (!req.headers.origin||req.headers.origin==='http://'+host)&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')
  }
  let available=false
  async function warm(){
    try{
      const device=await model.ready()
      if(device)console.log('주민 대화 준비 완료 · '+modelName+' · '+device)
      available=true
    }catch(e){available=false;console.warn('기본 주민 행동으로 진행합니다.',e.message)}
  }
  async function handle(req,res){
    const send=(code,value)=>{if(!res.destroyed)res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'}).end(JSON.stringify(value))}
    if(!open(req))return send(403,{})
    if(req.method==='HEAD'){
      if(!model.running)void warm()
      res.setHeader('X-Island-Model',model.running&&available?ticket:'starting')
      return send(200,{})
    }
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||req.headers['x-island-model']!==ticket||
      req.headers['content-type']!=='application/json')return send(403,{})
    const size=Number(req.headers['content-length'])
    if(!Number.isInteger(size)||size<2||size>7200)return send(413,{})
    const now=Date.now(),ip=req.socket.remoteAddress
    for(const [key,until] of quota)if(until<now)quota.delete(key)
    if(quota.has(ip)||model.busy>=2)return send(429,{})
    quota.set(ip,now+450)
    const controller=new AbortController()
    res.on('close',()=>{if(!res.writableEnded)controller.abort()})
    let query
    try{
      const chunks=[]
      for await(const block of req)chunks.push(block)
      query=promptFor(JSON.parse(Buffer.concat(chunks).toString('utf8')))
    }catch{return send(400,{})}
    try{
      const started=Date.now()
      const answer=await model.generate(query.request,controller.signal)
      try{return send(200,query.decode(answer))}catch{
        if(Date.now()-started>=2500||model.busy||controller.signal.aborted)return send(503,{})
        const retry={...query.request,temperature:.79,messages:[...query.request.messages,
          {role:'user',content:'직전의 초안 대신 구체적인 사물이나 움직임을 표현해. 새로운 대사는 14자 안에서 완결하고 문장 끝에 마침표 또는 물음표를 붙여.'}]}
        return send(200,query.decode(await model.generate(retry,controller.signal)))
      }
    }catch{return send(503,{})}
  }
  return {warm,handle,close:()=>model.close()}
}
