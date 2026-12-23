import { test } from 'node:test'
import assert from 'node:assert/strict'
import { skinProgressLabel, skinsUnlockedBetween } from '../../src/shared/skin-progress.ts'

// The game's rule: a mutation's skin unlocks at 6 of its 7 rarities seen; a code is rarity * 100 + mutation.
const NEEDS = 6
const unlocked = (seen: readonly number[], m: number) => m > 0 && seen.filter((c) => c % 100 === m).length >= NEEDS
const column = (m: number, n: number) => Array.from({ length: n }, (_, r) => r * 100 + m)

test('a locked skin counts toward what unlocks it, not toward every rarity', () => {
  assert.equal(skinProgressLabel(3, NEEDS), '3/6')
  assert.equal(skinProgressLabel(0, NEEDS), '0/6')
  assert.equal(skinProgressLabel(7, NEEDS), '6/6')
})

test('the sixth rarity of a mutation unlocks its skin, once', () => {
  const before = column(1, 5)
  const after = [...before, 500 + 1]
  assert.deepEqual(skinsUnlockedBetween(before, after, 14, unlocked), [1])
  // The next reading carries the same collection: nothing new to say.
  assert.deepEqual(skinsUnlockedBetween(after, after, 14, unlocked), [])
  // A seventh rarity adds nothing either.
  assert.deepEqual(skinsUnlockedBetween(after, [...after, 600 + 1], 14, unlocked), [])
})

test('pieces with no mutation never unlock a skin', () => {
  assert.deepEqual(skinsUnlockedBetween([], column(0, 7), 14, unlocked), [])
})

test('two skins unlocked in the same reading are both said', () => {
  assert.deepEqual(skinsUnlockedBetween([], [...column(2, 6), ...column(13, 6)], 14, unlocked), [2, 13])
})
