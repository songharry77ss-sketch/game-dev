// The inference service has no LAN listener. Only the bounded island
// action route in serve.mjs can request text on behalf of a mobile player.
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {randomUUID,createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createReadStream,existsSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
const cwd=fileURLToPath(new URL('../runtime/local/',import.meta.url))
const executable=cwd+'llama-b13747/llama-server.exe'
const gemma=process.env.AETHER_MODEL!=='qwen'
export const modelName=gemma?'Gemma 4 E2B':'Qwen3.5 2B'
const weights=gemma?'gemma-4-E2B-it-Q4_K_M.gguf':'Qwen3.5-2B-Q4_K_M.gguf'
const digest=gemma?'740185b21d22ceb83a11c3aa62ad5842ef32c70f6096d756bbee85a1e4ec34b8':'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223'
async function verify(){
  if(!existsSync(executable)||!existsSync(cwd+weights))throw Error('로컬 모델 파일을 찾지 못했습니다.')
  const hash=createHash('sha256')
  for await(const block of createReadStream(cwd+weights))hash.update(block)
  if(hash.digest('hex')!==digest)throw Error('모델 파일이 손상되었습니다.')
}
const port=()=>new Promise((resolve,reject)=>{
  const probe=createServer()
  probe.on('error',reject)
  probe.listen(0,'127.0.0.1',()=>{
    const {port}=probe.address()
    probe.close(()=>resolve(port))
  })
})
export function islandModel(){
  const key=randomUUID()
  let child,endpoint,starting,verified=false,inFlight=0,timer,closed=false,lastError=0
  const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'}
  const stop=()=>{
    clearTimeout(timer)
    if(child&&child.exitCode===null)child.kill()
    child=null;endpoint=null
  }
  function retire(){
    clearTimeout(timer)
    timer=setTimeout(()=>{if(!inFlight)stop()},180000)
    timer.unref()
  }
  async function launch(cpu){
    const id=await port(),base='http://127.0.0.1:'+id
    if(closed)throw Error('종료')
    const proc=spawn(executable,['-m',weights,'--host','127.0.0.1','--port',String(id),
      '-c','3072','-np','1','--threads','5','--threads-batch','6','-ngl',cpu?'0':'99',
      '--offline','--reasoning','off','--no-webui','--no-slots','--no-context-shift','--jinja',
      '--api-key',key],{cwd,windowsHide:true,stdio:['ignore','ignore','pipe']})
    child=proc
    let err='',exited=false
    proc.stderr.on('data',b=>{err=(err+b.toString()).slice(-1000)})
    const gone=()=>{exited=true;if(child===proc){child=null;endpoint=null}}
    proc.once('error',gone);proc.once('exit',gone)
    const end=Date.now()+55000
    while(Date.now()<end&&!exited&&!closed){
      try{
        const res=await fetch(base+'/health',{headers,signal:AbortSignal.timeout(1200)})
        await res.text()
        if(res.ok){endpoint=base;retire();return cpu?'CPU':'Vulkan'}
      }catch{}
      await delay(280)
    }
    stop()
    throw Error('모델을 시작하지 못했습니다. '+err.replaceAll(key,'***').slice(-350))
  }
  async function ready(){
    if(endpoint)return
    if(starting)return starting
    if(closed||Date.now()-lastError<60000)throw Error('로컬 AI 대기 중')
    starting=(async()=>{
      if(!verified){await verify();verified=true}
      const device=process.env.AETHER_CPU==='1'?'CPU':'Vulkan'
      try{return await launch(device==='CPU')}catch(e){
        if(device==='CPU'||closed)throw e
        console.warn('Vulkan 시작 실패, CPU로 전환합니다.',e.message)
        return launch(true)
      }
    })()
    try{return await starting}catch(e){lastError=Date.now();throw e}finally{starting=null}
  }
  async function generate({messages,schema,temperature=.55,limit=84},signal){
    inFlight++
    try{
      await ready()
      const combined=AbortSignal.timeout(18000)
      const response=await fetch(endpoint+'/v1/chat/completions',{method:'POST',headers,
        signal:signal?AbortSignal.any([signal,combined]):combined,
        body:JSON.stringify({messages,temperature,top_p:.94,top_k:32,max_tokens:limit,
          cache_prompt:true,stream:false,chat_template_kwargs:{enable_thinking:false},
          response_format:{type:'json_schema',json_schema:{name:'island',strict:true,schema}}})})
      if(!response.ok)throw Error('생성 오류 '+response.status+' '+(await response.text()).slice(0,130))
      const result=await response.json()
      const answer=result.choices[0].message.content
      return JSON.parse(answer)
    }finally{inFlight--;if(!closed)retire()}
  }
  process.once('exit',stop)
  return {ready,generate,get busy(){return inFlight},get running(){return !!endpoint},
    close(){closed=true;stop();process.off('exit',stop)}}
}
