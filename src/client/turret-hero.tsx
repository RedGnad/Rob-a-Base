import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Glyphs, glyphWidth, Role } from './glyphs'
import { active } from './layout'

/*
  A turret's stop, said as a moment and not as a line (founder, 23 Dec 2026).

  It was a capsule, TURRET STOPPED YOU · 18 shots left, under the coins capsule: « trop longue a
  lire et annecdotique », « meme en y faisant attention je les ai a peine remarqué », and the count
  « peu signifiant ou dramatique ». The testers' problem behind it stands: a thief must see that
  each try empties the turret, or a turret of nineteen reads as a wall.

  So the stop is two words in the game's own face, animated the way the genre lands a hit
  ("Juice it or lose it", Jonasson and Purho, 2012: overshoot, shake, a short life):
  - BLOCKED! slams in at almost twice its size, settles, and shakes for a third of a second;
  - under it the count is the hero: the old number falls away and the new one drops in, so the
    thief watches their own try take a shot off the turret;
  - it tightens as the turret drains: ONLY 2 LEFT! beats at three or fewer, and the last shot
    reads TURRET EMPTY! in gold, which says go now;
  - the whole moment leaves upward after a second and a half.
  The mock-up had BLOCKED! at 30 % of the height. The lost coins already rise there (`floatAmount`,
  from 34 %), so the moment stands lower, on the middle of the screen (50 % and 62 %), which on a
  phone's 720 lines is what clears the falling number (drawn as built, 23 Dec 2026). The thief has
  just been knocked out of the steal: there is no aim to keep clear.
  The coins capsule stays as it was: it was not part of the request.
*/
const LIFE_MS = 1800
const LEAVE_FROM_S = 1.5
const LOW = 3
let shown: { before: number; after: number; born: number } | null = null

export function showTurretHero(before: number, after: number): void {
  shown = { before, after, born: Date.now() }
}

export function turretHeroLive(): boolean {
  if (shown === null) return false
  if (Date.now() - shown.born > LIFE_MS) { shown = null; return false }
  return true
}

const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3)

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

export const TurretHero = () => {
  if (shown === null) return null
  const { before, after } = shown
  const t = (Date.now() - shown.born) / 1000
  // Sizes are authored on 1080 lines; a phone's 720 keeps four fifths of them, larger in proportion.
  const k = Math.max(0.8, active.h / 1080)
  const out = Math.max(0, Math.min(1, (t - LEAVE_FROM_S) / (LIFE_MS / 1000 - LEAVE_FROM_S)))
  const rise = -40 * k * out
  const fade = 1 - out
  const shake = 9 * k * Math.max(0, 1 - t / 0.3) * Math.sin(t * 90)

  // BLOCKED! punches in: from 1.8 to 0.92 of its size in 0.12 s, then settles on 1.
  const punch = t < 0.12 ? 1.8 - 0.88 * easeOut(t / 0.12) : t < 0.2 ? 0.92 + 0.08 * (t - 0.12) / 0.08 : 1
  const blockedSize = 128 * k * punch
  const head = <Line value="BLOCKED!" size={blockedSize} role="danger" topPct={50} dx={shake} dy={rise} opacity={Math.min(1, t / 0.06) * fade} />
  if (t < 0.25) return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>{head}</UiEntity>

  let count
  if (after > LOW) {
    // The count is the hero: the old number falls away, the new one drops in, LEFT stays.
    const u = Math.min(1, (t - 0.25) / 0.35)
    const ns = 104 * k
    const ts = 72 * k
    const nw = glyphWidth(String(after), ns)
    const tw = glyphWidth(' LEFT', ts)
    const left = -(nw + tw) / 2
    const grow = 1.5 - 0.5 * easeOut(u)
    count = [
      <Line key="new" value={String(after)} size={ns * grow} role="money" topPct={62} dx={left + nw / 2} dy={-60 * k * (1 - easeOut(u)) + rise} opacity={Math.min(1, u * 2) * fade} />,
      <Line key="tail" value=" LEFT" size={ts} role="name" topPct={62} dx={left + nw + tw / 2} dy={10 * k + rise} opacity={fade} />
    ]
    if (u < 1) count.unshift(<Line key="old" value={String(before)} size={ns} role="money" topPct={62} dx={left + nw / 2} dy={70 * k * u + rise} opacity={(1 - u) * fade} />)
  } else {
    const u = Math.min(1, (t - 0.25) / 0.2)
    const empty = after === 0
    const pulse = !empty && t > 0.45 ? 1 + 0.08 * Math.sin((t - 0.45) * 2 * Math.PI * 4) : 1
    count = <Line value={empty ? 'TURRET EMPTY!' : `ONLY ${after} LEFT!`} size={96 * k * (1.6 - 0.6 * easeOut(u)) * pulse}
      role={empty ? 'money' : 'danger'} topPct={62} dx={0} dy={rise} opacity={Math.min(1, u * 2) * fade} />
  }
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      {head}
      {count}
    </UiEntity>
  )
}
