import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { farBlocks, farPlan, farStoreyDraws, singleStoreyDraws, farBaseDraws, signDraws, FAR_BLOCK_SIZES, STREET_FAR_DRAWS, STOREY_TRIANGLES, FAR_STOREY_TRIANGLES, GROUND_EXTRA_TRIANGLES, PIECE_TRIANGLES, farBaseTriangles, nearExtraTriangles, STREET_FAR_TRIANGLES, TRIANGLE_BUDGET, DECOR_TRIANGLES, NEAR_RESERVE_TRIANGLES, SENTRY_TRIANGLES, PAD_TRIANGLES, POOL_TRIANGLES, PODIUM_STEP_TRIANGLES, LIFT_STOREY_TRIANGLES, GATE_TRIANGLES, wallDistance, DESKTOP_TRIANGLE_BUDGET } from '../../src/shared/far-blocks.ts'

const schemas = readFileSync(new URL('../../src/shared/schemas.ts', import.meta.url), 'utf8')
const MAX_FLOORS = Number(/export const MAX_FLOORS = (\d+)/.exec(schemas)![1])

test('every height is covered once, from the ground up, without a gap', () => {
  for (let n = 0; n <= MAX_FLOORS; n++) {
    const blocks = farBlocks(n)
    let next = 0
    for (const b of blocks) {
      assert.equal(b.start, next, `height ${n}`)
      assert.ok(b.size === 1 || FAR_BLOCK_SIZES.includes(b.size), `height ${n} uses a size that has no file`)
      next += b.size
    }
    assert.equal(next, n)
    assert.ok(blocks.filter((b) => b.size === 1).length <= 1, `height ${n} leaves more than one storey alone`)
  }
})

test('the climbs stop one storey short of the roof', () => {
  assert.deepEqual(farPlan(1), { structure: [{ start: 0, size: 1 }], climbs: [] })
  assert.deepEqual(farPlan(7).climbs, [{ start: 0, size: 4 }, { start: 4, size: 2 }])
  assert.deepEqual(farPlan(12).structure, [{ start: 0, size: 8 }, { start: 8, size: 4 }])
})

test('blocks never cost more than single storeys, and far less on a tower', () => {
  for (let n = 1; n <= MAX_FLOORS; n++) assert.ok(farStoreyDraws(n) <= singleStoreyDraws(n) - 1, `height ${n}`)
  assert.equal(farStoreyDraws(1), 3)
  assert.equal(farStoreyDraws(7), 11)
  assert.equal(farStoreyDraws(12), 9)
})

test('a far base counts its pieces and its sign', () => {
  assert.equal(signDraws('', 3), 0)
  assert.equal(signDraws('Red G', 0), 5)
  assert.equal(signDraws('Tower', 11), 1 + 5 + 1 + 2)
  assert.equal(farBaseDraws(1, 0, signDraws('Tower', 0)), 2 + 3 + 6)
  assert.equal(farBaseDraws(12, 72, 0), 2 + 9 + 72)
})

test('the street holds more than fifty newcomers and at least seven full towers', () => {
  assert.ok(Math.floor(STREET_FAR_DRAWS / farBaseDraws(1, 0, signDraws('Newcomer', 0))) >= 50)
  assert.ok(Math.floor(STREET_FAR_DRAWS / farBaseDraws(MAX_FLOORS, MAX_FLOORS * 6, signDraws('A long name ok', 29))) >= 7)
})

test('every block the game can ask for exists as a file', () => {
  const far = new URL('../../assets/Models/far/', import.meta.url)
  const models = readFileSync(new URL('../../src/client/toy.ts', import.meta.url), 'utf8')
  assert.ok(models.includes('accent-${suffixe}.glb') && models.includes('glass-skin-${p.skin}.glb'), 'the storey model names changed: update this test and the block builder')
  for (const size of FAR_BLOCK_SIZES) {
    for (const part of ['storey-ground', 'storey-upper', 'glass', 'accent-0', 'accent-7', 'climb-0', 'climb-7', 'accent-skin-1', 'accent-skin-13', 'climb-skin-13', 'glass-skin-13']) {
      const file = new URL(`${part}-x${size}.gltf`, far)
      assert.ok(existsSync(file), `${part}-x${size}.gltf is missing: run tools/model/build-far-blocks.py`)
      const js = JSON.parse(readFileSync(file, 'utf8'))
      for (const ref of [...js.buffers, ...js.images]) assert.ok(existsSync(new URL(ref.uri, far)), `${part}-x${size} names ${ref.uri}, which is missing`)
    }
  }
  // The storey a height leaves alone wears the far accent and climb as blocks of one.
  for (const part of ['accent-0', 'accent-7', 'climb-0', 'climb-7', 'accent-skin-1', 'accent-skin-13', 'climb-skin-13']) {
    assert.ok(existsSync(new URL(`${part}-x1.gltf`, far)), `${part}-x1.gltf is missing: run tools/model/build-far-blocks.py`)
  }
})

