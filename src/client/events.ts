import { engine, Material, Entity, AudioSource, Transform, Tween, TextureWrapMode, TextureMovementType, PBMaterial_PbrMaterial, MeshRenderer } from '@dcl/sdk/ecs'
import { Vector2, Vector3, Color3, Color4 } from '@dcl/sdk/math'
import { replay } from './sfx'
import { Event, EVENT_THEMES, SCENE_SIDE, GrandRush, GRAND_RUSH_UTC_HOUR } from '../shared/schemas'
import { mutation, CRATES, nomDuCode } from '../shared/loot-table'
import { room } from '../shared/messages'
import { raidView } from './raid'
import { alerterEnFile } from './theft'
import { crateArrives } from './crate-arrival'
import { plastic, TOY } from './toy'
import { TOAST } from './theme'
import { startRushAir, stopRushAir } from './vfx'
import { FESTIVE, SNOW_GROUND } from '../shared/festive'
import { GRAND_PRIZE_ON, GRAND_PRIZE_TOTAL, GRAND_PROBE, GRAND_PROBE_PRIZE_MS, PRIZE_WINDOW_MS, prizeWindowStart } from '../shared/grand-rush'

/**
 * What an event looks like, which is the part that makes it one.
 *
 * The genre's own column for this is titled "Environmental Changes", and every example in it
 * is the WORLD changing rather than a panel appearing. Ours changes the FLOOR, and only the
 * floor: the theme's mat and its colour, under the player's feet, where the event is played.
 *
 * L'heure du ciel a ete essayee et retiree (proprietaire, 7 Sep: "l'effet n'a pas ete
 * apprecie"). Elle avait aussi un defaut que son retrait a mis au jour: la fin d'un rush ne
 * rendait pas l'heure de depart. Le demarrage posait midi, la remise a zero posait 10h30, donc
 * la place restait definitivement plus matinale apres le premier rush de la session. Le ciel
 * est desormais pose une fois dans `setup.ts` et plus rien n'y touche.
 *
 * The HUD line follows the documented conveyance for timers: announced once in the player's
 * main gaze, then living at the top with the remaining time, in the theme's colour, with the
 * theme's name as its icon.
 */
/** `sinceMs`: when the running rush began on this clock; the corner chip flies in from it. */
export const eventView = { theme: -1, name: '', color: '#ffffff', leftS: 0, grand: false, nextGrandS: 0, sinceMs: 0 }

const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * The player's own Grand Rush prize count (shared/grand-rush.ts), written by client/grand-rush.ts
 * and read here by the chip and the card. `rank` 0: not ranked. `guest`: plays without a wallet.
 * `gainedAt`: when a base last counted, for the "+1 BASE" that pops beside the chip.
 */
export const rushPrize = { bases: 0, rank: 0, guest: false, gainedAt: 0 }
/** How long the "+1 BASE" stays beside the chip. */
export const RUSH_GAIN_MS = 1800
/**
 * The prize's hour is open. It has its own clock since 16 Dec 2026 (server/grand-rush.ts): it opens
 * with the Grand Rush and runs on for the hour, so it is read from the server's own record, not from
 * the rush.
 */
export function prizeRushRunning(): boolean {
  if (!GRAND_PRIZE_ON) return false
  for (const [, g] of engine.getEntitiesWith(GrandRush)) if (g.running) return true
  return false
}
/** When this client first saw the prize open: the probe's window has no fixed hour to read. */
let prizeSeenAt = 0
/** The end of the open prize window, read from the hour every client knows. */
function prizeEndMs(now: number): number {
  if (GRAND_PROBE) return prizeSeenAt + GRAND_PROBE_PRIZE_MS
  const start = prizeWindowStart(now, GRAND_RUSH_UTC_HOUR)
  return start === null ? now : start + PRIZE_WINDOW_MS
}
/** Seconds left in the prize's hour, 0 when it is not open. */
export function prizeLeftS(): number {
  if (!prizeRushRunning()) { prizeSeenAt = 0; return 0 }
  const now = Date.now()
  if (prizeSeenAt === 0) prizeSeenAt = now
  return Math.max(0, Math.ceil((prizeEndMs(now) - now) / 1000))
}
/** "21:00 UTC": when the prize's hour ends, for the card and the board. */
export function prizeEndLabel(): string {
  const end = (GRAND_RUSH_UTC_HOUR + Math.round(PRIZE_WINDOW_MS / 3_600_000)) % 24
  return `${String(end).padStart(2, '0')}:00 UTC`
}
/** The prize's colour when no rush lends it one: the board's gold. */
const PRIZE_GOLD = '#ffd447'

