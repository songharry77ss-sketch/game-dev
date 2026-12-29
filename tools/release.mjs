// Run after npm run portable. This package contains the static web build only.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const output = join(root, 'release')
const filename = 'gangnam-city-web-preview.zip'
const files = new Map()
const staticFiles = [
  'index.html', 'notices.txt', 'g.svg', 'seoul.json', 'ads.png', 'shops.png', 'arrival.jpg',
  'sky.hdr', 'road.jpg', 'pave-arm.jpg', 'pave-diff.jpg', 'pave-nor_gl.jpg', 'residents.png',
]

function add(name, directory = dist) {
  const path = join(directory, name)
  const info = lstatSync(path)
  assert.ok(info.isFile() && info.size > 0, '비어 있거나 일반 파일이 아닙니다. ' + name)
  files.set(name, readFileSync(path))
}

// Never package directory contents wholesale. Include only the two entry
// bundles referenced by this build and the fonts actually used in its CSS.
for (const dir of [dist, join(dist, 'assets')]) assert.ok(lstatSync(dir).isDirectory())
for (const name of staticFiles) add(name)
add('RELEASE.md', root)
const html = files.get('index.html').toString()
const notices = files.get('notices.txt')
assert.ok(notices.equals(readFileSync(join(root, 'public', 'notices.txt'))),
  '제작 정보가 변경되었습니다. npm run portable 명령으로 다시 빌드해 주세요.')
for (const credit of ['OpenStreetMap', 'ODbL', 'Poly Haven', 'Three.js', 'Noto Sans KR', 'Barlow', 'Cannon']) {
  assert.ok(notices.includes(credit), '제작 정보 누락 ' + credit)
}
assert.match(html, /href=["']\/notices\.txt["']/)
for (const [, name] of html.matchAll(/\b(?:href|src)=["']\/([^"']+)["']/g)) {
  if (staticFiles.includes(name)) continue
  assert.match(name, /^assets\/index-[\w-]+\.(js|css)$/)
  add(name)
}
const entries = Array.from(files.keys())
assert.equal(entries.filter(name => name.endsWith('.js')).length, 1)
const styles = entries.filter(name => name.endsWith('.css'))
assert.equal(styles.length, 1)
const css = files.get(styles[0]).toString()
for (const [, name] of css.matchAll(/url\(\s*["']?\/([^)'"\s]+)/g)) {
  assert.match(name, /^assets\/(?:noto-sans-kr-|barlow-condensed-)[\w-]+\.woff2$/)
  if (!files.has(name)) add(name)
}
assert.ok(files.size > entries.length, '폰트 파일을 찾지 못했습니다.')

// ZIP32 with UTF-8 names, raw DEFLATE and a fixed DOS date for reproducibility.
function createZip() {
  const local = [], directory = []
  let offset = 0
  for (const [name, bytes] of files) {
    const path = Buffer.from(name)
    const packed = deflateRawSync(bytes, { level: 6 })
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(0x800, 6)
    header.writeUInt16LE(8, 8)
    header.writeUInt16LE(33, 12)
    header.writeUInt32LE(crc32(bytes), 14)
    header.writeUInt32LE(packed.length, 18)
    header.writeUInt32LE(bytes.length, 22)
    header.writeUInt16LE(path.length, 26)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    header.copy(record, 6, 4, 30)
    record.writeUInt32LE(offset, 42)
    local.push(header, path, packed)
    directory.push(record, path)
    offset += header.length + path.length + packed.length
  }
  const central = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.size, 8)
  end.writeUInt16LE(files.size, 10)
  end.writeUInt32LE(central.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, central, end])
}

// Re-open the archive on disk and check every directory entry, its local
// header and its decompressed bytes against the original release manifest.
function verify(zip) {
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  assert.equal(zip.readUInt16LE(end + 10), files.size)
  const directory = zip.readUInt32LE(end + 16)
  assert.equal(directory + zip.readUInt32LE(end + 12), end)
  let pos = directory, offset = 0
  for (const [name, expected] of files) {
    assert.equal(zip.readUInt32LE(pos), 0x02014b50)
    assert.equal(zip.readUInt32LE(pos + 42), offset)
    assert.equal(zip.readUInt32LE(offset), 0x04034b50)
    assert.equal(zip.readUInt16LE(pos + 10), 8)
    assert.equal(zip.readUInt32LE(pos + 24), expected.length)
    assert.ok(zip.subarray(pos + 6, pos + 32).equals(zip.subarray(offset + 4, offset + 30)))
    const length = zip.readUInt16LE(pos + 28)
    const start = offset + 30 + length
    assert.equal(zip.toString('utf8', pos + 46, pos + 46 + length), name)
    assert.equal(zip.toString('utf8', offset + 30, start), name)
    offset = start + zip.readUInt32LE(pos + 20)
    const bytes = inflateRawSync(zip.subarray(start, offset), { maxOutputLength: expected.length })
    assert.equal(crc32(bytes), zip.readUInt32LE(pos + 16), name)
    assert.ok(bytes.equals(expected), '압축 해제 내용 불일치 ' + name)
    pos += 46 + length
  }
  assert.equal(offset, directory)
  assert.equal(pos, end)
}

mkdirSync(output, { recursive: true })
assert.ok(lstatSync(output).isDirectory())
const target = join(output, filename)
const staging = target + '.' + randomUUID() + '.tmp'
try {
  writeFileSync(staging, createZip(), { flag: 'wx' })
  const zip = readFileSync(staging)
  verify(zip)
  const digest = createHash('sha256').update(zip).digest('hex')
  writeFileSync(staging + '.sha256', digest + '  ' + filename + '\n', { flag: 'wx' })
  renameSync(staging, target)
  renameSync(staging + '.sha256', target + '.sha256')
  console.log('검증 완료 · ' + files.size + '개 파일 · ' + (zip.length / 1048576).toFixed(2) + ' MiB')
  console.log(target)
  console.log(target + '.sha256')
  console.log('SHA-256 ' + digest)
} finally {
  rmSync(staging, { force: true })
  rmSync(staging + '.sha256', { force: true })
}
