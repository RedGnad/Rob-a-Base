import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { engine, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { Plot } from '../shared/schemas'
import { room } from '../shared/messages'
import { Glyphs, glyphWidth, Role } from './glyphs'
import { active } from './layout'
import { superBaseBurst } from './vfx'
import { superLight } from './super-base'
import { myClientAddress } from './theft'
import { prestigeDone } from './prestige-ui'

/*
  The evolution, seen by everyone present (founder, 23 Dec 2026: « oui pour le moment de
  l'evolution »). When a tower folds into a super base, its building goes up the way a leaving
  base goes, shrinking into its plinth (plots.ts), a fountain of the base's light rises out of
  it, and the news crosses every screen in the game's face: SUPER BASE! slams in over the name
  of the player whose tower evolved. Built like the turret's moment (turret-hero.tsx): an
  overshoot, a settle, a short life, then up and away. The owner sees it after the prestige's
  own card, on their new base.
*/
const LIFE_MS = 3200
const LEAVE_FROM_S = 2.7
let shown: { name: string; mine: boolean; born: number } | null = null

export function setupSuperMoment(): void {
  room.onMessage('superBaseRisen', (d) => {
    const mine = d.owner.toLowerCase() === myClientAddress()
    shown = { name: d.name, mine, born: Date.now() }
    for (const [ent, p] of engine.getEntitiesWith(Plot, Transform)) {
      if (p.ownerId.toLowerCase() !== d.owner.toLowerCase()) continue
      const t = Transform.get(ent).position
      superBaseBurst(Vector3.create(t.x, 1.2, t.z), superLight(p.skin))
      break
    }
  })
}

export function superMomentLive(): boolean {
  if (shown === null) return false
  // The owner first reads the prestige's own card; the moment starts when they press CONTINUE.
  if (shown.mine && prestigeDone.open) { shown.born = Date.now(); return false }
  if (Date.now() - shown.born > LIFE_MS) { shown = null; return false }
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
