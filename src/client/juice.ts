import { engine, Transform, AudioSource, Entity } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { replay } from './sfx'

/*
  Damage flash: a brief red pulse over the world when the player is hit.

  Convention, not invention. A coloured full-screen flash on damage dates back to DOOM and is
  still the baseline signal for "you were hurt"; Battlefield later turned the same idea into a
  progressive vignette. The reference guidance is explicit on two points: the flash is BRIEF,
  and the player must always clearly see they took a hit. It peaks immediately and clears in
  under half a second: the first pass at 0.32 over 280 ms was measured in game as present but
  not memorable (owner, 3 Sep), so it was raised on both axes while staying short enough that
  it never hides the game.

  Why this exists at all: until now the scene had no damage channel except a line of text. The
  literature treats juice as a stack (flash, shake, floating text, sound, particles), and a
  sentence carrying an event, a quantity and an attribution at once is the slowest way to say
  any of them.

  Free on the object budget: one UI layer, no mesh, no material, no texture, no collider.
*/

/*
  Stronger and longer, because it was being missed.

  A vignette shows less of the screen than a full wash did, so it can afford to be deeper, and
  it has to be: a tester took a hit from the raid boss and remembered neither a jolt nor a red
  frame (owner, 7 Sep). Peak 0.78 over 620 ms, still with the squared falloff so the hit LANDS
  and then releases rather than fading evenly.
*/
const PEAK = 0.78
const DURATION_MS = 620

let hitAt = -1

/** Call the moment the player takes a hit. */
export function flashDamage(): void {
  hitAt = Date.now()
}


/**
 * Current alpha of the red veil, 0 when there is nothing to draw.
 *
 * Squared falloff rather than linear: the hit should LAND and then release, not fade evenly.
 */
export function damageFlashAlpha(): number {
  if (hitAt < 0) return 0
  const age = Date.now() - hitAt
  if (age < 0 || age > DURATION_MS) return 0
  const left = 1 - age / DURATION_MS
  return PEAK * left * left
}

/*
  Floating numbers: the quantity channel.

  A screen flash says "you were hit"; it cannot say "you lost 1.2K". The reference guidance
  splits those deliberately, and treats floating numbers as the way to turn an invisible
  calculation into feedback the player feels: for the one taking the loss, red, larger than
  normal, rising, gone in a second or two. That is precisely the half a sentence in a toast
  reads slowest.

  Kept as UI, not 3D text: no mesh, no material, nothing on the object budget.
*/
const FLOAT_MS = 1300
const FLOAT_MAX = 4

/*
  EACH NUMBER CARRIES ITS OWN IDENTITY, and this is the second time that identity was wrong.

  The interface keys these elements so the renderer can tell one from the next across frames.
  It keyed on RANK first, and a rank shifts when the oldest expires, so a new number inherited
  a stale element and sat frozen (mobile tester, 3 Sep). It then keyed on `born`, the instant
  the number was created, which fixed that and looked unique. It is not.

  MEASURED: five calls inside one batch return ONE distinct `Date.now()` out of five, and even
  with real work between each, two out of five. Server messages are handled together in a
  frame, so picking up several piles in a row creates several numbers stamped the same
  millisecond, and the reconciler is handed duplicate sibling keys. React states the
  consequence itself: children may be duplicated or omitted, and the behaviour is unsupported.
  What the owner saw is the omitted half, an element nobody updates any more, so it neither
  rises nor fades (owner, 9 Sep: "le dernier texte flottant reste bloque").

  A counter is unique by construction, which a clock is not. RULE: an identity is never read
  off a clock, however fine it looks.
*/
let prochainId = 1

type FloatingAmount = { id: number; amount: number; loss: boolean; born: number }
const floating: FloatingAmount[] = []

/** Show a gained or lost amount rising over the middle of the screen. */
export function floatAmount(amount: number, loss: boolean): void {
  if (amount <= 0) return
  floating.push({ id: prochainId, amount, loss, born: Date.now() })
  prochainId += 1
  if (floating.length > FLOAT_MAX) floating.shift()
}

/**
 * The amounts still on screen, each with its progress from 0 to 1.
 *
 * Expiry happens here rather than on a system: the interface reads this once a frame anyway,
 * and a list nobody is drawing does not need a clock of its own.
 */
export function liveAmounts(): Array<{ id: number; amount: number; loss: boolean; t: number; rank: number }> {
  const now = Date.now()
  while (floating.length > 0 && now - floating[0].born > FLOAT_MS) floating.shift()
  return floating.map((f, i) => ({ id: f.id, amount: f.amount, loss: f.loss, t: (now - f.born) / FLOAT_MS, rank: i }))
}


