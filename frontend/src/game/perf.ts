/**
 * Frame statistics for the debug overlay. PerfProbe (inside the Canvas) writes them
 * every frame and DebugOverlay reads them a few times a second. Like runtime.ts this
 * lives outside React, so measuring never causes a render.
 */

/** Frames the statistics cover (about one to two seconds). */
export const FRAME_WINDOW = 120

export const perfStats = {
  /** Time between frames (ms), as a ring buffer. */
  frameMs: new Float32Array(FRAME_WINDOW),
  /** JS time spent inside a frame (ms): physics, animation, camera and render calls. */
  cpuMs: new Float32Array(FRAME_WINDOW),
  next: 0,
  count: 0,
  calls: 0,
  triangles: 0,
  /** Height of the internal render target (set by PostProcessing) and size of the canvas, in pixels. */
  internalHeight: 0,
  width: 0,
  height: 0,
  gpu: '',
}

export function pushFrame(frameMs: number, cpuMs: number) {
  perfStats.frameMs[perfStats.next] = frameMs
  perfStats.cpuMs[perfStats.next] = cpuMs
  perfStats.next = (perfStats.next + 1) % FRAME_WINDOW
  perfStats.count = Math.min(perfStats.count + 1, FRAME_WINDOW)
}

export function resetPerf() {
  perfStats.next = 0
  perfStats.count = 0
}

export type Level = 'good' | 'ok' | 'bad'

/** Colour grade of a frame time: 50 FPS or better, 25 FPS or better, worse. */
export const frameLevel = (ms: number): Level => (ms <= 20 ? 'good' : ms <= 40 ? 'ok' : 'bad')

export interface PerfSnapshot {
  fps: number
  /** Average frame time (ms). */
  ms: number
  /** FPS of the slowest 1% of frames: what stutter feels like. */
  low: number
  /** Average JS time per frame (ms). */
  cpu: number
  calls: number
  triangles: number
  internalHeight: number
  width: number
  height: number
  gpu: string
  /** The browser renders on the CPU (SwiftShader, llvmpipe, WARP...), so low FPS is expected. */
  software: boolean
  /** Frame times, oldest first. */
  frames: Float32Array
}

const mean = (values: Float32Array) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0)
const toFps = (ms: number) => (ms ? 1000 / ms : 0)

export function readPerf(): PerfSnapshot {
  const { frameMs, cpuMs, next, count, ...rest } = perfStats
  const frames = new Float32Array(count)
  for (let i = 0; i < count; i++) frames[i] = frameMs[(next - count + i + FRAME_WINDOW) % FRAME_WINDOW]
  const ms = mean(frames)
  const slowest = frames.slice().sort().subarray(count - Math.max(1, Math.ceil(count / 100)))
  return {
    ...rest,
    fps: toFps(ms),
    ms,
    low: toFps(mean(slowest)),
    cpu: mean(cpuMs.subarray(0, count)),
    // Windows' WARP fallback reports itself as "Microsoft Basic Render Driver".
    software: /swiftshader|llvmpipe|software|basic render/i.test(rest.gpu),
    frames,
  }
}
