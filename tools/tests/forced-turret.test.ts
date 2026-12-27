import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  turretForced, shotKeepOutMs, bansOnBase, fieldFlicker, FIELD_TRIES, FIELD_FLICKER_MS,
  TURRET_BITS, bitAt, BURST_MS
} from '../../src/shared/forced-turret.ts'

test('only the shot that takes the last charge forces a turret', () => {
  assert.equal(turretForced(0), true)
  for (const left of [1, 2, 7, 19, 39]) assert.equal(turretForced(left), false)
})

test('a forced turret closes the base to nobody, any other shot closes it for the usual time', () => {
  assert.equal(shotKeepOutMs(0, 60_000), 0)
  assert.equal(shotKeepOutMs(1, 60_000), 60_000)
  assert.equal(shotKeepOutMs(12, 60_000), 60_000)
})

test('every ban of the forced base falls, and no ban of another base', () => {
  const keys = ['0xaaa|0xowner', '0xbbb|0xowner', '0xaaa|0xother', '0xowner|0xaaa', '0xccc|0xowner2']
  assert.deepEqual(bansOnBase(keys, '0xowner'), ['0xaaa|0xowner', '0xbbb|0xowner'])
  assert.deepEqual(bansOnBase(keys, '0xnobody'), [])
  // A thief banned from someone else's base while robbing: their own base's bans are another matter.
  assert.deepEqual(bansOnBase(keys, '0xaaa'), ['0xowner|0xaaa'])
})

test('the field tries three times, each shorter and lower, then stays dark', () => {
  assert.equal(FIELD_TRIES.length, 3)
  for (let k = 1; k < FIELD_TRIES.length; k++) {
    const [from, to, share] = FIELD_TRIES[k], [pFrom, pTo, pShare] = FIELD_TRIES[k - 1]
    assert.ok(from > pTo, 'a dark gap between two tries')
    assert.ok(to - from < pTo - pFrom, 'each try is shorter')
    assert.ok(share < pShare, 'each try is lower')
  }
  assert.equal(fieldFlicker(-1), -1)
  assert.equal(fieldFlicker(0), 0)
  for (const [from, to, share] of FIELD_TRIES) {
    assert.equal(fieldFlicker(from), share)
    assert.equal(fieldFlicker(to - 1), share)
    assert.equal(fieldFlicker(to), 0)
  }
  assert.ok(FIELD_TRIES[2][1] < FIELD_FLICKER_MS)
  assert.equal(fieldFlicker(FIELD_FLICKER_MS - 1), 0)
  assert.equal(fieldFlicker(FIELD_FLICKER_MS), -1)
})

test('every piece starts where it sat on the cannon and is gone when the burst ends', () => {
  for (const hung of [false, true]) for (const b of TURRET_BITS) {
    const start = bitAt(b, 0, 0, hung, 4)
    // Hung, the cannon is the same one turned half a turn about its muzzle's line: x and y change sign.
    const side = hung ? -1 : 1
    assert.ok(Math.abs(start.x - side * b.at[0]) < 1e-9 && Math.abs(start.z - b.at[2]) < 1e-9)
    assert.ok(Math.abs(start.y - side * b.at[1]) < 1e-9)
    assert.equal(start.scale, 1)
    assert.ok(start.turn === 0)
    assert.equal(bitAt(b, BURST_MS, 0, hung, 4).scale, 0)
    assert.equal(bitAt(b, BURST_MS * 3, 0, hung, 4).scale, 0)
  }
})

test('the pieces fly apart, and none falls through the floor', () => {
  const far = (ms: number, hung: boolean) => TURRET_BITS.map((b) => bitAt(b, ms, 45, hung, 3.4))
  for (const hung of [false, true]) {
    let spread = 0
    for (let ms = 0; ms <= BURST_MS; ms += 50) for (const p of far(ms, hung)) {
      assert.ok(p.y >= -3.4 - 1e-9)
      assert.ok(p.scale >= 0 && p.scale <= 1)
      spread = Math.max(spread, Math.hypot(p.x, p.z))
    }
    assert.ok(spread > 1.5, 'the pieces leave the cannon')
    assert.ok(spread < 5, 'and stay near it')
  }
  // A hung cannon throws nothing up through its ceiling.
  for (let ms = 0; ms <= BURST_MS; ms += 50) for (const p of far(ms, true)) assert.ok(p.y < 0.05)
})

test("the head's pieces turn with the head, the foot's do not", () => {
  const cheek = TURRET_BITS.find((b) => b.file === 'sentry-bit-cheek.glb' && b.at[0] > 0)!
  const base = TURRET_BITS.find((b) => b.file === 'sentry-bit-base.glb')!
  const turned = bitAt(cheek, 0, 90, false, 4)
  // +x turned a quarter about the vertical lands on -z (the scene's yaw, as in super-shards).
  assert.ok(Math.abs(turned.x) < 1e-9 && Math.abs(turned.z + cheek.at[0]) < 1e-9)
  assert.deepEqual(bitAt(base, 300, 90, false, 4), bitAt(base, 300, 0, false, 4))
})
