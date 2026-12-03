import { plasticDe, caisse, FIT, TOY_DIR, spinLoop } from './toy'
import { holster } from './combat'
import { engine, Transform, MeshRenderer, MeshCollider, ColliderLayer, Material, PointerEvents, PointerEventType, InputAction, inputSystem, Tween, TweenSequence, EasingFunction, Entity, AudioSource, timers, GltfContainer, TextShape, Billboard, BillboardMode } from '@dcl/sdk/ecs'
import { Color4, Vector3, Quaternion } from '@dcl/sdk/math'
import { replay } from './sfx'
import { crateBurst } from './vfx'
import { getPlayer } from '@dcl/sdk/players'
import { room } from '../shared/messages'
import { Plot, SLOTS_PER_FLOOR, OPEN_RANGE, occupe } from '../shared/schemas'
import { rarity, crate, mutation, itemName, itemColor, rarityOf, mutationDe } from '../shared/loot-table'
import { alerter } from './theft'
import { verb } from './verb'
import { carryView } from './carry'
import { sendOrHold } from './intent'
import { TOAST } from './theme'
import { preparerRevealToy, ouvrirRevealToy, fermerRevealToy, revealToyView } from './reveal-toy'
import { clicMonde, actionMarker } from './monde'
import { puff } from './impact'
import { LISIBLE_3D } from './texte3d'

let monAdresse = ''

const COUPS = 3
/*
  A crate you walk away from is a crate you did not open.

  The smash phase had exactly one exit, the third blow. Tap OPEN, get distracted, walk off,
  and the phase stayed `smash` for the rest of the session; since the action button tests it
  first, it said SMASH everywhere, at other people's bases, in front of their shelves, and no
  other verb could ever surface (mobile tester, 3 Sep: STEAL "only appeared later", the icon
  "never changed after buying"; all one bug). The crate is not consumed before the third blow,
  so abandoning it costs nothing: it stays in stock.
*/
const SMASH_ABANDON_M = 3.5
const SMASH_TIMEOUT_MS = 20_000

/**
 * One crate at a time, from the floor to your hand.
 *
 * `opening` and `roule` were two booleans, and between them were gaps: after the third blow
 * and before the server answered, and after the reel stopped and before the item landed in
 * the hand, neither was set, so the action button offered OPEN again and a fourth press in a
 * rhythm put a second crate on the floor under the first one's reel. The server refused the
 * second opening, the crate burst into nothing, and the player saw a bug. One phase now, and
 * the interface offers nothing but SMASH while a crate is in flight, whatever the phase.
 */
export type PhaseCaisse = 'idle' | 'smash' | 'wait' | 'roll' | 'land'

export const boxView = {
  stock: [] as number[],
  phase: 'idle' as PhaseCaisse,
  /** When a phase that waits on something gives up and returns to idle. */
  phaseJusqua: 0,
  opening: false,
  coups: 0,
  typeEnCours: 0,
  roule: false,
  /**
   * The reel, and where it has travelled to.
   *
   * `reel` is a strip of candidate rarities with the real result planted at REEL_WIN, and
   * `progres` is how many cards have passed the centre line so far, as a float. One number
   * drives the whole animation, so the interface only has to read it and draw.
   */
  reel: [] as number[],
  progres: 0,
  /** When the strip stopped, for the pop and the flash the interface draws from it. */
  gagneA: 0,
  /*
    Une revelation SANS roulette: la fusion n'a pas tire au sort, elle a produit.

    La roulette est le tambour d'une caisse, et elle se dessine des que `resultat` est pose.
    La fusion reutilise la meme revelation, qui est deja le moment "vous avez obtenu quelque
    chose" du jeu, mais elle arrive sans tirage: montrer une bande qui s'arrete mentirait sur
    ce qui vient de se passer.
  */
  sansRoulette: false,
  /** The last card that crossed the line, so the tick plays once per card. */
  dernierPas: 0,
  resultat: -1,
  resultatMutation: 0,
  resultatTraits: 0,
  resultatJusqua: 0,
  state: 'expose',
  message: ''
}

let crateMesh: Entity
let hitSound: Entity
let sonBurst: Entity
let sonLand: Entity
let sonMutation: Entity
let sonReveal: Entity
let sonRevealUncommon: Entity
let sonRevealRare: Entity
let sonRevealBig: Entity
let sonRevealLegendary: Entity
let sonRevealHuge: Entity
let sonRevealSecret: Entity
/** How many chips the opening throws. A single blow throws a handful, see `frapper`. */
const ECLATS = 14
let sonTic: Entity
let sonTic2: Entity
let dernierTic = 0
let bascule = false

/*
  Two emitters, and a floor on the rate.

  One AudioSource restarted per card cannot be heard when the cards fly: each restart cuts the
  one before it, so the start of a spin was silence and the end was a click (owner, 5 Sep).
  Alternating two sources lets a blip finish while the next begins, and refusing to fire more
  than once every 70 ms turns the opening rattle into a rhythm.
*/
function ticRoulette(): void {
  const t = Date.now()
  if (t - dernierTic < 70) return
  dernierTic = t
  bascule = !bascule
  jouer(bascule ? sonTic : sonTic2)
}
let left = 0
let reelS = 1

