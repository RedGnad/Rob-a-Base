import { Color4 } from '@dcl/sdk/math'
import { sendOrHold } from './intent'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { engine } from '@dcl/sdk/ecs'
import { TYPE, C, TAP, SKIN, lisible, TOAST } from './theme'
import { Glyphs } from './glyphs'
import { Btn, Defilant } from './ui-kit'
import { PieceDisc } from './piece'
import { toyImage } from './toy'
import { active } from './layout'
import { Plot, FUSION_NEEDS, ECLIPSE_FUSION_NEEDS, fusionTop, fusionNeeds, VIDE, poidsDesMutations, LUCK_MULT, baseIncomeMultiplier } from '../shared/schemas'
import { RARITIES, MUTATIONS, rarityOf, mutationDe, traitsDe, itemIncome, formatIncome, expectedMutationMult } from '../shared/loot-table'
import { fusionCost } from '../shared/economy'
import { PRODUCTION_PER_RARITY } from '../shared/economy'
import { room } from '../shared/messages'
import { myClientAddress, theftView, alerter } from './theft'
import { eventView } from './events'
import { fuserView } from './fusion'
import { carryView } from './carry'

/**
 * The fuser's panel: fuse straight from your shelves.
 *
 * The machine asked for three toys and a player can carry one, so feeding it meant three
 * walks across the plaza, and the tester read the machine as unclear (27 Aug). Feeding by
 * hand stays, for whoever is already carrying something; with empty hands the drum opens
 * this panel instead, which counts what you own of each rarity, shelves plus what the
 * machine already holds for you, and fuses three of them from where they stand. The result
 * still lands in your hand, so the new toy is carried home like any other.
 */
/*
  The panel remembers WHEN it opened, because its scrolling lines start from that instant.

  A marquee phased on the wall clock is halfway through a pass whenever a player happens to
  open the panel, so the head of every line had already gone by (owner, 9 Sep). The open
  instant is the origin every `Defilant` in here is given.
*/
export const fuserPanelView = { open: false, openedAt: 0 }
export function openFuser(): void { fuserPanelView.open = true; fuserPanelView.openedAt = Date.now(); answered = fuserOffer.pieces }
export function closeFuser(): void { fuserPanelView.open = false }

/*
  The card's measures. The text column's width is stated once because the sliding line has to
  know it: a marquee needs the exact box it is read through, pass it '100%' and the overflow is
  unknown, so the travel is unknown.

  A row shows the fusion before it says it: the pieces that go in, each on its rarity's disc
  (client/piece.tsx), then the piece of the next rung. An empty disc is a piece still missing.
  The six Secrets of an Eclipse stand in two rows of three smaller discs, in the same width and
  the same height as three: the row says six at a glance and no column moves.
*/
const CARD_W = 940
const PAD = 22
const TITLE_H = 56
const CAPTION_H = 30
const ROW_MAX = 84
const CARD_MARGIN = 20
const DISC_IN = 48
const DISC_OUT = 56
const DISC_GAP = 6
const DISC_SIX = 26
const DISC_SIX_GAP = 4
const ARROW_W = 28
const PICTURES_W = FUSION_NEEDS * DISC_IN + (FUSION_NEEDS - 1) * DISC_GAP + ARROW_W + DISC_OUT
const PICTURES_GAP = 14
const BUTTON_COL = 300
const TEXT_W = CARD_W - 2 * PAD - PICTURES_W - PICTURES_GAP - BUTTON_COL
/** The strip of what the fuser holds: its discs and its line share this width, beside TAKE BACK. */
const HELD_W = 600
const HELD_GAP = 8
/** The player's toys: what the machine already holds for them first, then the shelves. */
function mine(): { hopper: number[]; shelf: number[] } {
  const me = myClientAddress()
  let shelf: number[] = []
  for (const [, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() !== me) continue
    shelf = p.items.filter((c) => c !== VIDE)
    break
  }
  return { hopper: [...fuserView.codes], shelf }
}

/**
 * Exactly what the server would take for rarity `r`: the hopper's, then the shelf's cheapest.
 * Named on the row, because a fusion that eats a Lava Rare +2 among three Rares must say so
 * before the button, not after (the prestige learned this on 27 Aug).
 */
