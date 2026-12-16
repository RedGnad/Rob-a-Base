/*
  The Grand Rush prize (design/grand-rush-prize.md, rule validated by the founder on 15 Dec 2026).

  During the daily Grand Rush the server counts, for each player, the number of DIFFERENT bases
  they robbed. The three best counts share a fixed sum of MANA, paid by the founder by hand after
  reading the rush report: nothing here pays anybody, and no key or payment code lives in the scene.

  This file is the rule alone, with no engine in it, so it can be run by a test
  (tools/tests/grand-rush.test.ts).

  Its own switch. Off, nothing is counted, nothing about a prize is drawn and the Grand Rush is the
  one that existed before. It goes on with the event listing that announces the prize, not before:
  a sum shown in the game is a promise.
*/
export const GRAND_PRIZE_ON: boolean = true
/** MANA for the first, second and third place. */
export const GRAND_PRIZE_MANA: readonly number[] = [50, 30, 20]
export const GRAND_PRIZE_TOTAL = 100
/**
 * Different bases a player must have robbed to be paid at all. Three is the festive mission's own
 * number (`FESTIVE_BASES`); the design page keeps it open until a timed run of ten minutes.
 */
export const GRAND_PRIZE_FLOOR = 3

/**
 * Local testing only: a Grand Rush opens forty seconds after the server starts and lasts three
 * minutes. Must be false before any commit, like `RAID_PROBE`, `STRESS_BASES` and `UI_PROBE`.
 * The local Explorer always enters as a guest: `GRAND_PROBE_GUEST_WINS` says whether the probe
 * counts that guest as a signed-in player (to see a winner) or leaves them a guest (to see what
 * a guest sees). It is read only while the probe is on.
 */
export const GRAND_PROBE: boolean = false
export const GRAND_PROBE_GUEST_WINS: boolean = true
export const GRAND_PROBE_DELAY_MS = 40_000
export const GRAND_PROBE_MS = 3 * 60_000
/** The probe's prize window: longer than its rush, so the hour after the rush can be seen too. */
export const GRAND_PROBE_PRIZE_MS = 8 * 60_000

/*
  The prize counts for one hour from the Grand Rush's hour (founder, 16 Dec 2026: players came after
  the ten minutes, « Il ne faudrait pas plutot compter l'heure »). The rush itself, the belt at double
  speed and the crate for those present at the opening, keeps its ten minutes: only the count runs on.
  One hour is the median length of the listings on the events page (56 of 139 on 16 Dec 2026), and the
  length of Royal Match's Lightning Rush, the timed contest this design already follows.
*/
export const PRIZE_WINDOW_MS = 60 * 60_000

/**
 * The start of the prize window `now` falls in, or null outside it. The window opens every day at
 * `hourUtc`:00 UTC and lasts `windowMs`, which must stay under a day.
 */
export function prizeWindowStart(now: number, hourUtc: number, windowMs: number = PRIZE_WINDOW_MS): number | null {
  const d = new Date(now)
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourUtc, 0, 0, 0)
  for (const start of [today, today - 86_400_000]) {
    if (now >= start && now < start + windowMs) return start
  }
  return null
}

/**
 * A window kept in Storage is closed when its end has passed: the server sleeps two minutes after the
 * last player leaves, so the hour can end with nobody there, and the report is written at the next start.
 */
export function windowOver(start: number, windowMs: number, now: number): boolean {
  return now >= start + windowMs
}

/** One player's rush. `reachedAt`: when they reached the count they have now. */
export type RushEntry = { id: string; name: string; bases: number; reachedAt: number; canWin: boolean }
export type RushWinner = { id: string; name: string; bases: number; mana: number }

/**
 * The ranking: players who can win and have robbed at least one base, best count first, and at
 * equal counts whoever got there first. A guest and the world's owner have a count and no rank.
 */
export function rankRush(entries: readonly RushEntry[]): RushEntry[] {
  return entries
    .filter((e) => e.canWin && e.bases > 0)
    .sort((x, y) => (y.bases - x.bases) || (x.reachedAt - y.reachedAt) || (x.id < y.id ? -1 : 1))
}

/** A player's place in a ranking, from 1, or 0 when they are not in it. */
export function rankOf(ranked: readonly RushEntry[], id: string): number {
  return ranked.findIndex((e) => e.id === id) + 1
}

/**
 * Who is paid: the first three places, each only if its player reached the floor. A place under
 * the floor is not paid and its sum goes to nobody: the third does not move up to the second's prize.
 */
export function rushWinners(ranked: readonly RushEntry[]): RushWinner[] {
  const out: RushWinner[] = []
  for (let i = 0; i < GRAND_PRIZE_MANA.length && i < ranked.length; i++) {
    const e = ranked[i]
    if (e.bases < GRAND_PRIZE_FLOOR) continue
    out.push({ id: e.id, name: e.name, bases: e.bases, mana: GRAND_PRIZE_MANA[i] })
  }
  return out
}
