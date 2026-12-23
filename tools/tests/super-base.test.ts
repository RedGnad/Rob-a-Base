import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  prestigeCost, prestigeMultiplier, superStoreys, baseMultiplier, addCoins, COINS_CAP, MAX_PRESTIGE, SUPER_BASE_PRESTIGE, SUPER_ITEM_MULT
} from '../../src/shared/economy.ts'

// The super base's rules, as the founder validated them on 23 Dec 2026 (notes: « go pour la superbase »).

test('prestiges 1 to 10 keep their price and multiplier', () => {
  assert.equal(prestigeCost(1), 10_000_000)
  assert.equal(prestigeCost(9), 16_796_160_000_000)
  assert.equal(prestigeCost(10), 100_776_960_000_000)
  for (let n = 1; n <= 10; n++) assert.equal(prestigeMultiplier(n), 1 + n)
})

test('from 11 the price doubles and follows the storey given back', () => {
  assert.equal(prestigeCost(11), 2 * prestigeCost(10))
  assert.equal(prestigeCost(12), 2 * prestigeCost(11))
  assert.equal(prestigeCost(13), 4 * prestigeCost(12))
  assert.equal(prestigeCost(14), 3 * prestigeCost(13))
  assert.ok(Math.abs(prestigeCost(22) / prestigeCost(21) - 2.2) < 1e-9)
})

test('the last rung is 22 and every price fits the coin counter', () => {
  assert.equal(MAX_PRESTIGE, 22)
  assert.ok(prestigeCost(22) < COINS_CAP)
  assert.ok(COINS_CAP < 2 ** 63 - 1)
  assert.ok(Math.abs(prestigeCost(22) - 4.54e18) < 0.01e18)
})

test('from 11 the multiplier doubles a rung', () => {
  assert.equal(prestigeMultiplier(11), 22)
  assert.equal(prestigeMultiplier(12), 44)
  assert.equal(prestigeMultiplier(22), 22 * 2 ** 11)
})

test('a super base has one storey at 11 and twelve at 22', () => {
  assert.equal(superStoreys(SUPER_BASE_PRESTIGE), 1)
  assert.equal(superStoreys(12), 2)
  assert.equal(superStoreys(22), 12)
})

test('a super base adds its twelve; a tower kept past 11 keeps the multiplier of then', () => {
  assert.equal(baseMultiplier(11, true), 22 * SUPER_ITEM_MULT)
  assert.equal(baseMultiplier(11, false), 12)
  assert.equal(baseMultiplier(10, false), 11)
  assert.equal(baseMultiplier(0, false), 1)
})

test('coins stop at the cap', () => {
  assert.equal(addCoins(COINS_CAP - 5, 100), COINS_CAP)
  assert.equal(addCoins(10, 5), 15)
})
