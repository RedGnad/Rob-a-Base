import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  TUTORIAL_STEPS, type TutorialStep, STEP_REWARDS, EARLY_THEFT_MS, stepIndex, stealAhead, earlyTheftShown, earlyTheftOver, afterStep
} from '../../src/shared/tutorial.ts'

const END = TUTORIAL_STEPS.length
const TOTAL = Object.values(STEP_REWARDS).reduce((a, b) => a + b, 0)

/** The server's own bookkeeping (src/server/onboarding.ts, `stepDone`), over a list of acts. */
function play(acts: readonly TutorialStep[], lockFoundAlone = false): { at: number; coins: number; paid: string[] } {
  let at = 0, stole = false, coins = 0
  let locked = lockFoundAlone
  const paid: string[] = []
  for (const act of acts) {
    if (act === 'lock') locked = true
    const r = afterStep(at, act, stole, locked)
    if (!r.counts) continue
    if (r.early) stole = true
    at = r.next
    coins += STEP_REWARDS[act]
    paid.push(act)
  }
  return { at, coins, paid }
}

test('the Steal step is ahead of the four steps before it, and of nothing else', () => {
  for (const s of ['open', 'shelve', 'collect', 'buy'] as const) assert.equal(stealAhead(stepIndex(s)), true, s)
  for (const i of [stepIndex('steal'), stepIndex('lock'), END, END + 1]) assert.equal(stealAhead(i), false)
})

test('in order, every step is paid once and the tutorial ends', () => {
  const r = play(['open', 'shelve', 'collect', 'buy', 'steal', 'lock'])
  assert.deepEqual(r, { at: END, coins: TOTAL, paid: ['open', 'shelve', 'collect', 'buy', 'steal', 'lock'] })
})

test('a theft at any earlier step is paid at once, never twice, and the tutorial still ends on the same sum', () => {
  const rest: TutorialStep[] = ['open', 'shelve', 'collect', 'buy']
  for (let k = 0; k <= rest.length - 1; k++) {
    const acts: TutorialStep[] = [...rest.slice(0, k), 'steal', 'steal', ...rest.slice(k), 'steal', 'lock']
    const r = play(acts)
    assert.equal(r.at, END, `theft after ${k} steps`)
    assert.equal(r.coins, TOTAL, `theft after ${k} steps`)
    assert.equal(r.paid.filter((s) => s === 'steal').length, 1)
  }
})

test('an early theft leaves the player on their own step, then the Steal step is passed over', () => {
  assert.deepEqual(afterStep(stepIndex('buy'), 'steal', false, false), { counts: true, early: true, next: stepIndex('buy') })
  assert.deepEqual(afterStep(stepIndex('buy'), 'buy', true, false), { counts: true, early: false, next: stepIndex('lock') })
  assert.deepEqual(afterStep(stepIndex('buy'), 'buy', false, false), { counts: true, early: false, next: stepIndex('steal') })
  // Both already done alone: nothing left to teach.
  assert.equal(afterStep(stepIndex('buy'), 'buy', true, true).next, END)
  // The lock found alone was skipped before this rule and still is.
  assert.equal(afterStep(stepIndex('steal'), 'steal', false, true).next, END)
})

test('any other step out of order still does nothing', () => {
  for (const s of ['shelve', 'collect', 'buy', 'lock'] as const) assert.equal(afterStep(0, s, false, false).counts, false, s)
  assert.equal(afterStep(END, 'steal', false, false).counts, false)
  assert.equal(afterStep(stepIndex('lock'), 'steal', false, false).counts, false)
})

test('after a turret, the Steal step shows only when a theft can succeed', () => {
  const early = { until: 1_000 + EARLY_THEFT_MS, from: stepIndex('buy') }
  const at = stepIndex('buy')
  assert.equal(earlyTheftShown(early, 2_000, at, true, false, true), true)
  assert.equal(earlyTheftShown(early, 2_000, at, false, false, true), false, 'no base to bring the piece to')
  assert.equal(earlyTheftShown(early, 2_000, at, true, true, true), false, 'hands full')
  assert.equal(earlyTheftShown(early, 2_000, at, true, false, false), false, 'no open base standing')
  assert.equal(earlyTheftShown({ until: 0, from: at }, 2_000, at, true, false, true), false, 'no turret fired')
  assert.equal(earlyTheftShown({ until: 99_999_999, from: stepIndex('steal') }, 2_000, stepIndex('steal'), true, false, true), false, 'already its turn')
})

test('it goes back to its turn after two minutes, or when the player goes on with their own step', () => {
  const early = { until: 1_000 + EARLY_THEFT_MS, from: stepIndex('collect') }
  assert.equal(earlyTheftOver(early, 1_000 + EARLY_THEFT_MS - 1, stepIndex('collect')), false)
  assert.equal(earlyTheftOver(early, 1_000 + EARLY_THEFT_MS, stepIndex('collect')), true)
  assert.equal(earlyTheftOver(early, 2_000, stepIndex('buy')), true)
  assert.equal(earlyTheftOver({ until: 0, from: 0 }, 2_000, 3), false)
})
