import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, C, TAP, SKIN, RAD } from './theme'
import { Glyphs } from './glyphs'
import { Btn } from './ui-kit'
import { active } from './layout'
import { room } from '../shared/messages'
import { FESTIVE } from '../shared/festive'
import { isMobile } from '@dcl/sdk/platform'

import { STRESS_BASES } from './stress'

/*
  Shown once to every player, and once more to everybody when the card itself changes: the server
  keeps the version each profile has seen (shared/tutorial.ts, `WELCOME_VERSION`) and answers
  with the first profile it sends. It used to open at every launch for everyone, then only for a
  player whose tutorial was not finished; the founder widened it on 4 Dec 2026, because those who
  had seen the old card had not seen the new one. A returning player sees it first and WELCOME
  BACK after it (away.tsx). Never on a measurement build: an instrument should not have to get
  past a door.
*/
export const welcomeView = { open: false, decided: false }
/** The card again, from the menu's question mark: nothing is saved, it was seen already. */
export function reopenWelcome(): void {
  welcomeView.open = true
}
export function closeWelcome(): void {
  welcomeView.open = false
  void room.send('welcomeSeen', { seen: true })
}
/*
  Once per player, not once per session. It used to open on every session until the
  tutorial's last step was done, so a returning tester who had played, earned and shelved
  saw the title card again (10 Sep). The genre plays its intro once; an unfinished tutorial
  resumes at its step, which the corner chip already does. The server keeps the version seen
  with the profile and sends its answer with the wallet.
*/
export function decideWelcome(welcomed: boolean): void {
  if (welcomeView.decided) return
  welcomeView.decided = true
  welcomeView.open = STRESS_BASES <= 0 && !welcomed
}

/*
  THE PROMISE IN FOUR PICTURES OF THE GAME ITSELF.

  The card said the loop in one orange sentence, then in four discs wearing the action button's
  icons. The founder refused both (3 Dec 2026): the first had no illustration, the second had
  "our icons, which mean nothing to a new player", on a card the same size as before. He is
  right about the icons: recognising them needs the minute of play the card comes before.

  So each step is a photograph of the game doing it, staged in the local preview and shot with
  the free camera (tools/illustrations): a base with its storeys, a crate on the belt under its
  price, pieces on their pedestals with the coin they made waiting over each, a thief leaving
  under a neighbour's sign with a piece over the head. What the player sees on the card is what
  the world shows a few seconds later (recognition rather than recall, Nielsen's sixth
  heuristic; the organisers' recap of 28 Aug asks for visual guidance in place of text). Two
  sets, with and without the festive dressing, so the card never shows a world the player will
  not find.

  The numbers say the order, the words did not change: they are the V1 line cut at its four
  full stops, in the title's own face, whose widths are known on every device (font-metrics.ts)
  where a system label's are not. White, because orange is this interface's warning hue.
*/
const SET = FESTIVE ? '-festive' : ''
const STEPS = [
  { picture: `welcome-1-build${SET}`, words: 'Build a base.' },
  { picture: `welcome-2-collect${SET}`, words: 'Collect loot.' },
  { picture: `welcome-3-earn${SET}`, words: 'Earn coins.' },
  { picture: `welcome-4-rob${SET}`, words: 'Rob the others.' }
] as const

/*
  Two files per picture, because the two clients do not show a UI texture the same way: the
  desktop Explorer darkens it (a file value v shows as about v^2.2, measured 3 Dec 2026 on these
  four pictures), a phone shows it as it is (a tester's capture of 10 Sep). The buttons and
  plates were drawn to stand both. A photograph of the world cannot: as shot it is right on a
  phone and far too dark on a desktop. The `-desktop` file is the same frame encoded once more,
  which the client's curve undoes (tools/illustrations/build-welcome-pictures.py).
*/
const pictureFile = (name: string): string => `assets/ui/${name}${isMobile() ? '' : '-desktop'}.jpg`

/*
  The card takes the room a title card is owed: 1400 of 1920 on a desktop, against 900 before.
  On the phone canvas (1600 by 720) it keeps the width the FUSER and PRESTIGE cards already
  hold there (940), because the client draws its own controls in the corners over scene UI.
  Every size follows from the card's width, the pictures staying upright 3:4.
*/
function sizes() {
  const small = active.h < 800
  const cardW = small ? 940 : 1400
  const pad = small ? 18 : 28
  const gap = small ? 10 : 16
  const inset = small ? 7 : 8
  const panelW = Math.floor((cardW - 2 * pad - (STEPS.length - 1) * gap) / STEPS.length)
  const pictureW = panelW - 2 * inset
  const pictureH = Math.round((pictureW * 4) / 3)
  const captionH = small ? 44 : 56
  return {
    small, cardW, pad, gap, inset, panelW, pictureW, pictureH, captionH,
    panelH: inset + pictureH + captionH,
    words: small ? TYPE.label : TYPE.body,
    badge: small ? 40 : 52,
    tagline: small ? TYPE.caption : TYPE.label
  }
}

/*
  The entrance: each picture rises into its place in turn and settles with a small overshoot,
  its number lands on it a moment later, then the button breathes. That is all, on purpose. A
  title card is not a success, and an effect on everything lowers what a player feels they did
  (Kao et al., CHI 2024); the overshoot is the cheapest juice there is (Jonasson and Purho,
  "Juice it or lose it", 2012), and the breath is the one the goals' CLAIM button already has
  (quests-ui.tsx), so a waiting control moves the same way everywhere.
*/
const FIRST_PANEL_MS = 160
const PANEL_EVERY_MS = 130
const PANEL_LANDS_MS = 320
const BADGE_AFTER_MS = 180
const BADGE_LANDS_MS = 220
const RISE = 46
const BREATH_MS = 1000
let drawnAt = 0

