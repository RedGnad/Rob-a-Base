import { room } from '../shared/messages'
import { alerter, alerterEnFile, theftView } from './theft'
import { crateArrives } from './crate-arrival'
import { TOAST } from './theme'
import { TUTORIAL_STEPS, TutorialStep, stepAt, stepIndex } from '../shared/tutorial'

/*
  Each step, with the one verb it waits for.

  `verb` is the icon the step chip shows, in the white family, so the chip and the button
  the player must press carry the same picture. `actions` are the ids the contextual button
  can take that complete the step: while it shows one of them, it pulses, and that pulse is
  the only moving thing on the HUD. One cue at a time is the rule the genre's onboarding
  follows (a single pointer on the one control to press) and what keeps a cue from becoming
  noise (owner, 3 Sep, after testers saying "I don't know what to do").
*/
const TEXTS: Record<TutorialStep, { titre: string; aide: string; verb: string; actions: readonly string[] }> = {
  open: { titre: 'Open your box', aide: 'walk to your box and smash it 3 times', verb: 'crate', actions: ['smash', 'ouvrir-caisse'] },
  /*
    L'etape qui disait "tap COLLECT at your base" nommait un bouton introuvable, et en plus
    une contrainte inexistante: l'encaissement n'avait aucune condition de distance. Le
    revenu tombe seul depuis le 7 Sep, et l'etape sert enfin l'acte qui RAPPORTE, poser sa
    piece sur une etagere, qui n'etait enseigne nulle part alors que c'est la source de tout
    l'argent du jeu.
  */
  shelve: { titre: 'Shelve your piece', aide: 'walk into your base and put it on a stand', verb: 'place', actions: ['poser-objet'] },
  /*
    Collect is a step of its own, between shelving and buying (design page 1, point 3).

    Testers took a long time to see that a shelved piece earns, and COLLECT was one of the
    main criticisms of the 17 Nov playtest: the two steps that pulse (open, shelve) were done
    in 8 to 25 s, and COLLECT never had that treatment. Here it does: the button pulses and
    carries the pot's amount, growing every second. No hint line: the amount on the button is
    the explanation. The title is the server's old name for this step, kept until the lexicon
    page sets the words.
  */
  collect: { titre: 'Collect your coins', aide: '', verb: 'collect', actions: ['encaisser'] },
  buy: { titre: 'Buy a box', aide: 'tap a box on the belt before it falls', verb: 'crate', actions: ['acheter-caisse', 'surencherir'] },
  /*
    Steal OR gift (founder, 20 Nov 2026): a theft is not always possible, the only neighbour
    may be sealed, shielded or closed to this player, and the last step then had no way out.
    Giving a piece to a neighbour completes it too. The step keeps its id, 'steal': it is the
    server's name for it.
  */
  steal: { titre: 'Steal or gift an item', aide: "take a neighbour's item, or give them one", verb: 'steal', actions: ['voler', 'poser-objet'] },
  /*
    The first defence taught (V1 scope, founder, 1 Dec 2026). It is free, it stands in every base
    from the first minute, and no step named it. The beacon stands on the post and the head arrow
    points home (guidage.ts); at the post the button becomes LOCK BASE and pulses.
  */
  lock: { titre: 'Lock your base', aide: 'go to the padlock inside your door', verb: 'lock', actions: ['verrouiller'] }
}
/** The steps in the server's order, from the one shared list: the two cannot disagree. */
export const STEP_TEXTS: ReadonlyArray<{ id: TutorialStep; titre: string; aide: string; verb: string; actions: readonly string[] }> =
  TUTORIAL_STEPS.map((id) => ({ id, ...TEXTS[id] }))

/*
  The first base, built by hand before the first step (founder, 11 Dec 2026: the place step left
  the list, the placing stayed; shared/tutorial.ts).

  While a player in the tutorial has no base, there is no card, no chip, no count and no reward,
  only the guidance the place step had: the arrival on a free square (travel.ts), BUILD HERE and
  the ghost (slots.ts), the beacon and the head arrow (guidage.ts), the hammer pulsing under the
  hand (ui.tsx). No hint line either, as before: a red ghost is read without being told, and the
  world already says PLACE YOUR BASE (owner, 6 Sep). The first step's card waits for the base
  (step-card.tsx).
*/
const FIRST_BASE_ACTIONS: readonly string[] = ['construire-base', 'poser-base']
export function placingFirstBase(): boolean {
  return tutoView.known && tutoView.etape < tutoView.total && theftView.walletRecu && !theftView.basePosee
}

