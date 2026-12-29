import {readSlot} from './read-slot.mjs'
// Offline browser fixture. All choices, saves and reloads use an isolated context.
import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {createWorld,advance,cast} from '../src/sim.js'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const bin=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const b=await chromium.launch(existsSync(bin)?{executablePath:bin}:{})
const source=process.argv[2]
const server=source?null:await createServer({server:{host:'127.0.0.1',port:5493,watch:null,hmr:false},logLevel:'error'})
if(server)await server.listen()
const url=source==='portable'?new URL('../에테르 섬.html',import.meta.url).href:source||server.resolvedUrls.local[0]
const output='studio/observe/'
mkdirSync(output,{recursive:true})
const w=createWorld(277)
advance(w,17)
assert.equal(w.people.find(p=>p.id===10).links[0].id,13)
assert.ok(cast(w,'bolt',10).ok)
const input=pack(w,{...defaults,music:false,sfx:false,paused:true})
const errors=[]
try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  p.setDefaultTimeout(30000)
  p.setDefaultNavigationTimeout(75000)
  p.on('pageerror',e=>errors.push(String(e).slice(0,120)))
  await p.addInitScript(([key,value])=>{if(!localStorage.getItem(key))localStorage.setItem(key,value)},[SAVE_KEY,input])
  await p.goto(url)
  const tap=id=>p.locator('[data-act="'+id+'"]').first().tap()
  const snap=async id=>{
    await p.waitForTimeout(320)
    await p.screenshot({path:output+id+'.png'})
  }
  const stored=async()=>unpack(await readSlot(p)).w
  await tap('people')
  await p.waitForFunction(()=>[...document.querySelectorAll('#members .portrait')].filter(c=>c.mood).length>=4)
  await snap('roster')
  await tap('person:10')
  await p.waitForFunction(()=>document.querySelector('.profile canvas')?.mood==='hurt')
  await tap('daily:10')
  await snap('portrait-injured')
  await tap('witness:10')
  await p.locator('#witness').waitFor({state:'visible'})
  await tap('foresight')
  assert.match(await p.locator('#fates .bolt').innerText(),/사망/)
  await tap('enact:bolt:10')
  await p.locator('#survivors').waitFor({state:'visible'})
  await p.waitForFunction(()=>document.querySelector('.profile canvas.departed')?.pose)
  await snap('memorial')
  assert.equal((await stored()).dead[0].diedEra,0)
  assert.match(await p.locator('#basic').innerText(),/구석기/)
  assert.equal(await p.locator('#survivors [data-act="witness:13"]').count(),1)
  await p.reload()
  await tap('people');await tap('members:dead');await tap('person:10')
  await p.locator('#survivors [data-act="witness:13"]').tap()
  await p.locator('#witness').waitFor({state:'visible'})
  assert.equal(await p.locator('.byline b').textContent(),'단우')
  await snap('bereaved')
  await tap('daily:13')
  await snap('missed')
  assert.match(await p.locator('#soulDetails').innerText(),/미르/)
  assert.match(await p.locator('#soulDetails').innerText(),/애도/)
  assert.ok(await p.locator('.content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await p.locator('#motive [data-act="person:10"]').tap()
  assert.match(await p.locator('#basic').innerText(),/구석기/)
  await tap('close');await tap('depart')
  await p.setViewportSize({width:1390,height:800})
  await tap('people');await tap('members:dead');await tap('person:10')
  await snap('memorial-pc')
  assert.deepEqual(errors,[])
  console.log('Passed: live portraits, fatal choice, saved era, named survivor grief, reload, no page errors')
}finally{await b.close();await server?.close()}
