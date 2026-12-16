import { engine, Entity, executeTask, PlayerIdentityData } from '@dcl/sdk/ecs'
import { syncEntity } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { GrandRush, GRAND_RUSH_UTC_HOUR } from '../shared/schemas'
import {
  GRAND_PRIZE_ON, GRAND_PROBE, GRAND_PROBE_GUEST_WINS, GRAND_PROBE_DELAY_MS, GRAND_PROBE_PRIZE_MS, PRIZE_WINDOW_MS,
  RushEntry, RushWinner, rankRush, rankOf, rushWinners, prizeWindowStart, windowOver
} from '../shared/grand-rush'
import { isOwner } from '../shared/owner'
import { room } from '../shared/messages'
import { presents, displayName } from './plots'
import { log } from './log'

/**
 * The Grand Rush prize (shared/grand-rush.ts), kept by the server: nothing here runs unless the
 * prize is on.
 *
 * A base counts where a robbery really ends, the stolen piece standing on the thief's own shelf
 * (theft.ts, `noteLanded`), once per victim and per day. The count runs on its own clock, one hour
 * from the Grand Rush's hour (`PRIZE_WINDOW_MS`, founder, 16 Dec 2026), and no longer on the rush's
 * ten minutes: the rush still opens at the same hour, and the count goes on after it.
 *
 * An hour is long enough for the server to stop in the middle of it: it sleeps two minutes after the
 * last player leaves. So the open count is kept in Storage as it moves, taken back when a server
 * starts inside the same hour, and closed by the next server to start when the hour ended with nobody
 * there. Every base that counts is also a line of the server log, so the log alone tells the day again.
 *
 * Nothing is paid here. When the hour ends the server writes the report the founder reads before
 * paying by hand: one line per player who robbed anything (wallet, guest or not, each base and the
 * second of the hour it counted at), then the winners. The winners are also kept in Storage, for the
 * records board of whoever comes the next day.
 */
type Score = { name: string; guest: boolean; victims: string[]; atS: number[]; reachedAt: number }
/** `start`: the window these winners close, so a stale open record is never reported twice. */
type Stored = { at: number; winners: RushWinner[]; start?: number }
type OpenWindow = { start: number; ms: number; present: number; scores: Array<[string, Score]> }

const LAST_KEY = 'grand-rush:last'
const OPEN_KEY = 'grand-rush:open'
const TOP_SHOWN = 3
const WRITE_EVERY_S = 2

let board: Entity | null = null
let running = false
let windowStart = 0
let windowMs = PRIZE_WINDOW_MS
let presentAtOpening = 0
const scores = new Map<string, Score>()
let last: Stored | null = null
let lastDirty = false
let openDirty = false
/** The open window read from Storage at start, waiting to be taken back or closed. */
let stored: OpenWindow | null = null
let storageRead = false
const bootAt = Date.now()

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

/** The window `now` falls in. The probe opens one a moment after the start, for a local run. */
function currentWindow(now: number): { start: number; ms: number } | null {
  if (GRAND_PROBE) {
    const start = bootAt + GRAND_PROBE_DELAY_MS
    return now >= start && now < start + GRAND_PROBE_PRIZE_MS ? { start, ms: GRAND_PROBE_PRIZE_MS } : null
  }
  const start = prizeWindowStart(now, GRAND_RUSH_UTC_HOUR)
  return start === null ? null : { start, ms: PRIZE_WINDOW_MS }
}

const utc = (t: number): string => new Date(t).toISOString().slice(11, 16)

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

/** A player's own count and place, to them alone. Sent when it moves and when they arrive during the hour. */
export function pushRushScore(address: string, gained = false): void {
  if (!GRAND_PRIZE_ON || !running) return
  const s = scores.get(address)
  const guest = s?.guest ?? isGuestNow(address)
  void room.send('rushScore', {
    bases: s?.victims.length ?? 0, rank: rankOf(rankRush(entries()), address), canWin: canWin(address, guest), gained
  }, { to: [address] })
}

/** Opens a window, fresh or taken back from Storage after a restart in the same hour. */
function openWindow(start: number, ms: number, from: OpenWindow | null): void {
  scores.clear()
  if (from !== null) for (const [id, s] of from.scores) scores.set(id, s)
  running = true
  windowStart = start
  windowMs = ms
  const here = presents()
  presentAtOpening = from !== null ? from.present : here.size
  openDirty = true
  publish()
  for (const a of here) pushRushScore(a)
  log(from !== null
    ? `grand rush prize: counting resumed after a restart, ${scores.size} player(s) taken back, until ${utc(start + ms)} UTC`
    : `grand rush prize: counting opened, ${here.size} present, until ${utc(start + ms)} UTC`)
}

/** A stolen piece stands on the thief's own shelf (theft.ts). */
export function grandRushTheft(thief: string, victim: string): void {
  if (!GRAND_PRIZE_ON || !running || thief === victim) return
  let s = scores.get(thief)
  if (s === undefined) {
    s = { name: displayName(thief), guest: isGuestNow(thief), victims: [], atS: [], reachedAt: 0 }
    scores.set(thief, s)
  }
  // One point per base per day: an account that lets itself be robbed ten times is worth one.
  if (s.victims.includes(victim)) return
  const now = Date.now()
  s.victims.push(victim)
  s.atS.push(Math.round((now - windowStart) / 1000))
  s.reachedAt = now
  s.name = displayName(thief)
  openDirty = true
  log(`grand rush prize: ${s.name} ${thief}${s.guest ? ' (guest)' : ''} robbed ${displayName(victim)} ${victim}, ${s.victims.length} base(s)`)
  publish()
  // Everybody ranked may have moved a place: each present player with a count hears their own.
  const here = presents()
  for (const a of scores.keys()) if (here.has(a)) pushRushScore(a, a === thief)
}

