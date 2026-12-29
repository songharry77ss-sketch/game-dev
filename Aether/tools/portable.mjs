// Run after vite build. Inline the single entry module so file:// needs no server.
import { readFileSync, writeFileSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'vite'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const output = new URL('../에테르 섬.html', import.meta.url)
const read = path => readFileSync(dist + path, 'utf8')
const mime = {
  png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', jpg: 'image/jpeg',
  mp3: 'audio/mpeg', woff2: 'font/woff2', ico: 'image/x-icon',
}
const assets = new Map()

function asset(url, base = '.') {
  const path = posix.normalize(posix.join(url.startsWith('/') ? '.' : base, url))
  if (path.startsWith('../')) throw Error('Asset outside dist: ' + path)
  if (!assets.has(path)) {
    const type = mime[posix.extname(path).slice(1)]
    if (!type) throw Error('Unsupported portable asset: ' + path)
    assets.set(path, 'data:' + type + ';base64,' + readFileSync(dist + path, 'base64'))
  }
  return assets.get(path)
}

// This helper runs in the page. Large data URLs exceed Chromium's CSS variable
// size limit, so give each embedded image a short local URL for the page's life.
function portableURL(data) {
  if (!data.startsWith('data:image/')) return data
  const base64 = data.slice(data.indexOf(',') + 1)
  let bytes
  if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(base64)
  else {
    const raw = atob(base64)
    bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  }
  const type = data.slice(5, data.indexOf(';'))
  return URL.createObjectURL(new Blob([bytes], { type }))
}

function inlineJS(code) {
  // String literals can occur in both Image.src assignments and CSS templates.
  // Reference each image just once, even when the game uses it in many places.
  const files = new Map()
  const changes = []
  const paths = /(?:\.\/|\/)[\w./-]+\.(?:png|webp|svg|jpg|mp3|woff2|ico)\b/g
  function visit(node) {
    if (!node || typeof node !== 'object') return
    const template = node.type === 'TemplateElement'
    if (template || (node.type === 'Literal' && typeof node.value === 'string')) {
      const raw = code.slice(node.start, node.end)
      const quote = raw[0]
      const value = raw.replace(paths, path => {
        if (!files.has(path)) files.set(path, files.size)
        const ref = '__islandFile(' + files.get(path) + ')'
        if (template) return '${' + ref + '}'
        return quote + '+' + ref + '+' + quote
      })
      if (raw !== value) changes.push({ start: node.start, end: node.end, value: template ? value : '(' + value + ')' })
      return
    }
    if (node.type === 'ImportExpression' || node.type === 'ImportDeclaration') {
      throw Error('Portable build requires one self-contained module')
    }
    for (const child of Object.values(node)) visit(child)
  }
  visit(parseAst(code))
  for (const { start, end, value } of changes.sort((a, b) => b.start - a.start)) {
    code = code.slice(0, start) + value + code.slice(end)
  }
  const data = Array.from(files.keys(), path => asset(path))
  return 'const __islandFiles=' + JSON.stringify(data) + ',__makeURL=' + portableURL.toString() + ';\n' +
    'function __islandFile(i){return __islandFiles[i]=__makeURL(__islandFiles[i])}\n' +
    code.replace(/<\/script/gi, '<\\/script')
}

let html = read('index.html').replace(/<meta name="aether-release"[^>]*>/,'')
html = html.replace(/<link\b[^>]*>/gi, tag => {
  const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]
  if (!href || /^(data:|https?:|#)/i.test(href)) return tag
  if (/\brel=["']manifest["']/i.test(tag)) return ''
  if (/\brel=["'](?:modulepreload|preload)["']/i.test(tag)) return ''
  if (/\brel=["']stylesheet["']/i.test(tag)) {
    const base = posix.dirname(href)
    const css = read(href).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (url, quote, path) =>
      /^(data:|https?:|#)/i.test(path) ? url : 'url("' + asset(path, base) + '")')
    return '<style>' + css + '</style>'
  }
  return tag.replace(href, asset(href))
})
html = html.replace(/<img\b[^>]*>/gi, tag => tag.replace(/\bsrc=["'](\.\/[^"']+)["']/i,
  (_, path) => 'src="' + asset(path) + '"'))
let entries = 0
html = html.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (_, path) => {
  entries++
  return '<script type="module">\n' + inlineJS(read(path)) + '\n</script>'
})
if (entries !== 1) throw Error('Expected one Vite entry, found ' + entries)
const license = read('Galmuri-LICENSE.txt')
html = html.replace('</head>', () => '<script type="text/plain" id="galmuri-license">\n' + license + '\n</script>\n</head>')
writeFileSync(output, html)
console.log('에테르 섬.html · ' + assets.size + ' assets · ' + (Buffer.byteLength(html) / 1e6).toFixed(1) + ' MB')
