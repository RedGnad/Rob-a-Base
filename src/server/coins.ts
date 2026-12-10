import { engine, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { syncEntity } from '@dcl/sdk/network'
import { DroppedCoins, DroppedItem, LOOT_LIFETIME_MS, SAME_STOREY, DROP_KIND } from '../shared/schemas'
import { log } from './log'
import { displayName } from './plots'

/**
 * Coins on the ground, which two different parts of the game now need to make.
 *
 * This lived inside combat.ts, where it was written for gunfire. A sentry firing on a thief
 * wants exactly the same thing, and combat.ts already imports theft.ts, so calling it from
 * there would have closed a cycle between the two. Scattering coins is a server capability
 * rather than a detail of shooting, so it moved out to sit where both can reach it.
 *
 * Merging matters: a piece landing near an existing one FROM THE SAME VICTIM tops it up
 * instead of adding an entity. Sustained fire feeds the scatter it already made, so the pile
 * grows where you are shooting rather than carpeting the plaza.
 */
const EPARPILLEMENT = 1.4
const FUSION = 1.6

export function dropAt(from: string, amount: number, at: { x: number; y: number; z: number }): void {
  const morceaux = amount >= 3 ? (amount >= 30 ? 3 : 2) : 1
  const part = Math.floor(amount / morceaux)
  const now = Date.now()

  for (let i = 0; i < morceaux; i++) {
    // The last piece carries the remainder, so nothing is lost to rounding.
    const valeur = i === morceaux - 1 ? amount - part * (morceaux - 1) : part
    /*
      Thrown, not arranged.

      The angle was `i / morceaux` of a full turn plus a little jitter, so two pieces always
      landed opposite each other and three always made a triangle: a player reads that as
      something PLACED, not as something dropped (tester, 7 Sep). A full random bearing and a
      wider spread of radius is what makes a scatter read as a scatter, and the first piece
      no longer lands exactly on the victim's feet either.
    */
    const angle = Math.random() * Math.PI * 2
    const rayon = EPARPILLEMENT * (0.25 + Math.random() * 1.15)
    const x = at.x + Math.cos(angle) * rayon
    const z = at.z + Math.sin(angle) * rayon

    let fusionne = false
    for (const [e, c] of engine.getEntitiesWith(DroppedCoins)) {
      if (c.droppedBy !== from) continue
      const t = Transform.getOrNull(e)
      if (t === null) continue
      if (Math.sqrt((t.position.x - x) ** 2 + (t.position.z - z) ** 2) > FUSION) continue
      // Not onto the pile of another storey: coins knocked loose upstairs stay upstairs. A pile
      // below a jump is within reach, and the coins fall onto it, as they would.
      if (Math.abs(t.position.y - at.y) > SAME_STOREY) continue
      const m = DroppedCoins.getMutableOrNull(e)
      if (m === null) continue
      m.amount += valeur
      m.untilMs = now + LOOT_LIFETIME_MS
      fusionne = true
      break
    }
    if (fusionne) continue

    /*
      The published point is the FLOOR, and the client sits the coin on it.

      It was a constant 0.6, and the client hangs the coin's lower edge on the point it is
      given, so every dropped coin floated sixty centimetres over the grass, and a player
      shot on an upper storey rained coins onto the plaza below (owner, 7 Sep). The victim's
      own y is the floor they were standing on, which is the only value that is right on both
      counts.
    */
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(x, at.y, z) })
    DroppedCoins.create(e, { amount: valeur, droppedBy: from, untilMs: now + LOOT_LIFETIME_MS })
    syncEntity(e, [DroppedCoins.componentId, Transform.componentId])
  }
}

/*
  The floor under a pile or a dropped piece, as the player it fell from measured it.

  The published point is the height of the player it fell from, which is the floor when they were
  standing and the air when they were jumping or gliding: their coins hung there for the whole life
  of the pile (filmed 10 Dec 2026). This server has no scene to look at, so the client of that player
  measures the floor with a ray and reports it (client/floor.ts). Accepted only from that player,
  only for a thing still at the published height, and only for a floor below it: a report can move
  a thing down to where it would have fallen, never up and never sideways.
*/
const FALL_MAX_M = 80

export function settleOnFloor(from: string, kind: number, x: number, y: number, z: number, floor: number): boolean {
  if (![x, y, z, floor].every(Number.isFinite)) return false
  if (floor > y + 0.05 || y - floor > FALL_MAX_M || floor < -0.5) return false
  const at = (e: ReturnType<typeof engine.addEntity>, droppedBy: string): boolean => {
    if (droppedBy !== from) return false
    const t = Transform.getOrNull(e)
    if (t === null) return false
    if (Math.abs(t.position.x - x) > 0.01 || Math.abs(t.position.z - z) > 0.01 || Math.abs(t.position.y - y) > 0.01) return false
    Transform.getMutable(e).position = Vector3.create(t.position.x, floor, t.position.z)
    // The one place this server takes a position from a client: kept in the log.
    log(`${displayName(from)} put their ${kind === DROP_KIND.item ? 'piece' : 'coins'} on the floor: ${y.toFixed(2)} -> ${floor.toFixed(2)}`)
    return true
  }
  if (kind === DROP_KIND.item) {
    for (const [e, d] of engine.getEntitiesWith(DroppedItem)) if (at(e, d.droppedBy)) return true
  } else {
    for (const [e, c] of engine.getEntitiesWith(DroppedCoins)) if (at(e, c.droppedBy)) return true
  }
  return false
}
