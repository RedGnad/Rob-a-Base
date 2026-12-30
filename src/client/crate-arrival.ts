import { cue } from './ui-kit'
import { OwnSound } from './takes'
import { prepareCrateReveal, ouvrirRevealToy, fermerRevealToy } from './reveal-toy'

/*
  A crate that comes to the player without a press of theirs gets a moment.

  The founder, 13 Dec 2026, from the playtest of the 9th: "la personne qui a recu un coffre l'a
  meme pas remarqué, il faudrait une animation juicy comme on l'a pour le tirage roulette des
  items". Four crates arrive that way, and each had one line of text in the message column:
  the gift for minutes played, the crate every player present gets when a rush starts, the
  convoy's delivery and the boss's crate for a tenth of its life. A crate the player claims or buys
  needs none of this: the press already made the moment.

  Two halves, both already in the game, so nothing here is a new language:
  - the STAGE is the roulette's (`reveal-toy.ts`): the room goes dark, a glow in the crate's
    colour comes up, and the belt's own crate model pops in front of the camera and turns,
    with its name and the reason under it;
  - the FLIGHT is the claim's (`quests-ui.tsx`, after the write-up of Empires & Allies cited
    there): the reward travels on a curve to the control that will use it, and that control
    swells thirty percent for a quarter of a second. At home that control is OPEN; away from
    home it is the line at the bottom that says how many boxes wait at the base.

  One at a time: a second crate waits for the first to land. Nothing starts while the roulette
  owns the stage or a window is open, and the roulette always wins: opening a crate during an
  arrival ends the arrival on the spot.
*/

/** From the pop to the moment the crate leaves for its control. */
export const ARRIVAL_HOLD_MS = 1600
/** The flight, as long as the claim's. */
export const ARRIVAL_FLY_MS = 620
/** How long the 3D crate has to show before the flat one stands in for it. */
export const ARRIVAL_FALLBACK_MS = 400
/** The control's swell when the crate lands. */
const BUMP_MS = 250
/** How long the bottom line keeps saying where the boxes are, after a landing away from home. */
const HINT_MS = 3000
/** The air between two arrivals. */
const GAP_MS = 400
/** More than this waiting is a burst nobody needs to watch one by one: the rest land silently. */
const QUEUE_MAX = 4

type Arrival = { crateId: number; reason: string; sound: OwnSound; notBefore: number }

export const arrivalView = {
  current: null as (Arrival & { at: number; closed: boolean }) | null,
  landedAt: 0
}
const queue: Arrival[] = []

/** A crate has come to the player: show it as soon as the screen is free. */
export function crateArrives(crateId: number, reason: string, sound: OwnSound = 'reward', delayMs = 0): void {
  if (queue.length >= QUEUE_MAX) return
  queue.push({ crateId, reason, sound, notBefore: Date.now() + delayMs })
}

/**
 * Called once a frame by the interface. `free`: nothing else owns the middle of the screen.
 * `rouletteRunning`: a crate is being opened, which takes the stage whatever is on it.
 */
export function tickArrival(free: boolean, rouletteRunning: boolean): void {
  const now = Date.now()
  const c = arrivalView.current
  if (c !== null) {
    // The roulette mounts its own piece on the same stage, which already took ours away.
    if (rouletteRunning) { arrivalView.current = null; return }
    const t = now - c.at
    if (t >= ARRIVAL_HOLD_MS && !c.closed) { c.closed = true; fermerRevealToy() }
    if (t >= ARRIVAL_HOLD_MS + ARRIVAL_FLY_MS) {
      arrivalView.current = null
      arrivalView.landedAt = now
      cue('land', 0.5)
    }
    return
  }
  if (!free || rouletteRunning || queue.length === 0) return
  if (now - arrivalView.landedAt < GAP_MS) return
  // A crate won at a moment of its own (the boss's fall) waits for that moment to play out.
  if (queue[0].notBefore > now) return
  const a = queue.shift()
  if (a === undefined) return
  arrivalView.current = { ...a, at: now, closed: false }
  prepareCrateReveal(a.crateId)
  ouvrirRevealToy()
  cue(a.sound, 0.85)
}

/**
 * Crates the player has been given but has not yet seen land: the stock already holds them
 * (the server sends the new list before the message), so the counters subtract them until the
 * crate reaches its control, and the number goes up with the bump instead of before the show.
 */
export function cratesInFlight(): number {
  return (arrivalView.current !== null ? 1 : 0) + queue.length
}

/** The swell of the control the crate landed on: thirty percent, a quarter of a second. */
export function arrivalBump(): number {
  if (arrivalView.landedAt === 0) return 1
  const t = Date.now() - arrivalView.landedAt
  if (t >= BUMP_MS) return 1
  return 1 + 0.3 * Math.sin((Math.PI * t) / BUMP_MS)
}

/** A crate landed a moment ago: the bottom line says where the boxes are, before anything else. */
export function arrivalJustLanded(): boolean {
  return arrivalView.landedAt > 0 && Date.now() - arrivalView.landedAt < HINT_MS
}