/**
 * The band's one line: the raid boss, or nothing.

 * The running rush used to sit here too, for its whole span: a plate in the top centre for
 * three to five minutes, wider than its words and with the words off their middle (mobile
 * tester's screenshot, 3 Sep). The conveyance this file follows says a timer, once
 * announced in the player's gaze, moves to a PERMANENT location; and the rest of this HUD
 * says where permanent things go: the corner column, with the free-crate clock and the
 * countdown to the next grand rush, at caption size. The centre stays for the raid, which
 * is a fight with a health figure and a direction, not a clock.
 */
export function raidLine(): { text: string; color: string } | null {
  if (!raidView.active) return null
  // The distance is what turns the line into a direction: the beam says which way, this says
  // how far, and together they answer "where is it" without a minimap.
  const loin = raidView.distance > 0 ? `  ·  ${raidView.distance} m` : ''
  const top = raidView.topName !== '' ? `  ·  ${raidView.topName}` : ''
  return { text: `RAID BOSS  ${mmss(raidView.leftS)}${loin}${top}`, color: '#ff6b6b' }
}

/**
 * The rush now running, for the corner column: a crate in the rush's colour, the multiplier
 * its drops carry, and the time left. The name is gone from the chip: "GOLD RUSH" made a
 * tester ask what a gold rush was (4 Sep), while a crate glowing gold next to "x1.25" says
 * what the belt is dropping without a word. `mult` is what the crate icon is tinted with.
 */
export function rushChip(): { text: string; color: string; mult: number } | null {
  const prize = prizeRushRunning()
  /*
    After the rush's ten minutes the prize's hour runs on: the chip stays, in the board's gold, with
    the hour's time left, the count and the place (founder, 16 Dec 2026: players came after 20:10 UTC).
  */
  if (eventView.theme < 0) {
    if (!prize) return null
    const n = rushPrize.bases
    const place = rushPrize.rank > 0 ? `  ·  #${rushPrize.rank}` : ''
    return { text: `PRIZE  ${mmss(prizeLeftS())}  ·  ${n} ${n === 1 ? 'BASE' : 'BASES'}${place}`, color: PRIZE_GOLD, mult: 1 }
  }
  const m = mutation(eventView.theme)
  /*
    With the prize, the chip is the player's score: the time, their count of different bases and
    their place (design/grand-rush-prize.md, "During": one unit, read at a glance in the middle of
    a theft). The multiplier leaves the chip for the hour; the card still says it.

    An ordinary rush opens inside the hour too, three times on 16 Dec 2026, and its own chip then
    took the count, the place and the hour's clock off the screen for five minutes each time (local
    preview, 17 Dec 2026). The score stays for the whole hour; the rush lends it its colour.
  */
  if (prize) {
    const n = rushPrize.bases
    const place = rushPrize.rank > 0 ? `  ·  #${rushPrize.rank}` : ''
    // The hour's time, not the rush's: the count goes on after the ten minutes, and one clock is read as one end.
    return { text: `${eventView.grand ? 'GRAND' : 'PRIZE'}  ${mmss(prizeLeftS())}  ·  ${n} ${n === 1 ? 'BASE' : 'BASES'}${place}`, color: eventView.color, mult: m.mult }
  }
  return { text: `${eventView.grand ? 'GRAND  ' : ''}x${m.mult}   ${mmss(eventView.leftS)}`, color: eventView.color, mult: m.mult }
}

