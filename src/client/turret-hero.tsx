import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { Glyphs, glyphWidth, Role } from './glyphs'
import { active } from './layout'

/*
  A turret's stop, said as a moment and not as a line (founder, 23 Dec 2026).

  It was a capsule, TURRET STOPPED YOU · 18 shots left: « trop longue a lire et annecdotique ».
  The first moment, BLOCKED! over 18 LEFT, read well but not clearly enough (« bien en terme de
  visuel mais pas assez clair encore »). The testers' problem behind both stands: a thief must
  see that each try empties the turret, or a turret of nineteen reads as a wall.

  So the moment now names the shooter and shows the shot being spent (his proposal, drawn and
  validated the same day: « turret #1 turret #2 ... en dessous un genre de 18 charges left avec le
  18 qui se change en 17 avec une animation juicy », « oui »), animated the way the genre lands a
  hit ("Juice it or lose it", Jonasson and Purho, 2012: overshoot, shake, a flash, a short life):
  - BLOCKED BY, small, over TURRET #3, large, which slams in at almost twice its size, shakes, and
    flashes red; the number is the storey the turret guards, the one the shop names;
  - under it the turret's count as it was, held long enough to be read, then the hit: the old
    number swells and bursts, the new one drops in white at almost twice its size, bounces and
    settles in gold in a golden flash, and a red -1 flies off it;
  - three or fewer: ONLY 2 CHARGES LEFT! in red; the last shot turns the line into TURRET EMPTY!
    in gold, which says go now;
  - the whole moment rises and leaves after two seconds.
  Lines at 44, 55.5 and 69.5 % of the height: the lost coins rise above them (`floatAmount`,
  from 34 %), which on a phone's 720 lines is what keeps the two apart. The coins capsule stays.
*/
const LIFE_MS = 2400
const LEAVE_FROM_S = 2.0
/** When the shot is spent: the count before it has been on screen for half a second. */
const HIT_S = 0.85
const LOW = 3
const Y_KICKER = 44
const Y_TURRET = 55.5
const Y_COUNT = 69.5
const GLOW = 'assets/ui/glow.png'
let shown: { floor: number; before: number; after: number; born: number } | null = null

export function showTurretHero(before: number, after: number, floor: number): void {
  shown = { floor, before, after, born: Date.now() }
}

export function turretHeroLive(): boolean {
  if (shown === null) return false
  if (Date.now() - shown.born > LIFE_MS) { shown = null; return false }
  return true
}

const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3)
/** Past the end and back: the bounce of a number landing. */
const easeBack = (t: number): number => { const u = t - 1; return 1 + u * u * (3.2 * u + 2.2) }

/** One line of the game's face, centred on the screen at `topPct` of its height. */
const Line = (props: { key?: string; value: string; size: number; role: Role; topPct: number; dx: number; dy: number; opacity: number }) => {
  const w = glyphWidth(props.value, props.size) + 20
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', width: w, height: props.size,
      position: { top: `${props.topPct}%`, left: '50%' },
      margin: { left: -w / 2 + props.dx, top: -props.size / 2 + props.dy },
      opacity: props.opacity
    }}>
      <Glyphs value={props.value} size={props.size} role={props.role} align="center" box={w} shadow />
    </UiEntity>
  )
}

/** A soft flash behind a word, `w` wide and `w * squash` high, in `rgb` at `alpha`. */
const Glow = (props: { key?: string; w: number; squash: number; rgb: [number, number, number]; alpha: number; topPct: number; dx: number; dy: number }) => {
  if (props.alpha <= 0.01 || props.w < 4) return null
  const h = props.w * props.squash
  return (
    <UiEntity uiTransform={{
      positionType: 'absolute', width: props.w, height: h,
      position: { top: `${props.topPct}%`, left: '50%' },
      margin: { left: -props.w / 2 + props.dx, top: -h / 2 + props.dy }
    }}
      uiBackground={{ texture: { src: GLOW }, textureMode: 'stretch', color: Color4.create(props.rgb[0], props.rgb[1], props.rgb[2], props.alpha) }} />
  )
}

const RED: [number, number, number] = [1, 0.24, 0.24]
const GOLD: [number, number, number] = [1, 0.84, 0.35]

