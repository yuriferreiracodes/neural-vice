import { useMemo } from 'react'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  MeshLambertMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { glossy, lambert } from './materials'
import { palmBark, tiled } from './textures'
import { PALETTE } from './palette'

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type FrondKind = 'young' | 'mature' | 'old'

const FROND = {
  young: { lift: 0.5, sag: 0.35, base: '#1f6e36', tip: '#86d870', droop: 0.2 },
  mature: { lift: 0.35, sag: 0.6, base: '#1b6532', tip: '#52b458', droop: 0.35 },
  old: { lift: 0.2, sag: 0.8, base: '#3c7428', tip: '#b9b64a', droop: 0.55 },
} as const

const UP = new Vector3(0, 1, 0)
const frondCache = new Map<string, BufferGeometry>()

/**
 * One frond as real geometry: a tapered rachis ribbon plus ~50 V-folded leaflets,
 * vertex-coloured dark at the base and light at the tips. No alpha cut-out, so edges stay clean.
 */
function frond(kind: FrondKind, variant: number) {
  const key = `${kind}:${variant}`
  const hit = frondCache.get(key)
  if (hit) return hit
  const cfg = FROND[kind]
  const rnd = rng(17 + variant * 31 + kind.length * 7)
  const L = 1.15
  const rib = (x: number) => new Vector3(x, cfg.lift * x - cfg.sag * x * x, 0)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const push = (p: Vector3, c: Color) => {
    pos.push(p.x, p.y, p.z)
    col.push(c.r, c.g, c.b)
    return pos.length / 3 - 1
  }

  // Rachis: a narrow ribbon along the arching midrib.
  const ribColor = new Color('#6f8a3a')
  const steps = 14
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * L
    const p = rib(x)
    const w = 0.022 * (1 - x / L) + 0.004
    const a = push(new Vector3(p.x, p.y + 0.004, -w), ribColor)
    push(new Vector3(p.x, p.y + 0.004, w), ribColor)
    if (i > 0) idx.push(a - 2, a - 1, a, a - 1, a + 1, a)
  }

  // Leaflets on both sides.
  const base = new Color(cfg.base)
  const tip = new Color(cfg.tip)
  const tangent = new Vector3()
  const dir = new Vector3()
  const wv = new Vector3()
  const perSide = 26
  for (let i = 0; i < perSide; i++) {
    const t = 0.06 + (i / (perSide - 1)) * 0.92
    const x = t * L
    const p = rib(x)
    tangent.set(1, cfg.lift - 2 * cfg.sag * x, 0).normalize()
    const len = (0.06 + 0.36 * Math.sin(Math.PI * Math.pow(t, 0.8))) * (0.88 + rnd() * 0.24)
    for (const s of [-1, 1]) {
      const ang = 0.95 + rnd() * 0.25
      dir.copy(tangent).multiplyScalar(Math.cos(ang)).add(new Vector3(0, 0, s * Math.sin(ang))).normalize()
      wv.crossVectors(dir, UP).normalize()
      const droop = (cfg.droop + t * 0.45) * len
      const p1 = p.clone().addScaledVector(dir, len * 0.5)
      p1.y += len * 0.05 - droop * 0.3
      const p2 = p.clone().addScaledVector(dir, len)
      p2.y -= droop
      const w1 = 0.03 * (1 - t * 0.35)
      const shade = 0.82 + rnd() * 0.3
      const cb = base.clone().lerp(tip, 0.15 * t).multiplyScalar(shade)
      const cm = base.clone().lerp(tip, 0.35 + 0.4 * t).multiplyScalar(shade)
      const ct = base.clone().lerp(tip, 0.6 + 0.4 * t).multiplyScalar(shade)
      const b0 = push(p.clone().addScaledVector(wv, -w1 * 0.25), cb)
      const b1 = push(p.clone().addScaledVector(wv, w1 * 0.25), cb)
      const mL = push(p1.clone().addScaledVector(wv, -w1), cm)
      const mC = push(p1.clone().addScaledVector(UP, w1 * 0.35), cm)
      const mR = push(p1.clone().addScaledVector(wv, w1), cm)
      const tp = push(p2, ct)
      idx.push(b0, mL, mC, b0, mC, b1, b1, mC, mR, mL, tp, mC, mC, tp, mR)
    }
  }

  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  frondCache.set(key, g)
  return g
}

