/*
  Generates the merged storey models.

  Why this exists. The mobile client counts one MATERIAL per rendered object, and its budget is
  400 soft / 500 hard (`docs.decentraland.org/creator/build-for-mobile/develop/optimize-performance`).
  A storey built from SDK primitives is seventeen rendered objects of shell plus six pedestals,
  and sixteen bases put us at 1 542 measured, three times the hard limit. Boxes that share a
  colour and never move relative to each other do not need to be separate objects: merged into
  one mesh they are ONE rendered object, one material, one draw call.

  There is a second prize, read in the mobile client's own source
  (`godot-explorer`, `lib/src/content/gltf/common.rs` L358-363): every imported GLTF gets an
  automatic LOD chain built at import, 50% then 25% then 10% of its indices, switched by a
  screen-error threshold of 8 to 2 pixels depending on the graphics profile. SDK primitives get
  none of that. So merging does not only divide the draw calls, it hands the distant copies a
  triangle reduction we could not write ourselves.

  Colour is BAKED, one file per colour, rather than tinted at runtime. Runtime tinting of a
  loaded model goes through `GltfNodeModifiers`, which we have never confirmed works on the
  Godot mobile client, and a base's accent is its identity on the street: it cannot be the thing
  that silently fails on half the devices. The palette is bounded (eight owner accents plus one
  per skin), the geometry is a handful of boxes, so a file per colour costs a few kilobytes.

  Geometry is READ FROM THE SOURCE, never retyped: every dimension below comes out of
  `src/shared/schemas.ts` and every colour out of `src/client/toy.ts` and `src/shared/loot-table.ts`.
  A storey drawn from two descriptions is a storey that will disagree with itself.
*/
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const ROOT = path.join(__dirname, '..', '..')
/*
  `--far <dir>` writes, into <dir>, the accent and the climb as a base far away wears them (18 Dec
  2026): the same boxes at the same size under the same pictures, without what is a few
  centimetres deep: the cut edges, and the treads and posts of the climb. The corner stones stay:
  without them the towers' brick changed under the eye when a base passed from far to near
  (founder, 18 Dec). A storey is 2,912 triangles in full and the phone warns at a million for the
  whole scene; `tools/model/build-far-blocks.py` calls this and stacks the result.
*/
const FAR_AT = process.argv.indexOf('--far')
const FAR = FAR_AT >= 0
const OUT = FAR ? path.resolve(process.argv[FAR_AT + 1]) : process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'assets', 'Models')

function lire(fichier) { return fs.readFileSync(path.join(ROOT, fichier), 'utf8') }

/** A `export const NAME = <expression>` read straight out of the TypeScript, then evaluated. */
function constante(src, nom, portee) {
  const m = new RegExp(`(?:export )?const ${nom}\\s*=\\s*([^\\n]+?)\\s*(?://.*)?$`, 'm').exec(src)
  if (m === null) throw new Error(`constante introuvable: ${nom}`)
  const expr = m[1].replace(/\s*$/, '')
  return Function(...Object.keys(portee), `"use strict"; return (${expr})`)(...Object.values(portee))
}

const schemas = lire('src/shared/schemas.ts')
const toy = lire('src/client/toy.ts')
const loot = lire('src/shared/loot-table.ts')

const G = {}
G.BASE_SIDE = constante(schemas, 'BASE_SIDE', {})
G.FLOOR_HEIGHT = constante(schemas, 'FLOOR_HEIGHT', {})
G.RAMP_ANGLE = constante(schemas, 'RAMP_ANGLE', {})
G.RAMP_LENGTH = constante(schemas, 'RAMP_LENGTH', { FLOOR_HEIGHT: G.FLOOR_HEIGHT, RAMP_ANGLE: G.RAMP_ANGLE, Math })
G.WALL_THICKNESS = constante(schemas, 'WALL_THICKNESS', {})
G.WALL_HEIGHT = constante(schemas, 'WALL_HEIGHT', { FLOOR_HEIGHT: G.FLOOR_HEIGHT })
G.DOOR_WIDTH = constante(schemas, 'DOOR_WIDTH', {})
G.STAIRWELL_WIDTH = constante(schemas, 'STAIRWELL_WIDTH', {})
G.SLAB_THICKNESS = constante(schemas, 'SLAB_THICKNESS', {})
G.SLOTS_PER_FLOOR = constante(schemas, 'SLOTS_PER_FLOOR', {})

/** The pedestal grid, transcribed from `slotPosition` in schemas.ts. */
function slotPosition(slot) {
  const k = slot % G.SLOTS_PER_FLOOR
  const col = k % 3
  const rang = Math.floor(k / 3)
  const centreX = -G.STAIRWELL_WIDTH / 2
  const pasX = (G.BASE_SIDE - G.STAIRWELL_WIDTH) / 3.4
  const pasZ = G.BASE_SIDE / 4.4
  return { dx: centreX + (col - 1) * pasX, dz: -G.BASE_SIDE / 5 + rang * pasZ }
}

const COULEURS = {}
for (const nom of ['slab', 'socle', 'rail', 'ramp']) {
  const m = new RegExp(`\\b${nom}:\\s*'(#[0-9a-fA-F]{6})'`).exec(toy)
  if (m === null) throw new Error(`couleur introuvable: ${nom}`)
  COULEURS[nom] = m[1]
}
const ACCENTS = JSON.parse('[' + /const ACCENTS = \[([^\]]+)\]/.exec(toy)[1].replace(/'/g, '"') + ']')
const MUTATIONS = [...loot.matchAll(/\{ id:\s*(\d+),\s*name:\s*'([^']*)',\s*mult:[^,]+,\s*color:\s*'([^']*)'/g)]
  .filter((m) => m[3] !== '').map((m) => ({ id: Number(m[1]), color: m[3] }))

const GLASS = { r: 0.75, g: 0.9, b: 1.0, a: 0.22 }
/*
  Eclaire, sans emissif ni unlit, et c'est un choix mesure (2 Sep).

  Sur le profil graphique BAS, une dalle GLTF de la couleur exacte de la primitive qu'elle
  remplace sort a 55-65 % de sa luminosite; les montants verticaux, eux, concordent. Sur le
  profil MOYEN les couleurs concordent partout (proprietaire, a l'oeil). J'ai essaye
  `KHR_materials_unlit`, declare et reconnu: sans effet sur ce client. Et un `emissiveFactor`
  a 0,35 depasse la cible (135-160 %). Le profil bas assombrit TOUT GLTF, arbres compris, et
  les scenes de reference vivent avec: on ne compense pas ici, on garde la recette simple.
*/

// --- glTF plumbing -------------------------------------------------------------------------

function hex(h) {
  return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]
}

/** A box, optionally rotated about X, emitted as 24 vertices and 36 indices. */
/*
  MIROIR SUR X, applique a l'ecriture et a rien d'autre.

  glTF est droitier, le moteur est gaucher: l'importateur retourne X en convertissant. Nos
  ecrivains, eux, ecrivaient dans le repere du MOTEUR, donc tout ce qu'ils produisaient
  arrivait inverse. Invisible sur ce qui est symetrique (caisses, anneau, poteaux, vitres),
  flagrant sur ce qui ne l'est pas: la tremie de la dalle apparaissait a gauche quand la rampe
  posee par le CODE etait a droite, dans la meme piece (capture du proprietaire, 3 Sep, la
  seule experience qui tranchait). Les modeles tiers passent, eux, parce qu'ils sont ecrits
  pour glTF et non pour le moteur.

  On garde donc les coordonnees du MONDE dans tout l'outil, lisibles et comparables au code,
  et on ne retourne qu'au moment d'ecrire les octets. Une symetrie inverse aussi le sens des
  triangles, d'ou l'echange d'indices plus bas: sans lui toutes les faces seraient a l'envers.
*/
function boite(cx, cy, cz, sx, sy, sz, angleX, tuile, zone) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2
  const faces = [
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] }
  ]
  const c = Math.cos(((angleX ?? 0) * Math.PI) / 180)
  const s = Math.sin(((angleX ?? 0) * Math.PI) / 180)
  const tourne = (p) => (angleX ? [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c] : p)
  const pos = [], nor = [], uv = [], idx = []
  for (const f of faces) {
    const base = pos.length / 3
    const n = tourne(f.n)
    const coins = f.v.map((v) => { const p = tourne(v); return [p[0] + cx, p[1] + cy, p[2] + cz] })
    for (const p of coins) {
      // X NEGATIF: voir `MIROIR` en tete de fichier.
      pos.push(-p[0], p[1], p[2])
      nor.push(-n[0], n[1], n[2])
    }
    if (zone && ZONES[zone]) {
      // An atlas zone (fort atlas, see `FORT_ATLAS`): u runs along the face in metres, v covers
      // the zone's rows. Bricks are laid by HEIGHT within the storey, so the courses meet from
      // tower to jamb; a band zone spans its own box; a flat zone is one colour.
      const Z = ZONES[zone]
      const horiz = Math.abs(n[1]) > 0.5
      const [a] = Math.abs(n[0]) >= Math.abs(n[2]) ? [2] : [0]
      for (const p of coins) {
        const u = horiz ? 0.5 : p[a] / FORT_METRES
        let t
        if (horiz || Z.plat) t = 0.5
        else if (Z.parHauteur) t = 1 - Math.max(0, Math.min(1, p[1] / Z.parHauteur))
        else t = 1 - (p[1] - (cy - hy)) / (sy || 1)
        uv.push(u, (Z.r0 + 0.5 + t * (Z.r1 - Z.r0 - 1)) / FORT_ROWS)
      }
    } else if (tuile) {
      // Box mapping in metres: a face takes the two world axes it lies in, divided by the tile
      // size, so a pattern repeats at a fixed physical size and lines up from box to box.
      const [a, b] = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? [2, 1] : (Math.abs(n[1]) >= Math.abs(n[2]) ? [0, 2] : [0, 1])
      for (const p of coins) uv.push(p[a] / tuile, p[b] / tuile)
    } else {
      // Flat unit UVs per face. The materials carry no texture, but the importer expects the
      // attribute to exist: without TEXCOORD_0 the client accepted the file and drew nothing.
      uv.push(0, 1, 1, 1, 1, 0, 0, 0)
    }
    // Enroulement inverse avec X: une symetrie retourne les faces, il faut les remettre.
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }
  return { pos, nor, uv, idx }
}

