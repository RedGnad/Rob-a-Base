import { FESTIVE } from '../shared/festive'
import { GltfNodeModifiers, TextureWrapMode, engine, Transform, GltfContainer, MeshRenderer, MeshCollider, Material, PBMaterial_PbrMaterial, ColliderLayer, Entity } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector2, Vector3, Quaternion } from '@dcl/sdk/math'
import { CENTER, SCENE_SIDE, EDGE_MARGIN, FUSION_POS, MAX_FLOORS, FLOOR_HEIGHT } from '../shared/schemas'
import { TOY, plastic } from './toy'
import { POSED_TREES } from './vegetation-clusters'

/**
 * The world's dressing: a toybox rim, a treeline, bushes, balloons.
 *
 * The venue is a play mat on a table, and the table now has its edge: a cream rim wall with
 * a yellow lip, the box the toys came in. That is the hard boundary the tester asked for,
 * and it costs four colliders. Everything else is dressing and can be walked through:
 * the treeline lives in the EDGE_MARGIN band where no base can ever be built, the bushes in
 * the belt lane's clearance where building is equally forbidden, so decor and player bases
 * can never contest the same ground.
 *
 * The budget is the point (the show-and-tell showed the other way: heavy worlds, lost and
 * lagging testers). Three GLBs repeated: one 4 m faceted tree (1015 tri, its sway clip
 * looping), two 70-tri bushes, three party balloons and one balloon spiral as the landmark.
 * About fifty thousand triangles all told, no lights, no alpha we control, and no collider
 * beyond the rim: the phone pays almost nothing for a world that finally has edges.
 *
 * Every position comes from one seeded LCG, so the wood is the same wood for everyone and
 * on every visit, without shipping a single coordinate.
 */
let graine = 987654321
function alea(): number { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff }


/*
  The balloon mystery, solved by the tester's own eye: "one of the balloons was a 9". The
  pack is NUMBER balloons, and a flat digit orbited around shows its mirror: that was the
  whole "turns against the camera". So the rich textured balloons come back, restricted to
  the shapes that cannot mirror: the star, the flower, the sphere, and the spiral landmark.
  A digit stays out: a 9 floating over a plaza is a question nobody should be asking.
*/
/*
  The fancy trio, by the owner's third and final word: the spiky star, the flower, the
  bright sphere. Not realism: SHAPES and vivid colour are the point ("des ballons fancy
  avec des couleurs vives et des formes differentes"). The classic latex teardrops bored
  him however well they were shaded, and the star's oddball camera read is a price he
  accepts. This preference is settled; do not relitigate it through another swap.
*/
const BALLONS = ['assets/Models/balloon004.glb', 'assets/Models/balloon005.glb', 'assets/Models/balloon006.glb']
const SPIRALE = 'assets/Models/balloon-group01.glb'

/** A decorative GLB: no physics, no pointer, nothing for the phone to test against. */
/**
 * La matiere du sol public, definie UNE fois pour la bande centrale et pour le trait de la place.
 *
 * Les deux sont le meme domaine: ce qui n'appartient a personne. Ils portaient deux couleurs
 * et deux matieres, et le trait jurait avec la bande (proprietaire, 2 Sep). Ecrire la matiere
 * ici et la donner aux deux est la seule facon qu'elles ne divergent plus jamais; la meme
 * `src` de texture veut aussi dire une seule texture chargee pour les deux.
 *
 * `tx` et `tz` comptent en TUILES: la rue les calcule depuis sa taille, l'anneau porte deja
 * ses tuiles dans ses UV (une tous les quatre metres) et demande donc 1 sur 1.
 */
function streetMaterial(tx: number, tz: number): PBMaterial_PbrMaterial {
  return {
    ...plastic(TOY.street), roughness: 0.95,
    texture: Material.Texture.Common({
      // A chessboard in the street's own clay, two metre squares (build-world-textures.py).
      src: 'assets/textures/mat-street.png',
      wrapMode: TextureWrapMode.TWM_REPEAT,
      tiling: Vector2.create(tx, tz)
    })
  }
}

