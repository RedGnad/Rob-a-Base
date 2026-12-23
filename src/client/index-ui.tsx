import { Color4 } from '@dcl/sdk/math'
import { sendOrHold } from './intent'
import { strip, MENU_W, MENU_PAD } from './layout'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { TYPE, lisible, largeurTexte } from './theme'
import { RARITIES, MUTATIONS, encoder, itemColor, progresDuSkin, skinDebloque, skinNeeds } from '../shared/loot-table'
import { theftView } from './theft'
import { skinProgressLabel } from '../shared/skin-progress'
import { room } from '../shared/messages'
import { tic } from './ui-kit'
import { noterServi } from './clics'

export const indexView = { open: false, vus: [] as number[], skin: 0 }

export function basculerIndex(): void { indexView.open = !indexView.open }

/*
  THE SKINS TAB (founder, 23 Dec 2026). It was INDEX, the reference's word for its collection, which
  told a tester nothing about where to change his base's look. The skins now come first, under the
  rule in one readable line, each named and saying what it does: ON, TAP TO WEAR, or how far it is.
  The collection grid follows, still whole on screen with nothing to scroll (owner, 6 Sep), and its
  coloured dots tie each column to the skin above it. The reasons: shared/skin-progress.ts.
*/

// The grid: 26 units a cell, from 30, so the whole tab fits the window's body (474) (owner, 6 Sep).
const CASE = 26
const GAP = 3
/*
  The box is the sum of what goes in it, not a guess with a round number added.

  It was `MUTATIONS.length * (CASE + GAP) + 130` wide, where the 130 was meant to cover the
  rarity label at the start of each row. That label is 184, and the padding another 24, so
  every row ran seventy-eight pixels past its own container. The height was short by
  twenty-six for the same reason. Both are now added up from the pieces, so a new rarity or
  a new mutation resizes the panel instead of overflowing it.
*/
const LABEL_W = 184
const TITRE_H = 40
const REGLE_H = 30
const DOTS_H = 20
/**
 * A skin chip is a thumb target: 72 units high is 6.8 mm on the reference handset (0.095 mm a
 * unit), at the floor the platform guidelines set. Thirteen go on two rows, seven and six, as wide
 * as the window lets them be up to 116, which is what a name like Radioactive needs.
 */
const PUCE_H = 72
const PUCE_GAP = 8
const PUCE_MAX = 116
const PAR_RANG = 7
const SKINS_H = 2 * (PUCE_H + PUCE_GAP)
const AIR = 6
export const HAUTEUR_INDEX = TITRE_H + REGLE_H + SKINS_H + AIR + DOTS_H + RARITIES.length * (CASE + GAP)

const OR = Color4.fromHexString('#ffd166ff')
const VERROU = Color4.create(0.22, 0.25, 0.32, 1)
const VERROU_NOM = Color4.fromHexString('#c8ced8ff')
const VERROU_COMPTE = Color4.fromHexString('#9aa3b2ff')
const ENCRE = Color4.fromHexString('#0f1626ff')

/** Dark letters on a light skin, white on a dark one. */
function encrePour(hex: string): Color4 {
  const v = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  const l = 0.2126 * v(1) + 0.7152 * v(3) + 0.0722 * v(5)
  return l > 0.3 ? ENCRE : Color4.White()
}

/** The largest size up to `max` at which the text fits `box`, never under `min`. */
function tailleQuiTient(t: string, max: number, min: number, box: number): number {
  return Math.max(min, Math.min(max, Math.floor(max * box / Math.max(1, largeurTexte(t, max)))))
}

const Puce = (props: { key?: string; id: number; name: string; color: string; largeur: number; vus: number[] }) => {
  // A super base needs the whole family (shared/loot-table.ts).
  const ouvert = skinDebloque(props.vus, props.id, theftView.superBase)
  const porte = indexView.skin === props.id
  const encre = ouvert ? encrePour(props.color) : VERROU_NOM
  const etat = ouvert ? (porte ? 'ON' : 'TAP TO WEAR') : skinProgressLabel(progresDuSkin(props.vus, props.id), skinNeeds(theftView.superBase))
  return (
    <UiEntity
      uiTransform={{
        width: props.largeur, height: PUCE_H, margin: { right: PUCE_GAP, bottom: PUCE_GAP }, borderRadius: 14,
        borderWidth: porte ? 5 : 0, borderColor: Color4.White(),
        flexDirection: 'column', justifyContent: 'center', alignItems: 'center', pointerFilter: 'block'
      }}
      uiBackground={{ color: ouvert ? Color4.fromHexString(props.color + 'ff') : VERROU }}
      onMouseDown={ouvert ? () => {
        noterServi(`skin-${props.id}`)
        tic()
        const cible = porte ? 0 : props.id
        indexView.skin = cible
        sendOrHold(() => { void room.send('setSkin', { mutation: cible }) })
      } : undefined}
    >
      {/* A locked skin keeps its colour as a thin bar, the same colour as its column's dot below. */}
      {!ouvert && (
        <UiEntity uiTransform={{ width: props.largeur - 20, height: 4, positionType: 'absolute', position: { top: 8, left: 10 }, borderRadius: 2 }}
          uiBackground={{ color: Color4.fromHexString(lisible(props.color) + 'ff') }} />
      )}
      <Label value={props.name} fontSize={tailleQuiTient(props.name, 20, 14, props.largeur - 10)} color={encre}
        uiTransform={{ width: props.largeur, height: 26 }} textAlign="middle-center" textWrap="nowrap" />
      <Label value={etat} fontSize={ouvert ? 15 : 17} color={ouvert ? encre : VERROU_COMPTE}
        uiTransform={{ width: props.largeur, height: 22 }} textAlign="middle-center" textWrap="nowrap" />
    </UiEntity>
  )
}

