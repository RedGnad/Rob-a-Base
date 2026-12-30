import { engine, AudioSource, Transform, timers } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { room, SENTRY_STOP_REASON } from '../shared/messages'
import { rarity, formatIncome, crate, MUTATIONS, skinDebloque, incomeAt } from '../shared/loot-table'
import { skinsUnlockedBetween } from '../shared/skin-progress'
import { indexView } from './index-ui'
import { applyThiefPenalty } from './locomotion'
import { flashDamage, floatAmount, playHurt, playCash } from './juice'
import { decideWelcome } from './welcome'
import { tutoView } from './tutorial'
import { sendOrHold } from './intent'
import { poseView } from './pose'
import { TOAST } from './theme'
import { setSfx, replay } from './sfx'
import { setMusic } from './music'
import { cue } from './ui-kit'
import { PENDING_CAP_S, OFFLINE_RATE, baseIncomeMultiplier } from '../shared/schemas'
import { PRODUCTION_PER_RARITY } from '../shared/economy'
import { REVENGE_MS } from '../shared/absence'
import { spokenDuration } from '../shared/duration'
import { showTurretHero } from './turret-hero'

export const theftView = {
  alertes: [] as Array<{ id: number; t: string; c: string; ne: number; until: number; keep: boolean }>,
  /** The one line about what another player just did, or null. */
  feed: null as { t: string; until: number } | null,
  stealing: false,
  /** The server's word that this player has fused once: the fuse step is behind them (step-card.tsx). */
  fusedOnce: false,
  stealTarget: '',
  stealLeftMs: 0,
  stealTotalMs: 1,
  presents: 1,
  prime: 0,
  sentries: 0,
  /** The best turret tier this base ever armed: it sets what a storey holds. */
  sentryTier: 0,
  sentryPrice: 0,
  /** REPAIR ALL, as the server would do it now: the charges missing, on how many floors, for how much. */
  repairCharges: 0,
  repairFloors: 0,
  repairPrice: 0,
  /** Silos owned, the price of the next one, and the offline cap they buy, in seconds of production. */
  silos: 0,
  siloPrice: 0,
  offlineCapS: 0,
  coins: 0,
  prestige: 0,
  nextPrestige: 0,
  minRarity: 0,
  bestRarity: -1,
  multiplier: 1,
  income: 0,
  basePosee: false,
  /** True once the server has answered at all: `basePosee` means nothing before it. */
  walletRecu: false,
  /** When this player last learnt of a theft in their base, this session; 0 when they have not. The next goal reads it. */
  robbedAt: 0,
  lockSec: 0,
  canRecover: false,
  floorPrice: 0,
  rechargeSec: 0,
  /** La cagnotte: ce que les etageres ont produit et qui attend d'etre ramasse. */
  pending: 0,
  alert: '',
  alertColor: '#ffffff',
  alerteJusqua: 0,
  malusJusqua: 0,
  luckSec: 0,
  luckPrice: 0,
  /** The exact toy the next prestige would eat, as a code, or -1. */
  prestigeEats: -1,
  /** The piece prestige must spare, or -1. */
  spared: -1,
  /** The prestige the next floor asks for. */
  floorNeedsPrestige: 0,
  /** The player's tower has folded into a super base (prestige 11 and up). */
  superBase: false,
  /** The super base's card of four pictures has been seen (super-welcome.tsx). True until the server says otherwise. */
  superWelcomed: true,
  /** The first Eclipse step is behind the player (step-card.tsx). True until the server says otherwise. */
  eclipseDone: true,
  /** Written by the interface every frame: whether an alert on screen can actually be seen. */
  hudVisible: true,
  /** When the HUD last came back: the press that closed a panel must not also reach the world. */
  hudDepuis: 0,
  /** The wall-clock instant the HUD went behind a screen, 0 while it shows. See setHudVisible. */
  hudHiddenAt: 0,
  /** When the single slot was last written, for the same shift as the plates. */
  alerteDepuis: 0,
}

