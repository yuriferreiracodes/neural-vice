/**
 * Free-standing deco bistro table with two 80s diner chairs, built in code.
 * Each chair is one bent chrome tube (sled base and back frame) with a foot rail,
 * a padded vinyl seat and a tufted backrest, both edged with teal piping.
 * Parts that share a material are merged once for every set: a set takes five
 * draw calls, plus a blob shadow under each chair.
 */
import { useMemo } from 'react'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { type BufferGeometry, Curve, CylinderGeometry, Euler, Matrix4, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BlobShadow } from '../characters/BlobShadow'
import { collisionGroups } from '../config'
import { chrome, marbleTop, tealEdge, tuftedVinyl, vinylSeat } from './materials'

/** Chairs sit on local -Z and +Z, this far from the table centre, facing it. */
const SIDES = [-1, 1] as const
const CHAIR_Z = 0.78

const TUBE = 0.018
const PIPING = 0.007
const RADIAL_SEGMENTS = 8
const SEAT = { w: 0.42, h: 0.09, d: 0.42, r: 0.035, y: 0.475, z: -0.01 }
const BACK = { w: 0.4, h: 0.34, d: 0.05, r: 0.02, y: 0.73 }
const FOOT_RAIL_Y = 0.17

/** Right side of the chrome frame, front to back; the left side mirrors it (chair front is +Z). */
const FRAME_X = 0.18
const LEG_TOP = new Vector3(FRAME_X, 0.45, 0.16) // hidden inside the seat
const FRONT_FOOT = new Vector3(FRAME_X, TUBE, 0.2)
const REAR_FOOT = new Vector3(FRAME_X, TUBE, -0.21)
const POST_TOP = new Vector3(FRAME_X, 0.92, -0.27)
const FRAME_BEND = 0.06

const PARTS = ['chrome', 'edge', 'top', 'seat', 'back'] as const
type Part = (typeof PARTS)[number]
type Parts = Record<Part, BufferGeometry[]>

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
    const corner = corners[i]
    const prev = corners[(i - 1 + n) % n]
    const next = corners[(i + 1) % n]
    const start = corner.clone().addScaledVector(corner.clone().sub(prev).normalize(), -radius)
    const end = corner.clone().addScaledVector(next.clone().sub(corner).normalize(), radius)
    const bend = new QuadraticBezierCurve3(start, corner, end)
    for (let s = 0; s <= steps; s++) out.push(bend.getPoint(s / steps))
  }
  out.push(closed ? out[0].clone() : corners[n - 1])
  return out
}

