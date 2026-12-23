import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

/*
  Every letter the convoy label can spell has its shared model.

  The label is set with `place3DTextShared` (src/client/convoy.ts): the holder in the name face,
  the price line in the money face. A glyph with no model file falls back to an SDK plane, and the
  phone counts one material for each such plane, so a missing file is a silent cost rather than a
  visible hole. This reads the atlas the client lays out and checks that every glyph has its lit
  model in both faces, and that the greyed digits the facade's prestige level uses are still there.
*/

const root = new URL('../../', import.meta.url).pathname
const metrics = readFileSync(`${root}src/client/font-metrics.ts`, 'utf8')
const glyphs = /glyphs: '([^']*)'/.exec(metrics)![1]

function file(name: string): boolean {
  return existsSync(`${root}assets/glyphs/${name}`)
}

test('every atlas glyph has a lit model in the name and money faces', () => {
  const missing: string[] = []
  ;[...glyphs].forEach((ch, idx) => {
    if (ch === ' ') return
    const n = String(idx).padStart(2, '0')
    for (const role of ['name', 'money']) if (!file(`${role}-${n}.glb`)) missing.push(`${role}-${n} (${ch})`)
  })
  assert.deepEqual(missing, [])
})

test('the greyed name face and greyed digits are still there for the facade sign', () => {
  const missing: string[] = []
  ;[...glyphs].forEach((ch, idx) => {
    if (ch === ' ') return
    const n = String(idx).padStart(2, '0')
    if (!file(`name-dim-${n}.glb`)) missing.push(`name-dim-${n}`)
    if (ch >= '0' && ch <= '9' && !file(`money-dim-${n}.glb`)) missing.push(`money-dim-${n}`)
  })
  assert.deepEqual(missing, [])
})
