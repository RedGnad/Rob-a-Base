import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atGearCap } from '../../src/shared/gear-cap.ts'

test('the cap counts the pocket and the floor together', () => {
  assert.equal(atGearCap(5, 0, 4), false)
  assert.equal(atGearCap(5, 0, 5), true)
  assert.equal(atGearCap(5, 1, 4), true)
  assert.equal(atGearCap(5, 5, 0), true)
})

test('a trap that has caught somebody makes room for another', () => {
  assert.equal(atGearCap(5, 0, 5), true)
  assert.equal(atGearCap(5, 0, 5 - 1), false)
})
