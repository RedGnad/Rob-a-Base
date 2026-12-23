/*
  What an absent owner can lose, in three stages (founder, 17 Dec 2026). The unit is the FLOOR:
  six pieces of the whole base, whichever storeys they stood on.

  - The first day: a quarter of the shelves, one floor at most, then the base seals until that day is over.
  - Up to the seventh day: the same share of what is left, every eight hours.
  - Past seven days: the turrets are off, and one floor a day may leave the base.

  One thief may take the whole share in a row: robbing a full floor is the story a player tells. What
  it costs them is the work: one piece in hand at a time, up to eighteen seconds to pry each one
  loose, a walk home under fire, and turrets that put them out for a minute a shot.

  The first rule (18 Nov 2026) took one quarter per absence, then one piece every eight hours, and
  kept a thief out for up to eight hours: 17 of the 29 thefts of 11 to 17 Dec closed the base to
  everybody. Stealing is the heart of the game, and a base still full after a week gives no reason
  to come back. References: OGame marks a player inactive after seven days and they become a target
  for raids (wiki, `Inactive Players`); Clash of Clans shields a village for eight hours once
  30 percent of the loot is gone (wiki, `Shield`).

  Why a floor of Secrets does not break the economy: a prestige keeps one or two pieces, so six
  Secrets reach prestige 5 in 5.5 to 11 hours of play, where a single one kept all along takes 11
  (computed from economy.ts). The `census` line in the server's log says how many are in reach.

  No import from the SDK: tools/tests/absence.test.ts runs it alone.
*/
export const DAY_MS = 24 * 3600_000
export const ABANDONED_MS = 7 * DAY_MS
export const AWAY_LOSS_SHARE = 0.25
export const AWAY_WINDOW_MS = 8 * 3600_000
/** One floor: `SLOTS_PER_FLOOR` of schemas.ts, which this file cannot import; the test holds them equal. */
export const FLOOR_PIECES = 6

export type AwayStage = 'first-day' | 'week' | 'abandoned'

export function awayStage(absenceMs: number): AwayStage {
  return absenceMs < DAY_MS ? 'first-day' : absenceMs < ABANDONED_MS ? 'week' : 'abandoned'
}

/** After a theft from an owner who is HERE, time to give chase. An absent owner is covered by the share alone. */
export const THIEF_KEEP_OUT_MS = 60_000

/*
  How long a trap keeps its catch out: a minute when the owner is here, half an hour from four hours
  of absence. Read on REAL absence, which starts at zero on departure: the documented failure of
  every offline protection is quitting in the middle of a raid to trigger it.
*/
export const TRAP_KEEP_OUT_MAX_MS = 30 * 60_000
export const TRAP_FULL_ABSENCE_MS = 4 * 3600_000
export function trapKeepOutFor(absenceMs: number): number {
  const t = Math.max(0, Math.min(1, absenceMs / TRAP_FULL_ABSENCE_MS))
  return Math.round(THIEF_KEEP_OUT_MS + (TRAP_KEEP_OUT_MAX_MS - THIEF_KEEP_OUT_MS) * t)
}

/** What this absence has cost so far. Saved with the base, so a restart forgives nothing. */
export type AwayLedger = {
  /** The departure it belongs to: a new one starts a new ledger. */
  since: number
  /** Pieces lost since the last reset, and when the count resets if nobody steals again. */
  lost: number
  ends: number
}

/**
 * Counts one theft from an absent owner. `left` is what the shelves hold after it.
 * `sealUntil` is 0 while the base stays open.
 */
export function countAwayLoss(
  before: AwayLedger | undefined, since: number, left: number, now: number
): { ledger: AwayLedger; lost: number; cap: number; sealUntil: number } {
  const stage = awayStage(now - since)
  const running = before !== undefined && before.since === since && now < before.ends ? before : undefined
  const lost = (running?.lost ?? 0) + 1
  const share = Math.floor((left + lost) * AWAY_LOSS_SHARE)
  const cap = stage === 'abandoned' ? FLOOR_PIECES : Math.max(1, Math.min(FLOOR_PIECES, share))
  const full = lost >= cap
  const length = stage === 'abandoned' ? DAY_MS : AWAY_WINDOW_MS
  // Counted from the LAST theft, so waiting for a window to end never puts two shares side by side.
  const ends = stage === 'first-day' ? Math.max(since + DAY_MS, now + length) : now + length
  return { ledger: { since, lost, ends }, lost, cap, sealUntil: full ? ends : 0 }
}

/*
  Revenge is counted from the RETURN (founder, 17 Dec 2026). It ran for eight hours from the theft,
  so a player robbed in the night often came back to a right already gone. `until` is written when
  its owner is here to use it; before that the right waits, a month at most.
*/
export const REVENGE_MS = DAY_MS
export const REVENGE_WAIT_MS = 30 * DAY_MS
export function revengeOpen(stolenAt: number, until: number | undefined, now: number): boolean {
  return until === undefined ? now - stolenAt <= REVENGE_WAIT_MS : now < until
}

/*
  Turret wear (founder, 23 Dec 2026: « chaque 24h 1 charge s'enleve », one charge « par defense »).
  Every day each guarded storey gives up one charge, owner here or away, so a defence is something
  a player keeps up by coming back: a simple daily action, and a regular player is the one it
  serves. It stops while the turrets are off, past a week away, when the charges stay bought for
  the owner's return (17 Dec 2026).

  `wornAt` is the moment the wear has been counted up to; 0 means not started, and the clock starts
  then. `offFrom` is when the turrets go or went off: the owner's departure plus a week. Time spent
  off does not count, so the clock is held at the present while they are off and a return starts a
  fresh day. The server may sleep for days: the days are counted from the stamps, not by a timer, so
  waking up catches them up once.
*/
export function wearDue(wornAt: number, now: number, offFrom: number): { days: number; wornAt: number } {
  if (!(wornAt > 0)) return { days: 0, wornAt: now }
  const end = Math.min(now, offFrom)
  const days = end > wornAt ? Math.floor((end - wornAt) / DAY_MS) : 0
  const counted = wornAt + days * DAY_MS
  return { days, wornAt: now >= offFrom ? Math.max(counted, now) : counted }
}

/** Each guarded storey loses `days` charges, never below zero. `lost` is the total taken. */
export function wearFloors(floors: number[], days: number): { floors: number[]; lost: number } {
  let lost = 0
  const out = floors.map((c) => {
    const left = Math.max(0, c - days)
    lost += c - left
    return left
  })
  return { floors: out, lost }
}
