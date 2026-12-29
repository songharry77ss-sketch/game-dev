import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const dist = fileURLToPath(new URL('./dist/', import.meta.url))
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.wasm': 'application/wasm', '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ktx2': 'image/ktx2',
}

function reply(res, code, message) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(message)
}

async function serve(req, res, rooms) {
  if (!['GET', 'HEAD'].includes(req.method)) return reply(res, 405, 'Method not allowed')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  let path
  try {
    path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    return reply(res, 400, 'Bad request')
  }
  if (path === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    if (!rooms) return res.end(JSON.stringify({ ok: true, mode: 'solo' }))
    const players = Array.from(rooms.values()).reduce((sum, room) => sum + room.size, 0)
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size, players }))
  }
  const file = resolve(dist, path === '/' ? 'index.html' : '.' + path)
  if (!file.startsWith(dist) || file.includes('\0') || path.includes(':')) {
    return reply(res, 404, 'Not found')
  }
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) {
    if (path === '/') return reply(res, 503, '먼저 npm run build 명령으로 게임을 빌드해 주세요.')
    return reply(res, 404, 'Not found')
  }
  const hashed = file.startsWith(dist + 'assets' + sep) && /-[\w-]{8,}\./.test(file)
  res.writeHead(200, {
    'Content-Type': mimeTypes[extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file)
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  return Array.from(value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu, '')
    .trim().replace(/\s+/g, ' ')).slice(0, limit).join('')
}

function stateOf(data) {
  if (!data || ![data.x, data.z, data.yaw, data.speed].every(Number.isFinite)) return null
  const { x, z, yaw, speed, mode, color, carX = x, carZ = z, carYaw = yaw } = data
  if (![carX, carZ, carYaw].every(Number.isFinite)) return null
  if (Math.max(Math.abs(x), Math.abs(z), Math.abs(carX), Math.abs(carZ)) > 100000) return null
  if (mode !== 'car' && mode !== 'walk') return null
  return {
    x, z, yaw: yaw % (2 * Math.PI), speed: Math.max(-1000, Math.min(1000, speed)), mode,
    color: typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : '#eeeeee',
    carX, carZ, carYaw: carYaw % (2 * Math.PI),
  }
}

function send(socket, packet) {
  if (socket.readyState !== socket.OPEN) return
  if (socket.bufferedAmount > 512 * 1024) return socket.terminate()
  socket.send(packet)
}

function broadcast(room, message, except) {
  const packet = JSON.stringify(message)
  for (const peer of room.values()) {
    if (peer !== except) send(peer.socket, packet)
  }
}

export function createGameServer(env = process.env) {
  const rooms = env.MULTIPLAYER === '1' ? new Map() : null
  const http = createServer((req, res) => {
    serve(req, res, rooms).catch(() => res.headersSent ? res.destroy() : reply(res, 500, 'Server error'))
  })
  // Single-player runs entirely on loopback, without a WebSocket dependency,
  // an HTTP upgrade listener, or any network simulation timers.
  if (!rooms) return http
  const { WebSocket, WebSocketServer } = createRequire(import.meta.url)('ws')
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })

  http.on('upgrade', (req, socket, head) => {
    let url
    try {
      url = new URL(req.url, 'http://localhost')
      const origin = req.headers.origin
      if (origin && new URL(origin).host !== req.headers.host) return socket.destroy()
    } catch {
      return socket.destroy()
    }
    if (url.pathname !== '/ws' || wss.clients.size >= 512) return socket.destroy()
    const key = (url.searchParams.get('room') || 'main').normalize('NFC')
    if (!/^[\p{L}\p{N}_-]{1,32}$/u.test(key)) return socket.destroy()
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, key))
  })

  wss.on('connection', (socket, key) => {
    let room, peer
    let tokens = 80, chatTokens = 4, last = Date.now()
    const deadline = setTimeout(() => socket.close(1008, '입장 시간이 초과됐습니다.'), 10000)
    socket.alive = true
    socket.on('pong', () => { socket.alive = true })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(deadline)
      if (!peer) return
      room.delete(peer.id)
      if (!room.size) rooms.delete(key)
      else broadcast(room, { t: 'leave', id: peer.id, name: peer.name, count: room.size })
    })
    socket.on('message', (raw, binary) => {
      const now = Date.now(), elapsed = Math.max(0, now - last) / 1000
      last = now
      tokens = Math.min(80, tokens + elapsed * 40) - 1
      chatTokens = Math.min(4, chatTokens + elapsed)
      if (tokens < 0 || binary) return socket.close(1008, '잘못된 요청입니다.')
      let data
      try { data = JSON.parse(raw.toString()) }
      catch { return socket.close(1007, '잘못된 메시지입니다.') }
      if (!peer) {
        if (data?.t !== 'join') return socket.close(1008, '먼저 입장해 주세요.')
        clearTimeout(deadline)
        room = rooms.get(key) || new Map()
        if (room.size >= 32) return socket.close(4001, '방이 가득 찼습니다.')
        rooms.set(key, room)
        const players = Array.from(room.values())
        let slot = 0
        while (players.some(p => p.slot === slot)) slot++
        const id = randomUUID(), name = cleanText(data.name, 16) || '드라이버' + (slot + 1)
        peer = { id, name, slot, socket, state: null, dirty: false }
        room.set(id, peer)
        send(socket, JSON.stringify({
          t: 'welcome', id, slot, room: key, count: room.size, time: now,
          players: players.filter(p => p.state).map(p => ({ id: p.id, name: p.name, ...p.state })),
        }))
        broadcast(room, { t: 'join', id, name, count: room.size }, peer)
      } else if (data?.t === 'move') {
        const state = stateOf(data.state)
        if (!state) return
        peer.state = state
        peer.dirty = true
      } else if (data?.t === 'chat') {
        const text = cleanText(data.text, 120)
        if (!text) return
        if (chatTokens < 1) {
          send(socket, JSON.stringify({ t: 'notice', text: '잠시 후 다시 보내 주세요.' }))
          return
        }
        chatTokens--
        broadcast(room, { t: 'chat', id: peer.id, name: peer.name, text })
      }
    })
  })

  // Batch only changed poses, and send a full snapshot to each newcomer above.
  const tick = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.size < 2) continue
      const players = []
      for (const p of room.values()) {
        if (!p.dirty) continue
        p.dirty = false
        players.push({ id: p.id, name: p.name, ...p.state })
      }
      if (players.length) broadcast(room, { t: 'move', time: Date.now(), players })
    }
  }, 50)
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) socket.terminate()
      else if (socket.readyState === WebSocket.OPEN) {
        socket.alive = false
        socket.ping()
      }
    }
  }, 20000)
  http.on('close', () => {
    clearInterval(tick)
    clearInterval(heartbeat)
    for (const socket of wss.clients) socket.terminate()
    wss.close()
  })
  return http
}

export function startGameServer(env = process.env) {
  const host = env.MULTIPLAYER === '1' && env.HOST ? env.HOST : '127.0.0.1'
  return createGameServer(env).listen(Number(env.PORT || 3000), host)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = startGameServer()
  server.once('listening', () => {
    console.log('게임 실행  http://127.0.0.1:' + server.address().port)
  })
}