/** Writes one .glb: one primitive per group, each group being every box that shares a colour. */
/*
  Un pixel blanc, embarque dans chaque fichier.

  Les modeles du depot qui s affichent (arbres, ballons) portent tous une `baseColorTexture`.
  Les miens n en avaient aucune, juste un `baseColorFactor`, et le client les acceptait sans
  jamais les dessiner ni les faire apparaitre dans sa repartition de contenu. Un pixel blanc
  suffit: en glTF la couleur finale est le facteur MULTIPLIE par la texture, donc un pixel
  blanc laisse la couleur exactement telle qu elle est ecrite, pour soixante-huit octets.
*/
/*
  Et ce pixel est CALCULE, plus jamais un litteral colle.

  Il etait ecrit en base64 dans le fichier, et son bloc IDAT portait un CRC faux: `5c9fcfd8`
  la ou le calcul donne `712f12ca`. Un decodeur strict refuse une image dont le CRC ne tombe
  pas juste, le materiau perd sa couleur de base, et le client dessine du NOIR. Tous les
  modeles d'etage sont sortis de cet outil, donc dalles, accents, escaliers et vitres etaient
  noirs depuis leur regeneration (proprietaire, 3 Sep, "l'escalier est tout noir"). Un octet
  de travers dans un blob opaque ne se voit pas a la relecture; une fonction qui construit le
  fichier et calcule ses sommes de controle, si.
*/
function crc32(donnees) {
  const table = []
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
    table[n] = c >>> 0
  }
  let crc = 0xFFFFFFFF
  for (const o of donnees) crc = table[(crc ^ o) & 0xFF] ^ (crc >>> 8)
  return (crc ^ 0xFFFFFFFF) >>> 0
}

function blocPng(type, donnees) {
  const t = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4); len.writeUInt32BE(donnees.length, 0)
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, donnees])), 0)
  return Buffer.concat([len, t, donnees, crc])
}

function pixelBlanc() {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1, 0)   // largeur
  ihdr.writeUInt32BE(1, 4)   // hauteur
  ihdr[8] = 8                // huit bits par canal
  ihdr[9] = 2                // couleur vraie, RGB
  const brut = Buffer.from([0, 255, 255, 255])   // octet de filtre, puis un pixel blanc
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    blocPng('IHDR', ihdr),
    blocPng('IDAT', zlib.deflateSync(brut)),
    blocPng('IEND', Buffer.alloc(0))
  ])
}

const PIXEL = pixelBlanc()

/** A square grey PNG, `size` pixels a side, each pixel's value (0..1) from `value(x, y)`. */
function greyTile(size, value) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3)
    for (let x = 0; x < size; x++) {
      const g = Math.round(255 * Math.max(0, Math.min(1, value(x, y))))
      row[1 + x * 3] = g; row[2 + x * 3] = g; row[3 + x * 3] = g
    }
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    blocPng('IHDR', ihdr),
    blocPng('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    blocPng('IEND', Buffer.alloc(0))
  ])
}

/*
  Moulded plastic for the plain bases' accents and climb: a seam every half metre and a lit
  edge, tinted by the owner's colour. Deliberately quieter than any skin pattern, so a skin
  still reads as the step up it is.
*/
const MOULDED_TILE = greyTile(64, (x, y) => {
  const e = Math.min(x % 32, 31 - (x % 32), y % 32, 31 - (y % 32))
  if (e < 1) return 0.8
  if (e < 3) return (x % 32) < 3 || (y % 32) < 3 ? 1.0 : 0.9
  return 0.96
})
const MOULDED_METRES = 1.0

/** An RGB PNG of any size, each pixel's [r, g, b] (0..255) from `rgb(x, y)`. */
function rgbPng(w, h, rgb) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const rows = []
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3)
    for (let x = 0; x < w; x++) { const c = rgb(x, y); row[1 + x * 3] = c[0]; row[2 + x * 3] = c[1]; row[3 + x * 3] = c[2] }
    rows.push(row)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    blocPng('IHDR', ihdr), blocPng('IDAT', zlib.deflateSync(Buffer.concat(rows))), blocPng('IEND', Buffer.alloc(0))
  ])
}

/** Reads an 8-bit RGB or RGBA PNG, not interlaced: the skin tiles. Returns its size and a wrapped `at(x, y)`. */
function readPng(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), type = buf[25]
  if (buf[24] !== 8 || (type !== 2 && type !== 6) || buf[28] !== 0) throw new Error('readPng: 8-bit RGB or RGBA, not interlaced, expected')
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, parts = []
  for (let o = 8; o < buf.length;) {
    const len = buf.readUInt32BE(o)
    if (buf.toString('ascii', o + 4, o + 8) === 'IDAT') parts.push(buf.subarray(o + 8, o + 8 + len))
    o += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)), px = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)], line = y * (stride + 1) + 1, row = y * stride
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[row + i - bpp] : 0, b = y > 0 ? px[row - stride + i] : 0, c = i >= bpp && y > 0 ? px[row - stride + i - bpp] : 0
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      px[row + i] = (raw[line + i] + pred) & 255
    }
  }
  const at = (x, y) => { const o = (((y % h) + h) % h) * stride + (((x % w) + w) % w) * bpp; return [px[o], px[o + 1], px[o + 2]] }
  return { w, h, at }
}

/*
  THE FORT ATLAS: a plain base is built in the rampart's own masonry (founder, 9 Dec 2026, boards
  validated: "s'inspirer du style de la muraille", "epaissir ce qui peut l'etre").

  One image per owner colour, because a storey's accent must stay ONE primitive, one material,
  one draw call: the draw calls are the budget this map runs out of first (1 049 of 1 100 with the
  whole field on screen, 19 Nov), triangles are not. So the three surfaces live in three bands of
  one picture, and every box says which band it wears:
  - `brick`: the rampart's cream courses (palette of tools/model/build-rampart.py), 4 m of
    height, laid by height in the storey so the courses run on from tower to jamb;
  - `frieze`: the rampart's chess band under its yellow coping, stretched over its box;
  - `accent`: the owner's colour, flat, on the caps, merlons and rails: what tells one base from
    another on the street.
  64 pixels a metre across, 4 m before it repeats, like the rampart.
*/
const FORT_METRES = 4.0
const FORT_ROWS = 512
const ZONES = {
  brick: { r0: 0, r1: 256, parHauteur: 4.0 },
  frieze: { r0: 256, r1: 320 },
  accent: { r0: 320, r1: 368 },
  accentEdge: { r0: 368, r1: 384, plat: true },
  gold: { r0: 384, r1: 400, plat: true },
  quoin: { r0: 400, r1: 424 },
  stoneEdge: { r0: 424, r1: 436, plat: true },
  iron: { r0: 436, r1: 456, plat: true },
  lamp: { r0: 472, r1: 488, plat: true },         // dark rows on both sides: its light must not spill
  rune: { r0: 496, r1: 512, plat: true }          // the accent's own colour, lit on a super base only (SUPER_GLOW)
}
/** The zone a cut edge wears, by the zone of its box: a brighter line, the way a worn edge catches light. */
const EDGE_OF = { brick: 'stoneEdge', quoin: 'stoneEdge', frieze: 'gold', accent: 'accentEdge', gold: 'gold', iron: 'iron', lamp: 'iron' }
const RAMPART = { cream: [242, 233, 216], mortar: [196, 182, 158], yellow: [255, 210, 63], yellowDark: [222, 168, 34], light: [240, 217, 181], dark: [181, 136, 99], frame: [122, 88, 58] }
const times = (col, k) => col.map((v) => Math.max(0, Math.min(255, Math.round(v * k))))
const toWhite = (col, k) => col.map((v) => Math.round(v + (255 - v) * k))
/**
 * A block of masonry, `x, y` inside it, `w, h` its size: lit along its upper and left edges, shaded
 * along the other two, and a few of them chipped at a corner. The light is painted because the cut
 * of a brick is far too small to be modelled on a wall this long.
 */
