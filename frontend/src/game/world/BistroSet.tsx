/**
 * Free-standing deco bistro table with two 80s diner chairs, built in code.
 * Each chair is one bent chrome tube (sled base and back frame) with a foot rail,
 * a padded vinyl seat and a tufted backrest, both edged with teal piping.
 * Parts that share a material are merged once for every set: a set takes five
 * draw calls, plus a blob shadow under each chair.
 */
import { useMemo } from 'react'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import {
  type BufferGeometry,
  Curve,
  CylinderGeometry,
  Euler,
  Matrix4,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BlobShadow } from '../characters/BlobShadow'
import { collisionGroups } from '../config'
import { glossy } from './materials'
import { marble, tiled, tuftedVinyl } from './textures'
import { PALETTE } from './palette'

/** Chair centres sit this far from the table centre, on local ±Z. */
const CHAIR_Z = 0.78
const TUBE = 0.018
/** Half the distance between the two sides of the chrome frame. */
const FRAME_X = 0.18
const SEAT = { w: 0.42, h: 0.09, d: 0.42, r: 0.035, y: 0.475, z: -0.01 }
const BACK = { w: 0.4, h: 0.34, d: 0.05, r: 0.02, y: 0.73 }
const PIPING = 0.007

/**
 * Straight segments through the given points, one tube ring per point. TubeGeometry
 * spaces rings evenly by length; this keeps them on the points instead, so straight
 * runs take one segment and only the bends are finely divided.
 */
class Polyline extends Curve<Vector3> {
  private readonly points: Vector3[]

  constructor(points: Vector3[]) {
    super()
    this.points = points
  }

  getPoint(t: number, target = new Vector3()) {
    const f = t * (this.points.length - 1)
    const i = Math.min(Math.floor(f), this.points.length - 2)
    return target.lerpVectors(this.points[i], this.points[i + 1], f - i)
  }

  getPointAt(u: number, target?: Vector3) {
    return this.getPoint(u, target)
  }

  getTangentAt(u: number, target?: Vector3) {
    return this.getTangent(u, target)
  }
}

/** Points of a polyline whose corners are rounded with the given radius. */
function rounded(corners: Vector3[], radius: number, closed = false, steps = 4) {
  const n = corners.length
  const out: Vector3[] = closed ? [] : [corners[0]]
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const c = corners[i]
    const a = c.clone().addScaledVector(c.clone().sub(corners[(i - 1 + n) % n]).normalize(), -radius)
    const b = c.clone().addScaledVector(corners[(i + 1) % n].clone().sub(c).normalize(), radius)
    const bend = new QuadraticBezierCurve3(a, c, b)
    for (let s = 0; s <= steps; s++) out.push(bend.getPoint(s / steps))
  }
  out.push(closed ? out[0].clone() : corners[n - 1])
  return out
}

function tube(points: Vector3[], radius: number, closed = false) {
  return new TubeGeometry(new Polyline(points), points.length - 1, radius, 8, closed)
}

/** Closed piping loop around a rounded rectangle of size w × d in the XZ plane. */
function pipingLoop(w: number, d: number, cornerRadius: number) {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, z]) => new Vector3((x * w) / 2, 0, (z * d) / 2))
  return tube(rounded(corners, cornerRadius, true), PIPING, true)
}

function place(g: BufferGeometry, [x, y, z]: [number, number, number], rotation = new Euler()) {
  return g.applyMatrix4(new Matrix4().makeRotationFromEuler(rotation).setPosition(x, y, z))
}

