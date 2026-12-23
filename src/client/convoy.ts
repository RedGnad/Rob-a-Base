import { caisse, demolir } from './toy'
import {
  engine, Transform, MeshCollider, Billboard, BillboardMode, Entity,
  PointerEvents, PointerEventType, InputAction, inputSystem, ColliderLayer
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { Convoy, CONVOY_OUTBID, convoyPosition } from '../shared/schemas'
import { room } from '../shared/messages'
import { floatAmount } from './juice'
import { crate, formatIncome } from '../shared/loot-table'
import { alerter, myClientAddress } from './theft'
import { TOAST } from './theme'
import { crateArrives } from './crate-arrival'
import { clicMonde } from './monde'
import { place3DTextShared } from './texte3d'

type View = { body: Entity; label: Entity; texte: string; lignes: Entity | null }

/*
  The label says where the crate goes, in the game's own lettering (founder, 23 Dec 2026).

  A tester could not tell where a convoy was going, who held the bid, or who got it in the end.
  The label named the holder in the platform font, white then the crate's colour over a crate
  crossing the plaza, which the founder found hard to read already. "TO <holder>" answers both
  the first two at once, since a crate always walks to whoever holds it, and the price to take
  it sits under it in gold, the colour money has everywhere in the HUD. The crate's name left
  the label: its colour and its model already say it.

  Letter sizes in metres of atlas cell, capitals filling 62 % of it. The holder's capitals stand
  about 0.22 m, twice the platform text this replaces (about 0.12 m, measured against a Basic Box
  on the belt capture); a facade sign's 0.78 would make the line three times as wide as a small
  crate. One place to change them after a look in game.
*/
const LABEL_HEAD = 0.36
const LABEL_PRICE = 0.28
/** The air between the two lines, between their cells. */
const LABEL_GAP = 0.04
const views = new Map<number, View>()
/*
  The last TWO values received per convoy, with the local time each arrived.

  One value was not enough. Reading the newest one and extrapolating forward means that every
  time a fresh value lands the crate is put BACK where the server says it was a tenth of a
  second ago, so it crawls forward and snaps back, ten times a second: a saw tooth, which is
  exactly what a jerky convoy looks like (owner, 5 Sep). Network interpolation solves this the
  same way everywhere it is written about: render slightly in the PAST and interpolate between
  two values you already have, instead of guessing ahead of one. With a render delay of one
  tick there is always a pair to sit between, and the motion cannot jump backwards.
*/
const horloges = new Map<number, { a: number; ta: number; b: number; tb: number }>()
/** How far behind the newest value the crate is drawn: one server tick, in seconds. */
const RETARD_S = 0.12

export function setupConvoy(): void {
  room.onMessage('outbidWon', (d) => {
    alerter(`YOU OUTBID ${d.fromName.toUpperCase()}`, '#8fe08f', TOAST.result)
  })
  room.onMessage('outbidLost', (d) => {
    alerter(`OUTBID BY ${d.byName.toUpperCase()}  ·  refunded`, '#ff6b6b', TOAST.warning, true)
    // The refund comes back in view, as the price left (server `pay`).
    floatAmount(d.rembourse, false)
  })
  // Only for those who bid on a disputed crate and did not get it (server convoy.ts): a convoy
  // nobody fought over ends as it always did, without a word to anyone else.
  room.onMessage('convoyWon', (d) => {
    alerter(`${d.byName.toUpperCase()} GOT THE ${crate(d.crateTier).name.toUpperCase()}`, '#ffd166', TOAST.result)
  })
  room.onMessage('convoyArrived', (d) => {
    // Seen and heard: a player at the far end of the field does not see the crate land
    // (owner, 5 Sep: "il n'y a pas de feedback quand un crate est livre"). It now comes on
    // stage like every crate that arrives without a press (crate-arrival.ts), and the arrival
    // plays the delivery's own sound, the quiet one.
    crateArrives(d.crateTier, 'CONVOY DELIVERED', 'deliver.wav')
  })

  engine.addSystem(() => {
    const vivants = new Set<number>()

    for (const [e, c] of engine.getEntitiesWith(Convoy)) {
      vivants.add(c.convoyId)
      let v = views.get(c.convoyId)
      const b = crate(c.crateTier)

      if (v === undefined) {
        const body = engine.addEntity()
        Transform.create(body, { position: Vector3.create(0, -5, 0), scale: Vector3.create(b.size, b.size, b.size) })
        /*
          Le convoi se clique, il ne se heurte pas.

          Sa position est REECRITE a chaque image depuis `progres`, du tapis jusqu'a la base,
          le long du couloir que tout le monde emprunte. Un solide qui se teleporte ainsi sur
          un joueur n'est pas un obstacle: le moteur doit resoudre l'interpenetration, et il
          ejecte le corps, image apres image, aussi loin qu'il faut. Un acheteur debout au
          tapis au moment ou sa caisse part se fait pousser hors du terrain (proprietaire,
          2 Sep, "ma premiere caisse m'a teleporte hors de la zone"). Le tapis avait deja la
          lecon pour ses articles mobiles (CL_POINTER seul), le convoi ne l'avait pas.
          Surencherir est un clic, donc le pointeur suffit et la physique n'apportait rien.
        */
        // Trial over (owner, 5 Sep: "beaucoup de bruit dans les deplacements"): a body that
        // is rewritten every frame shoves whoever walks the corridor. Pointer only: outbidding
        // is a tap. The belt's parked crates keep their solid, they do not move.
        MeshCollider.setBox(body, ColliderLayer.CL_POINTER)
        caisse(body, c.crateTier)
        // The lines turn with the camera, as BUILD HERE does (slots.ts).
        const label = engine.addEntity()
        Transform.create(label, { position: Vector3.create(0, -5, 0) })
        Billboard.create(label, { billboardMode: BillboardMode.BM_Y })
        v = { body, label, texte: '', lignes: null }
        views.set(c.convoyId, v)
      }

      /*
        Position comes from the server's `progres`, which two players must agree on, or a tap
        that looks well-timed gets rejected. The server writes it ten times a second, and the
        crate is drawn one tick BEHIND that stream, between the last two values received: see
        the note on `horloges`. Interpolating between two known points is smooth by
        construction; extrapolating past one is what made the crate stutter.
      */
      const maintenant = Date.now() / 1000
      let h = horloges.get(c.convoyId)
      if (h === undefined) { h = { a: c.progres, ta: maintenant, b: c.progres, tb: maintenant }; horloges.set(c.convoyId, h) }
      else if (h.b !== c.progres) { h.a = h.b; h.ta = h.tb; h.b = c.progres; h.tb = maintenant }
      const rendu = maintenant - RETARD_S
      let k = h.b
      if (h.tb > h.ta) {
        // Between the two known values, or a short step past the newest when a write is late.
        const u = (rendu - h.ta) / (h.tb - h.ta)
        k = h.a + (h.b - h.a) * Math.max(0, Math.min(1.4, u))
      }
      k = Math.max(0, Math.min(1, k))
      const pt = convoyPosition({ x: c.departX, z: c.departZ }, { x: c.cibleX, z: c.cibleZ }, k)
      const x = pt.x
      const z = pt.z
      const tc = Transform.getMutableOrNull(v.body)
      // Carried half a metre off the ground whatever its size, the label riding above it.
      if (tc !== null) tc.position = Vector3.create(x, 0.5 + b.size / 2, z)
      // The price line's centre where the old label's middle stood, the holder above it.
      const te = Transform.getMutableOrNull(v.label)
      if (te !== null) te.position = Vector3.create(x, 0.5 + b.size + 0.6, z)

      const mine = c.owner.toLowerCase() === myClientAddress()
      const price = Math.ceil(c.pricePaid * CONVOY_OUTBID)
      const head = mine ? 'TO YOU' : `TO ${c.holderName.slice(0, 14)}`
      const sub = mine ? `${formatIncome(price)} TO TAKE IT` : `OUTBID ${formatIncome(price)}`
      const voulu = `${head}\n${sub}`
      if (voulu !== v.texte) {
        v.texte = voulu
        // With its letters: removing the root alone left every letter orphaned in the scene.
        if (v.lignes !== null) engine.removeEntityWithChildren(v.lignes)
        const lignes = engine.addEntity()
        Transform.create(lignes, { parent: v.label })
        const haut = place3DTextShared(lignes, [{ texte: head, role: 'name', taille: LABEL_HEAD }], false)
        Transform.getMutable(haut).position = Vector3.create(0, (LABEL_HEAD + LABEL_PRICE) / 2 + LABEL_GAP, 0)
        place3DTextShared(lignes, [{ texte: sub, role: 'money', taille: LABEL_PRICE }], false)
        v.lignes = lignes
        PointerEvents.createOrReplace(v.body, {
          pointerEvents: [
            { eventType: PointerEventType.PET_DOWN, eventInfo: { showFeedback: false, button: InputAction.IA_POINTER, hoverText: mine ? 'Yours' : `Outbid  ${price}` } }
          ]
        })
      }

      if (clicMonde(v.body)) {
        if (mine) alerter('THIS ONE IS ALREADY YOURS', '#ffd166', TOAST.result)
        else void room.send('outbid', { convoyId: c.convoyId })
      }
    }

    for (const [id, v] of [...views]) {
      if (vivants.has(id)) continue
      demolir(v.body)
      engine.removeEntityWithChildren(v.label)
      views.delete(id)
      horloges.delete(id)
    }
  })
}

/** The convoy within reach of the player, with the price it would take to outbid it. */
export const CONVOY_REACH = 3
export function convoyInReach(): { convoyId: number; price: number; mine: boolean } | null {
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (t === null) return null
  const moi = myClientAddress()
  let best: { convoyId: number; price: number; mine: boolean } | null = null
  let dist = CONVOY_REACH
  for (const [, c] of engine.getEntitiesWith(Convoy)) {
    const v = views.get(c.convoyId)
    if (v === undefined) continue
    const bt = Transform.getOrNull(v.body)
    if (bt === null) continue
    const d = Math.hypot(t.position.x - bt.position.x, t.position.z - bt.position.z)
    if (d < dist) { dist = d; best = { convoyId: c.convoyId, price: Math.ceil(c.pricePaid * CONVOY_OUTBID), mine: c.owner.toLowerCase() === moi } }
  }
  return best
}
export function surencherir(convoyId: number): void { void room.send('outbid', { convoyId }) }
