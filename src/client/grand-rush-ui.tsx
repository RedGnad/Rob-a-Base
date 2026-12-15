import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { GRAND_PRIZE_FLOOR, GRAND_PRIZE_MANA } from '../shared/grand-rush'
import { GRAND_RUSH_UTC_HOUR } from '../shared/schemas'
import { TYPE, C, SKIN, RAD } from './theme'
import { tic } from './ui-kit'
import { active } from './layout'
import { resultsView, closeResults } from './grand-rush'

/*
  The end of the Grand Rush, for everybody present (design/grand-rush-prize.md, "End": names).

  The genre shows who won to those who did not: it is tomorrow's reason to come. Three rows in the
  board's own gold, silver and bronze, a name, a count and a sum each, and under them the one line
  that is about this player: what they won, their place, or what was missing. A tap closes it; so
  does its clock.

  It says what was won, never when it is paid: the founder pays by hand after reading the report,
  and the public rule on the event page is where that is told.
*/
const W = 760
const ROW_H = 52
const MEDAL = ['#ffd447', '#c9d1dc', '#cd7f32']
const NAME_MAX = 16

function ownLine(): { text: string; color: Color4 } {
  const d = resultsView.data
  if (d === null) return { text: '', color: C.dim }
  const count = `${d.bases} ${d.bases === 1 ? 'BASE' : 'BASES'}`
  const tomorrow = `${String(GRAND_RUSH_UTC_HOUR).padStart(2, '0')}:00 UTC`
  if (d.mana > 0) return { text: `YOU WON ${d.mana} MANA  ·  ${count}`, color: C.money }
  if (d.guest) return { text: d.bases > 0 ? `YOU ROBBED ${count}  ·  SIGN IN TO WIN` : 'SIGN IN TO WIN NEXT TIME', color: C.bonus }
  if (!d.canWin) return { text: `YOU ROBBED ${count}  ·  THE OWNER TAKES NO PRIZE`, color: C.dim }
  if (d.rank > 0 && d.rank <= GRAND_PRIZE_MANA.length) return { text: `YOU: #${d.rank}  ·  ${count}  ·  ${GRAND_PRIZE_FLOOR} BASES NEEDED TO BE PAID`, color: C.bonus }
  if (d.rank > 0) return { text: `YOU: #${d.rank}  ·  ${count}`, color: C.name }
  return { text: `ROB DIFFERENT BASES TOMORROW AT ${tomorrow}`, color: C.dim }
}

export function GrandResults(): ReactEcs.JSX.Element | null {
  const d = resultsView.data
  if (!resultsView.open || d === null) return null
  const rows = d.winners
  const own = ownLine()
  const h = 76 + Math.max(1, rows.length) * ROW_H + 64
  return (
    <UiEntity
      uiTransform={{
        width: W, height: h, positionType: 'absolute',
        position: { left: Math.round(active.w / 2 - W / 2), top: Math.round(active.h * 0.22) },
        padding: { left: 28, right: 28, top: 14, bottom: 14 }, flexDirection: 'column', alignItems: 'center',
        borderRadius: RAD.card, pointerFilter: 'block'
      }}
      uiBackground={SKIN.panel}
      onMouseDown={() => { tic(); closeResults() }}
    >
      <Label value="GRAND RUSH RESULTS" fontSize={TYPE.body} color={C.money}
        uiTransform={{ width: '100%', height: 62 }} textAlign="middle-center" textWrap="nowrap" />
      {rows.length === 0 && (
        <Label value={`NOBODY REACHED ${GRAND_PRIZE_FLOOR} BASES  ·  NO PRIZE TODAY`} fontSize={TYPE.label} color={C.name}
          uiTransform={{ width: '100%', height: ROW_H }} textAlign="middle-center" textWrap="nowrap" />
      )}
      {rows.map((w, i) => {
        const place = GRAND_PRIZE_MANA.indexOf(w.mana)
        const tint = Color4.fromHexString((MEDAL[place] ?? MEDAL[2]) + 'ff')
        const name = w.name.length > NAME_MAX ? w.name.slice(0, NAME_MAX - 1) + '…' : w.name
        return (
          <UiEntity key={`grand-result-${i}`} uiTransform={{ width: '100%', height: ROW_H, flexDirection: 'row', alignItems: 'center' }}>
            <Label value={`${place + 1}.`} fontSize={TYPE.label} color={tint}
              uiTransform={{ width: 54, height: ROW_H }} textAlign="middle-left" textWrap="nowrap" />
            <Label value={name} fontSize={TYPE.label} color={C.name}
              uiTransform={{ width: W - 56 - 54 - 150 - 170, height: ROW_H }} textAlign="middle-left" textWrap="nowrap" />
            <Label value={`${w.bases} BASES`} fontSize={TYPE.label} color={C.dim}
              uiTransform={{ width: 150, height: ROW_H }} textAlign="middle-right" textWrap="nowrap" />
            <Label value={`${w.mana} MANA`} fontSize={TYPE.label} color={tint}
              uiTransform={{ width: 170, height: ROW_H }} textAlign="middle-right" textWrap="nowrap" />
          </UiEntity>
        )
      })}
      <Label value={own.text} fontSize={TYPE.caption} color={own.color}
        uiTransform={{ width: '100%', height: 50 }} textAlign="middle-center" textWrap="nowrap" />
    </UiEntity>
  )
}
