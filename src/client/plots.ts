import { TOY, plastic, plasticDe, acrylic, montable, remonter, demonter, spinLoop, rarityShape, clearShape, toyPedestal, podiumHeight, clearPedestal, PEDESTAL_THICKNESS, toyLight, clearLight, LIGHT_MIN_GLOW, demolir, accentDe, modelesDe, estMetal, metalMaterial, toyRays, clearRays, spawnRays, toyFloat, itemFile, shelfFile, poolTier } from './toy'
import { buildSuperFx, foldTower } from './super-base'
import { PRODUCTION_PER_RARITY } from '../shared/economy'
import { PBMaterial_PbrMaterial, TextureWrapMode, engine, Transform, MeshRenderer, MeshCollider, GltfContainer, GltfContainerLoadingState, LoadingState, VisibilityComponent, Material, TextShape, Billboard, BillboardMode, Entity, PointerEvents, PointerEventType, InputAction, inputSystem, Tween, TweenSequence, ColliderLayer, EasingFunction, TweenLoop } from '@dcl/sdk/ecs'
import { Vector2, Color3, Color4, Vector3, Quaternion } from '@dcl/sdk/math'
import { Voice, placeSound, playAt, playOwn } from './sfx'
import {
  Plot, SLOTS_PER_FLOOR, MAX_FLOORS, STEAL_RANGE, FLOOR_HEIGHT, SLAB_THICKNESS, PLACE_RANGE, slotPosition, VIDE, occupe, rampPosition, rampFoot, rampTop, amongShelves, RAMP_RUN, BASE_SIDE, PLINTH_SIDE, WALL_THICKNESS, WALL_HEIGHT, DOOR_WIDTH, RAMP_ANGLE, RAMP_LENGTH, STAIRWELL_WIDTH, baseFacing, orientToBase, LOCK_FREE_MS, SENTRY_MAX_CHARGES
} from '../shared/schemas'
import { RaidSpot, RAID_FOOT_M, openStorey, chooseRaid, storeyReached, stillBelow, raidLeg } from '../shared/raid-guide'
import { rarity, rarityOf, mutationDe, itemColor, mutation, formatIncome, isAsleep, nomDuCode, traitsDe, valueStep } from '../shared/loot-table'
import { largeur3D, Segment3D, LISIBLE_3D, place3DTextShared, glyphFiles3D, glyphCount3D } from './texte3d'
import { emettreGain } from './gains'
import { syncPotSlots, potCoinHeight, potCoinLanded, potCoinCount } from './pot-coins'
import { pileCoinCount } from './piles'

/** The elevator's local spot in a base (its +x, -z corner); shared by the model and the ride. */
const ASC_X = BASE_SIDE / 2 - 1.1
const ASC_Z = -BASE_SIDE / 2 + 1.1
/*
  The sentry's corner: the back one on the right as one walks in (the door is +z, so the right hand
  facing in is -x), across from the lift's. Hung from the ceiling there, or on the top storey, which
  has no ceiling, standing on the corner tower among its merlons (founder, 9 Dec 2026; client/sentry.ts).
*/
const SENTRY_X = -BASE_SIDE / 2 + 1.3
const SENTRY_Z = -BASE_SIDE / 2 + 1.3
/** The corner tower's top: its cap stands 0.2 over the wall (tools/model/build-storey.js, `fort`). */
const SENTRY_TOWER_TOP = 0.2


function goUpOneFloor(v: View): void {
  /*
    The sound belongs HERE, not on the button.

    Three ways lead to this floor change: the contextual button, its key, and a click on the
    lift itself. Putting the cue on the verb map covered two of them and doubled up with the
    one below, so it played twice on a press (owner, 5 Sep). One funnel, one sound, and it
    RESTARTS on every call rather than being refused as a repeat: spamming the lift is a
    legitimate way to climb, and every press has to answer.
  */
  playOwn('lift', 0.7)
  // The base's WORLD position is the racine's; the plinth is its child at local (0,0,0), so
  // reading the plinth teleported the player to the scene origin, the far corner of the map
  // (tester, 28 Aug: "go home sends me to a corner").
  const t = Transform.getOrNull(v.racine)
  if (t === null) return
  let open = 1
  for (const [, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() === v.ownerId.toLowerCase()) { open = p.floors; break }
  }
  const moi = Transform.getOrNull(engine.PlayerEntity)
  const actuel = moi === null ? 0 : Math.max(0, Math.round(moi.position.y / FLOOR_HEIGHT))
  const cible = actuel + 1 >= open ? 0 : actuel + 1
  /*
    ON the slab, not above it. The landing was six centimetres over the slab's top (0.3
    against SLAB_THICKNESS 0.24), so every ride ended with a fall, and a fall ends in the
    client's landing state, during which the character controller answers no input: the
    "blocked for a fraction of a second" the owner felt after the lift (5 Sep). The platform
    documents the move itself as instant, with no transition, so the drop was the only part
    of the stall that was ours. Two centimetres keep the point outside the collider.
  */
  const y = cible * FLOOR_HEIGHT + SLAB_THICKNESS + 0.02
  // Land on the MAIN slab, camera on the elevator, so it stays on screen and the player can
  // spam the click to keep climbing (tester, 28 Aug). Not merely beside the elevator: the
  // stairwell hole spans x in [c/2-STAIRWELL, c/2] with its guard rail a step further in, so
  // "one step in from the corner" put the player on the narrow strip BEHIND the rail, at the
  // lip of the very hole left for jumping down (tester, 28 Aug, second pass). The slab proper
  // ends at the rail, x = c/2 - STAIRWELL_WIDTH = 3.4; land a stride inside it, facing the
  // elevator across the rail, which a click clears since the pillar is storey-tall.
  const pied = orientToBase(t.position.z, ASC_X - 3.5, ASC_Z + 1.6)
  const el = orientToBase(t.position.z, ASC_X, ASC_Z)
  moveTo(
    'ascenseur',
    Vector3.create(t.position.x + pied.dx, y, t.position.z + pied.dz),
    Vector3.create(t.position.x + el.dx, y + 1.0, t.position.z + el.dz)
  )
}
import { steal, myClientAddress, alerter, lockBase, theftView, unqueue, incomeForMe, incomeForMeKey } from './theft'
import { boltBetween } from './combat'
import { zapBurst, turretBurst } from './vfx'
import { sentryLight } from './lights'
import { armSentry, forgetSentry, muzzleOf, aimAt, setupSentries, burstSentry, headYawOf, SENTRY_SCALE_MIN, SENTRY_SCALE_MAX } from './sentry'
import { fieldFlicker } from '../shared/forced-turret'
import { room } from '../shared/messages'
import { shortDuration } from '../shared/duration'
import { closedTo, closureLine } from '../shared/newcomer'
import { moveTo } from './deplacer'
import { serverNow } from './clock'
import { clicMonde } from './monde'
import { pickUp } from './carry'
import { HUE, TOAST, lisible } from './theme'
import { isMobile } from '@dcl/sdk/platform'
import { farPlan, farStoreyDraws, singleStoreyDraws, farBaseTriangles, nearExtraTriangles, wallDistance, FAR_BASE_FIXED_DRAWS, DRAW_BUDGET, DECOR_DRAWS, TRIANGLE_BUDGET, DESKTOP_TRIANGLE_BUDGET, DECOR_TRIANGLES, SUPER_FAR_DRAWS, SUPER_FAR_TRIANGLES, superLightDraws, superLightTriangles, superRuneTriangles, wholeLights, LIGHT_DRAWS, DESKTOP_LIGHT_DRAWS, SuperLight } from '../shared/far-blocks'

type Floor = {
  /** Ce qui est dessine: quatre maillages fusionnes, un materiau chacun. */
  coque: Entity; verre: Entity; accent: Entity; montee: Entity
  /** Ce qui est touche: des boites sans rendu, aux memes places qu'avant. */
  sols: Entity[]; murs: Entity[]; ramp: Entity; rails: Entity[]
  sentry: Entity
}
type View = {
  plinth: Entity; label: Entity; gain: Entity; door: Entity; glass: Entity; plaque: Entity; plaqueGlyphes: Entity | null
  /** Niveau de detail: vrai quand la base est au-dela de LOD_LOIN et ne dessine que sa structure. */
  loin: boolean
  /** Far only: the storeys drawn as joined blocks (see `syncBlocks`), what they were built for, and whether they have taken over. */
  blocks: Entity[]; blocksFor: string; blocksLive: boolean; blocksMods: { accent: string; climb: string; verre: string }
  /** The blocks being replaced: they stay drawn until what replaces them has loaded. */
  blocksLeaving: Entity[]; leavingSince: number
  /** Glass loaded out of sight while the glass it replaces still stands: shown the moment that one goes. */
  blocksHidden: Entity[]
  /** Les deux valeurs vivantes, mises en cache: une ecriture identique coute autant qu'une vraie. */
  vuLabel: string; vuBouclier: string
  /** What the facade sign last spelled: name, rank and presence. Its letters are rebuilt only when this changes. */
  vuEnseigne: string
  /** The lift's light on the floor (lift-N.glb), beside the invisible box `ascenseur` that takes the click. */
  lift: Entity; vuLift: string
  /** The gate's portcullis and its countdown, at the ground floor's door (see `tenirLaPorte`). */
  gateBars: Entity; gateTime: Entity; vuPorte: string
  floors: Floor[]; items: Entity[]; ascenseur: Entity; enseigne: Entity; signature: string; sigItems: readonly number[] | null; sigSentries: readonly number[] | null; ownerId: string
  /** The base's root: at its centre, turned to face the belt; every part is a child in base-local metres. */
  racine: Entity
  /** The base's lock date the last time it was read: a jump forward is the door sealing, which is heard. */
  lockSeen: number
  /** The skin last painted, how many storeys it was painted on, and whether they wore a super base's dress. */
  skin: number; peints: number; superDress: boolean
  /** What a skin adds beyond the walls: the disc on the ground and the crown over the roof. */
  halo: Entity | null; couronne: Entity | null
  /** A super base's light (super-base.ts), what it was built for (roof, colour, extent), and whether it shows whole. */
  superFx: Entity | null; superKey: string; superWhole: boolean
}

/** World-label colours, built here rather than read from the shared token object: that one
 * is constructed at module load and a system can run before its module was touched. */
const NOIR = Color3.create(0, 0, 0)
const VERT = Color4.fromHexString(HUE.money + 'ff')

// The toy palette lives in toy.ts; these are the roles a base is built from.
const GRIS = TOY.post
const GRIS_CLAIR = TOY.lintel
const FLOOR_COLOR = TOY.slab

/**
 * The moulded-plastic finish for a base's big flat surfaces: the slab texture tiled at one
 * metre, tinted by the same hex the plain plastic wore. Only the slab and the plinth get
 * it: they are the surfaces a player actually looks at, and a texture on every post and
 * lintel would be texture cost for faces nobody sees.
 */
function plastiqueMoule(hex: string, sx: number, sz: number): PBMaterial_PbrMaterial {
  return {
    ...plastic(hex),
    texture: Material.Texture.Common({
      src: 'assets/textures/mat-wall.png',
      wrapMode: TextureWrapMode.TWM_REPEAT,
      tiling: Vector2.create(Math.max(1, Math.round(sx / 4)), Math.max(1, Math.round(sz / 4)))
    })
  }
}
/** Air between a toy's underside and the slab it stands on. */
const JEU = 0.02

/**
 * The size every piece was built at, so showing and hiding never has to restate it.
 *
 * A floor used to be described twice: once here, with its real dimensions, and once again in
 * the update below, where the same numbers were typed out a second time to scale a piece back
 * up after it had been collapsed to zero. Two descriptions of one shape can disagree, and
 * they did: the update handled `walls[0]` through `walls[9]` while the builder appended three
 * more for the stairwell railings, so those three were never scaled at all and stayed hanging
 * in the air over floors nobody had bought.
 *
 * Recording the size at construction removes the second description. Anything built through
 * these helpers is hidden and shown correctly forever after, including pieces added later by
 * somebody who never reads this comment.
 */
const taille = new Map<Entity, Vector3>()

/**
 * The base being built, or null. Parts made while it is set are its children, in local
 * metres, so the one rotation on the root turns the whole building toward the belt.
 */
let parentCourant: Entity | null = null

/**
 * `solide` false for the decorative parts: lintel, corner posts, stairwell rails. A collider on
 * every decorative box was the workshop's own example of what tanks a phone ("decorative props,
 * no collision"); a base had eight of them per storey that nothing ever touched.
 */
function bloc(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, solide = true): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: parentCourant ?? undefined, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz) })
  taille.set(e, Vector3.create(sx, sy, sz))
  MeshRenderer.setBox(e)
  if (solide) MeshCollider.setBox(e)
  Material.setPbrMaterial(e, plastic(color))
  return e
}

function vitre(x: number, y: number, z: number, sx: number, sy: number, sz: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: parentCourant ?? undefined, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz) })
  taille.set(e, Vector3.create(sx, sy, sz))
  MeshRenderer.setBox(e)
  MeshCollider.setBox(e)
  Material.setPbrMaterial(e, acrylic(TOY.glass))
  return e
}

/**
 * A storey: four merged models for what is seen, plain boxes for what is touched.
 *
 * It used to be twenty-three separate rendered objects, and the mobile client charges one
 * MATERIAL per rendered object against a budget of four hundred. Sixteen bases came to 1 542
 * measured, three times the hard limit, while triangles sat at 24% and textures at 10%: the
 * count of objects was the whole problem and nothing else was close.
 *
 * Boxes that share a colour and never move relative to one another do not need to be separate
 * objects. Merged into one mesh they are one object, one material, one draw call, and the
 * mobile client hands them an automatic LOD chain on top (50%, 25%, 10% of the indices, by
 * screen error) that SDK primitives never receive. What stays split is only what has to hide
 * on its own: the climb disappears on the top storey, the glass and the accent change colour
 * with a skin.
 *
 * Collision is untouched. Every box that stopped a player still stops them, as an entity with
 * a collider and no renderer, which costs nothing against the material budget and keeps physics
 * on cheap boxes rather than on merged geometry, the exact thing workshop #4 showed tanking a
 * phone.
 */
function collisionneur(x: number, y: number, z: number, sx: number, sy: number, sz: number, rot?: Quaternion): Entity {
  const e = engine.addEntity()
  // `rotation: undefined` n'est pas la meme chose que ne pas mettre la cle: le serialiseur lit
  // `rotation.x` dessus a chaque frame et la scene leve en boucle.
  Transform.create(e, rot === undefined
    ? { parent: parentCourant ?? undefined, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz) }
    : { parent: parentCourant ?? undefined, position: Vector3.create(x, y, z), scale: Vector3.create(sx, sy, sz), rotation: rot })
  taille.set(e, Vector3.create(sx, sy, sz))
  MeshCollider.setBox(e)
  return e
}

/*
  Deux niveaux de detail, par NOMBRE D'OBJETS, parce que c'est ce que le telephone compte.

  Le client mobile reduit deja les triangles de chaque modele avec la distance (50, 25 puis
  10 %). Il ne reduit pas le nombre d'objets rendus, et c'est lui qui plafonne a 500. Une base
  pleine en coute 49, dont 26 pour ses pieces et leurs socles. A quarante-cinq metres, une
  piece de quarante centimetres est un point sur un ecran de telephone et une plaque de nom
  n'est plus lisible; ce qui reste percu d'une base est sa silhouette, sa hauteur, sa couleur,
  et c'est exactement ce que le voleur cherche du bout du terrain. Le niveau LOIN garde donc
  la coque et les montants de chaque etage, dans la couleur du proprietaire, et rien d'autre:
  ni pieces, ni socles, ni plaque, ni vitrage, ni rampe, ni ascenseur, ni colliders, qu'on ne
  peut pas toucher de la. Ce n'est PAS du rognage: on voit toutes les bases de partout
  (proprietaire, 2 Sep: "limiter la vue des bases est un echec"), on cesse seulement de
  dessiner ce que l'oeil ne distingue plus.

  Dix metres d'hysteresis pour ne pas reconstruire une base a chaque pas sur la frontiere. Sa
  propre base est toujours au niveau PRES: l'ascenseur, la pose et le bouton contextuel en
  dependent.
*/
/*
  Le niveau de detail n'est plus un rayon, c'est un BUDGET.

  Un rayon fixe est faux dans les deux sens: a trois bases sur la carte il degrade des
  batiments qu'on pouvait parfaitement s'offrir, et a soixante il ne suffit plus. Ce qui
  compte est le nombre d'objets rendus, et le client en plafonne a 500, en recommande 400.
  Alors on compte: le decor fixe coute ce qu'il coute, chaque base au detail complet en coute
  environ cinquante, chaque base reduite a sa silhouette environ huit. On garde donc au detail
  complet LES N PLUS PROCHES, N etant le plus grand nombre qui tient dans le budget.

  Effet: a deux ou trois joueurs, personne n'est degrade. A seize, les cinq ou six plus proches
  gardent leurs pieces et le reste garde sa silhouette, sa hauteur et sa couleur. La degradation
  arrive quand elle est necessaire, jamais avant, et le plafond dur n'est jamais franchi.

  Les couts viennent de la mesure du 2 Sep sur le client, pas d'une estimation: decor seul 160
  objets, seize bases pleines 530, une base complete ~49, une base lointaine ~8.
*/
/*
  385 et non 400: l'estimation se trompe d'environ un pour cent, le tapis porte un nombre de
  caisses qui bouge, et franchir 400 allume l'avertissement du client. Quinze objets de marge
  achetent la certitude de rester sous le seuil doux, pour a peu pres un demi-etage de detail.
*/
/** Sa propre base et celles a portee de main restent completes, budget ou non. */
// The base you can rob from where you stand, and yours: full whatever the budget. It was 24 m,
// which on the free grid could force five or six full bases at once, more than the budget holds.
const LOD_TOUJOURS_PRES = STEAL_RANGE + 4
/*
  Measured from the WALLS, not from the centre (18 Dec 2026). A base is a square: a player a
  metre off its corner stands 13 m from its centre, outside a circle of that radius, and saw the
  far drawing at arm's length (founder, 18 Dec, two screenshots a step apart). Same reach on a
  face as before, 6 m; at a corner 6 m where it was 3.
*/
const LOD_REACH = LOD_TOUJOURS_PRES - BASE_SIDE / 2
/** A base already drawn in full keeps it while the budget is short by less than this: no flapping. */
const LOD_SLACK = 12
/** Une base deja complete compte comme un peu plus proche: sans ca elle clignoterait au seuil. */
const LOD_FIDELITE = 0.85

/** Ce que cette base coutera en objets rendus, au detail complet ou reduite. */
/*
  The phone counts what IT counts, read in the mobile client's source (5 Sep,
  godot/src/tool/debug_server/debug_collector.gd and lib/src/scene_runner/components):

  - MATERIALS, 400 soft / 500 hard: UNIQUE material resources. One per SDK primitive (each pad,
    ray quad, glyph plane, cone, door or sign carries its own material component, never
    deduplicated), but one per material of a GLB file however many instances stand: fifty
    pieces from one file cost that file's material once. This is the only budget this scene
    can saturate, and it is what the desktop client's per-renderer count misled us into
    modelling as "objects" (2 Sep to 4 Sep).
  - BODIES, 2 400 soft, and DRAW CALLS, 1 000 soft app-wide: one per rendered instance.

  So a far base shows every piece as a bare baked model for nothing on the first budget and one
  draw call each on the second. Full detail is what costs materials, bought nearest-first.
*/
/** `tris`: the scene's triangles, which the phone warns about at a million (`shared/far-blocks.ts`). */
type Cost = { mats: number; draws: number; tris: number }
/** Unique materials: twenty under the phone's warning; belt and convoys sit in the decor reserve. Measured 5 Sep: 323 with sixteen full bases before the far rays and labels. */
const MATERIAL_BUDGET = 380
/** Decor primitives measured at 85 (5 Sep, board with one face) plus the shared materials of its models, plus convoys. */
const DECOR_MATERIALS = 120
/*
  Rendered instances, counted as if the whole field were on screen at once.

  800 until 19 Nov 2026. The sign then joined every level (about twelve models per base, some
  three hundred at twenty-five bases), and the founder chose to raise this rather than let the
  signs take the place of the nearest bases' detail. What makes it hold: the phone counts the
  draw calls of the frame (`RENDER_TOTAL_DRAW_CALLS_IN_FRAME`, godot-explorer scene inspector,
  read 19 Nov), so only what is on screen, and a normal view shows about 56 % of the field (427
  of 769 on 7 Sep). 1,100 is then about 600 in a normal view, under the 1,000 warning; the worst
  view, the whole field from a corner, reaches about 1,100 plus the avatars, over the warning (a
  notice in the creator's performance panel) and far from the 2,000 that blocks.
*/
// `DRAW_BUDGET` and `DECOR_DRAWS` live in shared/far-blocks.ts since 18 Dec 2026: the server admits bases against them.

