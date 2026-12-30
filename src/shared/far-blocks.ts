/**
 * How a base is drawn from far away, and what that costs, in one place for the client that
 * draws it and the server that decides how many bases stand on the street.
 *
 * A far base drew four models per storey: shell, glass, accent, climb. The client cannot batch
 * scene models, only meshes joined in the file draw as one (Decentraland's optimize-scene guide,
 * "Repeated Models"), so `tools/model/build-far-blocks.py` joins the storey models into blocks of
 * 2, 4 and 8 storeys. A height splits into those blocks from the ground up, largest first; what
 * is left over (one storey at most) is drawn alone.
 *
 * A far base also wears a lighter accent and climb (the far variant of `build-storey.js`): the
 * same boxes at the same size under the same pictures, without the cuts of 1 to 5 cm. Those two
 * exist alone as well (`-x1`), so the storey left over wears them too.
 *
 * Pure, no engine import: the tests load it as it is.
 */

/** The block heights that exist as files, largest first. */
export const FAR_BLOCK_SIZES: readonly number[] = [8, 4, 2]

export type FarBlock = { start: number; size: number }

/** `count` storeys as blocks from the ground up. A size of 1 is a storey left to its own model. */
export function farBlocks(count: number): FarBlock[] {
  const out: FarBlock[] = []
  let start = 0
  let left = Math.max(0, Math.floor(count))
  for (const size of FAR_BLOCK_SIZES) {
    while (left >= size) { out.push({ start, size }); start += size; left -= size }
  }
  for (; left > 0; left--) out.push({ start: start++, size: 1 })
  return out
}

/**
 * The parts of a far base of `floors` storeys. Shell, glass and accent rise on every storey;
 * the climbs stop one storey short, nothing rises off the roof.
 */
export function farPlan(floors: number): { structure: FarBlock[]; climbs: FarBlock[] } {
  return { structure: farBlocks(floors), climbs: farBlocks(floors - 1) }
}

/** Draw calls of the storeys of a far base: three per structure part, one per climb part. */
export function farStoreyDraws(floors: number): number {
  const plan = farPlan(floors)
  return 3 * plan.structure.length + plan.climbs.length
}

/** Draw calls of the same storeys drawn one by one, as a near base does and a far one did. */
export function singleStoreyDraws(floors: number): number {
  return 4 * Math.max(0, Math.floor(floors))
}

/** Plinth and lift: what a far base draws whatever its height (measured 5 Sep 2026). */
export const FAR_BASE_FIXED_DRAWS = 2

/**
 * The sign on the facade: its plate, one model per letter, the prestige star and its digits.
 * The server's estimate of what the client counts with `glyphCount3D`; a letter the sign's
 * typeface lacks is counted here and not drawn there, which errs on the safe side.
 */
export function signDraws(ownerName: string, rebirths: number): number {
  if (ownerName === '') return 0
  const letters = ownerName.slice(0, 14).replace(/ /g, '').length
  return 1 + letters + (rebirths > 0 ? 1 + String(rebirths + 1).length : 0)
}

