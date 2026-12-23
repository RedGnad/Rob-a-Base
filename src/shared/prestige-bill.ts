/*
  What a prestige takes, laid out for the confirmation window (founder, 23 Dec 2026).

  Players still prestiged without expecting to lose their pieces, after the panel had said it in
  red. A confirmation now names the loss before the press is final: Nielsen (NN/g, "Confirmation
  Dialogs Can Prevent User Errors", 2018) keeps them for consequential actions that cannot be undone,
  and asks them to be specific, so the window shows every piece that goes. A prestige is both, and
  rare (thirty at most in a player's life), so the confirmation cannot become a habit.

  A base holds up to seventy-two pieces, so pieces with the same picture share one place with
  their count, the most valuable first, and two rows of eight are the most the window grows to:
  past sixteen kinds, the last place carries how many pieces are left unshown.

  No imports, so the tests load it as it is.
*/

/** The most places the window gives the lost pieces: two rows of eight. */
export const LOSS_PLACES = 16

/** The pieces that leave the shelves: every piece on them, less the ones the prestige keeps. */
export function lostPieces(shelves: readonly number[], kept: readonly number[]): number[] {
  const left = [...kept]
  const lost: number[] = []
  for (const code of shelves) {
    const at = left.indexOf(code)
    if (at >= 0) left.splice(at, 1)
    else lost.push(code)
  }
  return lost
}

export type LossGroup = { code: number; count: number }

/**
 * The lost pieces as the window shows them: one place per picture, with its count, the most
 * valuable first; `more` is how many pieces did not get a place.
 */
export function groupLoss(
  codes: readonly number[],
  picture: (code: number) => string,
  value: (code: number) => number,
  places = LOSS_PLACES
): { groups: LossGroup[]; more: number } {
  const byPicture = new Map<string, LossGroup>()
  for (const code of codes) {
    const key = picture(code)
    const g = byPicture.get(key)
    if (g === undefined) byPicture.set(key, { code, count: 1 })
    else {
      g.count += 1
      if (value(code) > value(g.code)) g.code = code
    }
  }
  const groups = [...byPicture.values()].sort((a, b) => value(b.code) - value(a.code))
  if (groups.length <= places) return { groups, more: 0 }
  const shown = groups.slice(0, places - 1)
  const more = groups.slice(places - 1).reduce((n, g) => n + g.count, 0)
  return { groups: shown, more }
}

/** Rows as even as they can be, at most `perRow` places each: nine places make five and four, not eight and one. */
export function rowsOf<T>(places: readonly T[], perRow = 8): T[][] {
  if (places.length === 0) return []
  const rows = Math.ceil(places.length / perRow)
  const per = Math.ceil(places.length / rows)
  const out: T[][] = []
  for (let i = 0; i < places.length; i += per) out.push(places.slice(i, i + per))
  return out
}
