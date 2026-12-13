import { engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { itemFile, montable, demonter, monte, figerMonture } from './toy'
import { itemColor, rarityOf, mutationDe, crate, mutation } from '../shared/loot-table'
import { startGlitter, stopGlitter } from './vfx'

/**
 * The piece you just won, in three dimensions, in front of your own camera and nobody else's.
 *
 * The reveal drew a picture of the toy. The toy itself exists: it is the same
 * `assets/toy/item-<rarity>-<mutation>.glb` that will stand on the shelf a second later, with
 * the real baked mutation on it, and the owner asked whether it could be shown rather than
 * drawn (5 Sep). It can, and nothing here is a trick:
 *
 *   VISIBLE TO ONE PLAYER. In this scene an entity is shared only when the server passes it
 *   through `syncEntity`. This one is created by the client, so it lives in that client's
 *   engine and no one else ever sees it.
 *
 *   CENTRED ON THE SCREEN. The holder is parented to `engine.CameraEntity`, which follows the
 *   yaw AND the pitch, so the piece keeps its place on screen while the player looks around.
 *
 *   NEVER LATE. The server names the result seconds before the strip stops, so the model is
 *   mounted then and loads during the spin. `monte()` says when the GLB is really in, and
 *   until it is the interface keeps its 2D card: a reveal can be plainer than intended, it can
 *   never be an empty frame.
 *
 * The two costs are real and small: one holder plus one model entity, one or two materials
 * shared with the shelves, and 660 to 1224 triangles for the length of a reveal, against the
 * 261 k the full field already spends of a million.
 *
 * The one true constraint is the scene's own footprint. An entity entirely outside the parcels
 * is not rendered, and a holder 1.15 m in front of the camera leaves the 192 by 192 m when the
 * player stands at the edge and looks out. That is checked every frame, and the answer is the
 * same as for a model that has not loaded: say so, and let the card carry the moment.
 */
export const revealToyView = {
  /** True only while the piece is really on screen: the interface cuts its hole on this. */
  visible: false
}

/** How far in front of the camera. Closer than an avatar in third person, so it never clips. */
const DIST = 1.15
/** The piece's height in metres. The fit table normalises every model to one metre tall. */
const HAUTEUR = 0.72
const POP_MS = 380
const SORTIE_MS = 240
/**
 * Seconds for a full turn.
 *
 * It was fourteen, and a reveal lasts a little over two: the piece turned fifty degrees in
 * all and read as a photograph (owner, 5 Sep, "pas en rotation"). At four and a half it turns
 * most of the way round while you look at it, which is what says "this is an object".
 */
const TOUR_S = 4.5
/** Tipped, like the pictures on the cards: a piece square to the camera is an inventory row. */
const ROULIS = 8
const PIQUE = -7
/*
  THE DARKNESS IS THE PLANE, and there is no hole anywhere.

  The first design cut a window in the interface's veil and stood the piece in it. That cannot
  be made to work, and the reason is worth writing down: the piece hangs off the CAMERA, so it
  sits at the middle of the screen, while an interface element sits on a canvas whose aspect
  ratio is fixed. On any screen that is not that aspect the two centres are different points,
  and no amount of measuring makes a rectangle drawn in one space line up with an object living
  in the other. The owner's instruction settles it: this must not depend on the screen, on
  desktop or on a phone (5 Sep).

  So the veil is not drawn at all while the piece is out, and the plate behind the piece is
  what darkens the world. It is a world object parented to the camera, so it is centred on the
  view by construction, at any aspect, forever. Sized once to cover the widest screen anyone
  will bring: at 1.7 m, a sixty degree vertical field shows 1.96 m of height, and 5.6 m of
  width covers an aspect of 2.85, well past the 2.30 of an ultra wide monitor and the 2.22 of a
  phone. Four triangles and two materials for a thing that cannot be misaligned.

  WHAT THE GENRE DOES, and what this got wrong twice.

  A reveal darkens the room EVENLY and then puts LIGHT behind the object. The darkness is a
  scrim with no shape and no edge; the shape belongs to the glow. The two failures here were
  both attempts to give the darkness a shape: flat black on a plane too small showed its four
  corners ("un carre noir"), and a radial ramp, opaque at the middle and clear at the rim, is a
  vignette turned inside out, so it read as a black oval with the world around it (owner,
  5 Sep: "on dirait une cataracte"). Darkness with a shape is a hole in the screen; light with
  a shape is a stage.

  So: the scrim carries no texture, never scales (a growing rectangle would drag its own edges
  through the frame), and fades in on its ALPHA alone, to 0.78, which is dark enough to own the
  screen while the base still reads faintly behind it. It is not pure black either but the
  piece's own colour driven almost to black, so a Cursed reveal goes deep violet and a Lava one
  deep ember: it reads as the lights going down on this piece, not as a lid.

  The glow is the second plane, square so it stays a circle at any ratio, in the piece's colour,
  emissive, growing with the pop. That is the whole staging: dim everything, light one thing.
*/
const VOILE_Z = 0.55
const VOILE_L = 5.6
const VOILE_H = 2.4
const VOILE_A = 0.78
/** The glow behind the piece: a square metre and a half, so the piece sits inside its light. */
const HALO_Z = 0.30
const HALO_C = 2.05
const HALO_A = 0.60
/** The scene is 12 by 12 parcels; a metre of margin keeps the holder honestly inside. */
const BORD = 2

let support: Entity | null = null
let voile: Entity | null = null
let halo: Entity | null = null
let phase: 'vide' | 'entre' | 'tient' | 'sort' = 'vide'
/** Whether anything is on the stage, coming, held or leaving: the held gun steps aside for it (combat.ts). */
export function revealStageInUse(): boolean { return phase !== 'vide' }
let debut = 0
let angle = 0
let fige = false
/** The piece's own colour, read once when it is mounted: the scrim and the glow both use it. */
let teinte = Color3.create(1, 1, 1)
/** The same colour as written, and the rarity: the glitter around the piece takes both. */
let teinteHex = '#ffffff'
let mountedRarity = 0
/** Whether the glitter was started for the piece now mounted: once per showing. */
let glittering = false
/** When the mounted model was first reported in, and how long its own landing pop lasts (toy.ts, 190 ms). */
let readySince = 0
const MODEL_POP_MS = 240
/** The mounted model's size against a piece's: a crate is a metre cube, a piece a metre-tall figure. */
let mountScale = 1
const CRATE_SCALE = 0.55
/** Last alpha written to each material, in sixty fourths: a material write is not a Transform. */
let voileEcrit = -1
let haloEcrit = -1
/*
  The herald (3 Nov). From Legendary up the glow does not only come up like a lamp: it opens on
  a white-hot flash that settles into the piece's colour within FLASH_MS, wider for that moment.
  Blizzard's own words for Hearthstone, "a flash of gold heralding a Legendary card"; below
  Legendary the lamp stays a lamp, so the flash itself is a step of the ladder.
*/
const FLASH_FROM = 4
const FLASH_MS = 160
/** The glow reaches full size about this long into the pop (`k * 1.4` reaches 1 under easeOutBack). */
const FLASH_DELAY_MS = 140
/** When the piece first showed, for the flash; 0 before. */
let shownAt = 0

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

/** Mount the winning piece, hidden, so the GLB loads while the strip is still turning. */
export function preparerRevealToy(code: number): void {
  // Take the previous one away OUTRIGHT, whatever it was doing. Asking it to leave politely
  // would set it to 'sort' and return, and the line below would then overwrite the handle:
  // the old holder would stay parented to the camera, at full size, for ever.
  retirer()
  const e = holder()
  montable(e, itemFile(code))
  support = e
  stage(itemColor(rarityOf(code), mutationDe(code)), rarityOf(code))
}

/**
 * Mount a crate that just came to the player, on the same stage as a won piece
 * (`crate-arrival.ts`): the belt's own crate model, smaller than a piece because a crate is a
 * full metre cube where a piece is a figure. Its tier plays the part of the rarity, so a
 * Legendary Box opens on the herald's flash.
 */
export function prepareCrateReveal(crateId: number): void {
  retirer()
  const e = holder()
  montable(e, `crate-${crateId}.glb`)
  support = e
  mountScale = CRATE_SCALE
  const c = crate(crateId)
  stage(c.theme >= 0 ? mutation(c.theme).color : c.color, c.tier)
}

/** The holder: hidden, half a metre behind where it will stand, on the camera. */
function holder(): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    parent: engine.CameraEntity,
    position: Vector3.create(0, 0, DIST + 0.4),
    scale: Vector3.Zero()
  })
  return e
}

