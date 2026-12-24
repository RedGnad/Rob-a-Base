import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ABANDONED_MS, DAY_MS, repairNeed, wearDue, wearFloors } from '../../src/shared/absence.ts'

// What a storey holds (`SENTRY_MAX_CHARGES`, src/shared/schemas.ts, which a plain node test cannot load).
const SENTRY_MAX_CHARGES = 20

// Turret wear (founder, 24 Dec 2026): one charge on each guarded storey for every full day its owner is away.
const LEFT = Date.UTC(2026, 11, 23, 2, 0)
const H = 3600_000

test('a full day away takes one charge from each guarded storey, and keeps the hours past it', () => {
  const r = wearDue(0, LEFT + DAY_MS + 5 * H, LEFT)
  assert.equal(r.days, 1)
  assert.equal(r.wornAt, LEFT + DAY_MS)
  assert.deepEqual(wearFloors([16, 19, 0, 1], r.days), { floors: [15, 18, 0, 0], lost: 3 })
})

test('under a day away takes nothing, and the next look does not count a day twice', () => {
  assert.equal(wearDue(0, LEFT + DAY_MS - 1, LEFT).days, 0)
  const first = wearDue(0, LEFT + DAY_MS, LEFT)
  assert.equal(first.days, 1)
  assert.equal(wearDue(first.wornAt, LEFT + DAY_MS + 60_000, LEFT).days, 0)
})

test('a look every minute and a server asleep three days give the same total', () => {
  const asleep = wearDue(0, LEFT + 3 * DAY_MS + H, LEFT)
  assert.equal(asleep.days, 3)
  assert.deepEqual(wearFloors([20, 2], asleep.days), { floors: [17, 0], lost: 5 })
  let wornAt = 0, days = 0
  for (let t = LEFT; t <= LEFT + 3 * DAY_MS + H; t += 60_000) {
    const r = wearDue(wornAt, t, LEFT)
    wornAt = r.wornAt; days += r.days
  }
  assert.equal(days, 3)
})

test('a week away costs one charge a day until the turrets go off, then nothing more goes', () => {
  const r = wearDue(0, LEFT + 30 * DAY_MS, LEFT)
  assert.equal(r.days, ABANDONED_MS / DAY_MS)
  assert.deepEqual(wearFloors([20, 5], r.days), { floors: [13, 0], lost: 12 })
  assert.equal(wearDue(r.wornAt, LEFT + 60 * DAY_MS, LEFT).days, 0)
})

test('an owner back every day never loses a charge', () => {
  let wornAt = 0, lost = 0
  for (let d = 0; d < 7; d++) {
    // Leaves at 03:00 each day and is back 23 hours later: no absence reaches a full day.
    const left = LEFT + d * DAY_MS + H
    const r = wearDue(wornAt, left + 23 * H, left)
    wornAt = r.wornAt; lost += r.days
  }
  assert.equal(lost, 0)
})

test('the days are counted from the departure, not from a clock left by the earlier rule', () => {
  // The 23 Dec rule left `wornAt` stamps older than the last departure: time spent here is not absence.
  const staleClock = LEFT - 20 * H
  assert.equal(wearDue(staleClock, LEFT + 10 * H, LEFT).days, 0)
  assert.equal(wearDue(staleClock, LEFT + DAY_MS, LEFT).days, 1)
})

test('two absences do not add up: a return starts the count again', () => {
  const first = wearDue(0, LEFT + 20 * H, LEFT)
  const leftAgain = LEFT + 21 * H
  assert.equal(first.days + wearDue(first.wornAt, leftAgain + 20 * H, leftAgain).days, 0)
})

// REPAIR ALL (founder, 24 Dec 2026): every open storey that still holds a charge goes back to full.
test('repair counts the missing charges of the storeys that still hold one', () => {
  assert.deepEqual(repairNeed([19, 17, 0, SENTRY_MAX_CHARGES, 11], 5, SENTRY_MAX_CHARGES), { charges: 1 + 3 + 9, floors: 3 })
})

test('repair leaves a storey at zero alone, and a full base has nothing to repair', () => {
  assert.deepEqual(repairNeed([0, 0], 2, SENTRY_MAX_CHARGES), { charges: 0, floors: 0 })
  assert.deepEqual(repairNeed([SENTRY_MAX_CHARGES, SENTRY_MAX_CHARGES], 2, SENTRY_MAX_CHARGES), { charges: 0, floors: 0 })
})

test('repair stops at the storeys the base has open', () => {
  assert.deepEqual(repairNeed([19, 19, 19], 1, SENTRY_MAX_CHARGES), { charges: 1, floors: 1 })
})

test('a super base that armed its own tier repairs to forty', () => {
  // `SUPER_SENTRY_MAX_CHARGES`, src/shared/schemas.ts: what a storey holds once the BASTION is armed.
  assert.deepEqual(repairNeed([33], 1, 40), { charges: 7, floors: 1 })
  assert.deepEqual(repairNeed([40, 20, 0], 3, 40), { charges: 20, floors: 1 })
})
