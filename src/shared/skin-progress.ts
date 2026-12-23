/*
  Base skins, as the SKINS tab and its notice say them (founder, 23 Dec 2026).

  A tester could not work out how to change his base's skin: the tab was called INDEX, after the
  reference's name for its collection, the rule was one grey line at the bottom, and a skin was a
  bare colour square. Players learn the feature the day they unlock a skin rather than on their
  first minute: help shown at the moment it is useful is the kind that works (NN/g, Page
  Laubheimer, "Onboarding Tutorials vs. Contextual Help", 2023). So the client says when one
  unlocks, and where to wear it.

  No imports, so the tests load it as it is; the unlock rule itself is passed in.
*/

/** How far a locked skin is, as the chip writes it: out of what unlocks it, never past it. */
export function skinProgressLabel(found: number, needed: number): string {
  return `${Math.min(found, needed)}/${needed}`
}

/** The skins the collection unlocked between two readings of it, by mutation id (1 and up). */
export function skinsUnlockedBetween(
  before: readonly number[],
  after: readonly number[],
  mutations: number,
  unlocked: (seen: readonly number[], mutation: number) => boolean
): number[] {
  const out: number[] = []
  for (let m = 1; m < mutations; m++) if (!unlocked(before, m) && unlocked(after, m)) out.push(m)
  return out
}
