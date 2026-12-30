import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/** Length of an Ogg Vorbis file: the last page's sample count over the sample rate of the first. */
function oggMs(file: string): number {
  const b = readFileSync(file)
  const id = b.indexOf('\x01vorbis', 0, 'latin1')
  const last = b.lastIndexOf('OggS', undefined, 'latin1')
  return (Number(b.readBigInt64LE(last + 6)) / b.readUInt32LE(id + 12)) * 1000
}

test('the player calls the end of the music when the file really ends', () => {
  const source = readFileSync('src/client/music.ts', 'utf8')
  const track = /const TRACK = '([^']+)'/.exec(source)?.[1] ?? ''
  const written = Number(/const TRACK_MS = ([\d_]+)/.exec(source)?.[1].replaceAll('_', ''))
  assert.ok(Math.abs(oggMs(track) - written) < 50, `${track} lasts ${oggMs(track)} ms, the code says ${written}`)
})
