import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lostPieces, groupLoss, rowsOf, LOSS_PLACES } from '../../src/shared/prestige-bill.ts'

// Codes as the game writes them: the rarity in the hundreds, the mutation in the units.
const picture = (c: number) => `toy-${Math.floor(c / 100) % 10}-${c % 100}`
const value = (c: number) => Math.floor(c / 100) % 10 * 10 + (c % 100) + (Math.floor(c / 1000))

test('the lost pieces are the shelves less the kept ones, duplicates counted one by one', () => {
  assert.deepEqual(lostPieces([200, 100, 100, 201, 0], [201]), [200, 100, 100, 0])
  assert.deepEqual(lostPieces([100, 100], [100]), [100])
  assert.deepEqual(lostPieces([300], []), [300])
  assert.deepEqual(lostPieces([], []), [])
})

test('pieces with the same picture share a place with their count, the most valuable first', () => {
  const { groups, more } = groupLoss([0, 100, 0, 300, 100, 100, 0, 0], picture, value)
  assert.deepEqual(groups, [{ code: 300, count: 1 }, { code: 100, count: 3 }, { code: 0, count: 4 }])
  assert.equal(more, 0)
})

test('a group shows its most valuable piece', () => {
  const { groups } = groupLoss([200, 1200, 200], picture, value)
  assert.deepEqual(groups, [{ code: 1200, count: 3 }])
})

test('past sixteen kinds the last place counts the pieces left unshown', () => {
  const codes: number[] = []
  for (let r = 0; r < 7; r++) for (let m = 0; m < 3; m++) codes.push(r * 100 + m, r * 100 + m)
  const { groups, more } = groupLoss(codes, picture, value)
  assert.equal(groups.length, LOSS_PLACES - 1)
  assert.equal(more, codes.length - groups.reduce((n, g) => n + g.count, 0))
  assert.equal(groups.reduce((n, g) => n + g.count, 0) + more, codes.length)
  // The ones left out are the least valuable.
  assert.ok(groups.every((g) => value(g.code) >= 20))
})

test('exactly sixteen kinds all get a place', () => {
  const codes = Array.from({ length: 16 }, (_, i) => Math.floor(i / 3) * 100 + (i % 3))
  const { groups, more } = groupLoss(codes, picture, value)
  assert.equal(groups.length, 16)
  assert.equal(more, 0)
})

test('rows stay even and never pass eight', () => {
  assert.deepEqual(rowsOf([1, 2, 3]).map((r) => r.length), [3])
  assert.deepEqual(rowsOf([1, 2, 3, 4, 5, 6, 7, 8]).map((r) => r.length), [8])
  assert.deepEqual(rowsOf([1, 2, 3, 4, 5, 6, 7, 8, 9]).map((r) => r.length), [5, 4])
  assert.deepEqual(rowsOf(Array.from({ length: 16 }, (_, i) => i)).map((r) => r.length), [8, 8])
  assert.deepEqual(rowsOf([]), [])
})
