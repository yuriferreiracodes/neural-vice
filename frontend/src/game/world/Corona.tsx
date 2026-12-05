import { useMemo } from 'react'
import { AdditiveBlending, CanvasTexture, Color, SpriteMaterial } from 'three'

let glowTexture: CanvasTexture | null = null
function glow() {
  if (glowTexture) return glowTexture
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.15, 'rgba(255,255,255,0.65)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.15)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  glowTexture = new CanvasTexture(c)
  return glowTexture
}

/**
 * GTA-style light corona: an additive, camera-facing flare on a light source.
 * Depth-tested so walls hide it.
 */
export function Corona({ position, color = '#ffd9a0', size = 0.8, intensity = 1 }: { position: [number, number, number]; color?: string; size?: number; intensity?: number }) {
  const material = useMemo(
    () =>
      new SpriteMaterial({
        map: glow(),
        color: new Color(color).multiplyScalar(intensity),
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    [color, intensity],
  )
  return <sprite position={position} scale={[size, size, 1]} material={material} renderOrder={3} />
}