function taken(m: { hopper: number[]; shelf: number[] }, r: number): number[] {
  const inside = m.hopper.filter((c) => rarityOf(c) === r)
  const onShelf = m.shelf.filter((c) => rarityOf(c) === r)
    .sort((x, y) => itemIncome(x, PRODUCTION_PER_RARITY) - itemIncome(y, PRODUCTION_PER_RARITY))
  return [...inside, ...onShelf].slice(0, fusionNeeds(r))
}

/**
 * A toy named for a row that already says its rarity: the mutation, or "Normal", and its
 * traits. "takes: Blood Uncommon, Gold Uncommon +1, Common" repeated the row's own word
 * three times and ran under the button (owner, 4 Sep); "Blood · Gold +1 · Normal" fits.
 *
 * An unmutated toy is NORMAL, not plain, and only in this panel (owner, 9 Sep). It sits in a
 * list where every other entry is a mutation's proper name, capitalised, and "plain" read as a
 * qualifier rather than as one of the names.
 */
const NO_MUTATION = 'Normal'
function shortName(code: number): string {
  const n = traitsDe(code)
  const mu = mutationDe(code)
  const label = mu > 0 ? (MUTATIONS[mu]?.name ?? NO_MUTATION) : NO_MUTATION
  return n > 0 ? `${label} +${n}` : label
}

/** The chance each fed mutation passes on, from the same weights the server rolls with. */
function chances(fedIn: number[]): string {
  const fed = fedIn.map(mutationDe).filter((m) => m > 0)
  if (fed.length === 0) return 'no mutation'
  const weights = poidsDesMutations(0, eventView.theme, theftView.luckSec > 0 ? LUCK_MULT : 1, fed)
  const total = weights.reduce((a, b) => a + b, 0)
  return [...new Set(fed)]
    .map((m) => `${MUTATIONS[m]?.name ?? ''} ${Math.round((weights[m] / total) * 100)}%`)
    .join(', ')
}

/** What fusing rarity `r` would cost this player now: the server's own formula, with the multiplier the server uses (a super base's twelve included). */
function priceOf(m: { hopper: number[]; shelf: number[] }, r: number): number {
  const fedIn = taken(m, r)
  const fed = fedIn.map(mutationDe).filter((mu) => mu > 0)
  const outWeights = poidsDesMutations(0, -1, theftView.luckSec > 0 ? LUCK_MULT : 1, fed)
  let incomeIn = 0
  for (const c of fedIn) incomeIn += itemIncome(c, PRODUCTION_PER_RARITY)
  return fusionCost(r, incomeIn, expectedMutationMult(outWeights), baseIncomeMultiplier(theftView.prestige, theftView.superBase))
}

/*
  What the fuser could make for this player right now, or -1: the highest rarity they own three
  of, below the top, that they can pay for.

  The machine used to wait to be found, and in the playtest nobody touched it before the founder
  named it (10 Dec 2026). It now calls the player at the moment it has something for them: the
  fuse step (step-card.tsx) until their first fusion, the porthole in the colour of what it would
  make (fusion.ts) for good. Refreshed twice a second by the machine's system.
*/
export const fuserOffer = { from: -1, pieces: '' }
/*
  Each NEW offer calls once (founder, 17 Dec 2026): the ring returns in front of the machine when it
  has something to make that the player has not looked at yet, and leaves when they open the panel.
  An offer is the pieces it would take, not the rarity: three other Rares are another occasion, the
  same three after a purse that dipped and filled again are not.
*/
let answered = ''
export function fuserInvites(): boolean { return fuserOffer.from >= 0 && fuserOffer.pieces !== answered }

export function refreshFuserOffer(): void {
  const m = mine()
  let best = -1
  for (const r of RARITIES.slice(0, fusionTop(theftView.superBase))) {
    const total = m.hopper.filter((c) => rarityOf(c) === r.id).length + m.shelf.filter((c) => rarityOf(c) === r.id).length
    if (total < fusionNeeds(r.id) || r.id <= best) continue
    if (theftView.coins < priceOf(m, r.id)) continue
    best = r.id
  }
  fuserOffer.from = best
  fuserOffer.pieces = best < 0 ? '' : [...taken(m, best)].sort((a, b) => a - b).join(',')
}