/*
  The rush card: what a rush IS, in one picture and two short lines, shown on demand.

  The genre's event pattern: an icon on the HUD, and the explanation behind a tap on it,
  never pushed as running text (a tester asked "what is a gold rush?" while the sentence
  toast was on screen, 4 Sep). It shows itself once per session, at the first rush, for
  four seconds; after that only a tap on the chip brings it back. It replaces the sentence
  toast entirely: the chip flying in from the centre, the floor flowing in the colour, the
  bell and the beacon on the belt are the announcement.

  Its clock starts when it is first DRAWN, not when it is opened. Opened under the loading picture
  or behind a window, its four seconds ran out unseen: a player who came in during the Grand Rush
  of 15 Dec 2026 closed their tutorial window on a purple floor and no word about it. The interface
  asks `rushCardVisible` only when the screen is free, so the first ask is the first sight.

  The Grand Rush with its prize opens the card every day, for longer: it carries the day's rule,
  and a rule is read, not glanced at.
*/
export const rushCard = { open: false, until: 0, holdMs: 0 }
let rushCardSeen = false

export function openRushCard(auto: boolean): void {
  rushCard.open = true
  rushCard.until = 0
  rushCard.holdMs = !auto || prizeRushRunning() ? 7000 : 4000
}
export function closeRushCard(): void { rushCard.open = false }
/** When the interface last asked for the card: it asks every frame the card can be drawn. */
let rushCardAskedAt = 0
export function rushCardVisible(): boolean {
  if (!rushCard.open) return false
  const now = Date.now()
  if (rushCard.until === 0) rushCard.until = now + rushCard.holdMs
  /*
    The clock runs only while the card is drawn. Asked from a free screen only, its first ask was
    its first sight, but a window that opened over it later still ate its seconds: a client loaded
    during the prize's hour opened the card, then the tutorial step window covered it until it had
    run out (local preview, 16 Dec 2026). A gap of a second between two asks is time it was not on
    screen; a slow phone draws several frames a second, so its clock still runs.
  */
  else if (now - rushCardAskedAt > 1000) rushCard.until += now - rushCardAskedAt
  rushCardAskedAt = now
  if ((eventView.theme < 0 && !prizeRushRunning()) || now > rushCard.until) { rushCard.open = false; return false }
  return true
}

/** The crate the running rush handed this player, named on the card; cleared with the rush. */
const rushGift = { caisse: '', theme: -1 }

/**
 * What the card says: the rush's name and colour, what its crates carry, the time left, and the gift if one came.
 * `rule`: the prize's rule in one line, for the Grand Rush that has one; `guest`: this player cannot win as they are.
 */
export function rushInfo(): { name: string; color: string; toy: string; mult: number; leftS: number; grand: boolean; gift: string; rule: string; guest: boolean } | null {
  const prize = prizeRushRunning()
  // The hour's end is said on the third line: with it, this one ran off the card (local preview, 16 Dec 2026).
  const rule = prize ? `Rob different bases. Top 3 share ${GRAND_PRIZE_TOTAL} MANA.` : ''
  // The prize's hour after the rush: the card says the rule and the hour's time, with no belt to describe.
  if (eventView.theme < 0) {
    if (!prize) return null
    return { name: 'RUSH PRIZE', color: PRIZE_GOLD, toy: '', mult: 1, leftS: prizeLeftS(), grand: true, gift: '', rule, guest: rushPrize.guest }
  }
  const m = mutation(eventView.theme)
  const gift = rushGift.theme === eventView.theme && rushGift.caisse !== '' ? `a ${rushGift.caisse} for being here` : ''
  // With the prize the time is the hour's, as on the chip: one end, read the same in both places.
  return { name: eventView.name, color: eventView.color, toy: m.name.toUpperCase(), mult: m.mult, leftS: prize ? prizeLeftS() : eventView.leftS, grand: eventView.grand, gift, rule, guest: prize && rushPrize.guest }
}

/** Seconds since the running rush began, or -1. The beacon and the flight read it. */
export function rushAgeS(): number {
  return eventView.theme < 0 ? -1 : (Date.now() - eventView.sinceMs) / 1000
}

/**
 * The countdown to the grand rush, for a small chip in the corner. It can stand for an hour,
 * and an hour in the middle of the screen is furniture (tester, 27 Aug): it goes where the
 * other standing facts go, under the money, at caption size.
 */