/*
  A super base's light (src/client/super-base.ts), all primitives, each its own draw. It comes in
  two parts, and neither depends on how much of the base itself is drawn:

  - its frame, the four crystals, the four pillars and the rune circle, always there and billed by
    the server with the base (`SUPER_FAR_DRAWS`);
  - its rings, its shards and its lightning, billed by each client apart from the base's detail
    (`superLightDraws`) and within an allowance of its own (`LIGHT_DRAWS`), nearest first.

  The second part came with the base's full detail until 30 Dec 2026, so it existed only within six
  metres of the walls, and the rings already stand 4.8 m outside them: one had to be under the light
  to see it. The founder, on a computer, beside the super bases of two other players: « j'etait sur
  ordinateur et juste a coté des bases et pourtant j'ai rien vu des effets ».

  The pillars are planes since 23 Dec 2026 (they were cylinders, 200 triangles each).
  The triangles are an upper bound: a box is counted at 12, a plane at 4.
*/
export const SUPER_FAR_DRAWS = 9
/*
  The golden rings of a super base (founder, 25 Dec 2026, on his own base at prestige 13).

  A base of one floor wears two rings 1.34 m apart, tilted against each other, so they cross:
  the look he validated on 23 Dec. From two floors up there was one ring over the roof and one
  round every second floor, eight metres apart, so none crossed any more (« les deux cercles
  lumineux ne se croisent plus c'est dommage »), and on an even number of floors the lowest sat
  at two metres and its tilt took it into the ground (« il a pas a etre DANS le sol »). He kept
  the ring near the ground and asked for crossed rings, without counting them (« ca sert a rien
  d'etre econome sur les anneaux c'est un bel element »).

  So: the crossed pair follows the roof at every height, a crossed pair turns round every second
  floor under it, and from two floors up one ring turns near the ground, its lowest point half a
  metre over it.
*/
/** A ring's radius: outside the corner towers, which reach 10.72 m from the axis. */
export const RING_RADIUS = 11.8
/** The two looks of a ring: tilt and roll in degrees, and the seconds of a quarter turn (its sign is the direction). */
export const RING_LOOKS: ReadonlyArray<readonly [number, number, number]> = [[-12, 8, -5], [9, -6, 7]]
/** The air under the ring that turns near the ground, at its lowest point. */
export const RING_GROUND_CLEAR = 0.5
const RING_PAIR_GAP = 1.34

/** How far a ring of this look dips under its centre, and rises over it. */
export function ringDip(look: number): number {
  const rad = Math.PI / 180
  const up = Math.cos(RING_LOOKS[look][0] * rad) * Math.cos(RING_LOOKS[look][1] * rad)
  return RING_RADIUS * Math.sqrt(1 - up * up)
}

/** Where a super base's rings turn, from the roof down, each with its look. */
export function ringPlan(floors: number, floorHeight: number): Array<{ y: number; look: number }> {
  const roof = floors * floorHeight + 0.64
  const out = [{ y: roof + 2.2, look: 0 }, { y: roof + 2.2 - RING_PAIR_GAP, look: 1 }]
  for (let k = floors - 1; k >= 2; k -= 2) {
    const y = k * floorHeight - 2
    out.push({ y: y + RING_PAIR_GAP / 2, look: 0 }, { y: y - RING_PAIR_GAP / 2, look: 1 })
  }
  if (floors >= 2) out.push({ y: RING_GROUND_CLEAR + ringDip(1), look: 1 })
  return out
}

/**
 * The shards that fly round a super base, on two rings turning against each other: [first, second].
 * One floor keeps the seven of the validated look on the first ring; each floor after it adds one a ring
 * (shared/super-shards.ts, the founder's lightning between neighbouring crystals, 25 Dec 2026).
 */
export function shardCounts(floors: number): [number, number] {
  const more = Math.max(0, floors - 1)
  return [7 + more, 5 + more]
}

/** A super base's light beyond its frame: the rings, the shards, two planes of lightning over the roof and two between the shards (drawn a few frames at a time, counted as if always). */
export function superLightDraws(floors: number): number {
  const [first, second] = shardCounts(floors)
  return ringPlan(floors, 1).length + first + second + 4
}
export const SUPER_FAR_TRIANGLES = 100
/** The triangles of the same part of the light: its shards and its planes. */
export function superLightTriangles(floors: number): number {
  const [first, second] = shardCounts(floors)
  const shards = first + second
  return 12 * shards + 4 * (superLightDraws(floors) - shards)
}
export type SuperLight = { id: number; rank: number; draws: number; tris: number }
/*
  What the lights of all the super bases may draw together, on a phone and on a computer.

  An allowance of their own, and not what the bases leave under `DRAW_BUDGET`: bought out of the
  same purse, the light of the far super bases went out each time a phone player leaned on a wall and
  that base came in full, on a street of a dozen super bases (30 Dec 2026, the client's own code run
  on such a street). A choice, not a measure: five super bases of four floors on a phone, seventeen
  on a computer, on a day when the street held three.
*/
export const LIGHT_DRAWS = 160
export const DESKTOP_LIGHT_DRAWS = 460
/**
 * The super bases that show the whole of their light: nearest first, for as long as `allowance` draw
 * calls follow. A rank below zero (the player's own base, and those within reach) is served whatever
 * is left. One that does not fit does not stop the next.
 */
