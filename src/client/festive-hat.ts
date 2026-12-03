import { AssetLoad, AvatarAnchorPointType, AvatarAttach, AvatarEquippedData, AvatarShape, CameraMode, CameraType, engine, Entity, GltfContainer, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { FESTIVE_MISSION, FESTIVE_HAT, FESTIVE_HAT_PLAIN, FESTIVE_THEFTS, FESTIVE_BASES } from '../shared/festive'
import { Festive } from '../shared/schemas'
import { room } from '../shared/messages'
import { alerter, alerterEnFile } from './theft'
import { TOAST } from './theme'

/*
  The festive mission on the player's side (shared/festive.ts): the hat on the heads that earned
  it, and the count said in the game's own one-line plates.

  The hat is a "scene wearable": a file of the scene, worn through an AvatarShape written on a
  player's entity (docs.decentraland.org, creator/scenes-sdk7/interactivity/avatars/
  scene-wearables, read 2 Dec 2026). What that page states, and this file follows:
  - the outfit is local to each client, so every client dresses every player it sees, from the
    list the server syncs (Festive.hats);
  - a non-empty list replaces the whole outfit, so the hat is added to the player's own list
    (AvatarEquippedData), last, where it takes the place of a hat of their own;
  - every real write reloads the avatar, so one is made only when a player's list changes;
  - "supported in the Decentraland desktop explorer": the phone client wears none. Its source
    (decentraland/godot-explorer, scene_runner/components/avatar_shape.rs, read 3 Dec 2026) builds
    a second avatar, an NPC, on any entity given an AvatarShape, and reads no file of the scene as
    a wearable. So a phone writes no AvatarShape and takes the other road, further down.

  Hair and the hat. A scene's hat hides no hair (same page). The 33 hairstyles of the base catalog
  were put under this hat (Explorer, 3 Dec 2026): four cross the felt high on the cone, a crest or
  a knot of braids, and the others keep their length below the band, a few with a lock over it
  (double_bun, two_tails, hair_f_oldie_02, semi_afro, modern_hair), left as they are. While the hat
  is on, the four give way to the catalog's short hair, added after them: of two items of one
  category the later is the one worn (same page), and it takes the player's hair colour like any
  catalog hair. Hair from a collection is not known here and stays as it is; so does a helmet.
*/
const BASE = 'urn:decentraland:off-chain:base-avatars:'
const HAIR_THROUGH_HAT = ['punk', 'hair_punk', 'rasta', 'cornrows'].map((name) => BASE + name)
const HAIR_UNDER_HAT = BASE + 'short_hair'

/** What a player who earned the hat wears: their own outfit, then the hat. */
function hatOutfit(own: readonly string[]): string[] {
  const crosses = own.some((urn) => HAIR_THROUGH_HAT.includes(urn.toLowerCase()))
  return [...own, ...(crosses ? [HAIR_UNDER_HAT] : []), FESTIVE_HAT]
}

/*
  Phones: the hat is the plain model (tools/wearables/build-festive-hat.py writes both), hung on
  the head anchor of each player who earned it. That anchor is the head bone, turned by the phone
  client to match the desktop one (same source, avatars/avatar/anchors.rs), and the model is
  written in that bone's space, so it hangs with no correction. Hair cannot be changed there, so
  the four hairstyles above keep their crest through the felt. In first person the player's own
  hat would hang round the camera: it is shrunk to nothing until the camera steps back.

  Seen on the desktop client, forced onto this road (3 Dec 2026): same place and size as the
  wearable. Not seen on a phone yet.
*/
const hung = new Map<string, Entity>()

function showOwnHat(): void {
  const me = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address.toLowerCase()
  const mine = me === undefined ? undefined : hung.get(me)
  if (mine === undefined) return
  const camera = CameraMode.getOrNull(engine.CameraEntity)
  Transform.getMutable(mine).scale = camera !== null && camera.mode === CameraType.CT_FIRST_PERSON ? Vector3.Zero() : Vector3.One()
}

function hang(): void {
  // The server lists only the players who are here, so the list alone says whose hat to hang.
  let hats: readonly string[] = []
  for (const [, f] of engine.getEntitiesWith(Festive)) hats = f.hats
  for (const address of hats) {
    if (hung.has(address)) continue
    const anchor = engine.addEntity()
    Transform.create(anchor, {})
    AvatarAttach.create(anchor, { avatarId: address, anchorPointId: AvatarAnchorPointType.AAPT_HEAD })
    const hat = engine.addEntity()
    Transform.create(hat, { parent: anchor })
    GltfContainer.create(hat, { src: FESTIVE_HAT_PLAIN })
    hung.set(address, hat)
  }
  for (const [address, hat] of [...hung]) {
    if (hats.includes(address)) continue
    const anchor = Transform.get(hat).parent
    engine.removeEntity(hat)
    if (anchor !== undefined) engine.removeEntity(anchor)
    hung.delete(address)
  }
  showOwnHat()
}

const LOOK_EVERY_S = 0.5
const GREEN = '#7be3a2'
const GOLD = '#ffd166'

const written = new Map<Entity, string>()

function dress(): void {
  let hats: readonly string[] = []
  for (const [, f] of engine.getEntitiesWith(Festive)) hats = f.hats
  const seen = new Set<Entity>()
  for (const [player, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    seen.add(player)
    const equipped = AvatarEquippedData.getOrNull(player)
    // The profile's own list is not there on the first frames: nothing is written before it is.
    const wearables = equipped !== null && hats.includes(identity.address.toLowerCase()) ? hatOutfit(equipped.wearableUrns) : null
    const key = wearables === null ? '' : wearables.join(',')
    if ((written.get(player) ?? '') === key) continue
    written.set(player, key)
    if (wearables !== null) AvatarShape.createOrReplace(player, { id: '', emotes: [], wearables })
    else AvatarShape.deleteFrom(player)
  }
  for (const player of [...written.keys()]) if (!seen.has(player)) written.delete(player)
}

function countLine(thefts: number, bases: number): string {
  if (thefts >= FESTIVE_THEFTS) {
    const left = FESTIVE_BASES - bases
    return `SANTA HAT  ·  rob ${left} more ${left === 1 ? 'base' : 'bases'}`
  }
  return `SANTA HAT  ·  ${thefts}/${FESTIVE_THEFTS} thefts, ${bases}/${FESTIVE_BASES} bases`
}

export function setupFestiveHat(): void {
  if (!FESTIVE_MISSION) return
  // Which road this client takes: the wearable on a computer, the hung model on a phone.
  const worn = !isMobile()

  room.onMessage('festive', (d) => {
    if (d.landed) {
      // The hat is on the head a moment later.
      if (d.hat) alerter('SANTA HAT UNLOCKED', GOLD, TOAST.event)
      else alerter(countLine(d.thefts, d.bases), GREEN, TOAST.event)
      return
    }
    // On arrival: the mission to whoever has not started it, the count to whoever has.
    if (d.hat) return
    if (d.thefts === 0) alerterEnFile(`FESTIVE MISSION  ·  ${FESTIVE_THEFTS} thefts from ${FESTIVE_BASES} bases win a hat`, GREEN, TOAST.event)
    else alerterEnFile(countLine(d.thefts, d.bases), GREEN, TOAST.event)
  })

  // Asked for at once: the first hat earned should not wait for its file.
  AssetLoad.getOrCreateMutable(engine.addEntity(), { assets: [worn ? FESTIVE_HAT : FESTIVE_HAT_PLAIN] })
  if (!worn) CameraMode.onChange(engine.CameraEntity, showOwnHat)
  let since = 0
  engine.addSystem((dt) => {
    since += dt
    if (since < LOOK_EVERY_S) return
    since = 0
    if (worn) dress()
    else hang()
  })
}
