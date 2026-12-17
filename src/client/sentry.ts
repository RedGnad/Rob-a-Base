import { engine, Entity, GltfContainer, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { FLOOR_HEIGHT, BASE_SIDE, SLAB_THICKNESS } from '../shared/schemas'

/*
  The sentry as the world shows it: a toy cannon on a rook's foot (founder, 1 Dec 2026).

  It was a cone of light on the elevator column. The V1 scope asks for a sentry recognisable as a
  defence, and since 21 Nov it does what its look now says: it fires. It stands at the back of the
  shelves, facing the door, so it is the first thing a thief sees and the last they walk up to; and
  its head follows whoever is in the storey without owning it, so it is read as a threat before it
  is felt as one. Nothing is drawn on an undefended storey: that is what a thief is looking for.

  Two shared files (tools/model/build-sentry.py), one material each, created at the first charge and
  removed with the last. The head turns only for an intruder, and only near the player watching.
*/
/*
  THE BEAM (founder, 17 Dec 2026). The cannon's lamps were the interface's cyan, which reads as friendly: in
  that evening's prize hour a newcomer had eight thefts out of ten stopped by a cannon, and went back to the
  same base three times. The lamps are red and a red beam shows where the cannon looks: it sweeps the shelves
  while nobody is there and settles on an intruder. The reference is Portal's turret, whose beam is always on
  and lets a player see it and keep clear (theportalwiki.com, Sentry Turret). No beam, no cannon.
*/
const BEAM = 'assets/toy/sentry-beam.glb'
const DOT = 'assets/toy/sentry-dot.glb'
/** The sweep at rest: around the diagonal of the room, since the cannon stands in its corner. */
const SWEEP_YAW = 45
const SWEEP_HALF = 32
const SWEEP_S = 5.5
/** How far from the cannon's foot the resting beam meets the floor, and how high it holds an intruder. */
const SWEEP_REACH = 6
const CHEST = 1.1
/** Beams are drawn on the storeys within this height of the player: the others are not in sight. */
const BEAM_RISE = FLOOR_HEIGHT * 1.6
const FOOT = 'assets/toy/sentry-foot.glb'
const HEAD = 'assets/toy/sentry-head.glb'
/** The turntable, in the model's own units: where the head sits on the foot. */
const PIVOT_Y = 0.62
/** The muzzle, from the pivot, before the head's own turn. */
const MUZZLE = Vector3.create(0, 0.47, 0.7)
/** From one charge to a full battery: about one metre tall to just under two. */
export const SENTRY_SCALE_MIN = 0.8
export const SENTRY_SCALE_MAX = 1.5
/** Beyond this from the player, a head does not turn: nobody sees it. */
const WATCH_M = 28
const TURN_SPEED = 7

/*
  HUNG FROM THE CEILING (founder, 9 Dec 2026: "plus visible, par exemple accroche au plafond au fond a
  droite plutot que par terre au milieu"). Standing on the floor behind the shelves it was hidden by
  them and by the pieces on show. On a storey with a storey above, the cannon hangs upside down from
  the ceiling in the back corner on the right as one walks in; the marker sits at the ceiling and the
  model hangs below it. The marker itself is never turned, so the aim stays a turn about the vertical.
*/
const FLIP = Quaternion.fromEulerDegrees(0, 0, 180)
type Built = { foot: Entity; head: Entity; beam: Entity; dot: Entity; lit: boolean; yaw: number; ownerId: string; hang: boolean }
function headRotation(yaw: number, hang: boolean): Quaternion {
  const turn = Quaternion.fromEulerDegrees(0, yaw, 0)
  return hang ? Quaternion.multiply(turn, FLIP) : turn
}
const built = new Map<Entity, Built>()

/** Mount the cannon on this storey's marker, or take it down. */
export function armSentry(root: Entity, armed: boolean, ownerId: string, hang = false): void {
  let b = built.get(root)
  if (armed && b !== undefined && b.hang !== hang) {
    // A storey bought above turns the top floor's cannon over: build it again the other way.
    for (const e of [b.foot, b.head, b.beam, b.dot]) engine.removeEntity(e)
    built.delete(root)
    b = undefined
  }
  if (armed && b === undefined) {
    const foot = engine.addEntity()
    Transform.create(foot, { parent: root, rotation: hang ? FLIP : Quaternion.Identity() })
    GltfContainer.create(foot, { src: FOOT, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    const head = engine.addEntity()
    Transform.create(head, { parent: root, position: Vector3.create(0, hang ? -PIVOT_Y : PIVOT_Y, 0), rotation: headRotation(SWEEP_YAW, hang) })
    GltfContainer.create(head, { src: HEAD, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    const beam = engine.addEntity()
    Transform.create(beam, { parent: root, scale: Vector3.Zero() })
    GltfContainer.create(beam, { src: BEAM, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    const dot = engine.addEntity()
    Transform.create(dot, { parent: root, scale: Vector3.Zero() })
    GltfContainer.create(dot, { src: DOT, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    built.set(root, { foot, head, beam, dot, lit: false, yaw: SWEEP_YAW, ownerId: ownerId.toLowerCase(), hang })
  } else if (!armed && b !== undefined) {
    for (const e of [b.foot, b.head, b.beam, b.dot]) engine.removeEntity(e)
    built.delete(root)
  }
}

/** True when this storey's cannon hangs from its ceiling: its marker is at the ceiling, its body below. */
export function sentryHangs(root: Entity): boolean { return built.get(root)?.hang === true }

/** The storey itself goes: its marker's children are removed with it by the caller. */
export function forgetSentry(root: Entity): void { built.delete(root) }

/** The muzzle in the marker's own space, for the bolt it fires. */
export function muzzleOf(root: Entity): Vector3 {
  const b = built.get(root)
  const turned = Vector3.rotate(MUZZLE, Quaternion.fromEulerDegrees(0, b?.yaw ?? 0, 0))
  if (b?.hang === true) return Vector3.create(turned.x, -(PIVOT_Y + turned.y), turned.z)
  return Vector3.create(turned.x, PIVOT_Y + turned.y, turned.z)
}

/** Turn the head at once: the shot and the aim must not disagree. `at` is in the marker's own space. */
export function aimAt(root: Entity, at: Vector3): void {
  const b = built.get(root)
  if (b === undefined) return
  b.yaw = Math.atan2(at.x, at.z) * 180 / Math.PI
  const t = Transform.getMutableOrNull(b.head)
  if (t !== null) t.rotation = headRotation(b.yaw, b.hang)
}

function dark(b: Built): void {
  if (!b.lit) return
  b.lit = false
  for (const e of [b.beam, b.dot]) {
    const t = Transform.getMutableOrNull(e)
    if (t !== null) t.scale = Vector3.Zero()
  }
}

/** Stretch the beam from the muzzle to `to`, in the marker's own space; `k` is the marker's scale. */
function drawBeam(root: Entity, b: Built, to: Vector3, k: number, onFloor: boolean): void {
  const from = muzzleOf(root)
  const way = Vector3.subtract(to, from)
  const t = Transform.getMutableOrNull(b.beam)
  const d = Transform.getMutableOrNull(b.dot)
  if (t === null || d === null) return
  b.lit = true
  t.position = from
  t.rotation = Quaternion.lookRotation(way)
  // The beam keeps its width whatever the cannon's size.
  t.scale = Vector3.create(1 / k, 1 / k, Vector3.length(way))
  d.position = to
  d.scale = onFloor ? Vector3.create(1 / k, 1 / k, 1 / k) : Vector3.Zero()
}

export function setupSentries(): void {
  let acc = 0
  let clock = 0
  let people: Array<{ id: string; at: Vector3 }> = []
  engine.addSystem((dt) => {
    if (built.size === 0) return
    const me = Transform.getOrNull(engine.PlayerEntity)
    if (me === null) return
    acc += dt
    clock += dt
    if (acc > 0.2) {
      acc = 0
      people = []
      for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData)) {
        const t = Transform.getOrNull(e)
        if (t !== null && id.address) people.push({ id: id.address.toLowerCase(), at: Vector3.create(t.position.x, t.position.y, t.position.z) })
      }
    }
    const sweep = SWEEP_YAW + SWEEP_HALF * Math.sin(clock * 2 * Math.PI / SWEEP_S)
    for (const [root, b] of built) {
      const rt = Transform.getOrNull(root)
      const base = rt?.parent === undefined ? null : Transform.getOrNull(rt.parent)
      if (rt === null || rt === undefined || base === null || base === undefined) continue
      // The storey's floor, not the marker: that one is at the ceiling, or on the corner tower at the same height.
      const floorY = (Math.round(rt.position.y / FLOOR_HEIGHT) - 1) * FLOOR_HEIGHT + SLAB_THICKNESS
      const k = rt.scale.x
      if (k <= 0 || Math.abs(base.position.y + floorY - me.position.y) > BEAM_RISE
        || Math.hypot(base.position.x - me.position.x, base.position.z - me.position.z) > WATCH_M) { dark(b); continue }
      let want = sweep
      let held: Vector3 | null = null
      let nearest = Infinity
      const inverse = Quaternion.create(-base.rotation.x, -base.rotation.y, -base.rotation.z, base.rotation.w)
      for (const p of people) {
        if (p.id === b.ownerId) continue
        if (Math.abs(p.at.x - base.position.x) > BASE_SIDE / 2 || Math.abs(p.at.z - base.position.z) > BASE_SIDE / 2) continue
        if (Math.abs(p.at.y - base.position.y - floorY) > FLOOR_HEIGHT * 0.6) continue
        const local = Vector3.rotate(Vector3.subtract(p.at, base.position), inverse)
        const dx = local.x - rt.position.x, dz = local.z - rt.position.z
        const d = Math.hypot(dx, dz)
        if (d < nearest) {
          nearest = d
          want = Math.atan2(dx, dz) * 180 / Math.PI
          held = Vector3.create(dx / k, (local.y + CHEST - rt.position.y) / k, dz / k)
        }
      }
      const gap = ((want - b.yaw + 540) % 360) - 180
      b.yaw += gap * Math.min(1, dt * TURN_SPEED)
      const t = Transform.getMutableOrNull(b.head)
      if (t !== null) t.rotation = headRotation(b.yaw, b.hang)
      // Swinging round to somebody, the beam still follows the barrel; on them, it holds them.
      if (held !== null && Math.abs(gap) < 12) { drawBeam(root, b, held, k, false); continue }
      const a = b.yaw * Math.PI / 180
      const reach = held === null ? SWEEP_REACH : Math.min(SWEEP_REACH, nearest)
      drawBeam(root, b, Vector3.create(Math.sin(a) * reach / k, (floorY + 0.03 - rt.position.y) / k, Math.cos(a) * reach / k), k, true)
    }
  })
}
