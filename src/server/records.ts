import { engine, Entity, executeTask } from '@dcl/sdk/ecs'
import { syncEntity } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { Records, RECORDS_TOP, JOURNAL_SHOWN, JOURNAL_KEPT, VIDE, baseIncomeMultiplier } from '../shared/schemas'
import { incomeAt } from '../shared/loot-table'
import { INCOME_PER_RARITY } from './loot'
import { toutesLesBases } from './plots'
import { isOwner } from '../shared/owner'

/**
 * The records board's data: a journal that survives the server, and two rankings read off the bases.
 *
 * The server dies two minutes after the last player leaves, so anything a judge should find when
 * they arrive alone has to be in Storage. The journal is kept in memory, trimmed to JOURNAL_KEPT,
 * and written at most every ten seconds while dirty (writes are capped and a failed one returns
 * false, so a failed write marks it dirty again). The rankings need no storage of their own: income
 * comes from what stands on each base, thefts from a counter on the base record, both restored
 * with the base, present owner or not.
 */
type Entree = { t: number; kind: string; a: string; b: string; code: number }

const JOURNAL_KEY = 'journal'
let journal: Entree[] = []
let sale = false
let tableau: Entity | null = null

export function noter(kind: 'vol' | 'garde' | 'don' | 'tirage' | 'fusion' | 'trait' | 'raid', a: string, b: string, code: number): void {
  journal.push({ t: Date.now(), kind, a, b, code })
  if (journal.length > JOURNAL_KEPT) journal = journal.slice(-JOURNAL_KEPT)
  sale = true
  rafraichir()
}

function rafraichir(): void {
  if (tableau === null) return
  const r = Records.getMutableOrNull(tableau)
  if (r === null) return
  /*
    The founder's own base stays off both rankings: it holds what he gives himself to test the game
    (founder, 23 Dec 2026: « exclure les entrées redg des leaderboard de panneau central »).
  */
  const bases = toutesLesBases().filter((b) => !isOwner(b.address))
  const earners = bases
    .map((b) => {
      let parSeconde = 0
      for (const code of b.items) if (code !== VIDE) parSeconde += incomeAt(code, INCOME_PER_RARITY, b.superBase === true)
      return { id: b.address, name: b.name, value: parSeconde * baseIncomeMultiplier(b.rebirths, b.superBase === true) }
    })
    .filter((e) => e.value > 0)
    .sort((x, y) => y.value - x.value)
    .slice(0, RECORDS_TOP)
  const thieves = bases
    .filter((b) => b.vols > 0)
    .map((b) => ({ id: b.address, name: b.name, value: b.vols }))
    .sort((x, y) => y.value - x.value)
    .slice(0, RECORDS_TOP)
  r.earners = earners
  r.thieves = thieves
  r.journal = journal.slice(-JOURNAL_SHOWN)
}

/**
 * Vide le journal en memoire, pour que la remise a zero ne soit pas reecrite par-dessus.
 *
 * Le tableau se charge au demarrage et se resauvegarde toutes les dix secondes. Effacer la
 * clef sans vider la memoire aurait fait renaitre l'ancien palmares a la premiere ecriture.
 */
export function clearJournal(): void {
  journal = []
  sale = false
  rafraichir()
}

export function startRecords(): void {
  // A stale board from a previous run would be a second board; only the runtime's own entities stay.
  for (const [e] of engine.getEntitiesWith(Records)) {
    if ((e & 0xffff) < 512) continue
    engine.removeEntity(e)
  }
  tableau = engine.addEntity()
  Records.create(tableau, { earners: [], thieves: [], journal: [] })
  syncEntity(tableau, [Records.componentId])

  executeTask(async () => {
    const raw = await Storage.get<string>(JOURNAL_KEY)
    if (typeof raw === 'string' && raw.length > 0) {
      try { journal = JSON.parse(raw) as Entree[] } catch { journal = [] }
    }
    rafraichir()
    console.log(`[SERVER] records ready, ${journal.length} journal lines`)
  })

  let accLecture = 0
  let accEcriture = 0
  engine.addSystem((dt) => {
    accLecture += dt
    accEcriture += dt
    // Income moves with every placement and theft; five seconds is fresh enough for a board.
    if (accLecture >= 5) { accLecture = 0; rafraichir() }
    if (sale && accEcriture >= 10) {
      accEcriture = 0
      sale = false
      const copie = JSON.stringify(journal)
      void Storage.set(JOURNAL_KEY, copie).then((ok) => { if (!ok) sale = true })
    }
  })
}
