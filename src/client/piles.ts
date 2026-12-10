import { engine, Transform, Entity, GltfContainer, TextShape, Billboard, BillboardMode, Tween, EasingFunction, PlayerIdentityData } from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4 } from '@dcl/sdk/math'
import { DroppedCoins, DROP_KIND } from '../shared/schemas'
import { room } from '../shared/messages'
import { formatIncome } from '../shared/loot-table'
import { floatAmount } from './juice'
import { cue } from './ui-kit'
import { spinLoop } from './toy'
import { LISIBLE_3D } from './texte3d'
import { measureFloor, isMe, reportFloor } from './floor'
import { COIN_MODEL, COIN_THICKNESS, STAGGER_MS, flightPose } from './coin-flight'

/*
  Coins knocked loose onto the plaza: a shot, a sentry's tithe, the raid boss's slam, its rain.
  The server owns them; this module draws them and their pickup.

  Two things the founder named on 10 Dec 2026, both filmed frame by frame the same day:
  - they hung in the air: a pile sits at the height of the player it fell from, so a player hit
    mid-jump left it 1.4 to 2.1 m over the snow. Each client now measures the floor under the
    pile and draws it falling there; the player it fell from reports that floor (floor.ts);
  - picking them up was "pas du tout satisfaisant comme peut l'etre les pieces de la base": the
    pile vanished between two frames, 75 ms, and only the amount floated up. It is now the base's
    pickup: gold coins of the base's model, which hop and fly into the chest of whoever takes
    them, one after the other, with the base's cash sound for the taker (coin-flight.ts). Everyone
    around sees them fly, so a scramble shows who got the money.
*/

/** The standing coin: readable from the far side of a base (owner, 3 Sep), the size the pile had. */
const STAND_D = 0.8
/** Two coins lying at its foot make it a pile and not a token. */
const LIE_D = 0.5
const LYING = [{ x: 0.5, z: 0.2, yaw: 20 }, { x: -0.42, z: -0.28, yaw: 110 }]
/** The fall starts this far above where the pile was published, or above its floor. */
const FALL_FROM_M = 1.2
/** A pile gone from the server waits this long for the word of who took it before it just goes. */
const WAIT_PICK_MS = 700
/** Past this from the camera nobody sees a flight: the pile simply goes. */
const SEEN_M = 45
const GOLD = Color4.fromHexString('#ffd166ff')

type Coin = { e: Entity; size: number }
type Pile = {
  x: number; y: number; z: number
  amount: number; untilMs: number
  built: boolean
  chute: Entity | null; pivot: Entity | null; label: Entity | null
  coins: Coin[]
  sec: number
  goneAt: number
  flight: { start: number; by: string; from: Vector3[] } | null
  phase: number
}
const piles = new Map<number, Pile>()
/*
  Piles already taken, by entity, until the server's removal of the entity has arrived: the word
  of who took it can come first, and a pile whose coins have flown must not be drawn again.
*/
const taken = new Map<number, number>()
const TAKEN_KEEP_MS = 5000

/** One model per coin drawn, billed by the level-of-detail budget (plots.ts). */
export function pileCoinCount(): number {
  let n = 0
  for (const p of piles.values()) n += p.coins.length
  return n
}

function label(p: Pile): string {
  // The owner lock, counted down on the pile: the number is what a toast used to say.
  const reste = Math.max(0, Math.ceil((p.untilMs - Date.now()) / 1000))
  return reste > 0 ? `${formatIncome(p.amount)}  ·  ${reste}s` : formatIncome(p.amount)
}

