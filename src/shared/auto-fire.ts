/*
  When the weapon fires on its own, on a phone (founder, 23 Dec 2026).

  A chase on a phone is three acts on two thumbs: run with the left, turn the camera with the
  right, and fire, which meant lifting the thumb that aims (playtest, 22 Dec 2026: "viser et
  tirer est difficile sur mobile, ca demande trop de doigt"). Fortnite's mobile guide
  recommends its Auto Fire mode to anyone new on a phone, "look at a target and have the selected
  weapon fire" (fortnite.com, 14 Apr 2020); Call of Duty: Mobile has a Simple fire mode with an
  auto hip fire range (blog.activision.com, 9 Oct 2019).

  Both assume that everyone on screen is an enemy. Here a crowd stands around the belt and every
  round costs its target real coins, which is why this game had refused automatic fire since
  25 Aug. So the weapon fires on its own only at a target the player is plainly fighting:

  - the raid boss;
  - a player carrying a piece, or prying one off a shelf (the server's own line between the
    innocent and the rest, `innocent` in server/combat.ts);
  - a player this player has already fired at by hand: one tap starts the fight, and the weapon
    keeps on that target for as long as it holds the reticle, and lets go when it has been out
    of the reticle for ENGAGE_LOST_MS, or when the weapon is put away.

  The target is the one the reticle names, which is the one the server will hit: the nearest
  player in the cone. A bystander standing nearer than the thief is that target, so the weapon
  waits instead of shooting through them; a tap still fires at anyone, as before.

  A round the server refuses outright (a newcomer still protected, an owner shielded at home, a
  player safe for a moment after a burst) mutes automatic fire on that target for a while, so
  the weapon does not hammer someone it cannot hurt.
*/

/** How long an engaged target may be out of the reticle before the weapon lets go of them. */
export const ENGAGE_LOST_MS = 3_000
/** How long automatic fire leaves alone a target the server refused. */
export const AUTO_MUTE_MS = 5_000
/** The reticle's name for the raid boss, which is not a player. */
export const BOSS_TARGET = 'raid-boss'

/** What the reticle holds this frame. */
export type Reticle = {
  /** Who the shot would reach now, as the server will resolve it; '' when the cone is clear. */
  target: string
  /** That target carries a piece. */
  carries: boolean
  /** That target is prying a piece off a shelf. */
  prying: boolean
}

export class AutoFire {
  private readonly engaged = new Map<string, number>()
  private readonly muted = new Map<string, number>()

  /** A round fired by hand at this target: the fight is on, and the weapon keeps on them. */
  engage(target: string, now: number): void {
    if (target !== '' && target !== BOSS_TARGET) this.engaged.set(target, now)
  }

  /** The server refused a round on this target: automatic fire leaves them alone for a while. */
  mute(target: string, now: number, ms = AUTO_MUTE_MS): void {
    if (target !== '') this.muted.set(target, now + ms)
  }

  /** The weapon is put away: every fight ends with it. */
  clear(): void {
    this.engaged.clear()
    this.muted.clear()
  }

  /**
   * Whether the weapon fires by itself at what the reticle holds. Called every frame while the
   * weapon is out; it also keeps a fight alive while its target is in the reticle.
   */
  fires(r: Reticle, now: number): boolean {
    for (const [who, seen] of this.engaged) if (now - seen > ENGAGE_LOST_MS) this.engaged.delete(who)
    if (r.target === '') return false
    const engaged = this.engaged.has(r.target)
    if (engaged) this.engaged.set(r.target, now)
    if ((this.muted.get(r.target) ?? 0) > now) return false
    return r.target === BOSS_TARGET || engaged || r.carries || r.prying
  }
}
