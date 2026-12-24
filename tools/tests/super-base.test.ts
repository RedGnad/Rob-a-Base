import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  prestigeCost, prestigeMultiplier, superStoreys, baseMultiplier, addCoins, COINS_CAP, MAX_PRESTIGE, SUPER_BASE_PRESTIGE, SUPER_ITEM_MULT,
  SUPER_RAMP, PRODUCTION_PER_RARITY
} from '../../src/shared/economy.ts'

// The super base's rules, as the founder validated them on 23 Dec 2026 (notes: « go pour la superbase »).

test('prestiges 1 to 10 keep their price and multiplier', () => {
  assert.equal(prestigeCost(1), 10_000_000)
  assert.equal(prestigeCost(9), 16_796_160_000_000)
  assert.equal(prestigeCost(10), 100_776_960_000_000)
  for (let n = 1; n <= 10; n++) assert.equal(prestigeMultiplier(n), 1 + n)
})

// The ramp, as the founder validated it on 24 Dec 2026 (« oui pour la rampe pour les etages plus rapidement »).
test('11 doubles 10, then each rung asks its share of the level price', () => {
  assert.equal(prestigeCost(11), 2 * prestigeCost(10))
  assert.equal(SUPER_RAMP.length, MAX_PRESTIGE - SUPER_BASE_PRESTIGE)
  assert.equal(prestigeCost(12), Math.round(0.10 * 2 * prestigeCost(11)))
  assert.equal(prestigeCost(12), 40_310_784_000_000)
  // Level prices: 13 is four times 12, 14 three times 13.
  assert.ok(Math.abs(prestigeCost(13) / prestigeCost(12) - 4 * 0.13 / 0.10) < 1e-9)
  assert.ok(Math.abs(prestigeCost(14) / prestigeCost(13) - 3 * 0.18 / 0.13) < 1e-9)
})

test('the second storey comes in a tenth of the time and each rung takes longer than the last', () => {
  // Hours of full production a rung takes with every shelf holding a plain Eclipse.
  const hours = (p: number) => prestigeCost(p + 1) / (superStoreys(p) * 6 * PRODUCTION_PER_RARITY[7] * baseMultiplier(p, true)) / 3600
  const tower = prestigeCost(11) / (12 * 6 * PRODUCTION_PER_RARITY[7] * baseMultiplier(10, false)) / 3600
  assert.ok(Math.abs(hours(11) / tower - 0.10) < 1e-9)
  assert.ok(Math.abs(hours(21) / tower - 1.90) < 1e-9)
  for (let p = 12; p < MAX_PRESTIGE; p++) {
    const step = hours(p) / hours(p - 1)
    assert.ok(step > 1.25 && step < 1.45, `rung ${p}: ${step}`)
    assert.ok(prestigeCost(p + 1) > prestigeCost(p))
  }
})

test('the last rung is 22 and every price fits the coin counter', () => {
  assert.equal(MAX_PRESTIGE, 22)
  assert.ok(prestigeCost(22) < COINS_CAP)
  // Amounts travel as doubles: the cap leaves room for the product of two amounts under Infinity.
  assert.ok(COINS_CAP > 2 ** 63 && Number.isFinite(COINS_CAP * 1e6))
  assert.ok(Math.abs(prestigeCost(22) - 8.63e18) < 0.01e18)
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
