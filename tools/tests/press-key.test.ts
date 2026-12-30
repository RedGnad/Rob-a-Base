import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pressKey } from '../../src/client/press-key.ts'

test('two rows with the same word do not share a press', () => {
  assert.notEqual(pressKey('BUY', 200, 'TRAP'), pressKey('BUY', 200, 'CLOAK'))
  assert.equal(pressKey('BUY', 200, 'TRAP'), pressKey('BUY', 200, 'TRAP'))
})

test('a control alone on screen needs no row', () => {
  assert.equal(pressKey('CONTINUE', 340), 'CONTINUE|340')
  assert.notEqual(pressKey('CONTINUE', 340), pressKey('CONTINUE', 360))
})

/** Every list whose rows can show the same word at once, by a piece of the label its live button carries. */
const LISTS: [string, string][] = [['shop-ui', 'props.bouton'], ['quests-ui', 'CLAIM'], ['fusion-ui', 'NEEDED'], ['away', 'REVENGE']]

test('in every list of rows, a live button names its row', () => {
  for (const [file, word] of LISTS) {
    const source = readFileSync(new URL(`../../src/client/${file}.tsx`, import.meta.url), 'utf8')
    const buttons = source.split('<Btn').slice(1).map((s) => s.slice(0, s.indexOf('/>')))
      .filter((s) => s.includes(word) && !s.includes('skin="disabled"'))
    assert.ok(buttons.length > 0, `${file} has no button saying ${word}`)
    for (const b of buttons) assert.match(b, /\bid=/, `${file}: ${b.trim().slice(0, 60)}`)
  }
})
