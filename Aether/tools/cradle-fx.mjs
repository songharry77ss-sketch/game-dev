// The map owns the welcome effect, so use a canvas in a new browser context.
// With no arguments run against an isolated local Vite server.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser,server
try{
  const supplied=process.argv[2]
  if(supplied&&!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(supplied))throw Error('Use the local development server')
  if(!supplied){
    server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5486,strictPort:true,hmr:false}})
    await server.listen()
  }
  const base=supplied||server.resolvedUrls.local[0]
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await page.route(base+'fx-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas width=128 height=128></canvas>'}))
  await page.goto(base+'fx-test')
  const results=await page.evaluate(async()=>{
    const {Island}=await import('/src/map.js')
    const {advance,answerPrayer,createWorld,upgrade}=await import('/src/sim.js')
    const canvas=document.querySelector('canvas')
    const island=new Island(canvas,()=>{})
    const w=advance(createWorld(228),14)
    answerPrayer(w,9,'grant')
    advance(w,107)
    upgrade(w,'clinic')
    advance(w,121)
    island.sync(w,false)
    island.movePeople(w,.125,.125)
    const mother=island.people.get(4)
    const square=[mother.x,mother.y]
    advance(w,1)
    island.sync(w)
    island.movePeople(w,.125,.125)
    const child=island.people.get(25),seat=child.careSeat
    const fx=island.fx
    fx.step(.4)
    const paint=(zoom,quiet=false)=>{
      const c=document.createElement('canvas')
      c.width=c.height=160
      const ctx=c.getContext('2d')
      ctx.setTransform(zoom,0,0,zoom,80-zoom*child.x,80-zoom*child.y)
      fx.draw(ctx,zoom,null,quiet)
      return ctx.getImageData(0,0,160,160).data.some(v=>v>0)
    }
    const result={square,seat:[seat.x,seat.y],point:[child.x,child.y],events:fx.all,
      on:paint(1),off:paint(1,true),zoom:paint(3)}
    fx.step(2)
    result.done=!fx.all.length
    return result
  })
  assert.deepEqual(results.point,results.seat)
  assert.notDeepEqual(results.square,results.point)
  assert.equal(results.events.length,1)
  assert.equal(results.events[0].id,'arrival')
  assert.deepEqual([results.events[0].x,results.events[0].y],results.seat)
  assert.ok(results.on&&!results.off&&!results.zoom&&results.done)
  console.log('Arrival checks passed',results)
}finally{
  await browser?.close()
  await server?.close()
}