/*
  THE FREEZE RUNS ON THE WALL CLOCK, not on the frame delta.

  The first freeze (3832, 10 Sep) slid every durable plate's birth and expiry by `dt` on each
  tick spent behind a screen, and the plate was still gone behind an eighteen-second menu on
  the desktop client (probe, 10 Sep, third cycle after a cold load: an empty stack at close).
  The sum of `dt` over a hidden stretch is not the length of the stretch: measured on a calm
  desktop run at 96 to 98 percent of the wall clock (`hiddenClock`, three readings), and the
  shortfall of the failed run, taken while the client was still loading, was not measured. A
  freeze that thaws on `dt` is only as good as the tick rate; this one does not depend on it.

  So the instant the HUD goes is written once, the durable plates are left alone while it is
  hidden (`alertesVisibles` skips them), and when the HUD comes back each one is moved forward
  by the time it actually spent hidden: the whole stretch for a plate born before it, the
  part after its birth for one born behind the screen. Called by the interface once a frame.
*/
export function setHudVisible(visible: boolean): void {
  if (visible === theftView.hudVisible) return
  const now = Date.now()
  theftView.hudVisible = visible
  if (!visible) { theftView.hudHiddenAt = now; return }
  theftView.hudDepuis = now
  const hiddenAt = theftView.hudHiddenAt
  theftView.hudHiddenAt = 0
  if (hiddenAt === 0) return
  for (const a of theftView.alertes) {
    if (!a.keep) continue
    const shift = now - Math.max(a.ne, hiddenAt)
    if (shift > 0) { a.ne += shift; a.until += shift }
  }
  const slotShift = now - Math.max(theftView.alerteDepuis, hiddenAt)
  if (slotShift > 0) theftView.alerteJusqua += slotShift
}

/* The two clocks of the current hidden stretch, for the probe: the sum of `dt` and the wall. */
let hiddenDtMs = 0
export function hiddenClock(): { dtMs: number; wallMs: number } {
  return { dtMs: Math.round(hiddenDtMs), wallMs: theftView.hudHiddenAt === 0 ? 0 : Date.now() - theftView.hudHiddenAt }
}

let sonneur = 0 as unknown as ReturnType<typeof engine.addEntity>

const file: Array<{ t: string; c: string; ms: number }> = []
let derniereAnnonceHL = 0
/**
 * For what arrives in a burst, or behind a screen: shown one after another, each for its
 * full time, once the HUD is back. The join answers with the offline sum, the day's crate
 * and a goal within the same second; three writes to one slot showed the last.
 */
export function alerterEnFile(texte: string, color: string, durationMs: number = TOAST.warning): void {
  file.push({ t: texte, c: color, ms: durationMs })
}

/*
  The welcome-back sum, for the away report (away.tsx).

  When the player comes back to a base something happened to, one screen says it all, the
  sum included, so the sum must not ALSO come as a toast once that screen closes. The report
  and the wallet tick that carries the sum arrive in either order: the screen takes the sum
  through `offlineTaker` when it is already up, and reads `lastOffline` and calls `unqueue`
  when it opens second.
*/
let lastOffline = { gain: 0, capped: false, awaySec: 0, at: 0 }
export function lastOfflineAnnounce(): { gain: number; capped: boolean; awaySec: number; at: number } { return lastOffline }
let offlineTaker: ((gain: number, capped: boolean, awaySec: number) => boolean) | null = null
export function takeOfflineAnnounce(fn: (gain: number, capped: boolean, awaySec: number) => boolean): void { offlineTaker = fn }
/** Withdraw the toasts that start with `prefix`, queued or showing: a screen says it instead. */
export function unqueue(prefix: string): void {
  for (let i = file.length - 1; i >= 0; i--) if (file[i].t.startsWith(prefix)) file.splice(i, 1)
  for (let i = theftView.alertes.length - 1; i >= 0; i--) if (theftView.alertes[i].t.startsWith(prefix)) theftView.alertes.splice(i, 1)
}