/** Ease out with an overshoot: 0 before the start, past 1 on the way, 1 once landed. */
function overshoot(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const k = 1.70158
  return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2)
}

function panelLanding(i: number): number {
  if (drawnAt === 0) return 1
  return overshoot((Date.now() - drawnAt - FIRST_PANEL_MS - i * PANEL_EVERY_MS) / PANEL_LANDS_MS)
}

function badgeLanding(i: number): number {
  if (drawnAt === 0) return 1
  return overshoot((Date.now() - drawnAt - FIRST_PANEL_MS - i * PANEL_EVERY_MS - BADGE_AFTER_MS) / BADGE_LANDS_MS)
}

function startScale(): number {
  if (drawnAt === 0) return 1
  const t = Date.now() - drawnAt - FIRST_PANEL_MS - (STEPS.length - 1) * PANEL_EVERY_MS - PANEL_LANDS_MS
  return t <= 0 ? 1 : 1 + 0.06 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t % BREATH_MS)) / BREATH_MS))
}

export const WelcomePanel = (props: { hidden: boolean }) => {
  if (!welcomeView.open) { drawnAt = 0; return <UiEntity uiTransform={{ width: 0, height: 0 }} /> }
  // The entrance starts when the card is first SEEN. Under the loading picture (ui.tsx,
  // `ModalLayer`) the clock stays at zero, which draws every picture landed: the card at rest,
  // and its four pictures already asked of the client before the loading picture goes.
  if (props.hidden) drawnAt = 0
  else if (drawnAt === 0) drawnAt = Date.now()
  const z = sizes()
  const inner = z.cardW - 2 * z.pad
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
          width: z.cardW, flexDirection: 'column', alignItems: 'center', padding: z.pad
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
        <UiEntity uiTransform={{ width: inner, height: TYPE.hero + 6 }}>
          <Glyphs value="ROB A BASE" size={TYPE.hero} role="money" align="center" box={inner} shadow />
        </UiEntity>
        {/* Thirteen characters shorter than the first one, so it holds one line on the phone's
            wider font. Above the pictures: the name, the hook, then how it goes. */}
        <Label
          uiTransform={{ width: inner, height: z.small ? 30 : 40 }}
          value="Your loot earns on show, and on show anyone can take it."
          fontSize={z.tagline} color={C.dim} textAlign="middle-center" textWrap="nowrap" />
        <UiEntity uiTransform={{ width: inner, height: z.panelH, margin: { top: z.small ? 8 : 14 }, flexDirection: 'row' }}>
          {STEPS.map((step, i) => {
            const k = panelLanding(i)
            const b = badgeLanding(i)
            const disc = Math.round(z.badge * b)
            return (
              <UiEntity key={`step${i}`} uiTransform={{ width: z.panelW, height: z.panelH, margin: { right: i < STEPS.length - 1 ? z.gap : 0 } }}>
                {/* Always there, unseen before its turn: a panel created at its turn arrived a frame or two late. */}
                <UiEntity
                  uiTransform={{
                    width: z.panelW, height: z.panelH, positionType: 'absolute',
                    position: { left: 0, top: Math.round((1 - k) * RISE) }, opacity: Math.max(0, Math.min(1, k))
                  }}
                  uiBackground={SKIN.card}
                >
                  <UiEntity
                    uiTransform={{
                      width: z.pictureW, height: z.pictureH, positionType: 'absolute',
                      position: { left: z.inset, top: z.inset }, borderRadius: RAD.card - 4
                    }}
                    uiBackground={{ texture: { src: pictureFile(step.picture) }, textureMode: 'stretch' }} />
                  <UiEntity uiTransform={{ width: z.panelW, height: z.captionH, positionType: 'absolute', position: { left: 0, top: z.inset + z.pictureH } }}>
                    <Glyphs value={step.words} size={z.words} role="name" align="center" box={z.panelW} top={Math.round((z.captionH - z.words) / 2)} />
                  </UiEntity>
                </UiEntity>
                {/* The order, on the picture's corner like a sticker: it lands a moment after its picture. */}
                <UiEntity
                  uiTransform={{
                    width: disc, height: disc, positionType: 'absolute',
                    position: { left: -Math.round(z.badge / 4) + (z.badge - disc) / 2, top: -Math.round(z.badge / 4) + (z.badge - disc) / 2 }
                  }}
                  uiBackground={SKIN.primaryDisc}
                >
                  {disc > 8 && <Glyphs value={`${i + 1}`} size={Math.round(disc * 0.56)} role="ink" align="center" box={disc} top={Math.round(disc * 0.22)} />}
                </UiEntity>
              </UiEntity>
            )
          })}
        </UiEntity>
        {/* The box is the button at its fullest breath, so the card never changes height with it. */}
        <UiEntity uiTransform={{ width: 340 * 1.06, height: Math.round(TAP.height * 1.06), margin: { top: z.small ? 10 : 18 }, justifyContent: 'center', alignItems: 'center' }}>
          <Btn label="START" width={340} primary scale={scale} onClick={closeWelcome} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
