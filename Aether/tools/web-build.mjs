import {createHash} from 'node:crypto'
import {copyFileSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const from=join(root,'public')
const sha=bytes=>createHash('sha256').update(bytes).digest('base64')

// The original art and sound sessions stay in the workspace. Serve only
// assets actually referenced by the final entry and the install metadata.
export function webBuild(){
  return {
    name:'aether-static-release',apply:'build',enforce:'post',
    writeBundle(options,bundle){
      const dir=options.dir
      const chunks=Object.values(bundle).filter(e=>e.type==='chunk').map(e=>e.code).join('\n')
      const files=new Set(['Galmuri-LICENSE.txt','aether.webmanifest','aether-touch.png'])
      const manifest=JSON.parse(readFileSync(join(from,'aether.webmanifest'),'utf8'))
      for(const icon of manifest.icons)files.add(icon.src.slice(2))
      for(const name of readdirSync(from)){
        if(/\.(?:png|webp|mp3|jpe?g|svg|ico|woff2)$/.test(name)&&chunks.includes('./'+name))files.add(name)
      }
      for(const name of files){
        if(!/^[\w.-]+$/.test(name))throw Error('Unexpected public filename: '+name)
        copyFileSync(join(from,name),join(dir,name))
      }
      for(const item of Object.values(bundle))if(!item.fileName.endsWith('.map'))files.add(item.fileName)
      if(!files.has('index.html'))throw Error('Missing game entry')
      const template=readFileSync(join(root,'tools/offline-worker.js'),'utf8')
      const entries=[...files].sort().map(name=>[name,'sha256-'+sha(readFileSync(join(dir,name)))])
      const id=createHash('sha256').update(template).update(JSON.stringify(entries)).digest('hex').slice(0,20)
      const page=join(dir,'index.html')
      const bytes=[...files].reduce((n,name)=>n+readFileSync(join(dir,name)).length,0)
      const marker='<meta name="aether-release" content="'+id+'" data-size="'+Math.ceil(bytes/1e6)+'">'
      writeFileSync(page,readFileSync(page,'utf8').replace('</head>',marker+'\n</head>'))
      entries.find(([name])=>name==='index.html')[1]='sha256-'+sha(readFileSync(page))
      writeFileSync(join(dir,'aether-sw.js'),'const releaseId='+JSON.stringify(id)+',shellFiles='+JSON.stringify(entries)+';\n'+template)
      console.log('Offline release '+id+' · '+entries.length+' files · '+(bytes/1e6).toFixed(1)+' MB')
    }
  }
}
