import { engine, Transform, GltfContainer, MeshRenderer, Material, Entity, Tween, TweenSequence, TweenLoop, EasingFunction } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { Plot, CENTER, BELT_HEIGHT, SLAB_THICKNESS } from '../shared/schemas'
import { plastic } from './toy'
import { currentStep, placingFirstBase } from './tutorial'
import { TutorialStep } from '../shared/tutorial'
import { guidedFreeSquare, slotView } from './slots'
import { crateFoot } from './box'
import { myClientAddress, theftView } from './theft'
import { rushAgeS } from './events'
import { lockPostPoint, raidTarget } from './plots'
import { carryView } from './carry'
import { fuserFront } from './fusion'
import { fuserInvites } from './fusion-ui'
import { fuseStepGuiding, eclipseStepGuiding, eclipseStepTarget } from './step-card'
import { hudGoal } from './goal'
import { isMobile } from '@dcl/sdk/platform'
import { FORCE_MOBILE_LAYOUT } from './theme'

/**
 * The step beacon: where to go, said without a word.
 *
 * The organisers' recap of the Show & Tell asks for "visual guidance instead of text-heavy
 * tutorials", and their live sessions showed why: a player with a paragraph on screen still
 * says "I don't know what to do". The panel says why, the central button says what to
 * press; this is the missing third voice, WHERE. A gold ring breathing on the ground at the
 * current step's target: the crate to smash, the belt to buy from, the neighbour to rob, the
 * square your base can take, your own base when coins wait there. The bobbing chevron that
 * stood over it is kept for a rush's first moments only (`chevronShown`).
 *
 * Two entities, emissive plastic, no light, no collider, no alpha: the phone budget's idea
 * of free. Hidden by scale, parked underground, like every other transient in the scene.
 */
const OR = '#ffd23f'
/** How fast the beacon closes on its next free square, per second. */
const SLIDE_SPEED = 8
/** How long the beacon stands on the belt when a rush begins. */
const RUSH_BEACON_S = 20
let anneau: Entity | null = null
let fleche: Entity | null = null
let filage = 0

/** The middle of my own base, on its floor: at the ground's height the ring lay under the slab. Null before it stands. */
function maBase(): Vector3 | null {
  const moi = myClientAddress()
  for (const [e, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== moi) continue
    const t = Transform.getOrNull(e)
    if (t !== null) return Vector3.create(t.position.x, SLAB_THICKNESS, t.position.z)
  }
  return null
}

/*
  The fuse step's WHERE (step-card.tsx, `fuseStepGuiding`): the beacon on the ground in front of
  the porthole, where the button becomes the fuser's, and the head arrow beyond eight metres. In
  the playtest nobody touched the fuser before the founder named it (10 Dec 2026). A rush's first
  moments keep the belt, as they do for everyone past the steps.
*/
export function fuserCalls(): boolean {
  // The Eclipse step with six Secrets to fuse calls to the fuser the same way (step-card.tsx).
  if (!fuseStepGuiding() && !(eclipseStepGuiding() && eclipseStepTarget() === 'fuser')) return false
  const rush = rushAgeS()
  return !(rush >= 0 && rush < RUSH_BEACON_S)
}
/** Within this distance of the fuser's front the head arrow steps aside: the beacon is in view. */
const FUSER_NEAR_M = 8

/*
  A piece taken before the Lock step is in the player's hands while the step on screen is an older
  one, whose place may be the belt: until it stands on a shelf, the way is home (early-theft.ts).
  The Lock step needs nothing here, its post is inside their own door.
*/
function lootGoesHome(step: TutorialStep | null): boolean {
  return step !== null && step !== 'lock' && carryView.code >= 0 && carryView.vole
}

