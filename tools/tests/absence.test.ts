import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ABANDONED_MS, AWAY_WINDOW_MS, type AwayLedger, DAY_MS, FLOOR_PIECES, REVENGE_MS, REVENGE_WAIT_MS, THIEF_KEEP_OUT_MS,
  TRAP_KEEP_OUT_MAX_MS, awayStage, countAwayLoss, revengeOpen, trapKeepOutFor
} from '../../src/shared/absence.ts'

const H = 3600_000

/** Robs the base as often as the rule allows over a stretch of absence, and answers what is left. */
function robAllYouCan(pieces: number, from: number, to: number, step = 60_000): number {
  let ledger: AwayLedger | undefined, sealed = 0, left = pieces
  for (let t = from; t < to && left > 0; t += step) {
    if (t < sealed) continue
    left--
    const r = countAwayLoss(ledger, 0, left, t)
    ledger = r.ledger; sealed = r.sealUntil
  }
  return left
}

test('a floor here is a floor of the building', () => {
  const schemas = readFileSync(new URL('../../src/shared/schemas.ts', import.meta.url), 'utf8')
  assert.equal(Number(/SLOTS_PER_FLOOR = (\d+)/.exec(schemas)?.[1]), FLOOR_PIECES)
})

test('the three stages turn at one day and at seven', () => {
  assert.equal(awayStage(0), 'first-day')
  assert.equal(awayStage(DAY_MS - 1), 'first-day')
  assert.equal(awayStage(DAY_MS), 'week')
  assert.equal(awayStage(ABANDONED_MS), 'abandoned')
})

test('the first day costs a quarter, and one floor at most', () => {
  assert.equal(robAllYouCan(12, 0, DAY_MS), 9)
  assert.equal(robAllYouCan(20, 0, DAY_MS), 15)
  assert.equal(robAllYouCan(72, 0, DAY_MS), 66)
})

test('a small base loses one piece on the first day, then is sealed until it ends', () => {
  const r = countAwayLoss(undefined, 0, 2, 5 * H)
  assert.equal(r.cap, 1)
  assert.equal(r.sealUntil, DAY_MS)
})

test('from the second day, the share goes every eight hours', () => {
  assert.equal(robAllYouCan(72, DAY_MS, DAY_MS + AWAY_WINDOW_MS - 1), 66)
  // Three windows in the second day: a floor each on a full tower; 15, 12, 9 on twenty pieces.
  assert.equal(robAllYouCan(72, DAY_MS, 2 * DAY_MS - 1), 54)
  assert.equal(robAllYouCan(20, DAY_MS, 2 * DAY_MS - 1), 9)
})

test('no timing takes more than a floor within eight hours', () => {
  // The worst a patient thief can do: start at any hour, pause for any time, then take all they can.
  for (let start = 0; start < 9 * 24; start += 5) for (let pause = 0; pause <= 24; pause++) for (const first of [1, 5, 6]) {
    let ledger: AwayLedger | undefined, sealed = 0, left = 72
    const times: number[] = []
    const take = (t: number): void => {
      if (t < sealed) return
      left--
      const r = countAwayLoss(ledger, 0, left, t)
      ledger = r.ledger; sealed = r.sealUntil; times.push(t)
    }
    for (let i = 0; i < first; i++) take(start * H + i * 60_000)
    for (let i = 0; i < 12; i++) take((start + pause) * H + i * 60_000)
    for (const t of times) {
      const n = times.filter((x) => x >= t && x < t + AWAY_WINDOW_MS - 20 * 60_000).length
      assert.ok(n <= FLOOR_PIECES, `start ${start}h, pause ${pause}h, first ${first}: ${n}`)
    }
  }
})

test('a window left open closes after eight hours and the count starts again', () => {
  const a = countAwayLoss(undefined, 0, 19, 2 * DAY_MS)
  assert.equal(a.sealUntil, 0)
  const b = countAwayLoss(a.ledger, 0, 18, 2 * DAY_MS + AWAY_WINDOW_MS)
  assert.equal(b.lost, 1)
})

test('an abandoned base gives one floor a day, until it is empty', () => {
  assert.equal(robAllYouCan(72, ABANDONED_MS, ABANDONED_MS + DAY_MS - 1), 66)
  assert.equal(robAllYouCan(72, ABANDONED_MS, ABANDONED_MS + 3 * DAY_MS - 1), 54)
  assert.equal(robAllYouCan(4, ABANDONED_MS, ABANDONED_MS + H), 0)
})

test('a new departure starts a new count', () => {
  const a = countAwayLoss(undefined, 0, 2, H)
  const b = countAwayLoss(a.ledger, 2 * H, 19, 3 * H)
  assert.equal(b.lost, 1)
  assert.equal(b.sealUntil, 0)
})

test('a trap keeps its catch out a minute, then up to thirty', () => {
  assert.equal(trapKeepOutFor(0), THIEF_KEEP_OUT_MS)
  assert.equal(trapKeepOutFor(4 * H), TRAP_KEEP_OUT_MAX_MS)
  assert.equal(trapKeepOutFor(30 * DAY_MS), TRAP_KEEP_OUT_MAX_MS)
})

test('revenge waits for the return, then runs a day', () => {
  assert.equal(revengeOpen(0, undefined, 5 * DAY_MS), true)
  assert.equal(revengeOpen(0, undefined, REVENGE_WAIT_MS + 1), false)
  const back = 5 * DAY_MS
  assert.equal(revengeOpen(0, back + REVENGE_MS, back + REVENGE_MS - 1), true)
  assert.equal(revengeOpen(0, back + REVENGE_MS, back + REVENGE_MS), false)
})
