import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const root = dirname(fileURLToPath(import.meta.url));
const read = name => readFileSync(resolve(root,name));
const art = (file,type='png')=>'data:image/'+type+';base64,'+read('../Art/'+file).toString('base64');
const content = {css:read('style.css'),chart:read('chart.js'),play:read('play.js'),mark:art('FleetMark.svg','svg+xml'),
  shore:art('Shore.png'),beach:art('Signal.png'),wreck:art('Wreck.png'),voyage:art('Voyage.png')};
const packed = read('shell.html').toString().replace(/@([a-z]+)@/g,(_,name)=>content[name].toString());
writeFileSync(resolve(root,'..','Ithaca.html'),packed);
