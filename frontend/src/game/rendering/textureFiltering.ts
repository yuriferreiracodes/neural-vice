/** Bilinear + mipmapped sampling for the textures painted in code. */
import { LinearFilter, LinearMipmapLinearFilter, type Texture } from 'three'

export function filterTexture<T extends Texture>(texture: T): T {
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
