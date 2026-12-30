import { engine, Entity, Transform, MeshRenderer, Material, Tween, PBMaterial_PbrMaterial, GltfContainer, EasingFunction, Billboard, BillboardMode } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { FLOOR_HEIGHT } from '../shared/schemas'
import { RING_RADIUS, RING_LOOKS, ringPlan, shardCounts } from '../shared/far-blocks'
import { shardRest, shardsAt, strike, aim, yaw, SHARD_SPEEDS, P3 } from '../shared/super-shards'
import { mutation } from '../shared/loot-table'
import { puff } from './impact'

/*
  What a super base wears beyond its walls (founder, 23 Dec 2026, image validated: « oui je
  valide ce look », then the ring of light over the pillars taken away: « sauf le cercel en haut
  des rayons qui a l'air de les rendre plus petit »).

  - A crystal floating over each corner tower, turning slowly.
  - From each crystal a pillar of light rising into the sky, narrowing as it climbs: a picture
    on a plane that turns to whoever looks, with a bright core and soft edges (23 Dec 2026, « En
    ameliorant un peu les collones de lumiere et les anneaux on sera parfait »). It was a
    cylinder of one flat tone, hard at its edges and at its top.
  - Golden rings round the floors: a crossed pair over the roof, a crossed pair round every
    second floor under it and one ring near the ground, so the floors in the middle of a tall
    super base carry light too (founder, 23 Dec 2026: « ceux qui seront en bas et au millieu
    setont juste avec les mems briques »; the plan and his words of 25 Dec are in
    shared/far-blocks.ts, `ringPlan`). They turn outside the corner towers: at 10.4 m the ring
    cut through them as soon as a base had two floors (« il rentre dans la base la non ? »).
  - Shards above head height, on two rings that turn against each other, and now and then a
    small bolt from one of them to the crystal nearest to it (founder, 25 Dec 2026; the rule and
    his words are in shared/super-shards.ts).
  - A rune circle on the ground round the plinth, with a kerb of light.

  - Lightning between two neighbouring crystals, now and then (founder, 23 Dec 2026, on a close
    clip of the look above with that one addition: « je valide cet effet electrique »; the same
    day, of larger effects shown before it: « il vaut mieux des petits effets bien fait que des
    gros trucs grossiers »).

  All in the base's light: arcane violet, or a skinned base's own colour made light, so a Gold or
  a Cursed super base stays one thing and not two (« ca doit rester beau et coherent meme avec
  les skins »). Built from primitives and one texture: `GltfNodeModifiers` has never been
  confirmed on the phone (see `modelesDe` in toy.ts), and these shapes need no file per colour.
  No particle emitter: the phone refuses a scene past ten and vfx.ts already holds seven.

  The whole of it shows from any distance, on every super base (founder, 30 Dec 2026, who stood
  beside two of them and saw no ring, no shard and no lightning: they came only within six metres
  of the walls). On a street that cannot afford it all, the farthest keep the frame alone: pillars,
  crystals and runes (`superLightDraws` in shared/far-blocks.ts says what the rest costs).
*/
const ARCANE = '#8c38ff'
const RUNES = 'assets/textures/super-runes.png'
const ORBIT = 'assets/textures/super-orbit.png'
const BEAM = 'assets/textures/super-beam.png'
/** A pillar's plane, in metres across: the picture's core is a sixth of it. */
const BEAM_WIDTH = 3
/** The picture upright on both faces of its plane: its first row in the sky. */
const UPRIGHT = [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0]
/** The rings' gold; a skinned base's rings take its light, like every other light of it (as rendered with the skins). */
const GOLD = '#ffb347'
/** The pillars reach at least this high, and always this far above the roof. */
const SKY_Y = 46
const SKY_OVER_ROOF = 26
const CORNER = 7.1
/*
  The corner towers reach 7.58 m from the axis on both sides, 10.72 m at the corner itself. A ring
  tilted by 12 degrees comes 2 % nearer the axis where it dips, so `RING_RADIUS` leaves 0.8 m of air.
*/

