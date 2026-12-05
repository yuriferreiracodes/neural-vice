/**
 * Procedural textures painted on canvas in the Miami art-deco palette.
 * Painters work in small "base pixel" units; the canvas is LOOK.textureDetail
 * times larger and gets fine grain, so filtered surfaces keep some detail.
 * Every generator is seeded so the bar looks identical on every load.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { filterTexture } from '../rendering/textureFiltering'
import { LOOK } from '../config'
import { PALETTE } from './palette'

type Painter = (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cache = new Map<string, CanvasTexture>()

function make(key: string, w: number, h: number, seed: number, paint: Painter, repeat = true, grain = repeat ? 14 : 5) {
  const hit = cache.get(key)
  if (hit) return hit
  const detail = LOOK.textureDetail
  const canvas = document.createElement('canvas')
  canvas.width = w * detail
  canvas.height = h * detail
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.scale(detail, detail)
  paint(g, w, h, mulberry32(seed))
  if (grain > 0) addGrain(g, canvas.width, canvas.height, mulberry32(seed + 1), grain)
  const tex = filterTexture(new CanvasTexture(canvas))
  tex.colorSpace = SRGBColorSpace
  if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping
  tex.userData.filtered = true
  cache.set(key, tex)
  return tex
}

/** Per-pixel luminance noise at full canvas resolution (keeps alpha). */
function addGrain(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, amount: number) {
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    const n = (rnd() - 0.5) * amount
    d[i] = Math.max(0, Math.min(255, d[i] + n))
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n))
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n))
  }
  g.putImageData(img, 0, 0)
}

/** Returns a clone sharing the image, so each surface can have its own repeat. */
export function tiled(tex: CanvasTexture, rx: number, ry: number) {
  const t = tex.clone()
  t.repeat.set(rx, ry)
  t.userData.filtered = true
  t.needsUpdate = true
  return t
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, count: number, color: string, alpha = 1, size = 1) {
  g.globalAlpha = alpha
  g.fillStyle = color
  for (let i = 0; i < count; i++) g.fillRect(rnd() * w, rnd() * h, size, size)
  g.globalAlpha = 1
}

/** Polished cream and teal tiles, 2x2 per texture (one texture = 1 m). */
export const checkerFloor = () =>
  make('checker', 32, 32, 7, (g, w, h, rnd) => {
    const s = w / 2
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? PALETTE.deepTeal : PALETTE.cream
        g.fillRect(x * s, y * s, s, s)
      }
    // terrazzo chips
    speckle(g, w, h, rnd, 70, PALETTE.pink, 0.35, 0.6)
    speckle(g, w, h, rnd, 70, PALETTE.white, 0.35, 0.6)
    g.fillStyle = 'rgba(40,20,40,0.35)'
    for (const p of [0, s]) {
      g.fillRect(0, p, w, 0.4)
      g.fillRect(p, 0, 0.4, h)
    }
  })

/** Pastel stucco (one texture = 1 m). */
export const stucco = (color: string) =>
  make(`stucco:${color}`, 32, 32, 11, (g, w, h, rnd) => {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,20,60,0.045)'
      const r = 0.4 + rnd() * 1.1
      g.beginPath()
      g.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2)
      g.fill()
    }
  })

/** Lacquered deco panel with vertical grooves (wainscot, counter fronts, cabinets). */
export const decoPanel = (color: string, groove = 'rgba(0,0,0,0.22)', shine = 'rgba(255,255,255,0.18)') =>
  make(`deco:${color}`, 32, 32, 3, (g, w, h) => {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 8) {
      g.fillStyle = groove
      g.fillRect(x, 0, 1, h)
      g.fillStyle = shine
      g.fillRect(x + 1, 0, 0.6, h)
    }
    const grad = g.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, 'rgba(255,255,255,0.12)')
    grad.addColorStop(1, 'rgba(0,0,0,0.12)')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  })

