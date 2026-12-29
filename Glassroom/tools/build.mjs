import {readFileSync as read,writeFileSync as save,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const text=f=>read(f,'utf8').replace(/^\ufeff/,'');
const data=(f,mime)=>'data:'+mime+';base64,'+read(f).toString('base64');
const sounds=Object.fromEntries(readdirSync('assets/sound').filter(n=>n.endsWith('.mp3')).map(n=>[n,data('assets/sound/'+n,'audio/mpeg')]));
const image=n=>data('assets/'+n+'.webp','image/webp');
const sprites=Object.fromEntries(['normal','fixate','joy','fling','hurt','scream','cling','atrest','lounge','lower','fidget','routine','stride'].map(n=>[n,image(n)]));
const css=text('src/style.css').replace('__NIGHT__',image('night')).replace('__PORTRAIT__',image('portrait')).replace('__FONT__',data('assets/noto.woff2','font/woff2'));
const script=['mind','audio','gait','rig','effects','life','game','motion','input'].map(n=>text('src/'+n+'.js')).join('\n;\n');
new Function(script);
const html=text('src/template.html').replace('<!--ICONS-->',()=>text('src/icons.svg')).replace('/*STYLE*/',()=>css+'\n/*\n'+text('assets/font-license.txt')+'\n*/')
.replace('/*ASSETS*/',()=> 'window.SPRITES='+JSON.stringify(sprites)+';window.SOUNDS='+JSON.stringify(sounds)+';')
.replace('/*CODE*/',()=>script);
save('MIRA.html',html);
console.log('MIRA.html',Math.round(Buffer.byteLength(html)/1024),'KB');


