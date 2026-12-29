import {readdirSync,readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const members=readdirSync('dist',{recursive:true}).filter(p=>statSync(join('dist',p)).isFile()).map(p=>p.replaceAll('\\','/'))
const bytes=p=>readFileSync(join('dist',p))
const site=bytes('index.html').toString()
const portable=readFileSync('에테르 섬.html','utf8')
const worker=bytes('aether-sw.js').toString()
const license=readFileSync('public/Galmuri-LICENSE.txt')
assert.ok(bytes('Galmuri-LICENSE.txt').equals(license))
assert.ok(portable.includes(license.toString()))
assert.doesNotMatch(portable,/<link[^>]+rel="manifest"|<meta name="aether-release"/)
assert.match(site,/rel="manifest"/)
for(const page of [site,portable]){
  const viewport=page.match(/<meta name="viewport"[^>]*>/i)?.[0]
  assert.ok(viewport)
  assert.doesNotMatch(viewport,/user-scalable\s*=\s*(?:0|no)|maximum-scale\s*=/i)
}
// The game ships as a single entry. No runtime preload helper is needed.
const scripts=members.filter(p=>p.startsWith('assets/')&&p.endsWith('.js'))
assert.equal(scripts.length,1)
assert.doesNotMatch(site,/modulepreload/i)
assert.ok(!bytes(scripts[0]).includes('modulepreload'))
const entries=JSON.parse(worker.match(/^const releaseId="\w+",shellFiles=(.*);/)[1])
assert.deepEqual([...entries.map(([path])=>path),'aether-sw.js'].sort(),members.sort())
let size=0
for(const [name,integrity] of entries){
  const data=bytes(name)
  size+=data.length
  assert.equal('sha256-'+createHash('sha256').update(data).digest('base64'),integrity)
  if(/\.(mp3|woff2|webp|png)$/.test(name)&&(!name.startsWith('aether-')||name==='aether-touch.png')){
    assert.ok(portable.includes(data.toString('base64')),name+' missing from file')
  }
}
const fonts=members.filter(f=>f.endsWith('.woff2'))
assert.equal(fonts.length,2)
const css=bytes(members.find(f=>f.endsWith('.css'))).toString()
for(const f of fonts){
  assert.ok(css.includes(f.split('/').at(-1)))
  const src=f.includes('-Bold-')?'Galmuri11-Bold.woff2':'Galmuri11.woff2'
  assert.ok(bytes(f).equals(readFileSync(join('public',src))))
}
const images=new Set(members.filter(p=>p.endsWith('.png')))
assert.deepEqual(images,new Set(['aether-192.png','aether-512.png','aether-maskable.png','aether-touch.png']))
assert.deepEqual(new Set(members.filter(p=>p.endsWith('.webp'))),new Set(['valley.webp','cottages.webp','relics.webp',
  ...[0,1,2,3,4,6,7,8,9].map(i=>'epoch'+i+'.webp')]))
assert.equal(members.filter(p=>p.endsWith('.mp3')).length,4)
assert.ok(members.every(p=>/\.(?:js|css|webmanifest|html|mp3|png|woff2|webp)$/.test(p)||p==='Galmuri-LICENSE.txt'))
console.log('Release OK:',members.length,'files,',size+Buffer.byteLength(worker),'bytes,',Buffer.byteLength(portable),'portable bytes. Fonts, license, integrity, offline contents and web assets match.')
