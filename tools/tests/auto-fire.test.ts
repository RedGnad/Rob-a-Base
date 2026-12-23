import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AutoFire, AUTO_MUTE_MS, BOSS_TARGET, ENGAGE_LOST_MS } from '../../src/shared/auto-fire.ts'

const innocent = (target: string) => ({ target, carries: false, prying: false })

test('never fires at a clear cone or at a bystander', () => {
  const a = new AutoFire()
  assert.equal(a.fires(innocent(''), 0), false)
  assert.equal(a.fires(innocent('0xpasser'), 0), false)
})

test('fires at the boss, at a carrier and at a thief prying a shelf', () => {
  const a = new AutoFire()
  assert.equal(a.fires(innocent(BOSS_TARGET), 0), true)
  assert.equal(a.fires({ target: '0xcarrier', carries: true, prying: false }, 0), true)
  assert.equal(a.fires({ target: '0xthief', carries: false, prying: true }, 0), true)
})

test('one shot by hand starts a fight with an innocent, and the weapon keeps on them', () => {
  const a = new AutoFire()
  a.engage('0xrival', 1000)
  assert.equal(a.fires(innocent('0xrival'), 1100), true)
  // Still in the reticle long after the first shot: the fight goes on.
  for (let t = 1200; t <= 20_000; t += 250) assert.equal(a.fires(innocent('0xrival'), t), true)
  // Somebody else in the reticle is not part of that fight.
  assert.equal(a.fires(innocent('0xother'), 20_100), false)
})

test('the weapon lets go of a fight whose target stays out of the reticle', () => {
  const a = new AutoFire()
  a.engage('0xrival', 0)
  assert.equal(a.fires(innocent(''), ENGAGE_LOST_MS - 1), false)
  assert.equal(a.fires(innocent('0xrival'), ENGAGE_LOST_MS - 1), true)
  assert.equal(a.fires(innocent(''), 2 * ENGAGE_LOST_MS + 10), false)
  assert.equal(a.fires(innocent('0xrival'), 2 * ENGAGE_LOST_MS + 10), false)
})

test('a bystander nearer than the thief is the target, so the weapon waits', () => {
  // The reticle names the nearest player in the cone, the one the server would hit.
  const a = new AutoFire()
  assert.equal(a.fires(innocent('0xbystander'), 0), false)
  assert.equal(a.fires({ target: '0xthief', carries: true, prying: false }, 300), true)
})

test('a target the server refused is left alone for a while, then fought again', () => {
  const a = new AutoFire()
  const carrier = { target: '0xnew', carries: true, prying: false }
  assert.equal(a.fires(carrier, 0), true)
  a.mute('0xnew', 0)
  assert.equal(a.fires(carrier, AUTO_MUTE_MS - 1), false)
  assert.equal(a.fires(carrier, AUTO_MUTE_MS), true)
})

test('putting the weapon away ends every fight', () => {
  const a = new AutoFire()
  a.engage('0xrival', 0)
  a.clear()
  assert.equal(a.fires(innocent('0xrival'), 10), false)
})

test('the boss is never engaged as a player, and a tap on nothing engages nobody', () => {
  const a = new AutoFire()
  a.engage(BOSS_TARGET, 0)
  a.engage('', 0)
  assert.equal(a.fires(innocent('0xanyone'), 10), false)
})