/**
 * Length of the strip, where the winning card sits in it, and how long it runs.
 *
 * The run is the reward's own drumroll, so it grows with the rarity: a Common is over in three
 * seconds, a Secret crawls for more than six. Loot-box openings across the genre put their
 * whole effect in that delay before the reveal, and the reference reels (CS:GO and its clones)
 * run five to eight seconds over a strip far longer than the window. Forty-four cards at two
 * hundred pixels is a strip of nine metres of screen for a window that shows eight of them.
 */
const REEL_LEN = 44
export const REEL_WIN = 38

/**
 * The beat between the strip stopping and the hero rising, matched to the sting's riser so
 * the glyph lands ON the impact: nothing for the small pulls, the riser's length above.
 *
 * It lives here rather than in the interface because the 3D piece keys on the same beat, and
 * two copies of one number is how a picture and an object end up arriving apart.
 */
// The risers of `tools/sounds/build-reveal-tiers.py`: Epic 0.22 s, Legendary 0.28, Mythic 0.34, Secret 0.38.
const RISER_MS = [0, 0, 0, 220, 280, 340, 380]
export function revealHold(rarete: number): number { return RISER_MS[Math.max(0, Math.min(RISER_MS.length - 1, rarete))] }
const REEL_BASE_S = 3.0
const REEL_PER_RARITY_S = 0.55

/**
 * A plausible strip to scroll past.
 *
 * The cards the player does not win still have to look like things they could have won,
 * so the filler is drawn against falling weights rather than uniformly: mostly commons,
 * the occasional legendary, which is what makes the strip read as a gamble.
 */
const POIDS_REEL = [50, 24, 10, 6, 5, 3, 2]
function rareteDecor(): number {
  const total = POIDS_REEL.reduce((a, b) => a + b, 0)
  let n = Math.random() * total
  for (let i = 0; i < POIDS_REEL.length; i++) {
    n -= POIDS_REEL[i]
    if (n <= 0) return i
  }
  return 0
}

