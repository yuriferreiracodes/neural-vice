import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Texture,
} from 'three'
import { FRAME, LOOK } from '../config'
import { perfStats } from '../perf'

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

/** Keeps only the energy above the threshold (bright neon, bulbs, specular hits). */
const brightPassShader = /* glsl */ `
uniform sampler2D tInput;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float b = max(max(c.r, c.g), c.b);
  float k = max(b - uThreshold, 0.0) / max(b, 1e-4);
  gl_FragColor = vec4(c * k, 1.0);
}
`

/** 9-tap separable Gaussian. */
const blurShader = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb * 0.2270270270;
  c += texture2D(tInput, vUv + uStep * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tInput, vUv - uStep * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tInput, vUv + uStep * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tInput, vUv - uStep * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}
`

// Bloom add -> tone map -> sRGB -> Miami-night grade -> anti-banding dither -> vignette.
const compositeShader = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uBloomStrength;
uniform vec2 uResolution;
uniform float uExposure;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uHighlightAmount;
varying vec2 vUv;

float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  c += texture2D(tBloom, vUv).rgb * uBloomStrength;
  c = toSRGB(aces(c * uExposure));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // Split tone: purple lifted shadows, warm highlights.
  c += uShadowTint * (1.0 - l) * (1.0 - l);
  c = mix(c, c * uHighlightTint * 1.12, smoothstep(0.45, 1.0, l) * uHighlightAmount);
  l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  // 8-bit output: a 1-level ordered dither prevents banding in the haze.
  c += (bayer4(floor(vUv * uResolution)) - 0.5) / 255.0;
  vec2 d = vUv - 0.5;
  c *= mix(0.78, 1.0, smoothstep(0.75, 0.25, dot(d, d) * 2.2));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`

function makeTarget(filter: typeof LinearFilter, depth: boolean) {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: filter, magFilter: filter, depthBuffer: depth })
}

function pass(fragmentShader: string, uniforms: Record<string, { value: unknown }>) {
  return new ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false })
}

/** ?res=480 overrides the internal resolution (the e2e test uses it: software WebGL is slow). */
const TARGET_HEIGHT = Number(new URLSearchParams(window.location.search).get('res')) || LOOK.targetHeight

/**
 * Renders the scene into a low-resolution target (LOOK.targetHeight lines), adds bloom and
 * upscales softly through the colour-grade pass.
 * Takes over R3F's render loop.
 */
export function PostProcessing() {
  const { gl, scene, camera, size } = useThree()

  const pipeline = useMemo(() => {
    const sceneTarget = makeTarget(LinearFilter, true)
    const bloomA = makeTarget(LinearFilter, false)
    const bloomB = makeTarget(LinearFilter, false)
    const bright = pass(brightPassShader, {
      tInput: { value: sceneTarget.texture },
      uThreshold: { value: LOOK.bloom.threshold },
    })
    const blur = pass(blurShader, { tInput: { value: null }, uStep: { value: new Vector2() } })
    const composite = pass(compositeShader, {
      tScene: { value: sceneTarget.texture },
      tBloom: { value: bloomA.texture },
      uBloomStrength: { value: LOOK.bloom.strength },
      uResolution: { value: new Vector2(1, 1) },
      uExposure: { value: LOOK.exposure },
      uSaturation: { value: LOOK.saturation },
      uContrast: { value: LOOK.contrast },
      uShadowTint: { value: new Vector3(...LOOK.shadowTint) },
      uHighlightTint: { value: new Vector3(...LOOK.highlightTint) },
      uHighlightAmount: { value: LOOK.highlightTintAmount },
    })
    const quad = new Mesh(new PlaneGeometry(2, 2), composite)
    quad.frustumCulled = false
    const postScene = new Scene()
    postScene.add(quad)
    return { sceneTarget, bloomA, bloomB, bright, blur, composite, quad, postScene, postCamera: new OrthographicCamera(-1, 1, 1, -1, 0, 1) }
  }, [])

  useEffect(() => {
    const h = Math.min(TARGET_HEIGHT, size.height)
    const w = Math.round((h * size.width) / size.height)
    pipeline.sceneTarget.setSize(w, h)
    perfStats.internalHeight = h // shown by the debug overlay
    const bw = Math.max(1, Math.round(w / 2))
    const bh = Math.max(1, Math.round(h / 2))
    pipeline.bloomA.setSize(bw, bh)
    pipeline.bloomB.setSize(bw, bh)
    pipeline.composite.uniforms.uResolution.value.set(w, h)
  }, [size.width, size.height, pipeline])

  useEffect(
    () => () => {
      pipeline.sceneTarget.dispose()
      pipeline.bloomA.dispose()
      pipeline.bloomB.dispose()
      pipeline.bright.dispose()
      pipeline.blur.dispose()
      pipeline.composite.dispose()
    },
    [pipeline],
  )

  useFrame(() => {
    const { sceneTarget, bloomA, bloomB, bright, blur, composite, quad, postScene, postCamera } = pipeline
    const draw = (material: ShaderMaterial, target: WebGLRenderTarget | null) => {
      quad.material = material
      gl.setRenderTarget(target)
      gl.render(postScene, postCamera)
    }
    const blurInto = (input: Texture, target: WebGLRenderTarget, dx: number, dy: number) => {
      blur.uniforms.tInput.value = input
      blur.uniforms.uStep.value.set(dx / target.width, dy / target.height)
      draw(blur, target)
    }

    gl.setRenderTarget(sceneTarget)
    gl.render(scene, camera)

    const r = LOOK.bloom.radius
    draw(bright, bloomA)
    // Three widening iterations: a tight core around the neon plus a wide soft haze.
    blurInto(bloomA.texture, bloomB, r, 0)
    blurInto(bloomB.texture, bloomA, 0, r)
    blurInto(bloomA.texture, bloomB, r * 2.5, 0)
    blurInto(bloomB.texture, bloomA, 0, r * 2.5)
    blurInto(bloomA.texture, bloomB, r * 5, 0)
    blurInto(bloomB.texture, bloomA, 0, r * 5)

    draw(composite, null)
  }, FRAME.render)

  return null
}
