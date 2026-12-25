import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { rarity, rarityOf, mutationDe } from '../shared/loot-table'
import { lisible } from './theme'
import { toyImage } from './toy'

/*
  A piece shown on a card, the same way on every card (return, prestige, fuser).

  The pictures are rendered from the models, and the dark mutations (Lava, Blood, Cursed, Galaxy)
  are near black: on a navy card they were a hole with two red cracks (seen in the Explorer,
  3 Dec 2026, "Nox took your Lava Rare"). A disc of the rarity's colour gives the silhouette
  something to stand against, and says the rarity the way the shelf's glow does.
*/

/** The piece as its shelf shows it, mutation and all (client/toy.ts). */
export function pieceImage(code: number): string {
  return toyImage(rarityOf(code), mutationDe(code), true)
}

/** The colour a piece's name is written in: its rarity's, lifted until it reads on the card. */
export const rarityColor = (code: number): Color4 => Color4.fromHexString(lisible(rarity(rarityOf(code)).color) + 'ff')

/** The side of the small cross a removable disc wears. */
const CROSS = 26

export const PieceDisc = (props: {
  key?: string
  code: number
  size: number
  right?: number
  /** Another picture on the same disc: the mystery piece, for a rung nobody has seen yet. */
  picture?: string
  /** The place of a piece that is not there: the disc alone, faint. */
  empty?: boolean
  /** A disc that gives its piece back when it is tapped: it wears a small cross in its corner (the fuser's hopper). */
  onRemove?: () => void
}) => {
  const c = Color4.fromHexString(rarity(rarityOf(props.code)).color + 'ff')
  return (
    <UiEntity
      uiTransform={{ width: props.size, height: props.size, margin: { right: props.right ?? 0 }, borderRadius: props.size / 2 }}
      uiBackground={{ color: Color4.create(c.r, c.g, c.b, props.empty === true ? 0.14 : 0.38) }}
      onMouseDown={props.onRemove}
    >
      {props.empty !== true && (
        <UiEntity uiTransform={{ width: props.size, height: props.size, positionType: 'absolute', position: { left: 0, top: 0 } }}
          uiBackground={{ texture: { src: `assets/ui/${props.picture ?? pieceImage(props.code)}.png` }, textureMode: 'stretch' }} />
      )}
      {/* The cross says what a tap does, where a sentence beside the pieces read as the button's own (founder, 25 Dec 2026). */}
      {props.onRemove !== undefined && (
        <UiEntity
          uiTransform={{ width: CROSS, height: CROSS, positionType: 'absolute', position: { right: -2, top: -2 }, borderRadius: CROSS / 2, justifyContent: 'center', alignItems: 'center' }}
          uiBackground={{ color: Color4.create(0.04, 0.06, 0.12, 0.92) }}
        >
          <Label value={'\u00d7'} fontSize={18} color={Color4.create(1, 1, 1, 0.9)} uiTransform={{ width: CROSS, height: CROSS }} textAlign="middle-center" />
        </UiEntity>
      )}
    </UiEntity>
  )
}