/**
 * Closes the open window: the report, the winners kept, the results to whoever is there. `announce`
 * false for a window closed late by the next server: whoever is there now came another day.
 */
function closeWindow(now: number, announce = true): void {
  if (!running) return
  running = false
  const all = entries()
  const ranked = rankRush(all)
  const winners = rushWinners(ranked)
  const late = now - (windowStart + windowMs) > 60_000 ? `, closed late at ${new Date(now).toISOString()}` : ''
  log(`grand rush prize: REPORT ${new Date(windowStart).toISOString()} to ${utc(windowStart + windowMs)} UTC${late}, ${presentAtOpening} present at the opening, ${scores.size} player(s) robbed a base`)
  for (const [id, s] of scores) {
    const place = rankOf(ranked, id)
    const why = isOwner(id) ? 'owner, no prize' : s.guest && !GUEST_WINS ? 'guest, no prize' : `place ${place}`
    log(`grand rush prize: ${s.name} ${id}, ${s.victims.length} base(s), ${why}, ${s.victims.map((v, i) => `${v}@${s.atS[i]}s`).join(' ')}`)
  }
  log(winners.length === 0
    ? 'grand rush prize: nobody reached the floor, nothing to pay'
    : `grand rush prize: TO PAY BY HAND ${winners.map((w) => `${w.mana} MANA to ${w.name} ${w.id} (${w.bases} bases)`).join(', ')}`)

  last = { at: now, winners, start: windowStart }
  lastDirty = true
  openDirty = false
  void Storage.delete(OPEN_KEY)
  publish()

  const shown = winners.map((w) => ({ name: w.name, bases: w.bases, mana: w.mana }))
  for (const a of announce ? presents() : []) {
    const s = scores.get(a)
    const guest = s?.guest ?? isGuestNow(a)
    void room.send('rushOver', {
      winners: shown, bases: s?.victims.length ?? 0, rank: rankOf(ranked, a),
      mana: winners.find((w) => w.id === a)?.mana ?? 0, canWin: canWin(a, guest)
    }, { to: [a] })
  }
  scores.clear()
}

/** Reads a Storage value that may come back as a string or as the object itself. */
function parse<T>(raw: unknown): T | null {
  try {
    const v = (typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : raw) as T | null | undefined
    return v === undefined ? null : v
  } catch { return null }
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
    const lastRead = parse<Stored>(await Storage.get(LAST_KEY))
    // A window that ended while this was being read is newer than what was stored.
    if (last === null && lastRead !== null && Array.isArray(lastRead.winners)) last = lastRead
    const open = parse<OpenWindow>(await Storage.get(OPEN_KEY))
    if (open !== null && typeof open.start === 'number' && Array.isArray(open.scores)) {
      // Already reported: the record outlived its delete (a write still in flight when the hour closed).
      if (last?.start === open.start) void Storage.delete(OPEN_KEY)
      else stored = open
    }
    storageRead = true
    publish()
    console.log(`[SERVER] grand rush prize ready, last winners: ${last === null ? 'none yet' : last.winners.map((w) => w.name).join(', ') || 'nobody'}${stored !== null ? `, an open window of ${utc(stored.start)} UTC found` : ''}`)
  })

  let sinceTick = 0
  let sinceWrite = 0
  engine.addSystem((dt) => {
    sinceTick += dt
    sinceWrite += dt
    if (sinceTick >= 1 && storageRead) {
      sinceTick = 0
      const now = Date.now()
      if (running && windowOver(windowStart, windowMs, now)) closeWindow(now)
      if (!running && stored !== null) {
        const s = stored
        stored = null
        const ms = typeof s.ms === 'number' ? s.ms : PRIZE_WINDOW_MS
        if (!windowOver(s.start, ms, now)) openWindow(s.start, ms, s)
        else {
          // The hour ended with no server up: its count is closed now, reported as late, and told to nobody.
          scores.clear()
          for (const [id, sc] of s.scores) scores.set(id, sc)
          running = true
          windowStart = s.start
          windowMs = ms
          presentAtOpening = s.present
          log(`grand rush prize: the window of ${new Date(s.start).toISOString()} ended with no server up, ${scores.size} player(s) in it`)
          closeWindow(now, false)
        }
      }
      const w = currentWindow(now)
      if (!running && w !== null && last?.start !== w.start) openWindow(w.start, w.ms, null)
    }
    if (sinceWrite < WRITE_EVERY_S) return
    sinceWrite = 0
    if (openDirty && running) {
      openDirty = false
      const record: OpenWindow = { start: windowStart, ms: windowMs, present: presentAtOpening, scores: [...scores] }
      void Storage.set(OPEN_KEY, JSON.stringify(record)).then((ok) => { if (!ok) openDirty = true })
    }
    if (lastDirty && last !== null) {
      lastDirty = false
      void Storage.set(LAST_KEY, JSON.stringify(last)).then((ok) => { if (!ok) lastDirty = true })
    }
  })
}