export function setupBox(): void {
  setupCrateGhost()

  crateMesh = engine.addEntity()
  Transform.create(crateMesh, { position: Vector3.create(0, -10, 0), scale: Vector3.create(0, 0, 0) })

  /*
    The blow counter, in the world, over the box.

    It was a plate in the middle of the interface, and it failed twice: it covered the view,
    and the one tester who needed it never read it (owner, 6 Sep). Moving it here is what the
    reference on game feel actually asks for. `Juice it or lose it` (Jonasson and Purho, GDC
    Europe 2012) puts every response ON the object being acted upon, never on a status panel
    beside it: the eye is on the box, so the count goes on the box. Three pips, filled as the
    blows land, billboarded so they read from any angle, outlined so they hold over any floor.

    Its own entity rather than a child of the box: the box's scale is driven by the impact
    tween, and a child would swell and squash with it.
  */
  crateCount = engine.addEntity()
  Transform.create(crateCount, { position: Vector3.create(0, -10, 0), scale: Vector3.create(0.55, 0.55, 0.55) })
  Billboard.create(crateCount, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(crateCount, {
    text: '', fontSize: 4, textColor: Color4.fromHexString('#ffd166ff'), ...LISIBLE_3D
  })
  /*
    La caisse se frappe, elle ne se heurte pas.

    C'est la meme regle que le convoi, et pour la meme raison: cette entite est UNIQUE et sa
    position saute de (0,-10,0) a deux metres devant le joueur, dans une base dont les murs et
    la bordure de la carte sont a quelques metres. Un solide qui apparait la coince le corps
    entre lui et le decor, et le moteur resout l'interpenetration en poussant, sans limite de
    distance. Le proprietaire s'est fait ejecter hors du terrain en ouvrant sa caisse chez lui
    (2 Sep), apres l'avoir ete par le convoi la veille au tapis: deux fois le meme objet, deux
    fois le meme mecanisme.

    Frapper passe par un clic sur elle ou par le bouton contextuel: le pointeur suffit aux
    deux, la physique n'apportait qu'un obstacle qu'on n'a jamais voulu.
  */
  // Solid again, on trial: see belt.ts, same reasoning, same exit if a push reproduces.
  MeshCollider.setBox(crateMesh, ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER)
  PointerEvents.create(crateMesh, {
    pointerEvents: [
      { eventType: PointerEventType.PET_DOWN, eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: 'Smash' } }
    ]
  })

  const emetteur = (clip: string, steal: number): Entity => {
    const e = engine.addEntity()
    Transform.create(e, { parent: engine.PlayerEntity, position: Vector3.create(0, 1, 0) })
    AudioSource.create(e, { audioClipUrl: clip, playing: false, loop: false, volume: steal })
    return e
  }
  // Ledger volumes (tools/sounds/README.md): the smash is heard several times a reveal, and
  // the burst's file peaks at full scale, so full volume on top of it is clipping.
  hitSound = emetteur('assets/sounds/hit.wav', 0.75)
  sonBurst = emetteur('assets/sounds/burst.wav', 0.9)
  sonMutation = emetteur('assets/sounds/mutation.wav', 0.75)
  sonLand = emetteur('assets/sounds/land.wav', 0.8)
  /*
    The reveal ladder, set from a measurement rather than by ear (owner, 11 Sep: "rare and
    above is too loud"). Integrated loudness of each file to ITU-R BS.1770, times the volume
    below, gave: common -19.6, rare -15.4, big -13.5, huge -15.0 LUFS. Two faults. The ladder
    was INVERTED, big louder than the rarest tier, because the huge file is intrinsically
    quieter and carried a higher multiplier. And the top of the family sat at the level of the
    theft alarm (-13.2), so opening a good box was as loud as being robbed. The numbers below
    give a monotonic climb of about 1.2 dB a tier, anchored on the common reveal, which nobody
    has complained about: -19.6, -18.4, -17.3, -16.0, every one under the alarm. They also
    bring each file's peak to -2.6 dBFS or lower, where they were reaching -1.6: the standard
    (ASWG-R001, portable titles) caps true peak at -1 dBTP, and a phone speaker is exactly
    where inter-sample peaks turn into harshness. To move the whole family, scale all four.

    Three steps joined on 3 Nov, measured the same way and placed on the same climb: Uncommon
    -19.0, Legendary -16.7, Secret -15.8 LUFS. Secret is held at 0.80, which keeps its peak at
    -2.7 dBFS; it still sits above Mythic. Seven files now, scale all seven.
  */
  sonReveal = emetteur('assets/sounds/reveal.wav', 0.85)
  sonRevealUncommon = emetteur('assets/sounds/reveal-uncommon.wav', 0.79)
  sonRevealRare = emetteur('assets/sounds/reveal-rare.wav', 0.6)
  sonRevealBig = emetteur('assets/sounds/reveal-big.wav', 0.55)
  sonRevealLegendary = emetteur('assets/sounds/reveal-legendary.wav', 0.62)
  sonRevealHuge = emetteur('assets/sounds/reveal-huge.wav', 0.8)
  sonRevealSecret = emetteur('assets/sounds/reveal-secret.wav', 0.8)
  sonTic = emetteur('assets/sounds/reel.wav', 0.6)
  sonTic2 = emetteur('assets/sounds/reel.wav', 0.6)
  // Le refus se dit au son, pas au texte: un etage plein est une chose qu'on entend une fois
  // et qu'on comprend, la ou une plaque "FLOOR FULL" reste a lire a chaque tentative.
  refuseSound = emetteur('assets/sounds/tick.wav', 0.35)

  /*
    Plus d'eclats en attente sous le sol.

    Quatorze boites etaient creees ici et garees a dix metres sous terre, a l'echelle zero, en
    attendant la prochaine caisse. Le client les comptait quand meme: quatorze objets rendus,
    quatorze materiaux, en permanence, pour un effet qui dure huit cent cinquante millisecondes
    (mesure du 2 Sep). Ils naissent dans `exploser` et meurent avec l'effet.
  */

  room.onMessage('inventory', (d) => { boxView.stock = [...d.crates] })

  engine.addSystem(() => {
    if (monAdresse !== '') return
    const me = getPlayer()
    if (me !== null) monAdresse = me.userId.toLowerCase()
  })

  room.onMessage('boxResult', (d) => {
    boxView.phase = 'roll'
    /*
      Le drapeau se leve ICI, au depart du tambour, pas a son arret.

      Il etait remis a faux quand la bande s'immobilise, or la roulette se dessine pendant
      TOUT son tour: apres une fusion, qui l'avait mis a vrai, la caisse suivante tournait
      sans que rien ne s'affiche, et le joueur n'a vu que le resultat surgir de nulle part
      (proprietaire, 3 Sep). Un drapeau qui gouverne un affichage se remet a zero au debut de
      cet affichage, jamais a sa fin.
    */
    boxView.sansRoulette = false
    boxView.roule = true
    boxView.resultat = d.rarity
    boxView.resultatMutation = d.mutation
    boxView.resultatTraits = d.traits
    boxView.state = d.state
    boxView.reel = Array.from({ length: REEL_LEN }, () => rareteDecor())
    boxView.reel[REEL_WIN] = d.rarity
    // The real toy, mounted now and hidden: it has the whole spin to load.
    preparerRevealToy(d.rarity * 100 + d.mutation)
    boxView.progres = 0
    boxView.dernierPas = 0
    reelS = REEL_BASE_S + d.rarity * REEL_PER_RARITY_S
    left = reelS

    const depart = lastPosition
    if (depart !== null) {
      /*
        The flight is the FALLBACK, not a second showing.

        A toy leaving the crate and flying to the hand answered "where did it go" back when the
        reveal was a picture. Now the real piece turns in front of the camera and then leaves,
        which says the same thing better: playing both told the story twice and made the moment
        harder to read (owner, 5 Sep). So the flight only happens when the piece did not show,
        which is exactly when the question needs answering.
      */
      timers.setTimeout(() => {
        if (!revealToyView.visible) sendToHand(depart, d.rarity, d.mutation)
      }, Math.round(reelS * 1000) + 120)
    }
  })

  engine.addSystem((dt: number) => {
    if (boxView.opening && clicMonde(crateMesh)) {
      frapper()
    }

    if (boxView.roule) {
      left -= dt
      // Quartic ease-out: the strip leaves fast and crawls onto the winning card, which is
      // the whole tension of the thing. One float, read straight by the interface.
      const t = Math.min(1, Math.max(0, 1 - left / reelS))
      boxView.progres = (1 - Math.pow(1 - t, 4)) * REEL_WIN
      // One tick per card crossing the line: the rhythm IS the deceleration.
      const pas = Math.floor(boxView.progres + 0.5)
      if (pas !== boxView.dernierPas) { boxView.dernierPas = pas; ticRoulette() }
      if (left <= 0) {
        boxView.roule = false
        boxView.phase = 'land'
        boxView.phaseJusqua = Date.now() + 5000
        boxView.progres = REEL_WIN
        boxView.sansRoulette = false
        boxView.gagneA = Date.now()
        // The stop has its own weight, under the sting that climbs out of it.
        jouer(sonLand)
        jouerReveal(boxView.resultat)
        timers.setTimeout(ouvrirRevealToy, revealHold(boxView.resultat))
        // Long enough to read the name once, gone before it outstays the win: the
        // genre closes its reveals fast and lets the item in the hand carry the memory.
        boxView.resultatJusqua = Date.now() + 2200
        console.log(`[CLIENT] crate ouverte -> ${itemName(boxView.resultat, boxView.resultatMutation)}`)
      }
    } else if (boxView.resultat >= 0 && Date.now() > boxView.resultatJusqua) {
      boxView.resultat = -1
      boxView.message = ''
      fermerRevealToy()
    }

    // The two waits end on what they wait for, or on a timeout when it never comes: the
    // server refusing the opening, or the item not reaching the hand.
    const now = Date.now()
    if (boxView.phase === 'smash') {
      const c = cratePosition()
      const pl = Transform.getOrNull(engine.PlayerEntity)
      const loin = c !== null && pl !== null && Math.hypot(pl.position.x - c.x, pl.position.z - c.z) > SMASH_ABANDON_M
      if (loin || now > boxView.phaseJusqua) abandonSmash()
    }
    if (boxView.phase === 'wait' && now > boxView.phaseJusqua) boxView.phase = 'idle'
    if (boxView.phase === 'land' && (carryView.code >= 0 || now > boxView.phaseJusqua)) boxView.phase = 'idle'
  })
}