/** Triangles of a far block: its index count over three. */
function farTriangles(name: string): number {
  const js = JSON.parse(readFileSync(new URL(`../../assets/Models/far/${name}.gltf`, import.meta.url), 'utf8'))
  return js.accessors[js.meshes[0].primitives[0].indices].count / 3
}

/** Triangles of a .glb: the index count of every primitive, over three. */
function triangles(path: string): number {
  const data = readFileSync(new URL(`../../${path}`, import.meta.url))
  const js = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'))
  let n = 0
  for (const m of js.meshes) for (const p of m.primitives) n += js.accessors[p.indices].count / 3
  return n
}

test('the triangle counts are the files\' own', () => {
  const upper = triangles('assets/Models/storey-upper.glb')
  assert.equal(upper + triangles('assets/Models/glass.glb') + triangles('assets/Models/accent-0.glb') + triangles('assets/Models/climb-0.glb'), STOREY_TRIANGLES)
  assert.equal(triangles('assets/Models/storey-ground.glb') - upper, GROUND_EXTRA_TRIANGLES)
  PIECE_TRIANGLES.forEach((n, rarity) => assert.equal(triangles(`assets/toy/item-${rarity}.glb`), n, `rarity ${rarity}`))
  // No skin's storey is heavier than the plain one the budget counts.
  for (let skin = 1; skin <= 13; skin++) {
    // Classic dress and super dress alike.
    for (const dress of ['', '-super']) {
      assert.ok(triangles(`assets/Models/accent-skin-${skin}${dress}.glb`) <= triangles(`assets/Models/accent-${dress === '' ? '0' : 'super'}.glb`), `skin ${skin}${dress}`)
      assert.ok(triangles(`assets/Models/climb-skin-${skin}${dress}.glb`) <= triangles('assets/Models/climb-0.glb'), `skin ${skin}${dress}`)
    }
  }
})

test('a far storey is the far files\' own weight, at every block size', () => {
  const upper = triangles('assets/Models/storey-upper.glb'), glass = triangles('assets/Models/glass.glb')
  assert.equal(upper + glass + farTriangles('accent-0-x1') + farTriangles('climb-0-x1'), FAR_STOREY_TRIANGLES)
  for (const size of FAR_BLOCK_SIZES) {
    const block = farTriangles(`storey-upper-x${size}`) + farTriangles(`glass-x${size}`) + farTriangles(`accent-0-x${size}`) + farTriangles(`climb-0-x${size}`)
    assert.equal(block, size * FAR_STOREY_TRIANGLES, `size ${size}`)
    assert.equal(farTriangles(`storey-ground-x${size}`) - farTriangles(`storey-upper-x${size}`), GROUND_EXTRA_TRIANGLES)
  }
  for (let skin = 1; skin <= 13; skin++) {
    for (const dress of ['', '-super']) {
      assert.ok(farTriangles(`accent-skin-${skin}${dress}-x1`) <= farTriangles(`accent-${dress === '' ? '0' : 'super'}-x1`), `skin ${skin}${dress}`)
      assert.ok(farTriangles(`climb-skin-${skin}${dress}-x1`) <= farTriangles('climb-0-x1'), `skin ${skin}${dress}`)
    }
  }
})

test('what a base adds in full is the files\' own weight', () => {
  assert.equal(triangles('assets/toy/sentry-foot.glb') + triangles('assets/toy/sentry-head.glb'), SENTRY_TRIANGLES)
  assert.equal(triangles('assets/toy/pad-socle.glb'), PAD_TRIANGLES)
  assert.equal(triangles('assets/toy/pad-ffd700.glb'), PAD_TRIANGLES)
  assert.equal(triangles('assets/toy/pool-00e5ff-3.glb'), POOL_TRIANGLES)
  for (const steps of [1, 2, 3, 4]) assert.equal(triangles(`assets/toy/podium-${steps}.glb`), steps * PODIUM_STEP_TRIANGLES)
  for (const floors of [2, 7, MAX_FLOORS]) assert.equal(triangles(`assets/Models/lift-${floors}.glb`), floors * LIFT_STOREY_TRIANGLES)
  assert.equal(triangles('assets/Models/portcullis.glb') + triangles('assets/Models/shield.glb') + triangles('assets/Models/shield-glass.glb'), GATE_TRIANGLES)
  assert.equal(nearExtraTriangles(1, 0, 0, 0, 0), STOREY_TRIANGLES - FAR_STOREY_TRIANGLES + LIFT_STOREY_TRIANGLES + GATE_TRIANGLES)
})