/*
  The lightning. One plane and its twin at a right angle, so it shows from the street and from
  under it, stretched from one crystal to the next; the picture holds four shapes, one per row
  (tools/model/build-super-runes.py). A strike is the clip's own: a shape for a tenth of a
  second, nothing for a twentieth, another shape for a sixteenth, then rest, and one time in
  four a second strike on another side a third of a second later. Each client draws its own:
  nothing is played on it, so nothing has to agree.
*/
const BOLT = 'assets/textures/super-bolt.png'
const BOLT_SHAPES = 4
const BOLT_FIRST_MS = 100
const BOLT_GAP_MS = 50
const BOLT_SECOND_MS = 60
const BOLT_REST_MS: readonly [number, number] = [1500, 3500]
const BOLT_ECHO_MS = 300
const BOLT_ECHO_CHANCE = 0.25
type BoltRig = { pivot: Entity; planes: Entity[]; y: number; side: number; step: number; at: number; echo: boolean }
const boltRigs: BoltRig[] = []

/** Row `shape` of the picture on both faces of a plane, drawn either way round: all of its width, or the part from `from` to `to`. */
function boltUvs(shape: number, mirrored: boolean, from = 0, to = 1): number[] {
  const bleed = 1.5 / 1024
  const v1 = 1 - shape / BOLT_SHAPES - bleed
  const v0 = 1 - (shape + 1) / BOLT_SHAPES + bleed
  const [u0, u1] = mirrored ? [to, from] : [from, to]
  const face = [u0, v0, u0, v1, u1, v1, u1, v0]
  return [...face, ...face]
}

/** The colour of a bolt: the base's light pulled halfway to white, as lightning is. */
function boltLight(hex: string): Color3 {
  const c = Color3.fromHexString(hex)
  return Color3.create((c.r + 1) / 2, (c.g + 1) / 2, (c.b + 1) / 2)
}

/** The lightning's two planes under a pivot, one and its twin at a right angle, lying along the pivot's x. */
function boltPlanes(pivot: Entity, hex: string, scale: Vector3): Entity[] {
  const light = boltLight(hex)
  return [0, 90].map((pitch) => {
    const plane = engine.addEntity()
    Transform.create(plane, { parent: pivot, rotation: Quaternion.fromEulerDegrees(pitch, 0, 0), scale })
    MeshRenderer.setPlane(plane, boltUvs(0, false))
    Material.setPbrMaterial(plane, {
      texture: Material.Texture.Common({ src: BOLT }),
      emissiveTexture: Material.Texture.Common({ src: BOLT }),
      albedoColor: Color4.create(light.r, light.g, light.b, 1),
      emissiveColor: light,
      emissiveIntensity: 3,
      metallic: 0, roughness: 1, specularIntensity: 0,
      transparencyMode: 2, castShadows: false
    })
    return plane
  })
}

function boltRig(holder: Entity, y: number, hex: string): void {
  const pivot = engine.addEntity()
  Transform.create(pivot, { parent: holder, position: Vector3.create(0, y, 0), scale: Vector3.Zero() })
  const planes = boltPlanes(pivot, hex, Vector3.create(2 * CORNER, (2 * CORNER) / BOLT_SHAPES, 1))
  const rest = BOLT_REST_MS[0] + Math.random() * (BOLT_REST_MS[1] - BOLT_REST_MS[0])
  boltRigs.push({ pivot, planes, y, side: 0, step: 0, at: Date.now() + rest, echo: false })
}

function showBolt(rig: BoltRig): void {
  const shape = Math.floor(Math.random() * BOLT_SHAPES)
  const uvs = boltUvs(shape, Math.random() < 0.5)
  for (const plane of rig.planes) MeshRenderer.setPlane(plane, uvs)
  const t = Transform.getMutable(rig.pivot)
  // Sides 0 and 2 run along x, 1 and 3 along z.
  const along = rig.side % 2 === 0
  const out = rig.side < 2 ? -CORNER : CORNER
  t.position = along ? Vector3.create(0, rig.y, out) : Vector3.create(out, rig.y, 0)
  t.rotation = Quaternion.fromEulerDegrees(0, along ? 0 : 90, 0)
  t.scale = Vector3.One()
}