function tube(points: Vector3[], radius: number, closed = false) {
  return new TubeGeometry(new Polyline(points), points.length - 1, radius, RADIAL_SEGMENTS, closed)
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

/** Point on the straight tube from a to b at height y. */
function atHeight(a: Vector3, b: Vector3, y: number) {
  return new Vector3().lerpVectors(a, b, (y - a.y) / (b.y - a.y))
}

function place(g: BufferGeometry, [x, y, z]: [number, number, number], rotation = new Euler()) {
  return g.applyMatrix4(new Matrix4().makeRotationFromEuler(rotation).setPosition(x, y, z))
}

/** One chair in its own space (front toward +Z), grouped by material. */
function chairParts(): Partial<Parts> {
  const rightSide = [LEG_TOP, FRONT_FOOT, REAR_FOOT, POST_TOP]
  const leftSide = rightSide.map((p) => p.clone().setX(-p.x))
  const frame = tube(rounded([...leftSide, ...[...rightSide].reverse()], FRAME_BEND), TUBE)

  const footRail = new CylinderGeometry(TUBE * 0.8, TUBE * 0.8, FRAME_X * 2, RADIAL_SEGMENTS, 1, true)
  const footRailZ = atHeight(LEG_TOP, FRONT_FOOT, FOOT_RAIL_Y).z

  // the backrest leans with the rear posts, its back face against them
  const lean = new Euler(-Math.atan2(REAR_FOOT.z - POST_TOP.z, POST_TOP.y - REAR_FOOT.y), 0, 0)
  const backZ = atHeight(REAR_FOOT, POST_TOP, BACK.y).z + TUBE + BACK.d / 2
  // stood up in the backrest's plane, on its front rim where the rounded edge starts
  const backPiping = pipingLoop(BACK.w, BACK.h, BACK.r)
    .rotateX(Math.PI / 2)
    .translate(0, 0, BACK.d / 2 - BACK.r)

  return {
    chrome: [frame, place(footRail, [0, FOOT_RAIL_Y, footRailZ], new Euler(0, 0, Math.PI / 2))],
    seat: [place(new RoundedBoxGeometry(SEAT.w, SEAT.h, SEAT.d, 3, SEAT.r), [0, SEAT.y, SEAT.z])],
    back: [place(new RoundedBoxGeometry(BACK.w, BACK.h, BACK.d, 3, BACK.r), [0, BACK.y, backZ], lean)],
    edge: [
      // round the seat's sides, where its rounded top edge starts
      place(pipingLoop(SEAT.w, SEAT.d, SEAT.r), [0, SEAT.y + SEAT.h / 2 - SEAT.r, SEAT.z]),
      place(backPiping, [0, BACK.y, backZ], lean),
    ],
  }
}

function merge(parts: BufferGeometry[]) {
  // RoundedBoxGeometry has no index; the others do, and merging needs them all alike
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  if (!merged) throw new Error('BistroSet: could not merge geometry')
  return merged
}

let shared: Record<Part, BufferGeometry> | null = null

/** The whole set, table and both chairs, as one geometry per material (built once). */
function setGeometry() {
  if (shared) return shared
  const parts: Parts = {
    chrome: [
      place(new CylinderGeometry(0.045, 0.045, 0.74, 8), [0, 0.37, 0]),
      place(new CylinderGeometry(0.26, 0.3, 0.04, 14), [0, 0.02, 0]),
    ],
    edge: [place(new CylinderGeometry(0.5, 0.5, 0.045, 22), [0, 0.75, 0])],
    top: [place(new CylinderGeometry(0.47, 0.47, 0.02, 22), [0, 0.78, 0])],
    seat: [],
    back: [],
  }
  for (const side of SIDES) {
    const chair = chairParts()
    const toSet = new Matrix4().makeRotationY(side > 0 ? Math.PI : 0).setPosition(0, 0, side * CHAIR_Z)
    for (const part of PARTS) parts[part].push(...(chair[part] ?? []).map((g) => g.applyMatrix4(toSet)))
  }
  shared = Object.fromEntries(PARTS.map((part) => [part, merge(parts[part])])) as Record<Part, BufferGeometry>
  return shared
}

export function BistroSet({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const geo = useMemo(setGeometry, [])
  const mats = useMemo(
    () => ({
      chrome: chrome(),
      edge: tealEdge(),
      top: marbleTop(),
      seat: vinylSeat(),
      back: tuftedVinyl('bistroBack', 2, 2),
    }),
    [],
  )
  return (
    <group position={position} rotation-y={rotationY}>
      {PARTS.map((part) => (
        <mesh key={part} geometry={geo[part]} material={mats[part]} />
      ))}
      {SIDES.map((side) => (
        <group key={side} position-z={side * CHAIR_Z}>
          <BlobShadow radius={0.36} opacity={0.6} />
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.4, 0.5]} position-y={0.4} />
        {/* chairs block the player but not the camera */}
        {SIDES.map((side) => (
          <CylinderCollider
            key={side}
            args={[0.45, 0.24]}
            position={[0, 0.45, side * CHAIR_Z]}
            collisionGroups={collisionGroups.smallProp}
          />
        ))}
      </RigidBody>
    </group>
  )
}