/** The colour and the ladder step of what is mounted, then the scrim and the glow behind it. */
function stage(hex: string, rung: number): void {
  teinteHex = hex
  teinte = Color3.fromHexString(teinteHex)
  mountedRarity = rung

  // The scrim: full size from the first frame, never scaled, only faded. Its edges live
  // outside the field of view and must stay there, or the reveal shows its own frame.
  const v = engine.addEntity()
  Transform.create(v, {
    parent: engine.CameraEntity,
    position: Vector3.create(0, 0, DIST + VOILE_Z),
    scale: Vector3.create(VOILE_L, VOILE_H, 1)
  })
  MeshRenderer.setPlane(v)
  voile = v
  voileEcrit = -1
  ecrireVoile(0)

  // The glow: the only thing on screen with a shape, and it is made of light.
  const g = engine.addEntity()
  Transform.create(g, {
    parent: engine.CameraEntity,
    position: Vector3.create(0, 0, DIST + HALO_Z),
    scale: Vector3.Zero()
  })
  MeshRenderer.setPlane(g)
  halo = g
  haloEcrit = -1
  ecrireHalo(0)

  phase = 'vide'
  angle = 0
  fige = false
  readySince = 0
  shownAt = 0
}

/** The room's own darkness, at `a` of full: the piece's colour driven nearly to black. */
function ecrireVoile(a: number): void {
  if (voile === null) return
  const q = Math.round(a * 64)
  if (q === voileEcrit) return
  voileEcrit = q
  Material.setPbrMaterial(voile, {
    albedoColor: Color4.create(teinte.r * 0.09, teinte.g * 0.09, teinte.b * 0.09, (q / 64) * VOILE_A),
    emissiveColor: Color3.Black(),
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    metallic: 0, roughness: 1, specularIntensity: 0
  })
}