/** One blow on the crate in front of you, from a click on it or from the action button. */
/** Give up on the crate in front of you: phase back to idle, mesh away, stock untouched. */
function abandonSmash(): void {
  boxView.phase = 'idle'
  boxView.opening = false
  boxView.coups = 0
  majCompteur()
  const t = Transform.getMutableOrNull(crateMesh)
  if (t !== null) t.scale = Vector3.Zero()
  console.log('[CLIENT] crate opening abandoned, crate stays in stock')
}

/** The three pips over the box: filled for blows landed, hollow for blows left. */
function majCompteur(): void {
  const ts = TextShape.getMutableOrNull(crateCount)
  const tc = Transform.getMutableOrNull(crateCount)
  const tb = Transform.getOrNull(crateMesh)
  if (ts === null || tc === null || tb === null) return
  if (!boxView.opening) { tc.position = Vector3.create(0, -10, 0); ts.text = ''; return }
  const b = crate(boxView.typeEnCours)
  tc.position = Vector3.create(tb.position.x, tb.position.y + b.size * 0.95, tb.position.z)
  let s = ''
  for (let i = 0; i < COUPS; i++) s += (i < boxView.coups ? '\u25c6' : '\u25c7') + (i < COUPS - 1 ? ' ' : '')
  ts.text = s
}

