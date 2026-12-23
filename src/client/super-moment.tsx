import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { engine, Entity, Transform, VirtualCamera, MainCamera } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { Plot, baseFacing, CENTER, SCENE_SIDE, FLOOR_HEIGHT } from '../shared/schemas'
import { room } from '../shared/messages'
import { Glyphs, glyphWidth, Role } from './glyphs'
import { active } from './layout'
import { superBaseBurst } from './vfx'
import { superLight, FOLD_HOLD_MS, FOLD_REVEAL_MS } from './super-base'
import { myClientAddress } from './theft'
import { prestigeView } from './prestige-ui'
import { indexView } from './index-ui'
import { applyFreeze } from './locomotion'

/*
  The evolution (founder, 23 Dec 2026: « oui pour le moment de l'evolution »), staged.

  The first build played it to nobody: the prestige card covered the screen, the light rose
  behind it, and the owner, standing in their tower, had their camera inside the ceiling of a
  storey going away (« je n'ai pas vraiment vu de mise en scene ... juste la camera qui etait
  bloquée dans un plafond ... il faut bien faire en sorte que ce soit propre et bien designé »).

  Now the owner gets a shot, the genre's cutscene: the game takes the camera, steps back to see
  the whole tower, holds a beat, and while the storeys go from the top it moves in low and to the
  side, so the super base rises into the frame with its pillars climbing out of it. SUPER BASE!
  lands when the light grows in. Then the camera goes home and the prestige card is read. The
  avatar is held still for the shot, and a deadline releases the camera whatever happens.

  Everyone else keeps their own camera: the tower holds, goes up in light storey by storey, the
  super base's light grows in with a fountain, and the news crosses their screen at that moment.
  The timeline is the fold's own (super-base.ts), so the words, the light and the last storey
  arrive together everywhere.
*/
const LIFE_MS = 3200
const LEAVE_FROM_S = 2.7
let shown: { name: string; mine: boolean; born: number } | null = null
let fountain: { at: Vector3; hex: string; when: number } | null = null

/** The second shot starts while the storeys go, and arrives as the light grows in. */
const SHOT_TWO_MS = FOLD_HOLD_MS + 1500
const SHOT_TWO_TRAVEL_S = 2.4
/** The camera goes home once the words have been read. */
const RELEASE_MS = FOLD_REVEAL_MS + 3300
/** Whatever happens, the camera is the player's again by then. */
const DEADLINE_MS = RELEASE_MS + 4000
const FOV = 60

type Cut = { born: number; first: Entity; second: Entity; looks: Entity[]; secondOn: boolean; released: number }
let cut: Cut | null = null

/** True while the owner's shot holds the camera: the prestige card and the HUD wait. */
export function superCutsceneLive(): boolean {
  return cut !== null && cut.released === 0
}

const inside = (v: number): number => Math.max(6, Math.min(SCENE_SIDE - 6, v))

function camera(at: Vector3, look: Vector3, travelS: number): { cam: Entity; target: Entity } {
  const target = engine.addEntity()
  Transform.create(target, { position: look })
  const cam = engine.addEntity()
  Transform.create(cam, { position: Vector3.create(inside(at.x), at.y, inside(at.z)) })
  VirtualCamera.create(cam, {
    lookAtEntity: target,
    fov: FOV,
    defaultTransition: { transitionMode: VirtualCamera.Transition.Time(travelS) }
  })
  return { cam, target }
}

function startShot(base: Vector3, storeys: number): void {
  if (cut !== null) endShot(true)
  // The front of a base faces the plaza; the side shot leans toward the plaza's middle too.
  const front = baseFacing(base.z)
  const side = base.x > CENTER.x ? -1 : 1
  const tall = Math.max(1, storeys) * FLOOR_HEIGHT
  // First: the whole tower, from far enough out to hold its top in the frame.
  const lookY = Math.min(24, tall / 2 + 2)
  const back = Math.max(26, Math.min(52, tall * 0.95 + 12))
  const one = camera(Vector3.create(base.x + side * 8, lookY * 0.6 + 4, base.z + front * back), Vector3.create(base.x, lookY, base.z), 1.2)
  // Second: low and to the side, the super base at the bottom of the frame and its pillars climbing out of it.
  const two = camera(Vector3.create(base.x + side * 13, 4.5, base.z + front * 21), Vector3.create(base.x, 12, base.z), SHOT_TWO_TRAVEL_S)
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: one.cam })
  applyFreeze(RELEASE_MS)
  cut = { born: Date.now(), first: one.cam, second: two.cam, looks: [one.target, two.target], secondOn: false, released: 0 }
}