/** Cream marble with pink veins (bar tops, table tops). */
export const marble = () =>
  make('marble', 32, 32, 5, (g, w, h, rnd) => {
    g.fillStyle = PALETTE.cream
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(214,120,160,0.45)'
    g.lineWidth = 0.4
    for (let i = 0; i < 7; i++) {
      g.beginPath()
      let x = rnd() * w
      let y = 0
      g.moveTo(x, y)
      while (y < h) {
        x += (rnd() - 0.5) * 6
        y += 2 + rnd() * 3
        g.lineTo(x, y)
      }
      g.stroke()
    }
  })

/** Lavender ceiling panels. */
export const ceilingTiles = () =>
  make('ceiling', 16, 16, 13, (g, w, h, rnd) => {
    g.fillStyle = '#35255a'
    g.fillRect(0, 0, w, h)
    speckle(g, w, h, rnd, 30, '#4a3678', 0.6)
    g.fillStyle = '#2e1f4d'
    g.fillRect(0, 0, w, 0.6)
    g.fillRect(0, 0, 0.6, h)
  })

/** Sunset-gradient glass mosaic behind the bottle shelves. */
export const sunsetGlow = () =>
  make('sunsetGlow', 32, 16, 17, (g, w, h, rnd) => {
    const grad = g.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#ff5fa8')
    grad.addColorStop(0.55, '#ff9a6a')
    grad.addColorStop(1, '#ffd27a')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 2)
      for (let x = 0; x < w; x += 2) {
        g.fillStyle = `rgba(255,255,255,${rnd() * 0.25})`
        g.fillRect(x + 0.15, y + 0.15, 1.7, 1.7)
      }
  })

export const feltTexture = () =>
  make('felt', 16, 16, 19, (g, w, h, rnd) => {
    g.fillStyle = '#1f7f9a'
    g.fillRect(0, 0, w, h)
    speckle(g, w, h, rnd, 40, '#17647a', 1)
    speckle(g, w, h, rnd, 20, '#2a96b4', 1)
  })

/** Hot-pink carpet with a teal art-deco fan pattern (one texture = 1 m). */
export const decoCarpet = () =>
  make('carpet', 32, 32, 21, (g, w, h) => {
    g.fillStyle = '#c2306f'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = PALETTE.mint
    g.lineWidth = 0.7
    for (const [cx, cy] of [
      [0, 32],
      [32, 32],
      [16, 16],
      [0, 0],
      [32, 0],
    ]) {
      for (let r = 4; r <= 12; r += 4) {
        g.beginPath()
        g.arc(cx, cy, r, Math.PI, 2 * Math.PI)
        g.stroke()
      }
    }
    g.fillStyle = 'rgba(255,200,120,0.5)'
    g.fillRect(0, 15.6, w, 0.8)
  })

/** Tufted vinyl upholstery (booth backs). */
export const tuftedVinyl = (color: string) =>
  make(`tufted:${color}`, 16, 16, 23, (g, w, h) => {
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    for (let y = 0; y <= h; y += 8)
      for (let x = (y / 8) % 2 ? 4 : 0; x <= w; x += 8) {
        const grad = g.createRadialGradient(x, y, 0, x, y, 4)
        grad.addColorStop(0, 'rgba(60,0,30,0.55)')
        grad.addColorStop(1, 'rgba(255,255,255,0.08)')
        g.fillStyle = grad
        g.beginPath()
        g.arc(x, y, 4, 0, Math.PI * 2)
        g.fill()
      }
  })

/** Palm frond with transparent gaps between leaflets (use alphaTest). */
export const palmLeaf = () =>
  make(
    'palmLeaf',
    32,
    16,
    25,
    (g, w, h) => {
      g.clearRect(0, 0, w, h)
      g.strokeStyle = '#2e7a3a'
      g.lineWidth = 0.8
      g.beginPath()
      g.moveTo(0, h / 2)
      g.lineTo(w, h / 2)
      g.stroke()
      for (let x = 1; x < w - 1; x += 1.3) {
        const t = x / w
        const len = (h / 2) * Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.95
        g.strokeStyle = t % 0.2 > 0.1 ? '#3fae5a' : '#2f9a4c'
        g.lineWidth = 0.7
        for (const dir of [-1, 1]) {
          g.beginPath()
          g.moveTo(x, h / 2)
          g.lineTo(x + 2.2, h / 2 + dir * len)
          g.stroke()
        }
      }
    },
    false,
    0,
  )

