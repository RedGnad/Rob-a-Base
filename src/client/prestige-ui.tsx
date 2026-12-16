import { Color4 } from '@dcl/sdk/math'
import { engine } from '@dcl/sdk/ecs'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, C, TAP, SKIN, RAD } from './theme'
import { Glyphs, glyphWidth } from './glyphs'
import { Btn, cue } from './ui-kit'
import { theftView, doPrestige, myClientAddress } from './theft'
import { PieceDisc } from './piece'
import { formatIncome, RARITIES, nomDuCode, itemOdds, prestigeKept } from '../shared/loot-table'
import { Plot, VIDE, prestigeTier, incomeMultiplier, REBIRTH_MAX, MAX_FLOORS, GEARS } from '../shared/schemas'
import { PRESTIGE_CASH_SHARE, FLOOR_PRESTIGE_GATE, PRODUCTION_PER_RARITY } from '../shared/economy'
import { room } from '../shared/messages'
import { chooseTab } from './menu'

export const prestigeView = { open: false }
export function openPrestige(): void { prestigeView.open = true }
export function closePrestige(): void { prestigeView.open = false }

/*
  PRESTIGE IN TWO MOMENTS (founder, 16 Dec 2026, on mock-ups; a player had prestiged without
  understanding what it did).

  1. BEFORE, the panel: what they GET first, large and in gold, because the multiplier is the reason
     to do it; then what goes and what stays, one row each, in this player's own numbers. The first
     version opened on the loss in a red frame, and the founder saw it as the reason not to press
     (17 Dec 2026: "on voit une grosse alerte, on peut laisser tomber pour ca alors que ca vaut le
     coup"). The loss is still said before the press, in figures: a player had prestiged without
     knowing it (NN/g, Confirmation Dialogs: state the consequence).
  2. RIGHT AFTER, a card that stays until CONTINUE is pressed: the multiplier bought, the pieces
     kept, what opened. It was a message of six seconds while everything on screen fell to zero.
  Nothing stays on the HUD: a star and the multiplier beside the coin counter were tried and taken
  out on sight (founder, 17 Dec 2026).

  Every figure comes from what the server decides with: `prestigeTier`, `prestigeKept`,
  `PRESTIGE_CASH_SHARE`. The purse RESETS to a hundredth of the price; it does not keep the change.
*/
const INNER_W = 878
const PAD = 22
const GAP = 14
const ROW_H = 82
const HERO_H = 180
const OPEN_W = 160
const KEEP = Color4.fromHexString('#8fe08fff')
/** The gain's plate: dark gold under a lit gold edge, the one framed thing on the panel. */
const GAIN_PLATE = Color4.create(0.42, 0.27, 0.04, 0.95)

/*
  Thousands, grouped by hand.

  `toLocaleString` is the obvious call and it is not one to make here: the scene runs in a
  QuickJS sandbox with no guarantee of an Intl table behind it, so the separator it returns is
  whatever that build happens to carry, which on a phone could be nothing at all. Four lines
  that cannot be wrong beat one line that might be.
*/
function thousands(n: number): string {
  const s = String(Math.round(n))
  let out = ''
  for (let i = 0; i < s.length; i++) out += (i > 0 && (s.length - i) % 3 === 0 ? ',' : '') + s[i]
  return out
}

/** What reaching this prestige opens in the shop: a floor, and the tools that ask for it. */
function opensAt(level: number): Array<{ name: string; what: string }> {
  const floor = level + FLOOR_PRESTIGE_GATE
  return [
    ...(floor <= MAX_FLOORS ? [{ name: `FLOOR ${floor}`, what: 'opens' }] : []),
    ...GEARS.filter((g) => g.prestige === level).map((g) => ({ name: g.name as string, what: 'new gear' }))
  ]
}

function myShelves(): number[] {
  const me = myClientAddress()
  for (const [, p] of engine.getEntitiesWith(Plot)) {
    if (p.ownerId.toLowerCase() === me) return p.items.filter((c) => c !== VIDE)
  }
  return []
}

