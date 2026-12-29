// Standalone art and cache regression checks for the cultivated eras.
// Uses a blank Vite page with no running game and no saved worlds.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({server:{host:'127.0.0.1',port:5465,strictPort:true,watch:null,hmr:false},logLevel:'error'})
const file=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
let browser
try{
  await server.listen()
  browser=await chromium.launch(existsSync(file)?{executablePath:file}:{})
  const page=await browser.newPage({viewport:{width:1160,height:930}})
  await page.route('**/blank.html',route=>route.fulfill({contentType:'text/html',body:'<body style="margin:0"><canvas width=1160 height=930></canvas></body>'}))
  await page.goto(server.resolvedUrls.local[0]+'blank.html')
  const result=await page.evaluate(async()=>{
    const {cultivatedField:render}=await import('/src/fieldArt.js')
    const view=document.querySelector('canvas').getContext('2d')
    const h={plot:{stage:'fallow',progress:0}}
    const ref=render(h,0,1,true).toDataURL()
    view.fillStyle='#666b44'
    view.fillRect(0,0,1160,930)
    const rows=[1,4,7,8,9], cols=[0,.13,.67,1], images=new Set()
    for(const [row,era] of rows.entries()){
      for(const [col,progress] of cols.entries()){
        h.plot={stage:progress===0?'fallow':progress===1?'ripe':'growing',progress}
        const near=render(h,0,era,true),far=render(h,0,era)
        if(render(h,0,era,true)!==near||render(h,0,era)!==far||near.width!==640||far.width!==200)throw Error('tile cache')
        images.add(near.toDataURL())
        view.drawImage(near,col*290+5,row*186-30,280,224)
      }
    }
    h.plot={stage:'fallow',progress:0}
    return {distinct:images.size,stable:ref===render(h,0,1,true).toDataURL()}
  })
  assert.deepEqual(result,{distinct:20,stable:true})
  mkdirSync('studio/turns',{recursive:true})
  await page.screenshot({path:'studio/turns/field-atlas.jpg',type:'jpeg',quality:96})
  console.log('Five eras x four stages, near and far cache, identical rerender after eviction',result)
}finally{await browser?.close();await server.close()}
