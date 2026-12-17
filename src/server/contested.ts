/*
  A piece a thief has put their hands on cannot be turned into coins (founder, 17 Dec 2026).

  The sale off the shelf already refused a piece being pried. Lifting it first and selling it from
  the hand went round that: in the prize hour of 17 Dec 2026 a player who was being robbed sold five
  pieces that way in under a minute. The owner may still lift the piece and run with it, where a shot
  makes them drop it. What is refused is making it vanish: a sale, or the fuser, which eats it.

  The mark follows the piece, not the pedestal, since the owner moves it. A piece is only a code here,
  so a twin on the same shelves is held too, for the same minute. No engine in this file, so a test can
  run it (tools/tests/contested.test.ts).
*/
/** After the attempt would have ended: the game's own minute for a chase, the shortest shield (`SHIELD_MIN_MS`). */
export const CONTEST_MS = 60_000

const marks = new Map<string, Map<number, number>>()

/** A theft begins on this owner's piece; `endsAt` is when the attempt would succeed. */
export function markContested(owner: string, code: number, endsAt: number): void {
  const mine = marks.get(owner) ?? new Map<number, number>()
  mine.set(code, Math.max(mine.get(code) ?? 0, endsAt + CONTEST_MS))
  marks.set(owner, mine)
}

/** Milliseconds before this owner may sell or fuse this piece, 0 when nothing holds it. */
export function contestedFor(owner: string, code: number, now: number): number {
  const mine = marks.get(owner)
  const until = mine?.get(code)
  if (mine === undefined || until === undefined) return 0
  if (until > now) return until - now
  mine.delete(code)
  if (mine.size === 0) marks.delete(owner)
  return 0
}

/** What the owner reads when the sale or the fuser is refused. */
export function contestedReason(leftMs: number): string {
  return `a thief is after it: ${Math.ceil(leftMs / 1000)}s before you can`
}