function boltSystem(): void {
  if (boltRigs.length === 0) return
  const now = Date.now()
  for (let i = boltRigs.length - 1; i >= 0; i--) {
    const rig = boltRigs[i]
    if (!Transform.has(rig.pivot)) { boltRigs.splice(i, 1); continue }
    if (now < rig.at) continue
    if (rig.step === 0) {
      // A new strike: on another side than the last.
      rig.side = (rig.side + 1 + Math.floor(Math.random() * 3)) % 4
      showBolt(rig); rig.step = 1; rig.at = now + BOLT_FIRST_MS
    } else if (rig.step === 1) {
      Transform.getMutable(rig.pivot).scale = Vector3.Zero(); rig.step = 2; rig.at = now + BOLT_GAP_MS
    } else if (rig.step === 2) {
      showBolt(rig); rig.step = 3; rig.at = now + BOLT_SECOND_MS
    } else {
      Transform.getMutable(rig.pivot).scale = Vector3.Zero(); rig.step = 0
      const echo = !rig.echo && Math.random() < BOLT_ECHO_CHANCE
      rig.echo = echo
      rig.at = now + (echo ? BOLT_ECHO_MS : BOLT_REST_MS[0] + Math.random() * (BOLT_REST_MS[1] - BOLT_REST_MS[0]))
    }
  }
}
engine.addSystem(boltSystem)

/*
  THE SHARDS AND THEIR OWN LIGHTNING (founder, 25 Dec 2026; the rule is in shared/super-shards.ts).

  Two rings of shards turn against each other. They are turned here, each tick, from the clock,
  and not by a tween: a bolt has to land on two crystals, so this code must know where every
  shard is, and a tween's angle belongs to the renderer. The clock is the wall clock, so a light
  rebuilt (a floor bought, a skin chosen) finds its shards where they were.

  A bolt goes from one shard to the crystal nearest to it at that moment, a shard of either ring
  or one of the four big crystals, and follows them while it shows. Its timing is its own: a
  rest drawn between two and four seconds for the twelve shards of one floor, shorter as the
  shards grow in number so each height of a tall base keeps its share. The strike itself was one
  snap of 60 to 120 ms and nobody saw it (founder, on the build, 25 Dec 2026: « les eclairs sont
  trop brefs je les vois meme pas, peut-etre mettre le double comme les gros ? Ou les faire plus
  gros ? »): it is now two flashes, another shape on the second, each longer than the roof's, and
  the bolt is half as thick again. The picture is the roof's, cut to the bolt's length: a short
  bolt shows a short piece of it, not the whole picture squeezed.
*/
const ARC_FIRST_MS = 130
const ARC_GAP_MS = 45
const ARC_SECOND_MS: readonly [number, number] = [130, 190]
const ARC_REST_MS: readonly [number, number] = [2000, 4000]
const ARC_REST_SHARDS = 12
/** The picture's whole width shows on a bolt this long, in metres. */
const ARC_PICTURE_M = 9
type ShardRig = {
  rings: [Entity, Entity]; rest: [P3[], P3[]]; corners: P3[]; roof: number
  pivot: Entity; planes: Entity[]; from: number; to: number; at: number
  /** 0 resting, 1 the first flash, 2 the dark between the two, 3 the second flash. */
  step: number
}
const shardRigs: ShardRig[] = []

function ringTurns(now: number): [number, number] {
  const s = now / 1000
  return [(SHARD_SPEEDS[0] * s) % 360, (SHARD_SPEEDS[1] * s) % 360]
}

