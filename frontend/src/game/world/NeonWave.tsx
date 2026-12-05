import { useMemo } from 'react'
import { Curve, TubeGeometry, Vector3 } from 'three'
import { neon } from './materials'

class WaveCurve extends Curve<Vector3> {
  constructor(
    private readonly length: number,
    private readonly amplitude: number,
    private readonly waves: number,
  ) {
    super()
  }
  getPoint(t: number, target = new Vector3()) {
    return target.set((t - 0.5) * this.length, Math.sin(t * this.waves * Math.PI * 2) * this.amplitude, 0)
  }
}

/** Wavy neon tube, the classic beach-deco squiggle. */
export function NeonWave({
  position,
  rotationY = 0,
  length,
  color,
  amplitude = 0.09,
  waves = Math.max(2, Math.round(length * 1.4)),
}: {
  position: [number, number, number]
  rotationY?: number
  length: number
  color: string
  amplitude?: number
  waves?: number
}) {
  const geometry = useMemo(() => new TubeGeometry(new WaveCurve(length, amplitude, waves), Math.round(waves * 16), 0.022, 5), [length, amplitude, waves])
  return <mesh geometry={geometry} position={position} rotation-y={rotationY} material={neon(color, 2.6)} />
}
