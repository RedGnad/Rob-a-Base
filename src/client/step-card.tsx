import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, C, TAP, SKIN, RAD } from './theme'
import { Glyphs, glyphWidth } from './glyphs'
import { Btn, cue } from './ui-kit'
import { active, zoneRenderer, BAND } from './layout'
import { room } from '../shared/messages'
import { fusionNeeds, Belt, SECRET_RARITY } from '../shared/schemas'
import { engine } from '@dcl/sdk/ecs'
import { formatIncome, RARITIES, ECLIPSE_BOX } from '../shared/loot-table'
import { TUTORIAL_STEPS, TutorialStep, stealAhead, STEP_REWARDS, FUSE_STEP, FUSE_STEP_REWARD, ECLIPSE_STEP, ECLIPSE_STEP_INCOME_S } from '../shared/tutorial'
import { tutoView, STEP_TEXTS, placingFirstBase, stepShown } from './tutorial'
import { theftView } from './theft'
import { flyCoins } from './juice'
import { welcomeView } from './welcome'
import { superWelcomeView } from './super-welcome'
import { awayView } from './away'
import { prestigeView, prestigeDone } from './prestige-ui'
import { fuserPanelView, fuserOffer } from './fusion-ui'
import { menuView } from './menu'
import { boxView } from './box'
import { combatView } from './combat'
import { revealToyView } from './reveal-toy'
import { FESTIVE } from '../shared/festive'
import { isMobile } from '@dcl/sdk/platform'

/*
  THE TUTORIAL AS A SEQUENCE OF MOMENTS (founder, 9 Dec 2026, after the playtest of that day).

  The steps already existed, as a chip in the corner and a pulsing button. Testers asked for
  "a step-by-step onboarding, with steps", for coins and dopamine at each success, and for a hand
  that shows where to press: a chip in a corner does not read as a tutorial. So each step is now
  three beats, in this order and never two at once:

  1. A card opens over the world: the step's number in the list, its picture, its name, one
     line, and what it pays. One button, GO. The world goes on behind it (it is shared, nothing
     can pause it), and a newcomer is already out of reach of thieves (server, `newcomerSafe`).
  2. Once the card is closed, the hand lies on the one control that does the step, whenever that
     control offers it (ui.tsx, the pad). Where the player must walk first, the head arrow and the
     beacon already lead; the hand waits for the button.
  3. The step done pays at once (server/onboarding.ts): a gold amount pops in the middle of the
     screen with the reward sound, its coins fly to the counter, and the next card opens after.

  The last step ends on a card of its own that says where the daily goals are, which testers had
  not found in the menu. Its button closes it and leaves the player in the game, not in the menu
  (founder, 11 Dec 2026: "un bouton qui ferme la fenetre et que le user joue au lieu de passer son
  temps dans les menu").

  A card never opens over another moment: the title card, the return card, the prestige and
  fusion panels, the menu, a crate being opened, a weapon raised, a theft under way. It waits,
  and the same rule holds for the celebration. Each card is shown once per session; pressing the
  step chip in the corner opens the current one again (ui.tsx).
*/

type Card = { title: string; line: string }

/*
  A photograph of the game on each card that teaches a gesture (founder, 11 Dec 2026: "mettre une
  image comme pour l'image d'onboarding du debut"). The round icon said which button; the picture
  shows the thing in the world before GO: the box standing in a base, a piece on its stand, the
  coins waiting over the pieces, a box on the belt, a thief carrying a piece under a neighbour's
  sign, the padlock on its post, the fuser. Shot in the local preview like the welcome card's,
  with the same thief, two sets with and without the festive dressing, and two files per picture
  because the desktop client darkens a UI texture and a phone does not
  (tools/illustrations/build-step-pictures.py). The closing card keeps its icon: it teaches no
  gesture, it hands over to the menu.
*/
const PICTURE_SET = FESTIVE ? '-festive' : ''
// The Eclipse's picture is a render of the piece alone: it has no festive set.
const pictureFile = (name: string): string => `assets/ui/step-${name}${name === ECLIPSE_STEP ? '' : PICTURE_SET}${isMobile() ? '' : '-desktop'}.jpg`

