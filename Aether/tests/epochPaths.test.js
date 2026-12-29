import test from 'node:test'
import assert from 'node:assert/strict'
import { scenes } from '../src/epochs.js'
import { ERAS, JOBS } from '../src/sim.js'
import { closest, newWalker, nodes, separate, setRoutes, socialize, step } from '../src/paths.js'

const position = n => '(' + n.x + ', ' + n.y + ')'
const finite = (x,y) => Number.isFinite(x) && Number.isFinite(y)
const orient = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x)

test('each era supplies a scene, including the medieval scene with default roads', () => {
  assert.equal(scenes.length, ERAS.length)
  for (const i of ERAS.keys()) {
    assert.ok(scenes[i], ERAS[i].name)
    if (i !== 5) assert.ok(scenes[i].roads?.length, ERAS[i].name)
  }
})

for (const [i, era] of ERAS.entries()) {
  test(era.name + ' roads form one connected, bidirectional network', () => {
    setRoutes(i, scenes[i])
    const all = new Set(nodes)
    assert.ok(all.size > 1)
    assert.equal(new Set(nodes.map(position)).size, nodes.length, 'duplicate junction')
    const reached = new Set([nodes[0]])
    const edges = []
    for (const a of reached) {
      assert.ok(a.x >= 0 && a.x <= 1586 && a.y >= 0 && a.y <= 992, position(a))
      assert.ok(a.adj.length > 0, position(a))
      assert.equal(new Set(a.adj).size, a.adj.length, 'duplicate edge at ' + position(a))
      for (const b of a.adj) {
        assert.ok(all.has(b) && b.adj.includes(a), 'non-reciprocal edge at ' + position(a))
        reached.add(b)
        if (nodes.indexOf(b) < nodes.indexOf(a)) continue
        // Intermediate nodes round each coordinate after splitting a road at 74 units.
        const length = Math.hypot(a.x - b.x, a.y - b.y)
        assert.ok(length > 0 && length <= 74 + Math.SQRT2, position(a) + ' to ' + position(b))
        const landing = closest((a.x + b.x) / 2, (a.y + b.y) / 2)
        assert.ok(all.has(landing.node) && landing.d < 1e-7, 'cannot drop onto ' + position(a))
        // A crossing on these single-level walking paths must be a junction.
        for (const [c,d] of edges) {
          if (orient(a,b,c)*orient(a,b,d) < 0 && orient(c,d,a)*orient(c,d,b) < 0) {
            assert.fail('missing junction between ' + [a,b,c,d].map(position).join(' '))
          }
        }
        edges.push([a,b])
      }
    }
    const missing = nodes.filter(n => !reached.has(n))
    assert.equal(missing.length, 0, 'unreachable waypoints ' + missing.map(position).join(', '))
  })

  test(era.name + ' children, adults and elders travel and reach their destinations', t => {
    setRoutes(i, scenes[i])
    const active = new Set(nodes)
    // Seed the navigation randomness, including collisions and conversations.
    let seed = i + 1
    t.mock.method(Math, 'random', () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 4294967296
    })
    const group = []
    for (const age of [0,15,16,39,68]) {
      for (const {id:job} of JOBS) {
        const id = group.length + 1
        const person = {id, age, job}
        const landing = age === 0 ? closest(id * 307, id * 158) : undefined
        group.push(newWalker(person, group.length, landing))
      }
    }
    const arrived = new Set(), jobs = new Set()
    const dt = .14
    for (let frame = 0; frame < 1300; frame++) {
      for (const a of group) {
        // Undo the display-only crowd offsets, as in Island.paint.
        a.x -= a.shiftX || 0
        a.y -= a.shiftY || 0
        const from = a.node
        if (frame === 20 && a.id % 4 === 0) a.scared = 7
        const worked = step(a, dt, frame * dt)
        assert.ok(active.has(a.node))
        assert.ok(!a.to || a.node.adj.includes(a.to))
        assert.ok(!a.dest || active.has(a.dest))
        if (from !== a.node) {
          assert.ok(from.adj.includes(a.node))
          if (!a.to) {
            assert.ok(a.node === a.dest, 'stopped at ' + position(a.node) + ', wanted ' + position(a.dest))
            arrived.add(a.id)
          }
        }
        if (worked) {
          assert.ok(a.p.age >= 16)
          assert.equal(a.action, 'work')
          assert.ok(a.activity)
          jobs.add(a.p.job)
        }
        if (a.p.age < 16) assert.notEqual(a.action, 'work')
      }
      separate(group, 31, dt)
      socialize(group, dt)
      for (const a of group) {
        assert.ok(finite(a.x, a.y) && finite(a.shiftX, a.shiftY) && finite(a.frame, a.wait))
        if (typeof a.dir === 'object') assert.ok(finite(a.dir.x, a.dir.y))
      }
    }
    assert.equal(arrived.size, group.length)
    assert.deepEqual(jobs, new Set(JOBS.map(j => j.id)))
  })
}