function shardRig(holder: Entity, floors: number, crystalY: number, hex: string): void {
  const roof = floors * FLOOR_HEIGHT + 0.64
  const rest = shardRest(floors, FLOOR_HEIGHT, shardCounts(floors), RING_RADIUS)
  const turns = ringTurns(Date.now())
  const rings = [0, 1].map((r) => {
    const ring = engine.addEntity()
    const q = yaw(turns[r])
    Transform.create(ring, { parent: holder, rotation: Quaternion.create(q.x, q.y, q.z, q.w) })
    for (const p of rest[r]) crystal(ring, Vector3.create(p.x, p.y, p.z), 0.3, 1.2, hex, 0)
    return ring
  }) as [Entity, Entity]
  const corners: P3[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) corners.push({ x: sx * CORNER, y: crystalY, z: sz * CORNER })
  const pivot = engine.addEntity()
  Transform.create(pivot, { parent: holder, scale: Vector3.Zero() })
  const planes = boltPlanes(pivot, hex, Vector3.One())
  shardRigs.push({ rings, rest, corners, roof, pivot, planes, from: 0, to: 0, step: 0, at: Date.now() + arcRest(rest) })
}

function arcRest(rest: [P3[], P3[]]): number {
  const share = ARC_REST_SHARDS / (rest[0].length + rest[1].length)
  return (ARC_REST_MS[0] + Math.random() * (ARC_REST_MS[1] - ARC_REST_MS[0])) * share
}

/** Lay the bolt between its two crystals, where they are now. Its length is returned. */
function layArc(rig: ShardRig, shards: P3[]): number {
  const a = shards[rig.from], b = rig.to < 0 ? rig.corners[-1 - rig.to] : shards[rig.to]
  const { mid, length, rotation } = aim(a, b)
  const t = Transform.getMutable(rig.pivot)
  t.position = Vector3.create(mid.x, mid.y, mid.z)
  t.rotation = Quaternion.create(rotation.x, rotation.y, rotation.z, rotation.w)
  // As thick as the picture's grain asks at this length, within what stays a small bolt.
  const thick = Math.max(0.9, Math.min(2.4, length / 2.4))
  t.scale = Vector3.create(length, thick, thick)
  return length
}

/** Another piece of the picture on the bolt, as long as the bolt asks. */
function drawArc(rig: ShardRig, length: number): void {
  const part = Math.max(0.25, Math.min(1, length / ARC_PICTURE_M))
  const start = Math.random() * (1 - part)
  const uvs = boltUvs(Math.floor(Math.random() * BOLT_SHAPES), Math.random() < 0.5, start, start + part)
  for (const plane of rig.planes) MeshRenderer.setPlane(plane, uvs)
}

function shardSystem(): void {
  if (shardRigs.length === 0) return
  const now = Date.now()
  const turns = ringTurns(now)
  const turned = [yaw(turns[0]), yaw(turns[1])]
  for (let i = shardRigs.length - 1; i >= 0; i--) {
    const rig = shardRigs[i]
    if (!Transform.has(rig.rings[0]) || !Transform.has(rig.rings[1]) || !Transform.has(rig.pivot)) { shardRigs.splice(i, 1); continue }
    for (let r = 0; r < 2; r++) Transform.getMutable(rig.rings[r]).rotation = Quaternion.create(turned[r].x, turned[r].y, turned[r].z, turned[r].w)
    if (rig.step === 1 || rig.step === 3) {
      // Showing: the bolt follows its two crystals until this flash is over.
      if (now < rig.at) { layArc(rig, shardsAt(rig.rest, turns)); continue }
      Transform.getMutable(rig.pivot).scale = Vector3.Zero()
      if (rig.step === 1) { rig.step = 2; rig.at = now + ARC_GAP_MS } else { rig.step = 0; rig.at = now + arcRest(rig.rest) }
      continue
    }
    if (now < rig.at) continue
    const shards = shardsAt(rig.rest, turns)
    if (rig.step === 2) {
      // The second flash: the same two crystals, another shape.
      drawArc(rig, layArc(rig, shards))
      rig.step = 3
      rig.at = now + ARC_SECOND_MS[0] + Math.random() * (ARC_SECOND_MS[1] - ARC_SECOND_MS[0])
      continue
    }
    const s = strike(Math.floor(Math.random() * shards.length), shards, rig.corners, rig.roof)
    // That shard's nearest crystal is behind a corner tower just now: another shard, a moment later.
    if (s === null) { rig.at = now + 150; continue }
    rig.from = s.from; rig.to = s.to
    drawArc(rig, layArc(rig, shards))
    rig.step = 1
    rig.at = now + ARC_FIRST_MS
  }
}
engine.addSystem(shardSystem)

