import { plasticDe, remonter, rarityShape, spinLoop, demolir } from './toy'
import { engine, Transform, Entity, Billboard, BillboardMode, TextShape } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { DroppedItem, DROP_KIND } from '../shared/schemas'
import { itemColor, rarityOf, mutationDe, nomDuCode, tailleAuSol, assiseAuSol } from '../shared/loot-table'
import { LISIBLE_3D } from './texte3d'
import { measureFloor, isMe, reportFloor } from './floor'

/**
 * Loot lying on the ground, drawn from what the server publishes and nothing else.
 *
 * This is the moment a knocked-loose theft turns into a scramble, so it has to read from a
 * distance and from any angle: it turns, it glows in its own rarity's colour, and it says
 * what it is above itself. Whoever walks over it first picks it up, which is decided on the
 * server; the client only makes sure everybody can see the race they are in.
 */

const vues = new Map<number, { corps: Entity; etiquette: Entity } | null>()
/** How long before it goes home a dropped item starts blinking. */
const BLINK_MS = 5000

export function setupLootUi(): void {
  engine.addSystem(() => {
    const vivants = new Set<number>()
    const now = Date.now()
    for (const [e, d] of engine.getEntitiesWith(DroppedItem, Transform)) {
      const id = e as unknown as number
      vivants.add(id)
      const vue = vues.get(id)
      // Measuring the floor under it: drawn once the answer is in (floor.ts).
      if (vue === null) continue
      if (vue !== undefined) {
        /*
          Loot that is about to leave the floor blinks, the genre's oldest despawn warning.
          The last five seconds: the piece snaps between its size and two thirds of it, six
          times a second, so a player who was walking away knows to turn around.
        */
        const reste = d.untilMs - now
        const ct = Transform.getMutableOrNull(vue.corps)
        if (ct !== null) {
          const plein = tailleAuSol(d.code)
          const k = reste < BLINK_MS && Math.floor(now / 85) % 2 === 0 ? plein * 0.68 : plein
          if (ct.scale.x !== k) ct.scale = Vector3.create(k, k, k)
        }
        continue
      }

      const t = Transform.get(e)
      /*
        On the floor under it, which may be lower than where it was published: a carrier shot in
        the middle of a jump dropped it in the air and it stayed there (founder, 10 Dec 2026).
        The carrier's client tells the server where that floor is (floor.ts).
      */
      vues.set(id, null)
      const at = { x: t.position.x, y: t.position.y, z: t.position.z }
      const code = d.code
      const mine = isMe(d.droppedBy)
      measureFloor(at.x, at.y, at.z, (floor) => {
        if (mine) reportFloor(DROP_KIND.item, at.x, at.y, at.z, floor)
        if (vues.get(id) !== null) return
        vues.set(id, draw(code, at.x, floor, at.z))
      })
    }

    for (const [id, v] of [...vues]) {
      if (vivants.has(id)) continue
      vues.delete(id)
      if (v === null) continue
      // The mounted model hangs under the body: `demolir` takes the children with it.
      demolir(v.corps)
      engine.removeEntity(v.etiquette)
    }
  })
}

/** The piece standing on `sol`, turning, glowing in its rarity's colour, its name above it. */
function draw(code: number, x: number, sol: number, z: number): { corps: Entity; etiquette: Entity } {
  const r = rarityOf(code)
  const teinte = Color4.fromHexString(itemColor(r, mutationDe(code)) + 'ff')

  /*
    The real piece, not a box.

    On the ground nothing stops a model from rendering: the box was a stand-in from the
    days the hand could not show a GLB, and it followed the item down to the floor, where
    it read as a plain cube (mobile tester, 3 Sep). Same pair as the carry marker: the
    rarity's model, tinted by its mutation.
  */
  const corps = engine.addEntity()
  const taille = tailleAuSol(code)
  // On the floor, not above it: `assiseAuSol` is how far this piece's own model hangs below
  // its entity (see loot-table.ts).
  Transform.create(corps, {
    position: Vector3.create(x, sol + assiseAuSol(code), z),
    scale: Vector3.create(taille, taille, taille)
  })
  remonter(corps, `item-${r}.glb`)
  rarityShape(corps, r, plasticDe(teinte, 2.0))
  spinLoop(corps, 2800)

  const etiquette = engine.addEntity()
  Transform.create(etiquette, {
    // Above the piece whatever its size now that the size varies: a Secret is twice a Common.
    position: Vector3.create(x, sol + taille + 0.5, z),
    scale: Vector3.create(0.6, 0.6, 0.6)
  })
  Billboard.create(etiquette, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(etiquette, {
    text: `${nomDuCode(code)}\nGRAB IT`,
    fontSize: 3, textColor: teinte, ...LISIBLE_3D
  })
  return { corps, etiquette }
}
