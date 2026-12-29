// Local, read-only checks for the Gangnam City static release.
// node tools/asset-audit.mjs          Check the source, web ZIP and standalone HTML.
// node tools/asset-audit.mjs --source Check just the source credits before a build.
// node tools/asset-audit.mjs --served Also verify npm start's loopback responses.
// This checks what was bundled and credited. It cannot establish ownership.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

const root = new URL('../', import.meta.url)
const bytes = name => readFileSync(new URL(name, root))
const text = name => bytes(name).toString('utf8')
const digest = data => createHash('sha256').update(data).digest('hex')
const normalize = value => value.trim().replace(/\s+/g, ' ')
const notices = normalize(text('public/notices.txt'))
const sources = {
  'seoul.json': ['OpenStreetMap contributors', 'ODbL', 'openstreetmap.org/copyright', 'opendatacommons.org/licenses/odbl/1-0/'],
  'sky.hdr': ['polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky'],
  'road.jpg': ['polyhaven.com/a/asphalt_02'],
  'pave-arm.jpg': ['polyhaven.com/a/pavement_04'],
  'pave-diff.jpg': ['polyhaven.com/a/pavement_04'],
  'pave-nor_gl.jpg': ['polyhaven.com/a/pavement_04'],
  'ads.png': ['AI-generated billboard'],
  'shops.png': ['storefront artwork'],
  'residents.png': ['AI-generated skin texture'],
  'arrival.jpg': ['in-game screenshot'],
}
const packages = ['three','cannon-es','@fontsource-variable/noto-sans-kr','@fontsource/barlow-condensed']
const publicFiles = [...Object.keys(sources), 'g.svg', 'notices.txt']
// tools/portraits.mjs --journal captures these images from the game.
// They are inlined by the bundler, so a ZIP directory check misses them.
const portraits = Array.from({length:5},(_,i)=>'src/journal/'+i+'.jpg')
function auditInlinedImages(source,expected,title){
  const actual=new Set()
  for(const [,data] of source.matchAll(/data:image\/[\w+.-]+;base64,([\w+/=]+)/g)){
    actual.add(digest(Buffer.from(data,'base64')))
  }
  const required=new Set(expected.map(path=>digest(bytes(path))))
  assert.equal(required.size,expected.length,'Duplicate source images in '+title)
  assert.deepEqual(actual,required,'Missing, stale, or unlisted inlined image in '+title)
}

