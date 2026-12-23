import { engine } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { room } from '../shared/messages'
import { nomDuCode, formatIncome, formatSolde, prixDeRevente } from '../shared/loot-table'
import { TYPE, C, TAP, SKIN, lisible, largeurTexte, lignesDeTexte } from './theme'
import { Glyphs, glyphWidth } from './glyphs'
import { Btn, Barre, cue } from './ui-kit'
import { strip, active, zoneRenderer, BAND } from './layout'
import { takeOfflineAnnounce, lastOfflineAnnounce, unqueue, theftView } from './theft'
import { goToBaseOf } from './travel'
import { welcomeView } from './welcome'
import { view } from './setup'
import { nextGoal, goalText, goalPct, topEarners, Goal, Earner } from './goal'
import { playCash, flyCoins, COINS_MAX } from './juice'
import { PieceDisc, pieceImage, rarityColor } from './piece'
import { awayStage } from '../shared/absence'

/*
  REVENGE, made visible, and the return told on one screen.

  The server has always let a robbed player through their thief's shield for REVENGE_MS
  (`meDoitUneRevanche`, server/theft.ts), and no screen ever said so: the robbed player read
  "STOLEN BY X" and nothing about the open door. A right the player does not know about does
  no work, and this one is the reason the design gives to come back ("they now owe you a
  visit"). The genre's answer is a log with a button: Clash of Clans keeps every raid in the
  defence log with Revenge on it for twelve hours (Supercell release notes).

  Three places carry it: the away report below, a row in the travel tab, and the action
  button, which says REVENGE instead of STEAL in front of a thief's shelf.
*/

/** The thieves this player may still rob through any shield, each with when that ends. */
export const revengeView = { list: [] as Array<{ id: string; name: string; until: number }> }

export function openRevenges(): Array<{ id: string; name: string; until: number }> {
  const now = Date.now()
  return revengeView.list.filter((r) => r.until > now)
}

export function revengeOn(ownerId: string): boolean {
  const id = ownerId.toLowerCase()
  return openRevenges().some((r) => r.id === id)
}

/** "7h", or "45m" in the last hour. */
export function revengeLeft(until: number): string {
  const s = Math.max(0, (until - Date.now()) / 1000)
  return s >= 3600 ? `${Math.floor(s / 3600)}h` : `${Math.max(1, Math.ceil(s / 60))}m`
}

export function takeRevenge(id: string): void {
  const r = openRevenges().find((x) => x.id === id)
  if (r === undefined) return
  closeAway()
  goToBaseOf(r.id, r.name)
}

/* What happened while away. `kind`: 0 theft, 1 sentry, 2 trap, 3 gift, 4 a theft that was their revenge, 5 a held piece sold, 6 the turrets' daily wear, `code` its charges (see `awayReport`). */
type AwayLine = { kind: number; name: string; id: string; code: number }
/** `drawnAt`: when the screen was first drawn, which is when its sum starts counting; 0 until then. */
export const awayView = { open: false, gain: 0, capped: false, awaySec: 0, drawnAt: 0, lines: [] as AwayLine[] }
/*
  Leaving the card sends the night's sum to the counter (client/juice.ts, "the gain travels").

  The sum counted up on the card, then CONTINUE closed it and the money arrived nowhere: the
  balance behind was simply bigger (founder, 3 Dec 2026, "pas tres juicy"). The coins leave from
  where the sum stood and land on the counter, which holds the old balance until the first one
  is there. Six coins for a short night up to twelve for a full silo, the ceiling our juice
  report gives an offline gain. Every way out goes through here, the veil and REVENGE included.
*/
let sumFromCentre = 0
function coinCount(): number {
  if (awayView.capped) return COINS_MAX
  const cap = theftView.offlineCapS
  const fill = cap > 0 ? Math.min(1, awayView.awaySec / cap) : 0
  return 6 + Math.round((COINS_MAX - 6) * fill)
}
export function closeAway(): void {
  if (!awayView.open) return
  awayView.open = false
  // A card closed before it was ever drawn showed no sum: nothing leaves from it.
  if (awayView.gain <= 0 || awayView.drawnAt === 0) return
  const zone = zoneRenderer()
  flyCoins(
    awayView.gain, coinCount(),
    { x: zone.w / 2, y: zone.h / 2 + sumFromCentre },
    { x: zone.w / 2, y: BAND.top + TYPE.hero / 2 },
    zone
  )
}