/** The card's words. The title and the picture are the chip's own (client/tutorial.ts), so what the corner says and the card says agree. */
const CARDS: Record<TutorialStep, Card> = {
  open: { title: 'Open your box', line: 'Your first box waits in your base. Smash it!' },
  shelve: { title: 'Shelve your piece', line: 'Put it on a stand in your base: it earns coins.' },
  collect: { title: 'Collect your coins', line: 'Your stand has been earning. Cash it in!' },
  buy: { title: 'Buy a box', line: 'Boxes ride the belt. Grab one before it falls.' },
  steal: { title: 'Steal or gift an item', line: "Take a neighbour's piece home, or give them one." },
  lock: { title: 'Lock your base', line: 'The padlock inside your door keeps thieves out.' }
}
const LAST_CARD: Card = { title: 'All set!', line: 'New goals every day, in the menu. Go and get them.' }

/** Where `index` equal to the number of steps means the closing card. */
export const stepCardView = {
  open: false,
  index: -1,
  /** When the card was first drawn on screen, for its entrance; 0 until then. */
  drawnAt: 0
}

/** Card indexes already shown in this session. */
const shown = new Set<number>()
/** Steps done and paid, waiting for their moment, oldest first. */
const pending: Array<{ step: string; coins: number }> = []
/** The celebration on screen, if any. */
let party: { step: string; coins: number; at: number; flown: boolean } | null = null
/** A step was paid in this session: the closing card is owed once the tutorial is over (the lock step can be skipped, so it is not tied to one step). */
let paidThisSession = false

/*
  THE FUSE STEP, the one step outside the list (shared/tutorial.ts, `FUSE_STEP`).

  Same three beats as the others: its card, then the beacon, the head arrow (guidage.ts), the
  chip in the corner and the hand on the fuser's button (ui.tsx), then the reward when the
  server pays the first fusion. It opens only when it applies: the steps are done, the player has
  never fused, and the fuser has something for them they can pay for (fusion-ui.tsx,
  `fuserOffer`). If that stops being true, selling a piece or spending the coins, the step folds
  away until it is true again. The card waits a minute after the closing card, so a player who
  finishes the steps with three of a kind is not handed two cards in a row.
*/
export const FUSE_CARD = 100
const FUSE_AFTER_LAST_MS = 60_000
let fuseNotBefore = 0

function fuseCard(): Card {
  const from = RARITIES[fuserOffer.from]
  const to = RARITIES[fuserOffer.from + 1]
  return {
    title: 'Fuse 3 of a kind',
    line: from !== undefined && to !== undefined ? `Your ${fusionNeeds(from.id)} ${from.name}s become 1 ${to.name} at the fuser.` : 'Three of a kind become one better at the fuser.'
  }
}

/** The fuse step applies now: past the steps, never fused, and the fuser has something to make. */
export function fuseStepOpen(): boolean {
  return tutoView.known && tutoView.etape >= tutoView.total && !theftView.fusedOnce && fuserOffer.from >= 0
}
/** Its guidance runs once its card has been seen in this session, as the others' does after theirs. */
export function fuseStepGuiding(): boolean {
  return fuseStepOpen() && shown.has(FUSE_CARD)
}

/*
  THE ECLIPSE STEP, the super base's own (shared/tutorial.ts, `ECLIPSE_STEP`; founder, 23 Dec 2026).

  It opens once the super base's card has been seen (super-welcome.tsx) and lasts until a first
  Eclipse reaches the shelves, which can take days: an Eclipse Box is 874 B and rides the belt
  every few hours, six Secrets are a full floor. So its card opens right after the super base's
  card, and in a later session only when the step can be done now; and its guidance, the chip,
  the beacon and the hand, shows only then too. Held all the time it would keep the corner's row
  from the daily goal and the next purchase for days.
*/
export const ECLIPSE_CARD = 101
const ECLIPSE_AFTER_WELCOME_MS = 700
const ECLIPSE_TEXT: Card = { title: 'Get an Eclipse', line: 'Buy its box on the belt, or fuse 6 Secrets at the fuser.' }