/** A skin's colour as light: same hue, brightened so a dark skin still glows (as in the validated renders). */
export function superLight(skin: number): string {
  if (skin <= 0) return ARCANE
  const hex = mutation(skin).color
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const s = max === 0 ? 0 : Math.min(0.97, (max - min) / max)
  const v = Math.max(max, 0.95)
  const d = max - min
  let h = 0
  if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + 360) % 360
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (k: number) => Math.round((k + m) * 255).toString(16).padStart(2, '0')
  return `#${to(rr)}${to(gg)}${to(bb)}`
}

function lit(hex: string, glow: number, alpha = 1): PBMaterial_PbrMaterial {
  return {
    // A dark albedo under a bright emissive: the glow has room to show (the rendering doc's advice, see toy.ts `plastic`).
    albedoColor: Color4.create(0.12, 0.08, 0.2, alpha),
    emissiveColor: Color3.fromHexString(hex),
    emissiveIntensity: glow,
    metallic: 0, roughness: 0.4, specularIntensity: 0.3,
    transparencyMode: alpha < 1 ? 2 : 0,
    castShadows: false
  }
}

/** A crystal: a cube stood on its corner and drawn out, under a holder that turns it. */
function crystal(parent: Entity, at: Vector3, width: number, height: number, hex: string, spin: number): Entity {
  const holder = engine.addEntity()
  Transform.create(holder, { parent, position: at, scale: Vector3.create(width, height / 1.732, width) })
  const gem = engine.addEntity()
  Transform.create(gem, { parent: holder, rotation: Quaternion.fromEulerDegrees(45, 0, 35.264) })
  MeshRenderer.setBox(gem)
  Material.setPbrMaterial(gem, lit(hex, 2.2))
  if (spin !== 0) Tween.setRotateContinuous(holder, Quaternion.fromEulerDegrees(0, 90, 0), spin)
  return holder
}

/**
 * The super base's light, as children of one holder under the base's root, which is returned:
 * removing the holder with its children removes all of it. Without `whole`, its frame alone.
 */