test('a full tower of Secrets fits the street several times, and the street stays under the phone warning', () => {
  const tower = farBaseTriangles(MAX_FLOORS, new Array(MAX_FLOORS * 6).fill(6))
  assert.equal(tower, MAX_FLOORS * 1082 + 164 + MAX_FLOORS * 6 * 1224)
  assert.ok(Math.floor(STREET_FAR_TRIANGLES / tower) >= 4)
  assert.ok(STREET_FAR_TRIANGLES + DECOR_TRIANGLES + NEAR_RESERVE_TRIANGLES <= 1_000_000)
  // The reserve holds the heaviest base a player can own, shown in full: every storey armed, every piece on the tallest podium.
  const full = nearExtraTriangles(MAX_FLOORS, MAX_FLOORS, MAX_FLOORS * 6, MAX_FLOORS * 6, MAX_FLOORS * 6 * 4)
  assert.ok(full <= NEAR_RESERVE_TRIANGLES + (1_000_000 - TRIANGLE_BUDGET), `a full tower adds ${full}`)
  // A street full to the server's ceiling leaves the client that much to spend on detail.
  assert.ok(TRIANGLE_BUDGET - DECOR_TRIANGLES - STREET_FAR_TRIANGLES >= 150_000)
})

test('reach is measured from the walls: a player a metre off a corner is as close as one a metre off a face', () => {
  const side = 14
  assert.equal(wallDistance(0, 0, side), 0)
  assert.equal(wallDistance(6.9, -6.9, side), 0)
  assert.equal(wallDistance(8, 0, side), 1)
  assert.equal(wallDistance(0, -13, side), 6)
  assert.ok(Math.abs(wallDistance(8, 8, side) - Math.SQRT2) < 1e-9)
  // The founder's spot of 18 Dec: 13.5 m from the centre on the diagonal, outside the old circle of 13, 2.6 m from the corner.
  assert.ok(Math.hypot(9.55, 9.55) > 13 && wallDistance(9.55, 9.55, side) < 6)
})

test('a computer may hold more than a phone, and less than the Explorer\'s own figure for the scene', () => {
  assert.ok(DESKTOP_TRIANGLE_BUDGET > TRIANGLE_BUDGET && DESKTOP_TRIANGLE_BUDGET < 1_440_000)
  // On a street full to the server's ceiling, a computer still affords two full towers in detail.
  const full = nearExtraTriangles(MAX_FLOORS, MAX_FLOORS, MAX_FLOORS * 6, MAX_FLOORS * 6, MAX_FLOORS * 6 * 4)
  assert.ok(DESKTOP_TRIANGLE_BUDGET - DECOR_TRIANGLES - STREET_FAR_TRIANGLES >= 2 * full)
})

test('a super base of one floor wears the pair of rings validated on 23 Dec, and no other', async () => {
  const { ringPlan } = await import('../../src/shared/far-blocks.ts')
  const plan = ringPlan(1, 4)
  assert.equal(plan.length, 2)
  assert.ok(Math.abs(plan[0].y - 6.84) < 1e-9 && Math.abs(plan[1].y - 5.5) < 1e-9)
  assert.notEqual(plan[0].look, plan[1].look)
})

test('no ring of a super base goes into the ground, and one turns near it from two floors up', async () => {
  const { ringPlan, ringDip, RING_GROUND_CLEAR } = await import('../../src/shared/far-blocks.ts')
  for (let n = 1; n <= MAX_FLOORS; n++) {
    const lows = ringPlan(n, 4).map((r) => r.y - ringDip(r.look))
    assert.ok(Math.min(...lows) >= RING_GROUND_CLEAR - 1e-9, `${n} floors: a ring dips to ${Math.min(...lows).toFixed(2)} m`)
    if (n >= 2) assert.ok(Math.abs(Math.min(...lows) - RING_GROUND_CLEAR) < 1e-9, `${n} floors: no ring near the ground`)
  }
})