/** One fact of the bill: the pieces it is about on their discs, the fact, and what explains it. */
const Row = (props: { codes: number[]; head: string; color: Color4; detail: string }) => (
  <UiEntity
    uiTransform={{ width: INNER_W, height: ROW_H, flexDirection: 'row', alignItems: 'center', padding: { left: 16, right: 16 }, margin: { bottom: GAP } }}
    uiBackground={SKIN.card}
  >
    {props.codes.map((c, i) => <PieceDisc key={`row-${i}`} code={c} size={62} right={14} />)}
    <UiEntity uiTransform={{ width: INNER_W - 32 - props.codes.length * 76, height: 66, flexDirection: 'column', justifyContent: 'center' }}>
      <Label value={props.head} fontSize={TYPE.label} color={props.color}
        uiTransform={{ width: '100%', height: 36 }} textAlign="middle-left" textWrap="nowrap" />
      <Label value={props.detail} fontSize={TYPE.caption} color={C.dim}
        uiTransform={{ width: '100%', height: 28 }} textAlign="middle-left" textWrap="nowrap" />
    </UiEntity>
  </UiEntity>
)

/** A line in the game's face that comes down a size rather than leave its box. */
const Line = (props: { value: string; size: number; role: 'money' | 'name'; box: number }) => {
  const size = Math.min(props.size, Math.floor(props.size * props.box / Math.max(1, glyphWidth(props.value, props.size))))
  return (
    <UiEntity uiTransform={{ width: props.box, height: props.size + 4 }}>
      <Glyphs value={props.value} size={size} role={props.role} align="center" box={props.box} top={Math.round((props.size - size) / 2)} />
    </UiEntity>
  )
}

/*
  The star carries the level, placed on the star's own ink rather than on its box: the ink runs
  from y 22 to y 218 of a 256 box, so its optical centre is at 0.469 of the height, and a digit's
  ink occupies 0.215 to 0.738 of its cell, so its middle is at 0.4765 of the glyph size. The
  star's waist is 0.60 of its width, which one digit at 0.55 of the star fills and two at 0.42 fit
  (owner, 4 and 5 Sep).
*/
const PrestigeStar = (props: { level: number; size: number; right?: number }) => {
  const digit = Math.round(props.size * (props.level >= 10 ? 0.42 : 0.55))
  return (
    <UiEntity uiTransform={{ width: props.size, height: props.size, margin: { right: props.right ?? 0 } }}
      uiBackground={{ texture: { src: 'assets/ui/ui-prestige.png' }, textureMode: 'stretch' }}>
      <Glyphs value={String(props.level)} size={digit} role="ink" align="center" box={props.size}
        top={Math.round(0.469 * props.size - 0.4765 * digit)} />
    </UiEntity>
  )
}

