/*
  WHAT THE BELT CARRIES WHEN THERE IS A CROWD (founder, 29 Dec 2026).

  One belt feeds everybody, at one pace: 720 crates an hour, whoever is there. Counted in the server
  log of 17 to 28 Dec, the crates never run short, the good ones do. Rare and up are 148 an hour, and
  two advanced players took about 67 of the 74 that passed in one half hour; with a dozen players,
  about 20 of the 23 crates of Epic tier and up were bought, and two of them outbid each other
  fourteen times over one.

  So a crowd changes the MIX and never the pace: Basic crates give their place to crates of Rare tier
  and up, a little more with each player, until those are twice as common at eight. More crates is what
  the grand rush promises, and it stays the only thing that gives more: twice the pace, on whatever mix
  is running. Every good crate grows by the same factor, so the ladder between them does not move.

  No import, so the tests read the very table the server rolls.
*/

/** How rare the Eclipse Box is next to the Mythic Box: the step the belt takes from Legendary to Mythic (0.5 to 0.12). */
export const ECLIPSE_BELT_RATIO = 0.25
// The two top crates: one Legendary every ~200 spawns (a quarter hour), one Mythic every ~800 (an hour).
// The Eclipse Box closes the list: a quarter of the Mythic's weight, one every four to five hours of belt.
const MYTHIC_WEIGHT = 0.12

/**
 * How often each crate shows up on the belt with one or two players there. Themed crates are rarer
 * than their tier: they are the reason to keep watching, and seeing one is meant to feel like an event.
 * Order matches CRATES (`shared/loot-table.ts`): Basic, Good, Rare, Epic, Gold, Lava, Cursed, Legendary,
 * Mythic, then Galaxy to Phantom, rarer as the multiplier climbs, then the Eclipse.
 */
export const BELT_WEIGHTS: readonly number[] = [
  50, 24, 10, 3, 8, 4, 1, 0.5, MYTHIC_WEIGHT, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12, 0.06, MYTHIC_WEIGHT * ECLIPSE_BELT_RATIO]

/** Up to this many players, the belt is the one above. */
export const CROWD_FROM = 2
/** From this many players on, the good crates are `1 + CROWD_GAIN` times as common, and no more than that. */
export const CROWD_FULL = 8
export const CROWD_GAIN = 1
/** The first crate tier a crowd makes more common: Rare. */
export const CROWD_TIER = 2

/** 0 with one or two players, 1 from eight on, a straight line in between. */
export function crowdShare(present: number): number {
  return Math.max(0, Math.min(1, (present - CROWD_FROM) / (CROWD_FULL - CROWD_FROM)))
}

/**
 * The belt's weights for this many players. `tiers` is the tier of each crate, in the same order. The
 * total never changes: what the good crates gain, the Basic Box (index 0) gives.
 */
export function beltWeights(present: number, tiers: readonly number[]): number[] {
  const gain = CROWD_GAIN * crowdShare(present)
  let given = 0
  const weights = BELT_WEIGHTS.map((w, i) => {
    if (tiers[i] < CROWD_TIER) return w
    given += w * gain
    return w * (1 + gain)
  })
  weights[0] -= given
  return weights
}