function masonry(x, y, w, h, seed) {
  const l = x, r = w - 1 - x, u = y, d = h - 1 - y
  if (seed % 5 === 0 && l + d < 4) return 0.80
  if (seed % 7 === 0 && r + u < 5) return 0.84
  if (u === 0 || l === 0) return 1.07
  if (d === 0 || r === 0) return 0.86
  return 1 - 0.05 * (y / h)
}
/*
  THE LEVEL OF FINISH (founder, 17 Dec 2026: the complexity of the textures, the shapes and the
  lights). The bricks are laid with their own light and wear, the bands have depth, every cap and
  merlon has its edges cut and lit, and the gate carries a shield and two lanterns. Same masonry,
  same colours, same footprint, and still one picture, one material, one draw call a storey.
*/
const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
/** How much of the bricks' own light and mortar a skin's pattern keeps: all of it hid the pattern. */
const MATTER_MASONRY = 0.7
/**
 * `stone` multiplies every course (the super base's dress and a skin's: the same wall in another
 * stone, the lamps kept). `matter(x, y)`, when a skin has a pattern, is the colour its bricks are
 * cut in: the courses keep their mortar and their light over it.
 */
function fortAtlas(hexa, stone = [1, 1, 1], matter = null) {
  const acc = hex(hexa).map((v) => Math.round(v * 255))
  const paint = fortPaint(acc)
  const cream = luminance(RAMPART.cream)
  return rgbPng(256, FORT_ROWS, (x, y) => {
    const c = paint(x, y)
    if ((y >= 320 && y < 384) || (y >= 464 && y < 496)) return c
    if (matter && y < 256) return times(matter(x, y), 1 + (luminance(c) / cream - 1) * MATTER_MASONRY)
    return c.map((v, i) => Math.round(v * stone[i]))
  })
}
function fortPaint(acc) {
  // A fixed shade per brick, so every atlas lays the same wall.
  const seedOf = (i, j) => Math.abs((i * 73856093) ^ (j * 19349663))
  return (x, y) => {
    if (y < 256) {
      const rang = Math.floor(y / 16), decal = (rang % 2) * 32
      const bx = (x + decal) % 64, by = y % 16, seed = seedOf(Math.floor((x + decal) / 64) % 4, rang)
      if (bx < 2 || by < 2) return by === 0 || bx === 0 ? times(RAMPART.mortar, 0.86) : RAMPART.mortar
      return times(RAMPART.cream, masonry(bx - 2, by - 2, 62, 14, seed) * (0.93 + (seed % 11) / 100))
    }
    if (y < 320) {
      const k = y - 256
      if (k < 5) return times(RAMPART.frame, k === 0 ? 0.7 : 1)
      if (k < 45) {                                // inlaid squares, each with its own lit edge
        const row = k < 25 ? 0 : 1, sy = (k - 5) % 20, sx = x % 32
        const base = (Math.floor(x / 32) + row) % 2 ? RAMPART.dark : RAMPART.light
        return times(base, sy === 0 || sx === 0 ? 1.1 : sy === 19 || sx === 31 ? 0.78 : 1 - 0.08 * (sy / 20))
      }
      if (k < 49) return times(RAMPART.yellowDark, 0.8 + 0.05 * (k - 45))
      const rivet = Math.hypot((x % 32) - 16, k - 56)
      if (rivet < 2.6) return k < 56 ? toWhite(RAMPART.yellow, 0.6) : times(RAMPART.yellowDark, 0.85)
      return k < 51 ? toWhite(RAMPART.yellow, 0.45) : times(RAMPART.yellow, 1.02 - 0.012 * (k - 51))
    }
    if (y < 368) return times(acc, 1.10 - 0.28 * (y - 320) / 48)
    if (y < 384) return toWhite(times(acc, 1.1), 0.30)
    if (y < 400) return toWhite(RAMPART.yellow, 0.25)
    if (y < 424) return times([250, 243, 228], masonry(x % 64, y - 400, 64, 24, 1))
    if (y < 436) return [255, 251, 240]
    if (y < 464) return [52, 56, 68]
    if (y < 496) return [255, 214, 120]
    return acc
  }
}
/** The fort's light: its lanterns, and nothing else. */
const FORT_GLOW = rgbPng(4, 64, (x, y) => (y >= 59 && y < 61 ? [255, 190, 90] : [0, 0, 0]))
/** A super base's light: its lanterns, and the runes cut in its towers (the atlas's last rows, zone `rune`). */
const SUPER_GLOW = rgbPng(4, 64, (x, y) => (y >= 59 && y < 61 ? [255, 190, 90] : y >= 62 ? [190, 140, 255] : [0, 0, 0]))

/*
  THE FLOOR ATLAS, the same idea for a storey's slab: stone paving in staggered flags of a metre,
  the slab's edge, and the footing the ground floor alone carries under its towers, darker toward
  the ground. Only there (founder, 17 Dec 2026): the towers are one file repeated at every storey,
  and a shade painted on them would come back at each floor.
*/
const FLOOR_ROWS = 256
const FLOOR_ZONES = { paving: { r0: 0, r1: 128 }, side: { r0: 128, r1: 160 }, foot: { r0: 160, r1: 224 }, footEdge: { r0: 224, r1: 256, plat: true } }
const FLOOR_ATLAS = rgbPng(256, FLOOR_ROWS, (x, y) => {
  // The slab used to be a bare factor, which glTF reads as linear light; a picture is read as sRGB.
  const stone = hex(COULEURS.slab).map((v) => Math.round(255 * v ** (1 / 2.2)))
  if (y < 128) {
    const row = Math.floor(y / 64), fx = (x + row * 32) % 64, fy = y % 64
    const seed = Math.abs((Math.floor((x + row * 32) / 64) % 4 * 73856093) ^ ((row + 3) * 19349663))
    if (fx < 2 || fy < 2) return times(stone, 0.82)
    const l = Math.min(fx - 2, fy - 2), d = Math.min(63 - fx, 63 - fy)
    return times(stone, (l === 0 ? 1.05 : d === 0 ? 0.90 : 0.98) * (0.97 + (seed % 5) / 100))
  }
  if (y < 160) return times(stone, 1.0 - 0.35 * (y - 128) / 32)
  if (y < 224) return times(RAMPART.cream, (x % 64 < 2 ? 0.75 : 1) * (0.96 - 0.50 * ((y - 160) / 64) ** 1.6))
  return [236, 227, 209]
})

// --- shapes with cut edges -------------------------------------------------------------------

const dominant = (n) => (Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2)
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((k) => k / l) }

/** Where a point of a box falls in an atlas. `n` is the face's normal, `box` its [centre y, height]. */
function zoneUv(zones, rows, name, p, n, box) {
  const Z = zones[name], flat = Math.abs(n[1]) > 0.5
  const u = flat && !Z.plat ? p[0] / FORT_METRES : (Math.abs(n[0]) >= Math.abs(n[2]) ? p[2] : p[0]) / FORT_METRES
  let t
  if (Z.plat) t = 0.5
  else if (flat) t = n[1] > 0 ? 0.12 : 0.95
  else if (Z.parHauteur) t = 1 - Math.max(0, Math.min(1, p[1] / Z.parHauteur))
  else t = 1 - (p[1] - (box[0] - box[1] / 2)) / (box[1] || 1)
  return [u, (Z.r0 + 1 + Math.max(0, Math.min(1, t)) * (Z.r1 - Z.r0 - 2)) / rows]
}
/** A pattern laid in metres, on the two axes a face lies in. */
function metreUv(size, p, n) {
  const k = dominant(n)
  return k === 0 ? [p[2] / size, p[1] / size] : k === 1 ? [p[0] / size, p[2] / size] : [p[0] / size, p[1] / size]
}