/*
  Two toasts, never more, newest on top. One slot meant a sentry warning ERASED the theft
  result that arrived the same second; three or more is a chat log. Each entry keeps its
  birth for the slide-in and its expiry for the fade-out; the legacy single-alert fields
  stay written so nothing else changes.
*/
/*
  The identity is a counter, and the birth instant stays for the slide-in.

  Same defect as the floating numbers, same line, found while fixing them (9 Sep): the toast
  was keyed on `ne`, its instant of birth, and two toasts raised in one frame share that
  millisecond exactly (measured: five calls in a batch, one distinct `Date.now()` out of five).
  Duplicate sibling keys are unsupported in the reconciler and leave an element nobody updates.
  It is rarer here than on the numbers, because the list holds two and a twin refreshes rather
  than stacking, but rare is not never and the fix is a field.
*/
let prochaineAlerte = 1
/*
  `keep` says whether the line is still true later.

  A plate raised while a screen hides the HUD is frozen and shown when the screen goes; that
  is right for a fact that stays true (a theft suffered, a gift, a boss slain, a prestige, a
  return) and wrong for a live state or an immediate answer (someone robbing you now, a freeze
  of six seconds, a cloak nearby, a refused purchase): shown two minutes late, those lie
  (owner, 10 Sep). The default follows the duration class: the six-second events are the
  durable facts, the shorter classes are answers and states and expire on the wall clock, as
  they always did. Two events are live in spite of their class and say so at the call site.
*/
export function alerter(texte: string, color: string, durationMs: number = TOAST.warning, keep: boolean = durationMs >= TOAST.event): void {
  const now = Date.now()
  // The same line again refreshes the one on screen instead of stacking a twin under it.
  // A durable plate frozen behind a screen counts as alive, whatever the wall clock says.
  const twin = theftView.alertes.find((a) => a.t === texte && (a.until > now || (a.keep && !theftView.hudVisible)))
  if (twin !== undefined) {
    twin.until = now + durationMs
    twin.c = color
    // Nobody sees the slide-in behind a screen: a fresh birth keeps the shift on return exact.
    if (!theftView.hudVisible) twin.ne = now
    return
  }
  theftView.alertes.unshift({ id: prochaineAlerte, t: texte, c: color, ne: now, until: now + durationMs, keep })
  prochaineAlerte += 1
  if (theftView.alertes.length > 2) {
    // Two plates, and a durable one outlives the passing ones: a theft frozen behind a screen
    // must not be pushed out by two states that came and went while the screen was up (the
    // raid bell twice in one shop visit, 10 Sep). The newest plate always stays; among the
    // older two, the perishable one goes first, the oldest otherwise.
    const older = theftView.alertes.slice(1).map((a) => a.keep).lastIndexOf(false)
    theftView.alertes.splice(older >= 0 ? older + 1 : theftView.alertes.length - 1, 1)
  }
  theftView.alert = texte
  theftView.alertColor = color
  theftView.alerteDepuis = now
  theftView.alerteJusqua = now + durationMs
}
/**
 * Les toasts encore vivants, l'expiree ou qu'elle soit.
 *
 * On ne retirait que par la QUEUE, en s'arretant a la premiere non expiree. Les durees vont
 * de 2,2 a 8 secondes, alors un message court pose devant un message long ne pouvait plus
 * partir avant lui: "FUSED, a GOLD is in your hand" restait a l'ecran pendant que le toast
 * d'en dessous finissait ses huit secondes (proprietaire, 2 Sep, "il disparait pas"). On
 * balaie donc toute la liste, du bas vers le haut pour que les indices tiennent.
 */
export function alertesVisibles(): Array<{ id: number; t: string; c: string; ne: number; until: number }> {
  const now = Date.now()
  for (let i = theftView.alertes.length - 1; i >= 0; i--) {
    const a = theftView.alertes[i]
    // A durable plate behind a screen waits for the screen to go, see setHudVisible.
    if (a.keep && !theftView.hudVisible) continue
    if (a.until <= now) theftView.alertes.splice(i, 1)
  }
  return theftView.alertes
}

/*
  ONE LINE ABOUT THE OTHERS, four seconds, the newest replacing the last.

  What other players do (a theft, a pickup, a fusion, an outbid, the boss, a trap) is the one
  visible thread between players outside the records board, so it stays; but it stood as a
  three-line plate of fixed width, twelve seconds a line, its texts ran past the plate, and
  it was the row that pushed the corner column onto the pad on a phone (owner, 10 Sep: the
  screen's legibility comes first). Now a single line sized to its words, four seconds, and
  the column draws it only when there is room above the pad.
*/
const FEED_MS = 4_000

export function pushToFeed(line: string): void {
  theftView.feed = { t: line, until: Date.now() + FEED_MS }
}

/** The line about the others still worth drawing, or null. */
export function feedLine(): string | null {
  const f = theftView.feed
  if (f === null) return null
  if (f.until <= Date.now()) { theftView.feed = null; return null }
  return f.t
}


