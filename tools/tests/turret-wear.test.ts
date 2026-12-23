import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ABANDONED_MS, DAY_MS, wearDue, wearFloors } from '../../src/shared/absence.ts'

// Turret wear (founder, 23 Dec 2026): one charge a day on each guarded storey, stopped while the turrets are off.
const T0 = Date.UTC(2026, 11, 23, 2, 0)
const H = 3600_000

test('the clock starts on the first look, with nothing taken', () => {
  assert.deepEqual(wearDue(0, T0, Infinity), { days: 0, wornAt: T0 })
})

test('one day takes one charge from each guarded storey, and keeps the hours past it', () => {
  const r = wearDue(T0, T0 + DAY_MS + 5 * H, Infinity)
  assert.equal(r.days, 1)
  assert.equal(r.wornAt, T0 + DAY_MS)
  assert.deepEqual(wearFloors([16, 19, 0, 1], r.days), { floors: [15, 18, 0, 0], lost: 3 })
})

test('under a day takes nothing, and the next look does not count it twice', () => {
  assert.deepEqual(wearDue(T0, T0 + DAY_MS - 1, Infinity), { days: 0, wornAt: T0 })
  const first = wearDue(T0, T0 + DAY_MS, Infinity)
  assert.equal(wearDue(first.wornAt, T0 + DAY_MS + 60_000, Infinity).days, 0)
})

test('a server asleep three days catches them up once', () => {
  const r = wearDue(T0, T0 + 3 * DAY_MS + H, Infinity)
  assert.equal(r.days, 3)
  assert.deepEqual(wearFloors([20, 2], r.days), { floors: [17, 0], lost: 5 })
})

test('a week away costs one charge a day until the turrets go off, then nothing more goes', () => {
  const left = T0 + 2 * H
  const off = left + ABANDONED_MS
  const r = wearDue(T0, T0 + 30 * DAY_MS, off)
  // Seven days to the hour hold seven turns of the day: the seventh comes two hours before the turrets go off.
  assert.equal(r.days, 7)
  assert.deepEqual(wearFloors([20, 5], r.days), { floors: [13, 0], lost: 12 })
  // While off the clock is held at the present: the owner back a month later starts a fresh day.
  assert.equal(r.wornAt, T0 + 30 * DAY_MS)
  assert.equal(wearDue(r.wornAt, T0 + 30 * DAY_MS + H, Infinity).days, 0)
})

test('an owner back every day still loses one a day: the daily action is the recharge', () => {
  let wornAt = T0, lost = 0, floors = [20]
  for (let d = 1; d <= 7; d++) {
    // Here an hour a day, away the rest: the departure is a day old at most, far from the week.
    const r = wearDue(wornAt, T0 + d * DAY_MS + 30 * 60_000, T0 + (d - 1) * DAY_MS + H + ABANDONED_MS)
    const w = wearFloors(floors, r.days)
    wornAt = r.wornAt; floors = w.floors; lost += w.lost
  }
  assert.equal(lost, 7)
})
