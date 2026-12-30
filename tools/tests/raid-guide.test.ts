import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type RaidSpot, RAID_SWITCH_M, RAID_INSIDE_M, openStorey, chooseRaid, storeyReached, stillBelow, raidLeg } from '../../src/shared/raid-guide.ts'

const EMPTY = -1
/** A base's shelves from the pieces on each storey, six pedestals a storey. */
const shelves = (...pieces: number[]): number[] => pieces.flatMap((n) => Array.from({ length: 6 }, (_, k) => (k < n ? 12 : EMPTY)))
const open = (items: number[], charges: number[]): number => openStorey(items, charges, 6, EMPTY)

test('the lowest storey with a piece and no turret, and never a guarded or an empty one', () => {
  assert.equal(open(shelves(3), []), 0, 'no turret at all')
  assert.equal(open(shelves(3, 2), [8]), 1, 'guarded below, open above')
  assert.equal(open(shelves(3, 0, 2), [8]), 2, 'the storey between is empty')
  assert.equal(open(shelves(0, 2), []), 1, 'nothing left on the ground floor')
  assert.equal(open(shelves(3, 2, 6), [20, 3, 1]), -1, 'every storey is guarded')
  assert.equal(open(shelves(0, 0), []), -1, 'nothing to take')
  assert.equal(open([], []), -1)
  assert.equal(open(shelves(3, 2), [0, 8]), 0, 'a turret worn down to nothing guards nothing')
})

test('a piece on the last pedestal of a storey opens that storey and not the next', () => {
  const items = Array.from({ length: 18 }, () => EMPTY)
  items[11] = 40
  assert.equal(open(items, []), 1)
})

const spot = (id: string, storey: number, d: number): RaidSpot => ({ id, storey, d })

test('an open ground floor first, however far, then the lowest storey, then the nearest', () => {
  assert.equal(chooseRaid([spot('near', 1, 12), spot('far', 0, 140)], null)?.id, 'far')
  assert.equal(chooseRaid([spot('high', 5, 12), spot('low', 1, 60)], null)?.id, 'low')
  assert.equal(chooseRaid([spot('a', 1, 40), spot('b', 1, 25), spot('c', 1, 90)], null)?.id, 'b')
  assert.equal(chooseRaid([], null), null, 'nothing open: nothing shown')
})

test('the choice does not hop between two neighbours', () => {
  const held = spot('a', 0, 40)
  assert.equal(chooseRaid([held, spot('b', 0, 40 - RAID_SWITCH_M + 0.1)], held)?.id, 'a')
  assert.equal(chooseRaid([held, spot('b', 0, 40 - RAID_SWITCH_M - 0.1)], held)?.id, 'b')
  assert.equal(chooseRaid([spot('a', 1, 40), spot('b', 0, 90)], spot('a', 1, 40))?.id, 'b', 'a ground floor opened while still on the street')
})

test('a player already inside is not called away, until that storey closes', () => {
  const inside = spot('a', 1, RAID_INSIDE_M - 1)
  assert.equal(chooseRaid([inside, spot('b', 0, 60)], inside)?.id, 'a')
  assert.equal(chooseRaid([spot('a', 4, 5), spot('b', 0, 60)], inside)?.id, 'b', 'that storey was emptied: the next one up is not worth staying for')
  assert.equal(chooseRaid([spot('b', 0, 60)], inside)?.id, 'b', 'the base sealed')
})

test('the way up: the foot of each ramp in turn, then the storey', () => {
  assert.deepEqual(raidLeg(0, 0), { storey: 0, ramp: false }, 'an open ground floor needs no ramp')
  assert.deepEqual(raidLeg(2, 0), { storey: 0, ramp: true })
  assert.deepEqual(raidLeg(2, 1), { storey: 1, ramp: true })
  assert.deepEqual(raidLeg(2, 2), { storey: 2, ramp: false })
  assert.deepEqual(raidLeg(1, 3), { storey: 1, ramp: false }, 'climbed past it')
})

test('a few steps up a ramp count as the next storey, a jump beside it does not', () => {
  assert.equal(storeyReached(0, true), 0, 'at its foot')
  assert.equal(storeyReached(0.1, true), 0)
  assert.equal(storeyReached(0.2, true), 1)
  assert.equal(storeyReached(1, true), 1, 'arrived, and not on the way to the next')
  assert.equal(storeyReached(1.3, true), 2)
  assert.equal(storeyReached(0.4, false), 0, 'a jump on the ground floor')
  assert.equal(storeyReached(1.02, false), 1)
  assert.equal(storeyReached(-0.06, false), 0, 'on the street')
})

test('the evening of 25 Dec 2026, 21:04 UTC: no open ground floor, and Mrkts\'s second storey was the one to show', () => {
  // The charges of each storey, from the server log. The pieces: a full storey under a turret, and
  // on the open ones only what a later theft proved to stand there. The distances are made up.
  const street = [
    { id: 'JaeName', d: 20, items: shelves(...Array<number>(12).fill(6)), charges: [18, 20, 20, 19, 20, 20, 20, 20, 20, 20, 20, 20] },
    { id: 'RedG', d: 45, items: shelves(6, 6), charges: [38, 40] },
    { id: 'JudasJudas', d: 30, items: shelves(6, 6, 0, 0, 1, 6, 6, 6), charges: [16, 19, 0, 0, 0, 11, 20, 11] },
    { id: 'Mrkts', d: 80, items: shelves(6, 1, 0, 6, 6, 1, 0), charges: [18, 0, 0, 20, 20, 0, 0] }
  ]
  const spots = street.map((b) => spot(b.id, open(b.items, b.charges), b.d)).filter((s) => s.storey >= 0)
  assert.deepEqual(spots.map((s) => [s.id, s.storey]), [['JudasJudas', 4], ['Mrkts', 1]])
  assert.equal(chooseRaid(spots, null)?.id, 'Mrkts')
})

test('the arrow points up while the storey is over the player, and stops there', () => {
  assert.equal(stillBelow(0, 0), false, 'an open ground floor is on the level')
  assert.equal(stillBelow(1, 0), true, 'from the street, and at the door')
  assert.equal(stillBelow(1, 0.6), true, 'on the ramp')
  assert.equal(stillBelow(1, 1), false, 'arrived')
  assert.equal(stillBelow(1, 0.97), false, 'arrived, feet a hair under the floor')
  assert.equal(stillBelow(3, 1), true, 'two more storeys to go')
})
