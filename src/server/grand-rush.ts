import { engine, Entity, executeTask, PlayerIdentityData } from '@dcl/sdk/ecs'
import { syncEntity } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { GrandRush } from '../shared/schemas'
import { GRAND_PRIZE_ON, GRAND_PROBE, GRAND_PROBE_GUEST_WINS, RushEntry, RushWinner, rankRush, rankOf, rushWinners } from '../shared/grand-rush'
import { isOwner } from '../shared/owner'
import { room } from '../shared/messages'
import { presents, displayName } from './plots'
import { log } from './log'

/**
 * The Grand Rush prize (shared/grand-rush.ts), kept by the server: nothing here runs unless the
 * prize is on.
 *
 * A base counts where a robbery really ends, the stolen piece standing on the thief's own shelf
 * (theft.ts, `noteLanded`), once per victim and per rush. The count lives in memory for the ten
 * minutes of the rush; every base that counts is also a line of the server log, so the log alone
 * tells a rush again if the server stops in the middle of one.
 *
 * Nothing is paid here. When the rush ends the server writes the report the founder reads before
 * paying by hand: one line per player who robbed anything (wallet, guest or not, each base and the
 * second of the rush it counted at), then the winners. The winners are also kept in Storage, for
 * the records board of whoever comes the next day: the server stops two minutes after the last
 * player leaves.
 */
type Score = { name: string; guest: boolean; victims: string[]; atS: number[]; reachedAt: number }
type Stored = { at: number; winners: RushWinner[] }

const LAST_KEY = 'grand-rush:last'
const TOP_SHOWN = 3

let board: Entity | null = null
let running = false
let openedAt = 0
let presentAtOpening = 0
const scores = new Map<string, Score>()
let last: Stored | null = null
let lastDirty = false

/** Signed-in or not, read where the platform says it. Unknown (the player has just left) counts as a guest. */
function isGuestNow(address: string): boolean {
  for (const [, id] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (id.address?.toLowerCase() === address) return id.isGuest
  }
  return true
}

/** The probe can let a guest in, for a local run (shared/grand-rush.ts). */
const GUEST_WINS = GRAND_PROBE && GRAND_PROBE_GUEST_WINS

/** A signed-in wallet that is not the world's owner. */
function canWin(address: string, guest: boolean): boolean {
  return (!guest || GUEST_WINS) && !isOwner(address)
}

function entries(): RushEntry[] {
  const out: RushEntry[] = []
  for (const [id, s] of scores) out.push({ id, name: s.name, bases: s.victims.length, reachedAt: s.reachedAt, canWin: canWin(id, s.guest) })
  return out
}

function publish(): void {
  if (board === null) return
  const g = GrandRush.getMutableOrNull(board)
  if (g === null) return
  g.running = running
  g.top = running ? rankRush(entries()).slice(0, TOP_SHOWN).map((e) => ({ id: e.id, name: e.name, bases: e.bases })) : []
  g.winners = last?.winners ?? []
  g.winnersAt = last?.at ?? 0
}

/** A player's own count and place, to them alone. Sent when it moves and when they arrive during the rush. */
export function pushRushScore(address: string, gained = false): void {
  if (!GRAND_PRIZE_ON || !running) return
  const s = scores.get(address)
  const guest = s?.guest ?? isGuestNow(address)
  void room.send('rushScore', {
    bases: s?.victims.length ?? 0, rank: rankOf(rankRush(entries()), address), canWin: canWin(address, guest), gained
  }, { to: [address] })
}

export function grandRushOpened(now: number): void {
  if (!GRAND_PRIZE_ON) return
  scores.clear()
  running = true
  openedAt = now
  const here = presents()
  presentAtOpening = here.size
  publish()
  for (const a of here) pushRushScore(a)
  log(`grand rush prize: counting opened, ${here.size} present`)
}