export function buildSuperFx(root: Entity, floors: number, skin: number, whole: boolean): Entity {
  const hex = superLight(skin)
  const holder = engine.addEntity()
  // During a fold the light waits for the last storey to go, then grows in (see `foldTower`).
  const at = revealOf(root)
  Transform.create(holder, { parent: root, scale: at > Date.now() ? Vector3.create(0.01, 0.01, 0.01) : Vector3.One() })
  if (at > Date.now()) reveals.push({ holder, at })
  const roof = floors * FLOOR_HEIGHT + 0.64
  const crystalY = roof + 2.9
  const sky = Math.max(SKY_Y, roof + SKY_OVER_ROOF)

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      crystal(holder, Vector3.create(sx * CORNER, crystalY, sz * CORNER), 0.9, 4.0, hex, 20)
      // The pillar: from inside the crystal's tip into the sky, its picture soft at the foot and gone before the top.
      const foot = crystalY + 1.0
      const pillar = engine.addEntity()
      Transform.create(pillar, { parent: holder, position: Vector3.create(sx * CORNER, (foot + sky) / 2, sz * CORNER), scale: Vector3.create(BEAM_WIDTH, sky - foot, 1) })
      MeshRenderer.setPlane(pillar, UPRIGHT)
      Billboard.create(pillar, { billboardMode: BillboardMode.BM_Y })
      Material.setPbrMaterial(pillar, {
        texture: Material.Texture.Common({ src: BEAM }),
        emissiveTexture: Material.Texture.Common({ src: BEAM }),
        albedoColor: Color4.fromHexString(hex + 'ff'),
        emissiveColor: Color3.fromHexString(hex),
        emissiveIntensity: 2.2,
        metallic: 0, roughness: 1, specularIntensity: 0,
        transparencyMode: 2, castShadows: false
      })
    }
  }

  // The rune circle and the kerb of light, flat on the ground: nothing to trip on.
  const runes = engine.addEntity()
  Transform.create(runes, { parent: holder, position: Vector3.create(0, 0.04, 0), rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.create(20, 20, 1) })
  MeshRenderer.setPlane(runes)
  Material.setPbrMaterial(runes, {
    texture: Material.Texture.Common({ src: RUNES }),
    emissiveTexture: Material.Texture.Common({ src: RUNES }),
    albedoColor: Color4.fromHexString(hex + 'ff'),
    emissiveColor: Color3.fromHexString(hex),
    emissiveIntensity: 1.6,
    metallic: 0, roughness: 1, specularIntensity: 0,
    transparencyMode: 2, castShadows: false
  })

  if (whole) {
    boltRig(holder, crystalY, hex)
    // The golden rings, tilted one way then the other and turning against each other.
    const gold = skin > 0 ? hex : GOLD
    for (const ring of ringPlan(floors, FLOOR_HEIGHT)) {
      const y = ring.y, r = RING_RADIUS
      const [tilt, roll, spin] = RING_LOOKS[ring.look]
      const tilted = engine.addEntity()
      Transform.create(tilted, { parent: holder, position: Vector3.create(0, y, 0), rotation: Quaternion.fromEulerDegrees(tilt, 0, roll) })
      const turning = engine.addEntity()
      Transform.create(turning, { parent: tilted })
      Tween.setRotateContinuous(turning, Quaternion.fromEulerDegrees(0, 90, 0), spin)
      const plane = engine.addEntity()
      Transform.create(plane, { parent: turning, rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.create(2 * r / 0.94, 2 * r / 0.94, 1) })
      MeshRenderer.setPlane(plane)
      Material.setPbrMaterial(plane, {
        texture: Material.Texture.Common({ src: ORBIT }),
        emissiveTexture: Material.Texture.Common({ src: ORBIT }),
        albedoColor: Color4.fromHexString(gold + 'ff'),
        emissiveColor: Color3.fromHexString(gold),
        emissiveIntensity: 1.4,
        metallic: 0, roughness: 1, specularIntensity: 0,
        transparencyMode: 2, castShadows: false
      })
    }
    // Shards circling the storeys on two rings that turn against each other, and their small bolts.
    shardRig(holder, floors, crystalY, hex)
  }
  return holder
}

/*
  THE FOLD, as everyone present sees it (founder, 23 Dec 2026: the tower dissolves into light
  storey by storey). The old building's view is gone at once and the super base is built in its
  place (plots.ts); what stood above the storeys the super base keeps is drawn again as ghosts,
  with the same files, and they go one by one from the top: each shrinks into its own floor in a
  flash of the base's light. Nothing here can be touched or stood on.
*/
/*
  The fold's timeline, one for every client, counted from the moment the base changes:
  - the tower stands for FOLD_HOLD_MS, the beat that lets the owner's camera reach its place
    (super-moment.tsx) and everyone see what is about to go;
  - its storeys go from the top, their starts spread over FOLD_WINDOW_MS whatever their number;
  - at FOLD_REVEAL_MS the last one is gone: the super base's light grows in, the fountain rises
    and the news goes round.
*/
export const FOLD_HOLD_MS = 1300
const FOLD_WINDOW_MS = 2600
const FOLD_SHRINK_MS = 340
export const FOLD_REVEAL_MS = FOLD_HOLD_MS + FOLD_WINDOW_MS + FOLD_SHRINK_MS
const REVEAL_GROW_MS = 900
type Ghost = { holder: Entity; storeys: Array<{ parts: Entity[]; y: number; flashed: boolean }>; born: number; step: number; hex: string; at: Vector3 }
const ghosts: Ghost[] = []
/** Where a fold is under way, by the base's place, and when its light comes. */
const foldsAt = new Map<string, number>()
const reveals: Array<{ holder: Entity; at: number }> = []
const placeKey = (x: number, z: number): string => `${Math.round(x)},${Math.round(z)}`
function revealOf(root: Entity): number {
  const t = Transform.getOrNull(root)
  return t === null ? 0 : (foldsAt.get(placeKey(t.position.x, t.position.z)) ?? 0)
}

