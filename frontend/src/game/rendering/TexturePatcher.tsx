import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import type { Material, Mesh } from 'three'
import { filterMaterialTextures } from './textureFiltering'

/**
 * Imported assets ship with "nearest" samplers (pixel-art packs). This walks the
 * scene periodically and switches any texture it has not seen to smooth filtering.
 */
export function TexturePatcher({ intervalMs = 500 }: { intervalMs?: number }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const patch = () =>
      scene.traverse((obj) => {
        const mesh = obj as Mesh
        if (!mesh.isMesh) return
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[]
        mats.forEach((m) => m && filterMaterialTextures(m))
      })
    patch()
    const id = window.setInterval(patch, intervalMs)
    return () => window.clearInterval(id)
  }, [scene, intervalMs])
  return null
}
