/*
  How long a box takes to say what was in it: one clock for the strip, the hero and the hand.

  The server used to put the won piece in the player's hands 2.7 s after the opening, whatever it
  was, while the strip runs longer the rarer the piece: from 3.0 s for a Common to 6.3 s for a
  Secret. So the avatar stood there holding the prize, named over its head, while the strip was
  still turning, and the rarer the prize the earlier it was told (founder, 17 Dec 2026: "ca spoil
  le moment hero").
*/

/** The strip's run: the reward's own drumroll, so it grows with the rarity. */
const REEL_BASE_S = 3.0
const REEL_PER_RARITY_S = 0.55
export function reelSeconds(rarity: number): number { return REEL_BASE_S + rarity * REEL_PER_RARITY_S }

/**
 * The beat between the strip stopping and the hero rising, matched to the sting's riser so the
 * glyph lands ON the impact: nothing for the small pulls, the riser's length above.
 *
 * The interface, the 3D piece and the hand all key on this beat, and two copies of one number is
 * how a picture and an object end up arriving apart.
 */
// The risers of `tools/sounds/build-reveal-tiers.py`: Epic 0.22 s, Legendary 0.28, Mythic 0.34, Secret 0.38.
const RISER_MS = [0, 0, 0, 220, 280, 340, 380]
export function revealHold(rarity: number): number { return RISER_MS[Math.max(0, Math.min(RISER_MS.length - 1, rarity))] }

/** The hero has the screen first; the hand follows once it is up, late rather than early. */
const HAND_AFTER_HERO_MS = 400
/** From the opening to the piece in the player's hands. */
export function handDelayMs(rarity: number): number {
  return Math.round(reelSeconds(rarity) * 1000) + revealHold(rarity) + HAND_AFTER_HERO_MS
}