export function setupTheft(): void {
  sonneur = engine.addEntity()
  Transform.create(sonneur, { parent: engine.PlayerEntity, position: Vector3.create(0, 1, 0) })
  // The file is `alerte-vol.wav`; this pointed at a name that has never existed in the repo,
  // so the one sound the genre insists on (a siren when you are robbed) never played.
  AudioSource.create(sonneur, { audioClipUrl: 'assets/sounds/alerte-vol.wav', playing: false, loop: false, volume: 1 })

  room.onMessage('youWereRobbed', (d) => {
    const r = rarity(d.rarity)
    /*
      The shield is the consolation, so it has to be said in the same breath as the loss.
      A protection nobody is told about does no work at all: the point of earning it by being
      robbed is that the moment of losing something is also the moment you are told the rest is
      safe. Only worth a line when it is long enough to matter; a minute is a chase, not a wall.
    */
    const abri = d.shieldSec >= 300
      ? `  ·  sealed ${d.shieldSec >= 3600 ? Math.round(d.shieldSec / 3600) + 'h' : Math.round(d.shieldSec / 60) + ' min'}`
      : ''
    alerter(`STOLEN BY ${d.byName.toUpperCase()}${abri}`, r.color, TOAST.event)
    /*
      And the answer, in the next breath: for REVENGE_MS their shield does not stop you, for
      one theft back. The server always allowed it and nothing ever said so. Queued, so it
      follows the theft instead of stacking on it; the travel tab keeps the button (away.tsx,
      travel-ui.tsx). A theft that was their revenge opens none, and says so instead.
    */
    if (d.payback) alerterEnFile(`THAT WAS ${d.byName.toUpperCase()}'S REVENGE`, '#ffd166', TOAST.event)
    else alerterEnFile(`REVENGE OPEN ON ${d.byName.toUpperCase()}  ·  ${Math.round(REVENGE_MS / 3_600_000)}h`, '#ff6b6b', TOAST.event)
    theftView.robbedAt = Date.now()
    replay(sonneur)
    console.log(`[CLIENT] VOL SUBI: ${d.byName} -> ${r.name}`)
  })

  room.onMessage('thiefPenalty', (d) => {
    applyThiefPenalty(true)
    theftView.malusJusqua = Date.now() + d.ms
    timers.setTimeout(() => {
      applyThiefPenalty(false)
      theftView.malusJusqua = 0
    }, d.ms)
    console.log(`[CLIENT] thief penalty for ${d.ms} ms`)
  })

  room.onMessage('stolen', (d) => {
    theftView.stealing = false
    /*
      No victim's name, because it does not fit and it is the least useful word on the line.

      Measured against the panel: four hundred wide, sixteen of padding, eleven pixels a
      character at this size, so thirty-four characters. `Guest6621 took a Legendary from
      Guest5020` needs forty-one, which is why the three lines were spilling out of their own
      plate and over each other. Of the three things a line carries, WHO, WHAT and FROM WHOM,
      the third is the one a bystander needs least, and the one player who genuinely needs it
      is the victim, who already gets a full alert with a sound of their own.
    */
    pushToFeed(`${d.byName} stole a ${rarity(d.rarity).name}`)
  })
  room.onMessage('itemHome', (d) => {
    const r = rarity(d.rarity)
    alerter(d.stocked
      ? `${r.name.toUpperCase()} BACK  ·  in your stock`
      : `${r.name.toUpperCase()} BACK HOME`, r.color, TOAST.result)
  })
  room.onMessage('itemPicked', (d) => {
    pushToFeed(`${d.byName} picked a ${rarity(d.rarity).name}`)
  })
  room.onMessage('reclaimed', (d) => {
    pushToFeed(`${d.byName} took back a ${rarity(d.rarity).name}`)
  })
  room.onMessage('sentryBlocked', (d) => {
    flashDamage()
    floatAmount(d.lost, true)
    playHurt()
    // The second line names the sum (founder, 18 Dec 2026: "il faudrait plutot dire you lost x
    // coins"). Until then it read "YOUR COINS ARE ON THE FLOOR", to say they could still be picked up.
    /*
      The loss comes first, because it is the fact the player did not expect. The tester lost
      coins to a turret and read a sign about a frozen thief and a sealed base: the third line,
      the one with the money on it, was below the edge of a box sized for one. Two lines, the
      sum in the first, and naming the floor stays, since another storey may have nothing on it.
    */
    // The sum floats off the counter; the toast says what happened and what to do next.
    // `lockSec` is how long this base stays closed to you alone (server/theft.ts), not a seal.
    // One line carries both when coins were lost: the stack shows two lines and the first is
    // the turret's own (below), so a separate line for the duration was pushed off screen
    // (founder, 18 Dec 2026: "YOU LOST 960 COINS · closed 60s : ok").
    // A forced turret closes nothing (`lockSec` 0, shared/forced-turret.ts): the loss is still said, and
    // nothing else, since the moment below already says TURRET EMPTY.
    if (d.lockSec <= 0) { if (d.lost > 0) alerter(`YOU LOST ${formatIncome(d.lost)} COINS`, '#ff6b6b', TOAST.warning) }
    else if (d.lost > 0) alerter(`YOU LOST ${formatIncome(d.lost)} COINS  ·  closed ${d.lockSec}s`, '#ff6b6b', TOAST.warning)
    else alerter(`DEFENDED  ·  closed to you ${d.lockSec}s`, '#ff6b6b', TOAST.warning)
    /*
      What the try did to the turret. Testers found the turrets invincible: a thief read "STEAL
      FAILED" and a loss, never that each try spends one of its shots, so a turret of nineteen
      looked like a wall. It was a capsule (« Turret stopped you, 18 shots left »), hardly noticed;
      it is now a moment of its own in the middle of the screen (turret-hero.tsx, founder, 23 Dec 2026).
    */
    showTurretHero(d.left + 1, d.left, d.floor)
  })
  room.onMessage('sentryTriggered', (d) => {
    // Facts about your own base, kept behind a screen: a thief stopped stays stopped, and
    // coins on the floor stay worth a walk.
    alerter(`SENTRY STOPPED ${d.byName.toUpperCase()}  ·  ${d.left} left`, '#4dd2ff', TOAST.warning, true)
    if (d.taken > 0) alerter(`THEY DROPPED ${formatIncome(d.taken)}  ·  go get it`, '#4dd2ff', TOAST.warning, true)
  })
  room.onMessage('sentriesRepaired', (d) => {
    cue('till.wav', 0.7)
    // The quote is spent: the row shows MAX at once instead of waiting for the next wallet tick.
    theftView.repairCharges = 0
    theftView.repairFloors = 0
    theftView.repairPrice = 0
    alerter(`TURRETS REPAIRED  ·  +${d.charges} charge${d.charges === 1 ? '' : 's'}`, '#4dd2ff', TOAST.result)
  })
  room.onMessage('sentryBought', (d) => {
    cue('till.wav', 0.7)
    alerter(`FLOOR ${d.floor} DEFENDED  ·  ${d.charges} charges`, '#4dd2ff', TOAST.result)
  })

  room.onMessage('gaveItem', (d) => {
    alerter(`GIFTED TO ${d.toName.toUpperCase()}`, '#8fe08f', TOAST.result)
  })
  room.onMessage('wasGifted', (d) => {
    const r = rarity(d.rarity)
    alerter(`${d.byName.toUpperCase()} LEFT YOU A GIFT`, r.color, TOAST.event)
  })
  room.onMessage('outbidFeed', (d) => {
    pushToFeed(`${d.byName} outbid a crate`)
  })
  room.onMessage('gifted', (d) => {
    pushToFeed(`${d.byName} gifted a ${rarity(d.rarity).name}`)
  })

  room.onMessage('stealProgress', (d) => {
    theftView.stealing = true
    theftView.stealTarget = d.ownerName
    theftView.stealLeftMs = d.restantMs
    theftView.stealTotalMs = Math.max(1, d.totalMs)
  })
  room.onMessage('stealFailed', (d) => {
    theftView.stealing = false
    // A turret's stop is told by `sentryBlocked` with the shots it has left: this line would only repeat it.
    if (d.reason === SENTRY_STOP_REASON) return
    alerter(`STEAL FAILED: ${d.reason.toUpperCase()}`, '#ff6b6b', TOAST.result)
  })
  room.onMessage('robberyStopped', (d) => {
    const name = d.byName.toUpperCase()
    // The live plate has just become untrue: it goes, and what happened takes its place.
    unqueue(`${name} IS ROBBING YOU`)
    const line = d.how === 2 ? `${name} DROPPED YOUR ${rarity(d.rarity).name.toUpperCase()}  ·  go get it`
      : d.how === 1 ? `${name} GAVE UP  ·  nothing taken`
      : `${d.mine ? 'YOU' : d.stopper.toUpperCase()} STOPPED ${name}  ·  nothing taken`
    alerter(line, '#4dd2ff', TOAST.warning, true)
  })
  room.onMessage('newcomerOver', () => {
    alerterEnFile('YOUR SHELVES CAN BE ROBBED NOW', '#ffd166', TOAST.event)
  })
  room.onMessage('beingRobbed', (d) => {
    alerter(`${d.byName.toUpperCase()} IS ROBBING YOU`, '#ff6b6b', Math.min(TOAST.event, Math.max(TOAST.warning, d.restantMs)), false)
  })

  room.onMessage('wallet', (d) => {
    tutoView.etape = d.tutoEtape
    decideWelcome(d.welcomed === true)
    theftView.fusedOnce = theftView.fusedOnce || d.fusedOnce === true
    theftView.sentries = d.sentries
    theftView.sentryTier = d.sentryTier
    theftView.sentryPrice = d.sentryPrice
    theftView.repairCharges = d.repairCharges
    theftView.repairFloors = d.repairFloors
    theftView.repairPrice = d.repairPrice
    theftView.silos = d.silos
    theftView.siloPrice = d.siloPrice
    theftView.offlineCapS = d.offlineCapS
    theftView.presents = d.presents
    theftView.prime = d.prime
    theftView.coins = Math.floor(d.coins)
    theftView.prestige = d.prestige
    theftView.nextPrestige = d.nextPrestige
    theftView.minRarity = d.minRarity
    theftView.bestRarity = d.bestRarity
    theftView.multiplier = d.multiplier
    theftView.income = d.income
    theftView.basePosee = d.basePosee
    theftView.walletRecu = true
    theftView.lockSec = d.lockSec
    theftView.canRecover = d.canRecover
    theftView.floorPrice = d.floorPrice
    theftView.rechargeSec = d.rechargeSec
    pendingGrowing = d.pending > theftView.pending
    theftView.pending = d.pending
    pendingAt = Date.now()
    theftView.luckSec = d.luckSec
    theftView.luckPrice = d.luckPrice
    theftView.prestigeEats = d.prestigeEats
    theftView.spared = d.spared
    theftView.floorNeedsPrestige = d.floorNeedsPrestige
    theftView.superBase = d.superBase
    // Seen or done in this session stays so: the wallet that crosses the message on its way says the old state.
    theftView.superWelcomed = (theftView.walletRecu && theftView.superWelcomed) || d.superWelcomed === true
    theftView.eclipseDone = (theftView.walletRecu && theftView.eclipseDone) || d.eclipseDone === true
    // The offline sum, read off the tick and said once per cash-in (see the server's wallet tick).
    if (d.offlineAt > 0 && d.offlineGain > 0 && d.offlineAt !== derniereAnnonceHL) {
      derniereAnnonceHL = d.offlineAt
      // A full silo is the only part of this the player can act on, so it is the part that is
      // said: the genre's cap works by being READ, otherwise being capped is just a small number.
      // "banked" et non "earned": depuis le 7 Sep cette somme porte AUSSI la cagnotte laissee a
      // la deconnexion, donc elle couvre la fin de la session precedente autant que l'absence.
      // Un mot qui decrit ou l'argent etait, pas quand il a ete produit, est vrai des deux.
      lastOffline = { gain: d.offlineGain, capped: d.offlineCapped, awaySec: d.offlineSec, at: Date.now() }
      // The return screen says the sum, when it is up or when the absence is long enough to open it (away.tsx).
      if (offlineTaker === null || !offlineTaker(d.offlineGain, d.offlineCapped, d.offlineSec)) {
        alerterEnFile(`WELCOME BACK  ·  +${formatIncome(d.offlineGain)} banked`, '#ffd166', TOAST.event)
        if (d.offlineCapped) alerterEnFile('SILO FULL  ·  build another', '#ffd166', TOAST.event)
      }
    }
  })

  /*
    The player's own switch, back from the profile ONCE, on the first index after joining.

    The index rides every wallet tick, and applying it each time raced the press: the tick
    already in flight still carried the old value and flipped the switch back, and the next
    one flipped it again (owner, 5 Sep: "je coche il se decoche, ou avec un delai"). The
    client owns the switch from the moment it is pressed; the server is only its memory
    between visits.
  */
  let prefsAppliquees = false
  room.onMessage('index', (d) => {
    // A skin the collection just unlocked is said once, with where to wear it (shared/skin-progress.ts).
    // Not on the first reading, which only describes a collection the player already had.
    if (prefsAppliquees) {
      for (const m of skinsUnlockedBetween(indexView.vus, d.vus, MUTATIONS.length, (v, mut) => skinDebloque(v, mut, theftView.superBase))) {
        alerter(`NEW BASE SKIN: ${MUTATIONS[m].name.toUpperCase()}  \u00b7  WEAR IT FROM MENU > SKINS`, '#ffd166', TOAST.event)
      }
    }
    indexView.vus = [...d.vus]
    // Un skin qui change s'entend comme un achat: c'est le meme acte, de la monnaie contre une
    // apparence. La toute premiere reception ne sonne pas, elle ne fait que decrire l'etat.
    if (prefsAppliquees && d.skin !== indexView.skin) cue('till.wav', 0.7)
    indexView.skin = d.skin
    if (!prefsAppliquees) {
      prefsAppliquees = true
      setSfx(d.sfxOff !== true)
      setMusic(d.musicOff !== true)
    }
  })

  // The join-time message can arrive before this handler exists; the wallet tick carries the
  // same fact until it is shown, so this only logs.
  // A purchase's price leaves the counter in view, as a hit's loss does (server `pay`).
  room.onMessage('spent', (d) => { floatAmount(d.amount, true) })

  room.onMessage('collected', (d) => {
    /*
      Le nombre et la piece le disent; la phrase le disait une troisieme fois.

      "+1.2K coins collected" portait exactement ce que le nombre flottant porte, sur le geste
      le plus repete du jeu (proprietaire, 3 Sep). La grille met la quantite sur le nombre,
      donc le toast part.
    */
    floatAmount(d.gain, false)
    playCash()
    // The pot is empty from this instant: the button drops its amount now, not at the next wallet.
    theftView.pending = 0
    pendingAt = Date.now()
    pendingGrowing = false
  })

  room.onMessage('offlineEarnings', (d) => {
    console.log(`[CLIENT] offline: +${d.gain} over ${Math.round(d.seconds / 60)} min`)
  })

  /*
    LA RECOMPENSE S'ENTEND, elle ne se lit plus.

    Ces deux evenements posaient une banniere en travers de l'ecran pour annoncer une caisse
    que le joueur venait lui-meme de reclamer. C'est un accuse de reception d'une action
    volontaire, et la litterature d'interface est constante la-dessus depuis Nielsen: la
    visibilite de l'etat est obligatoire, la MODALITE ne l'est pas. Un accuse de reception est
    du travail de lecture impose pour une information que le joueur possede deja, et il occupe
    le canal des banniers, qui doit rester celui des choses qu'on n'a PAS faites: on te vole,
    un boss arrive, quelqu'un t'a surencheri.

    Ce qui remplace: le son de livraison, celui-la meme qui dit deja "une caisse est arrivee
    chez toi" quand un convoi se pose, et le compteur de caisses en attente qui monte, avec sa
    ligne d'aide "N boxes waiting at your base". L'evenement est donc annonce, date et
    consultable, sans une phrase a lire (proprietaire, 7 Sep).
  */
  room.onMessage('dailyReward', (d) => {
    cue('reward.wav', 0.85)
    console.log(`[CLIENT] recompense du log ${d.log}`)
  })
  room.onMessage('questReward', (d) => {
    cue('reward.wav', 0.85)
    console.log(`[CLIENT] quete: caisse ${crate(d.crate).name}`)
  })

  room.onMessage('siloBought', (d) => {
    cue('till.wav', 0.7)
    alerter(`SILO ${d.silos}  ·  earns ${spokenDuration(d.capS / OFFLINE_RATE)} while away`, '#4dd2ff', TOAST.result)
    console.log(`[CLIENT] silo ${d.silos} achete pour ${d.cost}, plafond ${d.capS}s`)
  })

  /*
    L'etage se VOIT, donc il ne s'ecrit plus: un plancher entier apparait devant le joueur avec
    ses six emplacements vides dessus. Le silo, lui, reste ecrit: rien ne change dans le monde
    quand on l'achete, il ne fait que relever le plafond de ce que la base met de cote pendant
    l'absence, et une phrase est le seul endroit ou ce chiffre existe.
  */
  room.onMessage('floorBought', (d) => {
    cue('till.wav', 0.7)
    console.log(`[CLIENT] floor ${d.floors} achete pour ${d.cost}`)
  })

  room.onMessage('sold', (d) => {
    // A sale is a quantity: it floats like every other gain, it is not read as a sentence.
    floatAmount(d.gain, false)
    playCash()
    console.log(`[CLIENT] sold for ${d.gain}`)
  })

  room.onMessage('actionRejected', (d) => {
    // A refused placement hands the marker back: it lights again and the player can choose elsewhere.
    if (d.action === 'build') poseView.pending = false
    // A base set down on the nearest free square is news, not an error: gold, and the marker stays out.
    alerter(d.reason.toUpperCase(), d.action === 'built-nearby' ? '#ffd166' : '#ff6b6b', TOAST.result)
    console.log(`[CLIENT] refuse (${d.action}): ${d.reason}${d.antiCheat ? ' [anti-triche]' : ''}`)
  })

  engine.addSystem((dt) => {
    if (theftView.stealing) {
      theftView.stealLeftMs = Math.max(0, theftView.stealLeftMs - dt * 1000)
    }
    /*
      An alert does not run out while nobody can see it. The welcome-back sum was set the
      moment the server answered the join, nine seconds long, behind the welcome screen the
      player was still reading; by the time the HUD came up it had expired unseen (tester,
      27 Aug: "no message telling me what I earned while away"). The clock runs only while
      the HUD is on screen, and the queue feeds the slot only then.
    */
    if (!theftView.hudVisible) {
      // The plates and the slot are moved forward when the HUD returns (setHudVisible); here
      // only the probe's clock, which showed why sliding by `dt` on each tick was not enough.
      hiddenDtMs += dt * 1000
      return
    }
    hiddenDtMs = 0
    if (theftView.alert !== '' && Date.now() > theftView.alerteJusqua) theftView.alert = ''
    if (theftView.alert === '' && file.length > 0) {
      const n = file.shift()
      if (n !== undefined) alerter(n.t, n.c, n.ms)
    }
  })
}

