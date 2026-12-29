// Keep two server ticks of history to smooth uneven WebSocket delivery.
const delay = 100
const linearKeys = ['x', 'z', 'carX', 'carZ', 'speed']
const angleKeys = ['yaw', 'carYaw']
const cm = n => Math.round(n * 100) / 100
const angle = n => Math.round(n * 10000) / 10000

function encodePose({ x, z, yaw, speed, mode, color, carX = x, carZ = z, carYaw = yaw }) {
  return JSON.stringify({ t: 'move', state: {
    x: cm(x), z: cm(z), yaw: angle(yaw), speed: cm(speed), mode, color,
    carX: cm(carX), carZ: cm(carZ), carYaw: angle(carYaw),
  } })
}

function sample({ current, track }, time) {
  while (track.length > 1 && track[1].time <= time) track.shift()
  const [{ pose: a, time: start }, next] = track
  if (!next || time <= start) {
    Object.assign(current, a)
    return
  }
  const b = next.pose
  const t = (time - start) / (next.time - start)
  current.mode = a.mode
  current.color = a.color
  for (const key of linearKeys) current[key] = a[key] + (b[key] - a[key]) * t
  for (const key of angleKeys) {
    const diff = b[key] - a[key]
    current[key] = a[key] + Math.atan2(Math.sin(diff), Math.cos(diff)) * t
  }
}

export class Network {
  constructor({ onPlayers, onChat, onStatus, onWelcome, url } = {}) {
    this.events = { onPlayers, onChat, onStatus, onWelcome }
    const page = new URL(url || location.href)
    this.room = (page.searchParams.get('room') || 'main').normalize('NFC')
    const endpoint = new URL('/ws', page)
    endpoint.protocol = page.protocol === 'https:' ? 'wss:' : 'ws:'
    endpoint.searchParams.set('room', this.room)
    this.url = endpoint.href
    this.peers = new Map()
    this.socket = null
    this.id = null
    this.status = 'offline'
  }

  connect(name) {
    this.close()
    this.name = name
    this.attempt = 0
    if (!/^[\p{L}\p{N}_-]{1,32}$/u.test(this.room)) {
      this.notice('방 이름은 문자, 숫자, 밑줄, 하이픈으로 32자까지 입력할 수 있습니다.')
      return
    }
    this.open()
  }

  setStatus(status) {
    if (this.status === status) return
    this.status = status
    this.events.onStatus?.(status)
  }

  notice(text) {
    this.events.onChat?.({ name: '시스템', text, system: true })
  }

  open() {
    this.setStatus('connecting')
    const ws = this.socket = new WebSocket(this.url)
    ws.onopen = () => {
      if (this.socket === ws) ws.send(JSON.stringify({ t: 'join', name: this.name }))
    }
    ws.onmessage = event => {
      if (this.socket !== ws) return
      let message
      try { message = JSON.parse(event.data) } catch { return }
      this.receive(message)
    }
    ws.onclose = event => {
      if (this.socket !== ws) return
      this.close()
      if (event.code === 4001 || event.code === 1008) {
        this.notice(event.reason || '서버에 입장할 수 없습니다.')
        return
      }
      const backoff = Math.min(10000, 600 * 2 ** this.attempt++) + Math.random() * 300
      this.retry = setTimeout(() => this.open(), backoff)
    }
  }

  receive(msg) {
    switch (msg.t) {
      case 'welcome':
        this.id = msg.id
        this.attempt = 0
        this.elapsed = 0.05
        this.lastPose = null
        this.clockOffset = performance.now() - msg.time
        this.record(msg)
        this.setStatus('online')
        this.events.onPlayers?.(msg.count)
        this.events.onWelcome?.({ id: msg.id, slot: msg.slot, room: msg.room, count: msg.count })
        break
      case 'join':
        this.events.onPlayers?.(msg.count)
        this.notice(msg.name + ' 님이 입장했습니다.')
        break
      case 'leave':
        this.peers.delete(msg.id)
        this.events.onPlayers?.(msg.count)
        this.notice(msg.name + ' 님이 퇴장했습니다.')
        break
      case 'chat':
        this.events.onChat?.({ id: msg.id, name: msg.name, text: msg.text, system: false })
        break
      case 'notice':
        this.notice(msg.text)
        break
      case 'move':
        this.record(msg)
        break
    }
  }

  record({ time, players }) {
    this.clockOffset = Math.min(this.clockOffset, performance.now() - time)
    for (const pose of players) {
      if (pose.id === this.id) continue
      const peer = this.peers.get(pose.id)
      const last = peer?.track.at(-1)
      // Reset interpolation on respawn, vehicle exit, or other discontinuities.
      if (!last || pose.mode !== last.pose.mode || time <= last.time ||
          Math.hypot(pose.x - last.pose.x, pose.z - last.pose.z) > 40) {
        this.peers.set(pose.id, { current: { ...pose }, track: [{ time, pose }] })
      } else {
        // No samples are transmitted while parked.
        last.time = Math.max(last.time, time - 100)
        peer.track.push({ time, pose })
        if (peer.track.length > 8) peer.track.shift()
      }
    }
  }

  update(dt, pose) {
    if (!this.id) return
    const renderTime = performance.now() - this.clockOffset - delay
    for (const peer of this.peers.values()) sample(peer, renderTime)
    this.elapsed += dt
    if (this.elapsed < 0.05 || !pose || this.socket.readyState !== 1 ||
        this.socket.bufferedAmount > 16384) return
    this.elapsed %= 0.05
    const packet = encodePose(pose)
    if (packet === this.lastPose) return
    this.socket.send(packet)
    this.lastPose = packet
  }

  remotes() {
    return Array.from(this.peers.values(), peer => peer.current)
  }

  chat(text) {
    if (!this.id || this.socket.readyState !== 1 || !text.trim()) return false
    this.socket.send(JSON.stringify({ t: 'chat', text: text.trim().slice(0, 240) }))
    return true
  }

  close() {
    clearTimeout(this.retry)
    const ws = this.socket
    this.socket = null
    ws?.close()
    this.id = null
    this.peers.clear()
    if (this.status !== 'offline') this.events.onPlayers?.(0)
    this.setStatus('offline')
  }
}