export function eclipseStepOpen(): boolean {
  return tutoView.known && tutoView.etape >= tutoView.total && theftView.superBase && theftView.superWelcomed && !theftView.eclipseDone
}
/*
  What the step can do now: the fuser with six Secrets it can pay for, or an Eclipse Box riding the
  belt that the purse covers. The fuser first: its pieces are already the player's. Looked up twice
  a second, the chip and the beacon ask every frame.
*/
export type EclipseTarget = 'fuser' | 'belt' | null
const TARGET_MS = 500
let targetAt = 0
let target: EclipseTarget = null
export function eclipseStepTarget(): EclipseTarget {
  const now = Date.now()
  if (now - targetAt < TARGET_MS) return target
  targetAt = now
  target = null
  if (!eclipseStepOpen()) return null
  if (fuserOffer.from === SECRET_RARITY) target = 'fuser'
  else {
    for (const [, b] of engine.getEntitiesWith(Belt)) {
      if (b.crateTier === ECLIPSE_BOX && b.progres < 1 && theftView.coins >= b.price) { target = 'belt'; break }
    }
  }
  return target
}
export function eclipseStepGuiding(): boolean {
  return eclipseStepOpen() && shown.has(ECLIPSE_CARD) && eclipseStepTarget() !== null
}
/** What the step pays: ten minutes of what the base earns now, the server's own sum (server/plots.ts, `firstEclipse`). */
function eclipseReward(): number { return Math.floor(theftView.income * ECLIPSE_STEP_INCOME_S) }

const POP_MS = 280
const FLY_AT_MS = 950
const PARTY_MS = 1700

/*
  The first base comes before the first card (shared/tutorial.ts: the place step left the list on
  11 Dec 2026). While the player has none, no card opens and the world's guidance leads to the
  square. Once it stands, the first card waits as long as a step's celebration lasts, the beat
  the place step's own success used to take, so the base is seen going up before a card covers it.
*/
const AFTER_FIRST_BASE_MS = PARTY_MS
let baseAwaited = false
let cardsNotBefore = 0

/** Anything else on screen that a card or a celebration must not cover. */
function busy(loading: boolean): boolean {
  return loading || welcomeView.open || superWelcomeView.open || awayView.open || prestigeView.open || prestigeDone.open || fuserPanelView.open || menuView.open
    || boxView.phase !== 'idle' || combatView.aiming || theftView.stealing
    // The piece's name and income stay up after the crate is done; a success popped over them (Explorer, 9 Dec 2026).
    || Date.now() < boxView.resultatJusqua || revealToyView.visible
}

function stepAtIndex(i: number): TutorialStep | null { return TUTORIAL_STEPS[i] ?? null }

/*
  A step the player has started alone gets no card (founder, 15 Dec 2026).

  The hand lies on the step's button as soon as that button exists, and the first card waits for
  the base to be seen going up, so a newcomer can press OPEN a second before the card is due. Seen
  in the local preview that day: three blows in a row and the box opens, the step pays and the
  next card comes, which is what we want. But one press and a pause left the box standing with no
  card for the twenty seconds the smash allows, and then the box went away and the card arrived to
  teach a gesture already begun. A card teaches what the player has not found: once the gesture is
  under way, the hand and the corner chip are enough. Only the two steps whose gesture takes more
  than one press can be caught half way: a box under the hammer, a theft under way. The reward is
  the server's and does not depend on the card (server/onboarding.ts).
*/
function stepUnderWay(): boolean {
  const step = stepAtIndex(tutoView.etape)
  return (step === 'open' && boxView.phase !== 'idle') || (step === 'steal' && theftView.stealing)
}

export function openStepCard(index: number): void {
  stepCardView.open = true
  stepCardView.index = index
  stepCardView.drawnAt = 0
  shown.add(index)
}

export function closeStepCard(): void {
  if (!stepCardView.open) return
  const last = stepCardView.index === TUTORIAL_STEPS.length
  stepCardView.open = false
  if (last) fuseNotBefore = Date.now() + FUSE_AFTER_LAST_MS
}

/** A team restart (client/restart.tsx): every card is owed again, nothing is waiting to be paid. */
export function resetStepCards(): void {
  shown.clear()
  pending.length = 0
  party = null
  paidThisSession = false
  fuseNotBefore = 0
  baseAwaited = false
  cardsNotBefore = 0
  stepCardView.open = false
}

/** Reopen the card of the step the player stands on (the corner chip's press). */
export function reopenStepCard(): void {
  if (tutoView.known && tutoView.etape < tutoView.total) openStepCard(stepShown())
  else if (fuseStepOpen()) openStepCard(FUSE_CARD)
  else if (eclipseStepOpen()) openStepCard(ECLIPSE_CARD)
}

