import { engine, inputSystem, InputAction, PointerEventType } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'

/*
  One press, wherever it comes from (founder, 3 Dec 2026: « depuis le début on a un souci
  généralisé de bouton et on l'a jamais fix ? »).

  A control of ours stands for an input action: the central disc for PRIMARY, the weapon disc for
  SECONDARY, the SELL chip for ACTION_4. It says so with `uiInputBinding`, and the client is meant
  to hold that action while the control is pressed, "touch or pointer" (@dcl/ecs,
  ui_input_binding.gen.d.ts). The phone client does. The desktop client does not: its source holds
  the generated class and no system that reads it (decentraland/unity-explorer, searched 11 Sep,
  17 Nov and 3 Dec 2026, the last on the day of release v0.202.0-alpha). So since the pad became
  ours (1 Sep 2026) a mouse click lit a disc and sent nothing: the central disc, drawing the
  weapon, the jump, the sale. The sale alone was mended, on 18 Nov, with a handler of its own.

  The rule is now one, and it lives here and in the two controls that bind (ui-kit.tsx, `Pouce`
  and `Btn`):
  - where the client binds, a control carries its binding and nothing else;
  - where it does not, a control carries no binding and raises its actions itself.
  One road per client, so one press never counts twice. And the game reads a press with
  `pressed()`, never from `inputSystem` directly: a key, a bound control and a raised action are
  the same press to every system that listens, behind the same gates.

  JUMP is the one this cannot reach. The avatar's jump belongs to the client and a scene has no
  call that performs it, so a raised JUMP has no listener: on a desktop the jump disc stays a
  reminder of the space bar (locomotion.ts counts the client's own jumps, and keeps reading them
  from `inputSystem`).
*/

/** Whether this client holds a bound action itself while one of our controls is pressed. */
export function clientBinds(): boolean { return isMobile() }

let tick = 0
const raisedAt = new Map<InputAction, number>()

/** One of our controls was pressed on a client that does not bind: the scene raises its actions. */
export function raise(actions: InputAction[] | undefined): void {
  if (actions === undefined || clientBinds()) return
  for (const action of actions) raisedAt.set(action, tick)
}

/**
 * The action was pressed: by its key, by a control the client binds, or by a control that raised
 * it. True for one whole tick, for every system that asks, like `inputSystem.isTriggered`.
 */
export function pressed(action: InputAction): boolean {
  return inputSystem.isTriggered(action, PointerEventType.PET_DOWN) || raisedAt.get(action) === tick - 1
}

/*
  Above every system of the game (100 000, the SDK's regular priority; higher runs first) and
  below the SDK's own input state (1 << 20).

  The count has to move before any listener runs, or a listener placed ahead of it would miss a
  press its neighbours saw. With that, a control pressed during a tick is read on the next one by
  every listener, once; pressed before the count moved, it is read on the same tick, by every
  listener, once.
*/
const PRESS_TICK_PRIORITY = 200_000

export function setupPress(): void {
  engine.addSystem(() => { tick += 1 }, PRESS_TICK_PRIORITY, 'press-tick')
}
