import { engine } from '@dcl/sdk/ecs'
import { room } from '../shared/messages'
import { EARLY_THEFT_MS, EarlyTheft, earlyTheftOver, earlyTheftShown, stealAhead } from '../shared/tutorial'
import { tutoView } from './tutorial'
import { theftView } from './theft'
import { carryView } from './carry'
import { raidTarget } from './plots'

/*
  The Steal step brought forward by a turret (founder, 29 Dec 2026; the rule and the figures behind
  it are in shared/tutorial.ts, `stealAhead`).

  A newcomer who goes robbing before that step has no arrow, picks the brightest shelf and meets a
  turret. From that shot the step is on screen, so everything that already follows it does so here
  too: the chip, the head arrow, the beacon and the hand (tutorial.ts, `stepShown`). No card opens
  over it, a gesture already begun needs none (step-card.tsx). It goes back to its turn when the
  theft is done, when the player goes on with their own step, or after two minutes, and it steps
  aside while no open base stands or a piece is in their hands.
*/
const early: EarlyTheft = { until: 0, from: 0 }
const LOOK_S = 0.2

export function letEarlyTheftGo(): void {
  early.until = 0
  if (!tutoView.early) return
  tutoView.early = false
  // Their own step is back on screen: its hint line waits its usual time again.
  tutoView.since = Date.now()
}

export function setupEarlyTheft(): void {
  room.onMessage('sentryBlocked', () => {
    if (!tutoView.known || tutoView.stole || !stealAhead(tutoView.etape) || !theftView.basePosee) return
    early.until = Date.now() + EARLY_THEFT_MS
    early.from = tutoView.etape
    // The hint line waits its usual time from here, not from the step it interrupts.
    tutoView.since = Date.now()
  })
  let acc = 0
  engine.addSystem((dt) => {
    acc += dt
    if (early.until === 0 || acc < LOOK_S) return
    acc = 0
    const now = Date.now()
    if (tutoView.stole || earlyTheftOver(early, now, tutoView.etape)) { letEarlyTheftGo(); return }
    tutoView.early = earlyTheftShown(early, now, tutoView.etape, theftView.basePosee, carryView.code >= 0, raidTarget() !== null)
  })
}