/** Neon palm-and-sunset sign (original art). */
export const neonPalm = () =>
  make(
    'neonPalm',
    64,
    64,
    27,
    (g) => {
      g.clearRect(0, 0, 64, 64)
      g.lineCap = 'round'
      const tube = (color: string, draw: () => void) => {
        g.shadowColor = color
        g.shadowBlur = 4
        g.strokeStyle = color
        g.lineWidth = 2.2
        g.beginPath()
        draw()
        g.stroke()
        g.shadowBlur = 0
        g.strokeStyle = 'rgba(255,255,255,0.8)'
        g.lineWidth = 0.7
        g.beginPath()
        draw()
        g.stroke()
      }
      tube(PALETTE.hotPink, () => g.arc(40, 44, 14, Math.PI, 0))
      tube(PALETTE.hotPink, () => {
        g.moveTo(22, 44)
        g.lineTo(58, 44)
      })
      tube('#39ff8f', () => {
        g.moveTo(26, 58)
        g.quadraticCurveTo(22, 36, 30, 16)
      })
      for (const [ex, ey] of [
        [12, 24],
        [16, 10],
        [34, 6],
        [48, 14],
        [50, 26],
      ])
        tube('#39ff8f', () => {
          g.moveTo(30, 16)
          g.quadraticCurveTo((30 + ex) / 2, Math.min(ey, 16) - 6, ex, ey)
        })
    },
    false,
    0,
  )

/** Night view for the windows: sunset sky, skyline with lit windows, palms. */
export const nightWindow = () =>
  make(
    'nightWindow',
    96,
    64,
    23,
    (g, w, h, rnd) => {
      const sky = g.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, '#0d0626')
      sky.addColorStop(0.55, '#4a1a5c')
      sky.addColorStop(0.8, '#c2406b')
      sky.addColorStop(1, '#ff9a5a')
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)
      speckle(g, w, h * 0.4, rnd, 25, '#ffffff', 0.8)
      g.fillStyle = '#ffd9e8'
      g.beginPath()
      g.arc(74, 12, 5, 0, Math.PI * 2)
      g.fill()
      // skyline
      let x = 0
      while (x < w) {
        const bw = 6 + Math.floor(rnd() * 10)
        const bh = 14 + Math.floor(rnd() * 26)
        g.fillStyle = '#120a1c'
        g.fillRect(x, h - bh, bw, bh)
        for (let wy = h - bh + 2; wy < h - 2; wy += 3)
          for (let wx = x + 1; wx < x + bw - 1; wx += 2)
            if (rnd() > 0.62) {
              g.fillStyle = rnd() > 0.3 ? '#ffd27a' : '#6ef2ff'
              g.fillRect(wx, wy, 1, 1)
            }
        x += bw + Math.floor(rnd() * 3)
      }
      // palm silhouettes
      const palm = (px: number, ph: number) => {
        g.fillStyle = '#06030a'
        for (let i = 0; i < ph; i++) g.fillRect(px + Math.round(Math.sin(i / 6) * 2), h - i, 2, 1)
        const top = h - ph
        for (let a = 0; a < 7; a++) {
          const ang = -Math.PI + (a / 6) * Math.PI
          for (let r = 0; r < 12; r++) {
            const fx = px + Math.cos(ang) * r
            const fy = top + Math.sin(ang) * r * 0.5 + (r * r) / 18
            g.fillRect(Math.round(fx), Math.round(fy), 2, 1)
          }
        }
      }
      palm(14, 44)
      palm(60, 52)
    },
    false,
  )

/** Text-based emissive sign with a soft glow baked in. */
export function neonText(key: string, text: string, color: string, opts: { w?: number; h?: number; font?: string } = {}) {
  const w = opts.w ?? 256
  const h = opts.h ?? 64
  return make(
    `neon:${key}`,
    w,
    h,
    1,
    (g) => {
      g.clearRect(0, 0, w, h)
      let size = Math.floor(h * 0.62)
      const font = (px: number) => opts.font ?? `italic bold ${px}px "Brush Script MT", "Segoe Script", cursive, sans-serif`
      g.font = font(size)
      // Shrink until the text (plus glow) fits the canvas.
      while (size > 8 && g.measureText(text).width > w * 0.86) g.font = font(--size)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.shadowColor = color
      g.shadowBlur = h * 0.25
      g.fillStyle = color
      g.fillText(text, w / 2, h / 2)
      g.shadowBlur = 0
      g.fillStyle = '#ffffff'
      g.globalAlpha = 0.7
      g.fillText(text, w / 2, h / 2)
    },
    false,
  )
}

