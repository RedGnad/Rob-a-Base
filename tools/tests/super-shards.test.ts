import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shardRest, shardsAt, yaw, nearestCrystal, strike, aim, axisClearance, TOWER_REACH, SHARD_SPEEDS, type P3, type Q4 } from '../../src/shared/super-shards.ts'
import { shardCounts, superLightDraws, ringPlan, RING_RADIUS } from '../../src/shared/far-blocks.ts'

const FLOOR_HEIGHT = 4
const CORNER = 7.1
const rest = (floors: number) => shardRest(floors, FLOOR_HEIGHT, shardCounts(floors), RING_RADIUS)
const corners = (floors: number): P3[] => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * CORNER, y: floors * FLOOR_HEIGHT + 0.64 + 2.9, z: sz * CORNER })))
const dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/** q v q*, the turn a renderer applies. */
function turn(q: Q4, v: P3): P3 {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y, iy = q.w * v.y + q.z * v.x - q.x * v.z, iz = q.w * v.z + q.x * v.y - q.y * v.x
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z
  return { x: ix * q.w - iw * q.x - iy * q.z + iz * q.y, y: iy * q.w - iw * q.y - iz * q.x + ix * q.z, z: iz * q.w - iw * q.z - ix * q.y + iy * q.x }
}

test('one floor keeps the seven shards of the validated look, place for place', () => {
  const [first, second] = rest(1)
  assert.equal(first.length, 7)
  assert.equal(second.length, 5)
  for (let k = 0; k < 7; k++) {
    const a = (2 * Math.PI * k) / 7 + 0.4
    const r = RING_RADIUS - 0.2 + 0.4 * Math.sin(k * 2.1)
    const y = 4.2 + ((k * 0.37) % 1) * Math.max(1, 4.64 - 0.7)
    assert.ok(dist(first[k], { x: r * Math.cos(a), y, z: r * Math.sin(a) }) < 1e-9)
  }
})

test('each floor after the first adds a shard a ring, and the draw budget counts them', () => {
  for (let n = 1; n <= 12; n++) {
    const [first, second] = rest(n)
    assert.deepEqual([first.length, second.length], [7 + n - 1, 5 + n - 1])
    assert.equal(superLightDraws(n), ringPlan(n, 1).length + first.length + second.length + 4)
  }
})

test('the shards fly above head height, up to the roof, outside the corner towers, and the two rings never touch', () => {
  for (let n = 1; n <= 12; n++) {
    const [first, second] = rest(n)
    const roof = n * FLOOR_HEIGHT + 0.64
    for (const p of [...first, ...second]) {
      assert.ok(p.y >= 4.2 && p.y <= roof + 3.6, `floors ${n}: y ${p.y}`)
      assert.ok(Math.hypot(p.x, p.z) > 10.72 + 0.3)
    }
    const widest = Math.max(...first.map((p) => Math.hypot(p.x, p.z)))
    const tightest = Math.min(...second.map((p) => Math.hypot(p.x, p.z)))
    assert.ok(tightest - widest >= 0.3, `floors ${n}: ${widest} against ${tightest}`)
  }
})

test('a ring turned by an angle is where the renderer puts it', () => {
  const r = rest(3)
  for (const deg of [0, 37, 180, 271.5, -64]) {
    const at = shardsAt(r, [deg, -deg / 2])
    r[0].forEach((p, k) => assert.ok(dist(at[k], turn(yaw(deg), p)) < 1e-9))
    r[1].forEach((p, k) => assert.ok(dist(at[r[0].length + k], turn(yaw(-deg / 2), p)) < 1e-9))
  }
})

test('a bolt always goes to the nearest crystal, and never through a corner tower', () => {
  let bolts = 0, shortest = Infinity, longest = 0, toCorner = 0
  for (const n of [1, 2, 3, 6, 12]) {
    const r = rest(n), cs = corners(n), roof = n * FLOOR_HEIGHT + 0.64
    for (let t = 0; t < 400; t += 0.37) {
      const at = shardsAt(r, [SHARD_SPEEDS[0] * t, SHARD_SPEEDS[1] * t])
      for (let i = 0; i < at.length; i++) {
        const s = strike(i, at, cs, roof)
        if (s === null) continue
        const b = s.to < 0 ? cs[-1 - s.to] : at[s.to]
        const d = dist(at[i], b)
        // Nothing is nearer: no other shard, and no big crystal a shard above the roof could reach.
        for (let j = 0; j < at.length; j++) if (j !== i) assert.ok(dist(at[i], at[j]) >= d - 1e-9)
        if (at[i].y >= roof) for (const c of cs) assert.ok(dist(at[i], c) >= d - 1e-9)
        if (s.to < 0) { assert.ok(at[i].y >= roof); toCorner++ }
        if (Math.min(at[i].y, b.y) < roof) assert.ok(axisClearance(at[i], b) >= TOWER_REACH)
        bolts++; shortest = Math.min(shortest, d); longest = Math.max(longest, d)
      }
    }
  }
  assert.ok(bolts > 10000)
  // Short when two shards pass each other, longer when they are apart: both happen.
  assert.ok(shortest < 1.5, `shortest ${shortest}`)
  assert.ok(longest > 5, `longest ${longest}`)
  assert.ok(toCorner > 0)
})

test('every moment of every height has a bolt to give', () => {
  for (let n = 1; n <= 12; n++) {
    const r = rest(n), cs = corners(n), roof = n * FLOOR_HEIGHT + 0.64
    for (let t = 0; t < 300; t += 0.5) {
      const at = shardsAt(r, [SHARD_SPEEDS[0] * t, SHARD_SPEEDS[1] * t])
      const open = at.filter((_, i) => strike(i, at, cs, roof) !== null).length
      assert.ok(open >= 1, `floors ${n} at ${t}s: no bolt possible`)
    }
  }
})

test('a bolt is laid from one crystal to the other', () => {
  const pairs: Array<[P3, P3]> = [
    [{ x: 1, y: 2, z: 3 }, { x: 4, y: 2, z: 3 }], [{ x: 4, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }],
    [{ x: 0, y: 0, z: 0 }, { x: 0, y: 5, z: 0 }], [{ x: 11, y: 6, z: -3 }, { x: 9.5, y: 9, z: 4 }], [{ x: -2, y: 8, z: 12 }, { x: -6, y: 5, z: 11 }]
  ]
  for (const [a, b] of pairs) {
    const { mid, length, rotation } = aim(a, b)
    assert.ok(Math.abs(length - dist(a, b)) < 1e-9)
    // The plane is one wide along x, centred: its two ends land on the two crystals.
    const half = turn(rotation, { x: length / 2, y: 0, z: 0 })
    assert.ok(dist({ x: mid.x + half.x, y: mid.y + half.y, z: mid.z + half.z }, b) < 1e-9)
    assert.ok(dist({ x: mid.x - half.x, y: mid.y - half.y, z: mid.z - half.z }, a) < 1e-9)
  }
})
