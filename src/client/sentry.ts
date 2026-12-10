import { engine, Entity, GltfContainer, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { FLOOR_HEIGHT, BASE_SIDE } from '../shared/schemas'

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
type Built = { foot: Entity; head: Entity; yaw: number; ownerId: string; hang: boolean }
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
    engine.removeEntity(b.foot)
    engine.removeEntity(b.head)
    built.delete(root)
    b = undefined
  }
  if (armed && b === undefined) {
    const foot = engine.addEntity()
    Transform.create(foot, { parent: root, rotation: hang ? FLIP : Quaternion.Identity() })
    GltfContainer.create(foot, { src: FOOT, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    const head = engine.addEntity()
    Transform.create(head, { parent: root, position: Vector3.create(0, hang ? -PIVOT_Y : PIVOT_Y, 0), rotation: headRotation(0, hang) })
    GltfContainer.create(head, { src: HEAD, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    built.set(root, { foot, head, yaw: 0, ownerId: ownerId.toLowerCase(), hang })
  } else if (!armed && b !== undefined) {
    engine.removeEntity(b.foot)
    engine.removeEntity(b.head)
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

export function setupSentries(): void {
  let acc = 0
  let people: Array<{ id: string; at: Vector3 }> = []
  engine.addSystem((dt) => {
    if (built.size === 0) return
    const me = Transform.getOrNull(engine.PlayerEntity)
    if (me === null) return
    acc += dt
    if (acc > 0.2) {
      acc = 0
      people = []
      for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData)) {
        const t = Transform.getOrNull(e)
        if (t !== null && id.address) people.push({ id: id.address.toLowerCase(), at: Vector3.create(t.position.x, t.position.y, t.position.z) })
      }
    }
    for (const [root, b] of built) {
      const rt = Transform.getOrNull(root)
      const base = rt?.parent === undefined ? null : Transform.getOrNull(rt.parent)
      if (rt === null || rt === undefined || base === null || base === undefined) continue
      if (Math.hypot(base.position.x - me.position.x, base.position.z - me.position.z) > WATCH_M) continue
      let want = 0
      let nearest = Infinity
      const inverse = Quaternion.create(-base.rotation.x, -base.rotation.y, -base.rotation.z, base.rotation.w)
      for (const p of people) {
        if (p.id === b.ownerId) continue
        if (Math.abs(p.at.x - base.position.x) > BASE_SIDE / 2 || Math.abs(p.at.z - base.position.z) > BASE_SIDE / 2) continue
        // The storey's floor, not the marker: a hung cannon's marker is at the ceiling.
        const floorY = rt.position.y - (b.hang ? FLOOR_HEIGHT : 0)
        if (Math.abs(p.at.y - base.position.y - floorY) > FLOOR_HEIGHT * 0.6) continue
        const local = Vector3.rotate(Vector3.subtract(p.at, base.position), inverse)
        const dx = local.x - rt.position.x, dz = local.z - rt.position.z
        const d = Math.hypot(dx, dz)
        if (d < nearest) { nearest = d; want = Math.atan2(dx, dz) * 180 / Math.PI }
      }
      const gap = ((want - b.yaw + 540) % 360) - 180
      if (Math.abs(gap) < 0.4) continue
      b.yaw += gap * Math.min(1, dt * TURN_SPEED)
      const t = Transform.getMutableOrNull(b.head)
      if (t !== null) t.rotation = headRotation(b.yaw, b.hang)
    }
  })
}