/*
  THE GAIN TRAVELS TO THE COUNTER.

  A sum that counts up on a card and a balance that is simply bigger afterwards are two facts
  the player has to join alone. The genre joins them: coin pictures burst out of the gain, then
  run to the counter, and the counter swells when the first one lands, not before (our juice
  report of 3 Nov 2026, "Pieces et revenus": Roblox coin-collecting effects, a burst then the
  run, 40 ms apart, everything under a second because every moving picture is rewritten each
  frame). Kept for a success only: an effect on every action lowered felt competence, on
  success alone it raised it (Kao et al., CHI 2024, 1,699 players).

  Until the first coin lands the counter stands at what the player had before the gain
  (`heldBack`), so the swell is the arrival and not an echo of it. Everything here is read off
  the clock from one start time: nothing can stay held if a frame is missed or the HUD is not
  drawn. Positions are in the interface's own units, from the top left of the HUD layer.
*/
const COIN_STAGGER_MS = 40
const COIN_BURST_MS = 240
const COIN_RUN_MS = 300
const COIN_FIRST_LANDS_MS = COIN_BURST_MS + COIN_RUN_MS
/** At most twelve, the report's ceiling: 11 x 40 + 540 = 980 ms, under the second. */
export const COINS_MAX = 12

type Point = { x: number; y: number }
type CoinFlight = { serial: number; startedAt: number; amount: number; from: Point; to: Point; mid: Point[]; landed: boolean }
let coinFlight: CoinFlight | null = null
let coinFlights = 0

/**
 * Send `count` coins from `from` to `to`. `zone` is the layer's size: each coin first jumps to a
 * point of its own in the middle 40 percent of the screen. `amount` is what the counter holds
 * back until the first coin lands.
 */
export function flyCoins(amount: number, count: number, from: Point, to: Point, zone: { w: number; h: number }): void {
  if (amount <= 0 || count <= 0) return
  const n = Math.min(COINS_MAX, Math.round(count))
  const mid: Point[] = []
  for (let i = 0; i < n; i++) {
    mid.push({ x: zone.w * (0.3 + 0.4 * Math.random()), y: zone.h * (0.3 + 0.4 * Math.random()) })
  }
  coinFlights += 1
  coinFlight = { serial: coinFlights, startedAt: Date.now(), amount, from, to, mid, landed: false }
}

/** How many flights have started: the counter re-reads its starting point when this changes. */
export function coinFlightSerial(): number { return coinFlights }

/** What is still on its way to the counter and not to be shown in it yet. */
export function heldBack(): number {
  if (coinFlight === null) return 0
  return Date.now() - coinFlight.startedAt < COIN_FIRST_LANDS_MS ? coinFlight.amount : 0
}

const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3)
const easeIn = (t: number): number => t * t

/**
 * The coins in the air right now. Read once a frame by the HUD, which is also the clock of the
 * landing: the coin sound plays here the first time a coin is found arrived, and the flight is
 * dropped once the last one is.
 */
export function liveCoins(): Array<{ key: string; x: number; y: number; size: number }> {
  const f = coinFlight
  if (f === null) return []
  const elapsed = Date.now() - f.startedAt
  // A landing nobody saw (the HUD was away, a journey began) is not rung seconds late.
  if (!f.landed && elapsed >= COIN_FIRST_LANDS_MS) { f.landed = true; if (elapsed < COIN_FIRST_LANDS_MS + 300) playCash() }
  if (elapsed >= (f.mid.length - 1) * COIN_STAGGER_MS + COIN_FIRST_LANDS_MS) { coinFlight = null; return [] }
  const out: Array<{ key: string; x: number; y: number; size: number }> = []
  for (let i = 0; i < f.mid.length; i++) {
    const t = elapsed - i * COIN_STAGGER_MS
    if (t < 0 || t >= COIN_FIRST_LANDS_MS) continue
    const key = `coin${f.serial}-${i}`
    if (t < COIN_BURST_MS) {
      const k = easeOut(t / COIN_BURST_MS)
      out.push({ key, x: f.from.x + (f.mid[i].x - f.from.x) * k, y: f.from.y + (f.mid[i].y - f.from.y) * k, size: 40 + 20 * k })
    } else {
      const k = easeIn((t - COIN_BURST_MS) / COIN_RUN_MS)
      out.push({ key, x: f.mid[i].x + (f.to.x - f.mid[i].x) * k, y: f.mid[i].y + (f.to.y - f.mid[i].y) * k, size: 60 - 22 * k })
    }
  }
  return out
}


/*
  The sound channel, shared.

  Juice is a stack, and the references list sound alongside flash and floating text rather
  than after them. Taking a hit and cashing in were both silent: the only impact sound in the
  game plays when YOU fire, never when you are hit. These reuse the clips already shipped, so
  nothing is added to the download.

  Emitters hang off the player, created once at setup: an AudioSource needs an entity, and one
  per cue is cheaper than one per event. The cash cue is a purpose-built coin arpeggio rather
  than the crate-smash clip it first borrowed: a payout and a burst are different events, and
  reusing one for the other is heard immediately (owner, 3 Sep).
*/
let hurtCue: Entity | null = null
let cashCue: Entity | null = null

export function setupJuiceSound(): void {
  const emitter = (clip: string, volume: number): Entity => {
    const e = engine.addEntity()
    Transform.create(e, { parent: engine.PlayerEntity, position: Vector3.create(0, 1, 0) })
    AudioSource.create(e, { audioClipUrl: clip, playing: false, loop: false, volume })
    return e
  }
  hurtCue = emitter('assets/sounds/hit.wav', 0.9)
  cashCue = emitter('assets/sounds/coin.wav', 0.6)
}

function play(e: Entity | null): void {
  replay(e)
}

/** Something took money or goods off you. */
export function playHurt(): void { play(hurtCue) }
/** Money landed in your pocket. */
export function playCash(): void { play(cashCue) }