export function wholeLights(lights: readonly SuperLight[], allowance: number): SuperLight[] {
  const shown: SuperLight[] = []
  let draws = 0
  for (const light of [...lights].sort((a, b) => a.rank - b.rank)) {
    if (light.rank >= 0 && draws + light.draws > allowance) continue
    draws += light.draws
    shown.push(light)
  }
  return shown
}
/** The runes cut in a super base's towers, which come with its full detail: eight runes a floor, four boxes each, the hidden face left out. */
export function superRuneTriangles(floors: number): number {
  return 8 * 4 * 10 * floors
}

/** Everything the street bills a base: one call per part, per piece on its shelves, per sign model, and the frame of a super base's light. */
export function farBaseDraws(floors: number, pieces: number, sign: number, superBase = false): number {
  return FAR_BASE_FIXED_DRAWS + farStoreyDraws(floors) + pieces + sign + (superBase ? SUPER_FAR_DRAWS : 0)
}

/*
  The street's budget, in draw calls, counted as if the whole field were on screen at once.

  `DRAW_BUDGET` is the founder's choice of 19 Nov 2026 (see `src/client/plots.ts`); the phone
  warns at 1,000 draw calls IN THE FRAME and refuses at 2,000, and a normal view shows about
  56 % of the field. `DECOR_DRAWS` is the plaza, belt and convoys, measured at 126 on 5 Sep.

  `NEAR_RESERVE_DRAWS` is what the street leaves for the full detail of the bases nearest the
  player. Until 18 Dec 2026 the server counted "objects" (2 per base, 3 per storey, 279 in
  all) and never the pieces or the sign; on the live street of that day (12 bases, about 85
  storeys, 238 pieces) that rule let through about 710 far draw calls, so about 260 were left
  for detail. The reserve keeps that margin; the storeys' share is an estimate from the old
  budget being full, the server's census line now logs the real total at each start.
*/
export const DRAW_BUDGET = 1100
export const DECOR_DRAWS = 130
export const NEAR_RESERVE_DRAWS = 260
/** What every base on the street may draw together when all of them are far. */
export const STREET_FAR_DRAWS = DRAW_BUDGET - DECOR_DRAWS - NEAR_RESERVE_DRAWS

/*
  TRIANGLES, the limit the street reaches first since 17 Dec 2026.

  The phone warns at 1,000,000 triangles in the scene and refuses to load it at 1,200,000
  (Decentraland's optimize-scene guide, "Mobile Scene Limits"). The detail pass of 17 Dec took a
  storey from 612 triangles to 2,912, and a street the draw budget alone would accept can now
  pass a million. Joining storeys into blocks removes draw calls, not triangles, so a far base
  wears the far variant of the accent and the climb: 1,082 triangles a storey. The full detail
  is bought for the nearest bases, against `TRIANGLE_BUDGET`, by the client.

  Measured in the Explorer on 18 Dec (`get_scene_content_stats`): 336,537 triangles for the
  plaza with one single-storey base; 1.0 to 1.25 million with seventeen test bases of one to
  twelve storeys. The model counts are read from the files and checked by the tests.
*/
/** One storey in full: shell 96, glass 60, accent 1,882, climb 874. */
export const STOREY_TRIANGLES = 2912
/** One storey far away: shell 96, glass 60, far accent 866, far climb 60. */
export const FAR_STOREY_TRIANGLES = 1082
/** What the ground storey's shell adds to an upper one's (260 against 96). */
export const GROUND_EXTRA_TRIANGLES = 164
/** A piece's bare model, by rarity (Common to Eclipse). */
export const PIECE_TRIANGLES: readonly number[] = [660, 662, 1044, 960, 1176, 680, 1224, 1288]