/** Original poster art (no real brands). */
export function poster(kind: 'sunset' | 'synth' | 'cocktail') {
  return make(
    `poster:${kind}`,
    48,
    72,
    kind.length * 31,
    (g, w, h, rnd) => {
      if (kind === 'sunset') {
        const sky = g.createLinearGradient(0, 0, 0, h)
        sky.addColorStop(0, '#2b0f4c')
        sky.addColorStop(0.6, '#ff4f8b')
        sky.addColorStop(1, '#ffb347')
        g.fillStyle = sky
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#ffe066'
        g.beginPath()
        g.arc(w / 2, h * 0.58, 13, Math.PI, 0)
        g.fill()
        g.fillStyle = '#2b0f4c'
        for (let y = h * 0.47; y < h * 0.58; y += 3) g.fillRect(0, y, w, 1)
        g.fillStyle = '#1a0b2e'
        g.fillRect(0, h * 0.58, w, h)
        g.fillStyle = '#00e5ff'
        for (let i = 0; i < 8; i++) g.fillRect(0, h * 0.6 + i * i * 0.7, w, 1)
        g.fillStyle = '#ffffff'
        g.font = 'bold 9px monospace'
        g.textAlign = 'center'
        g.fillText('PORT', w / 2, 12)
        g.fillText('NEON', w / 2, 22)
      } else if (kind === 'synth') {
        g.fillStyle = '#0b0b1e'
        g.fillRect(0, 0, w, h)
        for (let i = 0; i < 6; i++) {
          g.strokeStyle = i % 2 ? '#ff2bd6' : '#22e4ff'
          g.strokeRect(6 + i * 2, 18 + i * 2, w - 12 - i * 4, 28 - i * 4)
        }
        g.fillStyle = '#ff2bd6'
        g.font = 'bold 8px monospace'
        g.textAlign = 'center'
        g.fillText('SYNTH', w / 2, 10)
        g.fillStyle = '#22e4ff'
        g.fillText('NIGHTS', w / 2, 60)
        g.fillStyle = '#ffffff'
        g.font = '6px monospace'
        g.fillText('FRI 10PM', w / 2, 68)
      } else {
        g.fillStyle = '#ffd1dc'
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#0fb5ae'
        g.fillRect(0, 0, w, 8)
        g.fillRect(0, h - 8, w, 8)
        g.fillStyle = '#e83f6f'
        g.beginPath()
        g.moveTo(10, 22)
        g.lineTo(38, 22)
        g.lineTo(24, 40)
        g.fill()
        g.fillStyle = '#4a2c2a'
        g.fillRect(23, 40, 2, 14)
        g.fillRect(16, 54, 16, 2)
        g.fillStyle = '#2a9d8f'
        g.fillRect(30, 14, 2, 10)
        g.fillStyle = '#3d1d4d'
        g.font = 'bold 7px monospace'
        g.textAlign = 'center'
        g.fillText('HAPPY HR', w / 2, 66)
      }
      speckle(g, w, h, rnd, 30, '#000', 0.25)
    },
    false,
  )
}

export function signTexture(key: string, text: string, bg: string, fg: string, w = 64, h = 16) {
  return make(
    `sign:${key}`,
    w,
    h,
    2,
    (g) => {
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
      g.fillStyle = fg
      let size = Math.floor(h * 0.7)
      g.font = `bold ${size}px monospace`
      while (size > 6 && g.measureText(text).width > w * 0.9) g.font = `bold ${--size}px monospace`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, w / 2, h / 2 + 1)
    },
    false,
  )
}