/** A mesh being built in the world's frame. X is flipped on the way out, see `MIROIR`. */
class Piece {
  /** `dress`: { zones, rows } for an atlas, { metres } for a pattern. `lite`: no edge is cut. */
  constructor(dress, lite = false) { this.dress = dress; this.lite = lite; this.pos = []; this.nor = []; this.uv = []; this.idx = [] }
  place(name, p, n, box) { return this.dress.zones ? zoneUv(this.dress.zones, this.dress.rows, name, p, n, box) : metreUv(this.dress.metres, p, n) }
  add(p, n, uv) { this.pos.push(-p[0], p[1], p[2]); this.nor.push(-n[0], n[1], n[2]); this.uv.push(...uv); return this.pos.length / 3 - 1 }
  /** Wound so that the face looks the way its normals do, in the file's own frame. */
  tri(a, b, c) {
    const P = (i) => this.pos.slice(i * 3, i * 3 + 3), N = (i) => this.nor.slice(i * 3, i * 3 + 3)
    const [p, q, r] = [P(a), P(b), P(c)], u = q.map((v, k) => v - p[k]), v = r.map((w, k) => w - p[k])
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const n = [a, b, c].map(N).reduce((s, m) => s.map((w, k) => w + m[k]), [0, 0, 0])
    this.idx.push(...(x[0] * n[0] + x[1] * n[1] + x[2] * n[2] >= 0 ? [a, b, c] : [a, c, b]))
  }
  polygon(points, n, uvs) {
    const q = points.map((p, k) => this.add(p, n, uvs[k]))
    for (let k = 1; k < q.length - 1; k++) this.tri(q[0], q[k], q[k + 1])
  }
  /**
   * A box of a zone. `bevel` cuts its edges: the cuts keep the normals of the faces they join, so
   * they read as rounded, and wear the zone's bright line. `hidden` names faces nobody sees
   * (['-y'], ['+y', '-z']), which are not written.
   */
  box(cx, cy, cz, sx, sy, sz, zone, { bevel = 0, hidden = [], tilt = 0 } = {}) {
    const h = [sx / 2, sy / 2, sz / 2], b = this.lite ? 0 : Math.min(bevel, ...h.map((v) => v * 0.8)), at = [cx, cy, cz]
    const co = Math.cos(tilt * Math.PI / 180), si = Math.sin(tilt * Math.PI / 180)
    const turn = (p) => [p[0], p[1] * co - p[2] * si, p[1] * si + p[2] * co]
    const gone = (ax, s) => hidden.includes((s > 0 ? '+' : '-') + 'xyz'[ax])
    const local = (s, ax) => s.map((v, k) => v * (k === ax ? h[k] : h[k] - b))
    const world = (p) => turn(p).map((v, k) => v + at[k])
    const normal = (s, ax) => s.map((v, k) => (k === ax ? v : 0))
    // `uvAx`: the face whose projection the pattern is read from; a face's own by default.
    const put = (s, ax, name, uvAx = ax) => {
      const n = normal(s, ax), q = world(local(s, ax))
      // A pattern is read before the tilt, so it lies straight along a ramp.
      return this.add(q, turn(n), this.place(name, this.dress.zones || tilt === 0 ? q : local(s, ax), normal(s, uvAx), [cy, sy]))
    }
    for (let ax = 0; ax < 3; ax++) {
      const [u, v] = [0, 1, 2].filter((k) => k !== ax)
      for (const side of [-1, 1]) {
        if (gone(ax, side)) continue
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const s = [0, 0, 0]; s[ax] = side; s[u] = a; s[v] = c; return put(s, ax, zone) })
        this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3])
      }
    }
    if (b <= 0) return
    const edge = EDGE_OF[zone] ?? (zone === 'foot' ? 'footEdge' : zone), rim = new Map()
    const corner = (s, ax) => { const k = s.join() + ax; if (!rim.has(k)) rim.set(k, put(s, ax, edge)); return rim.get(k) }
    /*
      A skin's pattern is box-mapped in metres, each face from its own side. A cut's two long
      edges belong to two faces, so its four corners read the pattern from two projections at
      once: across five centimetres the whole length of the bar was crammed in a diagonal, up to
      540 times the pattern's scale, and every rail and cap of a patterned skin wore a band of
      stripes along its edges (founder's capture, Galaxy, 23 Dec 2026: « on dirait de la vitre qui
      englobe la poutre »). A cut now reads the pattern from ONE face, the one it leaves, so it
      continues that face. The atlas of a plain base maps a cut to its zone's bright line, which
      the projection does not change, so it keeps its shared corners.
    */
    const pattern = !this.dress.zones
    for (let ax = 0; ax < 3; ax++) {
      const [u, v] = [0, 1, 2].filter((k) => k !== ax)
      for (const a of [-1, 1]) for (const c of [-1, 1]) {
        if (gone(u, a) || gone(v, c)) continue
        const lo = [0, 0, 0], hi = [0, 0, 0]
        lo[ax] = -1; hi[ax] = 1; lo[u] = hi[u] = a; lo[v] = hi[v] = c
        const q = pattern
          ? [put(lo, u, edge, u), put(hi, u, edge, u), put(hi, v, edge, u), put(lo, v, edge, u)]
          : [corner(lo, u), corner(hi, u), corner(hi, v), corner(lo, v)]
        this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3])
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      if (gone(0, x) || gone(1, y) || gone(2, z)) continue
      const s = [x, y, z]
      if (pattern) this.tri(put(s, 0, edge, 0), put(s, 1, edge, 0), put(s, 2, edge, 0))
      else this.tri(corner(s, 0), corner(s, 1), corner(s, 2))
    }
  }
  /** A flat shape facing +z, given as (x, y) points around (cx, cy), `deep` thick. */
  plaque(cx, cy, z, points, deep, zone) {
    const n = [0, 0, 1], box = [cy, 1], edge = EDGE_OF[zone] ?? zone
    this.polygon(points.map(([x, y]) => [cx + x, cy + y, z + deep]), n, points.map(([x, y]) => this.place(zone, [cx + x, cy + y, z + deep], n, box)))
    points.forEach(([x0, y0], k) => {
      const [x1, y1] = points[(k + 1) % points.length]
      let out = unit([y1 - y0, x0 - x1, 0]); if (out[0] * (x0 + x1) + out[1] * (y0 + y1) < 0) out = out.map((v) => -v)
      const q = [[cx + x0, cy + y0, z], [cx + x1, cy + y1, z], [cx + x1, cy + y1, z + deep], [cx + x0, cy + y0, z + deep]]
      this.polygon(q, out, q.map((p) => this.place(edge, p, out, box)))
    })
  }
}