/** The index of the step on screen: the player's own, or the Steal step while a turret's shot has brought it forward (early-theft.ts). */
export function stepShown(): number {
  return tutoView.early ? stepIndex('steal') : tutoView.etape
}

/** The step on screen, or null once the tutorial is finished. */
export function currentStep(): TutorialStep | null {
  return tutoView.etape < tutoView.total ? stepAt(stepShown()) : null
}

/** `since`: when the current step began, on this clock; the hint line waits on it. */
/** `known`: the server has said where this player stands; before that `etape` is only the default. */
/** `stole`: the Steal step was done ahead of its turn. `early`: it is on screen ahead of its turn (early-theft.ts). */
export const tutoView = {
  etape: 0, total: STEP_TEXTS.length as number, since: Date.now(), firstBox: false, known: false, stole: false, early: false
}

/*
  The help sentence is not shown at once. It appears after a while on the same step, the
  way the genre hints after inactivity: a player who is doing it never reads it, a player
  who is stuck gets it without asking.
*/
const HINT_AFTER_MS = 12_000

/** Whether the contextual action with this id is the one the current step waits for. */
export function stepExpects(id: string | undefined): boolean {
  if (id === undefined || tutoView.etape >= tutoView.total) return false
  if (placingFirstBase()) return FIRST_BASE_ACTIONS.includes(id)
  return STEP_TEXTS[stepShown()].actions.includes(id)
}

/** The verb icon of the current step, or the collect icon once the tutorial is done. */
type StepVerb = 'build' | 'crate' | 'place' | 'steal' | 'collect' | 'lock'
export function stepVerb(): StepVerb {
  /*
    Une fois le tutoriel fini, le disque montre le verbe de l'ETAT DE BASE, l'encaissement.

    Il montrait le vol, choisi le temps ou l'encaissement n'existait plus. Le resultat se voyait
    a chaque arrivee: tant que le premier message du portefeuille n'etait pas la, la cagnotte
    valait zero, donc aucune action n'etait offerte, donc le disque affichait le VOL, puis
    basculait sur l'encaissement des que le serveur repondait (proprietaire, 7 Sep: "je voyais
    aucune icone puis l'icone de vol puis la bonne"). Ce n'etait pas un bug de contexte, c'etait
    le disque qui annoncait un verbe qui n'a jamais ete son etat de base.
  */
  if (tutoView.etape >= tutoView.total) return 'collect'
  if (placingFirstBase()) return 'build'
  return STEP_TEXTS[stepShown()].verb as StepVerb
}

export function stepHintDue(): boolean {
  return tutoView.etape < tutoView.total && !placingFirstBase()
    && (STEP_TEXTS[stepShown()]?.aide ?? '') !== ''
    && Date.now() - tutoView.since > HINT_AFTER_MS
}

/** Seconds until the play-time crate, and the full span, so a bar can be drawn from them. */
export const giftView = { leftS: -1, totalS: 900 }

export function setupTutorial(): void {
  room.onMessage('tutorial', (d) => {
    if (d.etape !== tutoView.etape) tutoView.since = Date.now()
    // The first coins are in: the moment to say that the shelves do not stop when the player leaves.
    if (stepAt(tutoView.etape) === 'collect' && d.etape === tutoView.etape + 1) {
      alerterEnFile('YOUR SHELVES KEEP EARNING WHILE YOU ARE AWAY', '#ffd166', TOAST.event)
    }
    tutoView.etape = d.etape; tutoView.total = d.total; tutoView.firstBox = d.firstBox; tutoView.stole = d.stole; tutoView.known = true
  })
  room.onMessage('giftProgress', (d) => { giftView.leftS = d.leftS; giftView.totalS = d.totalS })
  // It came on its own, so it gets the arrival on stage rather than a line in the column.
  room.onMessage('timeGift', (d) => { crateArrives(d.crate, `${d.minutes} MIN PLAYED`) })
}
