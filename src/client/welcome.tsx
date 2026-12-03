import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, C, TAP, SKIN } from './theme'
import { Glyphs } from './glyphs'
import { Btn } from './ui-kit'
import { strip } from './layout'
import { ico } from './icones'
import { room } from '../shared/messages'

import { STRESS_BASES } from './stress'

/*
  Shown once, to a player whose tutorial is not finished, and to nobody else. It used to open
  at every launch for everyone; the sponsor's own line on mobile onboarding is "forcing
  everyone to onboarding creates frustration" (Friendzone workshop 3, Mobile UX, 19 Aug), and
  a returning player already gets WELCOME BACK. Decided on the first profile the server sends.
  Never on a measurement build: an instrument should not have to get past a door.
*/
export const welcomeView = { open: false, decided: false }
export function closeWelcome(): void {
  welcomeView.open = false
  void room.send('welcomeSeen', { seen: true })
}
/*
  Once per player, not once per session. It used to open on every session until the
  tutorial's last step was done, so a returning tester who had played, earned and shelved
  saw the title card again (10 Sep). The genre plays its intro once; an unfinished tutorial
  resumes at its step, which the corner chip already does. The server keeps the flag with the
  profile and sends it with the wallet; a profile from before the flag sees the card once.
*/
export function decideWelcome(tutoEtape: number, tutoTotal: number, welcomed: boolean): void {
  if (welcomeView.decided) return
  welcomeView.decided = true
  welcomeView.open = STRESS_BASES <= 0 && !welcomed && tutoEtape <= tutoTotal
}

/*
  THE PROMISE IN FOUR PICTURES, and they are the ones the action button will wear.

  The card said the loop in one orange sentence. Two faults in that, both the founder's (3 Dec
  2026: no illustration, a layout that reads as chance). The sentence asked a newcomer to read
  and remember four verbs; the four discs show them, and each is the very picture the yellow
  button carries in the first minute, so the button is recognised when it comes rather than
  learnt then (recognition rather than recall, Nielsen's sixth heuristic; the organisers' recap
  of 28 Aug asks for visual guidance in place of text). And orange is this interface's warning
  hue (theme.ts): a promise is not a warning, so the words are white.

  The words did not change, they are the V1 line cut at its four full stops.
*/
const STEPS = [
  { icon: ico('build'), words: 'Build a base.' },
  { icon: ico('crate'), words: 'Collect loot.' },
  { icon: ico('collect'), words: 'Earn coins.' },
  { icon: ico('steal'), words: 'Rob the others.' }
] as const
const DISC = 116
/** The picture's share of its disc, the action button's own (ui-kit.tsx, `Pouce`). */
const ICON_SHARE = 0.62

/*
  The entrance: each disc lands in turn with a small overshoot, then the button breathes. That
  is all, on purpose. A title card is not a success, and an effect on everything lowers what a
  player feels they did (Kao et al., CHI 2024); the overshoot is the cheapest juice there is
  (Jonasson and Purho, "Juice it or lose it", 2012), and the breath is the one the goals' CLAIM
  button already has (quests-ui.tsx), so a waiting control moves the same way everywhere.
*/
const FIRST_DISC_MS = 160
const DISC_EVERY_MS = 110
const DISC_LANDS_MS = 280
const BREATH_MS = 1000
let drawnAt = 0

/** 0 before the disc starts, past 1 at the overshoot, 1 once landed. */
function landing(i: number): number {
  if (drawnAt === 0) return 1
  const t = (Date.now() - drawnAt - FIRST_DISC_MS - i * DISC_EVERY_MS) / DISC_LANDS_MS
  if (t <= 0) return 0
  if (t >= 1) return 1
  const k = 1.70158
  return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2)
}

function startScale(): number {
  if (drawnAt === 0) return 1
  const t = Date.now() - drawnAt - FIRST_DISC_MS - (STEPS.length - 1) * DISC_EVERY_MS - DISC_LANDS_MS
  return t <= 0 ? 1 : 1 + 0.06 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t % BREATH_MS)) / BREATH_MS))
}

