import { engine, Transform, Tween, Entity } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER } from '../shared/schemas'
import { GRAND_PRIZE_ON, GRAND_PROBE, GRAND_PROBE_GUEST_WINS } from '../shared/grand-rush'
import { room } from '../shared/messages'
import { rushPrize, prizeRushRunning, openRushCard } from './events'
import { arrivalView } from './crate-arrival'
import { RECORDS_TOP_Y } from './records'
import { montable } from './toy'
import { cue } from './ui-kit'

/*
  The Grand Rush prize on the player's side (shared/grand-rush.ts, design/grand-rush-prize.md,
  "What the player sees"). Nothing here runs unless the prize is on.

  Three things are this file's:
  - the player's own count and place, heard from the server each time they move, written where the
    chip and the card read them (events.ts, `rushPrize`), with a "+1 BASE" beside the chip each time
    a base counts;
  - the rush's own object in the world. The genre gives every event an "environmental change", and
    the daily one had none of its own: its floor and its air are the ordinary rush's. For its ten
    minutes a Mythic Box turns over the records board, four metres wide, above the belt every
    base looks at. A player who arrives late sees it before they read anything;
  - the results, when the rush ends: the three names and their sums for everybody present, and the
    player's own line under them.
*/

export type RushResults = {
  winners: Array<{ name: string; bases: number; mana: number }>
  bases: number; rank: number; mana: number; canWin: boolean; guest: boolean
}

/** The results card: open until `until`, or until a tap. */
export const resultsView = { open: false, until: 0, data: null as RushResults | null }
const RESULTS_MS = 10_000
let waiting: RushResults | null = null

/** Plays without a wallet. The probe can treat a guest as signed in, for a local run. */
function guestNow(): boolean {
  return getPlayer()?.isGuest === true && !(GRAND_PROBE && GRAND_PROBE_GUEST_WINS)
}

export function closeResults(): void { resultsView.open = false }

/**
 * Called once a frame by the interface. `free`: nothing else owns the middle of the screen.
 * The results wait for a window to close and for a crate on its way, like everything that
 * comes without a press.
 */
export function tickResults(free: boolean): void {
  if (!GRAND_PRIZE_ON) return
  const now = Date.now()
  if (resultsView.open && now > resultsView.until) resultsView.open = false
  if (waiting === null || resultsView.open || !free || arrivalView.current !== null) return
  resultsView.data = waiting
  resultsView.open = true
  resultsView.until = now + RESULTS_MS
  cue(waiting.mana > 0 ? 'reward.wav' : 'secured.wav', 0.8)
  waiting = null
}

/*
  The prize object: the Mythic Box, the top of the crate ladder, turning over the board.

  It was the day's rush crate at first, and the founder asked the same evening whether a Cursed Box
  was rare at all (15 Dec 2026). It is the fourth rank of six, and on a Gold Rush day the object
  would have been a Gold Box, the second. What stands for a prize is the rarest thing the player
  knows, and it is the same every day so that it comes to mean the Grand Rush.
*/
const LANDMARK_CRATE = 8
const LANDMARK_SIZE = 4
const LANDMARK_GAP = 0.9
const LANDMARK_DEG_S = 40
let landmark: Entity | null = null

function showLandmark(): void {
  if (landmark !== null) return
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(CENTER.x, RECORDS_TOP_Y + LANDMARK_GAP + LANDMARK_SIZE / 2, CENTER.z),
    scale: Vector3.create(LANDMARK_SIZE, LANDMARK_SIZE, LANDMARK_SIZE)
  })
  montable(e, `crate-${LANDMARK_CRATE}.glb`)
  Tween.setRotateContinuous(e, Quaternion.fromEulerDegrees(0, 90, 0), LANDMARK_DEG_S)
  landmark = e
}

function hideLandmark(): void {
  if (landmark === null) return
  engine.removeEntityWithChildren(landmark)
  landmark = null
}

export function setupGrandRush(): void {
  if (!GRAND_PRIZE_ON) return

  room.onMessage('rushScore', (d) => {
    rushPrize.bases = d.bases
    rushPrize.rank = d.rank
    rushPrize.guest = guestNow()
    /*
      A base that counts is told at the chip, where the count lives, not in the message column: a
      theft that lands already speaks there twice (GOT IT HOME, and the festive mission's line),
      and a third line waited six seconds behind them (seen in the local preview, 15 Dec 2026).
    */
    if (d.gained) rushPrize.gainedAt = Date.now()
  })

  room.onMessage('rushOver', (d) => {
    waiting = { winners: d.winners.map((w) => ({ name: w.name, bases: w.bases, mana: w.mana })), bases: d.bases, rank: d.rank, mana: d.mana, canWin: d.canWin, guest: guestNow() }
  })

  let wasRunning = false
  engine.addSystem(() => {
    const running = prizeRushRunning()
    if (running) showLandmark()
    if (running === wasRunning) return
    wasRunning = running
    rushPrize.guest = guestNow()
    /*
      The card with the rule opens when the prize's hour opens for this client. It used to open with
      the rush alone; the prize now has its own record, which can reach the client a second after the
      rush, and a player who arrives after the rush's ten minutes never saw the rush open at all
      (founder, 16 Dec 2026). Opened again a second after the rush opened it, it only stays longer.
    */
    if (running) { openRushCard(true); return }
    // An ended rush leaves nothing on the chip, so the next one starts from nothing. Not cleared
    // at the start: a player who comes back in the middle of a rush hears their count on arrival,
    // and that can be before this client has seen the rush.
    rushPrize.bases = 0
    rushPrize.rank = 0
    hideLandmark()
  })
}
