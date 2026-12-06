import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useSettingsStore } from '../../state/settingsStore'
import { FRAME } from '../config'
import { perfStats, pushFrame, resetPerf } from '../perf'

/** The graphics card as the browser reports it (it says SwiftShader or llvmpipe when rendering in software). */
function gpuName(ctx: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = ctx.getExtension('WEBGL_debug_renderer_info')
  const raw = String(ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER))
  // Chrome wraps it: "ANGLE (vendor, card (0x...) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> just the card.
  const card = raw.match(/^ANGLE \([^,]*, (.+?)(?: Direct3D\d+.*)?, [^,]*\)$/)?.[1] ?? raw
  return card.replace(/ \(0x[0-9a-f]+\)/gi, '')
}

/** Measures every frame while the debug overlay is on; costs nothing while it is off. */
export function PerfProbe() {
  return useSettingsStore((s) => s.debug) ? <Sampler /> : null
}

function Sampler() {
  const gl = useThree((s) => s.gl)
  const lastStart = useRef(0)
  const gap = useRef(0)
  /** The first frame, and the first one after the tab was hidden, have no real gap to measure. */
  const skipNext = useRef(true)

  useEffect(() => {
    // The post-processing renders several times per frame and three clears gl.info on every
    // render, so reset it once per frame (below) to count the whole frame.
    gl.info.autoReset = false
    perfStats.gpu = gpuName(gl.getContext())
    // Only a hidden tab is skipped: a long frame while visible is a real stall and must show.
    const onVisibility = () => {
      skipNext.current = true
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      gl.info.autoReset = true
      resetPerf()
    }
  }, [gl])

  useFrame(() => {
    const now = performance.now()
    gap.current = skipNext.current ? 0 : now - lastStart.current
    skipNext.current = false
    lastStart.current = now
    gl.info.reset()
  }, FRAME.first)

  useFrame(() => {
    if (gap.current > 0) pushFrame(gap.current, performance.now() - lastStart.current)
    perfStats.calls = gl.info.render.calls
    perfStats.triangles = gl.info.render.triangles
    perfStats.width = gl.domElement.width
    perfStats.height = gl.domElement.height
  }, FRAME.afterRender)

  return null
}
