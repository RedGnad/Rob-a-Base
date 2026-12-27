/*
  A FORCED TURRET (founder, 27 Dec 2026).

  "Si une tourelle se fait forcer, qu'elle tombe a 0: elle ne declenche pas le champ de force pour
  celui qui a vole. Il se fait bien tirer dessus et est amene devant la base, mais le champ de force
  ne s'active pas. Mieux, une petite animation ou on le voit essayer de s'activer mais bugger comme
  s'il n'a plus d'energie, et on fait exploser le modele 3D de la tourelle. Les champs de force pour
  tous ceux qui sont concernes se desactivent aussi."

  So: the shot that takes a storey's last charge still hits (the thief is put out at the door and the
  tithe is shaken loose), but it closes the base to nobody, and every force field of that base falls,
  whatever raised it: a turret, a theft, a trap. The seal (the red glass, closed to everybody) is
  another thing and is not touched. A turret worn down to nothing by its owner's absence is not
  forced: it goes as it always did.

  This module is the rule and the two motions everybody sees, with no import, so the tests read it.
*/

/** True when the shot that just fired left this many charges on its storey. */
export function turretForced(chargesLeft: number): boolean {
  return chargesLeft <= 0
}

/** How long the shot keeps the thief out of the base: nothing when it forced the turret. */
export function shotKeepOutMs(chargesLeft: number, keepOutMs: number): number {
  return turretForced(chargesLeft) ? 0 : keepOutMs
}

/** Bans are kept under `player|owner`: the keys of those this base is closed to. */
export function bansOnBase(keys: Iterable<string>, owner: string): string[] {
  const out: string[] = []
  for (const key of keys) if (key.slice(key.indexOf('|') + 1) === owner) out.push(key)
  return out
}

/*
  THE FIELD OUT OF POWER. Three tries, each shorter and lower than the last, then nothing: it reads
  as a thing that wants to stand and cannot. From, to (ms after the shot), and the share of the
  base's height the lattice reaches.
*/
export const FIELD_TRIES: ReadonlyArray<readonly [number, number, number]> = [
  [140, 330, 1],
  [430, 560, 0.6],
  [690, 770, 0.28]
]
export const FIELD_FLICKER_MS = 900

/**
 * The lattice during the flicker: the share of its height it shows, 0 while dark, and -1 once the
 * flicker is over (or has not begun), when the field is whatever the base's own state says.
 */
export function fieldFlicker(ms: number): number {
  if (ms < 0 || ms >= FIELD_FLICKER_MS) return -1
  for (const [from, to, share] of FIELD_TRIES) if (ms >= from && ms < to) return share
  return 0
}

/*
  THE CANNON IN PIECES. Its own parts (tools/model/build-sentry.py cuts them out of the two models),
  each thrown from where it sat. Places and throws are in metres for a cannon of scale one, about
  the cannon's marker: x and z across the floor, y up, the muzzle towards +z before the head's turn.
*/
export type Bit = {
  /** The model, in assets/toy. */
  file: string
  /** Where its middle sits on a standing cannon, and its turn about the vertical there (degrees). */
  at: readonly [number, number, number]
  yaw: number
  /** True for a part of the head: it turns with the head, the foot's parts do not. */
  head: boolean
  /** Thrown this way, metres a second. */
  toss: readonly [number, number, number]
  /** Tumbling about this axis, degrees a second. */
  axis: readonly [number, number, number]
  spin: number
}

const PIVOT = 0.62
const merlon = (k: number): Bit => {
  const a = Math.PI / 8 + (k * Math.PI) / 2
  const s = Math.sin(a), c = Math.cos(a)
  return {
    file: 'sentry-bit-merlon.glb', at: [0.5 * s, 0.54, 0.5 * c], yaw: (a * 180) / Math.PI, head: false,
    toss: [3.4 * s, 2.6 + 0.5 * (k % 2), 3.4 * c], axis: [c, 0.3, -s], spin: 620 + 90 * k
  }
}

export const TURRET_BITS: readonly Bit[] = [
  { file: 'sentry-bit-base.glb', at: [0, 0.24, 0], yaw: 0, head: false, toss: [0.5, 2.6, -0.4], axis: [1, 0, 0.4], spin: 170 },
  { file: 'sentry-bit-cap.glb', at: [0, 0.55, 0], yaw: 0, head: false, toss: [-0.9, 3.6, 0.6], axis: [0.3, 0, 1], spin: 420 },
  { file: 'sentry-bit-barrel.glb', at: [0, PIVOT + 0.38, 0], yaw: 0, head: true, toss: [0.4, 4.4, 1.6], axis: [1, 0.2, 0], spin: -360 },
  { file: 'sentry-bit-cheek.glb', at: [0.33, PIVOT + 0.2, 0], yaw: 0, head: true, toss: [3.0, 2.4, -0.5], axis: [0, 0.3, 1], spin: -540 },
  { file: 'sentry-bit-cheek.glb', at: [-0.33, PIVOT + 0.2, 0], yaw: 180, head: true, toss: [-3.0, 2.8, 0.4], axis: [0, 0.3, 1], spin: 540 },
  merlon(0), merlon(1), merlon(2), merlon(3)
]

export const BURST_MS = 1000
/** Lighter than the world's: a toy coming apart, and the pieces stay in sight for the second they last. */
export const BURST_GRAVITY = 7.5
/** A piece keeps its size, then closes to nothing over the last part of its flight. */
const SHRINK_FROM = 0.6

/**
 * One piece, `ms` after the shot, about the cannon's marker: where it is (metres, before the
 * cannon's own scale), how far it has tumbled (degrees), and its size (1 to 0).
 *
 * `headYaw` turns the head's parts and their throws with the head. A cannon hung from a ceiling is
 * the same cannon upside down: its parts start below the marker and are thrown sideways and down.
 * `drop` is how far below the marker the floor is: nothing falls through it.
 */
export function bitAt(b: Bit, ms: number, headYaw: number, hung: boolean, drop: number): { x: number; y: number; z: number; turn: number; scale: number } {
  const t = Math.max(0, Math.min(BURST_MS, ms)) / 1000
  const r = b.head ? (headYaw * Math.PI) / 180 : 0
  const cos = Math.cos(r), sin = Math.sin(r)
  const turnXZ = (x: number, z: number): [number, number] => [x * cos + z * sin, -x * sin + z * cos]
  // Upside down is half a turn about the muzzle's line: what stood on the right hangs on the left.
  const side = hung ? -1 : 1
  const [x0, z0] = turnXZ(side * b.at[0], b.at[2])
  const [vx, vz] = turnXZ(side * b.toss[0], b.toss[2])
  const y0 = hung ? -b.at[1] : b.at[1]
  const vy = hung ? b.toss[1] * 0.2 : b.toss[1]
  const y = y0 + vy * t - 0.5 * BURST_GRAVITY * t * t
  const k = t / (BURST_MS / 1000)
  return {
    x: x0 + vx * t,
    y: Math.max(-drop, y),
    z: z0 + vz * t,
    turn: b.spin * t,
    scale: k <= SHRINK_FROM ? 1 : Math.max(0, 1 - (k - SHRINK_FROM) / (1 - SHRINK_FROM))
  }
}
