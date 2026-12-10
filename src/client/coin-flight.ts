import { Vector3, Quaternion } from '@dcl/sdk/math'

/*
  One flight for every coin that comes to a player.

  The coins over your pieces hop and fly into your chest when you collect (pot-coins.ts), and the
  founder finds that satisfying. The coins dropped on the plaza vanished from one frame to the
  next when somebody walked within three metres, and he asked for them to feel like the base's
  (10 Dec 2026: "les ramasser n'est pas du tout satisfaisant comme peut l'etre les pieces de la
  base"). So the motion lives here, once, and both read it: the same hop, the same arc, the same
  timing, the same spin.
*/

/** The shared coin model: a disc of unit diameter, flattened by `COIN_THICKNESS`. */
export const COIN_MODEL = 'assets/Models/coin.glb'
/** The coin's thickness against its diameter. */
export const COIN_THICKNESS = 0.14
export const COIN_SPIN_TURNS_PER_S = 0.55
export const HOP_MS = 130
export const FLY_MS = 470
export const STAGGER_MS = 35
export const STAGGER_MAX_MS = 420
/** How high the anticipation hop lifts the coin before it leaves. */
const HOP_M = 0.18
/** The arc ends in the chest, this far above the feet. */
const CHEST_M = 1.1

export type CoinPose = { position: Vector3; scale: Vector3; rotation: Quaternion }

/** Standing on its edge (90 on X) and turning about the WORLD vertical. */
export function coinSpin(now: number, turnsPerS: number, phase: number): Quaternion {
  return Quaternion.multiply(
    Quaternion.fromEulerDegrees(0, ((now / 1000) * turnsPerS * 360 + (phase * 180) / Math.PI) % 360, 0),
    Quaternion.fromEulerDegrees(90, 0, 0)
  )
}

/**
 * Where a coin is `age` ms into its own flight from `from` to the player standing at `feet`,
 * or null once it has arrived. `feet` is read every frame by the caller, so the coin follows a
 * player who moves. `size` is the coin's diameter at rest.
 */
export function flightPose(age: number, from: Vector3, feet: Vector3, size: number, now: number, phase: number): CoinPose | null {
  if (age < HOP_MS) {
    // Anticipation: a hop and a stretch, so the eye is on the coin before it leaves.
    const k = age / HOP_MS
    return {
      position: Vector3.create(from.x, from.y + HOP_M * Math.sin((k * Math.PI) / 2), from.z),
      scale: Vector3.create(size * 0.9, size * COIN_THICKNESS, size * 1.2),
      rotation: coinSpin(now, COIN_SPIN_TURNS_PER_S * 2, phase)
    }
  }
  const k = (age - HOP_MS) / FLY_MS
  if (k >= 1) return null
  const e = k * k
  // An arc that ends in the player's chest.
  const tx = feet.x, ty = feet.y + CHEST_M, tz = feet.z
  const sx = from.x, sy = from.y + HOP_M, sz = from.z
  const cx = (sx + tx) / 2, cy = Math.max(sy, ty) + 1.2, cz = (sz + tz) / 2
  const a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e
  const shrink = e < 0.6 ? 1 : 1 - 0.7 * ((e - 0.6) / 0.4)
  return {
    position: Vector3.create(a * sx + b * cx + c * tx, a * sy + b * cy + c * ty, a * sz + b * cz + c * tz),
    scale: Vector3.create(size * shrink, size * shrink * COIN_THICKNESS, size * shrink),
    rotation: coinSpin(now, COIN_SPIN_TURNS_PER_S * 3, phase)
  }
}
