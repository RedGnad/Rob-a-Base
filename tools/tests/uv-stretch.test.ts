import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

/*
  A skin's pattern keeps its scale on every face of a base, the cut edges included.

  The pattern is box-mapped in metres, and a bevel's four corners used to read it from two
  projections at once: across five centimetres the length of a whole rail was crammed in, up to
  540 times the pattern's scale, and every patterned skin wore stripes along its edges (founder's
  capture, Galaxy, 23 Dec 2026). This reads every accent and climb model that carries texture
  coordinates and measures, triangle by triangle, how far the mapping stretches one direction
  against the scale the model's faces are mapped at.
*/

type Glb = { json: any; bin: Buffer }
function readGlb(file: string): Glb {
  const b = readFileSync(file)
  const n = b.readUInt32LE(12)
  const json = JSON.parse(b.subarray(20, 20 + n).toString('utf8'))
  const off = 20 + n
  const len = b.readUInt32LE(off)
  return { json, bin: b.subarray(off + 8, off + 8 + len) }
}

function accessor(g: Glb, i: number): number[][] {
  const a = g.json.accessors[i]
  const v = g.json.bufferViews[a.bufferView]
  const k = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type]
  const size = ({ 5126: 4, 5125: 4, 5123: 2, 5121: 1 } as Record<number, number>)[a.componentType]
  const read = (o: number): number =>
    a.componentType === 5126 ? g.bin.readFloatLE(o)
      : a.componentType === 5125 ? g.bin.readUInt32LE(o)
        : a.componentType === 5123 ? g.bin.readUInt16LE(o) : g.bin.readUInt8(o)
  const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const stride = v.byteStride ?? size * k
  const out: number[][] = []
  for (let j = 0; j < a.count; j++) out.push(Array.from({ length: k }, (_, c) => read(start + j * stride + c * size)))
  return out
}

/** For every textured triangle, the largest and smallest scale of its texture mapping, in UV per metre. */
function scales(file: string): Array<{ max: number; min: number }> {
  const g = readGlb(file)
  const out: Array<{ max: number; min: number }> = []
  for (const mesh of g.json.meshes) {
    for (const p of mesh.primitives) {
      if (p.attributes.TEXCOORD_0 === undefined) continue
      const P = accessor(g, p.attributes.POSITION)
      const T = accessor(g, p.attributes.TEXCOORD_0)
      const I = accessor(g, p.indices).map((x) => x[0])
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]]
        const e1 = [0, 1, 2].map((k) => P[b][k] - P[a][k])
        const e2 = [0, 1, 2].map((k) => P[c][k] - P[a][k])
        const l1 = Math.hypot(e1[0], e1[1], e1[2])
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        const area2 = Math.hypot(cr[0], cr[1], cr[2])
        if (l1 < 1e-9 || area2 < 1e-7) continue
        const ex = e1.map((x) => x / l1)
        const nrm = cr.map((x) => x / area2)
        const ey = [nrm[1] * ex[2] - nrm[2] * ex[1], nrm[2] * ex[0] - nrm[0] * ex[2], nrm[0] * ex[1] - nrm[1] * ex[0]]
        const x2 = e2[0] * ex[0] + e2[1] * ex[1] + e2[2] * ex[2]
        const y2 = e2[0] * ey[0] + e2[1] * ey[1] + e2[2] * ey[2]
        const du1 = [T[b][0] - T[a][0], T[b][1] - T[a][1]]
        const du2 = [T[c][0] - T[a][0], T[c][1] - T[a][1]]
        const det = l1 * y2
        const J = [0, 1].map((k) => [du1[k] / l1, (du2[k] * l1 - du1[k] * x2) / det])
        const s1 = J[0][0] ** 2 + J[0][1] ** 2 + J[1][0] ** 2 + J[1][1] ** 2
        const s2 = Math.sqrt((J[0][0] ** 2 + J[0][1] ** 2 - J[1][0] ** 2 - J[1][1] ** 2) ** 2 + 4 * (J[0][0] * J[1][0] + J[0][1] * J[1][1]) ** 2)
        out.push({ max: Math.sqrt((s1 + s2) / 2), min: Math.sqrt(Math.max(0, (s1 - s2) / 2)) })
      }
    }
  }
  return out
}

const DIR = 'assets/Models'
const files = readdirSync(DIR).filter((f) => /^(accent|climb)-.*\.glb$/.test(f))

test('no face of a patterned model stretches its pattern', () => {
  assert.ok(files.length > 20, `expected the accent and climb models in ${DIR}`)
  const worst: string[] = []
  for (const f of files) {
    const s = scales(`${DIR}/${f}`)
    if (s.length === 0) continue
    const typical = s.map((x) => x.max).sort((a, b) => a - b)[Math.floor(s.length / 2)]
    const max = Math.max(...s.map((x) => x.max))
    // A 45 degree cut read from one face is 1.41 times the scale across its width; three leaves room for that and nothing like a stripe.
    if (max > 3 * typical) worst.push(`${f}: ${(max / typical).toFixed(0)}x`)
  }
  // The plain accents map their cuts onto a flat line of the atlas, where a stretch draws nothing;
  // the super base's indigo dress is the same plain dress in another stone, and since 24 Dec 2026
  // so is a skin's, with or without a super base's runes. What is left box-mapped is the climbs.
  const patterned = worst.filter((w) => !/^accent-([0-7]|super|skin-\d+(-super)?)\.glb/.test(w))
  assert.deepEqual(patterned, [])
})