export const FusionPanel = () => {
  if (!fuserPanelView.open) return <UiEntity uiTransform={{ width: 0, height: 0 }} />
  // The panel is the empty-handed way in: a piece that lands in the hands (taken back to a full base) closes it.
  if (carryView.code >= 0) { closeFuser(); return <UiEntity uiTransform={{ width: 0, height: 0 }} /> }
  const m = mine()
  // The Secret's row, six of them for an Eclipse, is the super base owner's alone (shared/schemas.ts, `fusionTop`).
  const fusable = RARITIES.slice(0, fusionTop(theftView.superBase))
  /*
    The card is as tall as its rows, and never taller than the screen. Six rows of 84 with the
    title, the two rules and BACK come to 790, on a phone canvas of 720: the rows give way first,
    then the names under them, and the pictures stay.
  */
  const small = active.h < 800
  const backH = small ? TAP.menu : TAP.height
  const hopperH = m.hopper.length > 0 ? backH + 8 : 0
  // The pieces held are tapped: each disc is nearly as tall as the strip, a thumb's width on a phone.
  const heldDisc = backH - 8
  const fixed = 2 * PAD + TITLE_H + 2 * CAPTION_H + hopperH + 12 + backH
  const rowH = Math.min(ROW_MAX, Math.floor((active.h - 2 * CARD_MARGIN - fixed) / fusable.length))
  const names = rowH >= 70
  const buttonH = Math.min(TAP.menu, rowH - 6)
  const slots: number[] = []
  for (let i = 0; i < FUSION_NEEDS; i++) slots.push(i)
  const INPUTS_W = FUSION_NEEDS * DISC_IN + (FUSION_NEEDS - 1) * DISC_GAP
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
    >
      <UiEntity
        uiTransform={{ width: CARD_W, height: fixed + fusable.length * rowH, flexDirection: 'column', alignItems: 'center', padding: PAD }}
        uiBackground={SKIN.panel}
      >
        <UiEntity uiTransform={{ width: '100%', height: TITLE_H }}>
          <Glyphs value="FUSER" size={TYPE.title} role="name" align="center" box={CARD_W - 2 * PAD} />
        </UiEntity>
        <Label
          value={theftView.superBase
            ? `${FUSION_NEEDS} of one rarity fuse into one of the next  \u00b7  ${ECLIPSE_FUSION_NEEDS} Secrets make an Eclipse`
            : `${FUSION_NEEDS} toys of one rarity fuse into one of the next, cheapest first`}
          fontSize={TYPE.caption} color={C.dim}
          uiTransform={{ width: '100%', height: CAPTION_H }} textAlign="middle-center" textWrap="nowrap" />
        <Label
          value="a fed mutation may pass on  ·  traits are lost"
          fontSize={TYPE.caption} color={C.dim}
          uiTransform={{ width: '100%', height: CAPTION_H }} textAlign="middle-center" textWrap="nowrap" />
        {/*
          What the machine already holds for this player, and the two ways back out of it: each
          piece is its own disc with a small cross, and a tap sends that one piece home (founder,
          25 Dec 2026); TAKE BACK ALL sends them all, and says ALL since the crosses take one (his word
          too). No sentence says so: beside the button it read as
          the button's own. The panel stays open after a tap, since the next act is often another
          tap, and closes by itself when the piece lands in the hands (a full base).
        */}
        {m.hopper.length > 0 && (
          <UiEntity uiTransform={{ width: '100%', height: hopperH, flexDirection: 'row', alignItems: 'center' }}>
            <UiEntity uiTransform={{ width: HELD_W, height: backH, flexDirection: 'row', alignItems: 'center' }}>
              {m.hopper.map((code, i) => (
                <PieceDisc key={`held-${i}`} code={code} size={heldDisc} right={HELD_GAP}
                  onRemove={() => { sendOrHold(() => { void room.send('takeBackFusion', { code }) }) }} />
              ))}
            </UiEntity>
            <UiEntity uiTransform={{ width: 280, height: buttonH, justifyContent: 'flex-end' }}>
              <Btn label="TAKE BACK ALL" width={260} height={buttonH} onClick={() => { sendOrHold(() => { void room.send('takeBackFusion', { code: -1 }) }); closeFuser() }} />
            </UiEntity>
          </UiEntity>
        )}
        {fusable.map((r) => {
          const total = m.hopper.filter((c) => rarityOf(c) === r.id).length + m.shelf.filter((c) => rarityOf(c) === r.id).length
          /*
            The price is computed here, not fetched: the formula is shared, so the button
            tells the truth without a round trip and without another field in the messages.
            It needs the same three inputs the server uses, the pieces going in, the odds on
            the piece coming out, and the owner's prestige, because a price read off the
            rarity alone is wrong by the whole multiplier stack.
          */
          const fedIn = taken(m, r.id)
          const price = priceOf(m, r.id)
          const canPay = theftView.coins >= price
          const needs = fusionNeeds(r.id)
          const enough = total >= needs
          const next = r.id + 1
          return (
            <UiEntity key={r.id} uiTransform={{ width: '100%', height: rowH, flexDirection: 'row', alignItems: 'center' }}>
              {/*
                The pieces the server would take, as the shelf shows them, then what they become.
                The piece of the next rung is the plain one: its mutation is a draw, said in the
                line beside. A Secret this player has never held stays the mystery piece (toy.ts).
              */}
              <UiEntity uiTransform={{ width: PICTURES_W, height: DISC_OUT, flexDirection: 'row', alignItems: 'center', margin: { right: PICTURES_GAP } }}>
                {needs === FUSION_NEEDS ? slots.map((i) => (
                  <PieceDisc key={`in-${i}`} code={fedIn[i] ?? r.id * 100} size={DISC_IN}
                    right={i < FUSION_NEEDS - 1 ? DISC_GAP : 0} empty={fedIn[i] === undefined} />
                )) : (
                  <UiEntity uiTransform={{ width: INPUTS_W, height: DISC_OUT, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
                    {[0, 1].map((line) => (
                      <UiEntity key={`line-${line}`} uiTransform={{ height: DISC_SIX, flexDirection: 'row' }}>
                        {slots.map((i) => (
                          <PieceDisc key={`in-${line}-${i}`} code={fedIn[line * FUSION_NEEDS + i] ?? r.id * 100} size={DISC_SIX}
                            right={i < FUSION_NEEDS - 1 ? DISC_SIX_GAP : 0} empty={fedIn[line * FUSION_NEEDS + i] === undefined} />
                        ))}
                      </UiEntity>
                    ))}
                  </UiEntity>
                )}
                <Label value=">" fontSize={TYPE.body} color={C.dim}
                  uiTransform={{ width: ARROW_W, height: DISC_OUT }} textAlign="middle-center" />
                <PieceDisc code={next * 100} size={DISC_OUT} picture={toyImage(next, 0, theftView.bestRarity >= next)} />
              </UiEntity>
              {/* The text column clips: nothing it holds may ever run under the button beside it. */}
              <UiEntity uiTransform={{ width: TEXT_W, height: rowH, flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }}>
                {/* What the player has over what the fusion takes (founder, 23 Dec 2026: « il faudrai dire 1/3 commons ou
                    1/6 secrets », the bare count read as what comes out, not as what is needed). */}
                <Label value={`${total}/${needs}  ${r.name.endsWith('y') ? r.name.slice(0, -1) + 'ies' : r.name + 's'}`} fontSize={TYPE.body}
                  color={Color4.fromHexString(lisible(r.color) + 'ff')}
                  uiTransform={{ width: '100%', height: 40 }} textAlign="middle-left" textWrap="nowrap" />
                {names && (
                  <Defilant value={fedIn.length > 0 ? `${fedIn.map(shortName).join(' · ')}   ·   ${chances(fedIn)}` : 'none on your shelves'}
                    fontSize={TYPE.caption} color={C.dim} width={TEXT_W} height={30}
                    depuis={fuserPanelView.openedAt} />
                )}
              </UiEntity>
              <UiEntity uiTransform={{ width: BUTTON_COL, height: buttonH, justifyContent: 'flex-end' }}>
                <Btn id={r.name} label={!enough ? `${needs} NEEDED` : `FUSE  ${formatIncome(price)}`}
                  width={BUTTON_COL - 10} height={buttonH} primary={enough && canPay}
                  onClick={() => {
                    // A press that cannot act says why: a silent button is pressed again (owner, 4 Sep).
                    if (!enough) { alerter(`NEED ${needs} ${r.name.toUpperCase()}S  ·  you have ${total}`, '#ffd166', TOAST.result); return }
                    if (!canPay) { alerter(`NOT ENOUGH COINS  ·  ${formatIncome(Math.ceil(price - theftView.coins))} MORE`, '#ffd166', TOAST.result); return }
                    sendOrHold(() => { void room.send('fuseFromBase', { rarity: r.id }) })
                    closeFuser()
                  }} />
              </UiEntity>
            </UiEntity>
          )
        })}
        <UiEntity uiTransform={{ width: '100%', height: backH, flexDirection: 'row', justifyContent: 'center', margin: { top: 12 } }}>
          <Btn label="BACK" width={220} height={backH} onClick={closeFuser} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