/*
  What the facade sign spells. The facade speaks the HUD's numbers and the HUD's typeface: the name
  in white, then the interface's own prestige star and the level it carries, rebirths plus one,
  the pair the prestige panel's badge shows ("x5" on a facade meant nothing to a player who had
  never read the HUD's multiplier, owner, 5 Sep). One definition, read by the drawing and the budget.
*/
function signSegments(p: { ownerName: string; rebirths: number }): Segment3D[] {
  const segs: Segment3D[] = [{ texte: p.ownerName.slice(0, 14), role: 'name', taille: 0.78 }]
  if (p.rebirths > 0) {
    segs.push({ texte: ' ', role: 'money', taille: 0.78 })
    segs.push({ image: 'ui-prestige.png', taille: 0.66 })
    segs.push({ texte: `${p.rebirths}`, role: 'money', taille: 0.78 })
  }
  return segs
}

function baseCost(
  p: { floors: number; items: readonly number[]; sentryFloors: readonly number[]; skin: number; ownerName: string; rebirths: number; superBase: boolean }, pres: boolean
): Cost {
  const etages = Math.max(1, Math.min(p.floors, MAX_FLOORS))
  let pieces = 0, rays = 0, lit = 0
  const rarities: number[] = []
  for (const it of p.items) if (it !== VIDE) {
    pieces++
    rarities.push(rarityOf(it))
    if (rarityOf(it) >= RAYS_MIN_RARITY) rays++
    if (rarity(rarityOf(it)).glow >= LIGHT_MIN_GLOW) lit++
  }
  /*
    LA COURONNE DE RAYONS QUITTE LE COUT REDUIT, ET L'ARGUMENT N'EST PAS CELUI DE CE MATIN.

    Premiere tentative, retiree: "le plancher du LOD depasse le budget". FAUX, et le pont MCP l'a
    montre le 7 Sep: le modele annonçait 461 materiaux la ou le client en mesure 323. Il est
    pessimiste d'un facteur deux parce qu'il ignore le culling (427 draws visibles sur 769).

    LE VRAI ARGUMENT, mesure puis projete. Au champ plein le telephone compte 366 materiaux sur
    un avertissement a 400, soit 92 %: c'est le SEUL compteur qui approche son plafond, tout le
    reste est entre 32 et 57 %. Or la couronne est un quad primitif, donc UN materiau chacune, et
    leur nombre suit la part de Legendary+ posee sur le terrain. Le harnais qui a servi a mesurer
    genere 20 % de Legendary+; un monde mur en tient davantage. A 30 % on est a 404 materiaux, a
    40 % a 432.

    C'est donc LE SEUL TERME DU TERRAIN QUI GRANDIT AVEC LA RICHESSE DES JOUEURS SANS PLAFOND, et
    il tombe sur le compteur le plus tendu. Le LOD ne peut rien y faire: il ne decide que des
    PROMOTIONS au detail complet, tout le monde paie deja le cout reduit.

    Retirees du loin, elles ne sont plus payees que par les bases que le budget a deja decide de
    pouvoir s'offrir: le cout redevient BORNE. Pres, elles restent, parce que c'est la qu'on les
    voit et que le proprietaire les a achetees le 5 Sep en relevant `MATERIAL_BUDGET` de 360 a
    380 "a la lisibilite des bases".

    Effet de bord qui compte autant: `spawnRays` pose un `setRotateContinuous` PERPETUEL par
    couronne. Trois lignes sous l'appel dans la branche lointaine, ce fichier ecrit que la
    rotation est coupee au loin parce que "cent pieces tweenees coutent au tick de scene plus que
    toutes les bases reunies". On en comptait deja une cinquantaine sur le champ mesure.
  */
  // The sign is part of every level now: its plate and one model per letter, all shared files,
  // so it adds draws here and its materials once for the whole field (see the pre-pass).
  const enseigne = p.ownerName === '' ? 0 : 1 + glyphCount3D(signSegments(p))
  // Far, the storeys are joined blocks; near, each storey is its own four models (the top one draws no climb).
  // The frame of a super base's light: one material and one draw per primitive (super-base.ts). The rest of
  // that light is billed apart, whatever the level of the base (see the pass that buys it).
  const sf = p.superBase ? SUPER_FAR_DRAWS : 0
  const loin: Cost = { mats: 2 + sf, draws: FAR_BASE_FIXED_DRAWS + farStoreyDraws(etages) + pieces + enseigne + sf, tris: farBaseTriangles(etages, rarities) + (p.superBase ? SUPER_FAR_TRIANGLES : 0) }
  if (!pres) return loin
  const single = singleStoreyDraws(etages) - 1 - farStoreyDraws(etages)
  let cones = 0
  for (let e = 0; e < etages; e++) if ((p.sentryFloors[e] ?? 0) > 0) cones++
  const crown = p.skin > 0 ? 1 : 0  // the kerb
  // Full: the door, a crown of rays above Epic and up, one cone per armed storey, the kerb and
  // crown of a skin; in draws also one pad per piece and one painted pool per lit piece. Pads
  // are files shared per colour, billed once on the field. The sign moved to every level.
  const extras = 1 + cones + crown
  // A cannon is two bodies, its foot and its head.
  const heads = cones
  // The gold steps: one body under each piece that has any, shared files.
  let stepped = 0, steps = 0
  for (const c of p.items) if (c !== VIDE) {
    const n = valueStep(c, PRODUCTION_PER_RARITY)
    if (n > 0) { stepped++; steps += n }
  }
  return {
    mats: loin.mats + extras + rays, draws: loin.draws + single + extras + heads + rays + pieces + lit + stepped,
    tris: loin.tris + nearExtraTriangles(etages, cones, pieces, lit, steps) + (p.superBase ? superRuneTriangles(etages) : 0)
  }
}

function modele(src: string, y: number, rendu = true): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: parentCourant ?? undefined, position: Vector3.create(0, y, 0) })
  taille.set(e, Vector3.One())
  // Both masks off: the shapes that stop a player are the invisible boxes beside this.
  if (rendu) GltfContainer.create(e, { src: `assets/Models/${src}`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return e
}

/** Une entite qui n'est qu'une place: pour les pieces d'une base LOIN qui n'ont rien a dessiner. */
function place(x: number, y: number, z: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: parentCourant ?? undefined, position: Vector3.create(x, y, z), scale: Vector3.Zero() })
  taille.set(e, Vector3.One())
  return e
}

/**
 * Le corps de la sentinelle existe quand elle est armee, et seulement alors.
 *
 * Un etage sans defense ne montre rien, c'est l'information que le voleur cherche; il n'y a
 * donc aucune raison que le client rende un cylindre et un modele a l'echelle zero sur chaque
 * etage de chaque base. On monte a la premiere charge, on demonte a la derniere.
 */
function buildFloor(x: number, z: number, floor: number, mods: { accent: string; climb: string; verre: string }, teinte: string, loin = false): Floor {
  const y = floor * FLOOR_HEIGHT
  const c = BASE_SIDE
  const h = WALL_HEIGHT
  const ep = WALL_THICKNESS
  const r = rampPosition(floor)
  const course = RAMP_LENGTH * Math.cos((RAMP_ANGLE * Math.PI) / 180)
  const bande = c / 2 - STAIRWELL_WIDTH / 2
  const finPalier = course / 2 + 2.4
  const finArriere = -1.2
  const rampeX = STAIRWELL_WIDTH - 0.3

  // A far storey is created without its models: `syncBlocks` draws it, as part of a block or on its own.
  const coque = modele(floor === 0 ? 'storey-ground.glb' : 'storey-upper.glb', y, !loin)
  // A far base keeps its glass: without it a silhouette read as a building that had not loaded (owner, 5 Sep).
  const verre = modele(mods.verre, y, !loin)
  const accent = modele(mods.accent, y, !loin)
  /*
    La rampe qu'on VOIT est le collisionneur qu'on GRAVIT. Le meme objet, pas deux.

    Elle etait un modele charge a part, place par son propre calcul, et le collisionneur
    ailleurs par le sien. Trois tentatives n'ont pas suffi a les faire coincider en
    production: le proprietaire a vu la rampe dessinee d'un cote de la piece et la marchable
    de l'autre, devant l'ascenseur, et le jeu devient injouable ainsi (3 Sep). On a verifie
    le fichier, la boite, les noeuds, l'enroulement des faces, le parent, la pente: tout
    concordait, et le rendu restait ailleurs. Sans cause identifiee, on supprime la
    possibilite plutot que de la chercher une quatrieme fois.

    Le prix: les deux rambardes du modele disparaissent, elles n'etaient que decoratives.
    Le gain: la marche et le dessin sont une seule boite, ils ne peuvent plus se separer,
    et le budget ne bouge pas (un objet rendu comme avant).
  */
  const pente = Quaternion.fromEulerDegrees(-RAMP_ANGLE, 0, 0)
  const montee = engine.addEntity()
  Transform.create(montee, {
    parent: parentCourant ?? undefined,
    position: Vector3.create(x + r.dx, y + FLOOR_HEIGHT / 2, z + r.dz),
    rotation: pente
  })
  taille.set(montee, Vector3.One())
  // Le modele revient: il est centre sur l'origine et l'entite porte position et pente, donc
  // il ne peut pas etre ailleurs que la marche. La boite nue qui l'avait remplace le temps du
  // diagnostic n'avait ni rambarde ni epaisseur (proprietaire, 3 Sep, "juste une rampe moche").
  // The climb is a shared model, free on the phone's material budget: drawn in both states, so a
  // base's stairs never pop when the player walks up (owner, 5 Sep: "les escaliers clippent").
  if (!loin) GltfContainer.create(montee, {
    src: `assets/Models/${mods.climb}`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0
  })
  const sentry = engine.addEntity()
  Transform.create(sentry, {
    parent: parentCourant ?? undefined,
    position: Vector3.create(x + SENTRY_X, y + SLAB_THICKNESS, z + SENTRY_Z),
    scale: Vector3.create(0, 0, 0)
  })
  const f: Floor = { coque, verre, accent, montee, sols: [], murs: [], ramp: place(0, 0, 0), rails: [], sentry }
  if (!loin) garnirEtage(f, x, z, floor, mods)
  return f
}

/*
  The reduced and the full storey share every model. What the full one adds is what a
  player touches or climbs: the climb model, the slab and wall colliders, the ramp and its
  rails. Adding and removing them IN PLACE is what lets a base pass from silhouette to full
  detail without blinking out (owner, 5 Sep: "le clipping est toujours tres violent").
*/
function garnirEtage(f: Floor, x: number, z: number, floor: number, mods: { accent: string; climb: string; verre: string }): void {
  const y = floor * FLOOR_HEIGHT
  const c = BASE_SIDE
  const h = WALL_HEIGHT
  const ep = WALL_THICKNESS
  const r = rampPosition(floor)
  const course = RAMP_LENGTH * Math.cos((RAMP_ANGLE * Math.PI) / 180)
  const bande = c / 2 - STAIRWELL_WIDTH / 2
  const finPalier = course / 2 + 2.4
  const finArriere = -1.2
  const rampeX = STAIRWELL_WIDTH - 0.3
  const montee = f.montee
  void mods
  engine.removeEntity(f.ramp)
  const sols: Entity[] = [
    collisionneur(x - STAIRWELL_WIDTH / 2, y + SLAB_THICKNESS / 2, z, c - STAIRWELL_WIDTH, SLAB_THICKNESS, c)
  ]
  if (floor === 0) {
    sols.push(collisionneur(x + bande, y + SLAB_THICKNESS / 2, z, STAIRWELL_WIDTH, SLAB_THICKNESS, c))
  } else {
    sols.push(collisionneur(x + bande, y + SLAB_THICKNESS / 2, z + (-c / 2 + finArriere) / 2, STAIRWELL_WIDTH, SLAB_THICKNESS, finArriere + c / 2))
    sols.push(collisionneur(x + bande, y + SLAB_THICKNESS / 2, z + (finPalier + c / 2) / 2, STAIRWELL_WIDTH, SLAB_THICKNESS, c / 2 - finPalier))
    // The landing the ramp from below arrives on, at this storey's own level.
    sols.push(collisionneur(x + r.dx, y + SLAB_THICKNESS / 2, z + course / 2 + 1.2, STAIRWELL_WIDTH, SLAB_THICKNESS, 2.4))
  }
  // The four walls and the two door cheeks.
  const murs: Entity[] = [
    collisionneur(x, y + h / 2, z - c / 2, c, h, ep),
    collisionneur(x - c / 2, y + h / 2, z, ep, h, c),
    collisionneur(x + c / 2, y + h / 2, z, ep, h, c),
    collisionneur(x - (c + DOOR_WIDTH) / 4, y + h / 2, z + c / 2, (c - DOOR_WIDTH) / 2, h, ep),
    collisionneur(x + (c + DOOR_WIDTH) / 4, y + h / 2, z + c / 2, (c - DOOR_WIDTH) / 2, h, ep)
  ]

  // Enfant de `montee`, donc a l'origine: elle porte la position et la pente pour les deux.
  const parentAvant = parentCourant
  parentCourant = montee
  const ramp = collisionneur(0, 0, 0, rampeX, 0.18, RAMP_LENGTH)
  const RAIL_H = 1.1
  const rails: Entity[] = []
  for (const cote of [-1, 1]) {
    rails.push(collisionneur(cote * (rampeX / 2 - 0.03), (RAIL_H + 0.18) / 2, 0, 0.06, RAIL_H, RAMP_LENGTH))
  }
  parentCourant = parentAvant
  f.sols = sols
  f.murs = murs
  f.ramp = ramp
  f.rails = rails
}

function depouillerEtage(f: Floor): void {
  for (const e of [...f.sols, ...f.murs, ...f.rails, f.ramp]) { taille.delete(e); engine.removeEntity(e) }
  f.sols = []
  f.murs = []
  f.rails = []
  f.ramp = place(0, 0, 0)
}
const views = new Map<number, View>()   // clef = entite synchronisee du Plot

/*
  A FAR BASE DRAWS ITS STOREYS AS JOINED BLOCKS (18 Dec 2026).

  Four models per storey made a twelve storey tower 47 draw calls of structure, and the street
  held a dozen bases. The blocks are storeys joined in the file, 2, 4 or 8 in one mesh
  (`tools/model/build-far-blocks.py`, `shared/far-blocks.ts`): the tower is 9.

  A far base also wears the far variant of the accent and the climb: the same boxes at the same
  size under the same pictures, without the cuts of 1 to 5 cm, 1,082 triangles a storey for
  2,912 (founder, 18 Dec: yes, if the passage from far to near does not show). The storey a
  height leaves outside its blocks wears it too, as a block of one (`-x1`); its shell and its
  glass are the near files, which have nothing to shed.

  GLASS IS NEVER DRAWN TWICE. Two opaque drawings in one place show as one; two panes of glass
  show as a pane twice as dark, for as long as the swap lasts (founder, 18 Dec: "y'a du clipping
  ... les murs transparents"). So the glass that arrives loads out of sight and is shown in the
  same tick the glass it replaces is removed.

  Nothing is ever taken away before its replacement has LOADED. A block that is still
  downloading draws nothing, so removing the single storeys first would blink the building out
  (owner, 5 Sep, on the same kind of swap: "le clipping est toujours tres violent"). The two
  drawings overlap for the frames it takes; they are the same faces in the same place.
  And a block that fails to load is dropped: the base keeps its single storeys, as before.
*/
const MODEL = { visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 }
/** Blocks being replaced go after this long whatever has loaded: no building keeps two drawings for ever. */
const BLOCK_SWAP_MS = 8000
/** Blocks that have not loaded after this long are given up: the base goes back to single storeys. */
const BLOCK_GIVE_UP_MS = 20000
/** A model put back can still wear the loading state of the one removed before it: no swap ends sooner than this. */
const BLOCK_SWAP_MIN_MS = 400

type StoreyMods = { accent: string; climb: string; verre: string }

type StoreyPart = 'shell' | 'accent' | 'climb'
type Covered = Record<StoreyPart, Set<number>>

function storeyModels(et: Floor, floor: number, mods: StoreyMods): Array<[Entity, string, StoreyPart]> {
  return [
    [et.coque, floor === 0 ? 'storey-ground.glb' : 'storey-upper.glb', 'shell'], [et.verre, mods.verre, 'shell'],
    [et.accent, mods.accent, 'accent'], [et.montee, mods.climb, 'climb']
  ]
}

/**
 * The storeys of a far base that need no model of their own: those a block draws, those not
 * open yet, and the climb of the top storey, which rises to nothing. None when the base is near.
 */
function joined(v: View, open: number): Covered {
  const out: Covered = { shell: new Set<number>(), accent: new Set<number>(), climb: new Set<number>() }
  if (!v.loin) return out
  const plan = farPlan(open)
  for (let e = open; e < v.floors.length; e++) { out.shell.add(e); out.accent.add(e) }
  for (let e = Math.max(0, open - 1); e < v.floors.length; e++) out.climb.add(e)
  // The far accent and climb exist at every size, one included; shell and glass from two up.
  for (const b of plan.structure) for (let e = b.start; e < b.start + b.size; e++) { out.accent.add(e); if (b.size >= 2) out.shell.add(e) }
  for (const b of plan.climbs) for (let e = b.start; e < b.start + b.size; e++) out.climb.add(e)
  return out
}

/** Give its own models to every storey `covered` does not hold; with no `covered`, to all of them. */
function drawSingles(v: View, mods: StoreyMods, covered?: Covered): void {
  v.floors.forEach((et, e) => {
    for (const [ent, src, kind] of storeyModels(et, e, mods)) {
      if (covered !== undefined && covered[kind].has(e)) continue
      if (GltfContainer.has(ent)) continue
      GltfContainer.create(ent, { src: `assets/Models/${src}`, ...MODEL })
      // Blocks on their way out still draw this storey's glass.
      if (ent === et.verre && v.blocksLeaving.length > 0) hide(v, ent)
    }
  })
}

function hide(v: View, e: Entity): void {
  VisibilityComponent.createOrReplace(e, { visible: false })
  v.blocksHidden.push(e)
}

function reveal(v: View): void {
  for (const e of v.blocksHidden) if (VisibilityComponent.has(e)) VisibilityComponent.deleteFrom(e)
  v.blocksHidden.length = 0
}

function loaded(e: Entity): 'yes' | 'no' | 'failed' {
  const st = GltfContainerLoadingState.getOrNull(e)?.currentState
  if (st === LoadingState.FINISHED) return 'yes'
  return st === LoadingState.FINISHED_WITH_ERROR || st === LoadingState.NOT_FOUND ? 'failed' : 'no'
}

function dropBlocks(list: Entity[]): void {
  for (const e of list) engine.removeEntity(e)
  list.length = 0
}

/**
 * Bring the drawing of the storeys in line with the level: blocks when far, single storeys
 * when near. Called on a structural change; `settleBlocks` then finishes the swap.
 */