function pose(src: string, x: number, y: number, z: number, sc: number, ry: number, ombre = true): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(x, y, z),
    scale: Vector3.create(sc, sc, sc),
    rotation: Quaternion.fromEulerDegrees(0, ry, 0)
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  /*
    Seul ce qui flotte HAUT perd son ombre.

    Les bouquets sont a hauteur d'homme, autour des fixtures de la place: leur ombre les y
    pose, et le proprietaire la veut. C'est la spirale a vingt-sept metres au-dessus du
    panneau central qui projetait un semis de taches sur un sol qu'elle ne touche pas (2 Sep).
    Un chemin vide dans `GltfNodeModifiers` s'applique a tous les noeuds du fichier.
  */
  if (!ombre) GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: '', castShadows: false }] })
  return e
}

/*
  La bande du point d'apparition vit maintenant dans `tools/model/build-vegetation.py`.

  C'est lui qui place arbres et buissons, donc c'est lui qui doit savoir ou ne rien poser. La
  garder ici en plus aurait fait deux definitions de la meme regle, et la premiere fois que le
  point d'apparition bouge, une des deux serait restee en arriere. C'est deja arrive (1 Sep).
*/



/** The carpet's width, taken from the reference's own render: about a third of a base. */
const LARGEUR_RUE = 6