export function nextBigText(): { text: string; color: string } | null {
  /*
    LE BOSS EN COURS TIENT CETTE MEME PLACE, et il tenait le centre de l'ecran.

    Sa ligne vivante, temps restant, distance et meneur, occupait un bloc de 52 px dans la
    bande du haut, ce qui poussait toute la colonne de toasts de 52 px vers le bas, soit sept
    pour cent de la hauteur d'un telephone, pendant les trois minutes ou il y a le plus de
    choses a dire. Le fichier defendait ce choix ("The centre stays for the raid"), et il avait
    raison quand le boss sortait DEUX fois par heure. Il en sort QUATRE depuis le 8 Sep, et
    l'argument que ce meme fichier oppose au grand rush lui revient dessus: "an hour in the
    middle of the screen is furniture". Un evenement qui revient au quart d'heure n'est plus un
    moment, c'est du mobilier (proprietaire, 8 Sep).

    Et le boss n'a pas besoin de cette place: il est un objet visible sur la place, il porte sa
    propre barre de vie en 3D, une cloche sonne, et une annonce convoque ceux qui sont loin.

    Le compte a rebours AVANT et l'etat PENDANT partagent donc une seule puce, ce qui laisse un
    seul emplacement a apprendre au lieu de deux.
  */
  const live = raidLine()
  if (live !== null) return live
  if (eventView.theme >= 0) return null
  const grand = eventView.nextGrandS > 0 && eventView.nextGrandS <= 3600 ? eventView.nextGrandS : 0
  const raid = raidView.nextS > 0 && raidView.nextS <= 600 ? raidView.nextS : 0
  // The sooner of the two standing facts; the raid within ten minutes, the grand rush within the hour.
  if (raid > 0 && (grand === 0 || raid <= grand)) return { text: `RAID IN ${mmss(raid)}`, color: '#ffd166' }
  if (grand > 0) return { text: `GRAND RUSH IN ${mmss(grand)}`, color: '#ffd166' }
  return null
}

/**
 * What each rush looks like: its mat and its hour of the day.
 *
 * The first version was one cracked-crust texture at full contrast, tinted to saturation and
 * repeated twenty-four times across the plaza: it tiled like a bathroom, and a tester saw a
 * GOLD event with a floor of lava, because glowing cracks read as lava in any colour. The
 * venue is a play mat, so an event is the mat changing: a mid-tone from the palette carries
 * the colour, and a soft pattern with a fifth of contrast breathes underneath at sixteen
 * metres a cell.
 */
/*
  One look per rush theme: which of the three ground mats the venue wears and its tint. The
  three mats are greyscale weaves, so a theme only picks the closest weave and brings its own
  colour. Every theme in EVENT_THEMES needs a line here: the seven added on 5 Sep fell back to
  the Lava look, a Galaxy rush on a lava mat (owner, 5 Sep).
*/
/*
  One floor per rush, painted as a ground: `assets/textures/mat-rush-<theme>.png`, a colour
  tile of its own drawn by `tools/world/build-rush-mats.py`, which says in its header what a
  ground is allowed to do. Three shared weaves under a tint gave a Lava rush a brown mat with
  faint smears (owner, 5 Sep: "il faut que chaque sol soit propre dans son design et discret
  ou petant selon ce que dit la litterature"). The image carries the colour now, so the
  albedo is white; `lueur` is how much of the same image is fed back as emissive, so the
  cracks, the stars, the grid and the flecks light up and the plates do not.
*/
/*
  THE REPEAT MOVES FROM THE MATERIAL TO THE MESH, so the floor can flow on a phone too.

  The mat used to carry its repetition in the material (`tiling: 192/8`), and the drift was
  then desktop-only, because the mobile explorer's texture tween overwrites the material's UV
  scale. Read again in the CURRENT source on 9 Sep, and it is still there: `apply_uv_to_mesh`
  in godot-explorer `lib/src/scene_runner/components/tween.rs` writes
  `set_uv1_scale(tex_anim.uv_scale)` on every animated frame, and `TextureAnimation::default()`
  in `scene.rs` sets `uv_scale` to (1, 1). In offset mode nothing ever changes that field, so
  the material's tiling is replaced by 1 and one mat cell stretches over the whole venue.

  The belt already solved this by making (1, 1) the truth: its repetition is baked into
  `belt-strip.png`. A ground of 192 m cannot bake 24 repeats, that is a 6144 px image per
  theme. But there is a third place to put a repeat, and it is free: the MESH. A plane whose
  UVs run 0..n repeats the texture n times with the material left at tiling 1, which is
  exactly the value the mobile tween forces. Both explorers then agree, and the cost on the
  three counters we watch is zero: same texture, same material, same draw call, same plane.

  `uvsRepetes` is the documented helper, from the official Set UVs section of the materials
  guide: sixteen numbers, the plane's two faces, corners lower-left, lower-right, upper-right,
  upper-left, the south face mirrored.
*/
function uvsRepetes(n: number): number[] {
  return [
    0, 0, n, 0, n, n, 0, n,
    n, 0, 0, 0, 0, n, n, n
  ]
}