/*
  A return is a moment, not a line (V1 scope, founder, 1 Dec 2026).

  The screen used to open only for a theft, a defence or a gift. A player whose night was quiet
  got one line of text for the whole of it, gone in six seconds, and nothing said what to do next.
  Now an absence of half an hour or more always opens it: the sum counts up, what happened follows
  if anything did, and the next goal is named with how far it is. Half an hour is the gap after
  which web analytics calls a visit a new session (Google Analytics' default); under it the
  player has not come back, they have stepped out, and the line stays a line.
*/
const RETURN_SCREEN_S = 30 * 60
const COUNT_UP_MS = 1400
function openAway(): void {
  if (!awayView.open) awayView.drawnAt = 0
  awayView.open = true
}

export function setupAway(): void {
  // Tell each server, once it answers, that this client is listening (server/theft.ts,
  // `accueillir`). Not through `sendOrHold`: it keeps one intent and a tap would replace this.
  let alive = false
  engine.addSystem(() => {
    if (view.serverAlive === alive) return
    alive = view.serverAlive
    if (alive) void room.send('awayReady', {})
  })

  room.onMessage('revenges', (d) => {
    const now = Date.now()
    revengeView.list = d.ids.map((id, i) => ({ id: id.toLowerCase(), name: d.names[i] ?? '', until: now + (d.leftSec[i] ?? 0) * 1000 }))
  })

  room.onMessage('awayReport', (d) => {
    awayView.lines = d.kinds.map((kind, i) => ({ kind, name: d.names[i] ?? '', id: (d.ids[i] ?? '').toLowerCase(), code: d.codes[i] ?? -1 }))
    if (awayView.lines.length === 0) return
    // The sum may have come first, as a toast in the queue: it moves onto this screen.
    const o = lastOfflineAnnounce()
    if (o.at > 0 && Date.now() - o.at < 180_000) { awayView.gain = o.gain; awayView.capped = o.capped; awayView.awaySec = o.awaySec }
    unqueue('WELCOME BACK')
    unqueue('SILO FULL')
    openAway()
    // The siren each replayed theft used to ring, rung once for the whole report.
    if (awayView.lines.some((l) => l.kind === 0 || l.kind === 4)) { cue('alerte-vol.wav', 0.8); theftView.robbedAt = Date.now() }
  })

  // Or it comes second, while this screen is up, or alone, after an absence long enough to open
  // it: it is said here and not as a toast.
  takeOfflineAnnounce((gain, capped, awaySec) => {
    if (!awayView.open) {
      if (awaySec < RETURN_SCREEN_S) return false
      awayView.lines = []
    }
    awayView.gain = gain
    awayView.capped = capped
    awayView.awaySec = awaySec
    awayView.drawnAt = 0
    openAway()
    return true
  })
}

