import { engine, Physics, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { room } from '../shared/messages'
import { itemColor, rarityOf, mutationDe } from '../shared/loot-table'
import { myClientAddress } from './theft'
import { combatView } from './combat'
import { stealBurst } from './vfx'
import { puff } from './impact'
import { placeSound, playAt } from './sfx'
import { cue } from './ui-kit'

/*
  The shot that saves a piece (founder, 1 Dec 2026).

  A round that broke a theft, or knocked the loot out of a thief's hands, gave the same tick and
  the same marker as the forty rounds before it. It now has its own three answers, and only it has
  them: the thief is thrown back from the shooter, the piece's own colour bursts where they stood,
  and the blow rings. The knockback is the platform's one-shot impulse, so it moves the body
  without taking the controls away; it is kept for this shot because a push on every round would
  turn the gun into a way of carrying people around.
*/
const PUSH = 11
/** A round fired from this close or nearer pushes with its full weight; it is never a launch pad. */
const PUSH_RADIUS = 40

export function setupRescue(): void {
  const voice = placeSound('rescue', 0.8)
  room.onMessage('rescue', (d) => {
    const at = Vector3.create(d.x, d.y + 1.1, d.z)
    const hex = itemColor(rarityOf(d.code), mutationDe(d.code))
    puff(at, '#ffd166', 2.4)
    stealBurst(rarityOf(d.code), hex, at)
    const me = myClientAddress()
    if (d.by.toLowerCase() === me) {
      combatView.savedAt = Date.now()
      cue('rescue', 0.85)
    } else {
      playAt(voice, at)
    }
    if (d.id.toLowerCase() === me) {
      const body = Transform.getOrNull(engine.PlayerEntity)
      if (body !== null) Physics.applyKnockbackToPlayer(Vector3.create(d.fromX, body.position.y - 0.6, d.fromZ), PUSH, PUSH_RADIUS)
    }
  })
}
