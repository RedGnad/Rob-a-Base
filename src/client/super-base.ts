import { engine, Entity, Transform, MeshRenderer, Material, Tween, PBMaterial_PbrMaterial, GltfContainer, EasingFunction, Billboard, BillboardMode } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { FLOOR_HEIGHT } from '../shared/schemas'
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
  - Golden rings and seven shards turning round the floors, above head height: a ring over the
    roof and one round every second floor under it, so the floors in the middle of a tall super
    base carry light too (founder, 23 Dec 2026: « ceux qui seront en bas et au millieu setont
    juste avec les mems briques »). They turn outside the corner towers: at 10.4 m the ring cut
    through them as soon as a base had two floors (« il rentre dans la base la non ? »).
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
  A far base keeps its pillars, crystals and runes, the part seen from across the street.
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
const SHARDS = 7
/*
  The corner towers reach 7.58 m from the axis on both sides, 10.72 m at the corner itself. A ring
  tilted by 12 degrees comes 2 % nearer the axis where it dips, so 11.8 m leaves 0.8 m of air.
*/
const RING_RADIUS = 11.8
const RING_LOOKS: ReadonlyArray<readonly [number, number, number]> = [[-12, 8, -5], [9, -6, 7]]

/** Where a super base's rings turn: over the roof, then round every second floor going down (one floor: as validated, a second ring at 5.5 m). */
export function ringHeights(floors: number): number[] {
  const roof = floors * FLOOR_HEIGHT + 0.64
  const out = [roof + 2.2]
  if (floors <= 1) out.push(5.5)
  for (let k = floors - 1; k >= 1; k -= 2) out.push(k * FLOOR_HEIGHT - 2)
  return out
}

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

/** Row `shape` of the picture on both faces of a plane, drawn either way round. */
function boltUvs(shape: number, mirrored: boolean): number[] {
  const bleed = 1.5 / 1024
  const v1 = 1 - shape / BOLT_SHAPES - bleed
  const v0 = 1 - (shape + 1) / BOLT_SHAPES + bleed
  const [u0, u1] = mirrored ? [1, 0] : [0, 1]
  const face = [u0, v0, u0, v1, u1, v1, u1, v0]
  return [...face, ...face]
}

/** The colour of a bolt: the base's light pulled halfway to white, as lightning is. */
function boltLight(hex: string): Color3 {
  const c = Color3.fromHexString(hex)
  return Color3.create((c.r + 1) / 2, (c.g + 1) / 2, (c.b + 1) / 2)
}

function boltRig(holder: Entity, y: number, hex: string): void {
  const pivot = engine.addEntity()
  Transform.create(pivot, { parent: holder, position: Vector3.create(0, y, 0), scale: Vector3.Zero() })
  const light = boltLight(hex)
  const planes = [0, 90].map((pitch) => {
    const plane = engine.addEntity()
    Transform.create(plane, { parent: pivot, rotation: Quaternion.fromEulerDegrees(pitch, 0, 0), scale: Vector3.create(2 * CORNER, (2 * CORNER) / BOLT_SHAPES, 1) })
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
 * removing the holder with its children removes all of it.
 */
export function buildSuperFx(racine: Entity, floors: number, skin: number, far: boolean): Entity {
  const hex = superLight(skin)
  const holder = engine.addEntity()
  // During a fold the light waits for the last storey to go, then grows in (see `foldTower`).
  const at = revealOf(racine)
  Transform.create(holder, { parent: racine, scale: at > Date.now() ? Vector3.create(0.01, 0.01, 0.01) : Vector3.One() })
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

  if (!far) {
    boltRig(holder, crystalY, hex)
    // The golden rings, tilted one way then the other and turning against each other.
    const gold = skin > 0 ? hex : GOLD
    const heights = ringHeights(floors)
    for (let i = 0; i < heights.length; i++) {
      const y = heights[i], r = RING_RADIUS
      const [tilt, roll, spin] = RING_LOOKS[i % 2]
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
    // Shards circling the storeys, always above head height, on one turning ring.
    const ring = engine.addEntity()
    Transform.create(ring, { parent: holder })
    Tween.setRotateContinuous(ring, Quaternion.fromEulerDegrees(0, 90, 0), 9)
    for (let k = 0; k < SHARDS; k++) {
      const a = (2 * Math.PI * k) / SHARDS + 0.4
      // Outside the corner towers, like the rings.
      const r = RING_RADIUS - 0.2 + 0.4 * Math.sin(k * 2.1)
      const y = 4.2 + ((k * 0.37) % 1) * Math.max(1, roof - 0.7)
      crystal(ring, Vector3.create(r * Math.cos(a), y, r * Math.sin(a)), 0.3, 1.2, hex, 0)
    }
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
function revealOf(racine: Entity): number {
  const t = Transform.getOrNull(racine)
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