export const IndexContent = () => {
  if (!indexView.open) return null
  const vus = new Set(indexView.vus)
  const total = RARITIES.length * MUTATIONS.length
  const largeur = strip(MENU_W).width - 2 * MENU_PAD - 16
  const puce = Math.min(PUCE_MAX, Math.floor((largeur + PUCE_GAP) / PAR_RANG) - PUCE_GAP)
  const skins = MUTATIONS.filter((m) => m.id > 0)
  const rangs = [skins.slice(0, PAR_RANG), skins.slice(PAR_RANG)]
  const regle = theftView.superBase
    ? `Super base: collect all ${RARITIES.length} rarities of a mutation to unlock its skin. Tap it to wear it.`
    : `Collect ${skinNeeds(false)} of a mutation's ${RARITIES.length} rarities to unlock its skin. Tap it to wear it.`

  return (
    <UiEntity uiTransform={{ width: '100%', height: HAUTEUR_INDEX, flexDirection: 'column' }}>
      <Label value="BASE SKINS" fontSize={TYPE.body} color={OR}
        uiTransform={{ width: '100%', height: TITRE_H }} textAlign="middle-center" textWrap="nowrap" />
      <Label value={regle} fontSize={tailleQuiTient(regle, 22, 15, largeur)} color={Color4.White()}
        uiTransform={{ width: '100%', height: REGLE_H }} textAlign="middle-center" textWrap="nowrap" />
      {rangs.map((rang, i) => (
        <UiEntity key={`rang${i}`} uiTransform={{ width: '100%', height: PUCE_H + PUCE_GAP, flexDirection: 'row', justifyContent: 'center' }}>
          {rang.map((m) => <Puce key={`s${m.id}`} id={m.id} name={m.name} color={m.color} largeur={puce} vus={indexView.vus} />)}
        </UiEntity>
      ))}
      <UiEntity uiTransform={{ width: '100%', height: AIR }} />

      {/*
        A colour over every column that HAS one, and nothing over the one that does not.

        The first column is "no mutation", whose colour is the empty string, and it came out
        as a black bar at the head of the grid. Worse, a full row of dots read as if it were
        about the rarities: the owner took the leftmost for Common and the rightmost for
        Secret twice (1 Sep). Leaving the first column bare says what it is, and the coloured
        dots then unmistakably belong to the mutations that own them. The rarity column's head
        carries the collection's count.

        The grid is centred, not stuck to the left edge (owner, 7 Sep): every row carries the
        same instruction and the same total width, so they stay aligned with one another.
      */}
      <UiEntity uiTransform={{ width: '100%', height: DOTS_H, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <Label value={`COLLECTION ${vus.size}/${total}`} fontSize={16} color={OR}
          uiTransform={{ width: LABEL_W, height: DOTS_H }} textAlign="middle-center" textWrap="nowrap" />
        {MUTATIONS.map((m) => (
          <UiEntity key={`h${m.id}`}
            uiTransform={{ width: CASE, height: 10, margin: { right: GAP }, borderRadius: 5 }}
            uiBackground={m.id === 0 ? undefined : { color: Color4.fromHexString(lisible(m.color) + 'ff') }} />
        ))}
      </UiEntity>
      {RARITIES.map((r) => (
        <UiEntity key={r.id} uiTransform={{ width: '100%', height: CASE + GAP, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Label
            value={r.name}
            fontSize={TYPE.caption}
            color={Color4.fromHexString(lisible(r.color) + 'ff')}
            uiTransform={{ width: LABEL_W, height: CASE }} />
          {MUTATIONS.map((m) => {
            const trouve = vus.has(encoder(r.id, m.id))
            return (
              <UiEntity
                key={m.id}
                uiTransform={{ width: CASE, height: CASE, margin: { right: GAP } }}
                uiBackground={{
                  color: trouve
                    ? Color4.fromHexString(lisible(itemColor(r.id, m.id)) + 'ff')
                    : Color4.create(1, 1, 1, 0.06)
                }} />
            )
          })}
        </UiEntity>
      ))}
    </UiEntity>
  )
}