function cible(): Vector3 | null {
  /*
    A rush points at the belt for its first moments, for everyone past the tutorial. The
    world says a rush is on (the floor flows in its colour) and the chip says what it drops;
    neither says WHERE, and a player at their base asked what the rush was (4 Sep). The
    beacon is the third voice, and it costs nothing that is not already built.
  */
  const rush = rushAgeS()
  const step = currentStep()
  if (step === null) {
    if (rush >= 0 && rush < RUSH_BEACON_S) return Vector3.create(CENTER.x, BELT_HEIGHT, CENTER.z)
    /*
      Past the first fusion the ring alone comes back, each time the machine has something new to
      make. Never with a piece in hand: the button there would feed it, and a fusion just made leaves
      the player holding its result (Explorer, 17 Dec 2026).
    */
    const again = theftView.fusedOnce && carryView.code < 0 && fuserInvites()
    // The Eclipse step with a box the player can pay riding the belt: the belt, as the Buy step points at it.
    if (eclipseStepGuiding() && eclipseStepTarget() === 'belt') return Vector3.create(CENTER.x, BELT_HEIGHT, CENTER.z)
    return fuserCalls() || again ? fuserFront() : null
  }
  // The second storey can be bought: the corner says so in the step's place, and nothing points elsewhere.
  if (hudGoal() !== null) return null
  if (placingFirstBase()) {
    /*
      The first base is a WHERE: the square the hammer builds on, which is where the player
      stands when that is legal and the nearest legal square otherwise (slots.ts). The press
      builds exactly there (design page 1, point 2), so the beacon is the answer to "where will
      it go". It used to search with the base's side as the scene's side, which made every
      square "too close to the edge": the beacon never showed for this step.
    */
    const spot = guidedFreeSquare()
    return spot === null ? null : Vector3.create(spot.x, 0, spot.z)
  }
  if (lootGoesHome(step)) return maBase()
  if (step === 'open') {
    // The crate being opened; before it stands, home, where the OPEN button will put it.
    // Its FOOT: the ring lies on the ground under the target, and the crate's centre put it
    // through the middle of the crate (founder, 20 Nov 2026).
    const caisse = crateFoot()
    if (caisse !== null) return caisse
    // Before the crate stands: the middle of the base, where the OPEN button will put it. Hidden
    // for a few hours on 20 Nov 2026 because a newcomer builds where they stand and the chevron
    // then hangs over their own head; the founder, watching the onboarding the same day, wants
    // it there: it says "here, in your base" for the step.
    return maBase()
  }
  if (step === 'shelve') return maBase()
  // Collecting is the button, and the button pulses with the amount on it: nowhere to go.
  if (step === 'collect') return null
  if (step === 'buy') return Vector3.create(CENTER.x, BELT_HEIGHT, CENTER.z)
  if (step === 'steal') {
    // A storey a first theft can succeed on, or the ramp towards it (plots.ts, `raidTarget`). The step ends when the piece leaves the shelf.
    return raidTarget()?.at ?? null
  }
  // The lock: its own post, and the middle of the base until the post is drawn.
  if (step === 'lock') return lockPostPoint() ?? maBase()
  return null
}

/*
  The chevron is the rush's, and no longer the steps' (founder, 23 Dec 2026, from a tester).

  During a step the head arrow says which way and the hand on the button says what to press; a
  cone bobbing over the target was a third voice saying the same thing, and it confused (« vu
  qu'on a deja la fleche et le doigt sur le bouton il devient confus »). The ring on the ground
  stays: it marks the arrival and puts nothing over anybody's head. Past the steps, a rush's first
  moments keep the chevron over the belt: no arrow leads there, and it is the one mark seen from
  across the plaza.
*/
function chevronShown(): boolean {
  if (currentStep() !== null) return false
  const rush = rushAgeS()
  return rush >= 0 && rush < RUSH_BEACON_S
}