function syncBlocks(v: View, open: number, mods: StoreyMods): void {
  const wanted = v.loin ? `${open}|${mods.accent}|${mods.climb}|${mods.verre}` : ''
  if (wanted === v.blocksFor) return
  v.blocksFor = wanted
  v.blocksMods = mods
  // A swap cut short: what was leaving goes now, so the glass waiting for it is shown, and the
  // blocks that never took over leave in their turn, their glass still out of sight.
  dropBlocks(v.blocksLeaving)
  for (const et of v.floors) if (VisibilityComponent.has(et.verre)) VisibilityComponent.deleteFrom(et.verre)
  v.blocksHidden.length = 0
  v.blocksLeaving = v.blocks
  v.leavingSince = Date.now()
  v.blocks = []
  v.blocksLive = false
  // A storey no block will hold is drawn by its own models at once. A storey a block will hold
  // keeps what it has: nothing if the base was built far, its own models until the block is in.
  drawSingles(v, mods, joined(v, open))
  if (!v.loin) return
  const plan = farPlan(open)
  const block = (name: string, at: number, size: number): Entity => {
    const e = engine.addEntity()
    Transform.create(e, { parent: v.racine, position: Vector3.create(0, at * FLOOR_HEIGHT, 0) })
    GltfContainer.create(e, { src: `assets/Models/far/${name.replace('.glb', '')}-x${size}.gltf`, ...MODEL })
    v.blocks.push(e)
    return e
  }
  // Glass already stands where a glass block arrives: on these storeys' own models, or in the blocks leaving.
  const glazed = (b: { start: number; size: number }): boolean =>
    v.blocksLeaving.length > 0 || v.floors.slice(b.start, b.start + b.size).some((et) => GltfContainer.has(et.verre))
  for (const b of plan.structure) {
    block(mods.accent, b.start, b.size)
    if (b.size < 2) continue
    block(b.start === 0 ? 'storey-ground' : 'storey-upper', b.start, b.size)
    const glass = block(mods.verre, b.start, b.size)
    if (glazed(b)) hide(v, glass)
  }
  for (const b of plan.climbs) block(mods.climb, b.start, b.size)
}

/** Each tick, for a view with a swap under way: the new drawing takes over once it has loaded, then the old one goes. */
function settleBlocks(v: View): void {
  if (v.blocksLive && v.blocksLeaving.length === 0) return
  const age = Date.now() - v.leavingSince
  if (age < BLOCK_SWAP_MIN_MS) return
  if (!v.blocksLive) {
    const states = v.blocks.map(loaded)
    if (states.includes('failed') || (states.includes('no') && age > BLOCK_GIVE_UP_MS)) {
      // This client cannot draw the blocks: the base is drawn storey by storey, as it was before them.
      dropBlocks(v.blocks)
      drawSingles(v, v.blocksMods)
      if (v.blocksLeaving.length === 0) reveal(v)
    } else if (states.includes('no')) {
      return
    } else {
      const covered = joined(v, Number(v.blocksFor.split('|')[0]))
      v.floors.forEach((et, e) => {
        for (const [ent, , kind] of storeyModels(et, e, v.blocksMods)) if (covered[kind].has(e)) GltfContainer.deleteFrom(ent)
      })
      // The storeys' own glass has just gone; glass that replaces leaving blocks waits for them below.
      if (v.blocksLeaving.length === 0) reveal(v)
    }
    v.blocksLive = true
    v.leavingSince = Date.now()
    return
  }
  // The blocks being replaced go when every storey drawn on its own is in.
  const back = v.floors.every((et) => [et.coque, et.verre, et.accent, et.montee].every((ent) => !GltfContainer.has(ent) || loaded(ent) !== 'no'))
  if (back || age > BLOCK_SWAP_MS) { dropBlocks(v.blocksLeaving); reveal(v) }
}

/** Combien de temps une base met a rentrer sous terre, et les vues en train de le faire. */
const RETRAIT_MS = 450
const mourantes: Array<{ v: View; depuis: number }> = []

/**
 * Les bases en cours de retrait: elles retrecissent, puis elles sont demontees.
 *
 * L'echelle est appliquee a la racine, dont la Transform n'est ecrite par personne d'autre
 * (elle est posee une fois a la creation et seulement lue ensuite), donc rien ne se dispute
 * l'entite. Tout le batiment lui est parente, il rentre donc entier dans son socle.
 *
 * Le carre du temps ecoule et pas le temps lui-meme: le batiment part lentement puis file, ce
 * qui se lit comme un objet qu'on range et pas comme un fondu. Le passage a zero est un
 * plancher a un centieme, parce qu'une echelle nulle est un cas limite de moteur qu'on n'a
 * aucune raison de tester ici, et l'entite est retiree l'image d'apres de toute facon.
 */
function retirerLesMourantes(): void {
  if (mourantes.length === 0) return
  const now = Date.now()
  for (let i = mourantes.length - 1; i >= 0; i--) {
    const m = mourantes[i]
    const k = (now - m.depuis) / RETRAIT_MS
    const t = Transform.getMutableOrNull(m.v.racine)
    // Passe l'echeance, ou la racine deja partie: on demonte. La borne dure existe pour qu'un
    // defaut de cette boucle ne puisse jamais laisser un batiment entier derriere lui.
    if (k >= 1 || t === null) {
      destroyView(m.v)
      mourantes.splice(i, 1)
      continue
    }
    const e = Math.max(0.01, 1 - k * k)
    t.scale = Vector3.create(e, e, e)
  }
}

/** The lintel, posts and ramp: the owner's accent, or the mutation skin their collection unlocked. */
function accentPour(p: { ownerId: string; skin: number }): string {
  return p.skin > 0 ? mutation(p.skin).color : accentDe(p.ownerId)
}

/*
  A skin repaints what the accent paints, plus a wash on the glass, so a Lava base reads as
  Lava from the plaza edge and not only up close. Painted once per skin and once per storey:
  a storey built after the skin was chosen arrives with the accent but plain glass.
*/
function repaint(v: View, p: { ownerId: string; skin: number; superBase: boolean }): void {
  if (v.skin === p.skin && v.peints === v.floors.length && v.superDress === p.superBase) return
  v.superDress = p.superBase
  v.skin = p.skin
  v.peints = v.floors.length
  /*
    A skin is more than a colour on the walls. It was: a Cursed base turned purple and that
    was all (owner, 4 Sep). Now a skinned base stands on a disc of its colour, the idiom the
    rare crates already use on the belt, and wears a slow crown of rays over its roof: two
    rendered objects, on the rare bases that earned a skin, visible on every profile. The
    walls themselves stay unlit, as asked; their surface comes from the model files.
  */
  for (const e of [v.halo, v.couronne]) if (e !== null) engine.removeEntityWithChildren(e)
  v.halo = null; v.couronne = null
  if (p.skin > 0) {
    // A solid kerb around the plinth, cut from the skin's own material by the storey
    // generator (`frame-skin-<id>.glb`): the same gold as the pillars, not a painted band
    // (owner, 4 Sep). One rendered object, no collider: it is a rim, not a wall.
    v.halo = engine.addEntity()
    Transform.create(v.halo, { parent: v.racine })
    GltfContainer.create(v.halo, { src: `assets/Models/frame-skin-${p.skin}.glb`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    // No crown of rays over the roof any more: it sat right under the floating gain text and
    // took its legibility (owner, 5 Sep). The kerb and the patterned walls carry the skin.
  }
  // The colour lives in the file, so repainting is swapping which file each storey shows.
  const mods = modelesDe(p)
  for (const et of v.floors) {
    for (const [ent, src] of [[et.accent, mods.accent], [et.montee, mods.climb], [et.verre, mods.verre]] as Array<[Entity, string]>) {
      const g = GltfContainer.getMutableOrNull(ent)
      const chemin = `assets/Models/${src}`
      if (g !== null && g.src !== chemin) g.src = chemin
    }
  }
}

/**
 * A super base's light follows its roof and its colour, and how much of it the street can afford.
 * Never how near the base's own detail is: walking up to a base rebuilds nothing of it.
 */
function syncSuperLight(v: View, p: { skin: number; superBase: boolean }, whole: boolean): void {
  const key = p.superBase ? `${v.floors.length}|${p.skin}|${whole}` : ''
  if (key === v.superKey) return
  if (v.superFx !== null) engine.removeEntityWithChildren(v.superFx)
  v.superFx = p.superBase ? buildSuperFx(v.racine, v.floors.length, p.skin, whole) : null
  v.superKey = key
  v.superWhole = p.superBase && whole
}

/*
  The bases closed to THIS player, and until when (founder, 18 Nov 2026).

  The thief who just robbed a base, or the intruder its trap caught, is kept out of it
  (server/bans.ts). Everybody sees that base's force field (`fieldUntil` on the Plot); this
  map is what makes it solid for this player alone: colliders are each client's own, so
  everybody else walks in as usual and a raid by several players goes on. It turns solid only
  once the player stands OUTSIDE the base: a thief still inside with a piece in hand is neither
  walled in nor teleported out with the loot. They can leave; they cannot come back.

  A new player's base wears the same field for their first half hour, closed to everybody but them
  (`newcomerUntil` on the Plot, shared/newcomer.ts), by the same rule at the wall.
*/
const keptOut = new Map<string, number>()
/*
  Outside or inside, with a band of doubt round the wall. A single line at the wall's own
  distance failed: pressed against the field from outside, the player's body already stood
  within it, counted as inside, and the wall went soft and let them through (18 Nov, in the
  preview). So the state only changes clearly away from the wall, and holds in between.
*/
const keptOutside = new Map<string, boolean>()
/*
  Where the steal step leads: the nearest storey of a neighbour that can be robbed right now.

  It was the nearest base with anything on a shelf, sentries or not: on 16 Dec 2026 a newcomer tried
  five times, was shot five times within a second, lost 103,314 coins and left. So a base counts only
  if it is open to this player (no lock, no ban, no newcomer protection), and only by a storey that
  holds a piece and no turret. Which storey, and why never a guarded one, is in shared/raid-guide.ts.
  A red GUARDED plate on the button was tried and turned down the same day (founder, 17 Dec 2026:
  with many bases standing, some of them unguarded, the guide is enough).
*/
/**
 * `at`: where the beacon stands, the foot of a ramp on the way or the storey itself. `up`: while that
 * storey is still over the player, where the head arrow points, nose up: that foot, then up the ramp.
 */
export type RaidPoint = { at: Vector3; up: Vector3 | null }
/** Looked up five times a second at most: the arrow asks every frame, and it walks every base. */
const RAID_LOOKUP_MS = 200
let raidPoint: RaidPoint | null = null
let raidHeld: RaidSpot | null = null
let raidLookedUp = 0
/** Null when no storey of the street is open to this player. */
export function raidTarget(): RaidPoint | null {
  if (Date.now() - raidLookedUp >= RAID_LOOKUP_MS) { raidLookedUp = Date.now(); raidPoint = findRaidPoint() }
  return raidPoint
}
function findRaidPoint(): RaidPoint | null {
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null) return null
  const now = serverNow()
  const mine = myClientAddress()
  const spots: Array<RaidSpot & { x: number; z: number }> = []
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    const id = p.ownerId.toLowerCase()
    if (id === mine || Number(p.newcomerUntil) > now || Number(p.lockedUntil) > now || (keptOut.get(id) ?? 0) > Date.now()) continue
    const storey = openStorey(p.items, p.sentryFloors, SLOTS_PER_FLOOR, VIDE)
    const t = storey < 0 ? null : Transform.getOrNull(e)
    if (t === null) continue
    spots.push({ id, storey, x: t.position.x, z: t.position.z, d: Math.hypot(t.position.x - me.position.x, t.position.z - me.position.z) })
  }
  const chosen = chooseRaid(spots, raidHeld)
  raidHeld = chosen
  if (chosen === null) return null
  // The player in the base's own frame: a half turn is its own inverse, so the same call goes both ways.
  const here = orientToBase(chosen.z, me.position.x - chosen.x, me.position.z - chosen.z)
  const inside = Math.max(Math.abs(here.dx), Math.abs(here.dz)) <= BASE_SIDE / 2
  const onRamp = inside && here.dx > BASE_SIDE / 2 - STAIRWELL_WIDTH && Math.abs(here.dz) <= RAMP_RUN / 2
  const height = inside ? (me.position.y - SLAB_THICKNESS) / FLOOR_HEIGHT : 0
  const leg = raidLeg(chosen.storey, storeyReached(height, onRamp))
  const spot = leg.ramp ? rampFoot(leg.storey) : amongShelves(leg.storey)
  const atFoot = leg.ramp && inside && Math.hypot(here.dx - spot.dx, here.dz - spot.dz) < RAID_FOOT_M
  const world = (p: { dx: number; dy: number; dz: number }): Vector3 => {
    const o = orientToBase(chosen.z, p.dx, p.dz)
    return Vector3.create(chosen.x + o.dx, p.dy, chosen.z + o.dz)
  }
  const up = !stillBelow(chosen.storey, height) ? null : world(onRamp || atFoot ? rampTop(Math.floor(height + 0.15)) : spot)
  return { at: world(spot), up }
}
/** Whether the wall of a base closed to this player holds them: it does once they stand outside, and not before. */
function heldOutside(ownerId: string, baseX: number, baseZ: number, floors: number): boolean {
  const key = ownerId.toLowerCase()
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null) return false
  const half = BASE_SIDE / 2 + SHIELD_MARGIN
  const d = Math.max(Math.abs(me.position.x - baseX), Math.abs(me.position.z - baseZ))
  const above = me.position.y > floors * FLOOR_HEIGHT + 1.2
  let outside = keptOutside.get(key) ?? d >= half
  if (above || d > half + 0.3) outside = true
  else if (d < half - 0.8) outside = false
  keptOutside.set(key, outside)
  return outside
}

/*
  A wall that stops you says why, for as long as you touch it (founder, 18 and 20 Nov 2026).

  Pressed against a base's force field or its glass, the player reads one short line: whose base,
  and for how long. Without it a wall that lets others through and not you reads as a bug. It
  first came as a four-second toast, so it stayed on screen after the player had stepped back;
  the founder wants it to go the moment the contact ends. So the line is held only while the
  player stands against the wall, refreshed every frame, and withdrawn on the first frame they
  are not.
*/
let wallLine: string | null = null
/** Counted in frames, not milliseconds: a phone at fifteen frames a second must not blink the line. */
let wallFrame = 0
let wallTouchedFrame = -1
function warnAtWall(ownerId: string, baseX: number, baseZ: number, floors: number, text: () => string): void {
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null) return
  const half = BASE_SIDE / 2 + SHIELD_MARGIN
  const d = Math.max(Math.abs(me.position.x - baseX), Math.abs(me.position.z - baseZ))
  if (d < half - 0.1 || d > half + 0.7 || me.position.y > floors * FLOOR_HEIGHT + 0.6) return
  const line = text()
  // A line whose countdown ticked over replaces the old one rather than stacking under it.
  if (wallLine !== null && wallLine !== line) unqueue(wallLine)
  alerter(line, '#ffd166', 600)
  wallLine = line
  wallTouchedFrame = wallFrame
}
/** Once a frame, before the bases are walked: no contact during the last frame, no line. */
function releaseWallLine(): void {
  wallFrame += 1
  if (wallLine === null || wallTouchedFrame >= wallFrame - 1) return
  unqueue(wallLine)
  wallLine = null
}

function expulser(base: Vector3, floors: number, toast = 'SEALED  ·  you were pushed out'): void {
  const moi = Transform.getOrNull(engine.PlayerEntity)
  if (moi === null) return
  const dx = Math.abs(moi.position.x - base.x), dz = Math.abs(moi.position.z - base.z)
  const dedans = dx <= BASE_SIDE / 2 + 0.6 && dz <= BASE_SIDE / 2 + 0.6 && moi.position.y <= floors * FLOOR_HEIGHT + 1
  if (!dedans) return
  const o = orientToBase(base.z, 0, BASE_SIDE / 2 + 2.5)
  const porte = Vector3.create(base.x + o.dx, 0.3, base.z + o.dz)
  if (moveTo('expulsion', porte, Vector3.create(base.x, 2, base.z)) && toast !== '') {
    alerter(toast, '#ffd166', TOAST.warning)
  }
}

/*
  A tower that folds takes its upper storeys away from under whoever stands in them.

  The founder stood at the top of his tower when he bought the super base and found himself
  outside the map (23 Dec 2026, 18:01 to 18:03 UTC: « j'etais dans ma base, en haut et j'ai
  achete la superbase et ca m'a teleporte hors des limites du jeu »). The fold dropped him some
  forty metres with his camera taken by the cutscene, and the fall was the only thing in the
  fold that could carry a body: a glider opened on the way down travels at six metres a second
  for as long as the descent lasts, and the safety net cannot fetch anyone back once they are
  outside the parcels, because the engine moves a player only from inside the scene.
  So before the storeys go, whoever stands in one of them is set down at the door, on the
  ground: the owner under the cutscene, which hides the move, and any visitor too.
*/
function setDownBeforeFold(base: Vector3, keptFloors: number): void {
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null) return
  const reach = BASE_SIDE / 2 + 2
  const inTower = Math.abs(me.position.x - base.x) <= reach && Math.abs(me.position.z - base.z) <= reach
  if (!inTower || me.position.y <= keptFloors * FLOOR_HEIGHT - 0.5) return
  const o = orientToBase(base.z, 0, BASE_SIDE / 2 + 2.5)
  moveTo('fold', Vector3.create(base.x + o.dx, 0.3, base.z + o.dz), Vector3.create(base.x, 2, base.z))
}

/** Put the player out at the door of this owner's base, if they stand inside it (a trap's or a sentry's catch). An empty toast says nothing. */
export function expelFromBaseOf(ownerId: string, toast: string): void {
  const id = ownerId.toLowerCase()
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== id) continue
    const t = Transform.getOrNull(e)
    if (t !== null) expulser(Vector3.create(t.position.x, 0, t.position.z), p.floors, toast)
    return
  }
}

/*
  The lock post, in the owner's own base and nowhere else.

  A plain green disc on the floor said "step here" and nothing about a shield (owner, 4 Sep).
  Norman's rule for a control whose effect is not obvious from its shape: give it a
  SIGNIFIER, and label it when the signifier alone is ambiguous. The reference does exactly
  that: its lock is a labelled button standing in the base, with its timer on it. So this is
  a short post with the shield emblem the shop already uses for defence, and one line under
  it that says what a tap does and how long the state lasts: LOCK BASE, LOCKED 0:43, READY IN
  1:50. Text, but on the object and only the necessary word, which is the genre's own choice.

  Owner only: nobody else can press it, so nobody else needs to see it. Three drawn objects
  (post, emblem, line) plus an invisible collider that takes the tap; the emblem and the line
  turn to face whoever looks. Colour carries the state before the word is read: the emblem
  glows when ready, burns brighter while sealed, greys out while recharging.
*/
/** From which rarity a piece wears a crown of rays: Epic (4), Legendary, Mythic. */
const RAYS_MIN_RARITY = 4
/** From which rarity a piece floats above its pad, and by how much (metres). */
const FLOAT_MIN_RARITY = 6
const FLOAT_AMPLITUDE = 0.22
/*
  The padlock on the post is a VOLUME (tools/model/build-lock.py), with the button glyph's
  proportions so the two still answer each other. The glyph on a floating plane matched the
  button and clashed with the venue, where everything but text is a body (owner, 4 Sep).
  Its state is a gesture: shackle raised while the lock is ready, seated while the base is
  sealed; smaller and still while it recharges. Two files, one object, swapped by `src`.
  Bigger since 9 Dec 2026: it stays on its post, at 1.8 times its first size, so it reads
  from the door (founder: « le cadenas doit revenir sur son pilone, juste le faire plus gros »).
*/
const LOCK_OPEN = 'assets/toy/lock-open.glb'
const LOCK_SHUT = 'assets/toy/lock-shut.glb'
const LOCK_PADLOCK_SCALE = 1.8
/** The padlock's foot above the slab: just over the post's top (0.24 + 1.0). */
const LOCK_PADLOCK_Y = 1.32
const LOCK_SPIN_MS = 9000
/** How close to the post the contextual button takes the lock over from the tap. */
const LOCK_POST_REACH = 2.2
let lockPost: Entity | null = null
let lockEmblem: Entity | null = null
let lockLine: Entity | null = null
let lockTap: Entity | null = null
let lockParent: Entity | null = null
let lockState = ''
let lockLineText = ''
let lockPostWorld: Vector3 | null = null