function sourceAudit(){
  assert.deepEqual(readdirSync(new URL('src/journal/',root)).sort(),portraits.map(p=>p.split('/').pop()))
  assert.match(text('public/g.svg'),/^<svg\b[^>]*>(?:<path\b[^>]*\/>)+<\/svg>\s*$/,'Review game icon contents')
  const actual = readdirSync(new URL('public/',root)).sort()
  assert.deepEqual(actual,publicFiles.slice().sort(),'public assets changed. Review their origin and update the inventory.')
  for(const [file,terms] of Object.entries(sources)){
    for(const term of [file,...terms])assert.ok(notices.includes(term),'Missing credit for '+file+' / '+term)
  }
  assert.ok(notices.includes('CC0 1.0')&&notices.includes('polyhaven.com/license'))
  assert.match(JSON.parse(text('public/seoul.json')).attribution,/OpenStreetMap contributors.*ODbL 1\.0/)
  const lock=JSON.parse(text('package-lock.json')).packages
  for(const name of packages){
    const path='node_modules/'+name
    const info=JSON.parse(text(path+'/package.json'))
    assert.equal(info.version,lock[path]?.version,'Installed version differs from lockfile for '+name)
    assert.ok(notices.includes(normalize(text(path+'/LICENSE'))),'Incomplete license in notices.txt for '+name)
    console.log(name,info.version,info.license)
  }
  // ws is a server dependency, not shipped in the browser bundle. Flag any
  // new bare imports, including a future import of ws in a browser module.
  for(const name of readdirSync(new URL('src/',root)).filter(n=>/\.(?:js|css)$/.test(n))){
    const imports=text('src/'+name).matchAll(/(?:\bfrom\s*|@?import\s*\(?\s*)['"]([^'"]+)['"]/g)
    for(const [,id] of imports){
      if(id.startsWith('.')||id.startsWith('/'))continue
      assert.ok(packages.some(p=>p===id||id.startsWith(p+'/')),'Review unlisted browser import '+id)
    }
  }
}

// Only the local ZIP32 format emitted by tools/release.mjs is accepted.
// Compare each entry in memory. Never extract paths from the archive.
function checkArchive(expected){
  const path='release/gangnam-city-web-preview.zip'
  const zip=bytes(path)
  assert.equal(digest(zip),text(path+'.sha256').trim().split(/\s+/)[0],'Web ZIP checksum mismatch')
  const end=zip.length-22
  assert.equal(zip.readUInt32LE(end),0x06054b50)
  assert.equal(zip.readUInt16LE(end+10),expected.size)
  let offset=zip.readUInt32LE(end+16)
  const seen=new Set()
  for(let i=0;i<expected.size;i++){
    assert.equal(zip.readUInt32LE(offset),0x02014b50)
    const size=zip.readUInt32LE(offset+20),local=zip.readUInt32LE(offset+42)
    const length=zip.readUInt16LE(offset+28)
    const name=zip.toString('utf8',offset+46,offset+46+length)
    assert.ok(expected.has(name)&&!seen.has(name),'Unexpected web ZIP entry '+name)
    seen.add(name)
    assert.equal(zip.readUInt32LE(local),0x04034b50)
    assert.equal(zip.readUInt16LE(local+8),8)
    assert.equal(zip.toString('utf8',local+30,local+30+length),name)
    const begin=local+30+length+zip.readUInt16LE(local+28)
    const entry=inflateRawSync(zip.subarray(begin,begin+size),{maxOutputLength:expected.get(name).length})
    assert.ok(entry.equals(expected.get(name)),'Stale web ZIP entry '+name)
    offset+=46+length+zip.readUInt16LE(offset+30)+zip.readUInt16LE(offset+32)
  }
  assert.equal(offset,end)
  console.log(seen.size+' verified ZIP entries')
}

async function releaseAudit(){
  const html=text('dist/index.html')
  assert.match(html,/href="\/notices\.txt"/)
  assert.match(html,/href="\/seoul\.json"/)
  assert.ok(html.includes('openstreetmap.org/copyright'))
  const files=new Map([['RELEASE.md',bytes('RELEASE.md')],['index.html',bytes('dist/index.html')]])
  for(const name of publicFiles){
    const content=bytes('public/'+name)
    assert.ok(content.equals(bytes('dist/'+name)),'Stale dist file '+name)
    files.set(name,content)
  }
  const js=html.match(/src="\/(assets\/index-[\w-]+\.js)"/)?.[1]
  const css=html.match(/href="\/(assets\/index-[\w-]+\.css)"/)?.[1]
  assert.ok(js&&css,'Expected one JS and CSS bundle')
  for(const name of [js,css])files.set(name,bytes('dist/'+name))
  auditInlinedImages(files.get(js).toString(),portraits,'web JS')
  if(files.get(js).includes('modulepreload')&&files.get(js).includes('MutationObserver')){
    for(const [name,file] of [['Vite','vite/LICENSE.md'],['Rolldown','rolldown/LICENSE']]){
      const license=normalize(text('node_modules/'+file)).match(/MIT License .*?OTHER DEALINGS IN THE SOFTWARE\./)?.[0]
      if(!license||!notices.includes(license)){
        console.warn('Review the modulepreload polyfill. No '+name+' MIT text in notices.txt.')
      }
    }
  }
  const fonts=new Map()
  for(const name of packages.filter(p=>p.startsWith('@fontsource'))){
    const directory='node_modules/'+name+'/files/'
    for(const filename of readdirSync(new URL(directory,root)).filter(f=>f.endsWith('.woff2'))){
      fonts.set(digest(bytes(directory+filename)),name)
    }
  }
  const counts=new Map()
  for(const [,url] of files.get(css).toString().matchAll(/url\(\s*["']?([^)"'\s]+)/g)){
    assert.match(url,/^\/assets\/[\w.-]+\.woff2$/)
    const name=url.slice(1)
    if(files.has(name))continue
    const font=bytes('dist/'+name),origin=fonts.get(digest(font))
    assert.ok(origin,'Unrecognized font bytes '+name)
    files.set(name,font)
    counts.set(origin,(counts.get(origin)||0)+1)
  }
  assert.equal(counts.size,2)
  for(const [name,n] of counts)console.log(name,n+' original WOFF2 files')
  checkArchive(files)
  const portable=text('강남 드라이브.html')
  auditInlinedImages(portable,[...portraits,...publicFiles.filter(n=>/\.(svg|jpg|png)$/.test(n)).map(n=>'public/'+n)],'standalone')
  console.log('Five journal portraits and all embedded artwork match the source files.')
  const embedded=new Set()
  for(const [,data] of portable.matchAll(/data:[\w/+.-]+(?:;charset=utf-8)?;base64,([\w+/=]+)/g)){
    embedded.add(digest(Buffer.from(data,'base64')))
  }
  for(const [name,data] of files){
    if(publicFiles.includes(name)||name.endsWith('.woff2')){
      assert.ok(embedded.has(digest(data)),'Missing or stale embedded data for '+name)
    }
  }
  console.log('Standalone artwork, map, credits and font bytes match the web release.')
  if(process.argv.includes('--served')){
    let verified=0
    for(const [name,content] of files){
      if(name==='RELEASE.md')continue
      const result=await fetch('http://127.0.0.1:3000/'+name,{redirect:'error',signal:AbortSignal.timeout(15000)})
      assert.equal(result.status,200,'Local request failed for '+name)
      assert.ok(Buffer.from(await result.arrayBuffer()).equals(content),'Local server differs from ZIP for '+name)
      verified++
    }
    console.log(verified+' loopback responses match the verified ZIP.')
  }
}

sourceAudit()
if(!process.argv.includes('--source'))await releaseAudit()