/** One garland per wall, hung under the frieze, with a wreath on each tower: one shared file, four bodies. Festive builds only. */
const GARLAND_Y = 8.9
/** From the venue's edge to the wall's inner face, and a hand more. */
const GARLAND_IN = 2.2
function hangGarlands(): void {
  const mid = SCENE_SIDE / 2, far = SCENE_SIDE - GARLAND_IN
  const walls: Array<[number, number, number]> = [[mid, GARLAND_IN, 0], [mid, far, 180], [GARLAND_IN, mid, 90], [far, mid, 270]]
  for (const [x, z, yaw] of walls) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(x, GARLAND_Y, z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })
    GltfContainer.create(e, { src: 'assets/Models/garland.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  }
}

/*
  The great fir of the plaza (festive builds only; founder, 2 Dec 2026: a decor placed where it
  shows most without costing frames).

  The rampart is 96 m from the centre and a phone's fog starts at 76 m, so whatever hangs on the
  wall is a desktop sight. The plaza is where every player stands and looks, so the one festive
  object that every screen shows is here: a fir 15 m tall with its star, lit like the garlands.

  Its spot is the plaza's south-east. The records board floats over the centre and turns to face
  each viewer, so it hides whatever stands straight behind the centre: seen from the arrival
  band, a fir due south of the belt was a green foot under the board (seen 2 Dec). Eleven metres
  east it stands beside the board from there, and in the open from every base. Measured against
  what is already on the plaza: 4.7 m from the pit's rim to the trunk for a skirt 4.4 m wide,
  20 m from the fuser, 2.4 m inside the ring, so its branches end where the 2 m no-build band
  round the plaza ends (schemas.ts, PLAZA_INTERDIT). One object, 2,420 triangles
  (tools/model/build-fir.py). Only the trunk stops a player: the skirt starts at head height and
  the wrapped boxes are walked round like the bushes.
*/
const GREAT_FIR = { x: CENTER.x + 11, z: CENTER.z - 7.5 }
function standGreatFir(): void {
  pose('assets/Models/festive-tree.glb', GREAT_FIR.x, 0, GREAT_FIR.z, 1, 0)
  const trunk = engine.addEntity()
  Transform.create(trunk, { position: Vector3.create(GREAT_FIR.x, 1.5, GREAT_FIR.z), scale: Vector3.create(1.5, 3, 1.5) })
  MeshCollider.setCylinder(trunk, 0.5, 0.5, ColliderLayer.CL_PHYSICS)
}

export function setupDecor(): void {
  /*
    The rampart: the horizon of the whole game, in ONE object.

    The 3.2 m rim let the landscape Decentraland generates around a World fill every horizon in
    its own colours (owner, 30 Oct). That landscape is now off (`landscapeTerrain: false` in
    scene.json), and `tools/model/build-rampart.py` bakes a 12 m crenellated wall with 18.8 m
    towers, a chessboard frieze and the yellow coping, one mesh, one material, one texture.
    It gains height, never depth: nothing reaches more than 1.3 m in from the edge, so it takes
    no ground from the field.

    The model carries its own collision, physics AND pointer, like the crates: the third-person
    camera has to stop on it, not pass through.
  */
  const enceinte = engine.addEntity()
  Transform.create(enceinte, { position: Vector3.create(0, 0, 0) })
  GltfContainer.create(enceinte, {
    src: 'assets/Models/rampart.glb',
    visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER,
    invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
  })
  if (FESTIVE) hangGarlands()

  /*
    The rampart goes on up, unseen, past the top of the tallest base (founder, 19 Nov 2026).

    With the landscape off, whoever leaves the field stands in the void with no way back, and
    the scene cannot fetch them: a player is moved only while standing inside the scene, and
    only to a point inside it (docs, "Move the player"). The rampart is 12 m high and a base
    may stand less than a metre from it, so from the fourth storey a player gliding (6 m/s
    across, 1 m/s down, the client's defaults) sails over it. Four colliders carry the edge
    to a twelve-storey roof plus a double jump. Nothing is drawn: no material, no draw call.
  */
  const hautMur = MAX_FLOORS * FLOOR_HEIGHT + 16
  const bords: Array<[number, number, number, number]> = [
    [0.6, SCENE_SIDE / 2, 1, SCENE_SIDE - 1], [SCENE_SIDE - 0.6, SCENE_SIDE / 2, 1, SCENE_SIDE - 1],
    [SCENE_SIDE / 2, 0.6, SCENE_SIDE - 1, 1], [SCENE_SIDE / 2, SCENE_SIDE - 0.6, SCENE_SIDE - 1, 1]
  ]
  for (const [x, z, sx, sz] of bords) {
    const mur = engine.addEntity()
    Transform.create(mur, { position: Vector3.create(x, hautMur / 2, z), scale: Vector3.create(sx, hautMur, sz) })
    MeshCollider.setBox(mur, ColliderLayer.CL_PHYSICS)
  }

  /*
    The vegetation merged in the tool: the trees by cell, the bushes in one piece.

    Forty-four trees and forty-three bushes were eighty-seven rendered objects, over a third
    of the decor, for ornament without a collider (measured 2 Sep). They never move relative
    to one another, so `tools/model/build-vegetation.py` merges them, one material each, the
    way the storeys are; the placement moved into the tool with them, since keeping it here
    AND there would have guaranteed drift.

    One object for all the trees was a mistake of its own: 64,182 triangles under a bounding
    box the size of the scene, and the client culls per object, so every frame drew every
    tree, the ones behind the camera included (the single biggest item of the scene, 29 % of
    the visible triangles on 7 Sep). The tool now writes one file per occupied 48 m cell,
    twelve of them, and lists them in `vegetation-clusters.ts`; each is a renderer the client
    drops when it is out of view. Twelve draw calls instead of one, against a mobile ceiling
    of 2,000 (769 in the whole scene on 7 Sep).

    While the festive dressing is on, snowy firs stand at the very same places, written by the
    same tool in the same cells (founder, 2 Dec 2026): 254 triangles a tree instead of 563.
  */
  for (const src of POSED_TREES) pose(src, 0, 0, 0, 1, 0)
  pose('assets/Models/vegetation-buissons.glb', 0, 0, 0, 1, 0)

  // Balloons: three bouquets around the plaza's fixtures, knee-high to head-high, and the
  // spiral high over the centre, the landmark you can see from any base's top floor.
  /*
    Les bouquets vivent DANS la place, a cent vingt degres l'un de l'autre.

    Ils etaient poses librement, et l'un d'eux se tenait a 2,12 m de l'axe du fuser: comme ils
    se posent sur un anneau de 1,7 m, le plus proche tombait a 0,42 m de l'axe, DANS un tambour
    qui fait 0,9 de rayon. Il masquait la machine et se mettait entre le joueur et sa cible.
    Deux autres debordaient de la place, sur du terrain constructible: le jour ou quelqu'un y
    pose sa base, les ballons se retrouvent dans son salon (proprietaire, 2 Sep).

    Donc ils tiennent sur une ellipse interieure, 13 sur 8,5, ou le bord d'un bouquet (1,7 m
    d'anneau plus 1,3 m de ballon) reste dans la place, ou chacun est a plus de neuf metres du
    fuser et du poste de raid, et a plus de quatre du tapis. Verifie par le calcul, pas a l'oeil.
  */
  const bouquets: Array<[number, number]> = [30, 150, 270].map((deg) => {
    const a = (deg * Math.PI) / 180
    return [CENTER.x + 13 * Math.cos(a), CENTER.z + 8.5 * Math.sin(a)] as [number, number]
  })
  for (const [bx, bz] of bouquets) {
    // A ring, not a dice roll: these shapes run up to two metres wide and a random jitter
    // of +/-1.1 m stacked them into each other (owner, 1 Sep). Three points 120 degrees
    // apart on a 1.7 m radius sit 2.9 m apart at worst, clear by construction, and the
    // staggered heights keep them from ever reading as a row from any side.
    const phase = alea() * 360
    for (let k = 0; k < 3; k++) {
      const a = ((phase + k * 120) * Math.PI) / 180
      pose(BALLONS[k % BALLONS.length], bx + Math.cos(a) * 1.7, 1.2 + k * 0.7 + alea() * 0.3, bz + Math.sin(a) * 1.7, 0.9 + alea() * 0.4, alea() * 360)
    }
  }
  if (FESTIVE) standGreatFir()
  pose(SPIRALE, CENTER.x, 27, CENTER.z, 1, 0, false)

  /*
    The street: one flat strip down the middle of the field, from wall to wall.

    Two rows of buildings do not read as a street on their own; what makes a street is the
    ground between them being a different ground. The reference does exactly this and nothing
    more: a bright carpet laid flat on plain grass, no kerb, no fence, no border, and it is the
    only thing separating public ground from private (its own in-game renders, read 1 Sep). It
    also matches what actually happens here now: a bought crate travels down this strip to its
    owner's door, in reach of anyone who wants to outbid it, so the strip is not decoration,
    it is the route.

    One entity, one material, no new texture, and no collider: it is a painted line, not a
    kerb, and players cross it constantly.
  */
  const rue = engine.addEntity()
  Transform.create(rue, {
    position: Vector3.create(CENTER.x, 0.03, CENTER.z),
    scale: Vector3.create(SCENE_SIDE, 0.06, LARGEUR_RUE)
  })
  MeshRenderer.setBox(rue)
  // The box's top face runs its u ACROSS the street (z): with the long count first, the
  // chessboard came out as 6 cm stripes 64 m long (30 Oct). Width first, length second.
  Material.setPbrMaterial(rue, streetMaterial(LARGEUR_RUE / 4, SCENE_SIDE / 4))

  /*
    Le trait au sol qui EST la regle qu'on ne peut pas construire ici.

    Une zone reservee qu'on ne voit pas est une zone ou le joueur se fait refuser sans
    comprendre. Un TRAIT, pas un disque: le disque plein cachait l'herbe du centre, et ce
    qu'on veut dire est "la limite est ici", pas "ce sol est autre". L'herbe reste donc
    visible dedans, et la place se lit comme une piste, ce qu'elle est.

    Un anneau n'est ni une primitive du moteur ni une texture a trous (l'alpha est cher sur
    un GPU de telephone, on l'evite partout ailleurs ici): c'est de la geometrie, un ruban
    de 1,5 m d'epaisseur constante, 256 triangles, un objet rendu, un materiau, aucune
    transparence. Genere par `tools/model/build-plaza-ring.py`, aux demi-axes de `PLAZA_A`
    et `PLAZA_B`: si ces deux nombres changent, le fichier se regenere, sinon le trait ment.

    Pose a huit centimetres, juste au-dessus de la rue qui monte a six, et sans collisionneur:
    c'est de la peinture, pas une bordure, et on la traverse en permanence.
  */
  const anneau = engine.addEntity()
  Transform.create(anneau, { position: Vector3.create(CENTER.x, 0.08, CENTER.z) })
  GltfContainer.create(anneau, { src: 'assets/toy/plaza-ring.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  GltfNodeModifiers.createOrReplace(anneau, {
    modifiers: [{
      path: '',
      castShadows: false,
      material: { material: { $case: 'pbr', pbr: streetMaterial(1, 1) } }
    }]
  })

  console.log('[CLIENT] decor: rim, treeline, bushes, balloons, street, plaza placed')
}
