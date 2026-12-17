import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONTEST_MS, contestedFor, markContested } from '../../src/server/contested.ts'

test('a piece nobody touched is free', () => {
  assert.equal(contestedFor('free', 3, 1000), 0)
})

test('a piece is held for the attempt and one minute more, then free', () => {
  markContested('a', 3, 12_000)
  assert.equal(contestedFor('a', 3, 0), 12_000 + CONTEST_MS)
  assert.equal(contestedFor('a', 3, 12_000 + CONTEST_MS - 1), 1)
  assert.equal(contestedFor('a', 3, 12_000 + CONTEST_MS), 0)
})

test('the other pieces and the other owners are not held', () => {
  markContested('b', 5, 10_000)
  assert.equal(contestedFor('b', 4, 0), 0)
  assert.equal(contestedFor('c', 5, 0), 0)
})

test('a second thief never shortens the hold', () => {
  markContested('d', 2, 20_000)
  markContested('d', 2, 5_000)
  assert.equal(contestedFor('d', 2, 0), 20_000 + CONTEST_MS)
})