let leafMaterial: MeshLambertMaterial | null = null
function leaf() {
  leafMaterial ??= new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: '#0a2412' })
  return leafMaterial
}

const TRUNK_H = 1.52
const TRUNK_BEND = 0.07
let trunkGeometry: LatheGeometry | null = null
/** Slightly bent trunk with a leaf-scar ridge every 19 cm. */
function trunk() {
  if (trunkGeometry) return trunkGeometry
  const pts: Vector2[] = []
  const n = 64
  for (let i = 0; i <= n; i++) {
    const y = (i / n) * TRUNK_H
    const f = (y / 0.19) % 1
    pts.push(new Vector2(0.066 - 0.022 * (y / TRUNK_H) + 0.01 * f * f * f, y))
  }
  pts.push(new Vector2(0, TRUNK_H))
  const g = new LatheGeometry(pts, 14)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / TRUNK_H
    p.setX(i, p.getX(i) + TRUNK_BEND * k * k)
  }
  g.computeVertexNormals()
  trunkGeometry = g
  return g
}

let potGeometry: LatheGeometry | null = null
let bandGeometry: LatheGeometry | null = null
/** Art-deco planter: footed, flared, stepped lip. */
function pot() {
  potGeometry ??= new LatheGeometry(
    [
      [0, 0],
      [0.2, 0],
      [0.205, 0.012],
      [0.195, 0.03],
      [0.2, 0.045],
      [0.215, 0.05],
      [0.24, 0.16],
      [0.265, 0.28],
      [0.285, 0.38],
      [0.29, 0.39],
      [0.29, 0.4],
      [0.305, 0.41],
      [0.305, 0.44],
      [0.29, 0.45],
      [0.3, 0.46],
      [0.31, 0.48],
      [0.315, 0.5],
      [0.295, 0.505],
      [0.285, 0.47],
    ].map(([x, y]) => new Vector2(x, y)),
    32,
  )
  return potGeometry
}
function potBand() {
  bandGeometry ??= new LatheGeometry(
    [
      [0.306, 0.405],
      [0.313, 0.41],
      [0.313, 0.44],
      [0.306, 0.445],
    ].map(([x, y]) => new Vector2(x, y)),
    32,
  )
  return bandGeometry
}

const pebbleGeometry = new IcosahedronGeometry(1, 0)
const soilGeometry = new CircleGeometry(0.288, 24)