/** One chair in its own space (front toward +Z), grouped by material. */
function chairParts() {
  const legTop = 0.45
  const footY = 0.17
  const frame = tube(
    rounded(
      [
        [-FRAME_X, legTop, 0.16],
        [-FRAME_X, TUBE, 0.2],
        [-FRAME_X, TUBE, -0.21],
        [-FRAME_X, 0.92, -0.27],
        [FRAME_X, 0.92, -0.27],
        [FRAME_X, TUBE, -0.21],
        [FRAME_X, TUBE, 0.2],
        [FRAME_X, legTop, 0.16],
      ].map(([x, y, z]) => new Vector3(x, y, z)),
      0.06,
    ),
    TUBE,
  )
  // the foot rail joins the front legs; the backrest leans with the rear posts
  const footZ = 0.16 + (0.04 * (legTop - footY)) / (legTop - TUBE)
  const lean = Math.atan2(0.06, 0.92 - TUBE)
  const postZ = -0.21 - (0.06 * (BACK.y - TUBE)) / (0.92 - TUBE)
  const backZ = postZ + TUBE + BACK.d / 2
  const backRotation = new Euler(-lean, 0, 0)
  // stood up in the backrest's plane, on its front rim where the rounded edge starts
  const backPiping = pipingLoop(BACK.w, BACK.h, BACK.r)
    .rotateX(Math.PI / 2)
    .translate(0, 0, BACK.d / 2 - BACK.r)
  return {
    chrome: [
      frame,
      place(new CylinderGeometry(TUBE * 0.8, TUBE * 0.8, FRAME_X * 2, 8, 1, true), [0, footY, footZ], new Euler(0, 0, Math.PI / 2)),
    ],
    seat: [place(new RoundedBoxGeometry(SEAT.w, SEAT.h, SEAT.d, 3, SEAT.r), [0, SEAT.y, SEAT.z])],
    back: [place(new RoundedBoxGeometry(BACK.w, BACK.h, BACK.d, 3, BACK.r), [0, BACK.y, backZ], backRotation)],
    edge: [
      // round the seat's sides, where its rounded top edge starts
      place(pipingLoop(SEAT.w, SEAT.d, SEAT.r), [0, SEAT.y + SEAT.h / 2 - SEAT.r, SEAT.z]),
      place(backPiping, [0, BACK.y, backZ], backRotation),
    ],
  }
}

function merge(parts: BufferGeometry[]) {
  // RoundedBoxGeometry has no index; the others do, and merging needs them all alike
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  if (!merged) throw new Error('BistroSet: could not merge geometry')
  return merged
}

let shared: Record<'chrome' | 'edge' | 'top' | 'seat' | 'back', BufferGeometry> | null = null

/** The whole set, table and both chairs, as one geometry per material (built once). */
function setGeometry() {
  if (shared) return shared
  const parts: Record<keyof NonNullable<typeof shared>, BufferGeometry[]> = {
    chrome: [
      place(new CylinderGeometry(0.045, 0.045, 0.74, 8), [0, 0.37, 0]),
      place(new CylinderGeometry(0.26, 0.3, 0.04, 14), [0, 0.02, 0]),
    ],
    edge: [place(new CylinderGeometry(0.5, 0.5, 0.045, 22), [0, 0.75, 0])],
    top: [place(new CylinderGeometry(0.47, 0.47, 0.02, 22), [0, 0.78, 0])],
    seat: [],
    back: [],
  }
  for (const side of [-1, 1]) {
    const toSet = new Matrix4().makeRotationY(side > 0 ? Math.PI : 0).setPosition(0, 0, side * CHAIR_Z)
    for (const [material, geometries] of Object.entries(chairParts()) as [keyof typeof parts, BufferGeometry[]][]) {
      parts[material].push(...geometries.map((g) => g.applyMatrix4(toSet)))
    }
  }
  shared = {
    chrome: merge(parts.chrome),
    edge: merge(parts.edge),
    top: merge(parts.top),
    seat: merge(parts.seat),
    back: merge(parts.back),
  }
  return shared
}

export function BistroSet({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const geo = useMemo(setGeometry, [])
  const mats = useMemo(
    () => ({
      chrome: glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' }),
      top: glossy('tableTop', { map: tiled(marble(), 1, 1), shininess: 110 }),
      edge: glossy('tableEdge', { color: PALETTE.teal, shininess: 80 }),
      seat: glossy('boothSeat', { color: PALETTE.vinyl, shininess: 45, specular: '#6a4a5a' }),
      back: glossy('bistroBack', { map: tiled(tuftedVinyl(PALETTE.vinyl), 2, 2), shininess: 45, specular: '#6a4a5a' }),
    }),
    [],
  )
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh geometry={geo.chrome} material={mats.chrome} />
      <mesh geometry={geo.edge} material={mats.edge} />
      <mesh geometry={geo.top} material={mats.top} />
      <mesh geometry={geo.seat} material={mats.seat} />
      <mesh geometry={geo.back} material={mats.back} />
      {[-1, 1].map((side) => (
        <group key={side} position-z={side * CHAIR_Z}>
          <BlobShadow radius={0.36} opacity={0.6} />
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.4, 0.5]} position-y={0.4} />
        {/* chairs block the player but not the camera */}
        <CylinderCollider args={[0.45, 0.24]} position={[0, 0.45, CHAIR_Z]} collisionGroups={collisionGroups.smallProp} />
        <CylinderCollider args={[0.45, 0.24]} position={[0, 0.45, -CHAIR_Z]} collisionGroups={collisionGroups.smallProp} />
      </RigidBody>
    </group>
  )
}