test('the rings over the roof and round the floors come in crossed pairs', async () => {
  const { ringPlan, ringDip, superLightDraws } = await import('../../src/shared/far-blocks.ts')
  assert.deepEqual([1, 2, 3, 4, 5, 6, 12].map((n) => ringPlan(n, 4).length), [2, 3, 5, 5, 7, 7, 13])
  for (let n = 1; n <= MAX_FLOORS; n++) {
    const plan = ringPlan(n, 4)
    const pairs = n >= 2 ? plan.length - 1 : plan.length
    for (let i = 0; i < pairs; i += 2) {
      const [a, b] = [plan[i], plan[i + 1]]
      assert.notEqual(a.look, b.look, `${n} floors, pair ${i / 2}`)
      // Tilted against each other, they cross when the gap between their centres is less than what each dips and rises.
      assert.ok(a.y - b.y > 0 && a.y - b.y < Math.min(ringDip(a.look), ringDip(b.look)), `${n} floors, pair ${i / 2}`)
    }
    // The rings, the shards of both rings, and four planes of lightning (super-shards.test.ts counts the shards).
    assert.equal(superLightDraws(n), plan.length + (7 + n - 1) + (5 + n - 1) + 4)
  }
})

test('the light of a super base is shown nearest first, and one that does not fit does not stop the next', async () => {
  const { wholeLights } = await import('../../src/shared/far-blocks.ts')
  const light = (id: number, rank: number, draws: number) => ({ id, rank, draws, tris: 0 })
  const ids = (allowance: number) => wholeLights([light(1, 60, 27), light(2, 20, 27), light(3, -1, 40), light(4, 40, 45), light(5, 90, 18)], allowance).map((l) => l.id)
  // Room for all: the one the player stands at, then by distance.
  assert.deepEqual(ids(200), [3, 2, 4, 1, 5])
  // 40 for the first and 27 for the nearest leave 33: the one at 40 m asks 45 and waits, the one at 60 m fits.
  assert.deepEqual(ids(100), [3, 2, 1])
  // Nothing to spend: the player's own, and those within reach, are lit all the same.
  assert.deepEqual(ids(0), [3])
})

test('the super bases of the 30 Dec street are all lit whole on a phone, and a street of super bases stays bounded', async () => {
  const { superLightDraws, wholeLights, LIGHT_DRAWS, DESKTOP_LIGHT_DRAWS } = await import('../../src/shared/far-blocks.ts')
  const street = (floors: number[]) => floors.map((n, i) => ({ id: i, rank: 10 * i, draws: superLightDraws(n), tris: 0 }))
  const spent = (floors: number[], allowance: number) => wholeLights(street(floors), allowance).reduce((n, l) => n + l.draws, 0)
  // Four, three and two floors that day.
  assert.equal(wholeLights(street([4, 3, 2]), LIGHT_DRAWS).length, 3)
  const full = new Array(22).fill(4)
  assert.equal(wholeLights(street(full), LIGHT_DRAWS).length, 5)
  assert.equal(wholeLights(street(full), DESKTOP_LIGHT_DRAWS).length, 17)
  for (const floors of [full, new Array(22).fill(MAX_FLOORS)]) {
    assert.ok(spent(floors, LIGHT_DRAWS) <= LIGHT_DRAWS && spent(floors, DESKTOP_LIGHT_DRAWS) <= DESKTOP_LIGHT_DRAWS)
  }
  // The tallest super base is lit whole on a phone too.
  assert.ok(superLightDraws(MAX_FLOORS) <= LIGHT_DRAWS)
})

test('what the light weighs does not depend on the base being near: its runes alone come with the towers', async () => {
  const { superLightTriangles, superRuneTriangles, superLightDraws, SUPER_FAR_TRIANGLES } = await import('../../src/shared/far-blocks.ts')
  for (let n = 1; n <= MAX_FLOORS; n++) {
    const shards = (7 + n - 1) + (5 + n - 1)
    assert.equal(superLightTriangles(n), 12 * shards + 4 * (superLightDraws(n) - shards))
    // The super dress of the towers, against the plain one: what the runes add to a near base.
    assert.equal(superRuneTriangles(n), 320 * n)
  }
  // The whole light of every base on a street of super bases stays a detail beside the towers.
  assert.ok(22 * (SUPER_FAR_TRIANGLES + superLightTriangles(4)) < 10_000)
})
