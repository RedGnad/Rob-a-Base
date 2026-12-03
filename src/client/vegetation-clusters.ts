// Written by tools/model/build-vegetation.py: the tree cluster files it produced,
// one per occupied 48 m cell. Do not edit by hand; run the tool.
import { FESTIVE } from '../shared/festive'

export const TREE_CLUSTERS = [
  'assets/Models/vegetation-trees-0-0.glb',
  'assets/Models/vegetation-trees-0-1.glb',
  'assets/Models/vegetation-trees-0-2.glb',
  'assets/Models/vegetation-trees-0-3.glb',
  'assets/Models/vegetation-trees-1-0.glb',
  'assets/Models/vegetation-trees-1-3.glb',
  'assets/Models/vegetation-trees-2-0.glb',
  'assets/Models/vegetation-trees-2-3.glb',
  'assets/Models/vegetation-trees-3-0.glb',
  'assets/Models/vegetation-trees-3-1.glb',
  'assets/Models/vegetation-trees-3-2.glb',
  'assets/Models/vegetation-trees-3-3.glb',
]

// The festive dressing: snowy firs at the same places (tools/model/build-fir.py).
export const FIR_CLUSTERS = [
  'assets/Models/vegetation-firs-0-0.glb',
  'assets/Models/vegetation-firs-0-1.glb',
  'assets/Models/vegetation-firs-0-2.glb',
  'assets/Models/vegetation-firs-0-3.glb',
  'assets/Models/vegetation-firs-1-0.glb',
  'assets/Models/vegetation-firs-1-3.glb',
  'assets/Models/vegetation-firs-2-0.glb',
  'assets/Models/vegetation-firs-2-3.glb',
  'assets/Models/vegetation-firs-3-0.glb',
  'assets/Models/vegetation-firs-3-1.glb',
  'assets/Models/vegetation-firs-3-2.glb',
  'assets/Models/vegetation-firs-3-3.glb',
]

// The trees the scene poses, and the loading screen waits for.
export const POSED_TREES = FESTIVE ? FIR_CLUSTERS : TREE_CLUSTERS