const STAR = 76
const Heading = (props: { level: number; text: string }) => (
  <UiEntity uiTransform={{ width: '100%', height: STAR, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', margin: { bottom: 8 } }}>
    <PrestigeStar level={props.level} size={STAR} right={14} />
    <UiEntity uiTransform={{ width: glyphWidth(props.text, TYPE.title), height: TYPE.title + 8 }}>
      <Glyphs value={props.text} size={TYPE.title} role="name" />
    </UiEntity>
  </UiEntity>
)

export const PrestigePanel = () => {
  if (prestigeDone.open) return <DoneCard />
  if (!prestigeView.open) return <UiEntity uiTransform={{ width: 0, height: 0 }} />
  if (theftView.prestige >= REBIRTH_MAX) return <MaxPanel />

  const tier = prestigeTier(theftView.prestige)
  const cost = theftView.nextPrestige
  const required = (RARITIES[tier.minRarity]?.name ?? '').toUpperCase()
  const enoughCoins = cost > 0 && theftView.coins >= cost
  const eaten = theftView.prestigeEats
  const ready = enoughCoins && eaten >= 0
  // The button names what is missing: a control that offers what the server will refuse is a
  // defect this project has already written down once.
  const missing = !enoughCoins ? 'NEED MORE COINS' : `NEED ${required}`
  const level = theftView.prestige + 1

  const shelves = myShelves()
  const rest = [...shelves]
  if (eaten >= 0 && rest.includes(eaten)) rest.splice(rest.indexOf(eaten), 1)
  const kept = prestigeKept(rest, theftView.spared, tier.guard, PRODUCTION_PER_RARITY)
  const lost = shelves.length - kept.length
  const purse = Math.round(cost * PRESTIGE_CASH_SHARE)

  /*
    Ready, the row is the bill in the player's own numbers. Not ready, there is no bill yet: it says
    the price and how far the player stands from it, and that the rest goes with it.
  */
  const items = lost === shelves.length
    ? (lost === 1 ? 'YOUR ONLY ITEM' : `ALL YOUR ${lost} ITEMS`)
    : `${lost} OF YOUR ${shelves.length} ITEMS`
  const bill = ready
    ? `YOU LOSE ${items} AND ${formatIncome(Math.max(0, theftView.coins - purse))} COINS`
    : `IT TAKES ${formatIncome(cost)} COINS AND 1 ${required} OR BETTER`
  const detail = ready
    ? `the ${nomDuCode(eaten)} pays the price  ·  ${formatIncome(purse)} coins stay`
    : `you have ${formatIncome(theftView.coins)} coins  ·  your coins and most items start over`

  const opens = opensAt(level)
  const multW = INNER_W - opens.length * (OPEN_W + GAP)
  const first = kept.length > 0 ? kept[0] : -1
  const why = first === theftView.spared ? `your rarest, 1 in ${thousands(itemOdds(first))}` : 'your best earner'

  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
    >
      <UiEntity uiTransform={{ width: INNER_W + 2 * PAD, flexDirection: 'column', alignItems: 'center', padding: PAD }} uiBackground={SKIN.panel}>
        <Heading level={level} text="PRESTIGE" />

        <UiEntity uiTransform={{ width: INNER_W, height: HERO_H, flexDirection: 'row', margin: { bottom: GAP } }}>
          <UiEntity
            uiTransform={{
              width: multW, height: HERO_H, flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
              borderWidth: 3, borderColor: C.money, borderRadius: RAD.card
            }}
            uiBackground={{ color: GAIN_PLATE }}
          >
            <Line value={`\u00d7${tier.multiplier}`} size={104} role="money" box={multW - 24} />
            <Line value="ON ALL YOU EARN, FOREVER" size={30} role="name" box={multW - 32} />
          </UiEntity>
          {opens.map((o) => (
            <UiEntity key={`open-${o.name}`}
              uiTransform={{ width: OPEN_W, height: HERO_H, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', margin: { left: GAP } }}
              uiBackground={SKIN.card}>
              <Line value={o.name} size={30} role="money" box={OPEN_W - 20} />
              <Label value={o.what} fontSize={TYPE.caption} color={C.name}
                uiTransform={{ width: OPEN_W - 12, height: 30, margin: { top: 8 } }} textAlign="middle-center" textWrap="nowrap" />
            </UiEntity>
          ))}
        </UiEntity>

        <Row codes={ready ? [eaten] : []} head={bill} color={ready ? C.danger : C.name} detail={detail} />
        <Row codes={kept} color={KEEP}
          head={first < 0 ? 'FLOORS, SENTRIES, BOXES AND GEAR STAY' : `${kept.map((c) => nomDuCode(c).toUpperCase()).join(' AND ')} ${kept.length > 1 ? 'STAY' : 'STAYS'}`}
          detail={first < 0 ? 'they are never touched' : `${kept.length > 1 ? '' : `${why}  ·  `}floors, sentries, boxes and gear stay too`} />

        <UiEntity uiTransform={{ width: INNER_W, height: TAP.height, flexDirection: 'row', justifyContent: 'center' }}>
          <Btn label={ready ? 'PRESTIGE' : missing} width={400} primary={ready}
            right={TAP.gap} onClick={() => { if (ready) { doPrestige(); closePrestige() } }} />
          <BackToShop />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

/*
  BACK goes back to the shop, not to the world: the shop closes the whole menu before it opens
  this panel (shop-ui.tsx), so a plain close here dropped the player on the plaza (owner, 9 Sep).
*/
const BackToShop = () => <Btn label="BACK" width={200} onClick={() => { closePrestige(); chooseTab('shop') }} />

/** The last rung reached: nothing to buy, what it gave. */
const MaxPanel = () => (
  <UiEntity
    uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
  >
    <UiEntity uiTransform={{ width: 640, flexDirection: 'column', alignItems: 'center', padding: PAD }} uiBackground={SKIN.panel}>
      <Heading level={theftView.prestige} text="MAX PRESTIGE" />
      <Line value={`\u00d7${incomeMultiplier(theftView.prestige)}`} size={88} role="money" box={596} />
      <Label value="ON ALL YOU EARN, FOREVER" fontSize={TYPE.label} color={C.name}
        uiTransform={{ width: 596, height: 40, margin: { top: 8, bottom: 20 } }} textAlign="middle-center" textWrap="nowrap" />
      <BackToShop />
    </UiEntity>
  </UiEntity>
)

/*
  RIGHT AFTER. Opened by the server's answer, so it says what was done and not what was asked: the
  pieces are the ones the server kept. Only CONTINUE closes it; the veil does not, because the
  press that prestiged is often still going when it opens.
*/
export const prestigeDone = { open: false, level: 0, multiplier: 1, kept: [] as number[] }

export function setupPrestige(): void {
  room.onMessage('rebirthDone', (d) => {
    /*
      The game's only fanfare, and the only place it may sound: prestige is the one irreversible
      decision and the one permanent multiplier, and silence while the counter falls to zero reads
      as "nothing happened". It borrows no other cue, so it keeps meaning the biggest thing.
    */
    cue('prestige.wav', 0.9)
    prestigeDone.level = d.prestige
    prestigeDone.multiplier = d.multiplier
    prestigeDone.kept = [...d.kept]
    prestigeDone.open = true
    console.log(`[CLIENT] prestige ${d.prestige}, income x${d.multiplier}`)
  })
}

const DONE_W = 640
const DoneRow = (props: { children?: ReactEcs.JSX.Element | ReactEcs.JSX.Element[]; word: string; color: Color4; value: string }) => (
  <UiEntity uiTransform={{ width: DONE_W, height: 70, flexDirection: 'row', alignItems: 'center', padding: { left: 16, right: 16 }, margin: { bottom: 10 } }} uiBackground={SKIN.card}>
    <Label value={props.word} fontSize={TYPE.caption} color={props.color}
      uiTransform={{ width: 110, height: 40 }} textAlign="middle-left" textWrap="nowrap" />
    {props.children}
    <Label value={props.value} fontSize={TYPE.caption} color={C.name}
      uiTransform={{ height: 40 }} textAlign="middle-left" textWrap="nowrap" />
  </UiEntity>
)

const DoneCard = () => {
  const opens = opensAt(prestigeDone.level)
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
    >
      <UiEntity uiTransform={{ width: DONE_W + 2 * PAD, flexDirection: 'column', alignItems: 'center', padding: PAD }} uiBackground={SKIN.panel}>
        <Heading level={prestigeDone.level} text={`PRESTIGE ${prestigeDone.level}`} />
        <Line value={`\u00d7${prestigeDone.multiplier}`} size={110} role="money" box={DONE_W} />
        <UiEntity uiTransform={{ width: DONE_W, height: 44, margin: { top: 4, bottom: 18 } }}>
          <Line value="ON EVERYTHING YOU EARN, FOREVER" size={32} role="name" box={DONE_W} />
        </UiEntity>
        {prestigeDone.kept.length > 0 && (
          <DoneRow word="KEPT" color={KEEP} value={prestigeDone.kept.map((c) => nomDuCode(c)).join('  ·  ')}>
            {prestigeDone.kept.map((c, i) => <PieceDisc key={`done-${i}`} code={c} size={54} right={12} />)}
          </DoneRow>
        )}
        {opens.length > 0 && <DoneRow word="OPENED" color={C.money} value={opens.map((o) => o.name.toLowerCase()).join('  ·  ')} />}
        <UiEntity uiTransform={{ width: DONE_W, height: TAP.height, margin: { top: 10 }, justifyContent: 'center', flexDirection: 'row' }}>
          <Btn label="CONTINUE" width={360} primary onClick={() => { prestigeDone.open = false }} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
