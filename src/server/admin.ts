import { timers } from '@dcl/sdk/ecs'
import { Storage } from '@dcl/sdk/server'
import { room } from '../shared/messages'
import { nomDuCode, formatIncome } from '../shared/loot-table'
import { addItem, addCrate, displayName, plotsPrets, hasProfile, marquerTousVus, crediter, presents, rewindToTower } from './plots'
import { setFestiveHat } from './festive'
import { log } from './log'

/**
 * The owner's hand in the game, through the game's own rules.
 *
 * Giving somebody a piece by editing the stored profile is not safe: this server keeps its
 * state in memory and writes it back at its own checkpoints, so an edit made underneath it is
 * overwritten or, worse, merged half way, and the base's record is a packed format that a hand
 * edit can corrupt. So the hand goes through the server instead. One scene storage key,
 * written by the wallet that owns the world (the storage CLI signs the write like a deploy),
 * read here every ten seconds, applied by the same functions the game uses for a delivery or
 * a reveal, then deleted and logged. `addItem` respects the free pedestals and the floors
 * bought, `addCrate` the crate ceiling; nothing here bypasses either.
 *
 *   key    admin:give
 *   value  { "to": "0x...", "items": [411, 103], "crates": [7] }
 *          { "to": "0x...", "hat": true }      the festive hat, false takes it back (festive.ts)
 *          { "to": "0x...", "coins": 100000000000000 }   coins, added to the balance (founder, 23 Dec 2026)
 *          { "to": "0x...", "tower": true, "items": [600] }   a super base back to a full tower at
 *                     prestige 10, then a Secret on it: the evolution can be played again (23 Dec 2026)
 *
 * `items` are piece codes (rarity times a hundred plus mutation, see loot-table.ts), applied
 * in the order given and stopping at the first that does not fit, so a wish list can be given
 * in order of preference. The order waits, unapplied, until the player's profile is loaded,
 * which is the case whenever they are in the venue.
 */
const KEY = 'admin:give'
const POLL_MS = 10_000

/** `index: "all"` marks every piece as seen in the player's Index, for a showcase profile. */
type Ordre = { to?: string; items?: number[]; crates?: number[]; index?: string; hat?: boolean; coins?: number; tower?: boolean }
/** A typing slip of a few zeros must not hand out more than the game's whole economy holds. */
const COINS_MAX = 1e15

export function startAdmin(): void {
  timers.setInterval(() => { void appliquer() }, POLL_MS)
}

async function appliquer(): Promise<void> {
  if (!plotsPrets()) return
  const brut: unknown = await Storage.get(KEY)
  if (brut === undefined || brut === null || brut === '') return
  // The storage hands back a string when the CLI wrote one, an object when the web UI did.
  let ordre: Ordre
  try {
    ordre = (typeof brut === 'string' ? JSON.parse(brut) : brut) as Ordre
  } catch {
    log(`admin:give is not JSON, dropped: ${String(brut).slice(0, 80)}`)
    await Storage.delete(KEY)
    return
  }
  if (typeof ordre !== 'object' || ordre === null) { log('admin:give is not an object, dropped'); await Storage.delete(KEY); return }
  const a = (ordre.to ?? '').toLowerCase()
  if (a === '') { log('admin:give has no recipient, dropped'); await Storage.delete(KEY); return }
  /*
    The recipient must be in the world, not merely in memory. A profile stays in memory after its
    player leaves, and an empty world's server is stopped about a minute later: an order applied in
    that minute was credited, logged, deleted, and never saved (23 Dec 2026, 08:15:28: 900T to the
    founder, 46 s after he left, gone at the restart of 08:15:58). Waiting for him keeps the order in
    storage until a server that will live to save it is there to apply it.
  */
  if (!hasProfile(a) || !presents().has(a)) { log(`admin:give for ${a} waits: recipient not in the world`); return }

  // First, so pieces given in the same order land on the tower's shelves.
  const tower = ordre.tower === true && rewindToTower(a)
  const poses: string[] = []
  const refuses: string[] = []
  for (const code of ordre.items ?? []) {
    if (!Number.isInteger(code) || code < 0) continue
    const r = addItem(a, code)
    if (r === 'plein') { refuses.push(nomDuCode(code)); continue }
    poses.push(nomDuCode(code))
  }
  const caisses: number[] = []
  for (const tier of ordre.crates ?? []) {
    if (!Number.isInteger(tier) || tier < 0) continue
    addCrate(a, tier)
    caisses.push(tier)
  }
  const vus = ordre.index === 'all' ? marquerTousVus(a) : 0
  const coins = typeof ordre.coins === 'number' && Number.isFinite(ordre.coins) && ordre.coins > 0 ? Math.min(Math.floor(ordre.coins), COINS_MAX) : 0
  if (coins > 0) crediter(a, coins)
  // The hat tells the player itself, in the mission's own plate. Unchanged: already so, or the build is not festive.
  const hat = typeof ordre.hat !== 'boolean' ? '' : !setFestiveHat(a, ordre.hat) ? 'unchanged' : ordre.hat ? 'given' : 'taken back'
  await Storage.delete(KEY)
  log(`admin:give to ${displayName(a)}: placed [${poses.join(', ')}]${refuses.length ? `, no room for [${refuses.join(', ')}]` : ''}${caisses.length ? `, crates [${caisses.join(', ')}]` : ''}${vus > 0 ? `, index ${vus} seen` : ''}${hat !== '' ? `, hat ${hat}` : ''}${coins > 0 ? `, coins ${coins}` : ''}${tower ? ', back to a tower at prestige 10' : ''}`)
  if (poses.length > 0 || caisses.length > 0 || vus > 0 || coins > 0) {
    const parts = [...poses, ...caisses.map((t) => `crate ${t}`)]
    if (coins > 0) parts.push(`${formatIncome(coins)} coins`)
    if (vus > 0) parts.push(`index ${vus}/${vus}`)
    void room.send('actionRejected', { action: 'gift', reason: `GIFT  ·  ${parts.join(', ')}`, antiCheat: false }, { to: [a] })
  }
}