function ecrire(nomFichier, groupes) {
  const bin = []          // float and short payload, assembled at the end
  const bufferViews = [], accessors = [], materials = [], primitives = []
  // Every image in the file, each once: the tiles of the textured groups, and the white pixel
  // only when a plain group needs it. The phone counts every image, so none is embedded idle.
  const pngs = []
  const image = (png) => { const i = pngs.indexOf(png); return i >= 0 ? i : pngs.push(png) - 1 }
  let octets = 0
  const aligner = () => { while (octets % 4 !== 0) { bin.push({ pad: 1 }); octets += 1 } }

  for (const g of groupes) {
    const { pos, nor, uv, idx } = g.piece ?? { pos: [], nor: [], uv: [], idx: [] }
    for (const b of g.boites ?? []) {
      const d = boite(b[0], b[1], b[2], b[3], b[4], b[5], b[6], g.tuile, g.atlas ? b[7] : undefined)
      const base = pos.length / 3
      pos.push(...d.pos); nor.push(...d.nor); uv.push(...d.uv)
      for (const i of d.idx) idx.push(i + base)
    }
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (pos[i + k] < min[k]) min[k] = pos[i + k]
        if (pos[i + k] > max[k]) max[k] = pos[i + k]
      }
    }
    aligner()
    bufferViews.push({ buffer: 0, byteOffset: octets, byteLength: pos.length * 4, target: 34962 })
    bin.push({ f32: pos }); octets += pos.length * 4
    const aPos = accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max }) - 1
    aligner()
    bufferViews.push({ buffer: 0, byteOffset: octets, byteLength: nor.length * 4, target: 34962 })
    bin.push({ f32: nor }); octets += nor.length * 4
    const aNor = accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: nor.length / 3, type: 'VEC3' }) - 1
    aligner()
    bufferViews.push({ buffer: 0, byteOffset: octets, byteLength: uv.length * 4, target: 34962 })
    bin.push({ f32: uv }); octets += uv.length * 4
    const aUv = accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: uv.length / 2, type: 'VEC2' }) - 1
    aligner()
    bufferViews.push({ buffer: 0, byteOffset: octets, byteLength: idx.length * 2, target: 34963 })
    bin.push({ u16: idx }); octets += idx.length * 2
    const aIdx = accessors.push({ bufferView: bufferViews.length - 1, componentType: 5123, count: idx.length, type: 'SCALAR' }) - 1

    const c = g.couleur
    const iAlbedo = image(g.albedo ?? PIXEL)
    const mat = {
      name: g.nom,
      pbrMetallicRoughness: {
        baseColorFactor: [c[0], c[1], c[2], c[3] ?? 1],
        baseColorTexture: { index: iAlbedo },
        metallicFactor: g.metallique ?? 0,
        roughnessFactor: g.rugosite ?? 0.55
      }
    }
    if (g.lueur) {
      mat.emissiveTexture = { index: image(g.lueur) }
      mat.emissiveFactor = g.emissif ?? [1, 1, 1]
    }
    if ((c[3] ?? 1) < 1) { mat.alphaMode = 'BLEND'; mat.doubleSided = true }
    materials.push(mat)
    primitives.push({ attributes: { POSITION: aPos, NORMAL: aNor, TEXCOORD_0: aUv }, indices: aIdx, material: materials.length - 1 })
  }

  // The images, at the tail of the buffer: the pixel shared by the plain materials, then the
  // tiles. A tile is filtered with mipmaps (it repeats every metre and is seen from the plaza
  // edge); the pixel needs none.
  const images = [], textures = []
  for (const png of pngs) {
    aligner()
    bufferViews.push({ buffer: 0, byteOffset: octets, byteLength: png.length })
    bin.push({ brut: png })
    octets += png.length
    images.push({ bufferView: bufferViews.length - 1, mimeType: 'image/png' })
    textures.push({ sampler: png === PIXEL ? 0 : 1, source: images.length - 1 })
  }

  const total = octets
  const buf = Buffer.alloc(total)
  let o = 0
  for (const part of bin) {
    if (part.pad) { o += 1; continue }
    if (part.f32) { for (const v of part.f32) { buf.writeFloatLE(v, o); o += 4 } }
    if (part.u16) { for (const v of part.u16) { buf.writeUInt16LE(v, o); o += 2 } }
    if (part.brut) { part.brut.copy(buf, o); o += part.brut.length }
  }
  const json = Buffer.from(JSON.stringify({
    asset: { version: '2.0', generator: 'base-war storey builder' },
    scene: 0, scenes: [{ name: 'Scene', nodes: [0] }],
    nodes: [{ mesh: 0, name: path.basename(nomFichier, '.glb') }],
    meshes: [{ primitives }],
    images,
    samplers: [{ magFilter: 9729, minFilter: 9729, wrapS: 10497, wrapT: 10497 }, { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    textures,
    materials, accessors, bufferViews, buffers: [{ byteLength: total }]
  }), 'utf8')
  const jsonPad = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
  const binPad = Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, 0)])
  const taille = 12 + 8 + jsonPad.length + 8 + binPad.length
  const out = Buffer.alloc(taille)
  out.write('glTF', 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(taille, 8)
  out.writeUInt32LE(jsonPad.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jsonPad.copy(out, 20)
  out.writeUInt32LE(binPad.length, 20 + jsonPad.length)
  out.writeUInt32LE(0x004e4942, 24 + jsonPad.length); binPad.copy(out, 28 + jsonPad.length)
  fs.mkdirSync(path.dirname(nomFichier), { recursive: true })
  fs.writeFileSync(nomFichier, out)
  return out.length
}

// --- the storey ----------------------------------------------------------------------------

const c = G.BASE_SIDE, h = G.WALL_HEIGHT, ep = G.WALL_THICKNESS
const rdx = G.BASE_SIDE / 2 - G.STAIRWELL_WIDTH / 2
const course = G.RAMP_LENGTH * Math.cos((G.RAMP_ANGLE * Math.PI) / 180)
const bande = c / 2 - G.STAIRWELL_WIDTH / 2
const finPalier = course / 2 + 2.4
const finArriere = -1.2
const rampeX = G.STAIRWELL_WIDTH - 0.3

/*
  The shell: slab, stairwell strip, pedestals. The landing belongs to the storey it lands ON.

  A ramp is hidden on the top storey, because it would climb to nothing, and so is its landing.
  Two pieces that hide at different moments cannot share a mesh, so the ramp lives in its own
  model. The landing is subtler: it sits at the level of the storey ABOVE, and is shown exactly
  when that storey exists, which is the same thing as saying it belongs to that storey's own
  shell. Moving it there costs nothing and removes a piece that would otherwise have to hide.
*/
function shellBoxes(ground) {
  const b = [
    [-G.STAIRWELL_WIDTH / 2, G.SLAB_THICKNESS / 2, 0, c - G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c]
  ]
  if (ground) {
    b.push([bande, G.SLAB_THICKNESS / 2, 0, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c])
  } else {
    b.push([bande, G.SLAB_THICKNESS / 2, (-c / 2 + finArriere) / 2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, finArriere + c / 2])
    b.push([bande, G.SLAB_THICKNESS / 2, (finPalier + c / 2) / 2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c / 2 - finPalier])
    // The landing left behind by the ramp climbing from the storey below.
    b.push([rdx, G.SLAB_THICKNESS / 2, course / 2 + 1.2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, 2.4])
  }
  return b
}

/** The slab, paved: its faces are cut into rows of two metres, so the flags repeat inside one atlas zone. */
function shell(ground) {
  const m = new Piece({ zones: FLOOR_ZONES, rows: FLOOR_ROWS })
  const lie = (v) => (1 + v * 126) / FLOOR_ROWS
  for (const [cx, cy, cz, sx, sy, sz] of shellBoxes(ground)) {
    const [x0, x1, z0, z1] = [cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2]
    for (const side of [1, -1]) {
      for (let a = z0; a < z1 - 1e-6;) {
        const row = Math.floor(a / 2 + 1e-6) * 2, b = Math.min(z1, row + 2), y = cy + side * sy / 2
        m.polygon([[x0, y, a], [x1, y, a], [x1, y, b], [x0, y, b]], [0, side, 0],
          [[x0, a], [x1, a], [x1, b], [x0, b]].map(([x, z]) => [x / FORT_METRES, lie((z - row) / 2)]))
        a = b
      }
    }
    m.box(cx, cy, cz, sx, sy, sz, 'side', { hidden: ['+y', '-y'] })
  }
  if (ground) {
    // The footings, on the ground floor alone: what the fort stands on.
    const high = 0.42
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * c / 2, high / 2, sz * c / 2, TOUR + 0.26, high, TOUR + 0.26, 'foot', { bevel: 0.05, hidden: ['-y'] })
    for (const sx of [-1, 1]) m.box(sx * (G.DOOR_WIDTH + GATE_W) / 2, high / 2, c / 2, GATE_W - 0.02, high, 0.95, 'foot', { bevel: 0.05, hidden: ['-y'] })
  }
  return m
}

/*
  The climb: the ramp and its two sides, AROUND THE ORIGIN and with no slope baked in.

  It used to be written at its final place, offset and rotation included, while the collider a
  player walks on was placed apart by `plots.ts` with its own sums. Two objects, two paths, so two
  possible places: the owner saw the ramp drawn on one side of the room and the walkable one on the
  other (3 Sep). The model is centred on nothing now: the entity carries position and slope, and the
  collider is its CHILD.

  Its detail (founder, 17 Dec 2026): treads across the ramp, posts along the sides and a rounded
  handrail. The treads are 2 cm proud of a collider that stays flat, less than a foot shows.
*/
function climb(dress, lite = false) {
  const SIDE_H = 1.1, m = new Piece(dress, lite), L = G.RAMP_LENGTH
  m.box(0, 0, 0, rampeX, 0.18, L, 'accent')
  const treads = lite ? 0 : Math.floor(L / 0.5)
  for (let k = 0; k < treads; k++) m.box(0, 0.10, (k + 0.5) * L / treads - L / 2, rampeX - 0.14, 0.04, 0.10, 'accent', { bevel: 0.012, hidden: ['-y'] })
  for (const side of [-1, 1]) {
    const x = side * (rampeX / 2 - 0.03)
    m.box(x, (SIDE_H + 0.10) / 2, 0, 0.05, SIDE_H - 0.08, L, 'accent')
    m.box(x, SIDE_H + 0.05, 0, 0.12, 0.09, L, 'accent', { bevel: 0.03 })
    for (let k = 0; k < 5 && !lite; k++) m.box(x, (SIDE_H + 0.10) / 2, (k / 4 - 0.5) * (L - 0.14), 0.10, SIDE_H - 0.06, 0.12, 'accent', { bevel: 0.02, hidden: ['+y'] })
  }
  return m
}

function socles() {
  return Array.from({ length: G.SLOTS_PER_FLOOR }, (_, k) => {
    const d = slotPosition(k)
    return [d.dx, G.SLAB_THICKNESS + 0.225, d.dz, 0.45, 0.45, 0.45]
  })
}