/** Potted indoor palm (deco pot, ringed trunk, three layers of fronds). Blocks the player at the pot. */
export function PottedPalm({ position, scale = 1, seed = 0 }: { position: [number, number, number]; scale?: number; seed?: number }) {
  const { fronds, pebbles, bendYaw } = useMemo(() => {
    const r = rng(seed * 97 + 5)
    const list: { kind: FrondKind; variant: number; yaw: number; tilt: number; size: number; y: number }[] = []
    const ring = (kind: FrondKind, n: number, tilt: [number, number], size: [number, number], y: number) => {
      const offset = r() * Math.PI * 2
      for (let i = 0; i < n; i++) {
        list.push({
          kind,
          variant: Math.floor(r() * 3),
          yaw: offset + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5,
          tilt: tilt[0] + r() * (tilt[1] - tilt[0]),
          size: size[0] + r() * (size[1] - size[0]),
          y,
        })
      }
    }
    ring('old', 5, [-0.3, -0.05], [1.0, 1.12], -0.05)
    ring('mature', 7, [0.12, 0.45], [0.92, 1.06], 0)
    ring('young', 4, [0.7, 1.0], [0.6, 0.8], 0.05)
    const pebbles = Array.from({ length: 7 }, () => {
      const a = r() * Math.PI * 2
      const d = 0.09 + r() * 0.15
      return { p: [Math.cos(a) * d, 0.475, Math.sin(a) * d] as [number, number, number], s: 0.014 + r() * 0.014, light: r() > 0.5 }
    })
    return { fronds: list, pebbles, bendYaw: r() * Math.PI * 2 }
  }, [seed])
  const potMat = glossy('palmPot', { color: PALETTE.cream, shininess: 70, specular: '#8a8a8a' })
  const bandMat = glossy('palmPotBand', { color: PALETTE.teal, shininess: 80, specular: '#aaaaaa' })
  const trunkMat = useMemo(() => lambert('palmTrunkBark', { map: tiled(palmBark(), 2, 8) }), [])
  const crownMat = lambert('palmCrown', { color: '#5e4430' })
  const lean = Math.sin(seed * 3.1) * 0.05
  return (
    <group position={position} scale={scale}>
      <mesh geometry={pot()} material={potMat} />
      <mesh geometry={potBand()} material={bandMat} />
      <mesh geometry={soilGeometry} position-y={0.47} rotation-x={-Math.PI / 2} material={lambert('soil', { color: '#3a2618' })} />
      {pebbles.map((pb, i) => (
        <mesh
          key={i}
          geometry={pebbleGeometry}
          position={pb.p}
          scale={[pb.s, pb.s * 0.6, pb.s]}
          material={lambert(pb.light ? 'pebbleLight' : 'pebbleDark', { color: pb.light ? '#e8dccb' : '#7a6f68' })}
        />
      ))}
      <group position-y={0.46} rotation-y={bendYaw}>
        <group rotation-z={lean} rotation-x={lean * 0.6}>
          <mesh geometry={trunk()} material={trunkMat} />
          <group position={[TRUNK_BEND, TRUNK_H, 0]}>
            <mesh position-y={0.02} scale={[1, 1.4, 1]} material={crownMat}>
              <sphereGeometry args={[0.07, 12, 8]} />
            </mesh>
            {fronds.map((f, i) => (
              <group key={i} rotation-y={f.yaw} position-y={f.y}>
                <mesh geometry={frond(f.kind, f.variant)} material={leaf()} rotation-z={f.tilt} scale={f.size} />
              </group>
            ))}
          </group>
        </group>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.25, 0.3]} position-y={0.25} />
      </RigidBody>
    </group>
  )
}

const succulentLeaf = new SphereGeometry(1, 10, 6)
/** Small table succulent in a mini deco pot (rosette of fleshy leaves). */
export function Succulent({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const leaves = useMemo(() => {
    const out: { yaw: number; tilt: number; s: number; y: number; light: boolean }[] = []
    const rings: [number, number, number, number][] = [
      [9, 1.15, 1.0, 0.0],
      [7, 0.75, 0.8, 0.01],
      [5, 0.35, 0.6, 0.02],
    ]
    rings.forEach(([n, tilt, s, y], ri) => {
      for (let i = 0; i < n; i++) out.push({ yaw: (i / n) * Math.PI * 2 + ri * 0.4, tilt, s, y, light: ri === 2 })
    })
    return out
  }, [])
  return (
    <group position={position} scale={scale}>
      <group scale={0.32}>
        <mesh geometry={pot()} material={glossy('palmPot', { color: PALETTE.cream, shininess: 70, specular: '#8a8a8a' })} />
        <mesh geometry={potBand()} material={glossy('palmPotBand', { color: PALETTE.teal, shininess: 80, specular: '#aaaaaa' })} />
        <mesh geometry={soilGeometry} position-y={0.47} rotation-x={-Math.PI / 2} material={lambert('soil', { color: '#3a2618' })} />
      </group>
      <group position-y={0.155}>
        {leaves.map((l, i) => (
          <group key={i} rotation-y={l.yaw} position-y={l.y}>
            <mesh
              geometry={succulentLeaf}
              rotation-x={-l.tilt}
              position={[0, 0.02 * l.s, 0.035 * l.s]}
              scale={[0.022 * l.s, 0.012 * l.s, 0.05 * l.s]}
              material={lambert(l.light ? 'succulentLight' : 'succulent', { color: l.light ? '#9fd8a8' : '#5c9e78', emissive: '#0c2418' })}
            />
          </group>
        ))}
      </group>
    </group>
  )
}