/*
  `maille` is metres per repeat of the mat, `vitesse` its drift in repeats per second; both
  default to the venue's stride. The rainbow is the one mat whose motif is a full hue cycle,
  and a full cycle every eight metres is bands of sixty centimetres: at any distance that is
  moire, not a rainbow (owner, 6 Sep: "trop serre, du bruit"). Four times the repeat gives
  bands of nearly three metres, and the wide weave is what the owner likes about that floor.

  WHAT THE SAME CHANGE GOT WRONG, and it is a lesson about which quantity a floor is read by.
  Widening the repeat came with a drift cut to a quarter, so that the mat kept the same METRES
  PER SECOND as the others. That is the right invariant for a mat with FEATURES: on lava you
  follow a crack, on the galaxy a star, and what reads is the speed that feature travels over
  the ground. The rainbow has no feature to follow. `rainbow(x, y)` in build-rush-mats.py is
  `h = (x + y) % 1.0` under a mottle of six percent: a pure diagonal hue ramp, no edge
  anywhere. The only thing an eye can see moving is the rate the hue turns under one's feet,
  and that rate is REPEATS per second, not metres. Quartering it made the floor four times
  less alive, not equally alive: one hue cycle every 267 s against a rush that lasts 300 s
  (`EVENT_MS`), so the colour barely came round once and the floor read as frozen (owner,
  9 Sep: "j'aimerais qu'il defile lentement, comme les autres").

  MEASURED, AND THE FIRST FIX WAS NOT ENOUGH. Giving the rainbow the venue's own 0.015 back
  was still read as barely moving (owner, 9 Sep: "ca defile mais tres lentement"). Two captures
  21 s apart from a fixed camera, hue read at three scanlines: +0.084 cycle, so 0.0040 cycles
  per second, one sweep every 250 s against a rush that lasts 300. The commanded 0.015 does not
  arrive as 0.015: the measured ratio is 0.267, and MAILLE_SOL / maille is 8 / 32 = 0.25, so the
  offset's unit appears to be the venue's stride and not one repeat of the mat. [One measurement,
  one plausible rule: treat the ratio as observed, not as established.]

  Whatever the mechanism, the correction it dictates is exact: a mat with a repeat n times wider
  needs n times the drift to turn at the same rate, so the rainbow carries 0.060 where the others
  carry 0.015. That brings the sweep to about one a minute, five over a rush, the same rhythm the
  other nine mats have always had, with four times the band width.
*/
const LOOK: Record<number, { lueur: number; maille?: number; vitesse?: number }> = {
  1: { lueur: 0.0 },     // golden hour
  5: { lueur: 0.55 },    // dusk, red horizon: the cracks glow
  9: { lueur: 0.2 },     // night: faint veins
  6: { lueur: 0.45 },     // deep night: the stars
  7: { lueur: 0.0 },     // dawn, half and half
  8: { lueur: 0.35 },    // late evening: the flecks
  10: { lueur: 0.0 },    // sunrise light
  11: { lueur: 0.0, maille: 32, vitesse: 0.060 },  // clear morning: wide bands, four times the drift to match  // clear morning: wide bands, the venue's own drift
  12: { lueur: 0.5 },    // neon hour: the grid
  13: { lueur: 0.0 }     // blue hour before dawn
}
let sol: Entity | null = null
let solCouleur = ''
let dernierTheme = -1
let cloche: Entity | null = null