/**
 * Coins paid for a step and not yet on their way: the counter leaves them out until the flight
 * leaves (ui.tsx, `shownBalance`), when the flight's own hold takes over. Without it the counter
 * climbed by the reward while the amount was still popping in the middle (Explorer, 9 Dec 2026).
 */
export function rewardHeld(): number {
  let held = 0
  for (const p of pending) held += p.coins
  if (party !== null && !party.flown) held += party.coins
  return held
}

/** The hand may show: the tutorial runs and nothing of this file is on screen. */
export function handAllowed(): boolean {
  const teaching = (tutoView.known && tutoView.etape < tutoView.total) || fuseStepGuiding() || eclipseStepGuiding()
  return teaching && !stepCardView.open && party === null && pending.length === 0
}

export function setupStepCard(): void {
  room.onMessage('stepReward', (d) => {
    const fuse = d.step === FUSE_STEP
    const eclipse = d.step === ECLIPSE_STEP
    const step = d.step as TutorialStep
    if (!fuse && !eclipse && !TUTORIAL_STEPS.includes(step)) return
    // The purse after the reward, so the counter's starting point is right when the coins leave.
    theftView.coins = Math.max(theftView.coins, Math.floor(d.balance))
    pending.push({ step: d.step, coins: Math.floor(d.coins) })
    // The fuse step owes no closing card: that one ends the steps.
    if (fuse) theftView.fusedOnce = true
    else if (eclipse) theftView.eclipseDone = true
    else paidThisSession = true
    // A card left open over a step just done would teach what is already done. A theft paid ahead of its turn leaves the cards before it alone.
    const at = TUTORIAL_STEPS.indexOf(step)
    const ahead = step === 'steal' && stealAhead(tutoView.etape)
    if (stepCardView.open && (fuse ? stepCardView.index === FUSE_CARD : eclipse ? stepCardView.index === ECLIPSE_CARD : ahead ? stepCardView.index === at : stepCardView.index <= at)) stepCardView.open = false
  })
}

/** Once a frame, from the panel: what should be on screen now. */
function decide(loading: boolean): void {
  const now = Date.now()
  if (party !== null) {
    const t = now - party.at
    if (!party.flown && t >= FLY_AT_MS) {
      party.flown = true
      const zone = zoneRenderer()
      flyCoins(party.coins, coinCount(party.coins), { x: zone.w / 2, y: zone.h / 2 }, { x: zone.w / 2, y: BAND.top + TYPE.hero / 2 }, zone)
    }
    if (t >= PARTY_MS) party = null
    return
  }
  if (!stepCardView.open && tutoView.known && tutoView.etape < tutoView.total && !shown.has(tutoView.etape) && stepUnderWay()) shown.add(tutoView.etape)
  if (stepCardView.open || busy(loading) || !theftView.walletRecu) return
  if (placingFirstBase()) { baseAwaited = true; return }
  if (baseAwaited) { baseAwaited = false; cardsNotBefore = now + AFTER_FIRST_BASE_MS }
  if (now < cardsNotBefore) return
  const next = pending.shift()
  if (next !== undefined) {
    party = { step: next.step, coins: next.coins, at: now, flown: false }
    cue('reward.wav', 0.8)
    return
  }
  if (!tutoView.known) return
  if (tutoView.etape >= tutoView.total) {
    if (paidThisSession && !shown.has(TUTORIAL_STEPS.length)) { openStepCard(TUTORIAL_STEPS.length); return }
    if (fuseStepOpen() && !shown.has(FUSE_CARD) && now >= fuseNotBefore) { openStepCard(FUSE_CARD); return }
    // Right after the super base's card, or in a later session once the step can be done now.
    const fresh = superWelcomeView.closedAt > 0 && now >= superWelcomeView.closedAt + ECLIPSE_AFTER_WELCOME_MS
    if (eclipseStepOpen() && !shown.has(ECLIPSE_CARD) && (fresh || eclipseStepTarget() !== null)) openStepCard(ECLIPSE_CARD)
    return
  }
  // The Steal step brought forward by a turret has no card, and the player's own waits until it is over (early-theft.ts).
  if (!shown.has(tutoView.etape) && !tutoView.early) openStepCard(tutoView.etape)
}

/** Six coins for the small rewards, twelve for the first box's price and more. */
function coinCount(coins: number): number {
  return coins >= 800 ? 12 : coins >= 500 ? 10 : 6
}

/** Ease out with an overshoot, the title card's own (welcome.tsx). */
function overshoot(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const k = 1.70158
  return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2)
}

