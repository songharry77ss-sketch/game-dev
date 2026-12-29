// Optional Windows x64 runtime. Download the exact project versions from upstream.
import {createHash, randomUUID} from 'node:crypto'
import {createReadStream, createWriteStream, existsSync} from 'node:fs'
import {mkdir, rename, unlink, mkdtemp} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
const dir = fileURLToPath(new URL('../runtime/local/',import.meta.url))
const runtime = {
  file:'llama-b13747.zip',
  url:'https://github.com/ggml-org/llama.cpp/releases/download/b13747/llama-b13747-bin-win-vulkan-x64.zip',
  sha:'d59fc922d5e0a133ea489d1167b1887c5b1e890160aa5a9b499b4d7e013b6b62'
}
const models = {
  gemma:{
    file:'gemma-4-E2B-it-Q4_K_M.gguf',
    url:'https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/0314792d7f1f7e229411f620751375812bb9faf2/gemma-4-E2B-it-Q4_K_M.gguf',
    sha:'740185b21d22ceb83a11c3aa62ad5842ef32c70f6096d756bbee85a1e4ec34b8'
  },
  qwen:{
    file:'Qwen3.5-2B-Q4_K_M.gguf',
    url:'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf',
    sha:'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223'
  }
}
async function verify(path, expected) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== expected) throw Error('SHA-256 불일치 — ' + path)
}
async function get({file,url,sha}) {
  const dest = join(dir,file)
  if (existsSync(dest)) {
    console.log('기존 파일 확인 중 — '+file)
    await verify(dest,sha)
    return dest
  }
  console.log('받는 중 — '+file)
  const tmp = dest+'.'+randomUUID()+'.tmp'
  const response = await fetch(url)
  if (response.status!==200 || !response.body) throw Error('HTTP ' + response.status + ' — ' + url)
  try {
    let last = 0
    const stream = createWriteStream(tmp,{flags:'wx'})
    const timer = setInterval(() => {
      const mib = Math.floor(stream.bytesWritten/1048576)
      if (mib>last) console.log(mib+' MiB')
      last=mib
    },5000)
    try { await pipeline(response.body,stream) } finally { clearInterval(timer) }
    await verify(tmp,sha)
    await rename(tmp,dest)
    return dest
  } catch (error) {
    await unlink(tmp).catch(()=>{})
    throw error
  }
}
async function main(){
  if (process.platform!=='win32' || process.arch!=='x64') throw Error('이 로컬 AI 실행기는 Windows x64용입니다.')
  const key = process.argv[2] || 'gemma'
  if (!Object.hasOwn(models,key)) throw Error('gemma 또는 qwen을 선택해 주세요.')
  await mkdir(dir,{recursive:true})
  const zip = await get(runtime)
  const folder = join(dir,'llama-b13747')
  const exe = join(folder,'llama-server.exe')
  if (!existsSync(folder)) {
    const stage = await mkdtemp(join(dir,'llama-tmp-'))
    const run = spawnSync('tar.exe',['-xf',zip,'-C',stage],{stdio:'inherit'})
    if(run.status!==0 || !existsSync(join(stage,'llama-server.exe'))) throw Error('실행기 압축을 풀지 못했습니다. '+stage)
    await rename(stage,folder)
  }
  if (!existsSync(exe)) throw Error('기존 실행기 폴더를 확인하세요. '+folder)
  await get(models[key])
  console.log('로컬 AI 준비 완료 — '+key)
  if (key==='qwen') console.log('Qwen을 사용하려면 AETHER_MODEL 환경변수를 qwen으로 설정하고 실행하세요.')
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