/** The light behind the piece, at `a` of full, white-hot by `f` (the herald's flash, 0 to 1). */
function ecrireHalo(a: number, f = 0): void {
  if (halo === null) return
  const q = Math.round(a * 64)
  const qf = Math.round(f * 16)
  if (q * 17 + qf === haloEcrit) return
  haloEcrit = q * 17 + qf
  const k = q / 64
  const w = qf / 16
  const r = teinte.r + (1 - teinte.r) * w, g = teinte.g + (1 - teinte.g) * w, b = teinte.b + (1 - teinte.b) * w
  Material.setPbrMaterial(halo, {
    texture: Material.Texture.Common({ src: 'assets/textures/reveal-glow.png' }),
    alphaTexture: Material.Texture.Common({ src: 'assets/textures/reveal-glow.png' }),
    albedoColor: Color4.create(r, g, b, Math.min(1, k * HALO_A + w * 0.35)),
    emissiveColor: Color3.create(r * k, g * k, b * k),
    emissiveIntensity: 1.6 + 3.4 * w,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    metallic: 0, roughness: 1, specularIntensity: 0
  })
}

/** The strip has stopped and the hero is coming: grow the piece out of nothing. */
export function ouvrirRevealToy(): void {
  if (support === null) return
  phase = 'entre'
  debut = Date.now()
}

/** The reveal is closing, or the scene is done with the piece. */
function retirer(): void {
  if (support !== null) {
    demonter(support)
    engine.removeEntity(support)
  }
  mountScale = 1
  if (voile !== null) engine.removeEntity(voile)
  if (halo !== null) engine.removeEntity(halo)
  support = null
  voile = null
  halo = null
  phase = 'vide'
  fige = false
  revealToyView.visible = false
  glittering = false
  stopGlitter()
}

/** The reveal is closing: shrink out if it is showing, otherwise just go. */
export function fermerRevealToy(): void {
  if (support !== null && (phase === 'entre' || phase === 'tient')) {
    phase = 'sort'
    debut = Date.now()
    return
  }
  retirer()
}

