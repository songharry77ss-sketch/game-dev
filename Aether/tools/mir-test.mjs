import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {SAVE_KEY,defaults,pack,unpack} from '../src/save.js'
import {createWorld,advance} from '../src/sim.js'
const url=!process.argv[2]||process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true})
page.setDefaultTimeout(14000)
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message.slice(0,180),e.stack?.split('\n')[1]?.slice(0,105))})
const base=createWorld(608)
advance(base,622)
await page.addInitScript(([key,save])=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,save)
  let now=1000
  const q=[]
  performance.now=()=>now
  window.requestAnimationFrame=f=>q.push(f)
  window.go=secs=>{while(secs>.00001){
    const d=Math.min(.125,secs)
    now+=1000*d
    q.splice(0).forEach(f=>f(now))
    secs-=d
  }}
},[SAVE_KEY,pack(base,{...defaults,name:'남겨 둔 섬',music:false,sfx:false,offline:false,paused:true})])
const root=page.locator('#roads')
const tick=t=>page.evaluate(t=>window.go(t),t)
const tap=async k=>{await root.locator('[data-mir="'+k+'"]').tap();await tick(.15)}
const dir='studio/observe/'
mkdirSync(dir,{recursive:true})
const snap=async name=>{
  await page.screenshot({path:dir+'mir-'+name+'.png'})
  const text=(await root.innerText()).replaceAll('\n',' / ')
  console.log(name,text.slice(0,125))
  if(errors.length)throw Error(errors[0])
  return text
}
try{
  await page.goto(url+'#mir',{timeout:60000})
  await root.waitFor()
  await page.waitForTimeout(390)
  await tick(2.5)
  if(await root.getAttribute('data-scene')==='mir-intro'){
    await snap('promise')
    await tick(4.1)
    await snap('strike')
    await tick(3)
  }
  const saved=await readSlot(page)
  const check=async expected=>{
    assert.equal(await root.getAttribute('data-scene'),'mir-'+expected)
    assert.deepEqual(await root.evaluate(el=>[...el.querySelectorAll('button')].filter(b=>{
      const r=b.getBoundingClientRect()
      return r.width&&(r.top<0||r.left<0||r.right>innerWidth+1||r.bottom>innerHeight+1||
        b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)
    }).map(b=>b.innerText)),[])
  }
  const size=async(width,height)=>{
    await page.setViewportSize({width,height})
    await page.waitForTimeout(100)
    await tick(.28)
  }
  const download=async n=>{
    const [d]=await Promise.all([page.waitForEvent('download'),tap('share')])
    await d.saveAs(dir+'mir-card'+n+'.png')
    const png=readFileSync(await d.path())
    assert.equal(png.readUInt32BE(16),1080)
    assert.equal(png.readUInt32BE(20),1920)
    assert.ok(png.length>50000)
  }
  await snap('choices')
  await check('choice')
  for(const [width,height] of [[320,568],[740,360],[1410,790],[390,844]]){
    await size(width,height)
    if(width!==390)await snap('choice-'+width)
    await check('choice')
  }
  await tap('care');await tick(1.8);await snap('tend')
  assert.match(await root.innerText(),/아린[\s\S]*물도/)
  await tick(2);await snap('thanks')
  assert.match(await root.innerText(),/미르[\s\S]*고마워/)
  await tick(2);await snap('friend')
  assert.match(await root.innerText(),/단우[\s\S]*놓이네/)
  await tick(2);await snap('after')
  await check('after')
  await tap('next');await tick(.8);await snap('pair')
  await check('pair')
  await tap('next');await page.waitForTimeout(240);await tick(.6);await snap('child')
  await check('end')
  assert.match(await root.innerText(),/다솜/)
  assert.doesNotMatch(await root.innerText(),/은별/)
  await download(1)
  await tap('later');await tick(.32)
  await snap('promise-start')
  await check('promise')
  await tick(6.4);assert.match(await snap('promise-kept'),/곁을 지킬게/)
  await tap('next');await tick(.75)
  await check('later')
  assert.match(await snap('promise-steps'),/약초꾼/)
  await tap('again');await tap('bolt');await tick(.05);await snap('bolt')
  await tick(2.5)
  assert.match(await snap('grief'),/미르와 나눈 이야기가 그리워/)
  await tap('skip');await check('after')
  assert.match(await root.innerText(),/세상을 떠났습니다/)
  await tap('next');await tick(1.2)
  assert.match(await snap('yeoul'),/여울/)
  await tap('next');await tick(1.5)
  assert.match(await snap('eunbyeol'),/은별/)
  await download(2)
  await tap('later');await tick(2)
  await check('later')
  assert.match(await snap('steps-eunbyeol'),/은별/)
  await size(1370,790)
  await tap('again');await tap('bless');await tick(.45);await snap('bless')
  await tick(6);await check('after')
  assert.match(await root.innerText(),/일찍 퇴원/)
  await tap('next');await tick(1);await snap('danwoo')
  await tap('next');await tick(1)
  assert.match(await snap('all'),/3 \/ 3/)
  assert.deepEqual(await root.locator('.mirLedger b').allTextContents(),['다솜','다솜','은별'])
  await download(3)
  for(const [width,height] of [[740,360],[320,568],[390,844]]){
    await size(width,height);await snap('end-'+width);await check('end')
  }
  await tap('later');await tick(.5)
  await check('later')
  await snap('steps-dasom')
  await tick(5.8)
  await page.keyboard.press('Escape');await tick(.24)
  assert.ok(await root.isHidden())
  assert.equal(await readSlot(page),saved)
  for(const width of [320,390,1366]){
    await size(width,width>600?768:720)
    const button=page.locator('.storyLinks button')
    await button.waitFor({state:'visible'})
    const bounds=await button.boundingBox()
    assert.ok(bounds.x+bounds.width<=width)
    if(width<600)assert.ok(bounds.x+bounds.width<=(await page.locator('.rail').boundingBox()).x,'story overlap')
    await page.screenshot({path:dir+'mir-hud-'+width+'.png'})
  }
  await page.locator('.storyLinks button').tap()
  await page.locator('.mirGate').tap();await tick(.5);await tap('skip')
  await check('choice')
  await root.locator('[data-road=leave]').first().click();await tick(.3)
  await page.locator('.storyLinks button').tap()
  await page.locator('.pathGate').click();await tick(.35)
  await root.locator('[data-road=watch]').click();await tick(4.8)
  assert.equal(await root.getAttribute('data-scene'),'news')
  await page.keyboard.press('Escape');await tick(.22)
  assert.equal(await readSlot(page),saved)
  await page.goto(url);await tick(.5)
  assert.deepEqual(unpack(await readSlot(page)).w,base)
  assert.deepEqual(errors,[])
  console.log('Mir: care, bolt, blessing, three cards, switch to Eunwoo and island reload passed.')
}finally{await browser.close()}
