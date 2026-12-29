import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { startGameServer } from '../server.mjs'
import { Network } from '../src/network.js'

globalThis.WebSocket ??= WebSocket

async function until(predicate, label) {
  const deadline = Date.now() + 4000
  while (!predicate()) {
    if (Date.now() > deadline) assert.fail('Timed out waiting for ' + label)
    await wait(10)
  }
}

test('the default server stays on loopback and does not accept WebSocket upgrades', async t => {
  const server = startGameServer({ PORT: '0', HOST: '0.0.0.0' })
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  assert.equal(server.address().address, '127.0.0.1')
  assert.equal(server.listenerCount('upgrade'), 0)
  const url = 'http://127.0.0.1:' + server.address().port
  assert.deepEqual(await (await fetch(url + '/health')).json(), { ok: true, mode: 'solo' })
  assert.equal((await fetch(url + '/ws?room=test')).status, 404)
})

async function start(t) {
  const server = startGameServer({ PORT: '0', MULTIPLAYER: '1' })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const clients = []
  t.after(async () => {
    for (const client of clients) client.close()
    await new Promise(resolve => server.close(resolve))
  })
  async function join(name, room = '강남') {
    const log = { messages: [], status: [], count: 0 }
    const net = new Network({
      url: url + '/?room=' + encodeURIComponent(room),
      onChat: msg => log.messages.push(msg),
      onPlayers: count => { log.count = count },
      onStatus: status => log.status.push(status),
      onWelcome: welcome => { log.welcome = welcome },
    })
    clients.push(net)
    net.connect(name)
    await until(() => log.welcome, name + ' welcome')
    return { net, log }
  }
  return { join, health: async () => (await fetch(url + '/health')).json() }
}

const pose = {
  x: 12.5, z: -4, yaw: 0.25, speed: 9, mode: 'car', color: '#fafafa',
  carX: 12.5, carZ: -4, carYaw: 0.25,
}

test('two players share poses, parked cars and chat, with separate rooms isolated', async t => {
  const { join, health } = await start(t)
  const a = await join('은하')
  const b = await join('바람')
  const c = await join('별', '다른방')
  assert.deepEqual(await health(), { ok: true, rooms: 2, players: 3 })
  assert.equal(a.log.welcome.slot, 0)
  assert.equal(b.log.welcome.slot, 1)
  assert.equal(c.log.count, 1)
  assert.equal(a.log.count, 2)
  assert.equal(b.log.count, 2)
  assert.notEqual(a.net.id, b.net.id)

  a.net.update(0.06, pose)
  b.net.update(0.06, { ...pose, x: 8, mode: 'walk' })
  await until(() => a.net.remotes().length && b.net.remotes().length, 'both live poses')
  assert.deepEqual(a.net.remotes()[0], { ...pose, x: 8, mode: 'walk', id: b.net.id, name: '바람' })
  assert.deepEqual(b.net.remotes()[0], { ...pose, id: a.net.id, name: '은하' })
  assert.equal(a.net.chat('  강남역에서 만나요!  '), true)
  await until(() => b.log.messages.some(m => !m.system), 'chat')
  const chat = { id: a.net.id, name: '은하', text: '강남역에서 만나요!', system: false }
  assert.deepEqual(b.log.messages.at(-1), chat)
  assert.deepEqual(a.log.messages.at(-1), chat)
  assert.deepEqual(c.net.remotes(), [])
  assert.deepEqual(c.log.messages, [])

  a.net.update(0.06, { ...pose, x: 15.5, carX: 15.5 })
  await until(() => {
    b.net.update(0.016)
    return b.net.remotes()[0].x === 15.5
  }, 'remote interpolation')
  a.net.close()
  await until(() => b.log.count === 1, 'leave')
  assert.deepEqual(b.net.remotes(), [])
  assert.match(b.log.messages.at(-1).text, /퇴장/)
  assert.deepEqual(await health(), { ok: true, rooms: 2, players: 2 })
})

test('a late join and a reconnect receive a snapshot even when the car is stationary', async t => {
  const { join } = await start(t)
  const a = await join('은하')
  a.net.update(0.05, pose)
  a.net.chat('대기')
  await until(() => a.log.messages.length, 'initial pose and chat processed')
  const b = await join('바람')
  assert.equal(b.net.remotes()[0].id, a.net.id)
  const id = b.net.id
  b.net.socket.close()
  await until(() => b.net.id && b.net.id !== id, 'auto reconnect')
  assert.deepEqual(b.log.status, ['connecting', 'online', 'offline', 'connecting', 'online'])
  assert.equal(b.net.remotes()[0].id, a.net.id)
  assert.equal(b.log.count, 2)
})

test('the server ignores spoofed IDs and invalid positions and bounds chat length', async t => {
  const { join } = await start(t)
  const a = await join('은하')
  const b = await join('바람')
  a.net.socket.send(JSON.stringify({ t: 'move', state: { ...pose, x: 'invalid' } }))
  a.net.socket.send(JSON.stringify({ t: 'chat', id: b.net.id, name: '바람', text: '가'.repeat(300) }))
  await until(() => b.log.messages.length, 'sanitized chat')
  assert.equal(b.log.messages[0].name, '은하')
  assert.equal(b.log.messages[0].id, a.net.id)
  assert.equal(b.log.messages[0].text, '가'.repeat(120))
  await wait(100)
  assert.deepEqual(b.net.remotes(), [])
})