export function frapper(): void {
  if (!boxView.opening) return
  boxView.coups += 1
  // Every blow buys more time: only a crate nobody is hitting gets abandoned.
  boxView.phaseJusqua = Date.now() + SMASH_TIMEOUT_MS
  const b = crate(boxView.typeEnCours)
  /*
    A blow that reads as a blow: squash, kick, debris, and a crate that ends up smaller.

    It squashed for a fifth of a second and changed colour, and the tester's words were that
    the crate "did not look like it was breaking" (owner, 6 Sep). Colour is the one channel a
    newcomer will not read as damage. So the blow now carries what every reference for this
    beat carries (Jonasson and Purho, GDC Europe 2012, on squash, particles and sound layered
    on one impact): a deeper squash, a turn of the box on its axis so the hit has a direction,
    a burst of the box's own colour at the point of contact, and a box that SWELLS on every
    blow, so the three hits read in the silhouette alone.

    It shrank in the first version, and the owner named the error: an opening is a rising
    curve, and something getting smaller as you hit it is the curve run backwards (6 Sep). It
    now swells a tenth per blow, which is the "about to burst" read every chest opening in the
    genre uses, and the burst at the third blow is then a release rather than a disappearance.
  */
  const fin = b.size * (1 + (boxView.coups / COUPS) * 0.30)
  Tween.createOrReplace(crateMesh, {
    mode: Tween.Mode.Scale({
      start: Vector3.create(fin * 0.6, fin * 1.34, fin * 0.6),
      end: Vector3.create(fin, fin, fin)
    }),
    duration: 220,
    easingFunction: EasingFunction.EF_EASEOUTELASTIC,
    currentTime: 0
  })
  const tk = Transform.getMutableOrNull(crateMesh)
  if (tk !== null) {
    tk.rotation = Quaternion.fromEulerDegrees(0, 25 + boxView.coups * 34, 0)
    /*
      The burst sat at 0.3 of the box's own size above its centre, which is INSIDE the box.
      A billboard drawn inside an opaque cube is hidden by it: all that ever showed was the
      thin ring reaching past the silhouette, and the blow read as having no impact at all
      (owner, 7 Sep). At 0.62 it clears the top face, which is also where the mallet lands.
    */
    const sol = tk.position.y - b.size / 2
    puff(Vector3.create(tk.position.x, tk.position.y + b.size * 0.62, tk.position.z), b.color, b.size * 1.5)
    /*
      And chips fly off, on EVERY blow.

      The shard emitter existed and only the third blow called it, so the two blows that are
      supposed to build the tension had nothing leaving the box: nothing was seen to break
      (owner, 7 Sep, "on voit pas les eclats quand on smash"). Five small ones, a fifth of
      the final burst's reach: enough to say the box is giving, not enough to spend its
      release. The third blow still fires both, so the burst is a step up rather than the
      first thing that happens.
    */
    projeter(Vector3.create(tk.position.x, tk.position.y + b.size * 0.2, tk.position.z),
      b.color, sol, 5, b.size * 0.75, b.size * 0.11, 620)
  }
  jouer(hitSound)
  majCompteur()

  // The crate heats up as it is hit: the whole thing, lid, straps and body, glows harder.
  // Pas de disque au sol: la caisse qu'on ouvre flotte a hauteur de poitrine, son disque
  // flottait avec elle, en plein milieu de rien (proprietaire, 3 Sep). Le disque est une
  // flaque de lumiere pour une caisse POSEE, il n'a de sens que sur le tapis.
  caisse(crateMesh, boxView.typeEnCours, boxView.coups / COUPS, false)
  // The heat is repainted on a mesh whose scale the tween now owns, so the shrink is applied
  // to the tween's target only; nothing here writes the scale back.

  if (boxView.coups >= COUPS) {
    boxView.opening = false
    majCompteur()
    boxView.phase = 'wait'
    boxView.phaseJusqua = Date.now() + 6000
    const t = Transform.getOrNull(crateMesh)
    if (t !== null) exploser(Vector3.create(t.position.x, t.position.y, t.position.z), boxView.typeEnCours, b.color, t.position.y - b.size / 2)
    storeCrate()
    const tier = boxView.typeEnCours
    sendOrHold(() => { void room.send('openBox', { crateTier: tier }) })
  }
}

let crateCount: Entity
let refuseSound: Entity
/**
 * Montre la revelation pour un code deja decide, sans tirage: la sortie du fuser.
 *
 * Le fuser n'annoncait son resultat que par une ligne de texte de cinq secondes. C'est le
 * seul acte DETERMINISTE du jeu, celui qu'on paie plus cher que le hasard justement pour
 * l'obtenir, et il n'avait aucun moment. La revelation des caisses existe deja, elle est
 * centree, elle a son rayon, sa pop et son son: la reutiliser donne au fuser son evenement
 * sans une seule interface de plus (proprietaire, 3 Sep).
 */
export function revealItem(code: number): void {
  boxView.sansRoulette = true
  boxView.resultat = rarityOf(code)
  boxView.resultatMutation = mutationDe(code)
  boxView.gagneA = Date.now()
  boxView.resultatJusqua = Date.now() + 2600
  jouerReveal(boxView.resultat)
  // A fusion has no strip, so the piece has no spin to load in: it shows if it makes it.
  preparerRevealToy(code)
  timers.setTimeout(ouvrirRevealToy, revealHold(boxView.resultat))
}

export function refuseWithSound(): void { jouer(refuseSound) }

let lastPosition: Vector3 | null = null

