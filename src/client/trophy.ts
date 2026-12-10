import {
  engine, Transform, AvatarAttach, AvatarAnchorPointType, AvatarMask, Entity, PlayerIdentityData
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { triggerSceneEmote, stopEmote } from '~system/RestrictedActions'
import { tailleAffichee } from '../shared/loot-table'
import { remonter, demonter, itemFile } from './toy'
import { combatView } from './combat'

/*
  A carried piece, over the head in both hands (V1 scope; founder, 1 Dec 2026, for the stolen
  piece; every piece since 9 Dec 2026, client/carry.ts).

  It first hung turning above the name tag: "too high, neither thought out nor moving". Measured in
  the Explorer the same evening, with an empty entity on each anchor and the avatar lifting
  (tools/emotes/build-emotes.js): wrists 1.80 m, head bone 1.64 m, name tag anchor 1.97 m, spine
  bone 1.26 m. The piece stood at 2.75 m, nearly a metre over the hands.

  So it stands in the palms. It rides the SPINE, not a hand: the lift pose is rigid with the torso,
  so a piece fixed to the torso stays in both hands through the lean and the twist of the run,
  where a hand bone would roll it about. On a client that does not play the pose it still stands
  on the head and runs with the body.

  And it has weight: a spring tips it back when the carrier starts, forward when they stop, sideways
  when they turn, and each step lifts it. All of it is the piece's own local transform, from the
  carrier's position, so every client draws it for every carrier without a message.
*/
const LIFT_CLIP = 'assets/animations/carry_emote.glb'
/** From the spine anchor to the palms: 1.80 of wrist, a tenth of hand, less 1.26 of spine. */
const PALMS_Y = 0.65
const PALMS_Z = 0.05
/** Half the shelf size, kept between the hands and the player's own name tag over them. */
const SHARE = 0.5
const SIZE_MIN = 0.55
const SIZE_MAX = 0.74
/** Where a mounted model's base hangs under its mount, in the mount's own size (toy.ts, `FIT`). */
const BASE_DROP = 0.49

export type Trophy = {
  holder: Entity; sway: Entity; mount: Entity; carrier: string; born: number
  last: Vector3 | null; vel: Vector3; yaw: number
  pitch: number; pitchV: number; roll: number; rollV: number; phase: number
}
const raised = new Set<Trophy>()

export function trophySize(code: number): number {
  return Math.max(SIZE_MIN, Math.min(SIZE_MAX, tailleAffichee(code) * SHARE))
}

export function raiseTrophy(carrier: string, code: number): Trophy {
  const holder = engine.addEntity()
  Transform.create(holder, {})
  AvatarAttach.create(holder, { avatarId: carrier, anchorPointId: AvatarAnchorPointType.AAPT_SPINE2 })
  const sway = engine.addEntity()
  Transform.create(sway, { parent: holder, position: Vector3.create(0, PALMS_Y, PALMS_Z), scale: Vector3.Zero() })
  const mount = engine.addEntity()
  const size = trophySize(code)
  Transform.create(mount, { parent: sway, position: Vector3.create(0, size * BASE_DROP, 0), scale: Vector3.create(size, size, size) })
  remonter(mount, itemFile(code))
  const t: Trophy = {
    holder, sway, mount, carrier: carrier.toLowerCase(), born: Date.now(),
    last: null, vel: Vector3.Zero(), yaw: 0, pitch: 0, pitchV: 0, roll: 0, rollV: 0, phase: 0
  }
  raised.add(t)
  return t
}

export function dropTrophy(t: Trophy): void {
  raised.delete(t)
  demonter(t.mount)
  engine.removeEntityWithChildren(t.holder)
}

function avatarOf(address: string, me: string): { position: Vector3; rotation: Quaternion } | null {
  if (address === me) return Transform.getOrNull(engine.PlayerEntity)
  for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (id.address?.toLowerCase() === address) return Transform.getOrNull(e)
  }
  return null
}

