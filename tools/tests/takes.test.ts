import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { TAKES, OWN_SOUNDS, filesOf, nextTake, pitchOf } from '../../src/client/takes.ts'

const root = join(import.meta.dirname, '..', '..')
/** The game's code, without the list under test. */
const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('takes.ts')).map((f) => readFileSync(join(root, 'src', f), 'utf8')).join('\n')

/** Plays a sound a thousand times and returns the takes, in order. */
function plays(takes: number): number[] {
  const rested = Array.from({ length: takes }, (_, i) => i)
  let seed = 7
  return Array.from({ length: 1000 }, () => { seed = (seed * 16807) % 2147483647; return nextTake(rested, seed / 2147483647) })
}

test('a take rests while half of the others are heard, and every take is heard', () => {
  for (const { files } of Object.values(TAKES)) {
    const heard = plays(files)
    const lastAt = new Map<number, number>()
    heard.forEach((take, i) => {
      const between = i - (lastAt.get(take) ?? -Infinity) - 1
      assert.ok(between >= Math.floor(files / 2), `${files} takes: one came back after ${between} others`)
      lastAt.set(take, i)
    })
    assert.equal(lastAt.size, files)
  }
})

test('the draw holds at both ends of the dice', () => {
  assert.equal(nextTake([0, 1, 2], 0), 0)
  assert.equal(nextTake([0, 1, 2], 0.999999), 1)
  assert.equal(nextTake([0], 0.999999), 0)
})

test('a tune never strays in pitch, a knock strays by three per cent at most', () => {
  for (const name of OWN_SOUNDS) for (const roll of [0, 0.5, 1]) assert.ok(Math.abs(pitchOf(name, roll) - 1) <= 0.0301, name)
  for (const name of ['coin', 'take', 'slot', 'reveal', 'reveal-secret', 'bell'] as const) assert.equal(pitchOf(name, 1), 1)
  assert.notEqual(pitchOf('hit', 0), pitchOf('hit', 1))
})

test('every sound asked for has its files, and every file is asked for', () => {
  const wanted = new Set(OWN_SOUNDS.flatMap(filesOf))
  for (const [path] of sources.matchAll(/assets\/sounds\/[a-z-]+\.(?:wav|ogg)/g)) wanted.add(path)
  for (const path of wanted) assert.ok(existsSync(join(root, path)), `${path} is missing`)
  const there = readdirSync(join(root, 'assets/sounds')).filter((f) => !f.startsWith('.')).map((f) => `assets/sounds/${f}`)
  assert.deepEqual(there.filter((path) => !wanted.has(path)), [])
})

test('every own sound is played somewhere', () => {
  for (const name of OWN_SOUNDS) assert.ok(sources.includes(`'${name}'`), `${name} is declared and never played`)
})