/** Standing at the lock post, with the lock ready: the contextual button offers LOCK BASE. */
export function lockPostInReach(): boolean {
  if (lockPostWorld === null || lockState !== 'ready') return false
  const moi = Transform.getOrNull(engine.PlayerEntity)
  if (moi === null) return false
  return Math.hypot(moi.position.x - lockPostWorld.x, moi.position.z - lockPostWorld.z) <= LOCK_POST_REACH
}

/** Where my own lock post stands, for the beacon of the Lock step; null before it is drawn. */
export function lockPostPoint(): Vector3 | null { return lockPostWorld }

function mmss(s: number): string { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/*
  THE GATE (founder, 9 Dec 2026, boards validated). A sealed base is read from the street at the
  door a thief walks to: the portcullis drops into the doorway and the time left shows under the
  lintel. The red glass round the building stays the seal (founder, 18 and 20 Nov); the bars say
  the same thing in the shape every player reads as "shut". The padlock stays on its post inside,
  bigger (founder, same day). Cost: the bars and the text, only while the base is sealed.
*/
/** "0:39", "12:05", and past the hour "2h 51" (a seal lasts up to hours: 171:46 read as a clock gone wrong). */
function gateClock(s: number): string {
  if (s < 3600) return mmss(s)
  const m = Math.floor(s / 60)
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}`
}
function tenirLaPorte(v: View, sealedUntil: number, now: number): void {
  const sealed = sealedUntil > now
  const etat = sealed ? `s|${gateClock(Math.ceil((sealedUntil - now) / 1000))}` : 'o'
  if (etat === v.vuPorte) return
  const avant = v.vuPorte
  v.vuPorte = etat
  if (avant === '' || avant.startsWith('s') !== sealed) {
    const tb = Transform.getMutableOrNull(v.gateBars)
    if (tb !== null) tb.scale = sealed ? Vector3.One() : Vector3.Zero()
  }
  const t = TextShape.getMutableOrNull(v.gateTime)
  if (t !== null) t.text = sealed ? etat.slice(2) : ''
}

let lockHex = ''
function tenirLePave(racine: Entity, lockedUntil: number, hex: string, skin: number): void {
  const now = Date.now()
  if (lockPost === null || lockParent !== racine) {
    for (const e of [lockPost, lockEmblem, lockLine, lockTap]) if (e !== null) engine.removeEntity(e)
    lockPostWorld = null
    lockParent = racine
    lockState = ''
    lockLineText = ''
    /*
      In the front corner away from the stairwell: the stairwell and the elevator take the
      +x side, the pedestals the middle, the doorway the centre of +z. This corner is the
      one square nothing else uses, and it is the first thing met after the door (owner,
      4 Sep: "a corner not used by the elevator").
    */
    /*
      Two frames, not one. The post is a CHILD of the base root, and the root of a base
      north of the belt is already turned half a turn (`baseFacing`), so the child takes the
      corner in the base's OWN frame, the same numbers whichever side it stands. Only the
      world point used for reach goes through `orientToBase`. Mirroring both put the post
      of every north base in the back corner by the stairwell, inside the sentry's body:
      "I cannot see the shield activator in my base" (owner, 4 Sep).
    */
    const rt = Transform.getOrNull(racine)
    const dx = -BASE_SIDE / 2 + 1.3
    const dz = BASE_SIDE / 2 - 1.3
    const o = orientToBase(rt?.position.z ?? 0, dx, dz)
    const y = SLAB_THICKNESS
    lockPostWorld = rt === null ? null : Vector3.create(rt.position.x + o.dx, rt.position.y + y, rt.position.z + o.dz)
    lockPost = engine.addEntity()
    Transform.create(lockPost, { parent: racine, position: Vector3.create(dx, y + 0.5, dz), scale: Vector3.create(0.3, 1.0, 0.3) })
    MeshRenderer.setBox(lockPost)
    lockHex = ''
    lockEmblem = engine.addEntity()
    const k = LOCK_PADLOCK_SCALE
    Transform.create(lockEmblem, { parent: racine, position: Vector3.create(dx, y + LOCK_PADLOCK_Y, dz), scale: Vector3.create(k, k, k) })
    GltfContainer.create(lockEmblem, { src: LOCK_OPEN, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    lockLine = engine.addEntity()
    Transform.create(lockLine, { parent: racine, position: Vector3.create(dx, y + 2.6, dz), scale: Vector3.create(0.5, 0.5, 0.5) })
    Billboard.create(lockLine, { billboardMode: BillboardMode.BM_Y })
    TextShape.create(lockLine, { text: '', fontSize: 2.6, textColor: Color4.White(), ...LISIBLE_3D })
    // The tap lands on a tall invisible box around the whole post, easier to hit than a plane.
    lockTap = engine.addEntity()
    Transform.create(lockTap, { parent: racine, position: Vector3.create(dx, y + 1.2, dz), scale: Vector3.create(1.0, 2.4, 1.0) })
    MeshCollider.setBox(lockTap, ColliderLayer.CL_POINTER)
  }
  // The post is cut from the base's own material: the skin's metal or the owner's accent,
  // like the pillars and the kerb, so it belongs to the building (owner, 4 Sep).
  if (hex !== lockHex) {
    lockHex = hex
    Material.setPbrMaterial(lockPost as Entity, estMetal(skin) ? metalMaterial(hex, skin) : plastic(hex, 0.25))
  }
  const locked = lockedUntil > now
  // The recharge is the SERVER's word on the button (wallet tick), not the base's lock date:
  // the grace on arrival and a sentry's lock seal the door without spending the button.
  const readyAt = now + theftView.rechargeSec * 1000
  const recharging = !locked && theftView.rechargeSec > 0
  const state = locked ? 'locked' : recharging ? 'recharging' : 'ready'
  if (state !== lockState) {
    lockState = state
    const g = GltfContainer.getMutableOrNull(lockEmblem as Entity)
    if (g !== null) g.src = state === 'ready' ? LOCK_OPEN : LOCK_SHUT
    const te = Transform.getMutableOrNull(lockEmblem as Entity)
    if (te !== null) { const k = (recharging ? 0.75 : 1) * LOCK_PADLOCK_SCALE; te.scale = Vector3.create(k, k, k) }
    if (recharging) {
      if (Tween.has(lockEmblem as Entity)) { Tween.deleteFrom(lockEmblem as Entity); TweenSequence.deleteFrom(lockEmblem as Entity) }
    } else spinLoop(lockEmblem as Entity, LOCK_SPIN_MS)
    PointerEvents.createOrReplace(lockTap as Entity, {
      pointerEvents: [{
        eventType: PointerEventType.PET_DOWN,
        eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: locked ? 'Base locked' : recharging ? 'Lock recharging' : `Lock base  \u00b7  ${Math.round(LOCK_FREE_MS / 1000)} s` }
      }]
    })
  }
  // The line under the emblem: what a tap does, or how long the current state lasts.
  const ligne = locked ? `LOCKED ${mmss(Math.ceil((lockedUntil - now) / 1000))}`
    : recharging ? `READY IN ${mmss(Math.ceil((readyAt - now) / 1000))}`
    : 'LOCK BASE'
  if (ligne !== lockLineText) {
    lockLineText = ligne
    const tl = TextShape.getMutableOrNull(lockLine as Entity)
    if (tl !== null) {
      tl.text = ligne
      tl.textColor = locked ? Color4.fromHexString('#7cd4ffff') : recharging ? Color4.fromHexString('#9aa3adff') : Color4.fromHexString('#a8e86eff')
    }
  }
  if (clicMonde(lockTap as Entity)) lockBase()
}

/** One pedestal: a small box under the floor until something stands on it, with the steal handle. */
function createPedestal(racine: Entity, k: number): Entity {
  const o = engine.addEntity()
  const d = slotPosition(k)
  Transform.create(o, {
    parent: racine,
    position: Vector3.create(d.dx, -5, d.dz),
    scale: Vector3.create(0.45, 0.45, 0.45)
  })
  /*
    Pas de boite: un socle vide ne dessine rien.

    Il en portait une, cinq metres sous le sol, invisible, et le client la comptait quand meme
    comme un objet rendu, un materiau, un appel de dessin: six par etage, pour rien, sur
    toutes les bases de la carte (mesure du 2 Sep). La piece posee arrive avec son propre
    modele et son socle; la silhouette du Secret se construit en enfants. Rien ici n'a besoin
    d'un maillage sur l'entite elle-meme. Le collider de pointeur, lui, reste: il n'est pas
    rendu.
  */
  // Pointer only: a toy on a shelf is clicked, never walked into. And on a phone not even
  // that: the contextual button takes the pedestal in front of the player (`padEnFace`),
  // so a handset carries no collider per displayed toy at all (tester's ask, 30 Aug).
  if (!isMobile()) {
    MeshCollider.setBox(o, ColliderLayer.CL_POINTER)
    PointerEvents.create(o, {
      pointerEvents: [
        { eventType: PointerEventType.PET_DOWN, eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: 'Steal' } }
      ]
    })
  }
  return o
}

/*
  Quand chaque socle lachera sa prochaine piece. Un minuteur PAR SOCLE, pas un par base.

  La portee est ce qui tient le cout, et elle est volontairement drastique. Sa propre base
  seulement: c'est au proprietaire qu'il faut apprendre que ses pieces rapportent, et une
  place de soixante batiments n'a pas a cracher de la monnaie partout. A portee seulement,
  parce que dehors on n'a pas besoin de le voir. Et l'etage ou l'on se tient seulement, parce
  qu'une tour de douze etages en a soixante-douze, dont on n'en voit jamais que six.

  Il en resulte six socles au plus, donc huit emplacements dans `gains.ts` suffisent, et
  l'affichage ne depend plus d'un rythme invente pour un budget.
*/
const rythmeSocle = new Map<number, number>()
/*
  Quand la base emettra sa prochaine piece, pour ne pas parcourir ses socles avant.

  La fonction lisait les soixante-douze emplacements a chaque image, et n'y trouvait quelque
  chose a faire que trois fois par seconde: a soixante images, cinquante-sept parcours sur
  soixante ne servaient a rien. Tant que la portee valait quarante-cinq metres le gaspillage
  restait rare; en la portant a cent vingt on le rendrait permanent. Un seul nombre par base
  suffit: l'echeance la plus proche de ses socles.
*/
const prochainGain = new Map<number, number>()
const GAIN_PERIODE_MS = 3000
/*
  Quarante-cinq metres, et TOUS les etages, y compris ceux au-dessus de soi.

  La portee valait vingt-six et l'emission etait limitee a l'etage ou l'on se tient. Depuis que
  la balise a ete retiree, ce sont ces pieces qui disent "cette base est la tienne", et un
  repere qu'on ne voit qu'a vingt-six metres et sur un seul niveau ne remplit pas ce role
  (proprietaire, 7 Sep). Une tour qui paie sur toute sa hauteur se reconnait de loin, et c'est
  precisement ce qu'on lui demande.
*/
/*
  IL N'Y A PLUS DE PORTEE DU TOUT, ET C'EST LA SEULE FACON D'ETRE SUR.

  Trois reglages successifs (26, 45, 70, 120 m) et le proprietaire retrouvait la limite a chaque
  fois. La raison n'etait pas la valeur: c'est qu'une limite EXISTAIT, et qu'un joueur qui recule
  finit toujours par tomber dessus.

  Pire, elle n'etait meme pas ronde. La garde comparait une distance de MANHATTAN, |dx| + |dz|,
  quand tout le reste de ce fichier utilise `Math.hypot`. Manhattan vaut jusqu'a 1,41 fois la
  vraie distance selon l'orientation, donc le mur etait un LOSANGE: coupure a 120 m plein nord et
  a 85 m en diagonale. Tourner autour de sa base a distance constante allumait et eteignait les
  pieces. Ce defaut etait la depuis la premiere version et j'ai regle la valeur trois fois sans
  jamais regarder la formule.

  Supprimee. La piece est emise quelle que soit la distance et c'est l'OEIL qui coupe: elle
  plafonne a 1,8 fois sa taille des trente-quatre metres, puis retrecit en 1/D jusqu'a passer
  sous le pixel. Aucun nombre a regler, aucune limite a trouver.

  Ce que ca coute: rien. Le raccourci `prochainGain` ci-dessous fait sortir la fonction avant de
  lire quoi que ce soit tant qu'aucun socle n'est du, donc la boucle tourne trois fois par
  seconde au lieu de soixante, portee ou pas. Le pool de `gains.ts` tient huit entites fixes et
  n'a qu'UN seul appelant dans tout le depot, celui-ci: personne ne se dispute ses places, et une
  piece emise trop loin pour etre vue ne prend celle de personne.
*/
const GAIN_DEBIT_MAX = 3

/*
  Where the coins that wait with the pot hang: over each occupied, visible piece of your base, in
  world coordinates at the top of the piece, the point the rising coin starts from. Four times a
  second is enough: a piece moves only when it is shelved, taken or stolen.
*/
let potSlotsAt = 0
function potSlotsDeBase(v: View, p: { items: readonly number[] }): void {
  const now = Date.now()
  if (now - potSlotsAt < 250) return
  potSlotsAt = now
  const rt = Transform.getOrNull(v.racine)
  if (rt === null) return
  const slots: Array<{ key: number; x: number; y: number; z: number; floorY: number; rarity: number }> = []
  for (let k = 0; k < p.items.length; k++) {
    const code = p.items[k]
    if (code === undefined || code === VIDE) continue
    const ent = v.items[k]
    const socle = ent === undefined ? null : Transform.getOrNull(ent)
    if (socle === null || socle.scale.x <= 0) continue
    const o = orientToBase(rt.position.z, socle.position.x, socle.position.z)
    slots.push({ key: k, x: rt.position.x + o.dx, y: socle.position.y + socle.scale.y * 0.5, z: rt.position.z + o.dz, floorY: rt.position.y + slotPosition(k).dy, rarity: rarityOf(code) })
  }
  syncPotSlots(slots)
}

function emissionsDeBase(v: View, p: { items: readonly number[] }): void {
  const rt = Transform.getOrNull(v.racine)
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (rt === null || me === null) return
  // La VRAIE distance, pas celle de Manhattan: elle ne sert plus qu'a dimensionner la piece,
  // et une taille qui dependrait de l'orientation se verrait.
  const dist = Math.hypot(me.position.x - rt.position.x, me.position.z - rt.position.z)
  const now = Date.now()
  // Rien n'est du: on sort avant de lire quoi que ce soit. C'est le cas de la grande majorite
  // des images, et c'est ce qui rend la portee de cent vingt metres gratuite.
  const cleBase = v.racine as unknown as number
  if (now < (prochainGain.get(cleBase) ?? 0)) return
  /*
    La piece grossit avec l'eloignement, sinon la portee ne sert a rien.

    Douze centimetres a quarante metres ne couvrent plus un pixel: etendre la portee sans
    compenser la taille aurait ajoute du travail pour rien. La compensation ne demarre qu'au
    -dela de huit metres, pour que la piece vue de pres reste exactement celle qui a ete reglee
    hier ("fait les juste un plus petites"), et elle est plafonnee a trois fois pour que ca
    reste une piece et pas un panneau. Elle ne rend pas la taille apparente constante, ce qui
    donnerait des pieces d'un metre: elle maintient un reflet visible, ce qui est le role
    demande.
  */
  /*
    LE PREMIER REGLAGE ETAIT TROP FORT (proprietaire, 7 Sep: "l'effet est trop exagere, ca fait
    bizarre"). Plafond a 3,2, soit une piece 220 % plus grosse au bout du terrain, et une rampe
    qui demarrait des huit metres. Une compensation de distance doit se SENTIR sans se VOIR: des
    qu'on la remarque, elle cesse d'etre une correction optique et devient un effet.

    Donc rien avant dix metres, une rampe deux fois plus douce, plafond a 1,8. La piece la plus
    lointaine est 80 % plus grosse au lieu de 220 %, ce qui suffit a la garder visible sans qu'on
    puisse dire qu'elle a change de taille.
  */
  const grossir = Math.min(1.8, 1 + Math.max(0, dist - 10) / 30)
  // Combien de socles paient, pour savoir a quel rythme chacun peut le faire.
  let occupes = 0
  for (const c of p.items) if (c !== VIDE) occupes += 1
  if (occupes === 0) return
  const intervalle = Math.max(GAIN_PERIODE_MS, (occupes / GAIN_DEBIT_MAX) * 1000)

  // La plus proche echeance rencontree: elle devient le laissez-passer de la base.
  let prochaine = Infinity
  for (let k = 0; k < p.items.length; k++) {
    const code = p.items[k]
    if (code === undefined || code === VIDE) continue
    const ent = v.items[k]
    if (ent === undefined) continue
    const socle = Transform.getOrNull(ent)
    if (socle === null || socle.scale.x <= 0) continue
    /*
      Chaque socle sur son propre minuteur, decale de ses voisins.

      Sans decalage les six partent sur la meme image et l'etagere fait une bouffee au lieu
      d'une production. Le decalage est deterministe, tire de l'indice du socle: c'est la
      seule contrainte imposee au rythme, tout le reste est le meme pour tout le monde.
    */
    const cle = (v.racine as unknown as number) * 64 + k
    // Une vue recyclee laisse ses cles derriere elle. Elles ne peuvent pas s'accumuler sans
    // fin: au-dela d'un plafond large, on repart de zero, ce qui ne coute qu'un decalage de
    // rythme sur un cycle.
    if (rythmeSocle.size > 512) rythmeSocle.clear()
    const du = rythmeSocle.get(cle)
    if (du === undefined) {
      /*
        Le decalage se prend sur le NOMBRE D'OR, pas sur la longueur du tableau.

        Il valait `k / p.items.length`, et ce tableau porte TOUS les emplacements de la tour,
        soixante-douze sur douze etages. Six objets s'y repartissaient donc sur un douzieme de
        la periode: ils partaient quasiment ensemble et le proprietaire a vu juste (7 Sep, "on
        voit pas assez la difference"). La partie fractionnaire des multiples du nombre d'or
        remplit l'intervalle regulierement quel que soit le nombre d'objets, ce qui est
        exactement la propriete qu'on cherche ici.
      */
      const phase = (k * 0.6180339887) % 1
      const quand = now + Math.round(phase * intervalle)
      rythmeSocle.set(cle, quand)
      if (quand < prochaine) prochaine = quand
      continue
    }
    if (now < du) { if (du < prochaine) prochaine = du; continue }
    /*
      L'intervalle est TIRE, il n'est pas une periode.

      Le decalage entre socles ne suffit pas: six emissions parfaitement regulieres restent un
      metronome, chaque socle battant sa mesure a la seconde pres. Un tiers de variation casse
      la mesure sans rendre l'attente imprevisible, et c'est la meme correction que la
      "humanisation" d'un sequenceur, qui existe pour la meme raison: une quantification
      parfaite s'entend comme une machine.
    */
    const suivant = now + Math.round(intervalle * (0.72 + Math.random() * 0.56))
    rythmeSocle.set(cle, suivant)
    if (suivant < prochaine) prochaine = suivant
    // Monde: la racine ne porte qu'une rotation autour de Y et aucune echelle. On passe par
    // `orientToBase`, la meme fonction que tout le reste du depot, plutot que de reecrire le
    // demi-tour a la main: deux calculs du meme changement de repere finissent toujours par
    // diverger (la rampe dessinee d'un cote et marchable de l'autre, 3 Sep).
    const o = orientToBase(rt.position.z, socle.position.x, socle.position.z)
    /*
      Elle part du SOMMET de sa piece, pas d'un point en l'air au-dessus.

      La hauteur valait 1,15 fois la taille de l'objet, soit les deux tiers de sa hauteur
      AU-DESSUS de sa tete: la piece naissait detachee de ce qu'elle annonce, et sur une piece
      haute elle finissait sa montee dans le plafond de l'etage (proprietaire, 7 Sep). L'entite
      du socle porte l'objet a son CENTRE et son echelle est sa hauteur, donc son sommet est a
      la moitie de l'echelle, et un doigt d'air au-dessus suffit a ce qu'elle s'en detache.
    */
    // It climbs into the coin that waits over this piece, when there is one (pot-coins.ts).
    const haut = potCoinHeight(k)
    const slotIndex = k
    emettreGain(Vector3.create(
      rt.position.x + o.dx,
      socle.position.y + socle.scale.y * 0.5 + 0.12,
      rt.position.z + o.dz
    ), rarityOf(code), grossir, haut === null ? null : { y: haut, onLand: () => potCoinLanded(slotIndex) })
  }
  prochainGain.set(cleBase, prochaine === Infinity ? now + GAIN_PERIODE_MS : prochaine)
}

function createView(x: number, z: number, mods: { accent: string; climb: string; verre: string }, teinte: string, loin = false): View {
  // One root at the centre, turned so the door faces the belt; everything below is local to it.
  const racine = engine.addEntity()
  Transform.create(racine, { position: Vector3.create(x, 0, z), rotation: Quaternion.fromEulerDegrees(0, baseFacing(z) === -1 ? 180 : 0, 0) })
  parentCourant = racine
  const plinth = bloc(0, 0.06, 0, PLINTH_SIDE, 0.12, PLINTH_SIDE, TOY.plinth)
  Material.setPbrMaterial(plinth, plastiqueMoule(TOY.plinth, PLINTH_SIDE, PLINTH_SIDE))

  /*
    Only the ground floor is built here; the rest appear when they are bought.

    Every base used to create all of its possible floors at once, hidden by a zero scale.
    That was affordable at three. At eight, with sixty bases on screen, it is several
    thousand entities standing in for buildings nobody has earned, paid for in scene budget
    and in network traffic the moment anyone walks in. Floors are added in the update below
    as the plot reports them, so an unreached floor costs exactly nothing.
  */
  const floors: Floor[] = [buildFloor(0, 0, 0, mods, teinte, loin)]

  const ascenseur = engine.addEntity()
  Transform.create(ascenseur, {
    parent: racine,
    // In the corner, at the foot of the ramp, out of the walking path (tester's placement, 28 Aug).
    position: Vector3.create(ASC_X, FLOOR_HEIGHT / 2, ASC_Z),
    scale: Vector3.create(0.5, FLOOR_HEIGHT, 0.5)
  })

  const door = engine.addEntity()
  Transform.create(door, {
    parent: racine,
    position: Vector3.create(0, (MAX_FLOORS * FLOOR_HEIGHT) / 2, 0),
    scale: Vector3.create(0, 0, 0)
  })
  const lift = engine.addEntity()
  Transform.create(lift, { parent: racine, position: Vector3.create(ASC_X, 0, ASC_Z), scale: Vector3.Zero() })
  const gateBars = engine.addEntity()
  Transform.create(gateBars, { parent: racine, position: Vector3.create(0, 0, BASE_SIDE / 2), scale: Vector3.Zero() })
  const gateTime = engine.addEntity()
  Transform.create(gateTime, {
    parent: racine,
    position: Vector3.create(0, 2.75, BASE_SIDE / 2 + 0.45),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0)
  })
  // The glass of a sealed base, beside the force field of a base closed to one player (see the shield pass).
  const glass = engine.addEntity()
  Transform.create(glass, {
    parent: racine,
    position: Vector3.create(0, (MAX_FLOORS * FLOOR_HEIGHT) / 2, 0),
    scale: Vector3.create(0, 0, 0)
  })
  // A shield you can walk through is a lie. It had a renderer and no collider, so it
  // looked like a wall and stopped nothing.
  /*
    The plinth answers to nothing, so it offers nothing.

    It carried a pointer event reading "Leave a gift", from the days when giving meant
    clicking somebody's base with an item selected. That mechanic went when carrying arrived,
    the handler with it, and this was left behind: a hover text promising an action nobody can
    take. An affordance that lies is worse than none, because the player who tries it learns
    the interface is not to be trusted.
  */


  // A base reads like a belt crate: what it earns in green above who owns it in white,
  // both outlined so they hold over sky, grass or a wall. One TextShape carries one colour,
  // which is why this is two entities and not two lines of one.
  const gain = engine.addEntity()
  Transform.create(gain, { position: Vector3.create(x, FLOOR_HEIGHT + 1.82, z), scale: Vector3.create(0.75, 0.75, 0.75) })
  Billboard.create(gain, { billboardMode: BillboardMode.BM_Y })

  const label = engine.addEntity()
  Transform.create(label, { position: Vector3.create(x, FLOOR_HEIGHT + 1.15, z), scale: Vector3.create(0.75, 0.75, 0.75) })
  Billboard.create(label, { billboardMode: BillboardMode.BM_Y })
  // Whose base, and its state, readable from the street in both detail levels: a text costs the
  // phone no material, so the owner's name is the cheapest legibility there is (owner, 5 Sep).
  TextShape.create(label, { text: '', fontSize: 3, textColor: Color4.White(), ...LISIBLE_3D })

  /*
    The reference writes the owner on the building itself: a sign over the entrance, facing
    the belt everyone walks, part of the facade rather than a satellite. The floating pair
    used to hang at the FULL possible height, twenty-two metres up on a one-storey base:
    correct for nobody. It now rides just above what is actually built (adjusted with the
    storeys, below), and this plate answers "whose is this" from the street.
  */
  const plaque = engine.addEntity()
  Transform.create(plaque, {
    parent: racine,
    // Well clear of the glass. The anchor sat one centimetre off the pane, and the navy
    // plate hangs at +0.05 LOCAL, which the half-turn below sends TOWARD the wall: the
    // sign was inside the glazing (owner, 1 Sep: "fondu dans la vitre"). A hand's width
    // of air keeps plate and letters in front of the reflections.
    position: Vector3.create(0, SIGN_HEIGHT, BASE_SIDE / 2 + SIGN_OFFSET),
    // A TextShape reads correctly from its local -z side, so unrotated over the door it
    // greeted the street with MIRRORED letters (owner, 1 Sep). Half a turn faces it out.
    rotation: Quaternion.fromEulerDegrees(0, 180, 0),
    scale: Vector3.create(0.9, 0.9, 0.9)
  })
  // The sign behind the name: the HUD's own navy plate, so the facade speaks the same UI
  // language as the buttons. A child, so it turns and dies with the text.
  const enseigne = engine.addEntity()
  Transform.create(enseigne, {
    parent: plaque,
    position: Vector3.create(0, 0.02, 0.05),
    scale: Vector3.create(5.1, 1.28, 1)
  })
  // A shared file on every level, near or far (tools/model/build-glyphs.py, founder 19 Nov 2026):
  // the sign stands on every base and never appears on the way in. Alpha tested, like before.
  GltfContainer.create(enseigne, { src: 'assets/glyphs/sign.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  /*
    Alpha TEST, not blend. The glazing is alpha blended, and two blended surfaces resolve
    their order per frame by distance: from some angles the wall drew over the sign and
    the plate melted into the glass (owner, 1 Sep, two screenshots). A tested cutout
    writes depth and wins every angle. The texture is the sign's own 4:1 drawing; the
    stretched square panel read as a pill.
  */

  /*
    Pedestals for the ground storey only; the rest are added with the storeys they stand on.
    Every base used to create all seventy-two up front, each with a collider and a pointer
    event, for shelves nobody had bought: sixty bases made four thousand colliders standing in
    for nothing, which is the entity count the workshop said to cut first (28 Aug).
  */
  const items: Entity[] = []
  for (let k = 0; k < SLOTS_PER_FLOOR; k++) items.push(createPedestal(racine, k))
  parentCourant = null
  const v: View = { plinth, label, gain, door, glass, plaque, enseigne, plaqueGlyphes: null, loin, blocks: [], blocksFor: loin ? 'unbuilt' : '', blocksLive: true, blocksMods: mods, blocksLeaving: [], leavingSince: 0, blocksHidden: [], vuLabel: '', vuBouclier: '', vuEnseigne: '', ascenseur, lift, vuLift: '', gateBars, gateTime, vuPorte: '', floors, items, signature: '', sigItems: null, sigSentries: null, ownerId: '', skin: -1, peints: 0, superDress: false, halo: null, couronne: null, superFx: null, superKey: '', superWhole: false, racine, lockSeen: -1 }
  shieldModels(v)
  if (!loin) garnirBase(v)
  return v
}

/** The parts of a base only its full view carries: lift, door, floating texts. The facade sign is on every level. */
function garnirBase(v: View): void {
  /*
    The lift is light on the floor now, not a bar (founder, 9 Dec 2026): lift-N.glb, one mesh and
    one material like the bar it replaces. The box stays, invisible and for the pointer only, so
    the click still lands anywhere on the column and the player can walk into the light.
  */
  MeshCollider.setBox(v.ascenseur, ColliderLayer.CL_POINTER)
  v.vuLift = ''
  GltfContainer.createOrReplace(v.gateBars, { src: 'assets/Models/portcullis.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  TextShape.createOrReplace(v.gateTime, { text: '', fontSize: 3.2, textColor: Color4.fromHexString('#ffd23fff'), ...LISIBLE_3D })
  v.vuPorte = ''
  PointerEvents.createOrReplace(v.ascenseur, {
    pointerEvents: [{ eventType: PointerEventType.PET_DOWN, eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: 'Go up' } }]
  })
  /*
    The shield is a FILE, not a primitive box (tools/model/build-shield.py). Two reasons. The
    engine culls back faces on every material it draws, so a single box was invisible from
    inside the base: the owner sealed his door and saw nothing change through his own windows
    (owner, 5 Sep). The file carries a second, inward-facing shell. And a primitive costs the
    phone one material per base where a shared file costs one for every base at once.
  */
  // createOrReplace, not create: the door is KEPT across the level-of-detail flip and
  // `depouillerBase` never removed this component, so the second dressing of a view that had
  // gone far threw "GltfContainer for N already exists" on every tick and froze the scene
  // (owner, 11 Sep, after moving his base; see memo 598).
  shieldModels(v)
  // A new dressing draws its walls again from the next shield pass, colliders included.
  v.vuBouclier = ''
  TextShape.createOrReplace(v.gain, { text: '', fontSize: 4.4, textColor: VERT, ...LISIBLE_3D })
}

/*
  The two walls of a protected base belong to EVERY level (18 Dec 2026). They were loaded by the
  full dressing alone, so a base that had never been near showed no seal from the street, and
  the red glass appeared as the player walked up (founder, 18 Dec: "j'ai aussi vu clipper le
  bouclier rouge une fois en m'approchant de maniere peu agreable"). Two shared files, 20
  triangles each, at scale zero while the base is open. Created once and never replaced: setting
  the same model again on a base that comes back near reloaded it under the eye.
*/
function shieldModels(v: View): void {
  if (!GltfContainer.has(v.door)) GltfContainer.create(v.door, { src: 'assets/Models/shield.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  if (!GltfContainer.has(v.glass)) GltfContainer.create(v.glass, { src: 'assets/Models/shield-glass.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
}

function depouillerBase(v: View): void {
  for (const e of [v.ascenseur, v.door, v.glass]) {
    if (MeshRenderer.has(e)) MeshRenderer.deleteFrom(e)
    if (MeshCollider.has(e)) MeshCollider.deleteFrom(e)
    if (Material.has(e)) Material.deleteFrom(e)
  }
  if (PointerEvents.has(v.ascenseur)) PointerEvents.deleteFrom(v.ascenseur)
  if (TextShape.has(v.gain)) TextShape.deleteFrom(v.gain)
  for (const e of [v.lift, v.gateBars]) if (GltfContainer.has(e)) GltfContainer.deleteFrom(e)
  if (TextShape.has(v.gateTime)) TextShape.deleteFrom(v.gateTime)
  // The sign stays: it belongs to every level now.
}

/**
 * Switch a view between silhouette and full detail without rebuilding it. Shared models stay;
 * only the extras come and go, per storey and for the base, and a forced structural pass
 * adds or removes the pads, rays, cones and name glyphs that depend on the level.
 */
function retailler(v: View, loin: boolean, mods: { accent: string; climb: string; verre: string }): void {
  const parentAvant = parentCourant
  parentCourant = v.racine
  v.floors.forEach((f, e) => { if (loin) depouillerEtage(f); else garnirEtage(f, 0, 0, e, mods) })
  parentCourant = parentAvant
  if (loin) depouillerBase(v); else garnirBase(v)
  v.loin = loin
  v.signature = ''
  v.vuLabel = ''
  v.vuBouclier = ''
}

function destroyView(v: View): void {
  /*
    The super base's light goes with its base (founder, 25 Dec 2026: a crystal, its pillar, rings
    and shards in a corner of the plaza where no base stands). It hangs from the base's root and
    nothing removed it here, so when a super base left the field its light lost its parent and
    was drawn from the scene's origin: `removeEntity` does not take the children.
  */
  if (v.superFx !== null) { engine.removeEntityWithChildren(v.superFx); v.superFx = null }
  engine.removeEntity(v.plinth)
  for (const e of [v.halo, v.couronne]) if (e !== null) engine.removeEntityWithChildren(e)
  engine.removeEntity(v.label)
  engine.removeEntity(v.gain)
  engine.removeEntityWithChildren(v.plaque)
  engine.removeEntity(v.door)
  engine.removeEntity(v.glass)
  engine.removeEntity(v.ascenseur)
  for (const e of [v.lift, v.gateBars, v.gateTime]) engine.removeEntity(e)
  dropBlocks(v.blocks)
  dropBlocks(v.blocksLeaving)
  for (const e of v.floors) {
    /*
      The ramp goes with its children, because `removeEntity` does not take them.

      Its two handrails are parented to it and stored nowhere, so nothing could reach them
      afterwards: every base that scrolled out of the field left two colliders behind,
      hanging off a parent that no longer existed. `removeEntityWithChildren` is the function
      that exists for exactly this, and combat.ts already uses it for the weapon.
    */
    for (const ent of [e.coque, e.verre, e.accent, e.montee, e.ramp, ...e.sols, ...e.murs, ...e.rails]) {
      taille.delete(ent)
      engine.removeEntity(ent)
    }
    // The sentry and the pedestals carry children of their own: model, silhouette, halo, light.
    // Its light is the pool's and stays alive; only the claim on it goes, before the id can be reused.
    sentryLight(e.sentry, false)
    forgetSentry(e.sentry)
    demolir(e.sentry)
  }
  engine.removeEntity(v.racine)
  // The crown of rays hangs from the base root, keyed by the toy: cleared before the toy goes.
  for (const o of v.items) { clearRays(o); demolir(o) }
}

/**
 * Which base the player is standing in, if any, for the client to offer the right verb.
 *
 * The server checks this again before it moves anything; this is only so the button can read
 * PLACE rather than the player pressing it and being told no.
 */
export function baseIci(): { ownerId: string; mienne: boolean } | null {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return null
  const moi = myClientAddress()
  /*
    The NEAREST base, not the first one the iterator happens to yield.

    Buildings are kept `MIN_BASE_GAP` apart, which is `BASE_SIDE + 4`, and `PLACE_RANGE` is
    `BASE_SIDE / 2 + 2`: twice the reach is exactly the minimum gap. So two neighbours at the
    minimum distance have ranges that meet, and a player standing on the seam was inside both.
    Returning the first match made the verb offered there depend on entity creation order,
    which is to say on nothing the player can see. Whichever one they are actually closer to
    is the only defensible answer.
  */
  let proche: { ownerId: string; mienne: boolean } | null = null
  let distance = PLACE_RANGE
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    const bt = Transform.getOrNull(e)
    if (bt === null) continue
    const dx = t.position.x - bt.position.x, dz = t.position.z - bt.position.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > distance) continue
    distance = d
    proche = { ownerId: p.ownerId, mienne: p.ownerId.toLowerCase() === moi }
  }
  return proche
}

/**
 * Which storey of MY base I am standing on, and what already defends it.
 *
 * Arming happens where you stand, the same rule as putting an item on a shelf. The shop needs
 * to say which floor that is before the button is pressed, because a purchase whose effect
 * depends on your feet has to name what your feet chose.
 */
export function maDefense(): { etage: number; charges: number } | null {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return null
  const moi = myClientAddress()
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== moi) continue
    const bt = Transform.getOrNull(e)
    if (bt === null) return null
    const dx = t.position.x - bt.position.x, dz = t.position.z - bt.position.z
    if (Math.sqrt(dx * dx + dz * dz) > PLACE_RANGE) return null
    const etage = Math.max(0, Math.round(t.position.y / FLOOR_HEIGHT))
    if (etage >= p.floors) return null
    return { etage, charges: p.sentryFloors[etage] ?? 0 }
  }
  return null
}

/**
 * Which pedestal an item would land on, if it were put down right now.
 *
 * The storey comes from where the player is standing, because that is the part that decides
 * anything: `inReach` gates theft on `|dy| <= SAME_STOREY`, so only the same floor is
 * reachable. Within a floor the six pedestals span 7.2 m against a 10 m reach, so which one
 * you pick changes nothing a thief cares about. It is offered anyway, because arranging your
 * own building is worth doing for its own sake and because the marker makes the choice legible
 * before it is made rather than after.
 *
 * Candidates are the indices of that floor, cut to the length of the shelf: an index beyond
 * the end would be a hole, and the shelf is a dense queue. A floor above what the shelf
 * reaches falls back to the top of it.
 */
export function placeTarget(): { ownerId: string; index: number; pos: Vector3 } | null {
  const here = standingStorey()
  if (here === null) return null
  /*
    The nearest FREE pedestal on this storey. A taken one is not a candidate, and a storey
    with none free returns nothing, so the marker vanishes instead of promising a place that
    the server will then route elsewhere.
  */
  const index = nearestPedestal(here, (code) => code === VIDE)
  if (index < 0) return null
  return { ownerId: here.p.ownerId, index, pos: pedestalTop(here, index) }
}

/**
 * The pedestal a swap would take: the nearest one, on a storey of MY base with none free.
 *
 * Null whenever placing down is possible, so the two verbs never compete: a free pedestal always
 * wins. `elsewhere` says whether another storey still has room, which is the difference between
 * "go up" and "this base is full" (ui.tsx, `hint`).
 */
export function swapTarget(): { index: number; code: number; pos: Vector3; elsewhere: boolean } | null {
  const here = standingStorey()
  if (here === null || here.p.ownerId.toLowerCase() !== myClientAddress()) return null
  if (nearestPedestal(here, (code) => code === VIDE) >= 0) return null
  const index = nearestPedestal(here, (code) => code !== VIDE)
  if (index < 0) return null
  return {
    index, code: here.p.items[index], pos: pedestalTop(here, index),
    elsewhere: occupe(here.p.items) < here.p.floors * SLOTS_PER_FLOOR
  }
}

/**
 * The top of the nearest pedestal holding this piece, on the storey of MY base under my feet, or
 * null when I stand elsewhere or the shelf has not shown it yet (secured.ts waits for it).
 */
export function pedestalHolding(code: number): Vector3 | null {
  const here = standingStorey()
  if (here === null || here.p.ownerId.toLowerCase() !== myClientAddress()) return null
  const index = nearestPedestal(here, (c) => c === code)
  return index < 0 ? null : pedestalTop(here, index)
}

type Storey = { p: ReturnType<typeof Plot.get>; x: number; z: number; floor: number; me: Vector3 }

/** The base the player stands in, nearest first, and the storey under their feet. */
function standingStorey(): Storey | null {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return null
  let base: { p: ReturnType<typeof Plot.get>; x: number; z: number } | null = null
  let distance = PLACE_RANGE
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    const bt = Transform.getOrNull(e)
    if (bt === null) continue
    const d = Math.hypot(t.position.x - bt.position.x, t.position.z - bt.position.z)
    if (d > distance) continue
    distance = d
    base = { p, x: bt.position.x, z: bt.position.z }
  }
  if (base === null) return null
  const floor = Math.max(0, Math.round(t.position.y / FLOOR_HEIGHT))
  if (floor >= base.p.floors) return null
  return { ...base, floor, me: t.position }
}

/** The nearest pedestal of that storey whose content `fits`, or -1. A pedestal past the shelf's end is empty. */
function nearestPedestal(here: Storey, fits: (code: number) => boolean): number {
  const first = here.floor * SLOTS_PER_FLOOR
  let chosen = -1
  let best = Infinity
  for (let k = first; k < first + SLOTS_PER_FLOOR; k++) {
    if (!fits(k < here.p.items.length ? here.p.items[k] : VIDE)) continue
    const s = orientToBase(here.z, slotPosition(k).dx, slotPosition(k).dz)
    const dx = here.me.x - (here.x + s.dx), dz = here.me.z - (here.z + s.dz)
    const d = dx * dx + dz * dz
    if (d >= best) continue
    best = d
    chosen = k
  }
  return chosen
}

function pedestalTop(here: Storey, index: number): Vector3 {
  const s = slotPosition(index)
  const o = orientToBase(here.z, s.dx, s.dz)
  return Vector3.create(here.x + o.dx, s.dy, here.z + o.dz)
}

/**
 * The sign hangs OUTSIDE the shield.
 *
 * The shield box reached 0.6 m past the walls and the sign hung 0.22 m past them, so a
 * locked base showed its owner's name through the tinted glass of its own shield, half
 * legible (mobile tester's screenshot, 3 Sep). The shield now stops 0.2 m past the walls,
 * which changes nothing for a thief (the items are inside), and the sign hangs 0.34 m out,
 * a hand's width in front of the shield's face.
 */
const SHIELD_MARGIN = 0.2

/*
  The sign stands where it first stood, raised onto the gate (founder, 13 Dec 2026: "la version 1
  etait super juste que le bas du panneau s'enfonce dans la structure"; "il peut se placer dans
  le creux pour laisser visible les montants de la base et etre colle").

  The fort storeys of 11 Dec put a gatehouse on the facade (tools/model/build-storey.js,
  `fort()`): a frieze lintel up to WALL_HEIGHT, an accent cap from WALL_HEIGHT to + 0.2 reaching
  0.45 m out of the wall line, and a merlon over each jamb, 0.28 m out. The first sign hung its
  plate 0.295 m out at WALL_HEIGHT + 0.35, so the cap, in front of it, hid its lower third. Same
  depth now, and the plate's bottom edge resting on the cap's top: it stands in the hollow
  between the two merlons, against them, and nothing of the gate covers it.

  A second storey changes one thing. Its gate jambs stand 0.375 m out (`fort()` again), in front
  of that plate, and they would cut both ends of a name. Over a stacked base the plate stands
  just in front of them instead, still on the cap, which reaches further.
*/
const SIGN_PLATE_BEHIND = 0.05 * 0.9      // the plate hangs 0.05 behind the letters, at the sign's scale 0.9
const SIGN_HALF_HEIGHT = (1.28 * 0.9) / 2 // the plate's height (1.28) at the sign's scale
const SIGN_PLATE_RISE = 0.02 * 0.9        // the plate sits 0.02 above the letters' origin, at the sign's scale
const GATE_CAP_TOP = WALL_HEIGHT + 0.2
const SIGN_HEIGHT = GATE_CAP_TOP + 0.005 + SIGN_HALF_HEIGHT - SIGN_PLATE_RISE
const SIGN_OFFSET = 0.295 + SIGN_PLATE_BEHIND
const SIGN_OFFSET_STACKED = 0.385 + SIGN_PLATE_BEHIND

/*
  Two sounds the base makes, played from where the thing happens: the
  sentry's zap at its cone, the seal at the door. Positional, so a player across the plaza
  hears a base seal or a sentry fire without a line of text.
*/
let zapVoice: Voice | null = null
let sealVoice: Voice | null = null

/** A base's world point from a local offset, through the base's own facing. */
function pointDeBase(racine: Entity, dx: number, y: number, dz: number): Vector3 | null {
  const rt = Transform.getOrNull(racine)
  if (rt === null) return null
  const o = orientToBase(rt.position.z, dx, dz)
  return Vector3.create(rt.position.x + o.dx, rt.position.y + y, rt.position.z + o.dz)
}

/*
  The sentry's shot, drawn by every client: a bolt from the muzzle to the thief,
  the burst on them, the cannon kicking a size larger and settling, the zap at the muzzle. The
  effect was only ever felt by the thief (flash, freeze, coins on the floor) and told to the
  owner in a toast; a newcomer standing beside the base saw nothing connect the cone to
  the thief (owner, 4 Sep). Nothing new is loaded: the gun's bolt and burst, one tween.
*/
function tirDeSentinelle(ownerId: string, floor: number, at: Vector3): void {
  for (const v of views.values()) {
    if (v.ownerId.toLowerCase() !== ownerId.toLowerCase()) continue
    const s = v.floors[floor]?.sentry
    if (s === undefined) return
    const st = Transform.getOrNull(s)
    if (st === null || st.scale.x <= 0) return
    const k = st.scale.x
    // The head turns to the thief before the bolt leaves it, so the shot and the aim agree.
    const rt = Transform.getOrNull(v.racine)
    if (rt !== null) {
      const inverse = Quaternion.create(-rt.rotation.x, -rt.rotation.y, -rt.rotation.z, rt.rotation.w)
      const local = Vector3.rotate(Vector3.subtract(at, rt.position), inverse)
      aimAt(s, Vector3.create(local.x - st.position.x, 0, local.z - st.position.z))
    }
    const m = muzzleOf(s)
    const from = pointDeBase(v.racine, st.position.x + m.x * k, st.position.y + m.y * k, st.position.z + m.z * k)
    if (from === null) return
    boltBetween(from, Vector3.create(at.x, at.y + 1.0, at.z))
    // Sparks where it lands, in the bolt's own family: the hit is on the thief, not the turret.
    // The sentry's interface cyan was tried and sank into the green field (capture, 2 Nov).
    zapBurst(Vector3.create(at.x, at.y + 1.0, at.z))
    Tween.createOrReplace(s, {
      mode: Tween.Mode.Scale({ start: Vector3.create(k * 1.3, k * 1.3, k * 1.3), end: Vector3.create(k, k, k) }),
      duration: 260,
      easingFunction: EasingFunction.EF_EASEOUTQUAD
    })
    playAt(zapVoice, from)
    return
  }
}

/*
  A forced turret, drawn by every client (founder, 27 Dec 2026, shared/forced-turret.ts): the shot
  that took the storey's last charge bursts the cannon into its own parts, and the base's force
  field tries to stand three times and fails. `sentryShot` has drawn the bolt already.
*/
const fieldFailing = new Map<string, number>()

function forcedTurret(ownerId: string, floor: number): void {
  const owner = ownerId.toLowerCase()
  for (const v of views.values()) {
    if (v.ownerId.toLowerCase() !== owner) continue
    fieldFailing.set(owner, Date.now())
    const s = v.floors[floor]?.sentry
    const st = s === undefined ? null : Transform.getOrNull(s)
    if (s === undefined || st === null || v.loin) return
    // The size of a cannon on its last charge: the marker may have closed to nothing already.
    const k = SENTRY_SCALE_MIN + (SENTRY_SCALE_MAX - SENTRY_SCALE_MIN) / SENTRY_MAX_CHARGES
    // Hung from the ceiling when its marker is under it; the top storey's stands on the roof's corner tower.
    const hang = st.position.y < (floor + 1) * FLOOR_HEIGHT
    const yaw = headYawOf(s)
    // The whole cannon leaves at once: its parts take its place before the base's own state says it is gone.
    armSentry(s, false, ownerId)
    sentryLight(s, false)
    // Hung, the parts fall to the storey's floor; standing on the corner tower, none sinks into it.
    burstSentry(v.racine, st.position, k, yaw, hang, hang ? FLOOR_HEIGHT - 0.4 : 0)
    const middle = pointDeBase(v.racine, st.position.x, st.position.y + (hang ? -0.7 : 0.7) * k, st.position.z)
    if (middle !== null) { turretBurst(middle); playAt(zapVoice, middle) }
    return
  }
}

/* ==========================================================================================
   LES ETIQUETTES DE PRIX, AU PIED DES PIECES DE L'ETAGE OU L'ON SE TIENT
   ========================================================================================== */
/*
  Pourquoi un prix, et pourquoi il ne pouvait pas venir de la couleur.

  Le jeu n'a jamais dit ce que RAPPORTE une piece posee. L'infobulle du client le disait
  (`Pick up <objet> · <n>/s`), elle a ete coupee le 7 Sep avec le doigt qu'elle traine, et le
  chiffre est parti avec sans que personne le voie (entree 547). Il n'existait de toute facon
  que sur ordinateur: le survol n'existe pas sur telephone, et c'est dans l'application mobile
  que le jury teste.

  Et il ne peut pas etre deduit de l'objet. La couleur et la matiere ne sont VOLONTAIREMENT
  pas representatives du rendement (proprietaire, 7 Sep): un Common Gold rapporte moins qu'un
  Epic ordinaire, et c'est le dessin. Un trait `+2` vaut `TRAIT_BONUS` x 5 fois la base et
  n'a aucun signe visuel du tout. Le nombre n'est donc pas un doublon de ce que l'oeil voit,
  c'est la seule source.

  LA FORME EST CELLE DU PRIX SUR L'ETAGERE, et c'est le signifiant canonique de la valeur
  (Norman, `The Design of Everyday Things`: un signifiant est un indice PERCEPTIBLE de ce
  qu'une chose est ou permet). Un nouveau venu entre dans une base, voit des chiffres sous des
  objets, et comprend le jeu sans qu'on le lui dise. Les pieces sortent par le HAUT et le prix
  se pose au PIED: deux canaux, deux endroits, aucune collision.

  L'objection de densite ne tient pas ici, et c'est ce qui separe ce cas du precedent: une base
  compte 72 emplacements, mais un joueur en voit SIX, ceux de l'etage ou il se tient. A six,
  la lecture reste parallele; c'est a soixante-douze qu'elle deviendrait sequentielle
  (Treisman & Gelade 1980) et que l'etagere deviendrait un tableur.

  LE COUT EST FIXE ET NE SUIT PAS LE TERRAIN. Six entites creees une fois, garees sous le sol
  et repositionnees; seize bases a l'ecran n'en ajoutent aucune. Elles ne sont ecrites que
  quand ce qu'elles disent CHANGE: un `TextShape` reecrit a chaque image serait une mise a jour
  reseau par image, la meme faute que le materiau du fuser.
*/
const PRIX_POOL = SLOTS_PER_FLOOR
/** "Dans la piece": la base fait 14 m de cote, donc onze metres du centre veut dire dedans ou sur le pas de la porte. */
const PRIX_PORTEE_M = 11
/** Au pied de l'objet, et tire vers la rue pour ne pas etre mange par lui. */
const PRIX_HAUTEUR = 0.35
const PRIX_AVANCE = 0.6
const prixEtiquettes: Entity[] = []
const prixVu: string[] = []

function setupPrixSocles(): void {
  for (let i = 0; i < PRIX_POOL; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(0, -60, 0), scale: Vector3.Zero() })
    // Elle se tourne vers qui la regarde, comme le panneau des records: un prix lu de biais
    // n'est pas lu. BM_Y garde le texte debout et ne le fait pivoter qu'autour de la verticale.
    Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
    TextShape.create(e, { text: '', fontSize: 3, textColor: Color4.White(), ...LISIBLE_3D })
    prixEtiquettes.push(e)
    prixVu.push('')
  }

  engine.addSystem(() => {
    const me = Transform.getOrNull(engine.PlayerEntity)
    if (me === null) return

    // La base la plus proche, quel qu'en soit le proprietaire: le rendement d'une piece volable
    // dit ce que le vol vaut AVANT de le tenter, ce qui est son usage le plus fort.
    let proche: { p: ReturnType<typeof Plot.get>; x: number; z: number; id: number } | null = null
    let d = PRIX_PORTEE_M
    for (const [e, p] of engine.getEntitiesWith(Plot)) {
      const bt = Transform.getOrNull(e)
      if (bt === null) continue
      const dd = Math.hypot(me.position.x - bt.position.x, me.position.z - bt.position.z)
      if (dd > d) continue
      d = dd
      proche = { p, x: bt.position.x, z: bt.position.z, id: e as unknown as number }
    }

    const etage = proche === null ? -1 : Math.max(0, Math.round(me.position.y / FLOOR_HEIGHT))
    for (let k = 0; k < PRIX_POOL; k++) {
      const e = prixEtiquettes[k]
      const slot = etage * SLOTS_PER_FLOOR + k
      const code = proche === null ? VIDE : (proche.p.items[slot] ?? VIDE)
      const cle = proche === null || code === VIDE ? '' : `${proche.id}|${slot}|${code}|${incomeForMeKey()}`
      if (cle === prixVu[k]) continue
      prixVu[k] = cle
      const t = Transform.getMutableOrNull(e)
      if (t === null) continue
      if (cle === '') { t.scale = Vector3.Zero(); t.position = Vector3.create(0, -60, 0); continue }
      const sp = slotPosition(slot)
      const o = orientToBase(proche!.z, sp.dx, sp.dz + PRIX_AVANCE)
      // Above its steps: over the gold stripes the piece's own colour cannot be read.
      t.position = Vector3.create(proche!.x + o.dx, sp.dy + PRIX_HAUTEUR + podiumHeight(code), proche!.z + o.dz)
      t.scale = Vector3.create(0.42, 0.42, 0.42)
      const ts = TextShape.getMutableOrNull(e)
      if (ts !== null) {
        // Le nom PUIS le taux, parce que le nom porte le trait (`+2`) qui n'a aucun signe
        // visuel et qui vaut a lui seul plus qu'une marche de rarete.
        const sb = proche!.p.superBase === true
        // The figure is the viewer's own (`incomeForMe`); the word says how the piece stands here.
        ts.text = `${nomDuCode(code)}\n${isAsleep(code, sb) ? 'ASLEEP · ' : ''}+${formatIncome(incomeForMe(code, sb))}/s`
        // La teinte de l'objet sur son propre prix: c'est ce qui met la couleur et le montant
        // cote a cote, donc ce qui APPREND au joueur que la couleur ne dit pas le rendement.
        ts.textColor = Color4.fromHexString(lisible(itemColor(rarityOf(code), mutationDe(code))) + 'ff')
      }
    }
  })
}

export function setupPlots(): void {
  setupPrixSocles()
  setupSentries()
  // Volumes from the ledger in tools/sounds/README.md: the seal measured among the three
  // loudest files at full volume.
  zapVoice = placeSound('zap', 0.8)
  sealVoice = placeSound('seal', 0.7)
  room.onMessage('sentryShot', (d) => tirDeSentinelle(d.ownerId, d.floor, Vector3.create(d.x, d.y, d.z)))
  room.onMessage('sentryForced', (d) => forcedTurret(d.ownerId, d.floor))
  room.onMessage('bannedFrom', (d) => { keptOut.set(d.ownerId.toLowerCase(), Date.now() + d.leftMs) })
  // A sentry's catch is put out at the door at once: the seal that used to push everyone out now
  // closes the base to this thief alone, and the thief's own toast already says it (founder, 21 Nov 2026).
  room.onMessage('sentryBlocked', (d) => { expelFromBaseOf(d.ownerId, '') })
  engine.addSystem(() => {
    // Pedestals carry no collider on mobile, and a far base has none to tap: neither is polled.
    if (isMobile()) return
    for (const v of views.values()) {
      if (v.loin) continue
      for (let k = 0; k < v.items.length; k++) {
        // Through the world-click gate like every other object: the raw read let a click
        // beside an open panel start a theft, and fired the shelf while aiming (audit, 11 Sep).
        if (clicMonde(v.items[k])) {
          /*
            One click, one meaning: take it.

            Clicking your own shelf used to arm a two-step swap, where the first click chose a
            slot, the second chose another, and a caption explained the pairing. That is a menu
            wearing the clothes of a world object. Now it simply lifts the thing, and where you
            walk with it is the rest of the sentence.
          */
          if (v.ownerId.toLowerCase() === myClientAddress()) pickUp(k)
          else steal(v.ownerId, k)
          return
        }
      }

      if (clicMonde(v.ascenseur)) {
        if (v.ownerId.toLowerCase() !== myClientAddress()) {
          alerter('NOT YOUR ELEVATOR  ·  TAKE THE RAMP', '#ffd166', TOAST.result)
          return
        }
        goUpOneFloor(v)
        return
      }

    }
  })

  engine.addSystem(() => {
    // En premier, et avant tout retour anticipe plus bas: une base qui rentre sous terre doit
    // finir de rentrer meme les images ou la position du joueur n'est pas encore lisible.
    retirerLesMourantes()
    releaseWallLine()
    const vivantes = new Set<number>()

    /*
      Une passe prealable: qui est ou, et combien on peut s'en offrir en entier.

      Elle doit precede la boucle, parce que le niveau d'une base ne depend pas d'elle seule
      mais de sa PLACE parmi les autres. La base du lecteur passe devant tout le monde.
    */
    const moiT = Transform.getOrNull(engine.PlayerEntity)
    // No player position yet (first frames, server swap): every distance would read 0 and every base
    // would be forced full at once. Wait for the next frame instead.
    if (moiT === null) return
    const moiAdr = myClientAddress()

    const distances = new Map<number, number>()
    const reach = new Map<number, number>()
    const triangleBudget = isMobile() ? TRIANGLE_BUDGET : DESKTOP_TRIANGLE_BUDGET
    const ranked: Array<{ id: number; rank: number; near: Cost; far: Cost; kept: boolean }> = []
    // The super bases' rings, shards and lightning, bought apart from the bases themselves.
    const lights: SuperLight[] = []
    // Every baked piece file on the field costs its material once, near or far; so does every
    // pad colour (a pad and its pool: two), plus the plain pad.
    const variantes = new Set<number>()
    const socles = new Set<number>()
    const flaques = new Set<number>()
    // Each glyph file the field's signs load, billed once however many signs use it.
    const glyphes = new Set<string>()
    for (const [ent, p] of engine.getEntitiesWith(Plot, Transform)) {
      const id = ent as unknown as number
      const t = Transform.get(ent)
      const d = moiT === null ? 0 : Math.hypot(moiT.position.x - t.position.x, moiT.position.z - t.position.z)
      distances.set(id, d)
      const toWalls = moiT === null ? 0 : wallDistance(moiT.position.x - t.position.x, moiT.position.z - t.position.z, BASE_SIDE)
      reach.set(id, toWalls)
      for (const it of p.items) if (it !== VIDE) {
        variantes.add(rarityOf(it) * 100 + mutationDe(it))
        const g = rarity(rarityOf(it)).glow
        if (g >= LIGHT_MIN_GLOW) {
          const couleur = mutation(mutationDe(it)).mult > 1 ? 100 + mutationDe(it) : rarityOf(it)
          socles.add(couleur)
          flaques.add(couleur * 4 + poolTier(g + 0.8 * traitsDe(it)))
        }
      }
      if (p.ownerName !== '') for (const f of glyphFiles3D(signSegments(p), !p.ownerPresent)) glyphes.add(f)
      const forced = p.ownerId.toLowerCase() === moiAdr || toWalls <= LOD_REACH
      const seen = views.get(id)
      const alreadyNear = seen?.loin === false
      ranked.push({
        id,
        // Forced full (yours, or within reach) ranks first, so it is billed before anything else.
        rank: forced ? -1 : alreadyNear ? d * LOD_FIDELITE : d,
        near: baseCost(p, true),
        far: baseCost(p, false),
        kept: alreadyNear
      })
      if (p.superBase) {
        const storeys = Math.max(1, Math.min(p.floors, MAX_FLOORS))
        lights.push({
          id, rank: forced ? -1 : seen?.superWhole === true ? d * LOD_FIDELITE : d,
          draws: superLightDraws(storeys), tris: superLightTriangles(storeys)
        })
      }
    }
    ranked.sort((a, b) => a.rank - b.rank)

    /*
      Every base starts reduced. The one that is yours and those within reach are then taken in full
      whatever the budget, the light of the super bases is bought, and last the full detail of the
      others, nearest first for as long as the budget follows. What does not fit never ends a pass: a
      low base behind a tower may still go in, and refusing it would waste the room.
    */
    // + 1: the sign's plate, one shared file.
    let mats = DECOR_MATERIALS + variantes.size + 1 + socles.size + flaques.size + glyphes.size + 1 + (potCoinCount() + pileCoinCount() > 0 ? 1 : 0)
    // The coins that wait over your pieces and the piles on the plaza: one shared file, one draw
    // each (pot-coins.ts, piles.ts).
    let draws = DECOR_DRAWS + potCoinCount() + pileCoinCount()
    let tris = DECOR_TRIANGLES
    for (const r of ranked) { mats += r.far.mats; draws += r.far.draws; tris += r.far.tris }
    const inFull = new Set<number>()
    const takeInFull = (r: (typeof ranked)[number]): void => {
      mats += r.near.mats - r.far.mats
      draws += r.near.draws - r.far.draws
      tris += r.near.tris - r.far.tris
      inFull.add(r.id)
    }
    for (const r of ranked) if (r.rank < 0) takeInFull(r)
    /*
      The light, the same from the street as from under it (founder, 30 Dec 2026; see `SUPER_FAR_DRAWS`).
      Billed in draws, which a frame does pay, and in triangles. Not in materials: that ceiling is
      the warning of the phone's preview panel, which stops nothing in the published world, and the
      street of that day stood past it before any of this light.
    */
    const litWhole = new Set<number>()
    for (const light of wholeLights(lights, isMobile() ? LIGHT_DRAWS : DESKTOP_LIGHT_DRAWS)) {
      draws += light.draws
      tris += light.tris
      litWhole.add(light.id)
    }
    for (const r of ranked) {
      if (r.rank < 0) continue
      const dm = r.near.mats - r.far.mats
      const dd = r.near.draws - r.far.draws
      const dt = r.near.tris - r.far.tris
      if (mats + dm <= MATERIAL_BUDGET + (r.kept ? LOD_SLACK : 0) && draws + dd <= DRAW_BUDGET && tris + dt <= triangleBudget) takeInFull(r)
    }

    for (const [ent, p] of engine.getEntitiesWith(Plot, Transform)) {
      const id = ent as unknown as number
      vivantes.add(id)
      const t = Transform.get(ent)
      const monBaseLod = p.ownerId.toLowerCase() === myClientAddress()
      const dist = distances.get(id) ?? 0
      let v = views.get(id)
      /*
        A tower folded into a super base: fewer storeys than are drawn, which never happened before
        a base could lose storeys. The old building's view goes at once and the super base is built
        in its place this same tick; the storeys it no longer has go up in light from the top, as
        ghosts drawn with the files they wore (`foldTower`, super-base.ts).
      */
      if (v !== undefined && p.superBase && p.floors < v.floors.length) {
        const root = Transform.get(v.racine)
        setDownBeforeFold(Vector3.create(t.position.x, 0, t.position.z), Math.max(1, p.floors))
        foldTower({ position: root.position, rotation: root.rotation }, Math.max(1, p.floors), v.floors.length, modelesDe({ ownerId: p.ownerId, skin: p.skin }), p.skin)
        destroyView(v)
        views.delete(id)
        v = undefined
      }
      /*
        Le rang de cette base dans l'ordre des distances decide de son niveau. Une base deja
        complete garde un rang de tolerance avant d'etre degradee: sans lui, faire un pas en
        avant et un pas en arriere reconstruirait un batiment entier deux fois.
      */
      const veutLoin = !monBaseLod && (reach.get(id) ?? 0) > LOD_REACH && !inFull.has(id)
      if (v !== undefined && v.loin !== veutLoin) retailler(v, veutLoin, modelesDe(p))
      if (!v) {
        v = createView(t.position.x, t.position.z, modelesDe(p), accentPour(p), veutLoin)
        views.set(id, v)
      }

      // Every lock date is a reading of the SERVER's clock, so it is compared to the server's
      // clock as measured here, never to this machine's: see clock.ts for the shield that
      // showed on a base with nobody around.
      const lockSeconds = Math.max(0, Math.ceil((p.lockedUntil - serverNow()) / 1000))
      /*
        The door sealing is HEARD, on every client near enough, whichever lock sealed it:
        the owner's press, the sentry, the shield a theft earns. A lock date that jumps
        forward INTO THE FUTURE is a seal; the first read of a base is not, and neither is
        the arrival bringing a stale date up to now to drop an old shield (owner, 5 Sep: the
        seal rang on arrival with no lock).
      */
      if (v.lockSeen < 0) v.lockSeen = p.lockedUntil
      else if (p.lockedUntil > v.lockSeen + 1000 && p.lockedUntil > serverNow() + 500) {
        v.lockSeen = p.lockedUntil
        const porte = pointDeBase(v.racine, 0, 1.2, BASE_SIDE / 2)
        if (porte !== null) playAt(sealVoice, porte)
        // The glass keeps everyone but the owner out, so whoever is inside when it seals is put out at the door.
        if (p.ownerId.toLowerCase() !== myClientAddress()) expulser(Vector3.create(t.position.x, 0, t.position.z), p.floors)
      } else if (p.lockedUntil < v.lockSeen) v.lockSeen = p.lockedUntil
      const monBase = p.ownerId.toLowerCase() === myClientAddress()

      if (monBase) emissionsDeBase(v, p)
      if (monBase) potSlotsDeBase(v, p)

      /*
        The signature is computed here rather than further down, because it guards twice.

        It already gated the item shelves. Everything between here and the door was running
        unconditionally, once per base per frame: a full material on the plinth, a Transform
        rewritten for the slab, the ten walls, the ramp and the landing of every storey. At
        sixty bases of three storeys that is on the order of two and a half thousand component
        writes a frame, and a write is not free even when the value is identical: the engine
        marks the entity dirty, serialises the component to bytes and compares it against the
        last snapshot before deciding to send nothing. The comparison is what costs, and it
        was being paid sixty times a second for buildings that had not changed since they were
        built. Every input those blocks read is already in this string.

        What stays per-frame is what genuinely ticks: the LOCKED countdown on the nameplate and
        the shield, which is why neither of them is behind this flag.
      */
      /*
        `skin` belongs here, and its absence was a bug the owner could see: choosing a base
        skin repainted NOTHING (1 Sep). `repaint` sits behind this flag, so a change the
        signature does not mention can never reach it, and the skin only appeared later, by
        accident, when a floor or an item happened to move.
      */
      // Arrays are replaced whole on a network update and yielded by reference each frame, so
      // identity is the change test; the scalars make a short string. The 250-character join
      // per base per frame this replaces was a third of the scene tick at sixteen bases (5 Sep).
      // `monBase` is in it: the player's address can arrive after the first pass, and the lift is the owner's alone.
      // And the viewer's own multiplier: the figures written on a base are the viewer's (`incomeForMe`).
      const sig = `${p.ownerId}|${p.ownerName}|${p.ownerPresent}|${p.floors}|${p.given}|${p.received}|${p.rebirths}|${p.skin}|${monBase}|${incomeForMeKey()}`
      const structurel = sig !== v.signature || v.sigItems !== p.items || v.sigSentries !== p.sentryFloors
      /*
        Ne prendre le mutable QUE si la valeur a change.

        `getMutable` marque l'entite sale, la serialise en octets et la compare a l'instantane
        precedent avant de decider de ne rien send: la comparaison, elle, se paie. Ces deux
        blocs s'executaient a CHAQUE IMAGE pour CHAQUE base, donc cent vingt composants salis
        par image sur une place de soixante parcelles. Mesure du 1 Sep sous soixante bases:
        2,3 ticks de scene par seconde contre 40 vises, et le client a affiche sa propre
        alerte de performance. Le texte et le bouclier ne changent qu'une fois par seconde au
        plus; on compare d'abord, on ecrit ensuite.
      */
      const txt = TextShape.getOrNull(v.label) === null ? null : v.label
      if (txt !== null) {
        const lock = Math.max(0, Math.ceil((p.lockedUntil - Date.now()) / 1000))
        const state = (lock > 0 ? `\nLOCKED ${lock >= 3600 ? gateClock(lock) : `${lock}s`}` : (p.ownerPresent ? '' : '\n(away)'))
          // Their own plate only: everybody else sees the field (shared/newcomer.ts).
          + (monBase && Number(p.newcomerUntil) > Date.now() ? '\nNEW HERE  ·  SAFE' : '')
        const ledger = (p.given > 0 || p.received > 0)
          ? `\n${p.received} received  ·  ${p.given} given`
          : ''
        const ta = structurel ? Transform.getMutableOrNull(v.ascenseur) : null
        if (ta !== null) {
          /*
            Pas d'ascenseur tant qu'il n'y a qu'un etage.

            Une cabine qui monte vers rien est une promesse fausse: le joueur la voit, le
            bouton contextuel la propose, il appuie, et il ne se passe rien. A l'echelle zero
            elle ne se dessine plus ET son collisionneur disparait avec, donc ni le clic ni la
            proximite ne peuvent l'atteindre. Elle reapparait avec le deuxieme etage, au
            moment ou elle sert (proprietaire, 3 Sep).
          */
          const h = p.floors * FLOOR_HEIGHT
          /*
            And only in the owner's own base (founder, 9 Dec 2026): nobody else may ride it ("NOT YOUR
            ELEVATOR"), so on a neighbour's floor the light would invite a ride that is refused, and
            it would cost a draw call a base for nothing. Gone with its click box, like a one-storey base's.
          */
          const utile = p.floors > 1 && monBase
          ta.scale = utile ? Vector3.create(1.3, h, 1.3) : Vector3.Zero()
          ta.position = Vector3.create(ASC_X, h / 2, ASC_Z)
          const src = utile ? `assets/Models/lift-${Math.min(p.floors, MAX_FLOORS)}.glb` : ''
          if (!v.loin && src !== v.vuLift) {
            v.vuLift = src
            const tl = Transform.getMutableOrNull(v.lift)
            if (tl !== null) tl.scale = utile ? Vector3.One() : Vector3.Zero()
            if (utile) GltfContainer.createOrReplace(v.lift, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
            else if (GltfContainer.has(v.lift)) GltfContainer.deleteFrom(v.lift)
          }
        }
        /*
          Charges PER STOREY on the sign, ground floor first, not one total. The counterplay
          the server designed is "find the storey nobody guarded"; a total hid it, and it hid
          from the owner too whether a floor's turret was missing or merely unseen (owner,
          4 Sep: "I do not want this to be a hidden bug"). What the client draws and what the
          sign says now come from the same array, so they cannot disagree quietly.
        */
        const parEtage = Array.from({ length: p.floors }, (_, e) => p.sentryFloors[e] ?? 0)
        const guard = p.sentries > 0 ? `\nSENTRY ${parEtage.join(' \u00b7 ')}` : ''
        /*
          The rank goes on the nameplate, because that is the only place it does its job.

          `rebirths` is stored, persisted, and synced to every client in the Plot component,
          and it was drawn nowhere. The one thing this mechanic is for, according to the
          practitioner of the same format we studied, is being seen by the other players on
          your server: his own words for why he built it were to be able to flex on them.
          Meanwhile the multiplier it buys, which is private information for the owner, was
          the part we were printing, on the owner's own coin counter. Exactly the wrong way
          round on both counts. It joins the name line rather than taking one of its own,
          since a plate read from a few metres away can carry a rank but not a fourth row.
        */
        // The prestige's own number, as the panels write it (see the sign below).
        const rang = p.rebirths > 0 ? `  ·  PRESTIGE ${p.rebirths}` : ''
        // Compare d'abord, ecris ensuite: c'est tout le correctif.
        const ligne = `${p.ownerName}${rang}${state}${guard}${ledger}|${p.ownerPresent}`
        if (ligne !== v.vuLabel) {
          v.vuLabel = ligne
          const mt = TextShape.getMutableOrNull(txt)
          if (mt !== null) {
            mt.text = `${p.ownerName}${rang}${state}${guard}${ledger}`
            mt.textColor = p.ownerPresent ? Color4.White() : Color4.fromHexString('#9aa4b2ff')
          }
        }
        if (structurel) {
          /*
            The facade speaks the HUD's numbers and the HUD's typeface. The number is the
            PRESTIGE itself, the one the panels and the shop write (PRESTIGE 12). It was rebirths
            plus one, the multiplier the counter over the score showed on 1 Sep (x3 PRESTIGE);
            that counter is gone (17 Dec), a super base's multiplier is no longer prestige plus
            one, and the founder read the number as his prestige: « pour moi l'etiquette sur la
            base affichait pas un multiplicateur mais le numero de prestige associé » (25 Dec
            2026, his base wrote 13 at prestige 12). The letters are shared glyph models
            cut from the Baloo atlas (`tools/model/build-glyphs.py`), name in white, rank in
            the money gold, and they stand on every level of detail.
          */
          const segs = signSegments(p)
          /*
            LE PANNEAU s'ajuste au nom, et non l'inverse.

            Il etait fige a 5,1 de large pendant que la ligne, elle, etait libre: un nom long
            suivi de son etoile de prestige sortait donc du navy (proprietaire, 7 Sep, "NEO
            FROSTBORN" et son x2 dans le vide). Reduire le texte reglait le debordement en en
            creant un autre, deux enseignes voisines ne se lisant plus a la meme distance.

            Mesure d'abord, taille ensuite: le panneau prend la largeur de ce qu'il porte, plus
            une marge de chaque cote. Les bornes existent pour les deux extremes, un pseudo de
            deux lettres qui ferait une pastille, et un nom au maximum de quatorze avec son
            badge qui depasserait la facade.
          */
          const largeurLigne = largeur3D(segs)
          const te = Transform.getMutableOrNull(v.enseigne)
          if (te !== null) te.scale = Vector3.create(Math.max(3.2, Math.min(7.4, largeurLigne + 0.9)), 1.28, 1)
          // Against the merlons on one storey, in front of the next storey's jambs on more (see SIGN_OFFSET).
          const tp = Transform.getMutableOrNull(v.plaque)
          if (tp !== null) tp.position = Vector3.create(0, SIGN_HEIGHT, BASE_SIDE / 2 + (p.floors > 1 ? SIGN_OFFSET_STACKED : SIGN_OFFSET))
          // Rebuilt only when what it spells changes: a level-of-detail flip no longer touches it.
          const cle = `${p.ownerName}|${p.rebirths}|${p.ownerPresent}`
          if (cle !== v.vuEnseigne) {
            v.vuEnseigne = cle
            if (v.plaqueGlyphes !== null) engine.removeEntityWithChildren(v.plaqueGlyphes)
            v.plaqueGlyphes = p.ownerName === '' ? null : place3DTextShared(v.plaque, segs, !p.ownerPresent)
          }
          // The floating pair rides just above the storeys that exist, not the theoretical top.
          const rp = Transform.getOrNull(v.racine)
          if (rp !== null) {
            const haut = Math.min(p.floors, MAX_FLOORS) * FLOOR_HEIGHT
            const tl = Transform.getMutableOrNull(v.label)
            if (tl !== null) tl.position = Vector3.create(rp.position.x, haut + 1.15, rp.position.z)
            const tg2 = Transform.getMutableOrNull(v.gain)
            if (tg2 !== null) tg2.position = Vector3.create(rp.position.x, haut + 1.82, rp.position.z)
          }
        }

        // What the base earns, read off its own items, so a passer-by can price a target
        // without opening anything.
        const tg = structurel ? TextShape.getMutableOrNull(v.gain) : null
        if (tg !== null) {
          let perSecond = 0
          for (const code of p.items) if (code !== VIDE) perSecond += incomeForMe(code, p.superBase === true)
          tg.text = perSecond > 0 ? `+${formatIncome(perSecond)}/s` : ''
        }
      }
      if (structurel) {
        Material.setPbrMaterial(v.plinth, plastiqueMoule(p.ownerPresent ? TOY.plinth : TOY.plinthAway, PLINTH_SIDE, PLINTH_SIDE))
      }

      // Catch up to what this base has actually opened, one floor at a time.
      if (structurel) {
        while (v.floors.length < Math.min(p.floors, MAX_FLOORS)) {
          parentCourant = v.racine
          v.floors.push(buildFloor(0, 0, v.floors.length, modelesDe(p), accentPour(p), v.loin))
          parentCourant = null
          // The storey's six pedestals arrive with it.
          while (v.items.length < v.floors.length * SLOTS_PER_FLOOR) v.items.push(createPedestal(v.racine, v.items.length))
        }
        /*
          The paint, and after this pass the super base's light, once the storeys exist. The light
          was built above the loop that appends them, so a view just built (an arrival, a server
          replaced) dressed one storey: the crystals, pillars and rings of a two-storey super base
          stood at the height of one until the next structural change (founder, 25 Dec 2026, on his
          own base after a deploy). The same order the sentries below were given on 4 Sep.
        */
        repaint(v, p)
        /*
          The roof crown climbs with the building. It is placed at skin time, at the roof of
          the floors standing THEN, and a floor bought afterwards left it where it was: on the
          floor of the new top storey, a seven-metre fan of rays lying among the pedestals
          (owner, 4 Sep, "why is there a crown on the floor of the second storey").
        */
        const ct = v.couronne !== null ? Transform.getMutableOrNull(v.couronne) : null
        if (ct !== null) ct.position = Vector3.create(0, v.floors.length * FLOOR_HEIGHT + 0.6, 0)

        /*
          The sentries, AFTER the storeys exist. This loop ran a hundred lines above the one
          that appends a base's upper storeys, so on a base's first structural update it saw
          one storey and armed one cone; the storeys pushed just after it waited for the NEXT
          structural change (a purchase, a theft, a lock) to get theirs. Every fresh session
          and every server replacement showed the ground floor's cone alone, and buying a
          sentry "brought the others back" because the purchase was that next change (owner,
          4 Sep, four reports). One marker per storey, sized by what that storey holds; an
          empty floor shows nothing at all, which is the information a thief is looking for.
        */
          for (let e = 0; e < v.floors.length; e++) {
            const ts = Transform.getMutableOrNull(v.floors[e].sentry)
            if (ts === null) continue
            const n = p.sentryFloors[e] ?? 0
            /*
              Bigger with its charges, up to a ceiling. Uncapped, a twenty-charge battery
              was a four-metre cone through the walls (owner, 4 Sep). The cannon stands on its
              own origin, so its foot stays on the slab at every size.
            */
            /*
              Size follows the charges over their WHOLE range, so a battery of twenty stands
              taller than a turret of eight. The first cap (0.6 + 0.12 per charge, ceiling
              1.4) was reached at seven charges, and every heavier defence looked the same
              (owner, 4 Sep: "the ground floor and the first storey are the same size, and
              one is heavier"). Linear from 0.6 at nothing to the ceiling at the maximum.
            */
            const k = n === 0 ? 0 : SENTRY_SCALE_MIN + (SENTRY_SCALE_MAX - SENTRY_SCALE_MIN) * Math.min(1, n / SENTRY_MAX_CHARGES)
            ts.scale = Vector3.create(k, k, k)
            const hang = e < p.floors - 1
            ts.position = hang
              ? Vector3.create(SENTRY_X, (e + 1) * FLOOR_HEIGHT - 0.01, SENTRY_Z)
              : Vector3.create(-BASE_SIDE / 2, (e + 1) * FLOOR_HEIGHT + SENTRY_TOWER_TOP, -BASE_SIDE / 2)
            armSentry(v.floors[e].sentry, n > 0 && !v.loin, p.ownerId, hang)
            // A guarded storey throws its cyan on the floor: the defence reads before the rule does.
            sentryLight(v.floors[e].sentry, n > 0 && !v.loin)
          }

        for (let e = 0; e < v.floors.length; e++) {
          const open = e < p.floors
          const et = v.floors[e]
          const montrer = (ent: Entity, visible: boolean) => {
            const tr = Transform.getMutableOrNull(ent)
            const t = taille.get(ent)
            if (tr === null || t === undefined) return
            tr.scale = visible ? t : Vector3.create(0, 0, 0)
          }
          for (const m of [et.coque, et.verre, et.accent, ...et.sols, ...et.murs]) montrer(m, open)
          // No climb off the top storey: it would rise to nothing. The landing it lands on
          // belongs to the storey above, and appears and disappears with it.
          const monte = open && e + 1 < p.floors
          for (const m of [et.montee, et.ramp, ...et.rails]) montrer(m, monte)
        }
      }
      syncSuperLight(v, p, litWhole.has(id))

      // Meme regle pour le bouclier: sa taille ne change qu'a la seconde ou il se leve.
      /*
        The door reads the SAME clock as the plate and the lock post, `Date.now()`.

        It read `serverNow()`, the offset measured on the server beat, and on the owner's
        desktop the door stayed up and breathing for twenty minutes after the plate had
        counted the lock down to zero, then folded for a blink and rose again on the next
        try (owner, 11 Sep). The cause was not found in time; what is certain is that the
        plate and the post, on `Date.now()`, told the truth every time. Whatever the beat
        measurement does, the door now agrees with them by construction. The server writes
        0 on arrival since 5 Sep, so the few seconds of real drift between two clocks can
        only move a fold by those seconds, never leave a wall standing.
      */
      /*
        Two protections, two looks (founder, 18 Nov 2026).

        SEALED for everybody (an absent owner's share lost, a sentry shot, the owner's LOCK):
        the red glass (shield-glass.glb, red since 20 Nov) stands round the building and nobody but the owner gets
        through it; whoever stands inside when it seals is put out at the door (see `lockSeen`
        above). This takes back the 6 Sep rule that the seal was only seen and never touched.

        Closed to ONE player (the thief who just robbed it, the intruder its trap caught): the
        force field (shield.glb, the glowing lattice) stands for everyone to see, while
        `fieldUntil` says so, and only that player bumps into it, from outside: colliders are
        each client's own, so everybody else walks through and a raid by several goes on.

        A new player's base in its first half hour is closed to everybody but them, by that same
        field (founder, 30 Dec 2026: the blue one, not the red). They alone do not see it.
      */
      const now = Date.now()
      const sealed = p.lockedUntil > now
      // After a server restart only the one it is closed to is told (`bannedFrom`), and still has to see the wall.
      const closure = closedTo(monBase, Number(p.newcomerUntil), keptOut.get(p.ownerId.toLowerCase()) ?? 0, now)
      const field = !sealed && (Number(p.fieldUntil) > now || closure !== null)
      if (closure === null) keptOutside.delete(p.ownerId.toLowerCase())
      const keptHere = field && closure !== null && heldOutside(p.ownerId, t.position.x, t.position.z, p.floors)
      /*
        A forced turret (shared/forced-turret.ts): for under a second the lattice is not the base's
        state but a field out of power, up for a blink, lower each time, then gone. Only what is
        drawn: who is kept out is still the server's word, which falls in the same instant.
      */
      const failingSince = fieldFailing.get(p.ownerId.toLowerCase())
      const failing = failingSince === undefined ? -1 : fieldFlicker(now - failingSince)
      if (failingSince !== undefined && failing < 0) fieldFailing.delete(p.ownerId.toLowerCase())
      const shieldState = `${sealed}|${field}|${keptHere}|${p.floors}|${monBase}|${failing}`
      const ptr = shieldState === v.vuBouclier ? null : Transform.getMutableOrNull(v.door)
      const pv = shieldState === v.vuBouclier ? null : Transform.getMutableOrNull(v.glass)
      if (ptr !== null && pv !== null) {
        v.vuBouclier = shieldState
        const h = p.floors * FLOOR_HEIGHT + 0.6
        // LOCAL: both walls are children of the base's own root (a world position here once drew the dome a base away, 1 Sep).
        const plein = Vector3.create(BASE_SIDE + 2 * SHIELD_MARGIN, h, BASE_SIDE + 2 * SHIELD_MARGIN)
        ptr.position = Vector3.create(0, h / 2, 0)
        pv.position = Vector3.create(0, h / 2, 0)
        if (failing >= 0 && !sealed) {
          // From the ground up to the share of the height this try reaches.
          ptr.position = Vector3.create(0, h * failing / 2, 0)
          ptr.scale = failing > 0 ? Vector3.create(plein.x, h * failing, plein.z) : Vector3.Zero()
        } else ptr.scale = field ? plein : Vector3.Zero()
        pv.scale = sealed ? plein : Vector3.Zero()
        // A wall never animates: a deleted looping tween is completed by the renderer and stood the door back up (11 Sep).
        for (const e of [v.door, v.glass]) {
          if (Tween.has(e)) Tween.deleteFrom(e)
          if (TweenSequence.has(e)) TweenSequence.deleteFrom(e)
        }
        const glassSolid = sealed && !monBase
        if (glassSolid && !MeshCollider.has(v.glass)) MeshCollider.setBox(v.glass)
        else if (!glassSolid && MeshCollider.has(v.glass)) MeshCollider.deleteFrom(v.glass)
        if (keptHere && !MeshCollider.has(v.door)) MeshCollider.setBox(v.door)
        else if (!keptHere && MeshCollider.has(v.door)) MeshCollider.deleteFrom(v.door)
      }
      if (keptHere) {
        warnAtWall(p.ownerId, t.position.x, t.position.z, p.floors, () => closureLine(p.ownerName, closure, shortDuration(closure.until - now)))
      } else if (sealed && !monBase) {
        warnAtWall(p.ownerId, t.position.x, t.position.z, p.floors, () => `SEALED  ·  opens in ${shortDuration(Number(p.lockedUntil) - now)}`)
      }

      if (!v.loin) tenirLaPorte(v, sealed ? Number(p.lockedUntil) : 0, now)

      // The lock pad: the one control of the base that is a thing on its floor.
      /*
        Plus de colonne au-dessus de sa base.

        Elle repondait a "comment reconnait-on la sienne", et la reponse est venue d'ailleurs:
        depuis que chaque piece posee lache sa monnaie, une base qui CRACHE DES PIECES est la
        sienne, puisque c'est la seule qui le fasse pour ce joueur (proprietaire, 7 Sep). Le
        repere est donc porte par la mecanique elle-meme au lieu d'un objet ajoute par-dessus:
        un signal de moins a dessiner, a expliquer et a entretenir.
      */
      if (monBase) tenirLePave(v.racine, p.lockedUntil, accentPour(p), p.skin)

      // The signature only carries STRUCTURAL state. A value that ticks every second
      // (a countdown, a gauge) belongs on its own element: inside a cache key it forces
      // a full rebuild each second, which restarts item rotation tweens from identity.
      settleBlocks(v)
      if (!structurel) continue
      syncBlocks(v, Math.max(1, Math.min(p.floors, v.floors.length)), modelesDe(p))
      v.signature = sig
      v.sigItems = p.items
      v.sigSentries = p.sentryFloors
      v.ownerId = p.ownerId

      const mine = monBase
      const verb = mine
        ? 'Pick up'
        : 'Steal'
      for (let k = 0; k < v.items.length; k++) {
        const code = p.items[k]
        const label = code === undefined || code === VIDE
          ? verb
          : `${verb} ${nomDuCode(code)} · ${formatIncome(incomeForMe(code, p.superBase === true))}/s${isAsleep(code, p.superBase === true) ? ' · asleep' : ''}`
        PointerEvents.createOrReplace(v.items[k], {
          pointerEvents: [
            { eventType: PointerEventType.PET_DOWN, eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: label } }
          ]
        })
      }

      /*
        A pedestal has exactly two states, and each state sets EVERYTHING that describes it.

        The old block set what it happened to think of in each branch: the occupied branch
        never restored the scale the empty branch had zeroed, so a pedestal that had been empty
        once stayed invisible for ever; the empty branch never removed the tween the occupied
        one had started, so a sold item kept turning on its plinth. Every fix moved the bug to
        the other branch. Position, scale, material, silhouette, pad, light, tween and
        mounted model are the facts of a pedestal; both states write all of them, in the one
        order that survives the engine: tweens off, transform written whole, tweens back on. A tween that is still alive rewrites the
        Transform next frame, so anything set before deleting it is lost.
      */
      for (let k = 0; k < v.items.length; k++) {
        const ent = v.items[k]
        const tr = Transform.getMutableOrNull(ent)
        if (tr === null) continue
        const d = slotPosition(k)
        const occupe = k < p.items.length && p.items[k] !== VIDE

        // 1. Tweens off, whatever the state: nothing below is safe while one is running.
        Tween.deleteFrom(ent)
        TweenSequence.deleteFrom(ent)

        if (!occupe) {
          // 2a. Empty: under the floor, no size, no model. Material is irrelevant unseen.
          tr.position = Vector3.create(0, -5, 0)
          tr.scale = Vector3.Zero()
          toyFloat(ent, null)
          demonter(ent)
          clearShape(ent)
          clearPedestal(ent)
          clearLight(ent)
          clearRays(ent)
          continue
        }

        // 2b. Occupied: every fact written, from the code and from the base that holds it.
        const code = p.items[k]
        // An Eclipse outside a super base sleeps: its own file, in stone, with no light, no crown, and nothing moves.
        const asleep = isAsleep(code, p.superBase === true)
        const r = rarity(rarityOf(code))
        const m = mutation(mutationDe(code))
        // A trait is worth five times the base: it shows as light and a little size, not a new shape.
        const traits = traitsDe(code)
        const size = r.size * (m.mult > 1 ? 1.12 : 1) * (1 + 0.05 * traits)
        // `dy` is the slab's top face. A hair of air, the pad, then the toy standing on the pad
        // with its centre half its size up. Nothing shares a plane with anything.
        // Its steps, near only: a far base draws neither pad nor steps.
        const lift = v.loin ? 0 : podiumHeight(code)
        tr.position = Vector3.create(d.dx, d.dy + JEU + PEDESTAL_THICKNESS + lift + size / 2, d.dz)
        tr.rotation = Quaternion.Identity()
        tr.scale = Vector3.create(size, size, size)
        if (v.loin) {
          /*
            A far base shows its pieces bare: the baked model, its size, its float and its spin,
            and nothing that would cost the phone a material of its own (pad, silhouette parts,
            rays, light). What the game is about, readable from the other end of the field.
          */
          clearShape(ent)
          clearPedestal(ent)
          clearLight(ent)
          // La couronne part avec le reste: un materiau chacune, en nombre non borne, sur le
          // compteur le plus tendu du jeu. Le raisonnement complet est dans `baseCost`. Ce que la
          // base lointaine garde pour dire qu'il y a du rare dedans: ses pieces, leur taille,
          // leur couleur et leur flottement.
          clearRays(ent)
          remonter(ent, shelfFile(code, p.superBase === true))
          toyFloat(ent, !asleep && rarityOf(code) >= FLOAT_MIN_RARITY ? FLOAT_AMPLITUDE / size : null)
          // No spin at a distance: every tweened piece writes its Transform back into the scene
          // each frame, and a hundred of them cost the scene tick more than every base combined.
          continue
        }
        const hex = itemColor(rarityOf(code), mutationDe(code))
        const c = Color4.fromHexString(hex + 'ff')
        const mutId = mutationDe(code)
        // Gold and Diamond are metal and gem; every other mutation, and rarity itself, glow.
        const mat = estMetal(mutId) ? metalMaterial(hex, mutId, r.glow) : plasticDe(c, r.glow)
        Material.setPbrMaterial(ent, mat)
        // The toy of this rarity, as children: the same silhouette the hand and the belt show.
        rarityShape(ent, rarityOf(code), mat)
        /*
          Every toy stands on a pad; a mutation colours it, and so does a Rare-or-better even
          without a mutation. The pad is emissive geometry, so unlike the point light and the
          bloom halo (both off on a Low preset, which a phone drops to under heat) it glows on
          every device. It is the one glow we fully control (tester, 28 Aug: no bloom at all).
        */
        // Glow comes from RARITY, not from the mutation: a Common Candy is matte pink, a Rare
        // Candy glows (tester, 28 Aug). The mutation only sets the COLOUR of the glow when
        // there is one. Below the rarity threshold, no pad glow whatever the mutation.
        const padHex = !asleep && r.glow >= LIGHT_MIN_GLOW ? (m.mult > 1 ? m.color : hex) : null
        toyPedestal(ent, size, padHex, r.glow + 0.8 * traits, valueStep(code, PRODUCTION_PER_RARITY))
        // Epic and up wear a crown of rays; a mutation lends it its colour.
        toyRays(ent, v.racine, Vector3.create(d.dx, d.dy + JEU + PEDESTAL_THICKNESS + lift + size + 0.35, d.dz),
          !asleep && rarityOf(code) >= RAYS_MIN_RARITY ? (m.mult > 1 ? m.color : hex) : null)
        // Rare and above, or anything mutated, lights the slab it stands on in its own colour.
        // Rarity drives the light; a trait is earned so it adds; a mutation does not (it is colour).
        const eclat = r.glow + 0.8 * traits
        toyLight(ent, !asleep && eclat >= LIGHT_MIN_GLOW ? hex : null, eclat)
        /*
          One shared model per rarity, and the artist decides the silhouette.

          `assets/toy/item-<rarity>.glb`, authored to a unit cube: the entity keeps being
          scaled by rarity and mutation exactly as the box is, so a model exported at one
          metre lands at the right size on every pedestal. Seven files for seven rarities is
          the whole item budget; sixty bases share them and the engine keeps one copy each.
        */
        remonter(ent, shelfFile(code, p.superBase === true))
        // The Secret and the Eclipse float; in the parent's units, since the parent is scaled by `size`.
        toyFloat(ent, !asleep && rarityOf(code) >= FLOAT_MIN_RARITY ? FLOAT_AMPLITUDE / size : null)

        // 3. Tweens back on, last, for the pieces that turn.
        if (!asleep && (r.tours > 0 || m.mult > 1)) {
          // The same angular speed as before, now over a whole turn instead of a half.
          spinLoop(ent, Math.round(720000 / Math.max(1, r.tours + (m.mult > 1 ? 30 : 0))))
        }
      }
    }

    for (const [id, v] of views) {
      if (vivantes.has(id)) continue
      /*
        Une base qui s'en va RETRECIT, elle ne s'evanouit pas.

        Le serveur retire la base de l'absent vu il y a le plus longtemps quand la place vient
        a manquer, et ici tout partait dans la meme image: un batiment entier disparaissait
        d'un coup sous les yeux de qui le regardait, ce qui se lit comme un defaut d'affichage
        et pas comme un evenement du jeu.
        On la retire de `views` TOUT DE SUITE pour que son identifiant soit libre, parce que le
        moteur recycle les numeros d'entite et qu'une vue mourante encore joignable serait
        retrouvee par la base suivante qui heriterait du meme numero.
      */
      mourantes.push({ v, depuis: Date.now() })
      views.delete(id)
    }
  })
}

/**
 * The pedestal the player is facing, on the nearest base, or null.
 *
 * The contextual button's version of the click on a toy. Two conditions, both about the
 * body: within a stride of the pedestal, and facing it, so a player merely walking down a
 * shelf is not offered the toy at their elbow. Of the pedestals that pass, the nearest.
 */
export const PAD_REACH = 2.4
export function padEnFace(): { ownerId: string; k: number; mine: boolean; nom: string; guarded: boolean } | null {
  const pad = padAhead()
  // A new player's shelf offers no STEAL, to whoever stood inside when they arrived: the server would refuse it.
  return pad === null || pad.newcomer ? null : pad
}
/** One's own piece under the eye while no pedestal of the base is free: what SELL offers without lifting it. */
export function shelfSale(): { slot: number; code: number } | null {
  const pad = padAhead()
  return pad !== null && pad.mine && pad.full ? { slot: pad.k, code: pad.code } : null
}
function padAhead(): { ownerId: string; newcomer: boolean; full: boolean; code: number; k: number; mine: boolean; nom: string; guarded: boolean } | null {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return null
  let base: { p: ReturnType<typeof Plot.get>; x: number; z: number } | null = null
  let distance = PLACE_RANGE
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    const bt = Transform.getOrNull(e)
    if (bt === null) continue
    const d = Math.hypot(t.position.x - bt.position.x, t.position.z - bt.position.z)
    if (d > distance) continue
    distance = d
    base = { p, x: bt.position.x, z: bt.position.z }
  }
  if (base === null) return null
  const f = Vector3.rotate(Vector3.create(0, 0, 1), t.rotation)
  const fl = Math.hypot(f.x, f.z)
  let choisi = -1
  let meilleur = PAD_REACH
  for (let k = 0; k < base.p.items.length; k++) {
    if (base.p.items[k] === VIDE) continue
    const s = slotPosition(k)
    if (Math.abs(s.dy - t.position.y) > FLOOR_HEIGHT / 2) continue     // this storey only
    const o = orientToBase(base.z, s.dx, s.dz)
    const dx = base.x + o.dx - t.position.x, dz = base.z + o.dz - t.position.z
    const d = Math.hypot(dx, dz)
    if (d >= meilleur) continue
    if (fl > 0.001 && d > 0.3 && (dx * f.x + dz * f.z) / (d * fl) < 0.35) continue   // behind or beside
    meilleur = d
    choisi = k
  }
  if (choisi < 0) return null
  const mine = base.p.ownerId.toLowerCase() === myClientAddress()
  return {
    ownerId: base.p.ownerId, newcomer: !mine && Number(base.p.newcomerUntil) > serverNow(),
    full: occupe(base.p.items) >= base.p.floors * SLOTS_PER_FLOOR, code: base.p.items[choisi], k: choisi,
    mine,
    // A sentry on this storey fires within the second: the tutorial's hand does not invite there.
    guarded: !mine && (base.p.sentryFloors[Math.floor(choisi / SLOTS_PER_FLOOR)] ?? 0) > 0,
    nom: nomDuCode(base.p.items[choisi])
  }
}

/** The button's act on that pedestal: lift your own, steal anyone else's. */
export function agirSurPad(pad: { ownerId: string; k: number; mine: boolean }): void {
  if (pad.mine) pickUp(pad.k)
  else steal(pad.ownerId, pad.k)
}

/**
 * Your own elevator within reach. Reach covers the landing spot the elevator itself puts
 * the player on (about four metres, facing it), so the spam-press climb keeps working.
 */
export const ELEVATOR_REACH = 4.4
function myElevator(): View | null {
  const moi = myClientAddress()
  for (const v of views.values()) if (v.ownerId.toLowerCase() === moi) return v
  return null
}
export function elevatorInReach(): boolean {
  const t = Transform.getOrNull(engine.PlayerEntity)
  const v = myElevator()
  if (t === null || v === null) return false
  // Un seul etage: la cabine n'est pas dessinee, le bouton ne doit pas la proposer non plus.
  if (v.floors.length < 2) return false
  const r = Transform.getOrNull(v.racine)
  if (r === null) return false
  const el = orientToBase(r.position.z, ASC_X, ASC_Z)
  return Math.hypot(t.position.x - (r.position.x + el.dx), t.position.z - (r.position.z + el.dz)) <= ELEVATOR_REACH
}
export function monterIci(): void {
  const v = myElevator()
  if (v !== null) goUpOneFloor(v)
}
