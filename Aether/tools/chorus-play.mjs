// Exercise real browser decoding, but never change machine sound or access a microphone.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSlot} from './read-slot.mjs'
import {unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
try{
  const portable=process.argv[2]==='portable'
  const url=portable?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[],urls=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.url().endsWith('.mp3'))urls.push(r.url().split('/').at(-1))})
  await p.addInitScript(()=>{
    window.tracks=[]
    const begin=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      begin.apply(this,args)
      window.tracks.push({duration:this.buffer.duration,loop:this.loop,state:this.context.state})
    }
  })
  const tap=act=>p.locator('[data-act="'+act+'"]').first().tap()
  await p.goto(url,{timeout:60000})
  assert.equal(urls.length,0)
  await tap('pause')
  await p.waitForFunction(()=>window.tracks.filter(t=>t.loop).length===2)
  assert(!urls.includes('hearth.mp3'))
  await tap('people');await tap('person:3');await tap('daily:3');await tap('doLife:3:sing')
  assert.equal(unpack(await readSlot(p)).w.people.find(a=>a.id===3).activity,'sing')
  await tap('speed:1')
  await p.waitForFunction(()=>window.tracks.some(t=>!t.loop&&Math.abs(t.duration-12)<.1))
  await tap('pause')
  const plays=await p.evaluate(()=>window.tracks)
  const song=plays.filter(t=>!t.loop&&Math.abs(t.duration-12)<.1)
  assert.equal(song.length,1)
  assert.equal(song[0].state,'running')
  if(!portable)assert.equal(urls.filter(x=>x==='hearth.mp3').length,1)
  assert.deepEqual(errors,[])
  console.log('Chorus started on demand',song,urls)
}finally{await browser.close()}