export const TurretHero = () => {
  if (shown === null) return null
  const { floor, before, after } = shown
  const t = (Date.now() - shown.born) / 1000
  const k = Math.max(0.8, active.h / 1080)
  const out = Math.max(0, Math.min(1, (t - LEAVE_FROM_S) / (LIFE_MS / 1000 - LEAVE_FROM_S)))
  const rise = -40 * k * out
  const fade = 1 - out
  const parts: ReactEcs.JSX.Element[] = []

  // 1. The shooter slams in, overshoots, shakes, in a red flash.
  const shake = 10 * k * Math.max(0, 1 - t / 0.32) * Math.sin(t * 90)
  const punch = t < 0.13 ? 1.9 - 0.98 * easeOut(t / 0.13) : t < 0.22 ? 0.92 + 0.08 * (t - 0.13) / 0.09 : 1
  parts.push(<Glow key="g-turret" w={900 * k * (0.6 + 0.5 * easeOut(Math.min(1, t / 0.3)))} squash={0.55} rgb={RED}
    alpha={0.75 * Math.max(0, 1 - t / 0.45) * fade} topPct={Y_TURRET} dx={0} dy={rise} />)
  parts.push(<Line key="turret" value={`TURRET #${floor}`} size={150 * k * punch} role="danger" topPct={Y_TURRET}
    dx={shake} dy={rise} opacity={Math.min(1, t / 0.06) * fade} />)
  // 2. What it did, over it.
  if (t >= 0.08) {
    const u = Math.min(1, (t - 0.08) / 0.25)
    parts.push(<Line key="kicker" value="BLOCKED BY" size={54 * k} role="name" topPct={Y_KICKER}
      dx={0} dy={14 * k * (1 - easeOut(u)) + rise} opacity={u * fade} />)
  }
  // 3. The count, then the shot it spends.
  if (t >= 0.3) {
    const ns = 140 * k
    const ts = 76 * k
    const u0 = Math.min(1, (t - 0.3) / 0.22)
    const low = after <= LOW
    if (after === 0 && t >= HIT_S) {
      const u = Math.min(1, (t - HIT_S) / 0.2)
      const pulse = t > HIT_S + 0.2 ? 1 + 0.07 * Math.sin((t - HIT_S - 0.2) * 2 * Math.PI * 3) : 1
      parts.push(<Glow key="g-empty" w={1000 * k * (0.5 + 0.6 * easeOut(Math.min(1, (t - HIT_S) / 0.4)))} squash={0.55} rgb={GOLD}
        alpha={0.85 * Math.max(0, 1 - (t - HIT_S) / 0.6) * fade} topPct={Y_COUNT} dx={0} dy={rise} />)
      parts.push(<Line key="empty" value="TURRET EMPTY!" size={128 * k * (1.7 - 0.7 * easeOut(u)) * pulse} role="money" topPct={Y_COUNT}
        dx={0} dy={rise} opacity={Math.min(1, u * 2) * fade} />)
    } else {
      const tail = !low || after === 0 ? ' CHARGES LEFT' : after > 1 ? ' CHARGES LEFT!' : ' CHARGE LEFT!'
      const lead = !low || after === 0 ? '' : 'ONLY '
      const nw = glyphWidth(String(t < HIT_S ? before : after), ns)
      const lw = lead !== '' ? glyphWidth(lead, ts) : 0
      const tw = glyphWidth(tail, ts)
      const x0 = -(lw + nw + tw) / 2
      const slide = 40 * k * (1 - easeOut(u0))
      const tailRole: Role = low && after > 0 && t >= HIT_S ? 'danger' : 'name'
      const cx = x0 + lw + nw / 2
      if (lead !== '' && t >= HIT_S) {
        parts.push(<Line key="lead" value={lead} size={ts} role="danger" topPct={Y_COUNT} dx={x0 + lw / 2} dy={12 * k + rise} opacity={fade} />)
      }
      parts.push(<Line key="tail" value={tail} size={ts} role={tailRole} topPct={Y_COUNT} dx={x0 + lw + nw + tw / 2} dy={12 * k + slide + rise} opacity={u0 * fade} />)
      if (t < HIT_S) {
        // The count before the shot, trembling for the last tenth before it goes.
        const wob = t > HIT_S - 0.12 ? 6 * k * Math.sin((t - HIT_S + 0.12) * 80) : 0
        parts.push(<Line key="before" value={String(before)} size={ns} role="money" topPct={Y_COUNT} dx={cx + wob} dy={slide + rise} opacity={u0 * fade} />)
      } else {
        const h = t - HIT_S
        // The old number swells and bursts in a tenth of a second.
        if (h < 0.12) {
          parts.push(<Line key="burst" value={String(before)} size={ns * (1 + 0.45 * h / 0.12)} role="money" topPct={Y_COUNT} dx={cx} dy={rise} opacity={(1 - h / 0.12) * fade} />)
        }
        parts.push(<Glow key="g-count" w={520 * k * (0.5 + 0.6 * easeOut(Math.min(1, h / 0.3)))} squash={0.8} rgb={GOLD}
          alpha={0.85 * Math.max(0, 1 - h / 0.5) * fade} topPct={Y_COUNT} dx={cx} dy={rise} />)
        // The new one slams in, white for an instant, and settles in its colour.
        if (h >= 0.08) {
          const u = Math.min(1, (h - 0.08) / 0.26)
          const pop = u < 1 ? 1.9 - 0.9 * easeBack(u) : 1 + 0.06 * Math.sin(Math.min(1, (h - 0.34) / 0.25) * Math.PI)
          const role: Role = h < 0.14 ? 'name' : low ? 'danger' : 'money'
          parts.push(<Line key="after" value={String(after)} size={ns * pop} role={role} topPct={Y_COUNT} dx={cx} dy={rise} opacity={Math.min(1, u * 4) * fade} />)
        }
        // The charge it spent flies off.
        if (h < 0.9) {
          const m = h / 0.9
          parts.push(<Line key="minus" value="-1" size={96 * k * (1.2 - 0.2 * easeOut(Math.min(1, m * 3)))} role="danger" topPct={Y_COUNT}
            dx={cx - nw / 2 - 70 * k - 40 * k * easeOut(m)} dy={-10 * k - 36 * k * easeOut(m) + rise} opacity={(1 - m * m) * fade} />)
        }
      }
    }
  }
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      {parts}
    </UiEntity>
  )
}
