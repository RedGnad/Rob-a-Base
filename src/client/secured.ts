import { engine, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { room } from '../shared/messages'
import { itemColor, rarity, rarityOf, mutationDe } from '../shared/loot-table'
import { alerter } from './theft'
import { TOAST } from './theme'
import { cue } from './ui-kit'
import { stealBurst } from './vfx'
import { pedestalHolding } from './plots'

/*
  The robbery that worked (V1 scope 3.1: "make it clear when a robbery ... has succeeded").

  The thief carried the piece home under a red plate that says GET IT HOME, set it down, and the
  game answered with the `put` of a player tidying their own room: the one ending the whole run
  was for went unmarked. Now it has its own three answers, for the thief alone: a line that closes
  the plate's instruction (GOT IT HOME), a sound of its own (secured.wav, the getaway then the
  prize), and the piece's colour bursting on the pedestal it now stands on, as big as its rarity.

  The burst waits for the shelf: the server's message and the base's new contents travel apart,
  so the pedestal holding the piece may not be drawn yet in the frame the message lands. It is
  looked for for a second and a half; past that, the burst goes off at the thief's chest.
*/
const WAIT_MS = 1500
/** The burst sits on the piece, not on the pedestal's top face. */
const ON_THE_PIECE = 0.5
let pending: { code: number; until: number } | null = null

function burstAt(code: number, at: Vector3): void {
  const r = rarityOf(code)
  stealBurst(r, itemColor(r, mutationDe(code)), at)
}

export function setupSecured(): void {
  room.onMessage('stealSecured', (d) => {
    const code = Number(d.code)
    const r = rarity(rarityOf(code))
    alerter(`${d.payback ? 'REVENGE DONE' : 'GOT IT HOME'}  ·  ${r.name.toUpperCase()} IS YOURS`, r.color, TOAST.event)
    cue('secured.wav', 0.85)
    pending = { code, until: Date.now() + WAIT_MS }
  })

  engine.addSystem(() => {
    if (pending === null) return
    const top = pedestalHolding(pending.code)
    if (top !== null) {
      burstAt(pending.code, Vector3.create(top.x, top.y + ON_THE_PIECE, top.z))
      pending = null
      return
    }
    if (Date.now() < pending.until) return
    const body = Transform.getOrNull(engine.PlayerEntity)
    if (body !== null) burstAt(pending.code, Vector3.create(body.position.x, body.position.y + 1.2, body.position.z))
    pending = null
  })
}
