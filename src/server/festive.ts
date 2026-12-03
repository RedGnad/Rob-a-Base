import { engine, Entity, executeTask } from '@dcl/sdk/ecs'
import { syncEntity } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { FESTIVE_MISSION, FESTIVE_THEFTS, FESTIVE_BASES, FESTIVE_SEASON } from '../shared/festive'
import { Festive } from '../shared/schemas'
import { room } from '../shared/messages'
import { festiveOf, setFestive, presents, displayName, FestiveCount } from './plots'
import { log } from './log'

/**
 * The festive mission (shared/festive.ts), kept by the server: nothing here runs unless the
 * mission is on.
 *
 * Each player's count is on their profile, so it survives the server like their coins do. A theft
 * counts where the robbery really ends, the piece standing on the thief's shelf (theft.ts,
 * `noteLanded`), and only until the hat is earned: after that there is nothing left to count.
 * The victims are kept only up to the number the rule asks for.
 *
 * Two things are for everyone and live on one synced entity: who wears the hat among the players
 * here, because a scene's wearable is drawn by each client for each player it sees
 * (client/festive-hat.ts), and who earned it first, for the records board. The first place is
 * written to Storage the moment it is taken: the server stops two minutes after the last player
 * leaves, and a first place lost with it could be taken twice.
 */
type First = { id: string; name: string; at: number }

const FIRST_KEY = `festive-first:${FESTIVE_SEASON}`
let board: Entity | null = null
let first: First | null = null
let firstLoaded = false
let firstDirty = false
let shownHats = ''

/** A player's count for this season, null while their profile is not loaded. */
function countOf(address: string): FestiveCount | null {
  const c = festiveOf(address)
  if (c === null) return null
  return c !== undefined && c.season === FESTIVE_SEASON ? c : { season: FESTIVE_SEASON, thefts: 0, victims: [] }
}

export function pushFestive(address: string, landed = false): void {
  if (!FESTIVE_MISSION) return
  const c = countOf(address)
  if (c === null) return
  void room.send('festive', { thefts: Math.min(c.thefts, FESTIVE_THEFTS), bases: c.victims.length, hat: c.hat === true, landed }, { to: [address] })
}

function publish(): void {
  if (board === null) return
  const hats = [...presents()].filter((a) => countOf(a)?.hat === true).sort()
  const key = `${hats.join(',')}|${first?.id ?? ''}|${first?.name ?? ''}`
  if (key === shownHats) return
  const f = Festive.getMutableOrNull(board)
  if (f === null) return
  shownHats = key
  f.hats = hats
  f.firstId = first?.id ?? ''
  f.firstName = first?.name ?? ''
}

/** A stolen piece stands on the thief's own shelf. */
export function festiveTheftLanded(thief: string, victim: string): void {
  if (!FESTIVE_MISSION) return
  const c = countOf(thief)
  if (c === null || c.hat === true) return
  c.thefts += 1
  if (!c.victims.includes(victim) && c.victims.length < FESTIVE_BASES) c.victims.push(victim)
  if (c.thefts >= FESTIVE_THEFTS && c.victims.length >= FESTIVE_BASES) {
    c.hat = true
    log(`festive: ${displayName(thief)} earned the hat`)
    // Before the stored first place has been read, nobody can be told first: it is settled on load.
    if (first === null) {
      first = { id: thief, name: displayName(thief), at: Date.now() }
      firstDirty = firstLoaded
      if (firstLoaded) log(`festive: ${first.name} is the first to finish`)
    }
  }
  setFestive(thief, c)
  pushFestive(thief, true)
  publish()
}

/**
 * The owner's hand (admin.ts): the hat given without the mission, or taken back. A deployed build
 * needs a hat on a head to be looked at (client/festive-hat.ts, "right after deploying"), and ten
 * thefts are a long way to one. A given hat takes no first place: that is for who finishes the mission.
 */
export function setFestiveHat(address: string, hat: boolean): boolean {
  if (!FESTIVE_MISSION) return false
  const c = countOf(address)
  if (c === null || (c.hat === true) === hat) return false
  if (hat) c.hat = true
  else delete c.hat
  setFestive(address, c)
  pushFestive(address, true)
  publish()
  return true
}

export function startFestive(): void {
  if (!FESTIVE_MISSION) return
  // A stale entity from a previous run would be a second one; only the runtime's own entities stay.
  for (const [e] of engine.getEntitiesWith(Festive)) {
    if ((e & 0xffff) < 512) continue
    engine.removeEntity(e)
  }
  board = engine.addEntity()
  Festive.create(board, { hats: [], firstId: '', firstName: '' })
  syncEntity(board, [Festive.componentId])

  executeTask(async () => {
    const raw: unknown = await Storage.get(FIRST_KEY)
    let stored: First | null = null
    try {
      const parsed = (typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : raw) as First | null | undefined
      if (parsed !== null && parsed !== undefined && typeof parsed.id === 'string' && parsed.id !== '') stored = parsed
    } catch { stored = null }
    // Somebody who finished while this was being read is first only if nobody was before.
    if (stored !== null) first = stored
    else if (first !== null) firstDirty = true
    firstLoaded = true
    publish()
    console.log(`[SERVER] festive ready, first to finish: ${first?.name ?? 'nobody yet'}`)
  })

  let sinceLook = 0
  let sinceWrite = 0
  engine.addSystem((dt) => {
    sinceLook += dt
    sinceWrite += dt
    // Who is here changes with every arrival and departure; a second is soon enough for a hat.
    if (sinceLook >= 1) { sinceLook = 0; publish() }
    if (firstDirty && first !== null && sinceWrite >= 2) {
      sinceWrite = 0
      firstDirty = false
      void Storage.set(FIRST_KEY, JSON.stringify(first)).then((ok) => { if (!ok) firstDirty = true })
    }
  })
}
