// Carry an ordinary, never-injected world from a PC to a phone and back.
// Inputs are only downloads from this run. Never touches real browser profiles.
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {chromium} from 'playwright'
import {unpack} from '../src/save.js'
import {getPerson} from '../src/sim.js'
import {readSlot} from './read-slot.mjs'

const stamp=new Date().toISOString().replace(/[^\d]/g,'').slice(0,14)
const dir='studio/turns/carry/'+stamp+'/'
await mkdir(dir,{recursive:true})
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
const errors=[]
const pcUrl=new URL('../에테르 섬.html',import.meta.url).href
const phoneUrl='http://127.0.0.1:5275/'
const brief=w=>({at:w.time,food:w.food,faith:w.faith,answers:w.answers})
const state=async p=>unpack(await readSlot(p))

async function client(touch){
  const who=touch?'phone':'pc'
  const page=await browser.newPage({isMobile:touch,hasTouch:touch,acceptDownloads:true,
    viewport:touch?{width:360,height:740}:{width:1366,height:768}})
  page.setDefaultTimeout(20000)
  page.setDefaultNavigationTimeout(70000)
  page.on('pageerror',e=>errors.push(e.message))
  const tap=b=>touch?b.tap():b.click()
  const button=id=>page.locator('[data-act="'+id+'"]:visible').first()
  const act=id=>tap(button(id))
  const snap=async name=>{
    await page.waitForTimeout(290)
    await page.screenshot({path:dir+who+'-'+name+'.png'})
  }
  const visit=async reload=>{
    if(reload)await page.reload()
    else await page.goto(touch?phoneUrl:pcUrl)
    await button('settings').waitFor()
    await page.evaluate(async()=>{await document.fonts.ready})
  }
  const current=()=>state(page)
  const reopen=async expected=>{
    await visit(true)
    const now=await current()
    assert.deepEqual(now.prefs,expected.prefs)
    assert.deepEqual(now.w,expected.w)
  }
  async function download(trigger){
    const [d]=await Promise.all([page.waitForEvent('download'),trigger()])
    return {name:d.suggestedFilename(),buffer:await readFile(await d.path())}
  }
  async function backup(){
    await act('settings')
    const d=await download(()=>act('export'))
    assert.match(d.name,/\.json$/)
    const s=unpack(d.buffer.toString())
    assert.equal(s.prefs.paused,true)
    assert.deepEqual(s.w,(await current()).w)
    await act('close')
    return {...d,mimeType:'application/json'}
  }
  async function restore(file){
    const expected=unpack(file.buffer.toString())
    const previous=await current()
    assert.notDeepEqual(previous.w,expected.w)
    await act('settings')
    await button('import').scrollIntoViewIfNeeded()
    await snap('import-'+(expected.w.answers?'after':'before'))
    for(const accept of [false,true]){
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),act('import')])
      const dialog=page.waitForEvent('dialog').then(async d=>{
        assert.match(d.message(),/바꿀까요/)
        if(accept)await d.accept()
        else await d.dismiss()
      })
      await picker.setFiles(file)
      await dialog
      await page.waitForFunction(()=>!document.getElementById('restore')?.value)
      if(!accept)assert.deepEqual((await current()).w,previous.w)
    }
    await reopen(expected)
    await snap('returned-'+(expected.w.answers?'after':'before'))
  }
  async function reply(id,kind){
    if(touch)for(const [width,height] of [[320,568],[375,667],[390,844],[412,915],[768,1024],[360,740]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(220)
      const check=await page.locator('.prayerCall').evaluate(b=>{
        const r=b.getBoundingClientRect(),s=document.querySelector('#status').getBoundingClientRect()
        const onTop=b.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))
        const overlap=Math.min(s.right,r.right)>Math.max(s.left,r.left)&&Math.min(s.bottom,r.bottom)>Math.max(s.top,r.top)
        return {tap:onTop&&r.height>=44,overlap,paused:s.height>0}
      })
      if(!check.tap||check.overlap||!check.paused)await snap('problem-'+width)
      assert.deepEqual(check,{tap:true,overlap:false,paused:true},width+' '+JSON.stringify(check))
    }
    await act('hear:'+id)
    await snap('choice')
    await act('answer:'+kind+':'+id)
    const text=kind==='grant'?'같이 먹자':'남기고 싶었'
    await page.locator('#witness .speech').filter({hasText:text}).waitFor()
    await snap('reply')
    const w=(await current()).w,p=getPerson(w,id)
    assert.equal(w.prayerResponse.kind,kind)
    assert.equal(w.answers,1)
    await act('readLines')
    const row=page.locator('#lines .entry').filter({hasText:text}).last()
    const words=await row.locator('p').innerText()
    await tap(row.locator('[data-reader=card]'))
    const canvas=page.locator('#lines canvas')
    const label=await canvas.getAttribute('aria-label')
    assert.ok(label.includes(p.name)&&label.includes(words))
    const png=await canvas.evaluate(c=>c.toDataURL('image/png').split(',')[1])
    await snap('preview')
    const card=await download(()=>tap(page.locator('#lines [data-reader=save]')))
    assert.ok(card.buffer.equals(Buffer.from(png,'base64')))
    assert.equal(card.buffer.readUInt32BE(16),1080)
    assert.equal(card.buffer.readUInt32BE(20),1350)
    await writeFile(dir+kind+'.png',card.buffer)
    await tap(page.locator('#lines [data-reader=back]'))
    await tap(page.locator('#lines [data-reader=close]'))
    await act('depart')
    const data=await backup()
    const result={name:p.name,words,happiness:p.happiness,...brief(w)}
    console.log(who,kind,result)
    return {data,result}
  }
  await visit(false)
  return {page,tap,button,act,current,backup,restore,reply,snap,reopen}
}
try{
  console.log(dir)
  const pc=await client(false)
  await pc.act('pause')
  await pc.act('settings')
  await pc.page.locator('#worldName').fill('아침의 불씨')
  await pc.page.locator('#worldName').blur()
  await pc.act('close')
  await pc.act('speed:2')
  await pc.page.locator('.prayerCall').waitFor({timeout:45000})
  await pc.act('pause')
  const file=await pc.backup()
  const first=unpack(file.buffer.toString())
  const id=first.w.prayer.personId
  assert.equal(first.prefs.name,'아침의 불씨')
  console.log('paused before the prayer',file.name,id,brief(first.w))
  await pc.reopen(first)
  const phone=await client(true)
  await phone.act('pause')
  await phone.restore(file)
  const left=await pc.reply(id,'grant')
  const right=await phone.reply(id,'trial')
  assert.equal(left.result.name,right.result.name)
  assert.equal(left.result.at,right.result.at)
  assert.equal(right.result.food-left.result.food,35)
  assert.equal(right.result.faith-left.result.faith,25)
  await pc.restore(right.data)
  assert.equal((await pc.current()).w.prayerResponse.kind,'trial')
  await phone.restore(left.data)
  assert.equal((await phone.current()).w.prayerResponse.kind,'grant')
  assert.deepEqual(errors,[])
  await writeFile(dir+'comparison.json',JSON.stringify({start:brief(first.w),grant:left.result,trial:right.result},null,2))
  console.log('Two-way save exchange, cancellation, both outcomes and exact gallery downloads passed')
}finally{await browser.close()}
