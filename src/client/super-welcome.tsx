import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, C, TAP, SKIN, RAD } from './theme'
import { Glyphs } from './glyphs'
import { Btn } from './ui-kit'
import { active } from './layout'
import { room } from '../shared/messages'
import { isMobile } from '@dcl/sdk/platform'
import { theftView } from './theft'

/*
  WHAT A SUPER BASE IS, IN FOUR PICTURES (founder, 23 Dec 2026: « il faut rajouter une quete
  d'onboarding et une fenetre d'onboarding pour cette nouvelle etape, quand un user a débloqué la
  super base »; mock-up approved the same day).

  The title card's own shape (welcome.tsx): a title, one line, four numbered pictures with a few
  words each, one button. Shown once to an owner, after the fold's moment and its prestige card
  are over, and once to those who owned a super base before this card existed; the server keeps
  the version seen (shared/tutorial.ts, `SUPER_WELCOME_VERSION`). The step that follows it, a
  first Eclipse, is the step card's (step-card.tsx).

  The pictures are renders of the game's own models (tools/illustrations/build-super-pictures.py),
  in two files each for the reason the title card's are: the desktop client darkens a UI texture
  and a phone does not.
*/
export const superWelcomeView = { open: false, closedAt: 0 }

export function closeSuperWelcome(): void {
  if (!superWelcomeView.open) return
  superWelcomeView.open = false
  superWelcomeView.closedAt = Date.now()
  theftView.superWelcomed = true
  void room.send('superWelcomeSeen', { seen: true })
}

const STEPS = [
  { picture: 'super-welcome-1-earn', words: 'Pieces earn \u00d712.' },
  { picture: 'super-welcome-2-floors', words: 'Floors come back.' },
  { picture: 'super-welcome-3-box', words: 'Buy Eclipse Boxes.' },
  { picture: 'super-welcome-4-fuse', words: 'Fuse 6 Secrets.' }
] as const

const pictureFile = (name: string): string => `assets/ui/${name}${isMobile() ? '' : '-desktop'}.jpg`

/** The title card's own measures (welcome.tsx, `sizes`). */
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

/**
 * `hidden`: under the loading picture. `blocked`: another card, the menu or the fold's own moment
 * holds the screen (ui.tsx knows them all); the card waits for its turn rather than cover one.
 */
export const SuperWelcomePanel = (props: { hidden: boolean; blocked: boolean }) => {
  if (!superWelcomeView.open && !props.hidden && !props.blocked && theftView.walletRecu && theftView.superBase && !theftView.superWelcomed) {
    superWelcomeView.open = true
  }
  if (!superWelcomeView.open || props.hidden) return <UiEntity uiTransform={{ width: 0, height: 0 }} />
  const z = sizes()
  const inner = z.cardW - 2 * z.pad
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', justifyContent: 'center', alignItems: 'center' }}
      onMouseDown={closeSuperWelcome}
    >
      <UiEntity
        uiTransform={{ width: z.cardW, flexDirection: 'column', alignItems: 'center', padding: z.pad }}
        uiBackground={SKIN.panel}
      >
        <UiEntity uiTransform={{ width: inner, height: TYPE.hero + 6 }}>
          <Glyphs value="SUPER BASE" size={TYPE.hero} role="money" align="center" box={inner} shadow />
        </UiEntity>
        <Label
          uiTransform={{ width: inner, height: z.small ? 30 : 40 }}
          value="Your tower folded into a super base. Here is what is new."
          fontSize={z.tagline} color={C.dim} textAlign="middle-center" textWrap="nowrap" />
        <UiEntity uiTransform={{ width: inner, height: z.panelH, margin: { top: z.small ? 8 : 14 }, flexDirection: 'row' }}>
          {STEPS.map((step, i) => (
            <UiEntity key={`super-step${i}`} uiTransform={{ width: z.panelW, height: z.panelH, margin: { right: i < STEPS.length - 1 ? z.gap : 0 } }}>
              <UiEntity
                uiTransform={{ width: z.panelW, height: z.panelH, positionType: 'absolute', position: { left: 0, top: 0 } }}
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
              {/* The order, on the picture's corner like a sticker, as on the title card. */}
              <UiEntity
                uiTransform={{
                  width: z.badge, height: z.badge, positionType: 'absolute',
                  position: { left: -Math.round(z.badge / 4), top: -Math.round(z.badge / 4) }
                }}
                uiBackground={SKIN.primaryDisc}
              >
                <Glyphs value={`${i + 1}`} size={Math.round(z.badge * 0.56)} role="ink" align="center" box={z.badge} top={Math.round(z.badge * 0.22)} />
              </UiEntity>
            </UiEntity>
          ))}
        </UiEntity>
        <UiEntity uiTransform={{ width: 340, height: TAP.height, margin: { top: z.small ? 10 : 18 }, justifyContent: 'center', alignItems: 'center' }}>
          <Btn label="GOT IT" width={340} primary onClick={closeSuperWelcome} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