function coinAt(parent: Entity, position: Vector3, rotation: Quaternion, size: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent, position, rotation, scale: Vector3.create(size, size * COIN_THICKNESS, size) })
  GltfContainer.create(e, { src: COIN_MODEL, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return e
}

/** The pile, falling from above onto the floor measured under it. */
function build(p: Pile, floor: number): void {
  p.built = true
  const sol = Vector3.create(p.x, floor, p.z)
  const top = Math.max(p.y, floor) + FALL_FROM_M
  const haut = Vector3.create(p.x, top, p.z)
  /*
    Two entities for the standing coin, because one can only be doing one thing: an entity
    carries one Tween. The faller falls once with a bounce; the pivot under it turns for ever,
    about the world's vertical, and the coin stands on its edge on the pivot (owner, 7 Sep: a coin
    lying flat and spinning read as a plate). A longer drop takes a little longer to fall.
  */
  const chute = engine.addEntity()
  Transform.create(chute, { position: haut })
  Tween.setMove(chute, haut, sol, 520 + 140 * Math.sqrt(Math.max(0, top - floor - FALL_FROM_M)), EasingFunction.EF_EASEOUTBOUNCE)
  const pivot = engine.addEntity()
  Transform.create(pivot, { parent: chute, position: Vector3.create(0, STAND_D / 2, 0) })
  spinLoop(pivot, 1600)
  p.coins.push({ e: coinAt(pivot, Vector3.Zero(), Quaternion.fromEulerDegrees(90, 0, 0), STAND_D), size: STAND_D })
  for (const l of LYING) {
    p.coins.push({
      e: coinAt(chute, Vector3.create(l.x, (LIE_D * COIN_THICKNESS) / 2, l.z), Quaternion.fromEulerDegrees(4, l.yaw, 0), LIE_D),
      size: LIE_D
    })
  }
  // Hung from the same faller, so the number arrives with the coins instead of waiting for them.
  const tag = engine.addEntity()
  Transform.create(tag, { parent: chute, position: Vector3.create(0, STAND_D + 0.55, 0), scale: Vector3.create(0.6, 0.6, 0.6) })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
  // Gold with no outline over a sunny sky is the worst case for a colour without an edge (`LISIBLE_3D`).
  TextShape.create(tag, { text: label(p), fontSize: 3, textColor: GOLD, ...LISIBLE_3D })
  p.chute = chute; p.pivot = pivot; p.label = tag
}

function removeAll(p: Pile): void {
  for (const c of p.coins) engine.removeEntity(c.e)
  p.coins = []
  for (const e of [p.label, p.pivot, p.chute]) if (e !== null) engine.removeEntity(e)
  p.label = null; p.pivot = null; p.chute = null
}

/** Where a player stands: this client's own, or another avatar's. */
function feetOf(address: string): Vector3 | null {
  if (isMe(address)) return Transform.getOrNull(engine.PlayerEntity)?.position ?? null
  for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (id.address?.toLowerCase() !== address) continue
    return Transform.getOrNull(e)?.position ?? null
  }
  return null
}

/** The coins leave the pile for whoever took it: from where they are this instant, off their parents. */
function launch(id: number, p: Pile, by: string, now: number): void {
  const cam = Transform.getOrNull(engine.CameraEntity)
  const far = cam === null || Math.hypot(cam.position.x - p.x, cam.position.z - p.z) > SEEN_M
  taken.set(id, now)
  if (!p.built || p.chute === null || far) { removeAll(p); piles.delete(id); return }
  const y = Transform.get(p.chute).position.y
  const from = [Vector3.create(p.x, y + STAND_D / 2, p.z), ...LYING.map((l) => Vector3.create(p.x + l.x, y + (LIE_D * COIN_THICKNESS) / 2, p.z + l.z))]
  for (const c of p.coins) Transform.getMutable(c.e).parent = engine.RootEntity
  p.coins.forEach((c, i) => {
    const t = Transform.getMutable(c.e)
    t.position = from[i]
    t.rotation = i === 0 ? Quaternion.fromEulerDegrees(90, 0, 0) : Quaternion.fromEulerDegrees(4, LYING[i - 1].yaw, 0)
  })
  for (const e of [p.label, p.pivot, p.chute]) if (e !== null) engine.removeEntity(e)
  p.label = null; p.pivot = null; p.chute = null
  p.flight = { start: now, by, from }
}