export function collectPending(): void { sendOrHold(() => { void room.send('collect', {}) }) }

/*
  The pot as the central button shows it: the last wallet, plus each whole second since.

  The wallet comes every second and a half, so the amount moved in uneven jumps, and the
  design asks for a pot that visibly grows every second (design page 1, point 3). The server
  adds a second of production once a second, and the wallet carries the pot rounded down, so
  adding one second's worth per WHOLE second since the wallet arrived can only lag the
  server's own number, never run ahead of it: a press on the amount shown never meets
  "nothing to collect". Only while the pot is actually filling (it grew between the last two
  wallets: not when the owner is idle, which stops production, nor at the ceiling), two
  seconds at most, so a silent server does not make it climb on its own.
*/
let pendingAt = 0
let pendingGrowing = false
export function pendingShown(): number {
  const rate = theftView.income * (1 + theftView.prime)
  if (!pendingGrowing || rate <= 0 || pendingAt === 0) return theftView.pending
  const seconds = Math.min(2, Math.floor((Date.now() - pendingAt) / 1000))
  return Math.min(theftView.pending + rate * seconds, Math.max(theftView.pending, rate * PENDING_CAP_S))
}
export function cancelSteal(): void { theftView.stealing = false; void room.send('cancelSteal', {}) }

export function steal(ownerId = '', slot = -1): void {
  void room.send('stealItem', { ownerId, slot })
}
/** Keep this piece through prestige, or lift the pin by naming the same one again. */