/** Rises past its size and settles: the moment the piece leaves the shelf is seen. */
function popScale(ageMs: number): number {
  const t = Math.min(1, ageMs / 380)
  return t < 0.65 ? (t / 0.65) * 1.18 : 1.18 - ((t - 0.65) / 0.35) * 0.18
}

const STIFF = 70
const DAMP = 6.5
const LEAN_MAX = 26
/** Metres of ground per full cycle of two steps, at any speed. */
const STRIDE_M = 2.6

export function setupTrophies(myAddress: () => string, carriesPiece: () => boolean): void {
  engine.addSystem((dt) => {
    if (raised.size === 0 || dt <= 0) return
    const step = Math.min(dt, 0.05)
    for (const t of raised) {
      const s = Transform.getMutableOrNull(t.sway)
      const a = avatarOf(t.carrier, myAddress())
      if (s === null) continue
      if (a !== null) {
        const p = a.position
        if (t.last === null || Vector3.distance(p, t.last) > 4) { t.last = Vector3.create(p.x, p.y, p.z); t.vel = Vector3.Zero() }
        // A remote position does not move on every tick: the speed is eased, never read off one frame.
        const inst = Vector3.create((p.x - t.last.x) / dt, 0, (p.z - t.last.z) / dt)
        const k = Math.min(1, dt * 7)
        const before = t.vel
        t.vel = Vector3.create(before.x + (inst.x - before.x) * k, 0, before.z + (inst.z - before.z) * k)
        t.last = Vector3.create(p.x, p.y, p.z)
        const f = Vector3.rotate(Vector3.Forward(), a.rotation)
        const yaw = Math.atan2(f.x, f.z)
        let turn = yaw - t.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt
        t.yaw = yaw
        const ax = (t.vel.x - before.x) / dt, az = (t.vel.z - before.z) / dt
        const speed = Math.hypot(t.vel.x, t.vel.z)
        const run = Math.min(1, speed / 3)
        t.phase += (speed / STRIDE_M) * Math.PI * 2 * step
        // Negative pitch tips the top back. Starting throws it back, stopping throws it forward.
        const push = Math.max(-1, Math.min(1, (ax * f.x + az * f.z) / 14))
        const wantPitch = -10 * run - push * LEAN_MAX
        const wantRoll = Math.max(-18, Math.min(18, turn * 5 * run)) + Math.sin(t.phase) * 6 * run + Math.sin(Date.now() / 900) * 2 * (1 - run)
        t.pitchV += ((wantPitch - t.pitch) * STIFF - t.pitchV * DAMP) * step
        t.pitch += t.pitchV * step
        t.rollV += ((wantRoll - t.roll) * STIFF - t.rollV * DAMP) * step
        t.roll += t.rollV * step
        s.position = Vector3.create(0, PALMS_Y + Math.abs(Math.sin(t.phase)) * 0.06 * run, PALMS_Z)
        s.rotation = Quaternion.fromEulerDegrees(t.pitch, 0, t.roll)
      }
      const pop = popScale(Date.now() - t.born)
      s.scale = Vector3.create(pop, pop, pop)
    }
  })

  /*
    The carrier's own arms. Each client can only animate its own avatar, and the platform shows it
    to the others. Aiming has its own pose: the lift gives way to it and comes back after. Not on a
    phone, where a masked pose freezes the arm (combat.ts, `placeAvailable`).
  */
  let lifting = false
  let wait = 0
  engine.addSystem((dt) => {
    if (isMobile()) return
    const want = carriesPiece() && !combatView.aiming
    if (want === lifting) { wait = 0; return }
    wait += dt
    if (want && wait < 0.12) return
    wait = 0
    lifting = want
    if (want) void triggerSceneEmote({ src: LIFT_CLIP, loop: true, mask: AvatarMask.AM_UPPER_BODY })
    else if (!combatView.aiming && typeof stopEmote === 'function') void stopEmote({})
  })
}