function endShot(now: boolean): void {
  if (cut === null) return
  if (cut.released === 0) {
    // Only `undefined` gives the camera back; an entity without a VirtualCamera would keep the shot.
    const main = MainCamera.getMutableOrNull(engine.CameraEntity)
    if (main !== null) main.virtualCameraEntity = undefined
    cut.released = Date.now()
  }
  // The cameras go a second later, so the view can blend home first.
  if (now || Date.now() - cut.released > 1000) {
    for (const e of [cut.first, cut.second, ...cut.looks]) engine.removeEntity(e)
    cut = null
  }
}

function shotSystem(): void {
  const now = Date.now()
  if (fountain !== null && now >= fountain.when) {
    superBaseBurst(fountain.at, fountain.hex)
    fountain = null
  }
  if (cut === null) return
  const t = now - cut.born
  if (cut.released === 0) {
    if (!cut.secondOn && t >= SHOT_TWO_MS) {
      cut.secondOn = true
      const main = MainCamera.getMutableOrNull(engine.CameraEntity)
      if (main !== null) main.virtualCameraEntity = cut.second
    }
    if (t >= RELEASE_MS || t >= DEADLINE_MS) endShot(false)
    return
  }
  endShot(false)
}

export function setupSuperMoment(): void {
  engine.addSystem(shotSystem)
  room.onMessage('superBaseRisen', (d) => {
    const mine = d.owner.toLowerCase() === myClientAddress()
    // The words come with the light, when the last storey has gone.
    shown = { name: d.name, mine, born: Date.now() + FOLD_REVEAL_MS }
    for (const [ent, p] of engine.getEntitiesWith(Plot, Transform)) {
      if (p.ownerId.toLowerCase() !== d.owner.toLowerCase()) continue
      const at = Transform.get(ent).position
      // A super base first shows in its own dress: the skin it wore is set aside (server), so its light is the arcane one.
      fountain = { at: Vector3.create(at.x, 1.2, at.z), hex: superLight(0), when: Date.now() + FOLD_REVEAL_MS }
      if (mine) {
        prestigeView.open = false
        prestigeView.confirm = false
        indexView.skin = 0
        startShot(at, d.from)
      }
      break
    }
  })
}

export function superMomentLive(): boolean {
  if (shown === null) return false
  const age = Date.now() - shown.born
  if (age < 0) return false
  if (age > LIFE_MS) { shown = null; return false }
  return true
}

const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3)

const Line = (props: { value: string; size: number; role: Role; topPct: number; dy: number; opacity: number }) => {
  const w = glyphWidth(props.value, props.size) + 20
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', width: w, height: props.size,
      position: { top: `${props.topPct}%`, left: '50%' },
      margin: { left: -w / 2, top: -props.size / 2 + props.dy },
      opacity: props.opacity
    }}>
      <Glyphs value={props.value} size={props.size} role={props.role} align="center" box={w} shadow />
    </UiEntity>
  )
}

/** The glyph face has no apostrophe: the name stands before a colon. */
function byline(name: string, mine: boolean): string {
  if (mine) return 'YOUR TOWER EVOLVED'
  const clean = name.toUpperCase().replace(/[^0-9A-Z .,:+\-/%$!?()]/g, '').trim() || 'A PLAYER'
  return `${clean}: TOWER EVOLVED`
}

export const SuperMoment = () => {
  if (shown === null) return null
  const t = (Date.now() - shown.born) / 1000
  const k = Math.max(0.8, active.h / 1080)
  const out = Math.max(0, Math.min(1, (t - LEAVE_FROM_S) / (LIFE_MS / 1000 - LEAVE_FROM_S)))
  const rise = -40 * k * out
  const fade = 1 - out
  const punch = t < 0.16 ? 1.9 - 0.98 * easeOut(t / 0.16) : t < 0.26 ? 0.92 + 0.08 * (t - 0.16) / 0.1 : 1
  const glowPulse = t > 0.3 ? 1 + 0.04 * Math.sin((t - 0.3) * 2 * Math.PI * 1.5) : 1
  const u = Math.max(0, Math.min(1, (t - 0.35) / 0.4))
  const by = byline(shown.name, shown.mine)
  const bySize = Math.min(64 * k, (active.w * 0.86) / Math.max(1, glyphWidth(by, 1)))
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      <Line value="SUPER BASE!" size={136 * k * punch * glowPulse} role="money" topPct={30} dy={rise} opacity={Math.min(1, t / 0.08) * fade} />
      {t >= 0.35 && <Line value={by} size={bySize} role="name" topPct={41} dy={30 * k * (1 - easeOut(u)) + rise} opacity={u * fade} />}
    </UiEntity>
  )
}
