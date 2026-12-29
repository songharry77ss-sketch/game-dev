import {chromium} from 'playwright';
import {fileURLToPath} from 'node:url';
import {mkdirSync} from 'node:fs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
mkdirSync('check',{recursive:true});
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
try{
await Promise.all([[1440,900,'screen'],[390,844,'phone'],[1280,720,'pc'],[844,390,'wide'],[360,720,'compact'],[1366,768,'desktop']].filter(([,,n])=>!process.argv[2]||process.argv.slice(2).includes(n)).map(async([width,height,n])=>{
 const p=await browser.newPage({viewport:{width,height},hasTouch:width<=844,isMobile:width<=844});
 p.on('pageerror',e=>console.error('ERROR',n,e));
 p.on('console',e=>{if(e.type()==='error'||e.type()==='warning')console.log(n,e.text().slice(0,350))});
 await p.goto(new URL('../MIRA.html'+(n==='desktop'?'?desktop=1':''),import.meta.url).href);
 await p.waitForFunction('window.MiraMind && typeof ready!=="undefined" && ready && t>1.12',null,{timeout:20000});
 console.log(n,await p.evaluate(()=>[!!rig.gl,t,view,rig.current,$('line').innerText].join('|')));
 await p.screenshot({path:'check/'+n+'.jpg',quality:94});
 await p.close()
}))
} finally{await browser.close()}