export function setEventFloor(entity: Entity, base: string): void { sol = entity; solCouleur = base }

/**
 * The floor at rest: a matte play mat. Defined once, for the venue that builds it and the event
 * that hands it back.
 *
 * It names a texture on purpose. A material written without a texture field does not clear
 * the one the client is drawing: after the first Gold rush the floor went back to green and
 * kept its cracks. Naming one is what makes the swap happen, and the one named is the quiet
 * checker: a flat floor gave the eye nothing that moves, so running read as standing still
 * (tester, 28 Aug). Same recipe as the event mats, a fraction of their contrast.
 */
export function groundMaterial(hex: string): PBMaterial_PbrMaterial {
  if (FESTIVE) {
    // A little of its own light: white in full sun still reads grey on this venue without it.
    return {
      ...plastic(SNOW_GROUND), roughness: 1, emissiveColor: Color3.fromHexString(SNOW_GROUND), emissiveIntensity: 0.4,
      texture: Material.Texture.Common({
        src: 'assets/textures/mat-snow.png',
        wrapMode: TextureWrapMode.TWM_REPEAT,
        tiling: Vector2.create(SCENE_SIDE / SNOW_TILE, SCENE_SIDE / SNOW_TILE)
      })
    }
  }
  return {
    ...plastic(hex), roughness: 0.9,
    texture: Material.Texture.Common({
      src: 'assets/textures/mat-grass.png',
      wrapMode: TextureWrapMode.TWM_REPEAT,
      tiling: Vector2.create(SCENE_SIDE / MAILLE_HERBE, SCENE_SIDE / MAILLE_HERBE)
    })
  }
}

/*
  The floor does not change colour, it starts to flow.

  A tint is a change the eye adapts to in seconds; motion is not. During an event the floor
  takes a cracked-crust texture that slides slowly, tinted by the theme (the albedo colour
  multiplies the image), so one grey image is molten gold in Gold Hour and lava in Lava Hour.
  The tint is the mutation's own hue pushed to full brightness: the first version used dark
  tints meant for a flat floor, and under the dusk sky the whole venue read as black with
  faint veins. Eight-metre cells across the venue. Both states write both facts, material and
  tween, so an event that ended leaves neither behind.
*/
/**
 * Metres per repeat of a rush mat. Eight: the motifs are drawn for that stride (two metre
 * grid cells on the Cyber floor, plates of a metre or two on the Lava one), and at sixteen the
 * same tile read as smears too large to be anything.
 */
const MAILLE_SOL = 8
/*
  The venue lives in permanent late morning, like the genre it belongs to: the references
  play in fixed daylight because night desaturates a colourful game into grey (the tester
  judged the grass "too muted" at night, 31 Aug, and he was right about the cause). The
  world config pins the same hour for production; this component covers the local preview
  and gives the rushes something to RESTORE, where they used to hand the sky back to the
  global clock and whatever hour it happened to be.
*/
/** The resting checker: two 2 m tiles per repeat, the genre's stride-sized grain. */
const MAILLE_HERBE = 4
/** Metres per repeat of the snow: drifts a stride or two long. */
const SNOW_TILE = 12

