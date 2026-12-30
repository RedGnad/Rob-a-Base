/*
  A NEW PLAYER'S FIRST HALF HOUR (founder, 30 Dec 2026).

  For thirty minutes from their arrival, a new player's base is closed to everybody else. The time is
  a date, not a count of play: it runs whether they are here or not (« pour moi c'etait 20 ou 30
  minutes mais absolu, pas quand il est dans le monde »). It ends at once if they rob somebody.

  Everybody but them sees it as the force field of a base that is closed to a player, solid from the
  outside, with one line at the wall that says how long is left. The protection was only a line of
  small print by the shelves before that (« c'est peu clair pour ceux qui viennent voler, il y a juste
  un petit message illisible, on devrais pas plutot activer le champ de force pour tout le monde ? »).
  Blue and not the red of a seal, and never shown to its owner, who has nothing to be alarmed about
  (« le bleu, pas le rouge, pour eviter de faire paniquer le joueur, mais l'activer pour tout le monde
  autre que le joueur »).

  Where it comes from. Nothing protected a newcomer before 1 Dec 2026: their one piece could be taken
  off its stand in the middle of the tutorial, with its income and the price of their first box. The
  games of the genre time it, read 21 Dec 2026 on their official help pages: Travian: Legends protects
  a new village for days set by the world's speed, Travian Kingdoms for 7, 4 or 3 days; in Grepolis a
  protected player may attack, and doing so ends it. A first purchase used to end ours: on 20 Dec 2026
  a phone newcomer bought their first box, was robbed of its Diamond Epic 38 seconds later and left
  seven minutes after.

  Thirty and not twenty: of the 37 newcomers of 17 to 30 Dec 2026, 31 left within twenty minutes of
  arriving and 33 within thirty (server log).

  No import: tools/tests/newcomer.test.ts runs it alone.
*/
export const NEWCOMER_MS = 30 * 60_000

/** What keeps one player out of a base, and until when. */
export type Closure = { until: number; newcomer: boolean }

/**
 * What keeps the player who looks out of this base, or null when it is open to them: its owner's
 * first half hour, or a ban of their own (`bannedUntil`, server/bans.ts). It opens at the later of
 * the two, which is the one worth telling. Never its owner.
 */
export function closedTo(mine: boolean, newcomerUntil: number, bannedUntil: number, now: number): Closure | null {
  if (mine) return null
  const until = Math.max(newcomerUntil, bannedUntil)
  return until > now ? { until, newcomer: newcomerUntil >= bannedUntil } : null
}

/** The line read at the wall for as long as it is touched. `left` is the time left, in words. */
export function closureLine(ownerName: string, closure: Closure, left: string): string {
  const name = ownerName.toUpperCase()
  return closure.newcomer ? `${name} IS NEW HERE  ·  opens in ${left}` : `${name}'S BASE  ·  closed to you ${left}`
}
