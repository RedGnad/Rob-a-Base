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
const OUT = path.join(ROOT, 'assets', 'Models')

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
  accent: { r0: 320, r1: 384, plat: true }
}
const RAMPART = { cream: [242, 233, 216], mortar: [214, 202, 180], yellow: [255, 210, 63], yellowDark: [222, 168, 34], light: [240, 217, 181], dark: [181, 136, 99], frame: [122, 88, 58] }
function fortAtlas(hexa) {
  const acc = hex(hexa).map((v) => Math.round(v * 255))
  // A fixed shade per brick, so every atlas lays the same wall.
  const teinte = (i, j) => ((i * 73856093) ^ (j * 19349663)) % 13 - 7
  return rgbPng(256, FORT_ROWS, (x, y) => {
    if (y < 256) {
      const rang = Math.floor(y / 16), decal = (rang % 2) * 32
      const bx = (x + decal) % 64, by = y % 16
      if (bx < 2 || by < 2) return RAMPART.mortar
      const k = teinte(Math.floor((x + decal) / 64), rang)
      return RAMPART.cream.map((v) => Math.max(0, Math.min(255, v + k)))
    }
    if (y < 320) {
      const r = y - 256
      if (r < 6) return RAMPART.frame
      if (r < 46) { const sq = (Math.floor(x / 32) + (r < 26 ? 0 : 1)) % 2; return sq ? RAMPART.dark : RAMPART.light }
      if (r < 50) return RAMPART.yellowDark
      return RAMPART.yellow
    }
    // The accent band, and below it the same colour: filtering at the band's edge stays in colour.
    return acc
  })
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
    const pos = [], nor = [], uv = [], idx = []
    for (const b of g.boites) {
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
function coque(etageZero) {
  const b = [
    [-G.STAIRWELL_WIDTH / 2, G.SLAB_THICKNESS / 2, 0, c - G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c]
  ]
  if (etageZero) {
    b.push([bande, G.SLAB_THICKNESS / 2, 0, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c])
  } else {
    b.push([bande, G.SLAB_THICKNESS / 2, (-c / 2 + finArriere) / 2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, finArriere + c / 2])
    b.push([bande, G.SLAB_THICKNESS / 2, (finPalier + c / 2) / 2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, c / 2 - finPalier])
    // The landing left behind by the ramp climbing from the storey below.
    b.push([rdx, G.SLAB_THICKNESS / 2, course / 2 + 1.2, G.STAIRWELL_WIDTH, G.SLAB_THICKNESS, 2.4])
  }
  return b
}

/*
  La montee: la rampe et ses deux rambardes, AUTOUR DE L'ORIGINE et sans pente bakee.

  Elle etait ecrite a sa place finale, decalage `rdx` et rotation comprises, pendant que le
  collisionneur qu'on gravit etait place separement par `plots.ts` avec son propre calcul.
  Deux objets, deux chemins, donc deux endroits possibles: le proprietaire a vu la rampe
  dessinee d'un cote de la piece et la rampe marchable de l'autre, devant l'ascenseur
  (3 Sep). Le modele est desormais centre sur rien: c'est l'entite qui porte la position et
  la pente, et le collisionneur est son ENFANT. Une seule transformation pour les deux, donc
  ils ne peuvent plus diverger, quelle qu'en soit la raison.
*/
function montee() {
  const RAIL_H = 1.1
  const dy = (RAIL_H + 0.18) / 2
  const out = [[0, 0, 0, rampeX, 0.18, G.RAMP_LENGTH, 0]]
  for (const cote of [-1, 1]) {
    out.push([cote * (rampeX / 2 - 0.03), dy, 0, 0.06, RAIL_H, G.RAMP_LENGTH, 0])
  }
  return out
}

function socles() {
  return Array.from({ length: G.SLOTS_PER_FLOOR }, (_, k) => {
    const d = slotPosition(k)
    return [d.dx, G.SLAB_THICKNESS + 0.225, d.dz, 0.45, 0.45, 0.45]
  })
}

function vitres() {
  return [
    [0, h / 2, -c / 2, c, h, ep],
    [-c / 2, h / 2, 0, ep, h, c],
    [c / 2, h / 2, 0, ep, h, c],
    // Beside the doorway the pane stops where the jamb starts, and not a centimetre later.
    // It ran all the way to the opening's edge, so each 18 cm jamb of `accent()` sat INSIDE
    // the glass over the full four metres, front and back faces exactly coplanar with it:
    // z-fighting down both sides of every door, plus the tint doubled over the bar (owner,
    // 7 Sep, "les encadrements rentrent en collision avec les vitres"). Cut back by JAMBE,
    // the frame occupies glass-free space and the two meet flush.
    [-(c + G.DOOR_WIDTH + 2 * JAMBE) / 4, h / 2, c / 2, (c - G.DOOR_WIDTH) / 2 - JAMBE, h, ep],
    [(c + G.DOOR_WIDTH + 2 * JAMBE) / 4, h / 2, c / 2, (c - G.DOOR_WIDTH) / 2 - JAMBE, h, ep]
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
function fort() {
  const out = []
  const box = (cx, cy, cz, sx, sy, sz, zone) => out.push([cx, cy, cz, sx, sy, sz, 0, zone])
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * c / 2, z = sz * c / 2
      box(x, (h - COL_H) / 2, z, TOUR, h - COL_H, TOUR, 'brick')
      box(x, h - COL_H / 2, z, TOUR + 0.12, COL_H, TOUR + 0.12, 'frieze')
      box(x, h + 0.1, z, TOUR + 0.1, 0.2, TOUR + 0.1, 'accent')
      for (const mx of [-1, 1]) for (const mz of [-1, 1]) box(x + mx * 0.27, h + 0.2 + 0.22, z + mz * 0.27, MERLON, 0.44, MERLON, 'accent')
    }
  }
  // The gate, on the front wall (+z), around the opening.
  const jx = G.DOOR_WIDTH / 2 + GATE_W / 2
  for (const sx of [-1, 1]) box(sx * jx, LINTEAU_BAS / 2, c / 2, GATE_W, LINTEAU_BAS, 0.75, 'brick')
  const gw = G.DOOR_WIDTH + 2 * GATE_W
  box(0, (LINTEAU_BAS + h) / 2, c / 2, gw, h - LINTEAU_BAS, 0.8, 'frieze')
  box(0, h + 0.1, c / 2, gw + 0.2, 0.2, 0.9, 'accent')
  for (const sx of [-1, 1]) box(sx * jx, h + 0.2 + 0.22, c / 2, 0.5, 0.44, 0.56, 'accent')
  // Rails between the towers; the front one stops at the gate.
  const long = c - TOUR
  box(0, h - RAIL_H / 2, -c / 2, long, RAIL_H, RAIL_EP, 'accent')
  box(c / 2, h - RAIL_H / 2, 0, RAIL_EP, RAIL_H, long, 'accent')
  box(-c / 2, h - RAIL_H / 2, 0, RAIL_EP, RAIL_H, long, 'accent')
  const bout = (c / 2 - TOUR / 2) - gw / 2
  for (const sx of [-1, 1]) box(sx * (gw / 2 + bout / 2), h - RAIL_H / 2, c / 2, bout, RAIL_H, RAIL_EP, 'accent')
  return out
}
function accent() {
  return [
    [0, h - JAMBE / 2, c / 2, G.DOOR_WIDTH + 2 * JAMBE, JAMBE, ep],
    [-(G.DOOR_WIDTH + JAMBE) / 2, h / 2, c / 2, JAMBE, h, ep],
    [(G.DOOR_WIDTH + JAMBE) / 2, h / 2, c / 2, JAMBE, h, ep],
    [-c / 2, h / 2, -c / 2, 0.28, h, 0.28],
    [c / 2, h / 2, -c / 2, 0.28, h, 0.28],
    [-c / 2, h / 2, c / 2, 0.28, h, 0.28],
    [c / 2, h / 2, c / 2, 0.28, h, 0.28]
  ]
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
  the kerb. The glass keeps its wash. Where an albedo tile carries the colour, the base factor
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
/** One group for a skin's part: its surface, and its pattern when it has one. */
function habit(nom, hexa, boites, id) {
  const g = { nom, couleur: hex(hexa), boites, ...(SURFACE[id] ?? {}) }
  // A plain base (no skin) wears the moulded plastic; a skin keeps its own surface below.
  if (id === undefined) { g.albedo = MOULDED_TILE; g.tuile = MOULDED_METRES; return g }
  return habitSkin(g, id)
}
/** A plain base's fort: the atlas carries every colour, so the factor is white. */
function habitFort(hexa, boites) {
  return { nom: 'accent', couleur: [1, 1, 1], boites, albedo: fortAtlas(hexa), atlas: true, rugosite: 0.8 }
}
function habitSkin(g, id) {
  const m = MOTIFS[id]
  if (!m) return g
  if (m.couleur) g.couleur = m.couleur
  if (m.albedo) { g.couleur = [1, 1, 1]; g.albedo = tuile(m.albedo) }
  // Its own copy even when the same tile: the docs forbid one image serving albedo and emissive.
  if (m.lueur) { g.lueur = Buffer.from(tuile(m.lueur)); g.emissif = m.emissif }
  // A flat glow with no pattern: the white pixel as the emissive map, the factor as the colour.
  else if (m.emissif) { g.lueur = PIXEL; g.emissif = m.emissif }
  if (m.tuile) g.tuile = m.tuile
  return g
}
const teintes = [...ACCENTS.map((hexa, i) => ({ suffixe: String(i), hexa })), ...MUTATIONS.map((m) => ({ suffixe: `skin-${m.id}`, hexa: m.color, id: m.id }))]

for (const [nom, zero] of [['storey-ground', true], ['storey-upper', false]]) {
  // No pedestals here: what the scene calls a `socle` is the TOY's own entity, which carries
  // its pad as a child. Drawing six grey cubes at those spots would double every shelf.
  octetsTotal += ecrire(path.join(OUT, `${nom}.glb`), [
    { nom: 'cream', couleur: hex(COULEURS.slab), boites: coque(zero), rugosite: 0.85 }
  ])
  n += 1
}
for (const t of teintes) {
  // The fort for every base: a plain one in the rampart's masonry, a skin in its own surface,
  // which the thicker towers and the gate show far more of than the old posts did.
  octetsTotal += ecrire(path.join(OUT, `accent-${t.suffixe}.glb`), [t.id === undefined ? habitFort(t.hexa, fort()) : habit('accent', t.hexa, fort(), t.id)])
  octetsTotal += ecrire(path.join(OUT, `climb-${t.suffixe}.glb`), [habit('climb', t.hexa, montee(), t.id)])
  n += 2
}
octetsTotal += ecrire(path.join(OUT, 'glass.glb'), [{ nom: 'glass', couleur: [GLASS.r, GLASS.g, GLASS.b, GLASS.a], boites: vitres(), rugosite: 0.15 }])
n += 1
// A skin's glass takes the skin's colour, except where that colour washes the wrong way: the
// Lava's red read as blood on the glass, so its wash is the amber of its cracks (owner, 5 Sep).
const VERRE = { 5: '#f5a742' }
for (const m of MUTATIONS) {
  const [r, g, b] = hex(VERRE[m.id] ?? m.color)
  octetsTotal += ecrire(path.join(OUT, `glass-skin-${m.id}.glb`), [{ nom: 'glass', couleur: [r, g, b, 0.3], boites: vitres(), rugosite: 0.15 }])
  octetsTotal += ecrire(path.join(OUT, `frame-skin-${m.id}.glb`), [habit('frame', m.color, cadre(), m.id)])
  n += 2
}
console.log(`${n} modeles ecrits, ${(octetsTotal / 1024).toFixed(1)} Ko au total`)
console.log(`  teintes: ${teintes.length} (${ACCENTS.length} accents proprietaire + ${MUTATIONS.length} skins)`)
console.log(`  rendus par etage: 1 coque + 1 vitrage + 1 accent + 1 montee = 4, 3 au dernier etage`)
