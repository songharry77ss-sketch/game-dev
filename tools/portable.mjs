// Embed the built scene and its licensed assets into a single offline HTML file.
import {readFileSync,writeFileSync} from 'node:fs'
const text=name=>readFileSync('dist'+name,'utf8')
const mime={svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',json:'application/json',txt:'text/plain;charset=utf-8',woff2:'font/woff2'}
const embed=name=>'data:'+mime[name.slice(name.lastIndexOf('.')+1)]+';base64,'+readFileSync('dist'+name).toString('base64')
let html=text('/index.html')
html=html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/,(_,path)=>{
  const script=text(path).replace(/\/(?:seoul\.json|g\.svg|sky\.hdr|(?:ads|shops|residents)\.png|pave-(?:diff|nor_gl|arm)\.jpg|road\.jpg)(?=["'`])/g,embed)
  return '<script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script>'
})
html=html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/,(_,path)=>{
  const sheet=text(path).replace(/\/assets\/[a-zA-Z0-9_.-]+\.woff2/g,embed)
  return '<style>'+sheet+'</style>'
})
html=html.replace(/(src|href)="(\/(?:g\.svg|arrival\.jpg|seoul\.json|notices\.txt))"/g,(_,kind,name)=>kind+'="'+embed(name)+'"')
if(/(?:src|href)="\//.test(html))throw new Error('Unbundled local file reference')
writeFileSync('강남 드라이브.html',html)
console.log('강남 드라이브.html · '+Math.round(Buffer.byteLength(html)/1048576)+' MiB')