function vitres() {
  /*
    The panes stop under the rail, for the reason they stop beside the jambs.

    The rails of the fort (9 Dec 2026) run along the top of every wall, from h - RAIL_H to h, and
    the glass still rose to h inside them: its top face and the rail's top face were one plane,
    10.75 m2 a storey, so the roof edge of every base shimmered like a veil seen from above
    (playtest, 22 Dec 2026: « comme si 2 surfaces etait superposées et ca fait un voile qui
    gresille »). The rail is opaque and covers that strip of glass anyway, so the glass now ends
    four centimetres INSIDE the rail: not at its underside, where the pane's top and the rail's
    bottom would be one plane again, seen from below. Its foot was in a plane too, the underside
    of the slab it stands on, so the whole pane rises by the same four centimetres and starts
    inside the slab. Both ends are buried; no face of the glass lies on any other.
    `tools/tests/coplanar.test.ts` keeps it so.
  */
  const TUCK = 0.04
  const vh = h - RAIL_H, vy = TUCK + vh / 2
  return [
    [0, vy, -c / 2, c, vh, ep],
    [-c / 2, vy, 0, ep, vh, c],
    [c / 2, vy, 0, ep, vh, c],
    // Beside the doorway the pane stops where the jamb starts, and not a centimetre later.
    // It ran all the way to the opening's edge, so each 18 cm jamb of `accent()` sat INSIDE
    // the glass over the full four metres, front and back faces exactly coplanar with it:
    // z-fighting down both sides of every door, plus the tint doubled over the bar (owner,
    // 7 Sep, "les encadrements rentrent en collision avec les vitres"). Cut back by JAMBE,
    // the frame occupies glass-free space and the two meet flush.
    [-(c + G.DOOR_WIDTH + 2 * JAMBE) / 4, vy, c / 2, (c - G.DOOR_WIDTH) / 2 - JAMBE, vh, ep],
    [(c + G.DOOR_WIDTH + 2 * JAMBE) / 4, vy, c / 2, (c - G.DOOR_WIDTH) / 2 - JAMBE, vh, ep]
  ]
}

/**
 * The doorway's whole frame, and four corner posts: the base's colour on the parts that never hide.
 *
 * It was a lintel alone, a 30 cm bar over the opening and nothing down the sides, so from the
 * street the door read as a gap in a wall rather than a way in (tester, 6 Sep). The frame now
 * follows the opening all the way round, and it is THINNER for it: 18 cm instead of 30, because
 * a frame that traces three sides carries the shape on its own and does not need weight to be
 * seen. Two jambs and a lintel, each just outside the opening so the passage keeps its width.
 */
const JAMBE = 0.18
/*
  THE FORT (founder, 9 Dec 2026). Every storey carries the same pieces; on an upper storey what
  stands above the roof line of the one below is buried in the next tower or jamb, so only the top
  storey shows its crown, and the collars read as the rampart's bands, one a storey.
  - Towers: 0.9 m square at the four corners (the posts were 0.28), brick, with a frieze collar
    under the storey's top and an accent cap; four merlons on the cap, inside the next tower's
    footprint so they only show at the top.
  - The gate: brick jambs 0.6 m wide on each side of the 2 m opening (the passage keeps its
    width), a frieze lintel at 3.2 m, an accent cap and two merlons over the jambs.
  - Rails: an accent band along the top of every wall, between the towers and up to the gate.
  All of it within the plinth (PLINTH_SIDE, 15.6 m): the towers reach 7.5 m from the centre.
  No collider: the walls already have theirs, and the gate's inner edges are the opening's.
*/
const TOUR = 0.9
const COL_H = 0.4
const MERLON = 0.32
const GATE_W = 0.6
const LINTEAU_BAS = 3.2
const RAIL_H = 0.32
const RAIL_EP = 0.36
/*
  THE RUNES of a super base (founder, 23 Dec 2026: a stacked super base's lower floors were « juste
  avec les mems briques sans rien d'autre de different avec les bases normales que la couleur un
  peu violette »; shown on a picture, then « go »). On the two outward faces of each corner tower,
  a rune of light at mid height: a stem, two ticks and a dot, a hand's depth proud of the brick,
  in the bare middle of the face between the corner stones. Part of the tower's own model, so
  every floor carries them and they cost no material and no draw; a far base has none.
*/
const RUNE_FOOT = 1.35
const RUNE_HEIGHT = 1.3
const RUNE_STROKE = 0.075
const RUNE_TICK = 0.13
const RUNE_PROUD = 0.03
const RUNE_SHAPES = [[[0.24, -1], [0.62, 1]], [[0.30, 1], [0.72, 1]], [[0.20, -1], [0.50, -1]]]
function runes(m) {
  let n = 0
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const onX of [true, false]) {
        // The face looking out along x, or the one looking out along z, of this tower.
        const out = (onX ? sx : sz) * (c / 2 + TOUR / 2 + RUNE_PROUD / 2 - 0.01)
        const mid = (onX ? sz : sx) * c / 2
        const inward = onX ? (sx > 0 ? '-x' : '+x') : (sz > 0 ? '-z' : '+z')
        const part = (along, y, length, height) => {
          const depth = RUNE_PROUD + 0.02
          if (onX) m.box(out, y, mid + along, depth, height, length, 'rune', { hidden: [inward] })
          else m.box(mid + along, y, out, length, height, depth, 'rune', { hidden: [inward] })
        }
        part(0, RUNE_FOOT + RUNE_HEIGHT / 2, RUNE_STROKE, RUNE_HEIGHT)
        for (const [up, side] of RUNE_SHAPES[n % RUNE_SHAPES.length]) part(side * (RUNE_STROKE + RUNE_TICK) / 2, RUNE_FOOT + up * RUNE_HEIGHT, RUNE_TICK, RUNE_STROKE)
        part(0, RUNE_FOOT + RUNE_HEIGHT + 0.14, RUNE_STROKE * 1.3, RUNE_STROKE * 1.3)
        n += 1
      }
    }
  }
}
function fort(dress, plain, lite = false, runed = false) {
  const m = new Piece(dress, lite)
  // Far away, the faces one part buries in the next are not written either.
  const buried = (...faces) => (lite ? faces : [])
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * c / 2, z = sz * c / 2
      m.box(x, (h - COL_H) / 2, z, TOUR, h - COL_H, TOUR, 'brick', { hidden: ['+y', '-y'] })
      // Corner stones, one course in four, a little proud. They start above the crown of the tower below.
      for (const y of [1.0, 2.0, 3.0]) for (const a of [-1, 1]) for (const b of [-1, 1]) {
        m.box(x + a * (TOUR / 2 - 0.125), y, z + b * (TOUR / 2 - 0.125), 0.33, 0.48, 0.33, 'quoin', { hidden: [a > 0 ? '-x' : '+x', b > 0 ? '-z' : '+z'] })
      }
      m.box(x, h - COL_H / 2, z, TOUR + 0.12, COL_H, TOUR + 0.12, 'frieze', { bevel: 0.025, hidden: buried('+y') })
      // The caps reach 2 cm down into what they cap: their underside at h was the plane of the next
      // storey's ceiling, a cream face and an accent one fighting along the overhang (22 Dec 2026).
      m.box(x, h + 0.09, z, TOUR + 0.1, 0.22, TOUR + 0.1, 'accent', { bevel: 0.045, hidden: buried('-y') })
      for (const mx of [-1, 1]) for (const mz of [-1, 1]) m.box(x + mx * 0.27, h + 0.2 + 0.22, z + mz * 0.27, MERLON, 0.44, MERLON, 'accent', { bevel: 0.05, hidden: ['-y'] })
    }
  }
  // The gate, on the front wall (+z), around the opening.
  const jx = G.DOOR_WIDTH / 2 + GATE_W / 2, gw = G.DOOR_WIDTH + 2 * GATE_W, front = c / 2
  for (const sx of [-1, 1]) m.box(sx * jx, LINTEAU_BAS / 2, front, GATE_W, LINTEAU_BAS, 0.75, 'brick', { hidden: ['+y', '-y'] })
  m.box(0, (LINTEAU_BAS + h) / 2, front, gw, h - LINTEAU_BAS, 0.8, 'frieze', { bevel: 0.03 })
  m.box(0, h + 0.09, front, gw + 0.2, 0.22, 0.9, 'accent', { bevel: 0.045 })
  for (const sx of [-1, 1]) m.box(sx * jx, h + 0.2 + 0.22, front, 0.5, 0.44, 0.56, 'accent', { bevel: 0.05, hidden: ['-y'] })
  if (plain) {
    // The owner's shield over the door, rimmed in gold, and a lantern on each side of it. A skin
    // keeps its own matter on every part, so it has neither.
    const shield = (k) => [[-0.30, 0.31], [0.30, 0.31], [0.30, -0.02], [0.17, -0.24], [0, -0.36], [-0.17, -0.24], [-0.30, -0.02]].map(([x, y]) => [x * k, y * k])
    const y = (LINTEAU_BAS + h) / 2 + 0.02
    m.plaque(0, y, front + 0.40, shield(1), 0.05, 'gold')
    m.plaque(0, y, front + 0.45, shield(0.78), 0.03, 'accent')
    for (const sx of [-1, 1]) {
      const x = sx * jx, z = front + 0.375 + 0.16
      if (!lite) m.box(x, 2.62, front + 0.375 + 0.09, 0.07, 0.07, 0.18, 'iron', { hidden: ['-z'] })
      m.box(x, 2.53, z, 0.27, 0.06, 0.27, 'iron', { bevel: 0.025 })
      m.box(x, 2.36, z, 0.19, 0.28, 0.19, 'lamp', { hidden: ['+y', '-y'] })
      m.box(x, 2.20, z, 0.23, 0.05, 0.23, 'iron', { bevel: 0.02 })
    }
  }
  // Rails between the towers; the front one stops at the gate.
  const long = c - TOUR, rail = { bevel: 0.05 }
  m.box(0, h - RAIL_H / 2, -c / 2, long, RAIL_H, RAIL_EP, 'accent', { ...rail, hidden: buried('+x', '-x') })
  m.box(c / 2, h - RAIL_H / 2, 0, RAIL_EP, RAIL_H, long, 'accent', { ...rail, hidden: buried('+z', '-z') })
  m.box(-c / 2, h - RAIL_H / 2, 0, RAIL_EP, RAIL_H, long, 'accent', { ...rail, hidden: buried('+z', '-z') })
  const bout = (c / 2 - TOUR / 2) - gw / 2
  for (const sx of [-1, 1]) m.box(sx * (gw / 2 + bout / 2), h - RAIL_H / 2, c / 2, bout, RAIL_H, RAIL_EP, 'accent', rail)
  if (runed && !lite) runes(m)
  return m
}