/** A stolen piece stands on the thief's own shelf (theft.ts). */
export function grandRushTheft(thief: string, victim: string): void {
  if (!GRAND_PRIZE_ON || !running || thief === victim) return
  let s = scores.get(thief)
  if (s === undefined) {
    s = { name: displayName(thief), guest: isGuestNow(thief), victims: [], atS: [], reachedAt: 0 }
    scores.set(thief, s)
  }
  // One point per base per rush: an account that lets itself be robbed ten times is worth one.
  if (s.victims.includes(victim)) return
  const now = Date.now()
  s.victims.push(victim)
  s.atS.push(Math.round((now - openedAt) / 1000))
  s.reachedAt = now
  s.name = displayName(thief)
  log(`grand rush prize: ${s.name} ${thief}${s.guest ? ' (guest)' : ''} robbed ${displayName(victim)} ${victim}, ${s.victims.length} base(s)`)
  publish()
  // Everybody ranked may have moved a place: each present player with a count hears their own.
  const here = presents()
  for (const a of scores.keys()) if (here.has(a)) pushRushScore(a, a === thief)
}

export function grandRushClosed(now: number): void {
  if (!GRAND_PRIZE_ON || !running) return
  running = false
  const all = entries()
  const ranked = rankRush(all)
  const winners = rushWinners(ranked)
  log(`grand rush prize: REPORT ${new Date(openedAt).toISOString()}, ${presentAtOpening} present at the opening, ${scores.size} player(s) robbed a base`)
  for (const [id, s] of scores) {
    const place = rankOf(ranked, id)
    const why = isOwner(id) ? 'owner, no prize' : s.guest && !GUEST_WINS ? 'guest, no prize' : `place ${place}`
    log(`grand rush prize: ${s.name} ${id}, ${s.victims.length} base(s), ${why}, ${s.victims.map((v, i) => `${v}@${s.atS[i]}s`).join(' ')}`)
  }
  log(winners.length === 0
    ? 'grand rush prize: nobody reached the floor, nothing to pay'
    : `grand rush prize: TO PAY BY HAND ${winners.map((w) => `${w.mana} MANA to ${w.name} ${w.id} (${w.bases} bases)`).join(', ')}`)

  last = { at: now, winners }
  lastDirty = true
  publish()

  const shown = winners.map((w) => ({ name: w.name, bases: w.bases, mana: w.mana }))
  for (const a of presents()) {
    const s = scores.get(a)
    const guest = s?.guest ?? isGuestNow(a)
    void room.send('rushOver', {
      winners: shown, bases: s?.victims.length ?? 0, rank: rankOf(ranked, a),
      mana: winners.find((w) => w.id === a)?.mana ?? 0, canWin: canWin(a, guest)
    }, { to: [a] })
  }
  scores.clear()
}

export function startGrandRush(): void {
  if (!GRAND_PRIZE_ON) return
  // A stale entity from a previous run would be a second one; only the runtime's own entities stay.
  for (const [e] of engine.getEntitiesWith(GrandRush)) {
    if ((e & 0xffff) < 512) continue
    engine.removeEntity(e)
  }
  board = engine.addEntity()
  GrandRush.create(board, { running: false, top: [], winners: [], winnersAt: 0 })
  syncEntity(board, [GrandRush.componentId])

  executeTask(async () => {
    const raw: unknown = await Storage.get(LAST_KEY)
    try {
      const parsed = (typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : raw) as Stored | null | undefined
      // A rush that ended while this was being read is newer than what was stored.
      if (last === null && parsed !== null && parsed !== undefined && Array.isArray(parsed.winners)) last = parsed
    } catch { /* an unreadable record is no record */ }
    publish()
    console.log(`[SERVER] grand rush prize ready, last winners: ${last === null ? 'none yet' : last.winners.map((w) => w.name).join(', ') || 'nobody'}`)
  })

  let sinceWrite = 0
  engine.addSystem((dt) => {
    sinceWrite += dt
    if (!lastDirty || last === null || sinceWrite < 2) return
    sinceWrite = 0
    lastDirty = false
    void Storage.set(LAST_KEY, JSON.stringify(last)).then((ok) => { if (!ok) lastDirty = true })
  })
}