export function lockBase(): void { sendOrHold(() => { void room.send('activateLock', {}) }) }
export function recover(): void { sendOrHold(() => { void room.send('reclaim', {}) }) }
export function doPrestige(): void { sendOrHold(() => { void room.send('rebirth', {}) }) }
export function buyFloorFor(): void { sendOrHold(() => { void room.send('buyFloor', {}) }) }
export function buySilo(): void { sendOrHold(() => { void room.send('buySilo', {}) }) }
export function armSentry(tier = 0): void { sendOrHold(() => { void room.send('buySentry', { tier }) }) }
export function repairSentries(): void { sendOrHold(() => { void room.send('repairSentries', {}) }) }

let _adresse = ''
export function myClientAddress(): string { return _adresse }
export function setClientAddress(a: string): void { _adresse = a }

/*
  ONE FIGURE PER PIECE, ALWAYS THE PLAYER'S OWN (founder, 24 Dec 2026: « go »).

  Every income shown on a piece is its rate times THIS player's own multiplier. The top counter
  said 144M/s while the label of the Eclipse earning it said 545K/s, and he read the piece as
  weak; the same gap stood at every prestige. A figure seen before a theft is the one earned after
  it, and the labels of one's own base add up to the counter. No words added (« c'est lours et
  maladroit de rajouter du texte »): there is one figure, so nothing to tell apart.

  One piece keeps its surprise: an Eclipse is read as it STANDS, awake in a super base and asleep
  elsewhere (`awake` is the base it stands in). Carried out of a super base it turns to stone and
  earns less than its label said, and the stone is what tells it (founder, the same day: « selon
  l'apparence en pierre ca vaut moins ca faisais une surprise sympa visuelle »).
*/
export function incomeForMe(code: number, awake: boolean = theftView.superBase): number {
  return incomeAt(code, PRODUCTION_PER_RARITY, awake) * baseIncomeMultiplier(theftView.prestige, theftView.superBase)
}
/** Changes when the figures above do: a prestige, or the fold into a super base. For the caches that hold them. */
export function incomeForMeKey(): string { return `${theftView.prestige}|${theftView.superBase}` }