/*
  The kerb a skinned base stands in: a low square rim just outside the plinth, cut from the
  same material as the skin's accent, so a Gold base is ringed with the same gold as its
  pillars (owner, 4 Sep: "a solid frame in the real gold, like the base"). Four bars, one
  mesh, one rendered object.
*/
const KERB_GAP = 0.9      // from the wall line to the kerb's inner face: clears the plinth's overhang
const KERB_WIDTH = 0.6
const KERB_HEIGHT = 0.32
function cadre() {
  const inner = c / 2 + KERB_GAP
  const mid = inner + KERB_WIDTH / 2
  const long = 2 * (inner + KERB_WIDTH)
  const y = KERB_HEIGHT / 2
  return [
    [0, y, mid, long, KERB_HEIGHT, KERB_WIDTH],
    [0, y, -mid, long, KERB_HEIGHT, KERB_WIDTH],
    [mid, y, 0, KERB_WIDTH, KERB_HEIGHT, long - 2 * KERB_WIDTH],
    [-mid, y, 0, KERB_WIDTH, KERB_HEIGHT, long - 2 * KERB_WIDTH]
  ]
}

let n = 0, octetsTotal = 0
/*
  A skin is a SURFACE, not only a colour. Every skin was matte plastic, so a Gold base was
  a yellow base (owner, 4 Sep). Metal for the metals, glass for the gem, satin for the dark
  ones; the walls still emit nothing, the light on them is the light of the venue.
*/
const SURFACE = {
  1: { metallique: 0.9, rugosite: 0.28 },   // Gold
  2: { metallique: 0.3, rugosite: 0.05 },   // Diamond
  3: { metallique: 0.1, rugosite: 0.5 },    // Blood
  4: { metallique: 0, rugosite: 0.4 },      // Candy
  5: { metallique: 0.1, rugosite: 0.6 },    // Lava
  6: { metallique: 0.4, rugosite: 0.3 },    // Galaxy
  7: { metallique: 0.2, rugosite: 0.35 },   // Yin Yang
  8: { metallique: 0, rugosite: 0.3 },      // Radioactive
  9: { metallique: 0.15, rugosite: 0.7 },   // Cursed
  10: { metallique: 0.6, rugosite: 0.2 },   // Divine
  11: { metallique: 0.3, rugosite: 0.25 }   // Rainbow
}
/*
  A skin with a PATTERN, not only a surface: the crust, veins, sky or mesh its own pieces wear,
  from the tiles build-skin-tiles.py writes, box-mapped in metres on the accent, the climb and
  the kerb, and since 24 Dec 2026 laid in the fort's bricks instead (`SKIN_DRESS`): the kerb
  alone is still box-mapped. The glass keeps its wash. Where an albedo tile carries the colour, the base factor
  is white; the Cyber base stays its dark teal under the lit mesh. Cost on the phone: no
  material and no rendered object beyond what a skin already costs, two images per skin file.
*/
const TUILES = path.join(__dirname, 'source', 'skin-tiles')
const tuilesLues = {}
const tuile = (nom) => (tuilesLues[nom] ??= fs.readFileSync(path.join(TUILES, `${nom}.png`)))
const MOTIFS = {
  5: { tuile: 3.6, albedo: 'skin-5-albedo', lueur: 'skin-5-glow', emissif: [0.8, 0.8, 0.8] },       // Lava
  9: { tuile: 1.8, albedo: 'skin-9-albedo', lueur: 'skin-9-glow', emissif: [0.35, 0.35, 0.35] },    // Cursed
  6: { tuile: 1.2, albedo: 'skin-6-albedo', lueur: 'skin-6-glow', emissif: [0.9, 0.8, 1.0] },       // Galaxy
  11: { tuile: 4.0, albedo: 'skin-11-albedo', lueur: 'skin-11-albedo', emissif: [0.12, 0.12, 0.12] }, // Rainbow, hue on height
  7: { tuile: 1.6, albedo: 'skin-7-albedo' },                                                      // Yin Yang
  12: { tuile: 0.6, lueur: 'skin-12-glow', emissif: [0.7, 0.7, 0.7], couleur: [0.03, 0.10, 0.13] },  // Cyber
  // Blood and Candy were flat colours beside pieces that wear a pattern (owner, 6 Sep): the
  // pieces' own recipes on a tile, runs down the wall and the sugar stripe.
  3: { tuile: 1.6, albedo: 'skin-3-albedo' },                                                      // Blood
  4: { tuile: 1.2, albedo: 'skin-4-albedo' },                                                      // Candy
  // Divine was a beige: a flat emissive of its own cream, no texture, costs nothing.
  10: { emissif: [0.30, 0.27, 0.18] },                                                             // Divine, a third: at half it clipped to white
  // Phantom is seen through: an alpha under one puts the parts in blend mode. The one skin
  // that spends fill rate on a phone; judged on the field before it is kept.
  13: { couleur: [0.53, 1.0, 0.82, 0.62] }                                                         // Phantom
}
/*
  A SKIN KEEPS THE BASE'S OWN DRAWING (founder, 24 Dec 2026: « les skins de la base qui sont moins
  beau que le skin original », and of a super base in a skin: « tu vois pas la différence »; the
  picture of this dress on three skins: « oui »). A skin laid one matter over every box: no
  courses, no band, no shield, no lanterns, and on a super base no runes. It now wears the fort's
  atlas like a plain base, one picture, one material, one draw call a storey:
  - `stone` is the skin's deep tone, multiplied on every course as the super base's indigo is;
  - `accent` is its bright tone, on the caps, merlons, rails and the climb;
  - `rune` is its light, in the runes a super base alone has cut in its towers;
  - a skin with a pattern has its bricks cut in it (`MOTIFS`, laid `repeats` times across the
    atlas's four metres so it closes on itself), and the pattern's light is baked at its strength.
*/
const SKIN_DRESS = {
  1: { stone: [1.0, 0.70, 0.16], accent: '#ffe24a', rune: [255, 232, 140] },                // Gold
  2: { stone: [0.66, 0.88, 0.98], accent: '#dff9ff', rune: [200, 245, 255] },               // Diamond
  3: { stone: [0.42, 0.07, 0.09], accent: '#c2182b', rune: [255, 80, 80], repeats: 2 },     // Blood
  4: { stone: [1.0, 0.66, 0.84], accent: '#ff9ecd', rune: [255, 190, 225], repeats: 3 },    // Candy
  5: { stone: [0.20, 0.12, 0.11], accent: '#ff5722', rune: [255, 120, 40], repeats: 1 },    // Lava
  6: { stone: [0.20, 0.11, 0.34], accent: '#d9b8ff', rune: [220, 190, 255], repeats: 3 },   // Galaxy
  7: { stone: [0.20, 0.20, 0.22], accent: '#f2f2f6', rune: [255, 255, 255], repeats: 2 },   // Yin Yang
  8: { stone: [0.16, 0.30, 0.08], accent: '#7fff00', rune: [170, 255, 70] },                // Radioactive
  9: { stone: [0.16, 0.06, 0.20], accent: '#b23be0', rune: [215, 110, 255], repeats: 2 },   // Cursed
  10: { stone: [1.0, 0.95, 0.78], accent: '#fff1c2', rune: [255, 246, 210] },               // Divine
  11: { stone: [0.90, 0.90, 0.90], accent: '#ffffff', rune: [255, 255, 255], repeats: 1 },  // Rainbow
  12: { stone: [0.07, 0.20, 0.26], accent: '#00e5ff', rune: [80, 240, 255], repeats: 4 },   // Cyber
  13: { stone: [0.55, 1.0, 0.84], accent: '#c8ffe9', rune: [190, 255, 230] }                // Phantom
}
/** A tile laid `repeats` times across the 256 pixels of the brick band, averaged where it is finer. */
function laid(nom, repeats) {
  const t = readPng(tuile(nom)), step = (t.w * repeats) / 256, n = Math.max(1, Math.round(step))
  return (x, y) => {
    const sum = [0, 0, 0]
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = t.at(Math.floor(x * step + i * step / n), Math.floor(y * step + j * step / n))
      sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]
    }
    return sum.map((v) => v / (n * n))
  }
}
const skinDressed = {}
/** A skin's fort pictures, made once: `albedo`, and `lueur` with the lanterns, the runes and the pattern's light. */
function skinFort(id) {
  if (skinDressed[id]) return skinDressed[id]
  const d = SKIN_DRESS[id], pattern = MOTIFS[id] ?? {}
  const matter = pattern.albedo ? laid(pattern.albedo, d.repeats) : null
  const albedo = fortAtlas(d.accent, d.stone, matter)
  const lamp = [255, 190, 90]
  const light = pattern.lueur ? laid(pattern.lueur, d.repeats) : null
  const strength = pattern.emissif ?? [0, 0, 0]
  // The strip of the plain fort when only lanterns and runes shine, the atlas's size when the bricks do.
  const lueur = light || pattern.emissif
    ? rgbPng(256, FORT_ROWS, (x, y) => (y >= 472 && y < 488 ? lamp : y >= 496 ? d.rune : y < 256 ? (light ? light(x, y) : [255, 255, 255]).map((v, i) => Math.round(v * strength[i])) : [0, 0, 0]))
    : rgbPng(4, 64, (x, y) => (y >= 59 && y < 61 ? lamp : y >= 62 ? d.rune : [0, 0, 0]))
  const alpha = pattern.couleur?.[3] ?? 1
  return (skinDressed[id] = { couleur: [1, 1, 1, alpha], albedo, lueur, ...(SURFACE[id] ?? { rugosite: 0.7 }) })
}
/** A skin's fort: the plain base's shape under the skin's pictures, `runed` on a super base. */
function dressSkinFort(id, runed) {
  const f = skinFort(id)
  return { nom: 'accent', couleur: f.couleur, piece: fort(FORT_DRESS, true, FAR, runed), albedo: f.albedo, lueur: Buffer.from(f.lueur), metallique: f.metallique, rugosite: f.rugosite }
}
/** A skin's climb: the plain one, moulded, in the skin's bright tone and its surface. */
function dressSkinClimb(id) {
  const alpha = MOTIFS[id]?.couleur?.[3] ?? 1
  return { nom: 'climb', couleur: [...hex(SKIN_DRESS[id].accent), alpha], piece: climb({ metres: MOULDED_METRES }, FAR), albedo: MOULDED_TILE, ...(SURFACE[id] ?? { rugosite: 0.5 }) }
}
/** One group for a skin's part: its surface, and its pattern when it has one. `shape(dress)` builds it. */
function dressSkin(name, hexa, id, shape) {
  const pattern = MOTIFS[id] ?? {}
  const g = { nom: name, couleur: pattern.couleur ?? (pattern.albedo ? [1, 1, 1] : hex(hexa)), ...(SURFACE[id] ?? {}) }
  if (pattern.albedo) g.albedo = tuile(pattern.albedo)
  // Its own copy even when the same tile: the docs forbid one image serving albedo and emissive.
  if (pattern.lueur) { g.lueur = Buffer.from(tuile(pattern.lueur)); g.emissif = pattern.emissif }
  // A flat glow with no pattern: the white pixel as the emissive map, the factor as the colour.
  else if (pattern.emissif) { g.lueur = PIXEL; g.emissif = pattern.emissif }
  const made = shape({ metres: pattern.tuile ?? 1 })
  if (made instanceof Piece) g.piece = made
  else { g.boites = made; g.tuile = pattern.tuile }
  return g
}
const FORT_DRESS = { zones: ZONES, rows: FORT_ROWS }
/** A plain base: the atlas carries every colour, so the factor is white. */
function dressPlain(name, hexa, piece, lit, stone) {
  // A stone of its own is the super base's: its glow lights the runes too.
  return { nom: name, couleur: [1, 1, 1], piece, albedo: fortAtlas(hexa, stone), rugosite: 0.7, ...(lit ? { lueur: stone ? SUPER_GLOW : FORT_GLOW } : {}) }
}
/*
  The super base's dress (founder, 23 Dec 2026, image validated: « oui je valide ce look »): the
  fort's own masonry in indigo stone, its caps and rails in a lit violet, its glass violet. Only
  walls, gate and lights take the tint; the storey's slab keeps its stone (« oui pour tes
  correction »). A super base with a skin wears the skin's dress with its runes (`SKIN_DRESS`).
*/
const SUPER = { accent: '#9b6bff', stone: [0.30, 0.20, 0.72], glass: [0.62, 0.45, 1.0, 0.28] }
const teintes = [...ACCENTS.map((hexa, i) => ({ suffixe: String(i), hexa })), { suffixe: 'super', hexa: SUPER.accent, stone: SUPER.stone }, ...MUTATIONS.map((m) => ({ suffixe: `skin-${m.id}`, hexa: m.color, id: m.id }))]

