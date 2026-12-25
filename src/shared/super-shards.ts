/*
  THE SHARDS THAT FLY ROUND A SUPER BASE, AND THE LIGHTNING BETWEEN THEM (founder, 25 Dec 2026).

  He asked for the lightning of the roof « un peu partout sur la base et pas seulement au cristaux
  des derniers etages », between the flying crystals. Two pictures later the rule is his:
  - « un eclair se manifeste par des differences de potentiel souvent lié a la distance donc
    c'est entre des cristaux voisins »: a bolt goes from a crystal to the crystal nearest to it,
    never across the base;
  - « je veux qu'il puisse y avoir de plus long eclairs, juste qu'il soient toujours entre
    cristaux le plus proche »: no length limit, the nearest one is the rule;
  - « ces eclairs doivent avoir leur propore timing et pas etre copié des gors eclairs du haut »:
    one short snap and a rest of their own (client/super-base.ts).

  Seven shards on one ring were 8 to 10 m from their nearest neighbour whatever the moment, so
  every bolt was a long one. A second ring turns against the first: the distances now change all
  the time, a bolt is short when two shards pass each other and longer when they are apart. One
  shard more a ring for each floor after the first, so a tall base carries them all the way up.

  Pure arithmetic, no engine and no import: the node tests load it as it is. How many shards a
  base has is the draw budget's business (far-blocks.ts, `shardCounts`), handed in by the caller
  with the radius of the rings of light.
*/
export type P3 = { x: number; y: number; z: number }
export type Q4 = { x: number; y: number; z: number; w: number }

/** Degrees a second, round the base's axis: the first ring as it always turned, the second against it and slower, so the two never mirror each other. */
export const SHARD_SPEEDS: readonly [number, number] = [9, -7]
/** No shard flies lower than this: above head height. */
const SHARD_FLOOR_Y = 4.2
/** A bolt under the roof stays this far from the axis: the corner towers reach 10.72 m at the corner itself. */
export const TOWER_REACH = 10.9

/**
 * Where each ring's shards sit in the ring's own frame, before it turns: [first ring, second ring].
 * The first ring at one floor is the seven of the validated look, place for place.
 */
export function shardRest(floors: number, floorHeight: number, counts: readonly [number, number], ringRadius: number): [P3[], P3[]] {
  const roof = floors * floorHeight + 0.64
  const span = Math.max(1, roof - 0.7)
  const [na, nb] = counts
  const first: P3[] = []
  for (let k = 0; k < na; k++) {
    const a = (2 * Math.PI * k) / na + 0.4
    // Outside the corner towers, like the rings of light.
    const r = ringRadius - 0.2 + 0.4 * Math.sin(k * 2.1)
    first.push({ x: r * Math.cos(a), y: SHARD_FLOOR_Y + ((k * 0.37) % 1) * span, z: r * Math.sin(a) })
  }
  const second: P3[] = []
  for (let k = 0; k < nb; k++) {
    const a = -(2 * Math.PI * k) / nb + 1.9
    // Further out than the first ring's widest shard, so two that pass each other never touch.
    const r = ringRadius + 0.75 + 0.25 * Math.sin(k * 1.3 + 1)
    second.push({ x: r * Math.cos(a), y: SHARD_FLOOR_Y + ((k * 0.37 + 0.19) % 1) * span, z: r * Math.sin(a) })
  }
  return [first, second]
}

/** The turn of a ring `degrees` round the base's axis, as the renderer applies it. */
export function yaw(degrees: number): Q4 {
  const half = (degrees * Math.PI) / 360
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }
}

/** Every shard where it is with the rings turned by these angles: the first ring's, then the second's. */
export function shardsAt(rest: readonly [readonly P3[], readonly P3[]], degrees: readonly [number, number]): P3[] {
  const out: P3[] = []
  for (let ring = 0; ring < 2; ring++) {
    const rad = (degrees[ring] * Math.PI) / 180
    const c = Math.cos(rad), s = Math.sin(rad)
    // What `yaw` does to a point: q v q*, written out.
    for (const p of rest[ring]) out.push({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c })
  }
  return out
}

const gap = (a: P3, b: P3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** How near the base's axis the straight line from a to b comes, seen from above. */
export function axisClearance(a: P3, b: P3): number {
  const dx = b.x - a.x, dz = b.z - a.z
  const l2 = dx * dx + dz * dz
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / l2))
  return Math.hypot(a.x + t * dx, a.z + t * dz)
}

/**
 * The crystal nearest to shard `from`: another shard (its index), or one of the big crystals
 * over the corners (`-1 - corner`), which only a shard flying above the roof can reach.
 */
export function nearestCrystal(from: number, shards: readonly P3[], corners: readonly P3[], roof: number): number {
  let best = Infinity, chosen = from
  for (let i = 0; i < shards.length; i++) {
    if (i === from) continue
    const d = gap(shards[from], shards[i])
    if (d < best) { best = d; chosen = i }
  }
  if (shards[from].y >= roof) {
    for (let c = 0; c < corners.length; c++) {
      const d = gap(shards[from], corners[c])
      if (d < best) { best = d; chosen = -1 - c }
    }
  }
  return chosen
}

/**
 * A bolt for this moment: from the shard `pick` names to the crystal nearest to it, or null when
 * that line would cut through a corner tower (it waits for a moment when it does not).
 */
export function strike(pick: number, shards: readonly P3[], corners: readonly P3[], roof: number): { from: number; to: number } | null {
  if (shards.length < 2) return null
  const to = nearestCrystal(pick, shards, corners, roof)
  if (to === pick) return null
  const a = shards[pick], b = to < 0 ? corners[-1 - to] : shards[to]
  if (Math.min(a.y, b.y) < roof && axisClearance(a, b) < TOWER_REACH) return null
  return { from: pick, to }
}

/** Where a bolt from a to b stands: its middle, its length, and the turn that lays a plane's width along it. */
export function aim(a: P3, b: P3): { mid: P3; length: number; rotation: Q4 } {
  const length = gap(a, b)
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
  if (length < 1e-6) return { mid, length: 0, rotation: { x: 0, y: 0, z: 0, w: 1 } }
  const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length, z: (b.z - a.z) / length }
  // The shortest turn from the x axis to d: round x cross d, by the angle between them.
  if (d.x > 0.99999) return { mid, length, rotation: { x: 0, y: 0, z: 0, w: 1 } }
  if (d.x < -0.99999) return { mid, length, rotation: { x: 0, y: 1, z: 0, w: 0 } }
  const n = Math.hypot(d.z, d.y)
  const half = Math.acos(d.x) / 2
  const s = Math.sin(half)
  return { mid, length, rotation: { x: 0, y: (-d.z / n) * s, z: (d.y / n) * s, w: Math.cos(half) } }
}
