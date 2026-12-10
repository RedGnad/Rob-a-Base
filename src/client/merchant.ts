import { engine, Transform, AvatarShape, MeshCollider, pointerEventsSystem, InputAction } from '@dcl/sdk/ecs'
import { Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER } from '../shared/schemas'
import { chooseTab } from './menu'

/*
  The shop's merchant, on the plaza (founder, 9 Dec 2026, from a tester: "mettre un npc marchand au
  centre de la place, plutot qu'une option dans le menu, pour le shop, serait plus accessible").

  A travelling merchant, and nothing else: no stall and nothing festive (founder, 10 Dec 2026, on the
  first version, a Christmas market stall: "un personnage avec un manteau et un sac a dos est deja
  bien"; then, on a plain hooded jacket: "un manteau de marchand peut-etre meme une capuche ou un
  chapeau de marchand"). A Decentraland avatar (AvatarShape) dressed from the catalog. The phone
  client builds an avatar for any AvatarShape but reads no wearable file of the scene
  (godot-explorer, scene_runner/components/avatar_shape.rs, see client/festive-hat.ts), so a
  wearable of ours would leave him without it on a phone: the outfit comes from the catalog.

  Inside the plaza and off its centre, as the fuser is (founder, same day: "pas centre pour que
  l'attention soit sur le belt et pas lui, un peu comme le fuser"). The fuser stands at nine metres
  left and seven below the centre; the merchant takes the opposite quarter, on the arrival's side and
  to its right: off the walk from the arrival to the belt, more than five metres from the raid post
  and from the balloon bouquet on that side, the belt in front of him. He faces the arrival.

  Tapping him opens the shop tab, and standing by him turns the action button into SHOP, the same
  proximity rule as the fuser and the belt, so a phone needs no aim. The menu keeps its tab.
*/
export const MERCHANT_POS = { x: CENTER.x + 7.5, z: CENTER.z + 8 }
const ARRIVAL = { x: CENTER.x, z: CENTER.z + 26 }
const REACH = 3

// Catalog URNs (Decentraland marketplace, read 10 Dec 2026), both made for both body shapes:
// "Aether Traveler's Hood & Gear", a hood with a peddler's load of wares on the back, and
// "Apprentice Robe", a long dark coat with a fur collar and a belt.
const BASE = 'urn:decentraland:off-chain:base-avatars:'
const OUTFIT = [
  BASE + 'eyebrows_00', BASE + 'mouth_00', BASE + 'eyes_00',
  BASE + 'short_hair',
  'urn:decentraland:matic:collections-v2:0x980971bad993c75be52d447996260d1988b2e47b:0',
  'urn:decentraland:matic:collections-v2:0x21774b3caab0b089f54952f758e363925349c0fe:3',
  BASE + 'brown_pants',
  // The catalog's mountain boots (m_mountainshoes.glb) did not load and left him barefoot (Explorer, 10 Dec 2026).
  BASE + 'classic_shoes'
]

export function shopInReach(): boolean {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return false
  return Math.hypot(t.position.x - MERCHANT_POS.x, t.position.z - MERCHANT_POS.z) <= REACH
}

export function openShop(): void { chooseTab('shop') }

export function setupMerchant(): void {
  const facing = (Math.atan2(ARRIVAL.x - MERCHANT_POS.x, ARRIVAL.z - MERCHANT_POS.z) * 180) / Math.PI
  const merchant = engine.addEntity()
  Transform.create(merchant, {
    position: Vector3.create(MERCHANT_POS.x, 0, MERCHANT_POS.z),
    rotation: Quaternion.fromEulerDegrees(0, facing, 0)
  })
  // The Explorer prints the id's last four characters after the name: "shop".
  AvatarShape.create(merchant, {
    id: 'rob-a-base-shop',
    name: 'Merchant',
    bodyShape: BASE + 'BaseMale',
    wearables: OUTFIT,
    emotes: [],
    hairColor: Color3.create(0.23, 0.15, 0.1),
    skinColor: Color3.create(0.8, 0.6, 0.45),
    eyeColor: Color3.create(0.2, 0.3, 0.4)
  })

  // An avatar takes no pointer: an invisible body-sized column does, and stops the walk through him.
  const body = engine.addEntity()
  Transform.create(body, { parent: merchant, position: Vector3.create(0, 0.95, 0), scale: Vector3.create(0.8, 1.9, 0.8) })
  MeshCollider.setCylinder(body)
  pointerEventsSystem.onPointerDown(
    { entity: body, opts: { button: InputAction.IA_POINTER, hoverText: 'Shop', maxDistance: 12 } },
    openShop
  )
}