/*
  The reveal is a LADDER, not one clip.

  Every rarity shared a single sting, which flattened the most emotional moment in the game:
  a Secret sounded exactly like a Common. The genre's answer is that the higher the pull, the
  the sound CHANGES with the step, not only its length: a wooden blip for the small pulls, a
  bell for a Rare, a riser and a lasting ring for Epic and Legendary, and for the top a riser,
  a low impact and a held chord (tools/sounds/build-reveal-tiers.py has the reasoning). One
  clip per rarity since 3 Nov: four served seven, and three neighbouring pairs sounded alike.
*/
function jouerReveal(rarete: number): void {
  const ladder = [sonReveal, sonRevealUncommon, sonRevealRare, sonRevealBig, sonRevealLegendary, sonRevealHuge, sonRevealSecret]
  jouer(ladder[Math.max(0, Math.min(ladder.length - 1, rarete))])
  // A mutated piece adds one layer over that sting, the same layer for all fourteen: the
  // ladder the ear reads stays the rarity's, and the shimmer says this one is not plain.
  if (boxView.resultatMutation > 0) jouer(sonMutation)
}

function jouer(e: Entity): void {
  replay(e)
}

/**
 * Chips thrown off the box, in whatever quantity the moment deserves.
 *
 * This was written inside the final burst and could only ever be the final burst. Every
 * number that describes the SIZE of the moment is an argument now, so the same throw serves
 * a single blow (few, short, small) and the opening (many, far, big), and the two cannot
 * drift apart.
 *
 * Each call owns its own batch and its own timer. The old version kept ONE shared array and
 * one timer over it, wiping whatever was in the array when the timer fired: two throws
 * inside the same second and the first one's timer deleted the second one's shards on the
 * spot. Harmless while only the third blow threw; a guaranteed bug the moment every blow does.
 */
const ECLATS_MAX = 44
const eclatsVivants = new Set<Entity>()

