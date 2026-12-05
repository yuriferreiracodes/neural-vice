/** Bilinear + mipmapped sampling for every texture (procedural and GLTF). */
import { LinearFilter, LinearMipmapLinearFilter, type Material, type Texture } from 'three'

export function filterTexture<T extends Texture>(texture: T): T {
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const TEXTURE_SLOTS = ['map', 'emissiveMap', 'alphaMap'] as const

export function filterMaterialTextures(material: Material) {
  const m = material as unknown as Record<string, Texture | null | undefined>
  for (const slot of TEXTURE_SLOTS) {
    const tex = m[slot]
    if (tex && !tex.userData.filtered) {
      tex.userData.filtered = true
      filterTexture(tex)
    }
  }
}