export function setupEvents(): void {
  /*
    The rush's gift is told on the CARD, not in a toast. The toast repeated the rush's name
    beside the chip and the card that already announce it: two announcements of one event
    (owner, 4 Sep, "the old lava toast still shows"). The crate itself is in the pocket and
    the crate count on the button says so; the card's last line names the gift while the
    rush runs. A trait gained is a fact about ONE toy, rare, and keeps a short toast of its
    own, without the rush's name in it.
  */
  room.onMessage('rushGift', (d) => {
    rushGift.caisse = CRATES[d.crateTier]?.name ?? 'crate'
    rushGift.theme = eventView.theme
    // Everyone present gets one, with no press: it comes on stage (crate-arrival.ts).
    crateArrives(d.crateTier, `${d.grand ? 'GRAND ' : ''}${d.name} GIFT`)
    if (d.code >= 0) alerterEnFile(`YOUR ${nomDuCode(d.code).toUpperCase()} GAINED A TRAIT`, '#ffd166', TOAST.result)
  })

  // A sound with the announcement: the HUD guidelines want timers to have an audio cue, and a
  // player looking at their base cannot see the belt line change colour.
  cloche = engine.addEntity()
  Transform.create(cloche, { parent: engine.PlayerEntity, position: Vector3.create(0, 1, 0) })
  // A bell of its own: this played the common crate's two wooden notes, so a rush starting
  // sounded like somebody opening a Basic Crate (ledger, 5 Sep).
  AudioSource.create(cloche, { audioClipUrl: 'assets/sounds/bell.wav', playing: false, loop: false, volume: 0.8 })

  engine.addSystem(() => {
    const now = Date.now()
    let theme = -1, until = 0, grand = false, prochainGrand = 0
    for (const [, e] of engine.getEntitiesWith(Event)) { theme = e.theme; until = e.untilMs; grand = e.grand; prochainGrand = e.nextGrandMs }
    const actif = theme >= 0 && until > now
    eventView.grand = actif && grand
    eventView.nextGrandS = prochainGrand > now ? Math.ceil((prochainGrand - now) / 1000) : 0
    const t = actif ? EVENT_THEMES.find((x) => x.theme === theme) : undefined

    eventView.theme = actif ? theme : -1
    eventView.name = t?.name ?? ''
    eventView.color = actif ? mutation(theme).color : '#ffffff'
    eventView.leftS = actif ? Math.max(0, Math.ceil((until - now) / 1000)) : 0

    if (eventView.theme === dernierTheme) return
    dernierTheme = eventView.theme
    if (actif) eventView.sinceMs = now

    if (actif && t !== undefined) {
      // The first rush of the session explains itself once; the rest is the chip and the world.
      // And the Grand Rush with its prize says its rule every day.
      if (!rushCardSeen || prizeRushRunning()) { rushCardSeen = true; openRushCard(true) }
      replay(cloche)
      startRushAir(theme)
      const look = LOOK[theme] ?? LOOK[5]
      /*
        Le CIEL ne bouge plus, jamais.

        Chaque theme portait son heure du jour, et un rush plongeait la place au crepuscule ou
        a l'aube. L'effet n'a pas ete apprecie (proprietaire, 7 Sep) et le retirer coute deux
        lignes: l'heure est posee une fois pour toutes au demarrage (`setup.ts`, midi), et un
        evenement ne la touche plus. Ce qui change pendant un rush reste le TAPIS, qui est sous
        les pieds et non au-dessus de la tete: c'est la ou l'evenement se joue, et c'est assez.
      */
      if (sol !== null) {
        MeshRenderer.setPlane(sol, uvsRepetes(Math.round(SCENE_SIDE / (look.maille ?? MAILLE_SOL))))
        const mat = Material.Texture.Common({
          src: `assets/textures/mat-rush-${LOOK[theme] === undefined ? 5 : theme}.png`,
          wrapMode: TextureWrapMode.TWM_REPEAT
        })
        Material.setPbrMaterial(sol, {
          texture: mat,
          albedoColor: Color4.White(),
          emissiveTexture: look.lueur > 0 ? mat : undefined,
          emissiveColor: look.lueur > 0 ? Color3.create(look.lueur, look.lueur, look.lueur) : undefined,
          emissiveIntensity: look.lueur > 0 ? 1 : undefined,
          metallic: 0,
          roughness: 0.95
        })
        // Every client now, phone included: with the repeat on the mesh, (1, 1) is the scale
        // both explorers agree on, and the one the mobile tween forces anyway.
        Tween.setTextureMoveContinuous(sol, Vector2.create(1, 0.6), look.vitesse ?? 0.015, TextureMovementType.TMT_OFFSET)
      }
    } else {
      stopRushAir()
      if (sol !== null && solCouleur !== '') {
        // The plane takes its plain UVs back: the grass keeps its repeat in the material, and
        // with no tween left on the entity nothing overwrites that scale.
        MeshRenderer.setPlane(sol)
        Material.setPbrMaterial(sol, groundMaterial(solCouleur))
        Tween.deleteFrom(sol)
      }
    }
  })
}
