import { useMemo } from 'react'
import { CanvasTexture } from 'three'

let shared: CanvasTexture | null = null
function blobTexture() {
  if (shared) return shared
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(16, 16, 2, 16, 16, 16)
  grad.addColorStop(0, 'rgba(0,0,0,0.85)')
  grad.addColorStop(0.6, 'rgba(0,0,0,0.45)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 32)
  shared = new CanvasTexture(c)
  return shared
}

/** Era-appropriate fake shadow: a dark disc under the feet (no shadow maps). */
export function BlobShadow({ radius = 0.45, opacity = 0.8 }: { radius?: number; opacity?: number }) {
  const map = useMemo(blobTexture, [])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.012} renderOrder={1}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial map={map} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  )
}
