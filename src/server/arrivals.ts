/*
  Who is still arriving: their welcome has begun and has not ended.

  A returning player whose base is off the field (folded, retired for room, or left out at the
  boot after a deploy) is welcomed in several steps: the profile is read and registered, then the
  base is read from storage and stood up again. The wallet goes out every second and a half to
  every registered profile, and it says whether the player has a base. Sent between the two steps
  it said NO, and the client, which waits for that answer to decide where to set the player down,
  took them for a player without a base: it put them on a free square in the emptiest part of the
  field, beside somebody else's base, and closed the arrival. Their own base stood up a moment
  later and nothing brought them to it (playtest, 22 Dec 2026: a tester "taken in front of another
  base than mine" on arrival).

  The server is the one that knows, so the server says nothing until it knows: a player counts as
  arriving for the whole welcome, and the wallet skips them meanwhile. Kept out of plots.ts, which
  needs the SDK, so a test can run it.
*/

const arriving = new Map<string, number>()

/** Runs one welcome, the player counted as arriving until it ends, failed or not. */
export async function asArrival<T>(address: string, welcome: () => Promise<T>): Promise<T> {
  arriving.set(address, (arriving.get(address) ?? 0) + 1)
  try {
    return await welcome()
  } finally {
    const n = (arriving.get(address) ?? 1) - 1
    if (n > 0) arriving.set(address, n)
    else arriving.delete(address)
  }
}

/** Whether this player's welcome is still running: nothing about their base may be said yet. */
export function isArriving(address: string): boolean {
  return arriving.has(address)
}
