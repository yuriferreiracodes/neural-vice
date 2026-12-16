import { type BufferGeometry, Euler, Matrix4 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Moves (and turns) a geometry in place; returns it, to build part lists inline. */
export function place(g: BufferGeometry, [x, y, z]: [number, number, number], rotation = new Euler()) {
  return g.applyMatrix4(new Matrix4().makeRotationFromEuler(rotation).setPosition(x, y, z))
}

/** One geometry from many, so the parts that share a material take one draw call. */
export function merge(parts: BufferGeometry[]) {
  // Some geometries (RoundedBoxGeometry) have no index; merging needs them all alike.
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  if (!merged) throw new Error('could not merge geometry')
  return merged
}