/** "45 min", "3 h", "4 days": how long they were away. */
function awayFor(s: number): string {
  if (s >= 48 * 3600) return `${Math.floor(s / 86400)} days`
  return s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.round(s / 3600)} h`
}

/*
  What the sum is, then how long they were away: two facts, never "that much in that long". The
  sum also carries the pot left at the last visit (server, `cashOfflineEarnings`), so a player
  gone for a minute read "+868,616 in 1 min" (seen in the Explorer, 1 Dec 2026). Under the
  screen's own threshold the duration says nothing and is left out.

  A full silo is a third thing, and the only warning this card can carry: part of the night
  earned nothing. It was written in the fact's place and in the fact's white, so the one line
  that asks for an action read like the one that asks for none. It has its own plate now, in the
  warning hue, with the picture the shop's silo row wears.
*/
function awayText(): string {
  return awayView.awaySec < RETURN_SCREEN_S ? '' : `  ·  away ${awayFor(awayView.awaySec)}`
}
/*
  What staying away longer would cost (shared/absence.ts). A rule nobody reads brings nobody back,
  and this card is where an absence is looked at. Each stage names the next one, so the line is
  always about the next absence, never a reproach about this one.
*/
function awayRule(): string {
  if (awayView.awaySec < RETURN_SCREEN_S) return ''
  const stage = awayStage(awayView.awaySec * 1000)
  if (stage === 'first-day') return 'Past a day away, thieves can rob you again every 8 h'
  if (stage === 'week') return 'Past 7 days away, your turrets switch off'
  return 'Your turrets were off past 7 days. They are back on'
}
const SILO_FULL = 'SILO FULL  ·  build another'

/** The sum on its way up, from nothing to the whole of it, fast then settling. */
function shownGain(): number {
  if (awayView.drawnAt === 0) return 0
  const t = Math.min(1, (Date.now() - awayView.drawnAt) / COUNT_UP_MS)
  return Math.round(awayView.gain * (1 - Math.pow(1 - t, 3)))
}

const W = 900
const ROWS = 3
const ROW_GAP = 10
const BUTTON_W = 300
/*
  Every block's height is a number here, because two things are computed from them: whether the
  earners' row fits the canvas, and where the sum stands, which is where the coins leave from.
*/
const PAD = 24
const TITLE_H = TYPE.title + 8 + 12
const FACT_H = 36
const WARNING_H = 8 + 44
const MORE_H = 6 + 32
const RULE_H = 8 + 30
const GOAL_H = ROW_GAP + 4 + 76
const BUTTON_H = 18 + TAP.height
const EARNERS = 3
const EARNER_GAP = 12
const EARNER_PICTURE = 84
const EARNER_H = 104
const EARNERS_H = 14 + 28 + 4 + EARNER_H
/** The air the card keeps above and below itself on the canvas. */
const CARD_MARGIN = 30
const ROW_PICTURE = 64

/** The shop's own sign for each goal, so the strip is recognised before it is read. */
const GOAL_PICTURE: Record<Goal['kind'], string> = { floor: 'ui-floor', prestige: 'ui-prestige', guard: 'ui-shield' }

/** A row's picture: the piece it is about, or the defence that answered. Nothing when the row names neither. */
function linePicture(l: AwayLine): string | null {
  if (l.kind === 1 || l.kind === 6) return 'ui-shield'
  if (l.kind === 2) return 'ui-gear-0'
  return l.code >= 0 ? pieceImage(l.code) : null
}
/** Whether a row's picture is a piece, drawn as its disc; the defences' pictures are plain icons. */
function linePiece(l: AwayLine): boolean {
  return l.kind !== 1 && l.kind !== 2 && l.kind !== 6 && l.code >= 0
}

/*
  The pictures this card would draw if it opened now, for the HUD's preheat (ui.tsx): a texture
  named for the first time while a panel is drawing arrives a beat late, and a piece's picture
  is one of ninety-eight, so only the ones this player's card needs are asked for.
*/
export function awayPictures(): string[] {
  const out = ['act-collect', 'ui-coin', 'ui-silo', ...Object.values(GOAL_PICTURE)]
  for (const e of topEarners(EARNERS)) out.push(pieceImage(e.code))
  for (const l of awayView.lines) { const pic = linePicture(l); if (pic !== null) out.push(pic) }
  return [...new Set(out)]
}

/*
  One of the pieces that earned the night: its picture, its name, and the coins a second its
  shelf label shows. The name takes two lines at most; the longest half of one ("Uncommon +3")
  measures 162 at the phone's caption size, under the 174 the tile leaves beside the picture.

  The name's box is counted with a tenth of margin and its text sits on the box's floor: seen in
  the Explorer on 3 Dec 2026, "Gold Uncommon" measured 160 for 168 and still broke in two, over
  the rate under it. A name that breaks once more than counted now rises instead.
*/
const EarnerTile = (props: { key: string; earner: Earner; width: number; first: boolean }) => {
  const textW = props.width - 4 - EARNER_PICTURE - 8 - 6
  const name = nomDuCode(props.earner.code)
  const lineH = Math.round(TYPE.caption * 1.25)
  const lines = Math.min(2, lignesDeTexte(name, TYPE.caption, textW * 0.9))
  return (
    <UiEntity
      uiTransform={{
        width: props.width, height: EARNER_H, margin: { left: props.first ? 0 : EARNER_GAP },
        flexDirection: 'row', alignItems: 'center', padding: { left: 4, right: 6 }
      }}
      uiBackground={SKIN.card}
    >
      <PieceDisc code={props.earner.code} size={EARNER_PICTURE} right={8} />
      <UiEntity uiTransform={{ width: textW, height: lines * lineH + 34, flexDirection: 'column' }}>
        <Label uiTransform={{ width: textW, height: lines * lineH }}
          value={name} fontSize={TYPE.caption} color={rarityColor(props.earner.code)}
          textAlign="bottom-left" textWrap="wrap" />
        <Label uiTransform={{ width: textW, height: 34 }}
          value={`+${formatIncome(props.earner.income)}/s`} fontSize={TYPE.label} color={C.money}
          textAlign="middle-left" textWrap="nowrap" />
      </UiEntity>
    </UiEntity>
  )
}

function lineText(l: AwayLine): string {
  if (l.kind === 1) return `Your sentry stopped ${l.name}`
  if (l.kind === 2) return `Your trap caught ${l.name}`
  if (l.kind === 3) return `${l.name} left you a ${nomDuCode(l.code)}`
  if (l.kind === 4) return `${l.name} took your ${nomDuCode(l.code)}: their revenge`
  if (l.kind === 5) return `No room for your ${nomDuCode(l.code)}: sold for ${formatIncome(prixDeRevente(l.code))}`
  if (l.kind === 6) return `Your turrets lost ${l.code} charge${l.code === 1 ? '' : 's'}, one a day each. Recharge them floor by floor`
  return `${l.name} took your ${nomDuCode(l.code)}`
}

function lineColor(l: AwayLine): Color4 {
  if (l.kind === 5) return C.money
  if (l.kind === 1 || l.kind === 2 || l.kind === 6) return Color4.fromHexString(lisible('#4dd2ff') + 'ff')
  return rarityColor(l.code)
}

export const AwayPanel = (props: { hidden: boolean }) => {
  // The title card goes first: a player who has not seen it has nothing to come back to yet.
  if (!awayView.open || welcomeView.open) return <UiEntity uiTransform={{ width: 0, height: 0 }} />
  const width = strip(W).width
  const small = active.h < 800
  // Newest first: a night's log is read for what matters most recently. Two rows on the phone's
  // 720 canvas, where the sum, three rows and the goal together ran past the screen.
  const rows = [...awayView.lines].reverse().slice(0, small ? ROWS - 1 : ROWS)
  const more = awayView.lines.length - rows.length
  const title = 'WELCOME BACK'
  // The sum starts counting when it is first SEEN: the title card holds it back above, and under
  // the loading picture (ui.tsx, `ModalLayer`) the card is drawn with its sum at nothing, waiting.
  if (!props.hidden && awayView.drawnAt === 0) {
    awayView.drawnAt = Date.now()
    if (awayView.gain > 0) playCash()
  }
  const hasSum = awayView.gain > 0
  const sum = `+${formatSolde(shownGain())}`
  // Alone on the screen the sum is the moment; above a night's log it makes room for it.
  const sumSize = rows.length === 0 ? TYPE.hero : TYPE.title
  // The box is the whole sum's, so the coins beside it stand still while the digits arrive.
  const sumBox = glyphWidth(`+${formatSolde(awayView.gain)}`, sumSize)
  const goal = nextGoal()
  const warning = hasSum && awayView.capped
  /*
    On the phone's canvas, under a log, the warning takes the fact's line as it always did
    there: the two together would put the card 52 units past what that canvas held before.
  */
  const merged = warning && small && rows.length > 0
  const fact = hasSum && !merged
  const warningText = merged ? `${SILO_FULL}${awayText()}` : SILO_FULL
  const warningW = largeurTexte(warningText, TYPE.caption) + 30 + 10 + 40
  const base = 2 * PAD + TITLE_H + (hasSum ? sumSize + 6 : 0) + (fact ? FACT_H : 0) + (warning ? WARNING_H : 0)
    + rows.length * (ROW_GAP + TAP.height) + (more > 0 ? MORE_H : 0) + (goal !== null ? GOAL_H : 0) + BUTTON_H
  // Its own line where the canvas holds it; on the phone under a full log, the end of "and N more".
  const rule = awayRule()
  const ruleLine = rule !== '' && base + RULE_H <= active.h - 2 * CARD_MARGIN
  const ruleInMore = rule !== '' && !ruleLine && more > 0
  const fixed = base + (ruleLine ? RULE_H : 0)
  /*
    The pieces that earned it are the picture of a quiet night. When something happened, the log
    takes their place on every screen: it is what cannot wait, and its rows carry their own
    pictures. Seen together in the Explorer (3 Dec 2026) the earners stood between the sum and
    "Nox took your Lava Rare", and the one row with a button was the fourth thing down.
  */
  const earners = topEarners(EARNERS)
  const showEarners = rows.length === 0 && earners.length > 0 && fixed + EARNERS_H <= active.h - 2 * CARD_MARGIN
  const height = fixed + (showEarners ? EARNERS_H : 0)
  sumFromCentre = -height / 2 + PAD + TITLE_H + (sumSize + 6) / 2
  const earnerW = (width - 2 * PAD - (EARNERS - 1) * EARNER_GAP) / EARNERS
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
    >
      <UiEntity
        uiTransform={{ width, height, flexDirection: 'column', alignItems: 'center', padding: PAD }}
        uiBackground={SKIN.panel}
      >
        {/* White: a title is a name. It was in the warning hue, like the goal below (theme.ts, five roles). */}
        <UiEntity uiTransform={{ width: glyphWidth(title, TYPE.title), height: TYPE.title + 8, margin: { bottom: 12 } }}>
          <Glyphs value={title} size={TYPE.title} role="name" />
        </UiEntity>

        {hasSum && (
          <UiEntity uiTransform={{ height: sumSize + 6, flexDirection: 'row', alignItems: 'center' }}>
            {/* The stack fills six tenths of its square: a fifth more than the digits makes it their height. */}
            <UiEntity uiTransform={{ width: Math.round(sumSize * 1.2), height: Math.round(sumSize * 1.2), margin: { right: 10 } }}
              uiBackground={{ texture: { src: 'assets/ui/act-collect.png' }, textureMode: 'stretch' }} />
            <UiEntity uiTransform={{ width: sumBox, height: sumSize + 6 }}>
              <Glyphs value={sum} size={sumSize} role="money" />
            </UiEntity>
          </UiEntity>
        )}
        {fact && (
          <Label uiTransform={{ width: '100%', height: FACT_H }}
            value={`banked by your shelves${awayText()}`}
            fontSize={TYPE.label} color={C.name} textAlign="middle-center" />
        )}
        {warning && (
          <UiEntity
            uiTransform={{ width: warningW, height: 44, margin: { top: 8 }, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}
            uiBackground={SKIN.inset}
          >
            <UiEntity uiTransform={{ width: 30, height: 30, margin: { right: 10 } }}
              uiBackground={{ texture: { src: 'assets/ui/ui-silo.png' }, textureMode: 'stretch' }} />
            <Label uiTransform={{ width: warningW - 80, height: 44 }}
              value={warningText} fontSize={TYPE.caption} color={C.bonus} textAlign="middle-left" textWrap="nowrap" />
          </UiEntity>
        )}

        {showEarners && (
          <Label uiTransform={{ width: '100%', height: 28, margin: { top: 14 } }}
            value={earners.length > 1 ? 'YOUR TOP EARNERS' : 'YOUR TOP EARNER'}
            fontSize={TYPE.caption} color={C.dim} textAlign="middle-center" />
        )}
        {showEarners && (
          <UiEntity uiTransform={{ width: '100%', height: EARNER_H, margin: { top: 4 }, flexDirection: 'row', justifyContent: 'center' }}>
            {earners.map((e, i) => (
              <EarnerTile key={`earner${i}`} earner={e} width={earnerW} first={i === 0} />
            ))}
          </UiEntity>
        )}

        {rows.map((l, i) => {
          const revenge = l.kind === 0 && l.id !== '' ? openRevenges().find((r) => r.id === l.id) : undefined
          const picture = linePicture(l)
          const textW = width - 2 * PAD - 36 - (picture !== null ? ROW_PICTURE + 12 : 0) - (revenge !== undefined ? BUTTON_W + 12 : 0)
          return (
            <UiEntity key={`away${i}`}
              uiTransform={{
                width: '100%', height: TAP.height, margin: { top: ROW_GAP },
                flexDirection: 'row', alignItems: 'center', padding: { left: 18, right: 18 }
              }}
              uiBackground={SKIN.card}
            >
              {picture !== null && linePiece(l) && <PieceDisc code={l.code} size={ROW_PICTURE} right={12} />}
              {picture !== null && !linePiece(l) && (
                <UiEntity uiTransform={{ width: ROW_PICTURE, height: ROW_PICTURE, margin: { right: 12 } }}
                  uiBackground={{ texture: { src: `assets/ui/${picture}.png` }, textureMode: 'stretch' }} />
              )}
              <Label uiTransform={{ width: textW, height: TAP.height }}
                value={lineText(l)} fontSize={TYPE.label} color={lineColor(l)}
                textAlign="middle-left" textWrap="wrap" />
              {revenge !== undefined && (
                <UiEntity uiTransform={{ width: BUTTON_W, height: TAP.height - 12, margin: { left: 12 } }}>
                  <Btn label={`REVENGE  ${revengeLeft(revenge.until)}`} width={BUTTON_W} height={TAP.height - 12}
                    skin="danger" onClick={() => takeRevenge(revenge.id)} />
                </UiEntity>
              )}
            </UiEntity>
          )
        })}
        {more > 0 && (
          <Label uiTransform={{ width: '100%', height: 32, margin: { top: 6 } }}
            value={`and ${more} more${ruleInMore ? `  ·  ${rule}` : ''}`} fontSize={TYPE.caption} color={C.dim} textAlign="middle-center" />
        )}

        {ruleLine && (
          <Label uiTransform={{ width: '100%', height: 30, margin: { top: 8 } }}
            value={rule} fontSize={TYPE.caption} color={C.dim} textAlign="middle-center" />
        )}

        {/* What to do now, so coming back starts with something (client/goal.ts). Money on its way
            to a price: the bar is gold, and the words turn gold when the price is met. */}
        {goal !== null && (
          <UiEntity
            uiTransform={{ width: '100%', height: 76, margin: { top: ROW_GAP + 4 }, flexDirection: 'row', alignItems: 'center', padding: { left: 14, right: 18 } }}
            uiBackground={SKIN.card}
          >
            <UiEntity uiTransform={{ width: 52, height: 52, margin: { right: 12 } }}
              uiBackground={{ texture: { src: `assets/ui/${GOAL_PICTURE[goal.kind]}.png` }, textureMode: 'stretch' }} />
            <UiEntity uiTransform={{ width: width - 2 * PAD - 14 - 18 - 64, height: 52, flexDirection: 'column' }}>
              <Label uiTransform={{ width: '100%', height: 36 }}
                value={`NEXT  ·  ${goalText(goal)}`} fontSize={TYPE.label}
                color={goal.ready ? C.money : C.name} textAlign="middle-left" textWrap="nowrap" />
              <Barre hauteur={10} couleur={C.money} pct={goalPct(goal)} />
            </UiEntity>
          </UiEntity>
        )}

        <UiEntity uiTransform={{ width: 340, height: TAP.height, margin: { top: 18 } }}>
          <Btn label="CONTINUE" width={340} primary onClick={closeAway} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
