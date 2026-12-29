import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { room } from '../shared/messages'
import { isOwner } from '../shared/owner'
import { formatIncome } from '../shared/loot-table'
import { TYPE, C, TAP, SKIN, TOAST } from './theme'
import { Glyphs, glyphWidth } from './glyphs'
import { Btn } from './ui-kit'
import { active } from './layout'
import { theftView, myClientAddress, alerter } from './theft'
import { tutoView } from './tutorial'
import { letEarlyTheftGo } from './early-theft'
import { welcomeView } from './welcome'
import { resetStepCards } from './step-card'
import { loadingView } from './loading'
import { arriveAgain } from './travel'
import { myBase } from './goal'
import { closeMenu } from './menu'

/*
  RESTART FROM ZERO, for the founder's account alone (shared/owner.ts; the server's side is
  server/restart.ts).

  The founder wants to play the onboarding again as a newcomer, and asked that a destructive act
  not be put just anywhere (11 Dec 2026). A first version reserved a row at the foot of the menu,
  which took fifty units from every tab and pushed the login streak under the edge of GOALS
  (founder: "c'est du mauvais travail"). The row now ends the TRAVEL tab, whose four destinations
  leave room below them, so no tab loses any height. It opens this card, which names what goes
  with the player's own figures, the safe answer highlighted. A confirmation protects only when
  it is rare and specific about what it destroys (Nielsen Norman Group, "Confirmation Dialogs Can
  Prevent User Errors").
*/
export const restartView = { open: false, waiting: false }

/** The row is drawn for the owner's account only; the server checks again whoever asks. */
export function canRestart(): boolean {
  const me = myClientAddress()
  return me !== '' && isOwner(me)
}
export function openRestart(): void { if (canRestart()) restartView.open = true }
export function closeRestart(): void { restartView.open = false }

function confirmRestart(): void {
  if (restartView.waiting) return
  restartView.waiting = true
  restartView.open = false
  closeMenu()
  void room.send('restartAccount', { confirm: true })
}

/*
  The client forgets the account too, and arrives again the way it did the first time: the
  loading picture up, the wallet awaited, the player set down on a free square (travel.ts), then
  the welcome card and step 1 of 7, all from the server's next words. Everything below is what
  this client keeps for a whole session and would otherwise carry over from the erased account.
*/
function startOver(): void {
  theftView.walletRecu = false
  theftView.basePosee = false
  theftView.fusedOnce = false
  theftView.coins = 0
  tutoView.known = false
  tutoView.etape = 0
  tutoView.since = Date.now()
  tutoView.stole = false
  letEarlyTheftGo()
  welcomeView.open = false
  welcomeView.decided = false
  resetStepCards()
  loadingView.placed = false
  loadingView.since = Date.now()
  arriveAgain()
}

export function setupRestart(): void {
  room.onMessage('accountRestarted', (d) => {
    restartView.waiting = false
    if (d.ok) { startOver(); return }
    alerter(d.reason, '#ff6b6b', TOAST.warning, true)
  })
}

/** The row at the end of the TRAVEL tab (travel-ui.tsx): small, grey, under the destinations. */
export const RESTART_ROW_H = 40
const RESTART_ROW_W = 320
export const RestartRow = (props: { onOpen: () => void }) => (
  <UiEntity
    uiTransform={{ width: RESTART_ROW_W, height: RESTART_ROW_H, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
    uiBackground={SKIN.inset}
    onMouseDown={() => { props.onOpen(); openRestart() }}
  >
    <Label value="RESTART FROM ZERO" fontSize={TYPE.caption} color={C.dim}
      uiTransform={{ width: RESTART_ROW_W, height: RESTART_ROW_H }} textAlign="middle-center" textWrap="nowrap" />
  </UiEntity>
)

/** What the card says goes, from what this client already shows: the purse, the base, the progress. */
function losses(): { coins: string; base: string; progress: string } {
  const b = myBase()
  const pieces = b === null ? 0 : b.pieces
  const base = b === null ? 'no base standing'
    : `your base, ${b.floors} ${b.floors === 1 ? 'floor' : 'floors'}  ·  ${pieces} ${pieces === 1 ? 'piece' : 'pieces'} on it`
  const prestige = theftView.prestige > 0 ? `  ·  prestige ${theftView.prestige}` : ''
  return {
    coins: `${formatIncome(theftView.coins)} coins  ·  every box and every piece you own`,
    base,
    progress: `the steps, the goals, the fuser, the festive mission${prestige}`
  }
}

const LABEL_W = 90
const ROW_H = 30

export const RestartPanel = () => {
  if (!restartView.open) return null
  const small = active.h < 800
  const cardW = small ? 700 : 900
  const pad = small ? 22 : 30
  const inner = cardW - 2 * pad
  const title = 'RESTART FROM ZERO'
  const titleSize = Math.min(TYPE.title, Math.floor(TYPE.title * inner / Math.max(1, glyphWidth(title, TYPE.title))))
  const l = losses()
  const row = (text: string) => (
    <UiEntity uiTransform={{ width: inner, height: ROW_H, flexDirection: 'row', alignItems: 'center' }}>
      <Label value="LOSE" fontSize={TYPE.caption} color={C.danger}
        uiTransform={{ width: LABEL_W, height: ROW_H }} textAlign="middle-left" />
      <Label value={text} fontSize={TYPE.caption} color={C.name}
        uiTransform={{ width: inner - LABEL_W, height: ROW_H }} textAlign="middle-left" textWrap="nowrap" />
    </UiEntity>
  )
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center' }}
    >
      <UiEntity
        uiTransform={{ width: cardW, flexDirection: 'column', alignItems: 'center', padding: pad, pointerFilter: 'block' }}
        uiBackground={SKIN.panel}
      >
        <UiEntity uiTransform={{ width: inner, height: titleSize + 6 }}>
          <Glyphs value={title} size={titleSize} role="name" align="center" box={inner} shadow />
        </UiEntity>
        <Label value="Your account starts again as a brand-new player." fontSize={TYPE.label} color={C.dim}
          uiTransform={{ width: inner, height: 40, margin: { top: 6, bottom: small ? 10 : 14 } }} textAlign="middle-center" textWrap="nowrap" />
        {row(l.coins)}
        {row(l.base)}
        {row(l.progress)}
        <Label value="THIS CANNOT BE UNDONE" fontSize={TYPE.label} color={C.danger}
          uiTransform={{ width: inner, height: 40, margin: { top: small ? 10 : 14 } }} textAlign="middle-center" textWrap="nowrap" />
        <UiEntity uiTransform={{ width: inner, height: TAP.height, flexDirection: 'row', justifyContent: 'center', margin: { top: small ? 12 : 18 } }}>
          <Btn label="CANCEL" width={280} primary right={TAP.gap} onClick={closeRestart} />
          <Btn label="ERASE EVERYTHING" width={360} skin="danger" onClick={confirmRestart} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
