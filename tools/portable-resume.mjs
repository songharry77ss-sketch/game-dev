// Carry only the single-file game into an empty folder. Restart Chrome
// twice with a disposable profile. No clock, progress or save injection.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'

const output=resolve('tools/portable-resume')
mkdirSync(output,{recursive:true})
const source='강남 드라이브.html'
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const game=hash(source)
const parent=realpathSync(tmpdir())
const scratch=mkdtempSync(join(parent,'gangnam-resume-'))
const folder=join(scratch,'강남역 11번 출구')
const standalone=join(folder,source)
const url=pathToFileURL(standalone).href
const log={game,files:{},runs:[]}
const expected='래퍼 여울'
const errors=[]
let quote
try{
  mkdirSync(folder)
  copyFileSync(source,standalone)
  assert.equal(game,hash(standalone))
  for(const run of ['walk','reopen','cleared']){
    const start=Date.now()
    const context=await chromium.launchPersistentContext(join(scratch,'profile'),{
      channel:'chrome',headless:true,timeout:90000,offline:true,acceptDownloads:true,
      viewport:{width:1366,height:768},reducedMotion:'reduce',args:['--mute-audio']
    })
    try{
      const page=context.pages()[0]||await context.newPage()
      page.setDefaultTimeout(60000)
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
      page.on('request',r=>{
        if(/^(https?:|file:)/.test(r.url())&&r.url()!==url)errors.push(r.url())
      })
      const press=k=>page.keyboard.press(k)
      const shot=async name=>{
        const file=join(output,name+'.jpg')
        await page.screenshot({path:file,quality:94})
        log.files[name]=hash(file)
      }
      await page.goto(url)
      await page.locator('#loader').waitFor({state:'hidden'})
      if(run==='walk'){
        await press('p')
        await page.waitForTimeout(3550)
        await page.keyboard.down('w')
        await page.locator('#talk:visible strong').filter({hasText:expected}).waitFor({timeout:15000})
        await page.keyboard.up('w')
        await page.waitForTimeout(340)
        await press('e')
        await page.locator('#together').waitFor()
        assert.equal(await page.innerText('#dialogue b'),expected)
        await press('q')
        await page.locator('#together[data-walking]').waitFor()
        await press('c')
        await page.keyboard.down('w')
        await page.locator('#walkGoal').filter({hasText:'산책 완료'}).waitFor({timeout:32000})
        await page.keyboard.up('w')
        quote=await page.innerText('#dialogue span')
        assert.ok(quote.length>10)
        assert.equal(await page.innerText('#dialogue b'),expected)
        await shot('story')
        await press('q')
      }
      await press('j')
      await page.locator('#journalPage').waitFor()
      const stories=page.locator('#residents em:visible')
      const count=await stories.count()
      assert.equal(count,run==='cleared'?0:1)
      assert.equal(await page.isVisible('#walkPass'),count===1)
      if(count){
        assert.ok((await stories.first().innerText()).includes(quote))
        await stories.first().scrollIntoViewIfNeeded()
      }
      await shot(run)
      if(run==='reopen'){
        const saving=page.waitForEvent('download')
        await page.click('#walkPass')
        const card=await saving
        assert.equal(card.suggestedFilename(),'Gangnam-11m-1-of-5.jpg')
        const path=join(output,'memory.jpg')
        await card.saveAs(path)
        log.files.memory=hash(path)
        await page.click('#clearBook')
        await page.click('#keepBook')
        assert.equal(await stories.count(),1)
        await page.click('#clearBook')
        await page.click('#confirmClear')
        assert.equal(await stories.count(),0)
      }
      assert.deepEqual(errors,[])
      const result={run,count,ms:Date.now()-start}
      log.runs.push(result)
      console.log(result)
    }finally{
      await context.close()
    }
  }
  assert.deepEqual(readdirSync(folder),[source])
  assert.equal(game,hash(source))
  assert.equal(game,hash(standalone))
  log.quote=quote
  writeFileSync(join(output,'proof.json'),JSON.stringify(log,null,2))
  console.log('PASS standalone file, real-time 11m story, two browser restarts, JPG, cancel and reset',game.slice(0,12))
}finally{
  const real=realpathSync(scratch)
  assert.ok(real===scratch&&dirname(real)===parent&&/^gangnam-resume-[A-Za-z0-9]{6}$/.test(basename(real)))
  rmSync(real,{recursive:true,maxRetries:6,retryDelay:350})
}