/** What a far base holds in triangles: its storeys and the bare models on its shelves. */
export function farBaseTriangles(floors: number, rarities: readonly number[]): number {
  let n = Math.max(1, Math.floor(floors)) * FAR_STOREY_TRIANGLES + GROUND_EXTRA_TRIANGLES
  for (const r of rarities) n += PIECE_TRIANGLES[r] ?? PIECE_TRIANGLES[PIECE_TRIANGLES.length - 1]
  return n
}

/*
  What a base adds when it is drawn in full, read from the files and checked by the tests: the
  cut storeys, a turret on each armed storey (foot 1,948 and head 2,972), a pad under each piece,
  a painted pool under each lit one, a podium of 384 triangles a step, the lift's light of 120 a
  storey, and the gate (portcullis 264, shield and its glass 40).
*/
export const SENTRY_TRIANGLES = 4920
export const PAD_TRIANGLES = 160
export const POOL_TRIANGLES = 48
export const PODIUM_STEP_TRIANGLES = 384
export const LIFT_STOREY_TRIANGLES = 120
export const GATE_TRIANGLES = 304

/** The triangles a base adds to its far drawing when it is shown in full. */
export function nearExtraTriangles(floors: number, armedFloors: number, pieces: number, lit: number, podiumSteps: number): number {
  const n = Math.max(1, Math.floor(floors))
  return n * (STOREY_TRIANGLES - FAR_STOREY_TRIANGLES + LIFT_STOREY_TRIANGLES) + armedFloors * SENTRY_TRIANGLES
    + pieces * PAD_TRIANGLES + lit * POOL_TRIANGLES + podiumSteps * PODIUM_STEP_TRIANGLES + GATE_TRIANGLES
}

export const TRIANGLE_WARNING = 1_000_000
/** What the client lets the scene hold on a phone: the phone's warning less five per cent, for what this count does not see. */
export const TRIANGLE_BUDGET = 950_000
/*
  On a computer the Explorer's own figure for this scene is 1,440,000 triangles (10,000 a parcel,
  144 parcels, read in `get_scene_content_stats`), and it only advises. The phone's 950,000 was
  applied to every client for three hours on 18 Dec 2026 and starved the nearest base: the
  street held 461,850 far triangles (census of 03:06 UTC, 21 bases), the founder's own base took
  its share, and a twelve storey tower armed on every storey stayed in its far drawing until
  he stood against its wall ("je suis pres et la base s'affiche mal et un pas plus tard y'a tout").
*/
export const DESKTOP_TRIANGLE_BUDGET = 1_300_000
/** The plaza, belt, ramparts and trees, measured 18 Dec 2026 with one small base standing. */
export const DECOR_TRIANGLES = 336_537
/**
 * What the street leaves for the bases shown in full. A choice, not a measure: about four bases
 * of seven storeys, three turrets and twenty pieces on two-step podiums (some 50,000 each), or
 * one full tower, armed on every storey, of pieces on the tallest podium (211,000).
 */
export const NEAR_RESERVE_TRIANGLES = 200_000
/** What every base on the street may hold together, rounded down to the thousand. */
export const STREET_FAR_TRIANGLES = Math.floor((TRIANGLE_WARNING - DECOR_TRIANGLES - NEAR_RESERVE_TRIANGLES) / 1000) * 1000

/**
 * How far a point stands from the walls of a square base, 0 inside it. `dx, dz` from the base's
 * centre, `side` its width. Bases are square to the axes: `baseFacing` only turns them by half turns.
 */
export function wallDistance(dx: number, dz: number, side: number): number {
  return Math.hypot(Math.max(0, Math.abs(dx) - side / 2), Math.max(0, Math.abs(dz) - side / 2))
}