function projeter(center: Vector3, color: string, sol: number, combien: number,
  portee: number, taille: number, vie: number): void {
  // A ceiling rather than a queue: a player hammering the button cannot flood the scene.
  if (eclatsVivants.size + combien > ECLATS_MAX) return
  const c = Color4.fromHexString(color + 'ff')
  const lot: Entity[] = []
  for (let i = 0; i < combien; i++) {
    const e = engine.addEntity()
    const s = taille * (0.8 + (i % 3) * 0.2)
    Transform.create(e, { position: center, scale: Vector3.create(s, s, s) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, plasticDe(c, 1.4))
    eclatsVivants.add(e)
    lot.push(e)
    const a = (i / combien) * Math.PI * 2 + Math.random() * 0.7
    const h = portee * (0.35 + (i % 3) * 0.28)
    const r = portee * (0.7 + (i % 4) * 0.2)
    const haut = Vector3.create(center.x + Math.cos(a) * r, center.y + h, center.z + Math.sin(a) * r)
    Tween.createOrReplace(e, {
      mode: Tween.Mode.Move({ start: center, end: haut }),
      duration: Math.round(vie * 0.32),
      easingFunction: EasingFunction.EF_EASEOUTQUAD
    })
    TweenSequence.createOrReplace(e, {
      sequence: [{
        mode: Tween.Mode.Move({
          // Onto the floor the box is standing on. It fell to a hardcoded world y of 0.2,
          // so a box opened upstairs threw its chips down through the slab (owner's floor
          // rule, 7 Sep: what falls, falls onto the storey it fell from).
          start: haut,
          end: Vector3.create(center.x + Math.cos(a) * r * 1.5, sol + taille * 0.5, center.z + Math.sin(a) * r * 1.5)
        }),
        duration: Math.round(vie * 0.62),
        easingFunction: EasingFunction.EF_EASEINQUAD
      }]
    })
  }
  timers.setTimeout(() => {
    for (const e of lot) if (eclatsVivants.delete(e)) engine.removeEntity(e)
  }, vie)
}

function exploser(center: Vector3, crateId: number, color: string, sol: number): void {
  lastPosition = center
  jouer(sonBurst)
  /*
    The release gets its peak (3 Nov). Each of the three blows had a flash and the burst that
    pays them off had none, so the gesture was louder than the result. Feedback belongs on the
    result (Kao et al., CHI 2024: an effect played only on success raised felt competence, the
    same effect on every swing lowered it), and a burst opens on a flash of a few frames before
    its core and debris. In the crate's own colour and wider than the box, so it clears the
    silhouette: a white flash vanished on the base's light floor, where most crates open
    (capture, 3 Nov), and a flash reads by contrast with what is behind it. From Epic a second,
    larger one in warm white a beat later, so the tier shows in the shape of the moment and not
    only in how many particles fly.
  */
  const b = crate(crateId)
  const peak = Vector3.create(center.x, center.y + b.size * 0.3, center.z)
  puff(peak, color, b.size * 2.4)
  if (b.tier >= 3) timers.setTimeout(() => puff(peak, '#ffe9a8', b.size * 3.2), 90)
  projeter(center, color, sol, ECLATS, 2.2, 0.16, 850)
  crateBurst(crateId, center)
}

function storeCrate(): void {
  Tween.deleteFrom(crateMesh)
  const t = Transform.getMutableOrNull(crateMesh)
  if (t !== null) { t.scale = Vector3.create(0, 0, 0); t.position = Vector3.create(0, -10, 0) }
}

/**
 * The reveal flies to the player's hand, because that is where the server puts it.
 *
 * Opening used to file the item straight onto a shelf after the reel, and the flight went
 * to the base. Since carrying became the one verb, a fresh item lands in the hand like a
 * stolen one does, and the player walks it to whichever pedestal they choose: the same
 * placement they already have for everything else, with the green marker.
 */
function sendToHand(from: Vector3, rarityId: number, mut = 0): void {
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null) return
  const target = Vector3.create(me.position.x, me.position.y + 1.0, me.position.z)

  const e = engine.addEntity()
  const r = rarity(rarityId)
  Transform.create(e, { position: from })
  // The thing that flies to the hand is the piece that was won, spinning as it goes; a
  // coloured cube stood in here from before the chess set existed. Secret has no file on
  // purpose (the star is a primitive), so it keeps the cube in its own colour.
  const visuel = engine.addEntity()
  const fichier = `item-${rarityId}.glb`
  const f = FIT[fichier]
  if (rarityId <= 5 && f !== undefined) {
    Transform.create(visuel, { parent: e, scale: Vector3.create(f.scale * r.size, f.scale * r.size, f.scale * r.size) })
    GltfContainer.create(visuel, { src: TOY_DIR + fichier, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  } else {
    Transform.create(visuel, { parent: e, scale: Vector3.create(r.size, r.size, r.size) })
    MeshRenderer.setBox(visuel)
    const c = Color4.fromHexString(itemColor(rarityId, mut) + 'ff')
    Material.setPbrMaterial(visuel, plasticDe(c, 1.2))
  }
  spinLoop(visuel, 1120)

  const haut = Vector3.create((from.x + target.x) / 2, Math.max(from.y, target.y) + 5, (from.z + target.z) / 2)
  Tween.createOrReplace(e, {
    mode: Tween.Mode.Move({ start: from, end: haut }),
    duration: 420,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
  TweenSequence.createOrReplace(e, {
    sequence: [{
      mode: Tween.Mode.Move({ start: haut, end: target }),
      duration: 520,
      easingFunction: EasingFunction.EF_EASEINQUAD
    }]
  })
  timers.setTimeout(() => engine.removeEntityWithChildren(e), 1100)
}

function myBasePosition(): Vector3 | null {
  if (monAdresse === '') return null
  for (const [ent, p] of engine.getEntitiesWith(Plot, Transform)) {
    if (p.ownerId.toLowerCase() !== monAdresse) continue
    const t = Transform.get(ent)
    return Vector3.create(t.position.x, 1.4, t.position.z)
  }
  return null
}

export function maBasePleine(): boolean {
  const me = getPlayer()
  if (me === null) return false
  const a = me.userId.toLowerCase()
  for (const [, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== a) continue
    return occupe(p.items) >= SLOTS_PER_FLOOR * p.floors
  }
  return false
}

/** Whether a crate can be smashed from where the player stands, for the button to say so. */
export function peutOuvrirIci(): boolean {
  const base = myBasePosition()
  if (base === null || !Transform.has(engine.PlayerEntity)) return false
  const p = Transform.get(engine.PlayerEntity).position
  return Math.sqrt((p.x - base.x) ** 2 + (p.z - base.z) ** 2) <= OPEN_RANGE
}

/**
 * Smash a crate, at the base and nowhere else.
 *
 * It used to appear two metres in front of the player wherever they happened to be, which
 * made the delivery pointless: the convoy carried the crate home, and the crate then
 * reappeared somewhere else entirely. It is now put down between the player and their own
 * base, so the thing they walked home is the thing they break open.
 */
/**
 * Le fantome de la caisse: la ou elle tombera si on ouvre maintenant.
 *
 * Ouvrir pose la caisse a deux metres devant soi, sur l'etage ou l'on se tient, et seulement
 * a portee de sa propre base. Rien ne le disait: le joueur appuyait et decouvrait ou la chose
 * atterrissait (testeur, 1 Sep). Le marqueur reprend exactement le calcul de `openCrate`, a la
 * taille et a l'inclinaison de la caisse qui sera ouverte, en vert translucide comme celui de
 * la pose d'objet, avec la ligne du couvercle pour qu'il se lise comme une caisse et pas comme
 * un cube. Il disparait des que l'ouverture commence, la vraie caisse prenant sa place.
 */
let crateGhost: Entity
let fantomeCouvercle: Entity
const CRATE_GREEN = Color4.create(0.35, 0.95, 0.45, 0.34)

function setupCrateGhost(): void {
  crateGhost = engine.addEntity()
  Transform.create(crateGhost, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  MeshRenderer.setBox(crateGhost)
  Material.setPbrMaterial(crateGhost, plasticDe(CRATE_GREEN, 0.5))

  fantomeCouvercle = engine.addEntity()
  Transform.create(fantomeCouvercle, { parent: crateGhost, position: Vector3.create(0, 0.32, 0), scale: Vector3.create(1.04, 0.1, 1.04) })
  MeshRenderer.setBox(fantomeCouvercle)
  Material.setPbrMaterial(fantomeCouvercle, plasticDe(Color4.create(0.35, 0.95, 0.45, 0.6), 0.9))
  // Pressed, it sets the crate down as OPEN does (monde.ts, `actionMarker`). It shows exactly while OPEN is the offer.
  actionMarker(crateGhost, ['ouvrir-caisse'])

  engine.addSystem(() => {
    const t = Transform.getMutableOrNull(crateGhost)
    if (t === null) return
    /*
      Le marqueur obeit au BOUTON, pas a ses propres conditions.

      Tant qu'il decidait tout seul, il pouvait s'afficher pendant qu'une pression allait faire
      autre chose: monter par l'ascenseur, voler un socle, ramasser sa piece, nourrir la
      machine. Deux marqueurs verts a l'ecran, et plus personne ne sait lequel la touche sert
      (proprietaire, 1 Sep). `nextAction()` est le seul arbitre, il publie le verb choisi, et
      ce marqueur ne se montre que quand ce verb est exactement "ouvrir une caisse".
    */
    const pret = verb.id === 'ouvrir-caisse'
    if (!pret || !Transform.has(engine.PlayerEntity)) {
      if (t.scale.x !== 0) t.scale = Vector3.Zero()
      return
    }
    const p = Transform.get(engine.PlayerEntity)
    const b = crate(Math.max(...boxView.stock))
    const f = Vector3.rotate(Vector3.create(0, 0, 1), p.rotation)
    const plat = Math.sqrt(f.x * f.x + f.z * f.z)
    const ux = plat < 0.01 ? 0 : f.x / plat
    const uz = plat < 0.01 ? 1 : f.z / plat
    t.position = Vector3.create(p.position.x + ux * 2, p.position.y + b.size / 2 + 0.02, p.position.z + uz * 2)
    t.scale = Vector3.create(b.size, b.size, b.size)
    t.rotation = Quaternion.fromEulerDegrees(0, 25, 0)
  })
}

export function openCrate(crateTier: number): void {
  // The smash is a world click, and world clicks are refused while the weapon is out (H4,
  // 11 Sep); the E path was already refused. A crate is opened with the weapon away.
  holster()
  if (boxView.phase !== 'idle') return
  if (!boxView.stock.includes(crateTier)) return
  if (!Transform.has(engine.PlayerEntity)) return

  const base = myBasePosition()
  if (base === null) {
    alerter('BUILD YOUR BASE FIRST', '#ff6b6b', TOAST.result)
    return
  }
  if (!peutOuvrirIci()) {
    alerter('GO TO YOUR BASE TO OPEN IT', '#ffd166', TOAST.result)
    return
  }
  if (maBasePleine()) {
    alerter('BASE FULL  ·  SELL, FUSE OR BUY A FLOOR', '#ff6b6b', TOAST.result)
    return
  }

  const p = Transform.get(engine.PlayerEntity)
  const b = crate(crateTier)

  boxView.phase = 'smash'
  boxView.phaseJusqua = Date.now() + SMASH_TIMEOUT_MS
  boxView.opening = true
  boxView.coups = 0
  boxView.typeEnCours = crateTier
  boxView.message = ''
  timers.setTimeout(majCompteur, 0)

  /*
    In front of the player, at the player's height.

    It used to spawn two metres from the CENTRE of the base at ground level, whichever
    storey the player was on: open a crate on the third floor and it appeared downstairs,
    out of reach. It now sits two metres ahead of where they stand, on their storey, so
    smashing it is a thing you do where you are.
  */
  const f = Vector3.rotate(Vector3.create(0, 0, 1), p.rotation)
  const plat = Math.sqrt(f.x * f.x + f.z * f.z)
  const ux = plat < 0.01 ? 0 : f.x / plat
  const uz = plat < 0.01 ? 1 : f.z / plat
  void base

  const t = Transform.getMutableOrNull(crateMesh)
  if (t !== null) {
    // On the floor of the storey the player stands on, two metres ahead, turned a little.
    t.position = Vector3.create(p.position.x + ux * 2, p.position.y + b.size / 2 + 0.02, p.position.z + uz * 2)
    t.scale = Vector3.create(b.size, b.size, b.size)
    t.rotation = Quaternion.fromEulerDegrees(0, 25, 0)
  }
  caisse(crateMesh, crateTier, 0, false)
}

export function openBestCrate(): void {
  if (boxView.stock.length === 0) return
  openCrate(Math.max(...boxView.stock))
}

/** The crate currently standing at the base, if one is being opened: the beacon's target. */
/** The floor under the crate being opened: where a ground marker belongs, not at the crate's centre. */
export function crateFoot(): Vector3 | null {
  if (!boxView.opening) return null
  const t = Transform.getOrNull(crateMesh)
  if (t === null || t.scale.x <= 0) return null
  return Vector3.create(t.position.x, t.position.y - t.scale.y / 2, t.position.z)
}

export function cratePosition(): Vector3 | null {
  if (!boxView.opening) return null
  const t = Transform.getOrNull(crateMesh)
  if (t === null || t.scale.x <= 0) return null
  return Vector3.create(t.position.x, t.position.y, t.position.z)
}