/**
 * How far in front the piece can stand and still be INSIDE the scene.
 *
 * An entity entirely outside the parcels is not rendered, so a player at the wall looking out
 * used to get no piece at all, and the flight to the hand covered for it. That is the wrong
 * trade: the piece should show every time (owner, 5 Sep). It does not have to stand at a fixed
 * distance to do that, so the distance BENDS instead: the point is walked back towards the
 * camera until it is inside, down to half a metre. The piece is then slightly nearer and
 * slightly larger for a moment, which nobody will read as a defect, and it is always there.
 *
 * Returns 0 when even half a metre is outside, which can only happen if the camera itself has
 * left the map: then, and only then, there is nothing to show.
 */
function distanceTenue(): number {
  const cam = Transform.getOrNull(engine.CameraEntity)
  if (cam === null) return 0
  for (let d = DIST; d >= 0.5; d -= 0.15) {
    const p = Vector3.add(cam.position, Vector3.rotate(Vector3.create(0, 0, d), cam.rotation))
    if (p.x > BORD && p.x < 192 - BORD && p.z > BORD && p.z < 192 - BORD && p.y > 0.4 && p.y < 60) return d
  }
  return 0
}

export function setupRevealToy(): void {
  engine.addSystem((dt: number) => {
    if (support === null || phase === 'vide') return
    const t = Transform.getMutableOrNull(support)
    if (t === null) return

    angle = (angle + (360 / TOUR_S) * dt) % 360
    t.rotation = Quaternion.fromEulerDegrees(PIQUE, angle, ROULIS)

    // The piece shows as soon as its model is in; the distance bends to keep it on the map.
    const tenue = distanceTenue()
    const pret = monte(support) && tenue > 0
    /*
      A model that lands gets its own pop, a scale tween from nothing (toy.ts). The strip turns
      for seconds, so a won piece has long finished it when it shows; a crate that arrives is
      mounted and shown in the same frame, and freezing it at the tween's first frame left the
      renderer holding it at nothing: the stage showed its glow around an empty middle (seen in
      the Explorer, 13 Dec 2026). So the freeze waits for the pop to be over.
    */
    if (pret && readySince === 0) readySince = Date.now()
    if (pret && !fige && Date.now() - readySince >= MODEL_POP_MS) { figerMonture(support); fige = true }
    const age = Date.now() - debut
    const th = halo === null ? null : Transform.getMutableOrNull(halo)

    const poser = (k: number): void => {
      const cible = tenue > 0 ? tenue : DIST
      const h = HAUTEUR * mountScale * k
      t.scale = Vector3.create(h, h, h)
      t.position = Vector3.create(0, 0, (cible + 0.4) + (cible - (cible + 0.4)) * Math.min(1, k))
      // The room goes dark FIRST and comes back last: the light, then the piece.
      ecrireVoile(Math.min(1, k * 2.2))
      // The glow opens a touch wider than the piece and settles: a lamp coming up, not a flash,
      // except from Legendary, where it opens on the herald's flash (see FLASH_MS).
      const kg = Math.min(1, k * 1.4)
      const since = Date.now() - shownAt - FLASH_DELAY_MS
      const f = mountedRarity >= FLASH_FROM && shownAt > 0 && since >= 0 ? Math.max(0, 1 - since / FLASH_MS) : 0
      const sg = HALO_C * kg * (1 + 0.3 * f)
      if (th !== null) th.scale = Vector3.create(sg, sg, 1)
      ecrireHalo(kg, f)
    }

    if (phase === 'entre') {
      const k = pret ? easeOutBack(Math.min(1, age / POP_MS)) : 0
      poser(k)
      revealToyView.visible = pret && k > 0.05
      // The glitter comes up with the piece, not before it: a sparkle around nothing is noise.
      if (revealToyView.visible && !glittering) { glittering = true; shownAt = Date.now(); startGlitter(teinteHex, mountedRarity) }
      if (age >= POP_MS && pret) phase = 'tient'
      return
    }
    if (phase === 'tient') {
      poser(pret ? 1 : 0)
      revealToyView.visible = pret
      return
    }
    // Leaving: back away and shrink, the entrance played backwards and faster.
    if (glittering) { glittering = false; stopGlitter() }
    const k = Math.max(0, 1 - age / SORTIE_MS)
    poser(k * k)
    revealToyView.visible = false
    if (age >= SORTIE_MS) retirer()
  })
}
