import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asArrival, isArriving } from '../../src/server/arrivals.ts'

/*
  The race of the playtest of 22 Dec 2026, replayed: a welcome waits on storage for the base,
  and a wallet tick comes in between. The wallet must not speak for a player still arriving.
*/

/** A storage read the test answers when it chooses. */
function pendingRead(): { read: Promise<void>; answer: () => void } {
  let answer = (): void => {}
  const read = new Promise<void>((resolve) => { answer = resolve })
  return { read, answer }
}

test('a player is arriving for the whole welcome, the storage read included', async () => {
  const storage = pendingRead()
  let baseStands = false
  const welcome = asArrival('0xa', async () => {
    await storage.read
    baseStands = true
  })
  // The wallet tick that used to say "no base": the player is still arriving, so it says nothing.
  assert.equal(isArriving('0xa'), true)
  assert.equal(baseStands, false)
  storage.answer()
  await welcome
  // The base stands, and only now does the wallet speak, with the truth.
  assert.equal(baseStands, true)
  assert.equal(isArriving('0xa'), false)
})

test('a welcome that fails still ends the arrival, or the player would never hear the wallet again', async () => {
  await assert.rejects(asArrival('0xb', async () => { throw new Error('storage down') }))
  assert.equal(isArriving('0xb'), false)
})

test('another player is not held by somebody else arriving', async () => {
  const storage = pendingRead()
  const welcome = asArrival('0xc', () => storage.read)
  assert.equal(isArriving('0xd'), false)
  storage.answer()
  await welcome
})

test('two welcomes of one player overlapping: arriving until the last one ends', async () => {
  const first = pendingRead()
  const second = pendingRead()
  const a = asArrival('0xe', () => first.read)
  const b = asArrival('0xe', () => second.read)
  first.answer()
  await a
  assert.equal(isArriving('0xe'), true)
  second.answer()
  await b
  assert.equal(isArriving('0xe'), false)
})
