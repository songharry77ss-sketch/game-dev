import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
const path=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(path)?{executablePath:path}:{})
const url=process.argv[2]||new URL('../에테르 섬.html',import.meta.url).href
mkdirSync('preview',{recursive:true})
const page=await browser.newPage()
page.on('pageerror',e=>console.error(e.stack?.slice(0,1200)))
page.on('console',e=>{if(['error','warning'].includes(e.type()))console.log(e.type(),e.text().slice(0,600))})
await page.setViewportSize({width:1440,height:900})
await page.goto(url)
await page.waitForTimeout(1200)
async function snap(id){await page.waitForTimeout(250);await page.screenshot({path:'preview/'+id+'.png'})}
await snap('island')
const click=async a=>page.locator('[data-act="'+a+'"]').first().click({timeout:3500})
console.log(await page.locator('#hud').innerText())
for(const [w,h,id] of [[390,844,'mobile'],[844,390,'wide'],[1280,720,'laptop'],[1024,768,'tablet']]){
  await page.setViewportSize({width:w,height:h})
  await snap(id)
}
await click('civ');await snap('civ')
await click('close');await click('people');await click('person:2');await snap('profile')
await page.setViewportSize({width:375,height:667});await snap('profileSmall')
await browser.close()
