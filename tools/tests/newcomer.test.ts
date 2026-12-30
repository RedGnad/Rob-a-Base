import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NEWCOMER_MS, closedTo, closureLine } from '../../src/shared/newcomer.ts'

const MIN = 60_000
const now = 1_798_600_000_000

test('a new player has thirty minutes, counted as a date', () => {
  assert.equal(NEWCOMER_MS, 30 * MIN)
  const until = now + NEWCOMER_MS
  assert.deepEqual(closedTo(false, until, 0, now), { until, newcomer: true })
  assert.deepEqual(closedTo(false, until, 0, until - 1), { until, newcomer: true })
  // Open at the date itself, whether or not anybody was here to see it.
  assert.equal(closedTo(false, until, 0, until), null)
})

test('the new player is never kept out of their own base, nor shown the field', () => {
  assert.equal(closedTo(true, now + NEWCOMER_MS, 0, now), null)
  assert.equal(closedTo(true, 0, now + MIN, now), null)
})

test('a base that never was a newcomer\'s, or no longer is, is closed only to those it banned', () => {
  assert.equal(closedTo(false, 0, 0, now), null)
  assert.equal(closedTo(false, now - 5 * MIN, 0, now), null)
  assert.deepEqual(closedTo(false, 0, now + MIN, now), { until: now + MIN, newcomer: false })
})

test('with both reasons at once the later one is told, since the base opens then', () => {
  assert.deepEqual(closedTo(false, now + 10 * MIN, now + MIN, now), { until: now + 10 * MIN, newcomer: true })
  assert.deepEqual(closedTo(false, now + MIN, now + 10 * MIN, now), { until: now + 10 * MIN, newcomer: false })
})

test('the line at the wall says whose base it is and how long is left', () => {
  assert.equal(closureLine('Luna', { until: 0, newcomer: true }, '12m'), 'LUNA IS NEW HERE  ·  opens in 12m')
  // The line a banned thief already reads stays as it was.
  assert.equal(closureLine('Luna', { until: 0, newcomer: false }, '45s'), 'LUNA\'S BASE  ·  closed to you 45s')
})
