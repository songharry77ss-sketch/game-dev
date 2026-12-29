import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
// Render the game at a fixed update cadence. Commands go through the same input path as play.
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
const p=await browser.newPage({viewport:{width:1080,height:720}});
await p.addInitScript(()=>{
  window.requestAnimationFrame=()=>1;
  let s=1836;Math.random=()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)
});
p.on('pageerror',e=>console.error(e));
await p.goto(new URL('../MIRA.html',import.meta.url).href);
await p.waitForFunction('ready && Object.keys(rig.poses).length===18',null,{polling:100});
const fps=24;
const pipe=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-r',String(fps),'-i','pipe:0','-c:v','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart','MIRA-motion.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']});
const done=once(pipe,'exit');
try{
 await p.evaluate(()=>{config.muted=true;sound.setMuted(true);document.getAnimations().forEach(a=>a.cancel())});
 for(let i=0;i<fps*15;i++){
  await p.evaluate(i=>{
    const commands={36:'왼쪽으로 가',101:'머리 정리해',157:'낮잠 자',236:'일어나',305:'손 흔들어'};
    if(commands[i]){field.value=commands[i];form.requestSubmit()}
    loop(prev+1000/24);
    $('playerline').classList.toggle('visible',Object.keys(commands).some(n=>i>=n&&i-n<28));
  },i);
  const jpg=await p.screenshot({type:'jpeg',quality:95});
  if(!pipe.stdin.write(jpg))await once(pipe.stdin,'drain');
 }
}finally{pipe.stdin.end();await browser.close()}
console.log('video exit code',await done)
