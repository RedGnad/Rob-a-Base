import { engine, Transform, Entity, raycastSystem, RaycastQueryType, ColliderLayer, PlayerIdentityData } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { room } from '../shared/messages'

/*
  The floor under something dropped, measured by the client because only the client can.

  The server puts a dropped pile of coins, or a dropped piece, at the height of the player it fell
  from. A player hit in the middle of a jump or a glide left their coins hanging where they were for
  the whole life of the pile: filmed on 10 Dec 2026, a slam during a double jump left both piles
  1.4 to 2.1 m over the snow, their shadows on the ground far below (founder: "les pieces des fois
  tombent en l'air et restent en suspension"). The server runs with no scene to look at and cannot
  find the floor; every client can, with a ray straight down on the physics layer, the way the jump
  button already knows when the feet touch down (locomotion.ts).

  So every client draws the thing on the floor it measures, and the player it fell from tells the
  server (`reportFloor`), which checks that floor is below and moves the thing onto it, where the
  pickup's same-storey test reads it.
*/

/** The ray starts this far above the published point, so a floor right under the feet is found. */
const RISE_M = 0.5
/** No answer in this long: the published height stands, as it did before. */
const WAIT_MS = 800

type Probe = { done: (floor: number) => void; at: number; y: number }
const probes = new Map<Entity, Probe>()

function finish(probe: Entity, floor: number): void {
  const p = probes.get(probe)
  if (p === undefined) return
  probes.delete(probe)
  raycastSystem.removeRaycasterEntity(probe)
  engine.removeEntity(probe)
  p.done(floor)
}

/** Calls `done` once with the floor's height under (x, z), searched from `y` down. */
export function measureFloor(x: number, y: number, z: number, done: (floor: number) => void): void {
  const probe = engine.addEntity()
  const startY = y + RISE_M
  Transform.create(probe, { position: Vector3.create(x, startY, z) })
  probes.set(probe, { done, at: Date.now(), y })
  raycastSystem.registerGlobalDirectionRaycast({
    entity: probe,
    opts: { queryType: RaycastQueryType.RQT_HIT_FIRST, direction: Vector3.Down(), maxDistance: startY + 2, collisionMask: ColliderLayer.CL_PHYSICS }
  }, (r) => {
    const hit = r.hits[0]
    // Nothing under it at all: the scene's own ground, which is the world's zero.
    const floor = hit === undefined ? 0 : startY - hit.length
    finish(probe, Math.min(y, Math.max(0, floor)))
  })
}

/** Whether `address` is this client's player: the one a dropped thing fell from, or who took it. */
export function isMe(address: string): boolean {
  const me = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address?.toLowerCase()
  return me !== undefined && me !== '' && address.toLowerCase() === me
}

/** Below this, the published height is the floor already and the server is not bothered. */
const REPORT_GAP_M = 0.15

/** The player a thing fell from tells the server where its floor is. */
export function reportFloor(kind: number, x: number, y: number, z: number, floor: number): void {
  if (y - floor < REPORT_GAP_M) return
  void room.send('floorUnder', { kind, x, y, z, floor })
}

export function setupFloorProbes(): void {
  engine.addSystem(() => {
    if (probes.size === 0) return
    const now = Date.now()
    for (const [probe, p] of [...probes]) {
      if (now - p.at > WAIT_MS) finish(probe, p.y)
    }
  })
}