/*
  An arrow over the player's head, pointing at the free square (founder, 18 Nov 2026).

  On a refused square the marker says FOLLOW THE ARROW, and the arrow over the free square is often
  off screen: behind the player, or to one side. So a second arrow travels with the player, above
  their name tag, and always points at that square, the way Crazy Taxi's arrow always points at the
  destination wherever the camera looks. It is a real 3D arrow, not a picture, so it shows the
  direction in the world; it nudges forward and back so the eye catches it.

  A FLAT arrow with sharp edges (founder, 1 Dec 2026). It was a cone on a square bar, and pointing
  at something behind the player it faced the lens nose first: a disc, with nothing of an arrow
  left.

  Level, a flat arrow over the head is seen on its edge from the player's own camera, which stands
  lower than it: a bar. So it ROLLS its face towards the camera when the target is to a side, and
  dips its nose more when the target is behind. Towards a target in front it keeps its first pose,
  nose a little down: a first try leaned the whole arrow back, and facing the target it pointed at
  the sky while the target stood on the ground (founder, 1 Dec 2026).

  The nose rises for one thing: a storey over the player (founder, 30 Dec 2026: « que la fleche
  s'oriente vers le haut quand c'est a un etage »). A fixed angle, since the true one is five degrees
  from across the plaza and reads as level. Once the target is behind the camera it comes back to
  its usual pose: an arrow coming at the lens nose up looks like one going away.
*/
/*
  3.25 m, from 2.75: at 2.75 it read as part of the name tag under it, and at 3.05 it still cut
  the tag a little (founder, 20 Nov 2026). The marker text of a refused square went up with it
  (slots.ts, 4.05 m).
*/
const HEAD_ARROW_Y = 3.25
/** Nose down, in degrees: towards a target in front, and fully behind. */
const NOSE_FRONT = 14
const NOSE_BEHIND = 38
/** Nose up, for a storey over the player: no steeper, the point would cross a base's ceiling, 3.76 m over its floor. */
const NOSE_UP = -30
/** Degrees off the camera's heading: the pose changes between the two, so it never hesitates on the line. */
const FRONT_IN = 38
const FRONT_OUT = 48
/** The turn from one pose to the other, per second: edge-on is passed in a few frames, never held. */
const POSE_SPEED = 9
/** One outline, extruded, one material (tools/model/build-arrow.py). */
const ARROW = 'assets/Models/head-arrow.glb'
/*
  On a phone the arrow lies on the ground at every step (founder, 23 Dec 2026, from a tester: « sur
  mobile, il semblerais que la fleche depasse de l'ecran par le haut »). The phone's camera stands
  three metres behind the player on a pivot at 1.71 m, with a sixty-degree field
  (decentraland/godot-explorer, branch 1.x, player.tscn and camera_rig_helpers.gd, read the same
  day): at the player, the picture ends between 3.2 and 3.4 m up, so an arrow at 3.25 m is cut and
  there is no room left between the name tag and the edge. The ground is always in the picture.
  There it wears a navy rim (tools/model/build-arrow.py): white had no edge on the snow nor on a
  refused square's pale red. The computer keeps the arrow over the head.
*/
const GROUND_ARROW = 'assets/Models/ground-arrow.glb'
/** The same arrow on the ground, for a player with loot over their head. */
const GROUND_ARROW_Y = 0.35
const GROUND_ARROW_AHEAD = 1.7
/** Its height with the nose up, on its middle: the tail stays off the floor. */
const GROUND_ARROW_UP_Y = 0.6
/** Within this distance of the belt's centre the Buy step's arrow steps aside: the player is there. */
const BELT_NEAR_M = 10
/** The same for the lock post: inside the base the beacon on the post is in view. */
const LOCK_NEAR_M = 9
/** The same for the base to rob: its gate and its beacon fill the view. For a storey up the arrow stays on until the player is there. */
const RAID_NEAR_M = 14
const PARKED = Vector3.create(0, -50, 0)
/*
  The arrow TURNS towards its target, it does not jump to it (founder, 16 Dec 2026). The turn closes
  on the heading at this rate per second, measured in time: the same motion at any frame rate, done
  in about a third of a second. And running along the plaza's edge, the square underfoot turns free
  and refused several times a second: the arrow holds its last heading for that long before it
  leaves, so it no longer blinks.
*/
const TURN_SPEED = 10
const HOLD_S = 0.5