/**
 * The storeys `from` to `to - 1` of a tower that just folded, as ghosts that go from the top.
 * `root` is where the base stands and how it is turned; `mods` the files its storeys wore.
 */
export function foldTower(root: { position: Vector3; rotation: Quaternion }, from: number, to: number, mods: { accent: string; climb: string; verre: string }, skin: number): void {
  foldsAt.set(placeKey(root.position.x, root.position.z), Date.now() + FOLD_REVEAL_MS)
  if (to <= from) return
  const holder = engine.addEntity()
  Transform.create(holder, { position: root.position, rotation: root.rotation })
  const storeys: Ghost['storeys'] = []
  for (let e = from; e < to; e++) {
    const y = e * FLOOR_HEIGHT
    // Shell, glass and accent: the walls the street sees. The ramp inside is placed by its own reckoning and goes with the view.
    const files = ['storey-upper.glb', mods.verre, mods.accent]
    const parts = files.map((src) => {
      const part = engine.addEntity()
      Transform.create(part, { parent: holder, position: Vector3.create(0, y, 0) })
      GltfContainer.create(part, { src: `assets/Models/${src}`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      return part
    })
    storeys.push({ parts, y, flashed: false })
  }
  const n = storeys.length
  ghosts.push({ holder, storeys, born: Date.now() + FOLD_HOLD_MS, step: n > 1 ? Math.min(260, FOLD_WINDOW_MS / (n - 1)) : 0, hex: superLight(skin), at: root.position })
}

function foldSystem(): void {
  const now = Date.now()
  for (let r = reveals.length - 1; r >= 0; r--) {
    if (now < reveals[r].at) continue
    if (Transform.has(reveals[r].holder)) Tween.setScale(reveals[r].holder, Vector3.create(0.01, 0.01, 0.01), Vector3.One(), REVEAL_GROW_MS, EasingFunction.EF_EASEOUTBACK)
    reveals.splice(r, 1)
  }
  for (const [k, at] of foldsAt) if (now > at + 1000) foldsAt.delete(k)
  if (ghosts.length === 0) return
  for (let g = ghosts.length - 1; g >= 0; g--) {
    const ghost = ghosts[g]
    const n = ghost.storeys.length
    let left = 0
    for (let i = 0; i < n; i++) {
      // The top storey goes first.
      const st = ghost.storeys[n - 1 - i]
      const k = (now - ghost.born - i * ghost.step) / FOLD_SHRINK_MS
      if (k < 0) { left++; continue }
      if (!st.flashed) {
        st.flashed = true
        puff(Vector3.create(ghost.at.x, st.y + 2.2, ghost.at.z), ghost.hex, 9)
      }
      const e = k >= 1 ? 0.01 : Math.max(0.01, 1 - k * k)
      if (k < 1) left++
      for (const part of st.parts) {
        const t = Transform.getMutableOrNull(part)
        if (t !== null) t.scale = Vector3.create(1 + 0.15 * (1 - e), e, 1 + 0.15 * (1 - e))
      }
    }
    if (left === 0) {
      engine.removeEntityWithChildren(ghost.holder)
      ghosts.splice(g, 1)
    }
  }
}
engine.addSystem(foldSystem)
