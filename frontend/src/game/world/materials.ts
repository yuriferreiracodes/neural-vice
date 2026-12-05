/**
 * Shared materials. Lambert for matte stucco/fabric, Phong for anything polished;
 * neon uses unlit materials pushed above 1.0 so it blooms.
 */
import { Color, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, type Texture } from 'three'

const cache = new Map<string, MeshLambertMaterial | MeshBasicMaterial | MeshPhongMaterial>()

export function lambert(
  key: string,
  params: { color?: string; map?: Texture; emissive?: string; emissiveIntensity?: number; emissiveMap?: Texture },
) {
  let m = cache.get(key) as MeshLambertMaterial | undefined
  if (!m) {
    m = new MeshLambertMaterial({
      color: params.color ?? '#ffffff',
      map: params.map,
      emissive: params.emissive ?? '#000000',
      emissiveIntensity: params.emissiveIntensity ?? 1,
      emissiveMap: params.emissiveMap,
    })
    cache.set(key, m)
  }
  return m
}

/** Unlit glowing material; intensity > 1 survives tone mapping as "hot" colour. */
export function neon(color: string, intensity = 2.2, opts: { map?: Texture; transparent?: boolean } = {}) {
  const key = `neon:${color}:${intensity}:${opts.map?.uuid ?? ''}:${opts.transparent ?? false}`
  let m = cache.get(key) as MeshBasicMaterial | undefined
  if (!m) {
    m = new MeshBasicMaterial({
      color: new Color(color).multiplyScalar(intensity),
      map: opts.map,
      transparent: opts.transparent ?? false,
      depthWrite: !(opts.transparent ?? false),
    })
    cache.set(key, m)
  }
  return m
}

/** Polished surface (tiles, lacquer, marble, chrome): Phong highlights from the point lights. */
export function glossy(
  key: string,
  params: { color?: string; map?: Texture; shininess?: number; specular?: string; emissive?: string; emissiveIntensity?: number },
) {
  const k = `glossy:${key}`
  let m = cache.get(k) as MeshPhongMaterial | undefined
  if (!m) {
    m = new MeshPhongMaterial({
      color: params.color ?? '#ffffff',
      map: params.map,
      shininess: params.shininess ?? 60,
      specular: params.specular ?? '#4a4a4a',
      emissive: params.emissive ?? '#000000',
      emissiveIntensity: params.emissiveIntensity ?? 1,
    })
    cache.set(k, m)
  }
  return m
}
