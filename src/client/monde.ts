import { engine, Entity, inputSystem, InputAction, PointerEventType, PointerEvents, MeshCollider, ColliderLayer } from '@dcl/sdk/ecs'
import { verb } from './verb'
import { theftView } from './theft'

/**
 * A press on a thing in the world, and only while the world is what the player is looking at.
 *
 * Five things answer a pointer press directly: a crate on the belt, a crate in the smash, a
 * convoy, the fuser, a lift. Each read the press for itself, so with the menu open a press
 * beside the window bought a crate or rode a lift through it (owner, 6 Sep). The rule is the
 * one the keys already follow: a panel up means nothing underneath answers. Not a sheet over
 * the whole screen, which would also take the camera drag on a phone; the five checks share
 * this one gate instead.
 */
/** How long the HUD must have been back before the world answers a press, in milliseconds. */
const GRACE_MS = 150

/**
 * Whether the world is what the player is acting on right now.
 *
 * True only once the HUD has been back for a moment: the press that closes a panel is read
 * by the pointer system in the same frame the panel goes, so without the grace the CLOSE
 * button fired the drawn weapon (owner, 6 Sep).
 */
export function mondeOuvert(): boolean {
  return theftView.hudVisible && Date.now() - theftView.hudDepuis > GRACE_MS
}

/*
  A drawn weapon makes every pointer press a shot, and nothing else.

  The trigger and every world click (a crate on the belt, a convoy, the fuser, the lift, a
  pedestal, the lock post) read the same IA_POINTER down edge; no site asked whether the
  weapon was out, so with the reticle on a crate one click fired AND bought (audit, 11 Sep).
  Combat registers its own state here at setup, which keeps this module free of a cycle.
*/
let enVisee: () => boolean = () => false
export function declarerVisee(f: () => boolean): void { enVisee = f }

export function clicMonde(entity: Entity): boolean {
  return mondeOuvert() && !enVisee() && inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, entity)
}

/*
  A green marker answers a press on itself (founder, 2 Dec 2026).

  The contextual button stays the gesture the game teaches: it does everything, and a marker shows
  exactly what it will do (verb.ts). A player who reaches for the marker instead, with the mouse
  or with the interaction button on a phone, gets the same act: one friction less, and no
  instruction says so. On a phone that is the interaction button with the reticle on the marker:
  a finger laid on the world turns the camera, and the mobile client aims under the finger only
  while a scene camera is active, from the screen centre otherwise (godot-explorer,
  player/mobile_input.rs and player/camera_controller.rs, read 2 Dec 2026). The marker only takes
  presses while it is green and the button's offer, through a pointer-only collider that exists
  for exactly that long, so the body walks through it and nothing behind it is hidden from the
  pointer the rest of the time.

  With the reticle on it the marker shows the client's own hint, the small tag beside the reticle
  (founder, 2 Dec 2026, on seeing it: « le viseur justement je veux qu'il y ai l'indication »). It
  carries no text of ours, so the tag reads the client's default word.

  One rule for every marker (founder, 3 Dec 2026: « je demandais pas des interactions au cas par
  cas mais un fonctionnement cohérent dans le jeu »). The base marker and the crate marker each
  handled their own press, and the marker of a carried piece, drawn the same green, took none. A
  marker is now declared once, with the offers it stands for (`actionMarker`); this module arms
  it, hears the press, and ui.tsx runs the action on offer exactly as the key does. A marker added
  later behaves like the others by being declared.
*/
type ActionMarker = { entity: Entity; verbs: string[]; shown: () => boolean }
const actionMarkers: ActionMarker[] = []

/**
 * Declares a green marker. `verbs` are the offers of the button it stands for (verb.ts); `shown`
 * says whether it is on screen and green, for a marker that can also show red or stay hidden
 * while its offer is up.
 */
export function actionMarker(entity: Entity, verbs: string[], shown: () => boolean = () => true): void {
  PointerEvents.createOrReplace(entity, {
    pointerEvents: [{ eventType: PointerEventType.PET_DOWN, eventInfo: { button: InputAction.IA_POINTER, showFeedback: true } }]
  })
  actionMarkers.push({ entity, verbs, shown })
  if (actionMarkers.length === 1) engine.addSystem(armMarkers)
}

/**
 * Gives each marker its pointer collider while it is the button's offer, and takes it away
 * otherwise. With the weapon out a press is the shot (`clicMonde`), so a marker takes none and its
 * hint must not offer one: the tag read "Interact" on a crate marker that a press would shoot
 * through (seen 3 Dec 2026).
 */
function armMarkers(): void {
  for (const m of actionMarkers) {
    const armed = m.verbs.includes(verb.id) && m.shown() && !enVisee()
    if (armed && !MeshCollider.has(m.entity)) MeshCollider.setBox(m.entity, ColliderLayer.CL_POINTER)
    else if (!armed && MeshCollider.has(m.entity)) MeshCollider.deleteFrom(m.entity)
  }
}

/** The offers of the marker pressed on this tick, or null when none was. */
export function pressedMarker(): string[] | null {
  for (const m of actionMarkers) if (clicMonde(m.entity)) return m.verbs
  return null
}