export const WelcomePanel = (props: { hidden: boolean }) => {
  if (!welcomeView.open) { drawnAt = 0; return <UiEntity uiTransform={{ width: 0, height: 0 }} /> }
  // The entrance starts when the card is first SEEN. Under the loading picture (ui.tsx,
  // `ModalLayer`) the clock stays at zero, which draws every disc landed: the card at rest.
  if (props.hidden) drawnAt = 0
  else if (drawnAt === 0) drawnAt = Date.now()
  const width = strip(900).width
  const column = (width - 48) / STEPS.length
  const scale = startScale()
  /*
    A VEIL AND A CARD, the way every other modal here is built. Second reversal, recorded.

    The first version was a card on a black wash. On a phone the renderer insets the canvas
    by the device's safe margins, so the wash stopped short of the edges and read as a second
    dark rectangle around the card (tester, 7 Sep). The answer then was to paint the panel
    skin over the whole canvas with no veil, so there would be one rectangle instead of two.

    That traded one artefact for a worse one, and it took three testers' screenshots to see it
    (9 Sep). The canvas is inset either way, so the full panel ALSO stops short of the edges;
    and the client draws its own avatar, chat, joystick and emote controls in the corners, OVER
    scene UI by design, so those icons sat on top of our "panel" and it read as broken. The
    fusion and prestige panels never drew that complaint because their veil dims the world and
    the client's icons land on the dimmed world, not on the card. Same shape here.

    The inset frame itself is a renderer property, not a panel one: a veil that must reach the
    physical edges needs its own renderer declared with `screenInset: 'none'`. That is the
    next step, for every modal at once, once it can be looked at on a phone.
  */
  return (
    <UiEntity
      uiTransform={{
        width: '100%', height: '100%', positionType: 'absolute',
        justifyContent: 'center', alignItems: 'center'
      }}
      onMouseDown={closeWelcome}
    >
      <UiEntity
        uiTransform={{
          width, flexDirection: 'column', alignItems: 'center', padding: 24
        }}
        uiBackground={SKIN.panel}
      >
        {/*
          A title card, not a lecture.

          This held five numbered lines teaching the loop, and the organisers' own recap
          (Show & Tell, 28 Aug) names that pattern the thing to replace: visual guidance
          instead of text-heavy tutorials. The teaching moved into the world, where each
          lesson now fires at the moment it applies: the step chip says why, the gold beacon
          says where, the central button says what to press, and the red dot pays the first
          visit to the menu. What the world cannot say is the only thing left here: the name
          of the game and the shape of the goal, read in the time a splash screen takes. It
          costs one tap, which is what the genre's own splashes cost.
        */}
        <UiEntity uiTransform={{ width: '100%', height: TYPE.hero + 6, justifyContent: 'center' }}>
          <Glyphs value="ROB A BASE" size={TYPE.hero} role="money" align="center" box={width - 48} />
        </UiEntity>
        <UiEntity uiTransform={{ width: '100%', height: DISC + 8 + 36, margin: { top: 14 }, flexDirection: 'row' }}>
          {STEPS.map((step, i) => {
            const k = landing(i)
            const d = Math.round(DISC * k)
            const picture = Math.round(d * ICON_SHARE)
            return (
              <UiEntity key={`step${i}`} uiTransform={{ width: column, height: DISC + 8 + 36, flexDirection: 'column', alignItems: 'center' }}>
                {/* Always there, at no size before its turn: a disc created at its turn arrived a frame or two late. */}
                <UiEntity uiTransform={{ width: DISC, height: DISC, justifyContent: 'center', alignItems: 'center' }}>
                  <UiEntity
                    uiTransform={{ width: d, height: d, positionType: 'absolute', position: { left: (DISC - d) / 2, top: (DISC - d) / 2 }, justifyContent: 'center', alignItems: 'center' }}
                    uiBackground={SKIN.primaryDisc}
                  >
                    <UiEntity
                      uiTransform={{ width: picture, height: picture }}
                      uiBackground={{ texture: { src: `assets/ui/${step.icon}.png` }, textureMode: 'stretch' }} />
                  </UiEntity>
                </UiEntity>
                <UiEntity uiTransform={{ width: column, height: 36, margin: { top: 8 }, opacity: Math.min(1, k) }}>
                  <Label uiTransform={{ width: column, height: 36 }}
                    value={step.words} fontSize={TYPE.label} color={C.name} textAlign="middle-center" textWrap="nowrap" />
                </UiEntity>
                {/* The loop reads left to right: a quiet mark between two steps, in with the step it leads to. */}
                {i > 0 && (
                  <UiEntity uiTransform={{ width: 30, height: DISC, positionType: 'absolute', position: { left: -15, top: 0 }, opacity: Math.min(1, k) }}>
                    <Label uiTransform={{ width: 30, height: DISC }}
                      value=">" fontSize={TYPE.body} color={C.dim} textAlign="middle-center" />
                  </UiEntity>
                )}
              </UiEntity>
            )
          })}
        </UiEntity>
        {/* Shorter by thirteen characters, so it holds one line on the phone's wider font
            instead of leaving "it." alone on a second one; and a box for two lines anyway. */}
        <Label
          uiTransform={{ width: '100%', height: 56, margin: { top: 10 } }}
          value="Your loot earns on show, and on show anyone can take it."
          fontSize={TYPE.caption} color={C.dim} textAlign="middle-center" textWrap="wrap" />
        {/* The box is the button at its fullest breath, so the card never changes height with it. */}
        <UiEntity uiTransform={{ width: 340 * 1.06, height: Math.round(TAP.height * 1.06), margin: { top: 10 }, justifyContent: 'center', alignItems: 'center' }}>
          <Btn label="START" width={340} primary scale={scale} onClick={closeWelcome} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
