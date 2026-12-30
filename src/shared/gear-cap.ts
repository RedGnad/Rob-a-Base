/**
 * A gear is capped by what its owner has in the pocket and on the floor TOGETHER: five traps, three bombs, two mines.
 *
 * One rule for both sides. The server refuses the purchase at the cap (server/gear.ts), and the shop's row says MAX
 * there instead of BUY (client/shop-ui.tsx): it went on offering a sixth trap (playtest, 22 Dec 2026).
 */
export function atGearCap(max: number, held: number, placed: number): boolean {
  return held + placed >= max
}
