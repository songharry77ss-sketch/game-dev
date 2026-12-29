import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
const exe=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const b=await chromium.launch(existsSync(exe)?{executablePath:exe}:{})
try{
 const page=await b.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:375,height:812}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(new URL('../게시용 안내.html',import.meta.url).href)
 await page.getByText('가온의 첫 기도 · 두 가지 대답',{exact:true}).tap()
 await page.getByRole('heading',{name:'가온의 첫 기도'}).waitFor()
 const snap=async n=>page.screenshot({path:'studio/turns/first-poll/'+n+'.png'})
 await snap('phone-vote')
 await page.locator('#trial summary').tap()
 await snap('phone-trial')
 await page.setViewportSize({width:1280,height:720})
 await page.locator('#grant summary').tap()
 await page.locator('#grant').evaluate(n=>n.scrollIntoView())
 await snap('desktop-grant')
 assert.deepEqual(errors,[])
 console.log('Gallery touch, trial, grant and offline navigation passed')
}finally{await b.close()}