/** Original beach-at-dusk painting for the picture frames. */
export const painting = () =>
  make(
    'painting',
    64,
    40,
    29,
    (g, w, h, rnd) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.6)
      sky.addColorStop(0, '#3a1460')
      sky.addColorStop(1, '#ff7a6b')
      g.fillStyle = sky
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#ffd36b'
      g.beginPath()
      g.arc(w * 0.62, h * 0.6, 8, Math.PI, 0)
      g.fill()
      g.fillStyle = '#145c7a'
      g.fillRect(0, h * 0.6, w, h)
      g.fillStyle = '#ffb36b'
      for (let i = 0; i < 6; i++) g.fillRect(w * 0.62 - 7 + i, h * 0.62 + i * 2, 14 - i * 2, 1)
      g.fillStyle = '#e8c48a'
      g.fillRect(0, h * 0.85, w, h)
      g.fillStyle = '#12061c'
      for (let i = 0; i < 22; i++) g.fillRect(10 + Math.round(Math.sin(i / 5) * 2), h - i - 4, 2, 1)
      for (let a = 0; a < 6; a++) {
        const ang = -Math.PI + (a / 5) * Math.PI
        for (let r = 0; r < 9; r++) g.fillRect(Math.round(10 + Math.cos(ang) * r), Math.round(h - 26 + Math.sin(ang) * r * 0.5 + (r * r) / 14), 2, 1)
      }
      speckle(g, w, h, rnd, 40, '#000', 0.15)
    },
    false,
  )

/** Vertical fade (opaque top, transparent bottom) used as an alpha map for light shafts. */
export const verticalFade = () =>
  make(
    'verticalFade',
    4,
    32,
    1,
    (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.5, '#555555')
      grad.addColorStop(1, '#000000')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    },
    false,
  )

/** Neutral velvet: fine horizontal weave and soft nap; tinted by the material colour. */
export const velvet = () =>
  make(
    'velvet',
    32,
    32,
    61,
    (g, w, h, rnd) => {
      g.fillStyle = '#f0f0f0'
      g.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 0.5) {
        g.fillStyle = Math.floor(y * 2) % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'
        g.fillRect(0, y, w, 0.25)
      }
      speckle(g, w, h, rnd, 160, '#000000', 0.05, 1.5)
      speckle(g, w, h, rnd, 160, '#ffffff', 0.06, 1.5)
    },
    true,
    10,
  )

/** Palm trunk: leaf-scar bands with a diamond cross-hatch. */
export const palmBark = () =>
  make(
    'palmBark',
    16,
    32,
    71,
    (g, w, h, rnd) => {
      g.fillStyle = '#a07a52'
      g.fillRect(0, 0, w, h)
      g.lineWidth = 0.45
      g.strokeStyle = 'rgba(70,46,28,0.55)'
      for (let y = 0; y < h; y += 4) {
        for (let x = -4; x < w + 4; x += 4) {
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + 2, y + 4)
          g.moveTo(x + 4, y)
          g.lineTo(x + 2, y + 4)
          g.stroke()
        }
        g.fillStyle = 'rgba(60,40,24,0.7)'
        g.fillRect(0, y + 3.4, w, 0.6)
      }
      speckle(g, w, h, rnd, 90, '#d8b890', 0.25, 0.8)
    },
    true,
    14,
  )

/** Bottle label strip (four faces around the bottle); white, tinted per instance. */
export const bottleLabel = () =>
  make(
    'bottleLabel',
    64,
    16,
    81,
    (g, w, h) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(60,40,20,0.55)'
      g.fillRect(0, 0.5, w, 0.8)
      g.fillRect(0, h - 1.3, w, 0.8)
      for (let i = 0; i < 4; i++) {
        const cx = (i + 0.5) * (w / 4)
        g.strokeStyle = 'rgba(60,40,20,0.6)'
        g.lineWidth = 0.6
        g.beginPath()
        g.ellipse(cx, h * 0.38, 3.2, 2.2, 0, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = 'rgba(40,25,15,0.65)'
        g.fillRect(cx - 4.5, h * 0.62, 9, 1)
        g.fillRect(cx - 3, h * 0.76, 6, 0.7)
      }
    },
    false,
    4,
  )