function pileSystem(): void {
  const now = Date.now()
  const alive = new Set<number>()
  for (const [ent, c] of engine.getEntitiesWith(DroppedCoins, Transform)) {
    const id = ent as unknown as number
    alive.add(id)
    if (taken.has(id)) continue
    const known = piles.get(id)
    if (known !== undefined) {
      known.amount = c.amount
      known.untilMs = c.untilMs
      const reste = Math.max(0, Math.ceil((c.untilMs - now) / 1000))
      if (known.label !== null && reste !== known.sec) {
        known.sec = reste
        const ts = TextShape.getMutableOrNull(known.label)
        if (ts !== null) ts.text = label(known)
      }
      continue
    }
    const t = Transform.get(ent)
    const p: Pile = {
      x: t.position.x, y: t.position.y, z: t.position.z, amount: c.amount, untilMs: c.untilMs,
      built: false, chute: null, pivot: null, label: null, coins: [], sec: -1, goneAt: 0, flight: null,
      phase: Math.random() * Math.PI * 2
    }
    piles.set(id, p)
    const mine = isMe(c.droppedBy)
    measureFloor(p.x, p.y, p.z, (floor) => {
      if (mine) reportFloor(DROP_KIND.coins, p.x, p.y, p.z, floor)
      if (piles.get(id) !== p || p.flight !== null) return
      build(p, floor)
    })
  }

  for (const [id, at] of [...taken]) if (!alive.has(id) && now - at > TAKEN_KEEP_MS) taken.delete(id)
  for (const [id, p] of [...piles]) {
    if (p.flight !== null) {
      const feet = feetOf(p.flight.by)
      let flying = false
      p.coins.forEach((c, i) => {
        const age = now - p.flight!.start - i * STAGGER_MS
        if (age < 0) { flying = true; return }
        const pose = feet === null ? null : flightPose(age, p.flight!.from[i], feet, c.size, now, p.phase + i)
        const t = Transform.getMutable(c.e)
        if (pose === null) { if (t.scale.x !== 0) t.scale = Vector3.Zero(); return }
        flying = true
        t.position = pose.position
        t.scale = pose.scale
        t.rotation = pose.rotation
      })
      if (!flying) { removeAll(p); piles.delete(id) }
      continue
    }
    if (alive.has(id)) continue
    if (p.goneAt === 0) {
      // Run out of time, it simply goes; taken, it waits a moment for the word of who took it.
      if (p.untilMs <= now + 250) { removeAll(p); piles.delete(id); continue }
      p.goneAt = now
    }
    if (now - p.goneAt > WAIT_PICK_MS) { removeAll(p); piles.delete(id) }
  }
}

export function setupPiles(): void {
  /*
    Somebody took a pile. The taker hears the pickup sound and sees the amount, on the server's
    word and not on the step, so it is heard once; everyone sees the coins fly to the taker. The
    pile is found by its place on the ground, which the server never moves sideways.

    The soft `take.wav`, not the base's cash sound. The founder found the coin harsh on the most
    repeated pick of the game (5 Sep). The base's flight came to the piles on 10 Dec 2026 with its
    sound, and he chose the soft one again for the piles the same day ("oui son plus doux pour
    les tas").
  */
  room.onMessage('pickedUp', (d) => {
    if (isMe(d.by)) { floatAmount(d.amount, false); cue('take.wav', 0.6) }
    const now = Date.now()
    for (const [id, p] of piles) {
      if (p.flight !== null) continue
      if (Math.abs(p.x - d.x) > 0.05 || Math.abs(p.z - d.z) > 0.05) continue
      launch(id, p, d.by.toLowerCase(), now)
      break
    }
  })
  engine.addSystem(pileSystem)
}
