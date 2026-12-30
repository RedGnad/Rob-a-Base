import { test } from 'node:test'
import assert from 'node:assert/strict'
import { musicOffFor } from '../../src/shared/sound-prefs.ts'

test('the music plays for a new player, and for one who never touched a switch', () => {
  assert.equal(musicOffFor(undefined, undefined), false)
  assert.equal(musicOffFor(undefined, false), false)
})

test('someone who had muted the game before the music existed does not hear it', () => {
  assert.equal(musicOffFor(undefined, true), true)
})

test('once a choice is saved for the music, it alone decides', () => {
  for (const sfxOff of [undefined, false, true]) {
    assert.equal(musicOffFor(true, sfxOff), true)
    assert.equal(musicOffFor(false, sfxOff), false)
  }
})