for (const [nom, zero] of FAR ? [] : [['storey-ground', true], ['storey-upper', false]]) {
  // No pedestals here: what the scene calls a `socle` is the TOY's own entity, which carries
  // its pad as a child. Drawing six grey cubes at those spots would double every shelf.
  octetsTotal += ecrire(path.join(OUT, `${nom}.glb`), [
    { nom: 'cream', couleur: [1, 1, 1], piece: shell(zero), albedo: FLOOR_ATLAS, rugosite: 0.85 }
  ])
  n += 1
}
for (const t of teintes) {
  /*
    The fort for every base: a plain one in the rampart's masonry, a skin in its own surface.

    TWO DRESSES A SKIN (founder, 24 Dec 2026: « j'aime bien ces nouveaux skins mais ils doivent etre
    pour les superbases, pour les base classiques je veux les anciens skins »). A classic base in a
    skin wears the skin's matter laid over every box, as before 24 Dec. A super base in a skin wears
    the fort's own drawing in the skin's tones with its runes cut in (`SKIN_DRESS`), under `-super`,
    fort and climb, near and far.
  */
  octetsTotal += ecrire(path.join(OUT, `accent-${t.suffixe}.glb`), [t.id === undefined ? dressPlain('accent', t.hexa, fort(FORT_DRESS, true, FAR, t.suffixe === 'super'), true, t.stone) : dressSkin('accent', t.hexa, t.id, (d) => fort(d, false, FAR))])
  octetsTotal += ecrire(path.join(OUT, `climb-${t.suffixe}.glb`), [t.id === undefined ? { nom: 'climb', couleur: hex(t.hexa), piece: climb({ metres: MOULDED_METRES }, FAR), albedo: MOULDED_TILE, rugosite: 0.5 } : dressSkin('climb', t.hexa, t.id, (d) => climb(d, FAR))])
  n += 2
  if (t.id !== undefined) {
    octetsTotal += ecrire(path.join(OUT, `accent-${t.suffixe}-super.glb`), [dressSkinFort(t.id, true)])
    octetsTotal += ecrire(path.join(OUT, `climb-${t.suffixe}-super.glb`), [dressSkinClimb(t.id)])
    n += 2
  }
}
if (!FAR) {
  octetsTotal += ecrire(path.join(OUT, 'glass.glb'), [{ nom: 'glass', couleur: [GLASS.r, GLASS.g, GLASS.b, GLASS.a], boites: vitres(), rugosite: 0.15 }])
  octetsTotal += ecrire(path.join(OUT, 'glass-super.glb'), [{ nom: 'glass', couleur: SUPER.glass, boites: vitres(), rugosite: 0.15 }])
  n += 2
}
// A skin's glass takes the skin's colour, except where that colour washes the wrong way: the
// Lava's red read as blood on the glass, so its wash is the amber of its cracks (owner, 5 Sep).
const VERRE = { 5: '#f5a742' }
for (const m of FAR ? [] : MUTATIONS) {
  const [r, g, b] = hex(VERRE[m.id] ?? m.color)
  octetsTotal += ecrire(path.join(OUT, `glass-skin-${m.id}.glb`), [{ nom: 'glass', couleur: [r, g, b, 0.3], boites: vitres(), rugosite: 0.15 }])
  octetsTotal += ecrire(path.join(OUT, `frame-skin-${m.id}.glb`), [dressSkin('frame', m.color, m.id, cadre)])
  n += 2
}
console.log(`${n} models written, ${(octetsTotal / 1024).toFixed(1)} KB in all`)
console.log(`  colours: ${teintes.length} (${ACCENTS.length} owner accents + the super base + ${MUTATIONS.length} skins)`)
console.log(`  rendered per storey: 1 shell + 1 glass + 1 accent + 1 climb = 4, 3 on the top storey`)
