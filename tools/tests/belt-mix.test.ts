import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BELT_WEIGHTS, beltWeights, crowdShare, CROWD_FULL, CROWD_TIER } from '../../src/shared/belt-mix.ts'

// The crates' tiers, read off the table the game ships.
const table = readFileSync(new URL('../../src/shared/loot-table.ts', import.meta.url), 'utf8')
const tiers = [...table.matchAll(/^\s*\{ id: \d+,\s+name: '[^']+',\s+tier: (\d+)/gm)].map((m) => Number(m[1]))
const sum = (w: readonly number[]): number => w.reduce((a, b) => a + b, 0)
const good = (w: readonly number[]): number => sum(w.filter((_, i) => tiers[i] >= CROWD_TIER))
const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('one weight per crate of the table', () => {
  assert.equal(tiers.length, 17)
  assert.equal(BELT_WEIGHTS.length, tiers.length)
  assert.equal(tiers[0], 0)
})

test('alone or two, the belt is the one it always was', () => {
  for (const n of [0, 1, 2]) assert.deepEqual(beltWeights(n, tiers), [...BELT_WEIGHTS])
})

test('a crowd never changes how many crates pass: the total weight stays', () => {
  for (let n = 0; n <= 40; n++) near(sum(beltWeights(n, tiers)), sum(BELT_WEIGHTS))
})

test('the good crates climb with each player, twice as common at eight, never more', () => {
  for (let n = 3; n <= CROWD_FULL; n++) assert.ok(good(beltWeights(n, tiers)) > good(beltWeights(n - 1, tiers)))
  near(good(beltWeights(CROWD_FULL, tiers)), 2 * good(BELT_WEIGHTS))
  for (const n of [9, 14, 100]) assert.deepEqual(beltWeights(n, tiers), beltWeights(CROWD_FULL, tiers))
  assert.equal(crowdShare(CROWD_FULL), 1)
})

test('only the Basic Box pays for it, and it stays the first or second most common crate', () => {
  const full = beltWeights(CROWD_FULL, tiers)
  for (let i = 1; i < tiers.length; i++) near(full[i], BELT_WEIGHTS[i] * (tiers[i] >= CROWD_TIER ? 2 : 1))
  assert.ok(full[0] > 0)
  assert.ok(full.filter((w) => w > full[0]).length <= 1)
  // 22 Dec 2026, 9 to 13 players: 71 Basic Boxes bought an hour. Twice that must still pass.
  assert.ok(720 * full[0] / sum(full) > 2 * 71)
})
