import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
// schemas.ts imports other modules without extensions, which node cannot load: its value is read from the text.
const FLOOR_HEIGHT = Number(/export const FLOOR_HEIGHT = ([\d.]+)/.exec(readFileSync('src/shared/schemas.ts', 'utf8'))?.[1])

/*
  Two surfaces in one plane shimmer: the renderer cannot tell which is in front and changes its
  mind from one frame to the next (z-fighting). It came back twice in the base models, the door
  jambs inside the glass (7 Sep 2026) and the glass under the rails of the fort (playtest,
  22 Dec 2026, « un voile qui gresille »), and once in the rampart, whose sides were laid twice
  over the four corners. Each time the cure was the same: one part leaves the plane to the other.

  This reads the models as they are shipped and finds flat faces, facing up or facing down, that
  lie on one another. Within one file the corner overlaps are hidden inside a tower, so for the
  base the check is between parts; the rampart is one file, and is checked against itself.
*/

type Tri = [number, number, number][]
const MODELS = 'assets/Models/'

/** The triangles of a .glb, lifted by `dy`, with no node transform (the generators write none). */
function triangles(file: string, dy = 0): Tri[] {
  const b = readFileSync(MODELS + file)
  const jsonLen = b.readUInt32LE(12)
  const gltf = JSON.parse(b.subarray(20, 20 + jsonLen).toString('utf8'))
  const bin = b.subarray(20 + jsonLen + 8)
  for (const n of gltf.nodes ?? []) assert.ok(!n.matrix && !n.translation && !n.rotation && !n.scale, `${file} has a node transform`)
  const read = (i: number): number[] => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView]
    const width = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type]
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * width, out: number[] = []
    for (let k = 0; k < n; k++) {
      out.push(a.componentType === 5126 ? bin.readFloatLE(off + 4 * k)
        : a.componentType === 5125 ? bin.readUInt32LE(off + 4 * k)
        : a.componentType === 5123 ? bin.readUInt16LE(off + 2 * k) : bin.readUInt8(off + k))
    }
    return out
  }
  const tris: Tri[] = []
  for (const mesh of gltf.meshes) {
    for (const p of mesh.primitives) {
      const pos = read(p.attributes.POSITION), idx = read(p.indices)
      for (let k = 0; k < idx.length; k += 3) {
        tris.push([0, 1, 2].map((j) => {
          const v = idx[k + j] * 3
          return [pos[v], pos[v + 1] + dy, pos[v + 2]] as [number, number, number]
        }))
      }
    }
  }
  return tris
}

const STEP = 0.05

/** Every 5 cm cell covered by a flat face facing `up` (or down), keyed by height, with the parts covering it. */
function cover(parts: Array<{ name: string; tris: Tri[] }>, up: boolean): Map<string, string[]> {
  const cells = new Map<string, string[]>()
  for (const { name, tris } of parts) {
    for (const t of tris) {
      const [a, b, c] = t
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const len = Math.hypot(nx, ny, nz)
      if (len < 1e-9 || (up ? ny / len < 0.999 : ny / len > -0.999)) continue
      const y = Math.round(a[1] * 1000) / 1000
      const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2])
      for (let i = Math.floor(x0 / STEP); (i + 0.5) * STEP < x1; i++) {
        for (let j = Math.floor(z0 / STEP); (j + 0.5) * STEP < z1; j++) {
          const px = (i + 0.5) * STEP, pz = (j + 0.5) * STEP
          const d1 = (px - b[0]) * (a[2] - b[2]) - (a[0] - b[0]) * (pz - b[2])
          const d2 = (px - c[0]) * (b[2] - c[2]) - (b[0] - c[0]) * (pz - c[2])
          const d3 = (px - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (pz - a[2])
          if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue
          const key = `${y}|${i}|${j}`
          const list = cells.get(key)
          if (list) list.push(name); else cells.set(key, [name])
        }
      }
    }
  }
  return cells
}

/** Square metres, by height, where two different parts (or the same file twice, if `self`) share a plane. */
function shared(parts: Array<{ name: string; tris: Tri[] }>, up: boolean, self: boolean): Record<string, number> {
  const cells: Record<string, number> = {}
  for (const [key, names] of cover(parts, up)) {
    if (names.length < 2 || (!self && new Set(names).size < 2)) continue
    const y = key.split('|')[0]
    cells[y] = (cells[y] ?? 0) + 1
  }
  return Object.fromEntries(Object.entries(cells).map(([y, n]) => [y, Math.round(n * STEP * STEP * 1000) / 1000]))
}

/** Two storeys of a base as the client stacks them: shell, glass, accent and climb a storey. */
function base(glass: string, accent: string, climb: string): Array<{ name: string; tris: Tri[] }> {
  return [
    { name: 'shell', tris: [...triangles('storey-ground.glb'), ...triangles('storey-upper.glb', FLOOR_HEIGHT)] },
    { name: 'glass', tris: [...triangles(glass), ...triangles(glass, FLOOR_HEIGHT)] },
    { name: 'accent', tris: [...triangles(accent), ...triangles(accent, FLOOR_HEIGHT)] },
    { name: 'climb', tris: triangles(climb) }
  ]
}

test('no two parts of a base lie in one plane, on the owner dress or a skin', () => {
  for (const parts of [base('glass.glb', 'accent-0.glb', 'climb-0.glb'), base('glass-skin-1.glb', 'accent-skin-1.glb', 'climb-skin-1.glb')]) {
    assert.deepEqual(shared(parts, true, false), {}, 'faces up')
    assert.deepEqual(shared(parts, false, false), {}, 'faces down')
  }
})

test('the rampart lays no plane twice, not even at its corners', () => {
  const parts = [{ name: 'rampart', tris: triangles('rampart.glb') }]
  assert.deepEqual(shared(parts, true, true), {}, 'faces up')
  assert.deepEqual(shared(parts, false, true), {}, 'faces down')
})