function setupHeadArrow(): void {
  const root = engine.addEntity()
  Transform.create(root, { position: PARKED, scale: Vector3.Zero() })
  const nudge = engine.addEntity()
  Transform.create(nudge, { parent: root })
  Tween.create(nudge, {
    mode: Tween.Mode.Move({ start: Vector3.create(0, 0, -0.08), end: Vector3.create(0, 0, 0.22) }),
    duration: 420,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
  TweenSequence.create(nudge, { sequence: [], loop: TweenLoop.TL_YOYO })
  const arrow = engine.addEntity()
  Transform.create(arrow, { parent: nudge })
  GltfContainer.create(arrow, { src: ARROW, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })

  let facing = true
  let pose = 0
  /** 0 to 1: how far the nose has risen towards a storey up. */
  let lift = 0
  let heading = 0
  let rimmed = false
  let held: { x: number; z: number } | null = null
  let holdLeft = 0
  engine.addSystem((dt) => {
    const t = Transform.getMutableOrNull(root)
    if (t === null) return
    /*
      Three moments ask "which way": a first base on a refused square, the Buy step, whose
      target, the belt, is often behind a newcomer who has just shelved inside their base
      (founder, 20 Nov 2026), and the Lock step, which starts in a neighbour's base. Shown
      whichever way the camera looks: for an hour it hid while the belt was on screen, and the founder, facing the belt, looked for it and found nothing.
    */
    const step = hudGoal() !== null ? null : currentStep()
    const placing = placingFirstBase() && slotView.active && slotView.auto && !slotView.valid
    const calling = fuserCalls()
    // Still looking for the first square, on a free one for an instant: the hold below decides.
    const passing = !placing && placingFirstBase() && slotView.active && slotView.auto && holdLeft > 0
    /*
      The Steal step too (17 Dec 2026): it leads to what can be robbed, no longer to the nearest base
      of all, so it may stand across the plaza. Only with empty hands: a piece of
      their own is on its way to a shelf.
    */
    const raiding = step === 'steal' && carryView.code < 0 && !placingFirstBase()
    const loot = lootGoesHome(step) && !placingFirstBase()
    const me = placing || passing || step === 'buy' || step === 'lock' || raiding || loot || calling ? Transform.getOrNull(engine.PlayerEntity) : null
    let spot: { x: number; z: number } | null = null
    let up: Vector3 | null = null
    if (me !== null && placing) { spot = guidedFreeSquare(); held = spot; holdLeft = HOLD_S }
    else if (me !== null && passing) { spot = held; holdLeft -= dt }
    else if (me !== null) {
      const raid = raiding ? raidTarget() : null
      up = raid?.up ?? null
      const goal = calling ? fuserFront() : loot ? maBase() : raiding ? up ?? raid?.at ?? null : step === 'lock' ? lockPostPoint() : CENTER
      const near = calling ? FUSER_NEAR_M : raiding ? (up === null ? RAID_NEAR_M : 0) : loot || step === 'lock' ? LOCK_NEAR_M : BELT_NEAR_M
      if (goal !== null && Math.hypot(goal.x - me.position.x, goal.z - me.position.z) > near) spot = goal
    }
    if (me === null || spot === null) {
      if (t.scale.x !== 0) { t.scale = Vector3.Zero(); t.position = PARKED }
      holdLeft = 0
      return
    }
    const wanted = Math.atan2(spot.x - me.position.x, spot.z - me.position.z) * 180 / Math.PI
    // Appearing, it already points the right way; shown, it turns by the shorter side.
    if (t.scale.x === 0) { heading = wanted; lift = up === null ? 0 : 1 }
    else heading += (((wanted - heading) % 360 + 540) % 360 - 180) * (1 - Math.exp(-dt * TURN_SPEED))
    lift += ((up === null ? 0 : 1) - lift) * Math.min(1, dt * POSE_SPEED)
    const yaw = heading
    /*
      With stolen goods the loot stands where the arrow does (carry.ts, `raiseTrophy`), and higher
      up it would leave the screen: the arrow goes to the ground, a stride ahead on the way home.
    */
    const phone = isMobile() || FORCE_MOBILE_LAYOUT
    if (phone !== rimmed) {
      rimmed = phone
      GltfContainer.getMutable(arrow).src = phone ? GROUND_ARROW : ARROW
    }
    const loaded = phone || (carryView.code >= 0 && carryView.vole)
    const ahead = loaded ? GROUND_ARROW_AHEAD : 0
    const rad = yaw * Math.PI / 180
    const cam = Transform.getOrNull(engine.CameraEntity)
    const f = cam === null ? null : Vector3.rotate(Vector3.Forward(), cam.rotation)
    const off = f === null ? 0 : ((yaw - Math.atan2(f.x, f.z) * 180 / Math.PI) % 360 + 540) % 360 - 180
    const side = Math.abs(off)
    // Full until the target is level with the camera's side, none once it is right behind.
    const rise = lift * (1 - Math.max(0, -Math.cos(side * Math.PI / 180)))
    // On a ramp the ground a stride ahead is a metre up: the arrow on it follows the line to the landing.
    const slope = up === null ? 0 : Math.max(0, up.y - me.position.y) / Math.max(ahead, Math.hypot(up.x - me.position.x, up.z - me.position.z), 1)
    t.position = Vector3.create(
      me.position.x + Math.sin(rad) * ahead,
      me.position.y + (loaded ? GROUND_ARROW_Y + rise * (GROUND_ARROW_UP_Y - GROUND_ARROW_Y) + slope * ahead : HEAD_ARROW_Y),
      me.position.z + Math.cos(rad) * ahead
    )
    // On the ground it lies level but for a storey up: the camera already looks down on it there.
    if (loaded || cam === null) t.rotation = Quaternion.fromEulerDegrees(rise * NOSE_UP, yaw, 0)
    else {
      if (side < FRONT_IN) facing = true
      else if (side > FRONT_OUT) facing = false
      pose += ((facing ? 0 : 1) - pose) * Math.min(1, dt * POSE_SPEED)
      const usual = NOSE_FRONT + pose * (NOSE_BEHIND - NOSE_FRONT) * (1 - Math.cos(side * Math.PI / 180)) / 2
      const nose = usual + rise * (NOSE_UP - usual)
      const roll = pose * Math.max(0, Math.min(60, 38 + (90 - side) * 0.5))
      t.rotation = Quaternion.fromEulerDegrees(nose, yaw, off > 0 ? -roll : roll)
    }
    if (t.scale.x !== 1) t.scale = Vector3.One()
  })
}

export function setupGuidage(): void {
  setupHeadArrow()
  /*
    The genre's marker, not a surveyor's pole. A solid gold column read as amateur noise
    (tester, 31 Aug), and no reference game plants a cylinder: they float a bouncing,
    slowly turning chevron over the target and pulse a flat ring on the ground under it.
    Both ours: emissive plastic, no alpha, no light, two entities as before.
  */
  anneau = engine.addEntity()
  Transform.create(anneau, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  MeshRenderer.setCylinder(anneau, 0.5, 0.5)
  // A glow the gold survives: at 2.2 and 2.6 the emissive ran every channel past white and the
  // marker read as a white disc and a white cone (capture, 20 Nov 2026).
  Material.setPbrMaterial(anneau, plastic(OR, 1))
  fleche = engine.addEntity()
  Transform.create(fleche, { position: Vector3.create(0, -50, 0), scale: Vector3.Zero() })
  // A cone with its apex at the bottom: an arrowhead pointing at the spot.
  MeshRenderer.setCylinder(fleche, 0, 0.5)
  Material.setPbrMaterial(fleche, plastic(OR, 1))

  /*
    The TARGET is looked up five times a second, the MOTION is written every frame.

    Both ran on the five-a-second tick, so the chevron bobbed and turned in five steps a second
    (founder, 20 Nov 2026: "le chevron est a 4 fps"). Finding the target walks the bases and is
    worth throttling: a target moves at walking pace. Two Transforms a frame are not.
  */
  let acc = 1
  let goal: Vector3 | null = null
  let ou: Vector3 | null = null
  engine.addSystem((dt) => {
    acc += dt
    if (acc >= 0.2) { acc = 0; goal = cible() }
    /*
      While the first base is being placed the beacon SLIDES to its next square; everywhere else a
      new target is another place, and the beacon stands there at once. On the square underfoot it
      stands at once too: the ring belongs at the feet, not a step behind them.
    */
    if (goal === null || ou === null || !placingFirstBase() || (slotView.active && slotView.valid)) ou = goal
    else ou = Vector3.lerp(ou, goal, 1 - Math.exp(-dt * SLIDE_SPEED))
    const c = anneau === null ? null : Transform.getMutableOrNull(anneau)
    const f = fleche === null ? null : Transform.getMutableOrNull(fleche)
    if (c === null || f === null) return
    if (ou === null) {
      if (c.scale.x !== 0) { c.scale = Vector3.Zero(); f.scale = Vector3.Zero() }
      return
    }
    const t = Date.now()
    // The ring breathes on the ground; the chevron bobs and slowly turns above the spot.
    const souffle = 1.5 + Math.sin(t / 420) * 0.35
    c.position = Vector3.create(ou.x, ou.y + 0.06, ou.z)
    c.scale = Vector3.create(souffle, 0.04, souffle)
    const bob = Math.sin(t / 320) * 0.35
    // 21 degrees a second, what 4.2 degrees a tick gave at five ticks a second.
    filage = (filage + 21 * dt) % 360
    f.position = Vector3.create(ou.x, ou.y + 2.6 + bob, ou.z)
    f.scale = chevronShown() ? Vector3.create(0.9, 0.75, 0.9) : Vector3.Zero()
    const ft = Transform.getMutableOrNull(fleche as Entity)
    if (ft !== null) ft.rotation = Quaternion.fromEulerDegrees(0, filage, 0)
  })
}
