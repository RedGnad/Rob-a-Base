// The Grand Rush prize rule (src/shared/grand-rush.ts). Run: node --test tools/tests/grand-rush.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rankRush, rankOf, rushWinners, GRAND_PRIZE_FLOOR, GRAND_PRIZE_MANA, GRAND_PRIZE_TOTAL } from '../../src/shared/grand-rush.ts'
import type { RushEntry } from '../../src/shared/grand-rush.ts'

const e = (id: string, bases: number, reachedAt: number, canWin = true): RushEntry => ({ id, name: id.toUpperCase(), bases, reachedAt, canWin })

test('the three sums add up to the prize', () => {
  assert.equal(GRAND_PRIZE_MANA.reduce((a, b) => a + b, 0), GRAND_PRIZE_TOTAL)
})

test('best count first', () => {
  const r = rankRush([e('a', 3, 10), e('b', 5, 90), e('c', 4, 50)])
  assert.deepEqual(r.map((x) => x.id), ['b', 'c', 'a'])
})

test('at equal counts, whoever reached it first', () => {
  const r = rankRush([e('late', 4, 200), e('early', 4, 100)])
  assert.deepEqual(r.map((x) => x.id), ['early', 'late'])
})

test('a guest and the owner have a count and no rank', () => {
  const r = rankRush([e('guest', 9, 10, false), e('a', 3, 20)])
  assert.deepEqual(r.map((x) => x.id), ['a'])
  assert.equal(rankOf(r, 'guest'), 0)
  assert.equal(rankOf(r, 'a'), 1)
})

test('a player with no base robbed is not ranked', () => {
  assert.equal(rankRush([e('a', 0, 0)]).length, 0)
})

test('three winners above the floor get 50, 30, 20', () => {
  const w = rushWinners(rankRush([e('a', 6, 1), e('b', 5, 2), e('c', 4, 3), e('d', 4, 4)]))
  assert.deepEqual(w.map((x) => [x.id, x.mana]), [['a', 50], ['b', 30], ['c', 20]])
})

test('a place under the floor is not paid and does not move up', () => {
  const under = GRAND_PRIZE_FLOOR - 1
  const w = rushWinners(rankRush([e('a', GRAND_PRIZE_FLOOR + 2, 1), e('b', under, 2), e('c', under, 3)]))
  assert.deepEqual(w.map((x) => [x.id, x.mana]), [['a', 50]])
})

test('nobody above the floor, nobody paid', () => {
  assert.equal(rushWinners(rankRush([e('a', GRAND_PRIZE_FLOOR - 1, 1)])).length, 0)
})

test('one prize per player: an id appears once', () => {
  const w = rushWinners(rankRush([e('a', 6, 1), e('b', 5, 2), e('c', 4, 3)]))
  assert.equal(new Set(w.map((x) => x.id)).size, w.length)
})