/*
  The picture is 2:1 inside a frame of the welcome card's kind: 640 by 320 on a desktop, 480 by 240
  on the phone canvas, which keeps the tallest card, a step with its reward, at about 760 units of a
  desktop's height and 600 of the phone's 720.
*/
function sizes(): { small: boolean; cardW: number; pad: number; disc: number; title: number; line: number; amount: number; seg: number; pictureW: number; inset: number } {
  const small = active.h < 800
  return small
    ? { small, cardW: 640, pad: 22, disc: 104, title: 44, line: TYPE.label, amount: 40, seg: 10, pictureW: 480, inset: 7 }
    : { small, cardW: 860, pad: 30, disc: 140, title: 58, line: TYPE.body, amount: 52, seg: 12, pictureW: 640, inset: 8 }
}

const RISE = 40
const ENTER_MS = 340
const BREATH_MS = 1000

/** The card. Drawn in the modal layer, under the veil's rule like every other card (ui.tsx). */
export const StepCardPanel = (props: { hidden: boolean }) => {
  decide(props.hidden)
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { left: 0, top: 0 } }}>
      {stepCardView.open && !props.hidden && <TheCard />}
      {party !== null && !props.hidden && <Party />}
    </UiEntity>
  )
}

const TheCard = () => {
  if (stepCardView.drawnAt === 0) stepCardView.drawnAt = Date.now()
  const z = sizes()
  const inner = z.cardW - 2 * z.pad
  const total = TUTORIAL_STEPS.length
  const i = stepCardView.index
  const fuse = i === FUSE_CARD
  const eclipse = i === ECLIPSE_CARD
  const step = fuse || eclipse ? null : stepAtIndex(i)
  const card = fuse ? fuseCard() : eclipse ? ECLIPSE_TEXT : step === null ? LAST_CARD : CARDS[step]
  const icon = fuse ? 'fuse' : step === null ? 'collect' : (STEP_TEXTS.find((x) => x.id === step)?.verb ?? 'collect')
  const picture = fuse ? 'fuse' : eclipse ? ECLIPSE_STEP : step
  const pictureH = Math.round(z.pictureW / 2)
  const reward = fuse ? FUSE_STEP_REWARD : eclipse ? eclipseReward() : step === null ? 0 : STEP_REWARDS[step]
  const t = Date.now() - stepCardView.drawnAt
  const k = overshoot(t / ENTER_MS)
  const breath = t <= ENTER_MS ? 1 : 1 + 0.06 * (0.5 - 0.5 * Math.cos((2 * Math.PI * ((t - ENTER_MS) % BREATH_MS)) / BREATH_MS))
  const title = card.title.toUpperCase()
  // The title holds one line: a long one comes down a size rather than wrap.
  const titleSize = Math.min(z.title, Math.floor(z.title * inner / Math.max(1, glyphWidth(title, z.title))))
  const amount = `+${formatIncome(reward)}`
  const coin = Math.round(z.amount * 1.05)
  const amountW = coin + 12 + glyphWidth(amount, z.amount)
  const segGap = 8
  const segW = Math.floor((Math.min(inner, z.small ? 420 : 520) - segGap * (total - 1)) / total)
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center' }}
    >
      <UiEntity
        uiTransform={{
          width: z.cardW, flexDirection: 'column', alignItems: 'center', padding: z.pad,
          margin: { top: Math.round((1 - k) * RISE) }, opacity: Math.max(0, Math.min(1, k)), pointerFilter: 'block'
        }}
        uiBackground={SKIN.panel}
      >
        {/* Where the player stands among the steps: done in gold, this one in white, the rest dim. */}
        {step !== null && (
          <UiEntity uiTransform={{ width: inner, flexDirection: 'column', alignItems: 'center' }}>
            <Label value={`STEP ${i + 1} OF ${total}`} fontSize={TYPE.caption} color={C.dim}
              uiTransform={{ width: inner, height: 28 }} textAlign="middle-center" textWrap="nowrap" />
            <UiEntity uiTransform={{ height: z.seg, flexDirection: 'row', margin: { top: 6 } }}>
              {TUTORIAL_STEPS.map((s, n) => (
                <UiEntity key={`seg-${s}`}
                  uiTransform={{ width: segW, height: z.seg, margin: { right: n < total - 1 ? segGap : 0 }, borderRadius: z.seg / 2 }}
                  uiBackground={{ color: n < i ? C.money : n === i ? C.name : C.inset }} />
              ))}
            </UiEntity>
          </UiEntity>
        )}
        {picture !== null ? (
          <UiEntity
            uiTransform={{ width: z.pictureW + 2 * z.inset, height: pictureH + 2 * z.inset, margin: { top: z.small ? 12 : 18 }, padding: z.inset }}
            uiBackground={SKIN.card}
          >
            <UiEntity uiTransform={{ width: z.pictureW, height: pictureH, borderRadius: RAD.card - 4 }}
              uiBackground={{ texture: { src: pictureFile(picture) }, textureMode: 'stretch' }} />
          </UiEntity>
        ) : (
          <UiEntity
            uiTransform={{ width: z.disc, height: z.disc, margin: { top: z.small ? 14 : 22 }, justifyContent: 'center', alignItems: 'center' }}
            uiBackground={SKIN.primaryDisc}
          >
            <UiEntity uiTransform={{ width: Math.round(z.disc * 0.58), height: Math.round(z.disc * 0.58) }}
              uiBackground={{ texture: { src: `assets/ui/encre-${icon}.png` }, textureMode: 'stretch' }} />
          </UiEntity>
        )}
        <UiEntity uiTransform={{ width: inner, height: titleSize + 6, margin: { top: z.small ? 12 : 18 } }}>
          <Glyphs value={title} size={titleSize} role="name" align="center" box={inner} shadow />
        </UiEntity>
        <Label value={card.line} fontSize={z.line} color={C.dim}
          uiTransform={{ width: inner, height: z.small ? 34 : 44, margin: { top: 6 } }} textAlign="middle-center" textWrap="nowrap" />
        {reward > 0 && (
          <UiEntity uiTransform={{ width: inner, height: z.amount + 8, margin: { top: z.small ? 10 : 14 }, justifyContent: 'center', alignItems: 'center', flexDirection: 'row' }}>
            <UiEntity uiTransform={{ width: coin, height: coin, margin: { right: 12 } }}
              uiBackground={{ texture: { src: 'assets/ui/ui-coin.png' }, textureMode: 'stretch' }} />
            <UiEntity uiTransform={{ width: amountW - coin - 12, height: z.amount + 4 }}>
              <Glyphs value={amount} size={z.amount} role="money" shadow />
            </UiEntity>
          </UiEntity>
        )}
        {/* The box is the button at its fullest breath, so the card never changes height with it. */}
        <UiEntity uiTransform={{ width: 320 * 1.06, height: Math.round(TAP.height * 1.06), margin: { top: z.small ? 12 : 20 }, justifyContent: 'center', alignItems: 'center' }}>
          <Btn label={fuse || eclipse || step !== null ? 'GO' : 'PLAY'} width={320} primary scale={breath} onClick={closeStepCard} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

/*
  The success. No veil and no press: it is a moment, not a question. A check on the game's gold
  disc and the amount pop in the middle of the screen, the reward sound plays with them, and the
  coins leave from there for the counter a beat later, the return card's own flight (juice.ts).
  Effects on success alone raise felt competence where effects on every action lower it (Kao et
  al., CHI 2024), which is why the steps get this and the actions inside them do not.
*/
const Party = () => {
  if (party === null) return null
  const z = sizes()
  const t = Date.now() - party.at
  const k = overshoot(t / POP_MS)
  const fade = t < FLY_AT_MS ? 1 : Math.max(0, 1 - (t - FLY_AT_MS) / 300)
  const amount = `+${formatIncome(party.coins)}`
  const size = Math.round((z.small ? 64 : 88) * (0.6 + 0.4 * k))
  const label = 'STEP DONE!'
  const labelSize = z.small ? 30 : 40
  const w = Math.max(glyphWidth(amount, size), glyphWidth(label, labelSize)) + 40
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}
    >
      <UiEntity uiTransform={{ width: w, flexDirection: 'column', alignItems: 'center', opacity: fade, pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: w, height: labelSize + 6 }}>
          <Glyphs value={label} size={labelSize} role="name" align="center" box={w} shadow />
        </UiEntity>
        <UiEntity uiTransform={{ width: w, height: size + 8, margin: { top: 6 } }}>
          <Glyphs value={amount} size={size} role="money" align="center" box={w} shadow />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
