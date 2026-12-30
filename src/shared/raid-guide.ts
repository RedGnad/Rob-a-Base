/*
  WHERE THE STEAL STEP LEADS (founder, 17 and 30 Dec 2026).

  A turret guards the storey it stands on and no other, so a base guarded at the door can still be
  robbed upstairs. The guide read the ground floor alone: with none open it led to the nearest base
  all the same, turret or not. On the evening of 25 Dec 2026 it had no open ground floor to offer.
  One newcomer was shot five times in eighty seconds and left; another was shot twice on the ground
  floor of a base whose next storey held pieces and no turret.

  So the guide never leads to a turret (« oui il faudrait que la fleche puisse viser les etages non
  gardés aussi »). It takes an open ground floor first, then the lowest open storey of the street,
  and shows nothing when there is none. A storey up is reached by its base's ramps: the beacon
  stands at the foot of the ramp of the storey the player is on, then among the pieces. And the head
  arrow points up until the player is there (« que la fleche s'oriente vers le haut quand c'est a un
  etage », 30 Dec 2026).

  In the server log of 17 to 29 Dec 2026, all 24 newcomers who reached the step had such a storey.

  No import, so tools/tests/raid-guide.test.ts runs it alone.
*/

/** One base open to this player: the lowest storey a theft can succeed on, and how far the base is. */
export type RaidSpot = { id: string; storey: number; d: number }

/** Another base has to be nearer by this much to take the arrow, so it does not hop between two neighbours. */
export const RAID_SWITCH_M = 8
/** This close to a base's middle the player is inside it: half its side, to the corner. */
export const RAID_INSIDE_M = 10
/** This close to a ramp's foot the head arrow turns up the ramp: the foot is reached. */
export const RAID_FOOT_M = 2

/** The lowest storey that holds a piece and no turret, or -1. `empty` is the code of a free pedestal. */
export function openStorey(items: readonly number[], charges: readonly number[], perStorey: number, empty: number): number {
  for (let s = 0; s * perStorey < items.length; s++) {
    if ((charges[s] ?? 0) > 0) continue
    for (let k = s * perStorey; k < Math.min(items.length, (s + 1) * perStorey); k++) if (items[k] !== empty) return s
  }
  return -1
}

/**
 * The base to lead to: the lowest storey, then the nearest. `held` is what was chosen last time. It
 * is kept while the player is inside that base, whatever opens elsewhere, and against a base hardly
 * nearer. Once that storey is robbed or guarded there is nothing to keep.
 */
export function chooseRaid<T extends RaidSpot>(spots: readonly T[], held: { id: string; storey: number } | null): T | null {
  let best: T | null = null
  let kept: T | null = null
  for (const s of spots) {
    if (held !== null && s.id === held.id && s.storey === held.storey) kept = s
    if (best === null || s.storey < best.storey || (s.storey === best.storey && s.d < best.d)) best = s
  }
  if (best === null || kept === null) return best
  if (kept.d <= RAID_INSIDE_M) return kept
  return kept.storey === best.storey && kept.d - best.d < RAID_SWITCH_M ? kept : best
}

/**
 * The storey a player counts as standing on. `height` is theirs over the ground floor, in storeys. A
 * few steps up a ramp they are on their way to the next one: the beacon goes ahead of them, and does
 * not wait behind until they are half way.
 */
export function storeyReached(height: number, onRamp: boolean): number {
  return Math.max(0, onRamp ? Math.ceil(height - 0.15) : Math.round(height))
}

/** Storey `target` is still over a player at that height, in storeys: the head arrow points up. */
export function stillBelow(target: number, height: number): boolean {
  return target > Math.floor(height + 0.15)
}

/**
 * Where the beacon stands on the way to storey `target`, for a player on storey `standing` of that
 * base, 0 when they are still outside: the foot of a ramp, or the storey itself.
 */
export function raidLeg(target: number, standing: number): { storey: number; ramp: boolean } {
  return standing >= target ? { storey: target, ramp: false } : { storey: standing, ramp: true }
}
