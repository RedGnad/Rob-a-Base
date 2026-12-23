import { engine } from '@dcl/sdk/ecs'
import { Plot, SLOTS_PER_FLOOR, MAX_FLOORS, SENTRY_TIERS, prixParCharge, occupe, VIDE } from '../shared/schemas'
import { rarity, formatIncome, incomeAt } from '../shared/loot-table'
import { PRODUCTION_PER_RARITY } from '../shared/economy'
import { theftView, myClientAddress } from './theft'
import { tutoView } from './tutorial'
import { TUTORIAL_STEPS } from '../shared/tutorial'

/*
  THE NEXT GOAL, named in one place (V1 scope, founder, 1 Dec 2026).

  Once the ground floor is full there is one thing worth saving for, and nothing on screen named
  it: the price sat in the shop, behind a menu. A lower price alone does not help a player who
  keeps buying boxes (simulated: 40 minutes to the second storey at 800,000, 36 at 200,000); what
  helps is seeing the storey and how far it is. The return screen names it too, so coming back
  starts with something to do.

  The goal is the next storey, or the next prestige when the storey waits for it. `ready` is the
  server's own rule read from the wallet, so a goal that says READY is one the server will sell.

  After a theft, and until a sentry stands in the base, the goal is the first sentry: the moment a
  player wants a defence is the moment they have just lost something, and nothing but the shop's
  DEFEND family ever named one (founder, 1 Dec 2026). It is the cheapest tier at the shop's own
  price, and the floor comes back as soon as it is armed.
*/
export type Goal = { kind: 'guard' | 'floor' | 'prestige'; title: string; have: number; need: number; ready: boolean; missing: string }

/** My own base as the world shows it: its storeys, its pieces, its charges, and whether a pedestal is free. */
export function myBase(): { floors: number; pieces: number; sentries: number; full: boolean } | null {
  const me = myClientAddress()
  for (const [, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== me) continue
    const pieces = occupe(p.items)
    return { floors: p.floors, pieces, sentries: p.sentries, full: pieces >= p.floors * SLOTS_PER_FLOOR }
  }
  return null
}

/*
  My best earners, for the return card: the pieces standing in my base now, best first, each with
  the coins a second its own shelf label shows (client/plots.ts writes the same `itemIncome` on
  the same table). The playtest of 17 Nov found players slow to see that a shelved piece earns;
  the card that hands over the night's sum is where the pieces that made it are named.
  Walked at most twice a second: the card asks every frame.
*/
export type Earner = { code: number; income: number }
const EARNERS_MS = 500
let earnersAt = 0
let earners: Earner[] = []
export function topEarners(n: number): Earner[] {
  const now = Date.now()
  if (now - earnersAt >= EARNERS_MS) {
    earnersAt = now
    earners = []
    const me = myClientAddress()
    for (const [, p] of engine.getEntitiesWith(Plot)) {
      if (p.ownerId.toLowerCase() !== me) continue
      for (const code of p.items) if (code !== VIDE) earners.push({ code, income: incomeAt(code, PRODUCTION_PER_RARITY, p.superBase === true) })
      break
    }
    earners.sort((a, b) => b.income - a.income)
  }
  return earners.slice(0, n)
}
/** The next storey, when no prestige stands before it. */
function floorGoal(floors: number): Goal | null {
  if (floors >= MAX_FLOORS || theftView.floorPrice <= 0 || theftView.prestige < theftView.floorNeedsPrestige) return null
  const have = theftView.coins, need = theftView.floorPrice
  return { kind: 'floor', title: `FLOOR ${floors + 1}`, have, need, ready: have >= need, missing: '' }
}
export function nextGoal(): Goal | null {
  if (!theftView.walletRecu || !theftView.basePosee) return null
  const base = myBase()
  if (base === null) return null
  const have = theftView.coins
  if (theftView.robbedAt > 0 && base.sentries === 0) {
    const tier = SENTRY_TIERS[0]
    const need = prixParCharge(base.pieces === 0 ? 0 : theftView.income / base.pieces, 0) * tier.charges
    return { kind: 'guard', title: `ARM A ${tier.name}`, have, need, ready: have >= need, missing: '' }
  }
  const storey = floorGoal(base.floors)
  if (storey !== null) return storey
  if (theftView.nextPrestige <= 0) return null
  const need = theftView.nextPrestige
  const rare = theftView.bestRarity >= theftView.minRarity
  return {
    kind: 'prestige', title: `PRESTIGE ${theftView.prestige + 1}`, have, need,
    ready: have >= need && rare,
    missing: rare ? '' : `needs a ${rarity(theftView.minRarity).name}`
  }
}

/*
  On the HUD the goal takes the step chip's own place, and only when it is the question: the
  tutorial is over, and either the shelves are full, so nothing else can grow, or it can be
  bought now. The chip and the goal are never up together, so the column is never taller.

  One goal does not wait for the tutorial (founder, 17 Dec 2026): the second storey, from the steal
  step on, as soon as it can be bought. On 16 Dec a newcomer stood on that step for seven minutes
  with up to 5.7 million coins, left with one storey, and the game had never named the next one.
  The step, its beacon and its arrow give way (ui.tsx, guidage.ts) and come back once it is bought.
*/
export function hudGoal(): Goal | null {
  const now = Date.now()
  // The column asks for its height row by row, several times a frame: the bases are walked once a quarter second.
  if (now - cachedAt >= CACHE_MS) { cachedAt = now; cached = computeHudGoal() }
  return cached
}
const CACHE_MS = 250
let cachedAt = 0
let cached: Goal | null = null
function computeHudGoal(): Goal | null {
  if (tutoView.etape < tutoView.total) return earlyStorey()
  const goal = nextGoal()
  if (goal === null) return null
  return goal.ready || goal.kind === 'guard' || myBase()?.full === true ? goal : null
}

const EARLY_FROM = TUTORIAL_STEPS.indexOf('steal')
function earlyStorey(): Goal | null {
  if (!tutoView.known || tutoView.etape < EARLY_FROM || !theftView.walletRecu || !theftView.basePosee) return null
  if (myBase()?.floors !== 1) return null
  const goal = floorGoal(1)
  return goal !== null && goal.ready ? goal : null
}

/** One line: the title, then how far, or what is missing, or that it can be bought. */
export function goalText(goal: Goal): string {
  if (goal.ready) return `${goal.title}  ·  READY IN THE SHOP`
  if (goal.have >= goal.need && goal.missing !== '') return `${goal.title}  ·  ${goal.missing}`
  return `${goal.title}  ·  ${formatIncome(goal.have)} / ${formatIncome(goal.need)}`
}
export function goalPct(goal: Goal): number { return Math.min(100, (goal.have / Math.max(1, goal.need)) * 100) }
